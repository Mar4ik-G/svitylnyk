// Світильник — програма для виводу пісень і Біблії на екран (HDMI / проектор)
// Головний процес: вікна, збереження даних, відновлення після збоїв.
const { app, BrowserWindow, ipcMain, screen, dialog, Menu, shell, powerSaveBlocker, clipboard, protocol, globalShortcut } = require('electron');
const { execFile } = require('child_process');
const os = require('os');
const { Readable } = require('stream');
const path = require('path');
const fs = require('fs');
const { parseVBM } = require('./vbm');

if (process.env.SV_USERDATA) app.setPath('userData', process.env.SV_USERDATA);

// Власний протокол для фото й відео з бібліотеки програми (з підтримкою перемотки відео)
// відео на екрані запускається без кліку по самому вікну екрана
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
protocol.registerSchemesAsPrivileged([{ scheme: 'svmedia', privileges: { standard: true, secure: true, stream: true, supportFetchAPI: true, corsEnabled: true } }]);

let controlWin = null;
let outputWin = null;
let lastState = null;          // що зараз на екрані (переживає падіння будь-якого вікна)
let session = null;            // стан пульта (для відновлення після перезавантаження)
let outputDisplayId = null;
let forceQuit = false;
let recoveredFrom = null;      // якщо база відновлена з резервної копії
let lastSavedJson = null;
let videoStatus = null;        // останній стан відео на екрані (для відновлення після збою)

// ---------- Журнал ----------
const dataDir = () => app.getPath('userData');
const logFile = () => path.join(dataDir(), 'logs', 'svitylnyk.log');
function log(...args) {
  try {
    fs.mkdirSync(path.dirname(logFile()), { recursive: true });
    const f = logFile();
    try { if (fs.statSync(f).size > 2 * 1024 * 1024) fs.renameSync(f, f + '.old'); } catch {}
    fs.appendFileSync(f, new Date().toISOString() + ' ' + args.map(a => (a && a.stack) || (typeof a === 'object' ? JSON.stringify(a) : String(a))).join(' ') + '\n');
  } catch {}
  if (process.env.SV_TEST) console.log('LOG', ...args);
}
process.on('uncaughtException', e => log('uncaughtException', e));
process.on('unhandledRejection', e => log('unhandledRejection', e));

// ---------- Дані: атомарний запис + резервні копії ----------
const dataFile = () => path.join(dataDir(), 'svitylnyk-data.json');
const backupDir = () => path.join(dataDir(), 'backups');
const userBiblesDir = () => path.join(dataDir(), 'bibles');

function isValidData(o) { return o && typeof o === 'object' && Array.isArray(o.songs); }

function listBackups() {
  try {
    return fs.readdirSync(backupDir()).filter(f => f.endsWith('.json')).map(f => path.join(backupDir(), f))
      .sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs);
  } catch { return []; }
}

function readData() {
  const main = dataFile();
  const candidates = [main, main + '.bak', ...listBackups()];
  let mainBroken = false;
  for (const f of candidates) {
    if (!fs.existsSync(f)) continue;
    try {
      const o = JSON.parse(fs.readFileSync(f, 'utf8'));
      if (!isValidData(o)) throw new Error('невірна структура');
      if (f !== main) {
        recoveredFrom = path.basename(f);
        log('Дані відновлено з', f);
        if (mainBroken) { try { fs.renameSync(main, main + '.corrupt-' + Date.now()); } catch {} }
      }
      lastSavedJson = JSON.stringify(o);
      return o;
    } catch (e) {
      log('Пошкоджений файл даних', f, e.message);
      if (f === main) mainBroken = true;
    }
  }
  return null;
}

function writeFileAtomic(file, text) {
  const tmp = file + '.tmp';
  const fd = fs.openSync(tmp, 'w');
  try { fs.writeSync(fd, text); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
  fs.renameSync(tmp, file);
}

function writeData(obj) {
  if (!isValidData(obj)) throw new Error('Спроба записати невірні дані — відхилено');
  const json = JSON.stringify(obj);
  if (json === lastSavedJson) return;
  fs.mkdirSync(dataDir(), { recursive: true });
  fs.mkdirSync(backupDir(), { recursive: true });
  const main = dataFile();
  // попередня вдала версія -> .bak
  if (fs.existsSync(main)) { try { fs.copyFileSync(main, main + '.bak'); } catch (e) { log('bak', e); } }
  // якщо раптом зникло багато пісень — окремий знімок «до змін»
  try {
    const prev = lastSavedJson ? JSON.parse(lastSavedJson) : null;
    if (prev && prev.songs.length - obj.songs.length >= 3) {
      writeFileAtomic(path.join(backupDir(), `before-change-${Date.now()}.json`), lastSavedJson);
      log('Кількість пісень зменшилась з', prev.songs.length, 'до', obj.songs.length, '— зроблено знімок');
    }
  } catch {}
  writeFileAtomic(main, json);
  lastSavedJson = json;
  // щоденна копія, зберігаємо 30 останніх
  const day = new Date().toISOString().slice(0, 10);
  const daily = path.join(backupDir(), `daily-${day}.json`);
  if (!fs.existsSync(daily)) {
    writeFileAtomic(daily, json);
    const all = listBackups();
    all.filter(f => path.basename(f).startsWith('daily-')).slice(30).forEach(f => { try { fs.unlinkSync(f); } catch {} });
    all.filter(f => path.basename(f).startsWith('before-change-')).slice(20).forEach(f => { try { fs.unlinkSync(f); } catch {} });
  }
}

// ---------- Екрани ----------
function externalDisplay() {
  const primary = screen.getPrimaryDisplay();
  return screen.getAllDisplays().find(d => d.id !== primary.id) || null;
}

function attachGuards(win, name) {
  win.webContents.on('render-process-gone', (_e, d) => {
    log(`Вікно «${name}» впало:`, d.reason);
    if (d.reason !== 'clean-exit' && !win.isDestroyed()) setTimeout(() => { if (!win.isDestroyed()) win.reload(); }, 300);
    notify(`Вікно «${name}» перезапущено після збою — все працює далі`);
  });
  win.on('unresponsive', () => {
    log(`Вікно «${name}» не відповідає`);
    win._frozen = true;
    setTimeout(() => { if (!win.isDestroyed() && win._frozen) { log('Перезапускаю завислe вікно', name); win.webContents.forcefullyCrashRenderer(); } }, 6000);
  });
  win.on('responsive', () => { win._frozen = false; });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', e => e.preventDefault());
}

function notify(msg) { if (controlWin && !controlWin.isDestroyed()) controlWin.webContents.send('notify', msg); }

function createOutput(displayId) {
  const target = screen.getAllDisplays().find(d => d.id === displayId) || externalDisplay();
  const opts = {
    title: 'Світильник — Екран (ефір)',
    backgroundColor: '#000000',
    show: false,
    autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, backgroundThrottling: false }
  };
  if (target) Object.assign(opts, { x: target.bounds.x, y: target.bounds.y, width: target.bounds.width, height: target.bounds.height, frame: false });
  else Object.assign(opts, { width: 960, height: 540 });
  outputDisplayId = target ? target.id : null;
  outputWin = new BrowserWindow(opts);
  outputWin.setMenuBarVisibility(false);
  attachGuards(outputWin, 'Екран');
  outputWin.loadFile(path.join(__dirname, 'src', 'output.html'));
  outputWin.once('ready-to-show', () => {
    outputWin.show();
    if (target) outputWin.setFullScreen(true);
    if (controlWin) controlWin.focus();
    setTimeout(sendDisplays, 700);
  });
  outputWin.webContents.on('did-finish-load', () => {
    if (!lastState) return;
    outputWin.webContents.send('render', lastState);
    // відео після перезапуску вікна продовжується з того ж місця
    const m = lastState.slide && lastState.slide.media;
    if (m && m.kind === 'video' && videoStatus && videoStatus.file === m.file) outputWin.webContents.send('video:cmd', { cmd: 'restore', t: videoStatus.t, playing: !videoStatus.paused && !videoStatus.ended });
  });
  outputWin.on('close', e => {
    // екран закривається лише з пульта, щоб не вимкнути його випадково
    if (!forceQuit && !outputWin._allowClose) { e.preventDefault(); notify('Екран закривається кнопкою на пульті'); }
  });
  outputWin.on('closed', () => { outputWin = null; outputDisplayId = null; sendDisplays(); });
}

function closeOutput() { if (outputWin) { outputWin._allowClose = true; outputWin.close(); } }

function moveOutputTo(displayId) {
  const d = screen.getAllDisplays().find(x => x.id === displayId);
  if (!d) return;
  if (!outputWin) { createOutput(displayId); return; }
  const wasFs = outputWin.isFullScreen();
  if (wasFs) outputWin.setFullScreen(false);
  setTimeout(() => {
    if (!outputWin) return;
    outputWin.setBounds(d.bounds);
    outputWin.setFullScreen(true);
    outputDisplayId = d.id;
    setTimeout(sendDisplays, 600);
  }, wasFs ? 500 : 0);
}

function sendDisplays() {
  if (!controlWin || controlWin.isDestroyed()) return;
  const primary = screen.getPrimaryDisplay();
  let current = null;
  if (outputWin) current = screen.getDisplayMatching(outputWin.getBounds()).id;
  controlWin.webContents.send('displays', {
    list: screen.getAllDisplays().map((d, i) => ({
      id: d.id, primary: d.id === primary.id,
      label: `${d.id === primary.id ? 'Цей комп’ютер' : 'Телевізор / проектор'} — ${d.size.width}×${d.size.height}`,
      width: d.size.width, height: d.size.height
    })),
    current, outputOpen: !!outputWin, fullscreen: outputWin ? outputWin.isFullScreen() : false,
    hasExternal: !!externalDisplay()
  });
}

function createControl() {
  controlWin = new BrowserWindow({
    width: 1440, height: 880, minWidth: 1100, minHeight: 680,
    title: 'Світильник — Пульт',
    backgroundColor: '#15171c',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false }
  });
  attachGuards(controlWin, 'Пульт');
  controlWin.loadFile(path.join(__dirname, 'src', 'control.html'));
  controlWin.webContents.on('did-finish-load', sendDisplays);
  if (process.env.SV_TEST) controlWin.webContents.on('console-message', e => console.log('CONSOLE', e.message));
  controlWin.on('close', async e => {
    if (forceQuit) return;
    e.preventDefault();
    const r = process.env.SV_TEST ? { response: 0 } : await dialog.showMessageBox(controlWin, {
      type: 'question', buttons: ['Вийти', 'Скасувати'], defaultId: 1, cancelId: 1,
      message: 'Закрити Світильник?', detail: 'Екран на телевізорі теж вимкнеться. Усі пісні та плани вже збережено.'
    });
    if (r.response === 0) await quitSafely();
  });
  controlWin.on('closed', () => { controlWin = null; });
}

async function quitSafely() {
  try { if (controlWin && !controlWin.isDestroyed()) await Promise.race([controlWin.webContents.executeJavaScript('window.flushSave && window.flushSave()'), new Promise(r => setTimeout(r, 1500))]); } catch (e) { log('flush', e); }
  forceQuit = true;
  app.quit();
}

// ---------- Імпорт тексту з сайту ----------
async function importFromUrl(url) {
  url = String(url || '').trim();
  if (!url) return { ok: false, error: 'порожнє посилання' };
  if (!/^https?:\/\//i.test(url)) url = 'https://' + url;
  let win;
  try {
    new URL(url);
    win = new BrowserWindow({ show: false, webPreferences: { javascript: true, images: false, backgroundThrottling: false } });
    win.webContents.setAudioMuted(true);
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    win.webContents.setUserAgent(win.webContents.getUserAgent().replace(/Electron\/\S+\s?/, '').replace(/svitylnyk\/\S+\s?/i, ''));
    await Promise.race([
      win.loadURL(url),
      new Promise((_, rej) => setTimeout(() => rej(new Error('сайт не відповідає 25 секунд')), 25000))
    ]);
    let result = null;
    for (let i = 0; i < 12; i++) {
      result = await win.webContents.executeJavaScript(`(() => {
        const pick = sel => { const el = document.querySelector(sel); return el ? el.innerText : ''; };
        const sels = ['#music_text', 'pre#music_text', '.music_text', 'pre.chord-text', '.song-text', '.lyrics', '.song__text', 'pre'];
        let text = '';
        for (const s of sels) { text = pick(s); if (text && text.trim().length > 20) break; }
        const h1 = document.querySelector('h1');
        const og = document.querySelector('meta[property="og:title"]');
        return { text, title: (h1 && h1.innerText.trim()) || (og && og.content) || document.title, body: document.body ? document.body.innerText : '' };
      })()`);
      if (result.text && result.text.trim().length > 20) break;
      await new Promise(r => setTimeout(r, 500));
    }
    return { ok: true, url, title: result.title || '', text: result.text || '', body: result.text ? '' : (result.body || '').slice(0, 20000) };
  } catch (e) {
    log('Імпорт', url, e);
    const msg = /ERR_INTERNET_DISCONNECTED/.test(e.message) ? 'немає інтернету' : /ERR_NAME_NOT_RESOLVED|ERR_ADDRESS|Invalid URL/.test(e.message) ? 'неправильна адреса сайту' : /ERR_/.test(e.message) ? 'немає зв’язку з сайтом (перевірте інтернет і адресу)' : e.message;
    return { ok: false, error: msg };
  } finally {
    if (win && !win.isDestroyed()) win.destroy();
  }
}

// ---------- Медіа ----------
const mediaDir = () => path.join(dataDir(), 'media');
const MEDIA_TYPES = {
  '.jpg': ['image', 'image/jpeg'], '.jpeg': ['image', 'image/jpeg'], '.png': ['image', 'image/png'], '.webp': ['image', 'image/webp'],
  '.gif': ['image', 'image/gif'], '.bmp': ['image', 'image/bmp'],
  '.mp4': ['video', 'video/mp4'], '.m4v': ['video', 'video/mp4'], '.mov': ['video', 'video/quicktime'], '.webm': ['video', 'video/webm'],
  '.mkv': ['video', 'video/x-matroska'], '.ogv': ['video', 'video/ogg'], '.avi': ['video', 'video/x-msvideo'],
  '.mp3': ['audio', 'audio/mpeg'], '.m4a': ['audio', 'audio/mp4'], '.aac': ['audio', 'audio/aac'], '.wav': ['audio', 'audio/wav'],
  '.ogg': ['audio', 'audio/ogg'], '.oga': ['audio', 'audio/ogg'], '.opus': ['audio', 'audio/ogg'], '.flac': ['audio', 'audio/flac']
};
const extsOf = kinds => Object.keys(MEDIA_TYPES).filter(e => kinds.includes(MEDIA_TYPES[e][0])).map(e => e.slice(1));
const SERVE_EXTRA = { '.pdf': ['pdf', 'application/pdf'], '.ttf': ['font', 'font/ttf'], '.otf': ['font', 'font/otf'], '.woff': ['font', 'font/woff'], '.woff2': ['font', 'font/woff2'] };
function mediaPath(name) {
  const f = path.join(mediaDir(), path.basename(String(name || '')));
  if (!f.startsWith(mediaDir())) throw new Error('bad path');
  return f;
}
async function serveMedia(request) {
  try {
    const url = new URL(request.url);
    const file = mediaPath(decodeURIComponent(url.pathname.replace(/^\/+/, '')));
    const st = await fs.promises.stat(file);
    const type = (MEDIA_TYPES[path.extname(file).toLowerCase()] || SERVE_EXTRA[path.extname(file).toLowerCase()] || [null, 'application/octet-stream'])[1];
    const range = request.headers.get('Range');
    if (range) {
      const m = /bytes=(\d*)-(\d*)/.exec(range);
      let start = m && m[1] ? parseInt(m[1], 10) : 0;
      let end = m && m[2] ? parseInt(m[2], 10) : st.size - 1;
      if (m && !m[1] && m[2]) { start = Math.max(0, st.size - parseInt(m[2], 10)); end = st.size - 1; }
      end = Math.min(end, st.size - 1);
      if (start > end || start >= st.size) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${st.size}` } });
      return new Response(Readable.toWeb(fs.createReadStream(file, { start, end })), {
        status: 206,
        headers: { 'Content-Type': type, 'Content-Length': String(end - start + 1), 'Content-Range': `bytes ${start}-${end}/${st.size}`, 'Accept-Ranges': 'bytes', 'Access-Control-Allow-Origin': '*' }
      });
    }
    return new Response(Readable.toWeb(fs.createReadStream(file)), { status: 200, headers: { 'Content-Type': type, 'Content-Length': String(st.size), 'Accept-Ranges': 'bytes', 'Access-Control-Allow-Origin': '*' } });
  } catch (e) {
    return new Response('not found', { status: 404 });
  }
}
async function addMediaFiles(paths) {
  fs.mkdirSync(mediaDir(), { recursive: true });
  const out = [];
  for (const src of paths || []) {
    const name = path.basename(String(src));
    const ext = path.extname(name).toLowerCase();
    if (!MEDIA_TYPES[ext]) { out.push({ name, error: 'цей тип файлу не підтримується' }); continue; }
    try {
      const st = await fs.promises.stat(src);
      if (!st.isFile()) throw new Error('це не файл');
      const file = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}${ext}`;
      const tmp = mediaPath(file) + '.part';
      await fs.promises.copyFile(src, tmp);
      await fs.promises.rename(tmp, mediaPath(file));
      out.push({ name: name.replace(/\.[^.]+$/, ''), file, kind: MEDIA_TYPES[ext][0], size: st.size });
    } catch (e) { log('media add', src, e); out.push({ name, error: e.message }); }
  }
  return out;
}

// ---------- Презентації ----------
const safe = fn => async (...a) => { try { return await fn(...a); } catch (e) { log('IPC', e); throw e; } };
// PDF відкривається напряму; PowerPoint/Keynote/OpenDocument спершу перетворюються на PDF
// тим, що є на комп'ютері: PowerPoint (Windows), Keynote або PowerPoint (Mac), LibreOffice (будь-де).
const PRES_EXT = ['.pdf', '.pptx', '.ppt', '.pps', '.ppsx', '.pptm', '.key', '.odp'];
const run = (cmd, args, opts = {}) => new Promise((res, rej) => {
  execFile(cmd, args, { timeout: 180000, windowsHide: true, maxBuffer: 4 << 20, ...opts }, (err, stdout, stderr) => err ? rej(Object.assign(err, { stderr: String(stderr || '') })) : res(String(stdout || '')));
});
function findSoffice() {
  const c = process.platform === 'win32'
    ? ['C:\\Program Files\\LibreOffice\\program\\soffice.exe', 'C:\\Program Files (x86)\\LibreOffice\\program\\soffice.exe']
    : process.platform === 'darwin' ? ['/Applications/LibreOffice.app/Contents/MacOS/soffice']
    : ['/usr/bin/soffice', '/usr/local/bin/soffice', '/usr/bin/libreoffice', '/snap/bin/libreoffice'];
  return c.find(f => { try { return fs.statSync(f).isFile(); } catch { return false; } });
}
const exists = f => { try { return fs.statSync(f).size > 0; } catch { return false; } };
async function viaPowerPointWin(src, out) {
  const ps = [
    "$ErrorActionPreference='Stop'",
    '$pp = New-Object -ComObject PowerPoint.Application',
    '$p = $pp.Presentations.Open($env:SV_IN, -1, 0, 0)',
    'try { $p.SaveAs($env:SV_OUT, 32) } finally { $p.Close() }',
    'if ($pp.Presentations.Count -eq 0) { $pp.Quit() }'
  ].join('; ');
  await run('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', ps], { env: { ...process.env, SV_IN: src, SV_OUT: out } });
}
async function viaAppleScript(app, src, out) {
  const scr = app === 'Keynote'
    ? ['on run argv', 'tell application "Keynote"', 'set d to open (POSIX file (item 1 of argv))', 'export d to (POSIX file (item 2 of argv)) as PDF', 'close d saving no', 'end tell', 'end run']
    : ['on run argv', 'tell application "Microsoft PowerPoint"', 'open (POSIX file (item 1 of argv))', 'save active presentation in (POSIX file (item 2 of argv)) as save as PDF', 'close active presentation saving no', 'end tell', 'end run'];
  const args = []; for (const l of scr) args.push('-e', l);
  await run('osascript', [...args, src, out]);
}
async function viaLibreOffice(soffice, src, dir) {
  const profile = 'file:///' + path.join(os.tmpdir(), 'svitylnyk-lo').replace(/\\/g, '/').replace(/^\/+/, '');
  await run(soffice, [`-env:UserInstallation=${profile}`, '--headless', '--norestore', '--convert-to', 'pdf', '--outdir', dir, src]);
  return path.join(dir, path.basename(src).replace(/\.[^.]+$/, '') + '.pdf');
}
async function presToPdf(src) {
  src = String(src);
  const ext = path.extname(src).toLowerCase();
  if (!PRES_EXT.includes(ext)) throw new Error('цей тип файлу не підтримується');
  if (!fs.statSync(src).isFile()) throw new Error('це не файл');
  const name = path.basename(src).replace(/\.[^.]+$/, '');
  if (ext === '.pdf') return { name, data: await fs.promises.readFile(src), via: 'pdf' };
  const dir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'svpres-'));
  const out = path.join(dir, 'slides.pdf');
  // окрема копія з простою назвою — так надійніше для PowerPoint/Keynote/LibreOffice
  const inp = path.join(dir, 'presentation' + ext);
  await fs.promises.copyFile(src, inp);
  const tries = [];
  if (process.platform === 'win32') tries.push(['PowerPoint', () => viaPowerPointWin(inp, out).then(() => out)]);
  if (process.platform === 'darwin') {
    if (ext === '.key' || fs.existsSync('/Applications/Keynote.app')) tries.push(['Keynote', () => viaAppleScript('Keynote', inp, out).then(() => out)]);
    if (ext !== '.key' && fs.existsSync('/Applications/Microsoft PowerPoint.app')) tries.push(['PowerPoint', () => viaAppleScript('PowerPoint', inp, out).then(() => out)]);
  }
  const so = findSoffice();
  if (so && ext !== '.key') tries.push(['LibreOffice', () => viaLibreOffice(so, inp, dir)]);
  const errs = [];
  try {
    for (const [via, fn] of tries) {
      try { const f = await fn(); if (exists(f)) return { name, data: await fs.promises.readFile(f), via }; errs.push(via + ': не створив PDF'); }
      catch (e) { log('pres convert', via, e.message, e.stderr || ''); errs.push(via); }
    }
  } finally { fs.promises.rm(dir, { recursive: true, force: true }).catch(() => {}); }
  const err = new Error('NEED_PDF'); err.detail = errs.join(', '); throw err;
}
ipcMain.handle('pres:pick', safe(async () => {
  const r = await dialog.showOpenDialog(controlWin, {
    title: 'Додати презентацію', properties: ['openFile', 'multiSelections'],
    filters: [{ name: 'Презентації (PDF, PowerPoint, Keynote)', extensions: PRES_EXT.map(e => e.slice(1)) }]
  });
  return r.canceled ? [] : r.filePaths;
}));
ipcMain.handle('pres:toPdf', async (_e, src) => {
  try { const r = await presToPdf(src); return { ok: true, name: r.name, via: r.via, data: new Uint8Array(r.data) }; }
  catch (e) { return { ok: false, error: e.message === 'NEED_PDF' ? 'NEED_PDF' : e.message, detail: e.detail || '' }; }
});
ipcMain.handle('pres:savePage', safe(async (_e, file, bytes) => {
  if (!/^pr-[a-z0-9]+-\d{3}(-t)?\.jpg$/.test(String(file))) throw new Error('bad name');
  fs.mkdirSync(mediaDir(), { recursive: true });
  const f = mediaPath(file);
  await fs.promises.writeFile(f + '.part', Buffer.from(bytes));
  await fs.promises.rename(f + '.part', f);
  return true;
}));

// ---------- Власні шрифти ----------
ipcMain.handle('fonts:add', safe(async (_e, paths) => {
  if (!paths) {
    const r = await dialog.showOpenDialog(controlWin, { title: 'Додати шрифт', properties: ['openFile', 'multiSelections'], filters: [{ name: 'Шрифти', extensions: ['ttf', 'otf', 'woff', 'woff2'] }] });
    if (r.canceled) return [];
    paths = r.filePaths;
  }
  fs.mkdirSync(mediaDir(), { recursive: true });
  const out = [];
  for (const src of paths) {
    const ext = path.extname(src).toLowerCase();
    if (!['.ttf', '.otf', '.woff', '.woff2'].includes(ext)) continue;
    const st = fs.statSync(src);
    if (!st.isFile() || st.size > 30e6) continue;
    const base = path.basename(src, path.extname(src));
    const name = base.replace(/[-_]+/g, ' ').replace(/\b(Regular|Normal|Book|Roman)\b/ig, '').replace(/\s+/g, ' ').trim() || 'Мій шрифт';
    const file = 'font-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6) + ext;
    await fs.promises.copyFile(src, mediaPath(file));
    out.push({ name, file });
  }
  return out;
}));

// ---------- Керування з телефону ----------
const { createRemote } = require('./remote');
const remotePending = new Map();
let remoteSeq = 0;
const remote = createRemote({
  srcDir: path.join(__dirname, 'src'),
  mediaPath,
  log,
  onClients: list => { if (controlWin && !controlWin.isDestroyed()) controlWin.webContents.send('remote:clients', list); },
  exec: cmd => new Promise((resolve, reject) => {
    if (!controlWin || controlWin.isDestroyed()) return reject(new Error('Пульт ще не готовий'));
    const id = ++remoteSeq;
    const t = setTimeout(() => { remotePending.delete(id); reject(new Error('Пульт не відповів')); }, 15000);
    remotePending.set(id, { resolve, t });
    controlWin.webContents.send('remote:cmd', id, cmd);
  })
});
ipcMain.on('remote:reply', (_e, id, result) => { const p = remotePending.get(id); if (p) { clearTimeout(p.t); remotePending.delete(id); p.resolve(result); } });
ipcMain.on('remote:state', (_e, json) => remote.setState(String(json)));
ipcMain.on('remote:style', (_e, json) => remote.setStyle(String(json)));
ipcMain.handle('remote:config', async (_e, cfg) => {
  try {
    if (cfg && cfg.enabled) { const info = await remote.start(cfg.pin, cfg.secret); return { ...info, ok: true }; }
    return { ...remote.stop(), ok: true };
  } catch (e) { log('remote', e); return { ...remote.info(), ok: false, error: e.message }; }
});
ipcMain.handle('remote:setPin', (_e, pin) => remote.setPin(pin));
ipcMain.handle('remote:info', () => remote.info());
app.on('will-quit', () => { try { remote.stop(); } catch {} });

// ---------- Клікер ----------
// Під час показу презентації клавіші клікера (PageUp/PageDown) працюють, навіть коли вікно програми неактивне.
let clickerOn = false;
function setClickerGlobal(on) {
  on = !!on;
  if (on === clickerOn) return clickerOn;
  if (on) {
    let okAll = true;
    for (const key of ['PageDown', 'PageUp']) {
      try {
        const ok = globalShortcut.register(key, () => { if (controlWin) controlWin.webContents.send('remote-key', { key, code: key, clicker: true }); });
        if (!ok) okAll = false;
      } catch (e) { okAll = false; log('clicker', e); }
    }
    clickerOn = true;
    if (!okAll) log('clicker: не всі клавіші вдалося зареєструвати');
  } else {
    try { globalShortcut.unregister('PageDown'); globalShortcut.unregister('PageUp'); } catch {}
    clickerOn = false;
  }
  return clickerOn;
}
ipcMain.handle('clicker:global', (_e, on) => setClickerGlobal(on));
app.on('will-quit', () => { try { globalShortcut.unregisterAll(); } catch {} });

// ---------- IPC ----------
ipcMain.handle('data:load', safe(() => ({ data: readData(), recoveredFrom })));
ipcMain.handle('data:save', safe((_e, obj) => { writeData(obj); return true; }));
ipcMain.on('data:saveSync', (e, obj) => { try { writeData(obj); e.returnValue = true; } catch (err) { log('saveSync', err); e.returnValue = false; } });
ipcMain.handle('data:backups', () => listBackups().map(f => ({ file: path.basename(f), time: fs.statSync(f).mtimeMs })));
ipcMain.handle('data:restoreBackup', safe((_e, name) => {
  const f = path.join(backupDir(), path.basename(name));
  const o = JSON.parse(fs.readFileSync(f, 'utf8'));
  if (!isValidData(o)) throw new Error('копія пошкоджена');
  return o;
}));
ipcMain.handle('data:openFolder', () => shell.openPath(dataDir()));
ipcMain.handle('clipboard:read', () => clipboard.readText());
ipcMain.handle('clipboard:write', (_e, t) => { clipboard.writeText(String(t).slice(0, 4000)); return true; });
// ---------- Підготовка презентацій за посиланням ----------
const cloud = require('./cloud').createCloud((u, o) => require('electron').net.fetch(u, o));
ipcMain.handle('cloud:call', async (_e, op, cfg, ...args) => {
  try {
    if (!['ping', 'create', 'status', 'remove', 'pdf'].includes(op)) throw new Error('bad op');
    return { ok: true, value: await cloud[op](cfg || {}, ...args) };
  } catch (e) { return { ok: false, error: e.message }; }
});
ipcMain.on('log', (_e, msg) => log('[пульт]', msg));
// слухання проповідника (підказки місць із Біблії)
const speech = require('./speech')({
  dataDir, appDir: __dirname, resourcesDir: process.resourcesPath || '', log,
  send: m => { if (controlWin && !controlWin.isDestroyed()) controlWin.webContents.send('speech:event', m); }
});
ipcMain.handle('speech', safe((_e, op, arg) => {
  if (op === 'info') return speech.info();
  if (op === 'start') { speech.start(arg || {}); return true; }
  if (op === 'stop') { speech.stop(); return true; }
  if (op === 'download') { speech.download(String(arg)); return true; }
  if (op === 'cancelDownload') { speech.cancelDownload(); return true; }
  return null;
}));
ipcMain.on('speech:pcm', (_e, gen, bytes) => speech.pcm(gen, bytes));
ipcMain.on('speech:captureFailed', (_e, gen, msg) => speech.captureFailed(gen, String(msg)));
app.on('will-quit', () => { speech.cancelDownload(); speech.stop(); });
ipcMain.on('session:set', (_e, s) => { session = s; });
ipcMain.handle('session:get', () => session);

ipcMain.handle('bible:list', () => {
  const list = [];
  const builtin = path.join(__dirname, 'bibles');
  for (const f of fs.readdirSync(builtin)) if (f.endsWith('.json')) list.push({ id: 'builtin:' + f, file: path.join(builtin, f) });
  try { for (const f of fs.readdirSync(userBiblesDir())) if (f.endsWith('.json')) list.push({ id: 'user:' + f, file: path.join(userBiblesDir(), f) }); } catch {}
  const order = ['uk_ohienko', 'uk_npu', 'uk_kulish', 'ru_synodal'];
  const rank = id => { const i = order.findIndex(o => id.includes(o)); return i < 0 ? 99 : i; };
  list.sort((x, y) => rank(x.id) - rank(y.id));
  return list.map(b => {
    let name = b.id;
    try { const head = fs.readFileSync(b.file, 'utf8').slice(0, 300); const m = head.match(/"name"\s*:\s*"([^"]+)"/); if (m) name = m[1]; } catch {}
    return { id: b.id, name };
  });
});
ipcMain.handle('bible:load', safe((_e, id) => {
  const [kind, f] = id.split(':');
  const file = kind === 'builtin' ? path.join(__dirname, 'bibles', path.basename(f)) : path.join(userBiblesDir(), path.basename(f));
  return fs.readFileSync(file, 'utf8');
}));
ipcMain.handle('bible:import', safe(async () => {
  const r = await dialog.showOpenDialog(controlWin, {
    title: 'Додати переклад Біблії',
    message: 'Підходить наш JSON, JSON з bolls.life, XML Zefania, USFX чи OSIS (eBible.org, CrossWire) або текст «вірш на рядок» (VPL). Архів .zip спершу розпакуйте.',
    filters: [{ name: 'Переклад Біблії', extensions: ['json', 'xml', 'usfx', 'osis', 'txt'] }],
    properties: ['openFile']
  });
  if (r.canceled || !r.filePaths[0]) return null;
  const src = r.filePaths[0];
  if (fs.statSync(src).size > 60 * 1024 * 1024) throw new Error('файл завеликий для перекладу Біблії');
  const bible = require('./src/bibleimport.js').parse(path.basename(src), fs.readFileSync(src, 'utf8'));
  fs.mkdirSync(userBiblesDir(), { recursive: true });
  const base = path.basename(src).replace(/\.[^.]+$/, '').replace(/[^\p{L}\p{N}_ .-]+/gu, '_').slice(0, 60) || 'bible';
  let name = base + '.json', k = 2;
  while (fs.existsSync(path.join(userBiblesDir(), name))) name = `${base}-${k++}.json`;
  writeFileAtomic(path.join(userBiblesDir(), name), JSON.stringify(bible));
  return 'user:' + name;
}));

ipcMain.handle('import:url', (_e, url) => importFromUrl(url));
// Пісенники VisioBible (.vbm)
function readSongbook(name, buf) {
  try { return { file: name, book: parseVBM(buf) }; }
  catch (e) { log('vbm', name, e.message); return { file: name, error: e.message }; }
}
ipcMain.handle('songbook:pick', safe(async () => {
  const r = await dialog.showOpenDialog(controlWin, {
    title: 'Імпорт збірника пісень VisioBible',
    message: 'Пісенники зазвичай лежать у C:\\ProgramData\\VisioBible V2.x\\Modules',
    filters: [{ name: 'Пісенник VisioBible', extensions: ['vbm'] }],
    properties: ['openFile', 'multiSelections']
  });
  if (r.canceled) return [];
  return r.filePaths.map(f => {
    try { return readSongbook(path.basename(f), fs.readFileSync(f)); }
    catch (e) { return { file: path.basename(f), error: e.message }; }
  });
}));
ipcMain.handle('songbook:parse', safe((_e, name, bytes) => readSongbook(String(name), Buffer.from(bytes))));
ipcMain.handle('file:exportLibrary', safe(async (_e, json) => {
  const r = await dialog.showSaveDialog(controlWin, { title: 'Зберегти резервну копію', defaultPath: `svitylnyk-копія-${new Date().toISOString().slice(0, 10)}.json` });
  if (r.canceled || !r.filePath) return false;
  writeFileAtomic(r.filePath, json); return true;
}));
ipcMain.handle('file:importLibrary', safe(async () => {
  const r = await dialog.showOpenDialog(controlWin, { title: 'Відкрити резервну копію', filters: [{ name: 'JSON', extensions: ['json'] }], properties: ['openFile'] });
  if (r.canceled || !r.filePaths[0]) return null;
  return fs.readFileSync(r.filePaths[0], 'utf8');
}));
ipcMain.handle('file:pickImage', safe(async () => {
  const r = await dialog.showOpenDialog(controlWin, { title: 'Фонове зображення', filters: [{ name: 'Зображення', extensions: ['jpg', 'jpeg', 'png', 'webp', 'gif'] }], properties: ['openFile'] });
  if (r.canceled || !r.filePaths[0]) return null;
  const buf = fs.readFileSync(r.filePaths[0]);
  if (buf.length > 25 * 1024 * 1024) throw new Error('зображення завелике (більше 25 МБ)');
  const ext = path.extname(r.filePaths[0]).slice(1).toLowerCase().replace('jpg', 'jpeg');
  return `data:image/${ext};base64,` + buf.toString('base64');
}));

ipcMain.handle('media:pick', safe(async () => {
  const r = await dialog.showOpenDialog(controlWin, {
    title: 'Додати фото й відео',
    filters: [{ name: 'Фото й відео', extensions: extsOf(['image', 'video']) }],
    properties: ['openFile', 'multiSelections']
  });
  if (r.canceled) return [];
  return addMediaFiles(r.filePaths);
}));
ipcMain.handle('music:pick', safe(async () => {
  const r = await dialog.showOpenDialog(controlWin, {
    title: 'Додати фонову музику',
    filters: [{ name: 'Музика', extensions: extsOf(['audio']) }],
    properties: ['openFile', 'multiSelections']
  });
  if (r.canceled) return [];
  return addMediaFiles(r.filePaths);
}));
ipcMain.handle('media:add', safe((_e, paths) => addMediaFiles(paths)));
ipcMain.handle('media:delete', safe(async (_e, file) => { try { await fs.promises.unlink(mediaPath(file)); } catch {} return true; }));
ipcMain.handle('media:missing', (_e, files) => (files || []).filter(f => { try { return !fs.existsSync(mediaPath(f)); } catch { return true; } }));
ipcMain.on('video:cmd', (_e, cmd) => { if (outputWin && !outputWin.isDestroyed()) outputWin.webContents.send('video:cmd', cmd); });
ipcMain.on('video:status', (_e, st) => { videoStatus = st; if (controlWin && !controlWin.isDestroyed()) controlWin.webContents.send('video:status', st); });

ipcMain.on('live', (_e, state) => {
  lastState = state;
  if (outputWin && !outputWin.isDestroyed()) outputWin.webContents.send('render', state);
});
ipcMain.on('output:open', () => { if (!outputWin) createOutput(); else outputWin.show(); setTimeout(sendDisplays, 800); });
ipcMain.on('output:close', closeOutput);
ipcMain.on('output:display', (_e, id) => moveOutputTo(id));
ipcMain.on('output:fullscreen', () => { if (outputWin) { outputWin.setFullScreen(!outputWin.isFullScreen()); setTimeout(sendDisplays, 600); } });
ipcMain.on('displays:refresh', sendDisplays);
ipcMain.on('open:external', (_e, url) => { if (/^https?:\/\//.test(url)) shell.openExternal(url); });
ipcMain.on('output:key', (_e, key) => { if (controlWin) controlWin.webContents.send('remote-key', key); });

// ---------- Старт ----------
const gotLock = process.env.SV_TEST ? true : app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => { if (controlWin) { if (controlWin.isMinimized()) controlWin.restore(); controlWin.show(); controlWin.focus(); } });

  app.whenReady().then(() => {
    log('Старт', app.getVersion(), process.platform, process.versions.electron);
    protocol.handle('svmedia', serveMedia);
    const isMac = process.platform === 'darwin';
    Menu.setApplicationMenu(Menu.buildFromTemplate([
      ...(isMac ? [{ label: 'Світильник', submenu: [{ role: 'about', label: 'Про програму' }, { type: 'separator' }, { role: 'hide', label: 'Сховати' }, { type: 'separator' }, { label: 'Вийти', accelerator: 'Cmd+Q', click: () => controlWin ? controlWin.close() : app.quit() }] }] : []),
      { label: 'Файл', submenu: [{ label: 'Вийти', accelerator: isMac ? 'Cmd+W' : 'Alt+F4', click: () => controlWin ? controlWin.close() : app.quit() }] },
      { label: 'Правка', submenu: [{ role: 'undo', label: 'Скасувати' }, { role: 'redo', label: 'Повторити' }, { type: 'separator' }, { role: 'cut', label: 'Вирізати' }, { role: 'copy', label: 'Копіювати' }, { role: 'paste', label: 'Вставити' }, { role: 'selectAll', label: 'Виділити все' }] },
      { label: 'Вигляд', submenu: [{ role: 'zoomIn', label: 'Збільшити інтерфейс' }, { role: 'zoomOut', label: 'Зменшити інтерфейс' }, { role: 'resetZoom', label: 'Звичайний розмір' }, { type: 'separator' }, { role: 'reload', label: 'Перезавантажити пульт' }, { role: 'toggleDevTools', label: 'Інструменти розробника' }] },
      { label: 'Екран', submenu: [
        { label: 'Відкрити екран', accelerator: 'CmdOrCtrl+O', click: () => { if (!outputWin) createOutput(); } },
        { label: 'На весь екран / у вікні', accelerator: 'CmdOrCtrl+F', click: () => outputWin && outputWin.setFullScreen(!outputWin.isFullScreen()) }
      ] }
    ]));
    // не даємо комп’ютеру вимкнути екран або заснути під час служіння
    try { powerSaveBlocker.start('prevent-display-sleep'); } catch (e) { log('powerSave', e); }

    createControl();
    if (!process.env.SV_NO_OUTPUT) createOutput();   // тести без вікна екрана

    screen.on('display-added', (_e, d) => {
      log('Підключено екран', d.size);
      notify('Підключено телевізор / проектор — переношу туди екран');
      setTimeout(() => moveOutputTo(d.id), 1500);
    });
    screen.on('display-removed', (_e, d) => {
      log('Відключено екран', d.size);
      if (outputWin && (outputDisplayId === d.id || !externalDisplay())) {
        outputWin.setFullScreen(false);
        const p = screen.getPrimaryDisplay().workArea;
        setTimeout(() => { if (outputWin) outputWin.setBounds({ x: p.x + 40, y: p.y + 40, width: 640, height: 360 }); }, 400);
        outputDisplayId = null;
        notify('Телевізор відключено. Екран тимчасово у маленькому вікні — підключіть кабель знову, і він повернеться сам');
      }
      setTimeout(sendDisplays, 800);
    });
    screen.on('display-metrics-changed', () => setTimeout(sendDisplays, 500));

    if (process.env.SV_TEST_FILE) {
      setTimeout(() => require(process.env.SV_TEST_FILE)({
        app, log, dataFile, backupDir, quitSafely,
        control: () => controlWin, output: () => outputWin, getLastState: () => lastState
      }).catch(e => { console.log('TEST FAIL', e.stack); app.exit(1); }), 2500);
    }
  });

  app.on('before-quit', e => {
    if (!forceQuit && controlWin) { e.preventDefault(); controlWin.close(); }
  });
  app.on('window-all-closed', () => app.quit());
}

// Усе, про що вікна можуть попросити головний процес (назви — ті самі, що в preload.js).
'use strict';
const fs = require('fs');
const path = require('path');
const { app, clipboard, dialog, net, shell } = require('electron');
const { handle, on, onSync } = require('./ipc');
const log = require('./log');
const files = require('./files');
const paths = require('./paths');
const store = require('./store');
const media = require('./media');
const bibles = require('./bibles');
const presentations = require('./presentations');
const windows = require('./windows');
const clicker = require('./clicker');
const phone = require('./phone');
const cloud = require('./cloud').createCloud((u, o) => net.fetch(u, o));
const speech = require('./speech')({
  dataDir: paths.dataDir, appDir: paths.root, resourcesDir: process.resourcesPath || '', log,
  send: m => windows.toControl('speech:event', m)
});

// вікно вибору файлів → шляхи ([] — скасували)
async function pick(title, name, extensions, { many = true, message } = {}) {
  const r = await dialog.showOpenDialog(windows.control(), { title, message, properties: ['openFile', ...(many ? ['multiSelections'] : [])], filters: [{ name, extensions }] });
  return r.canceled ? [] : r.filePaths;
}

// ---------- Дані ----------
handle('data:load', () => ({ data: media.moveBackgroundOut(store.load()), recoveredFrom: store.recoveredFrom() }));
handle('data:save', async (data, songs) => { await store.save(data, songs); return true; });
onSync('data:saveSync', (data, songs) => store.saveNow(data, songs));
handle('data:backups', () => store.backups().map(b => ({ file: b.name, time: b.time })));
handle('data:restoreBackup', name => media.moveBackgroundOut(store.readBackup(name)));
handle('data:openFolder', () => shell.openPath(paths.dataDir()));
handle('file:exportLibrary', async json => {
  const r = await dialog.showSaveDialog(windows.control(), { title: 'Зберегти резервну копію', defaultPath: `svitylnyk-копія-${new Date().toISOString().slice(0, 10)}.json` });
  if (r.canceled || !r.filePath) return false;
  await files.write(r.filePath, json); return true;
});
handle('file:importLibrary', async () => {
  const [f] = await pick('Відкрити резервну копію', 'JSON', ['json'], { many: false });
  return f ? fs.promises.readFile(f, 'utf8') : null;
});
on('session:set', windows.session.set);
handle('session:get', windows.session.get);

// ---------- Пісні ----------
handle('import:url', url => require('./webimport')(url));
function readSongbook(name, buf) {
  try { return { file: name, book: require('./vbm').parseVBM(buf) }; }
  catch (e) { log('vbm', name, e.message); return { file: name, error: e.message }; }
}
handle('songbook:pick', async () => {
  const list = await pick('Імпорт збірника пісень VisioBible', 'Пісенник VisioBible', ['vbm'], { message: 'Пісенники зазвичай лежать у C:\\ProgramData\\VisioBible V2.x\\Modules' });
  return Promise.all(list.map(async f => {
    try { return readSongbook(path.basename(f), await fs.promises.readFile(f)); }
    catch (e) { return { file: path.basename(f), error: e.message }; }
  }));
});
handle('songbook:parse', (name, bytes) => readSongbook(String(name), Buffer.from(bytes)));

// ---------- Біблія ----------
handle('bible:list', bibles.list);
handle('bible:import', async () => {
  const list = await pick('Додати переклад Біблії', 'Переклад Біблії', ['json', 'xml', 'usfx', 'osis', 'txt'], {
    message: 'Можна вибрати кілька файлів. Підходить наш JSON, JSON з bolls.life, XML Zefania, USFX чи OSIS (eBible.org, CrossWire) або текст «вірш на рядок» (VPL). Архів .zip спершу розпакуйте.'
  });
  return list.map(f => { try { return bibles.add(f); } catch (e) { log('переклад', f, e.message); return { file: path.basename(f), error: e.message }; } });
});

// ---------- Фото, відео, музика, шрифти, презентації ----------
handle('media:pick', async () => media.add(await pick('Додати фото й відео', 'Фото й відео', media.extsOf('image', 'video'))));
handle('music:pick', async () => media.add(await pick('Додати фонову музику', 'Музика', media.extsOf('audio'))));
handle('media:add', media.add);
handle('media:delete', media.remove);
handle('media:missing', media.missing);
handle('fonts:add', async list => media.addFonts(list || await pick('Додати шрифт', 'Шрифти', media.FONT_EXTS)));
handle('background:pick', async () => {
  const [f] = await pick('Фонове зображення', 'Зображення', ['jpg', 'jpeg', 'png', 'webp', 'gif'], { many: false });
  if (!f) return null;
  const bytes = await fs.promises.readFile(f);
  if (bytes.length > 80e6) throw new Error('зображення завелике (більше 80 МБ)');
  return { bytes, ext: path.extname(f).slice(1).toLowerCase().replace('jpeg', 'jpg') };
});
handle('background:save', media.saveBackground);
handle('pres:pick', () => pick('Додати презентацію', 'Презентації (PDF, PowerPoint, Keynote)', presentations.EXTS));
handle('pres:toPdf', async src => {
  try { const r = await presentations.toPdf(src); return { ok: true, name: r.name, via: r.via, data: new Uint8Array(r.data) }; }
  catch (e) { return { ok: false, error: e.message, detail: e.detail || '' }; }
});
handle('pres:savePage', media.savePage);
handle('cloud:call', async (op, cfg, ...args) => {
  try {
    if (!['ping', 'create', 'status', 'remove', 'pdf'].includes(op)) throw new Error('bad op');
    return { ok: true, value: await cloud[op](cfg || {}, ...args) };
  } catch (e) { return { ok: false, error: e.message }; }
});

// ---------- Екран ----------
on('live', windows.live.set);
on('video:cmd', cmd => windows.toOutput('video:cmd', cmd));
on('video:status', windows.video.set);
on('output:open', () => { windows.openOutput(); setTimeout(windows.sendDisplays, 800); });
on('output:close', windows.closeOutput);
on('output:display', windows.moveOutput);
on('output:fullscreen', windows.toggleFullscreen);
on('output:key', key => windows.toControl('remote-key', key));
on('displays:refresh', windows.sendDisplays);
handle('clicker:global', clicker.set);

// ---------- Телефон ----------
on('remote:reply', phone.reply);
on('remote:state', phone.setState);
on('remote:style', phone.setStyle);
handle('remote:config', phone.configure);
handle('remote:setPin', phone.setPin);
handle('remote:info', phone.info);

// ---------- Слухання проповідника ----------
const SPEECH = {
  info: () => speech.info(),
  start: o => { speech.start(o || {}); return true; },
  stop: () => { speech.stop(); return true; },
  download: id => { speech.download(String(id)); return true; },
  cancelDownload: () => { speech.cancelDownload(); return true; }
};
handle('speech', (op, arg) => Object.hasOwn(SPEECH, op) ? SPEECH[op](arg) : null);
on('speech:pcm', (gen, bytes) => speech.pcm(gen, bytes));
on('speech:captureFailed', (gen, msg) => speech.captureFailed(gen, String(msg)));
app.on('will-quit', () => { speech.cancelDownload(); speech.stop(); });

// ---------- Інше ----------
handle('clipboard:read', () => clipboard.readText());
handle('clipboard:write', t => { clipboard.writeText(String(t).slice(0, 4000)); return true; });
on('log', msg => log('[вікно]', msg));
on('open:external', url => { if (/^https?:\/\//.test(url)) shell.openExternal(url); });

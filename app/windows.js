// Два вікна: «Пульт» (оператор) і «Екран» (телевізор). Якщо одне впаде, інше працює далі, а впале відновлюється саме.
'use strict';
const { app, BrowserWindow, dialog, screen } = require('electron');
const log = require('./log');
const { src, preload } = require('./paths');

const TEST = !!process.env.SV_TEST;
let control = null, output = null;
let outputDisplay = null;      // id дисплея, на якому стоїть екран
let quitting = false;
let live = null;               // що зараз на екрані (переживає падіння будь-якого вікна)
let video = null;              // останній стан відео на екрані
let session = null;            // стан пульта (для відновлення після перезавантаження)

const alive = w => w && !w.isDestroyed();
const toControl = (channel, ...a) => { if (alive(control)) control.webContents.send(channel, ...a); };
const toOutput = (channel, ...a) => { if (alive(output)) output.webContents.send(channel, ...a); };
const notify = msg => toControl('notify', msg);

// вікна не сповільнюються, навіть коли їх перекрито: показом можуть керувати з телефона чи клікера
const prefs = extra => ({ preload, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false, ...extra });

// ---------- Захист від збоїв ----------
function guard(win, name) {
  const wc = win.webContents;
  wc.on('render-process-gone', (_e, d) => {
    log(`Вікно «${name}» впало:`, d.reason);
    if (d.reason !== 'clean-exit') setTimeout(() => { if (alive(win)) win.reload(); }, 300);
    notify(`Вікно «${name}» перезапущено після збою — все працює далі`);
  });
  let frozen = null;
  win.on('unresponsive', () => {
    log(`Вікно «${name}» не відповідає`);
    clearTimeout(frozen);
    frozen = setTimeout(() => { if (alive(win)) { log('Перезапускаю зависле вікно', name); wc.forcefullyCrashRenderer(); } }, 6000);
  });
  win.on('responsive', () => clearTimeout(frozen));
  wc.setWindowOpenHandler(() => ({ action: 'deny' }));
  wc.on('will-navigate', e => e.preventDefault());
}

// ---------- Пульт ----------
function openControl() {
  control = new BrowserWindow({
    width: 1440, height: 880, minWidth: 1100, minHeight: 680,
    title: 'Світильник — Пульт', backgroundColor: '#15171c',
    webPreferences: prefs()
  });
  guard(control, 'Пульт');
  control.loadFile(src('control.html'), TEST ? { query: { test: '1' } } : {});
  control.webContents.on('did-finish-load', sendDisplays);
  if (TEST) control.webContents.on('console-message', e => console.log('CONSOLE', e.message));
  control.on('close', async e => {
    if (quitting) return;
    e.preventDefault();
    const r = TEST ? { response: 0 } : await dialog.showMessageBox(control, {
      type: 'question', buttons: ['Вийти', 'Скасувати'], defaultId: 1, cancelId: 1,
      message: 'Закрити Світильник?', detail: 'Екран на телевізорі теж вимкнеться. Усі пісні та плани вже збережено.'
    });
    if (r.response === 0) await quit();
  });
  control.on('closed', () => { control = null; });
}
async function quit() {
  try {
    const flush = alive(control) && control.webContents.executeJavaScript('window.flushSave && window.flushSave()');
    await Promise.race([flush, new Promise(r => setTimeout(r, 1500))]);
  } catch (e) { log('flush', e); }
  quitting = true;
  app.quit();
}

// ---------- Екран ----------
const external = () => { const p = screen.getPrimaryDisplay(); return screen.getAllDisplays().find(d => d.id !== p.id) || null; };

function openOutput(displayId) {
  if (output) { output.show(); return; }
  const target = screen.getAllDisplays().find(d => d.id === displayId) || external();
  const win = output = new BrowserWindow({
    title: 'Світильник — Екран (ефір)', backgroundColor: '#000000', show: false, autoHideMenuBar: true,
    webPreferences: prefs({ spellcheck: false }),
    ...(target ? { ...target.bounds, frame: false } : { width: 960, height: 540 })
  });
  outputDisplay = target ? target.id : null;
  win.setMenuBarVisibility(false);
  guard(win, 'Екран');
  win.loadFile(src('output.html'));
  win.once('ready-to-show', () => {
    if (!alive(win)) return;
    win.show();
    if (target) win.setFullScreen(true);
    if (alive(control)) control.focus();
    setTimeout(sendDisplays, 700);
  });
  win.webContents.on('did-finish-load', () => {
    if (!live) return;
    toOutput('render', live);
    // відео після перезапуску вікна продовжується з того ж місця
    const m = live.slide && live.slide.media;
    if (m && m.kind === 'video' && video && video.file === m.file) toOutput('video:cmd', { cmd: 'restore', t: video.t, playing: !video.paused && !video.ended });
  });
  win.on('close', e => {
    // екран закривається лише з пульта, щоб не вимкнути його випадково
    if (!quitting && !win._allowClose) { e.preventDefault(); notify('Екран закривається кнопкою на пульті'); }
  });
  win.on('closed', () => { output = null; outputDisplay = null; sendDisplays(); });
}
function closeOutput() { if (output) { output._allowClose = true; output.close(); } }
function toggleFullscreen() { if (output) { output.setFullScreen(!output.isFullScreen()); setTimeout(sendDisplays, 600); } }

function moveOutput(displayId) {
  const d = screen.getAllDisplays().find(x => x.id === displayId);
  if (!d) return;
  if (!output) return openOutput(displayId);
  const was = output.isFullScreen();
  if (was) output.setFullScreen(false);
  setTimeout(() => {
    if (!output) return;
    output.setBounds(d.bounds);
    output.setFullScreen(true);
    outputDisplay = d.id;
    setTimeout(sendDisplays, 600);
  }, was ? 500 : 0);
}

// ---------- Дисплеї ----------
function sendDisplays() {
  if (!alive(control)) return;
  const primary = screen.getPrimaryDisplay();
  toControl('displays', {
    list: screen.getAllDisplays().map(d => ({
      id: d.id, primary: d.id === primary.id, width: d.size.width, height: d.size.height,
      label: `${d.id === primary.id ? 'Цей комп’ютер' : 'Телевізор / проектор'} — ${d.size.width}×${d.size.height}`
    })),
    current: output ? screen.getDisplayMatching(output.getBounds()).id : null,
    outputOpen: !!output, fullscreen: output ? output.isFullScreen() : false, hasExternal: !!external()
  });
}
function watchDisplays() {
  screen.on('display-added', (_e, d) => {
    log('Підключено екран', d.size);
    notify('Підключено телевізор / проектор — переношу туди екран');
    setTimeout(() => moveOutput(d.id), 1500);
  });
  screen.on('display-removed', (_e, d) => {
    log('Відключено екран', d.size);
    if (output && (outputDisplay === d.id || !external())) {
      output.setFullScreen(false);
      const p = screen.getPrimaryDisplay().workArea;
      setTimeout(() => { if (output) output.setBounds({ x: p.x + 40, y: p.y + 40, width: 640, height: 360 }); }, 400);
      outputDisplay = null;
      notify('Телевізор відключено. Екран тимчасово у маленькому вікні — підключіть кабель знову, і він повернеться сам');
    }
    setTimeout(sendDisplays, 800);
  });
  screen.on('display-metrics-changed', () => setTimeout(sendDisplays, 500));
}

module.exports = {
  control: () => control, output: () => output, toControl, toOutput, notify,
  openControl, openOutput, closeOutput, moveOutput, toggleFullscreen, sendDisplays, watchDisplays,
  quit, isQuitting: () => quitting,
  showControl() { if (!alive(control)) return; if (control.isMinimized()) control.restore(); control.show(); control.focus(); },
  live: { get: () => live, set(state) { live = state; toOutput('render', state); } },
  video: { set(st) { video = st; toControl('video:status', st); } },
  session: { get: () => session, set(s) { session = s; } }
};

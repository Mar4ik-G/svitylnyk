// Клікер: під час показу презентації PageUp/PageDown працюють, навіть коли вікно програми неактивне.
'use strict';
const { app, globalShortcut } = require('electron');
const log = require('./log');
const windows = require('./windows');

const KEYS = ['PageDown', 'PageUp'];
let on = false;

function set(want) {
  want = !!want;
  if (want === on) return on;
  if (want) {
    const ok = KEYS.map(key => {
      try { return globalShortcut.register(key, () => windows.toControl('remote-key', { key, code: key, clicker: true })); }
      catch (e) { log('clicker', e); return false; }
    });
    if (!ok.every(Boolean)) log('clicker: не всі клавіші вдалося зареєструвати');
  } else KEYS.forEach(key => { try { globalShortcut.unregister(key); } catch {} });
  return on = want;
}
app.on('will-quit', () => { try { globalShortcut.unregisterAll(); } catch {} });

module.exports = { set };

// Керування з телефону: сервер (phone-server.js) лише передає команди, а виконує їх пульт — тож стан завжди один.
'use strict';
const { app } = require('electron');
const log = require('./log');
const media = require('./media');
const windows = require('./windows');
const { src } = require('./paths');
const { createRemote } = require('./phone-server');

const waiting = new Map();   // номер команди → хто чекає на відповідь пульта
let seq = 0;

const server = createRemote({
  srcDir: src(), mediaPath: media.pathOf, log,
  onClients: list => windows.toControl('remote:clients', list),
  exec: cmd => new Promise((resolve, reject) => {
    if (!windows.control()) return reject(new Error('Пульт ще не готовий'));
    const id = ++seq;
    const timer = setTimeout(() => { waiting.delete(id); reject(new Error('Пульт не відповів')); }, 15000);
    waiting.set(id, { resolve, timer });
    windows.toControl('remote:cmd', id, cmd);
  })
});
app.on('will-quit', () => { try { server.stop(); } catch {} });

module.exports = {
  reply(id, result) { const w = waiting.get(id); if (w) { clearTimeout(w.timer); waiting.delete(id); w.resolve(result); } },
  setState: json => server.setState(String(json)),
  setStyle: json => server.setStyle(String(json)),
  setPin: pin => server.setPin(pin),
  info: () => server.info(),
  async configure(cfg) {
    try { return { ...(cfg && cfg.enabled ? await server.start(cfg.pin, cfg.secret) : server.stop()), ok: true }; }
    catch (e) { log('remote', e); return { ...server.info(), ok: false, error: e.message }; }
  }
};

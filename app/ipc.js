// Канали між вікнами й головним процесом. Помилка обробника потрапляє в журнал, а вікно отримує відмову.
'use strict';
const { ipcMain } = require('electron');
const log = require('./log');

module.exports = {
  // запит із відповіддю: fn(...аргументи вікна)
  handle(channel, fn) {
    ipcMain.handle(channel, async (_e, ...a) => { try { return await fn(...a); } catch (e) { log('IPC', channel, e); throw e; } });
  },
  // повідомлення без відповіді
  on(channel, fn) {
    ipcMain.on(channel, (_e, ...a) => { try { fn(...a); } catch (e) { log('IPC', channel, e); } });
  },
  // вікно чекає (лише для збереження під час виходу)
  onSync(channel, fn) {
    ipcMain.on(channel, (e, ...a) => { try { e.returnValue = fn(...a); } catch (err) { log('IPC', channel, err); e.returnValue = false; } });
  }
};

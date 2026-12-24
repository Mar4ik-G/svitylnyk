'use strict';
const { Menu, app } = require('electron');
const windows = require('./windows');

const close = () => windows.control() ? windows.control().close() : app.quit();
const sep = { type: 'separator' };

module.exports = function setMenu() {
  const mac = process.platform === 'darwin';
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    ...(mac ? [{ label: 'Світильник', submenu: [{ role: 'about', label: 'Про програму' }, sep, { role: 'hide', label: 'Сховати' }, sep, { label: 'Вийти', accelerator: 'Cmd+Q', click: close }] }] : []),
    { label: 'Файл', submenu: [{ label: 'Вийти', accelerator: mac ? 'Cmd+W' : 'Alt+F4', click: close }] },
    { label: 'Правка', submenu: [{ role: 'undo', label: 'Скасувати' }, { role: 'redo', label: 'Повторити' }, sep, { role: 'cut', label: 'Вирізати' }, { role: 'copy', label: 'Копіювати' }, { role: 'paste', label: 'Вставити' }, { role: 'selectAll', label: 'Виділити все' }] },
    { label: 'Вигляд', submenu: [{ role: 'zoomIn', label: 'Збільшити інтерфейс' }, { role: 'zoomOut', label: 'Зменшити інтерфейс' }, { role: 'resetZoom', label: 'Звичайний розмір' }, sep, { role: 'reload', label: 'Перезавантажити пульт' }, { role: 'toggleDevTools', label: 'Інструменти розробника' }] },
    { label: 'Екран', submenu: [
      { label: 'Відкрити екран', accelerator: 'CmdOrCtrl+O', click: () => windows.openOutput() },
      { label: 'На весь екран / у вікні', accelerator: 'CmdOrCtrl+F', click: () => windows.toggleFullscreen() }
    ] }
  ]));
};

// Де що лежить: файли програми й папка даних користувача.
'use strict';
const path = require('path');
const { app } = require('electron');

const root = path.join(__dirname, '..');
const inData = (...p) => path.join(app.getPath('userData'), ...p);

module.exports = {
  root,
  src: (...p) => path.join(root, 'src', ...p),
  preload: path.join(__dirname, 'preload.js'),
  builtinBibles: path.join(root, 'bibles'),
  dataDir: () => inData(),
  dataFile: () => inData('svitylnyk-data.json'),
  backupDir: () => inData('backups'),
  userBibles: () => inData('bibles'),
  mediaDir: () => inData('media'),
  logFile: () => inData('logs', 'svitylnyk.log')
};

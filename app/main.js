// Світильник — програма для виводу пісень і Біблії на екран (HDMI / проектор).
// Головний процес: запуск і вихід. Решта — у сусідніх файлах (див. README, «Як улаштовано»).
'use strict';
const { app, powerSaveBlocker } = require('electron');

if (process.env.SV_USERDATA) app.setPath('userData', process.env.SV_USERDATA);
// відео на екрані запускається без кліку по самому вікну екрана
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
// Windows інколи вважає вікно на телевізорі закритим іншим вікном і перестає його малювати
if (process.platform === 'win32') app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion');

const log = require('./log');
const media = require('./media');
const windows = require('./windows');
media.register();

function start() {
  log('Старт', app.getVersion(), process.platform, process.versions.electron);
  media.serve(require('./bibles').fileOf);
  require('./channels');
  windows.openControl();                                  // спершу пульт — решта, поки він завантажується
  if (!process.env.SV_NO_OUTPUT) windows.openOutput();    // тести без вікна екрана
  require('./menu')();
  windows.watchDisplays();
  // без відеокарти все малює процесор — на слабкому ноутбуці це перша причина затримок
  app.once('gpu-info-update', () => { const g = app.getGPUFeatureStatus(); log('Відеокарта:', g.gpu_compositing, '· відео:', g.video_decode); });
  // не даємо комп’ютеру вимкнути екран або заснути під час служіння
  try { powerSaveBlocker.start('prevent-display-sleep'); } catch (e) { log('powerSave', e); }
  if (process.env.SV_TEST_FILE) runTest();
}
async function runTest() {
  const { dataFile, backupDir } = require('./paths');
  const ready = () => windows.control().webContents.executeJavaScript('window.__ready === true').catch(() => false);
  for (let i = 0; i < 300 && !(await ready()); i++) await new Promise(r => setTimeout(r, 100));   // пульт завантажив дані й намалював вкладки
  await new Promise(r => setTimeout(r, 1000));
  try {
    await require(process.env.SV_TEST_FILE)({ app, log, dataFile, backupDir, quitSafely: windows.quit, control: windows.control, output: windows.output, getLastState: windows.live.get });
  } catch (e) { console.log('TEST FAIL', e.stack); app.exit(1); }
}

if (!process.env.SV_TEST && !app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', windows.showControl);
  app.on('before-quit', e => { if (!windows.isQuitting() && windows.control()) { e.preventDefault(); windows.control().close(); } });
  app.on('window-all-closed', () => app.quit());
  app.whenReady().then(start);
}

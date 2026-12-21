const fs = require('fs');
const sleep = ms => new Promise(r => setTimeout(r, ms));
module.exports = async ({ control, output, quitSafely }) => {
  const js = c => control().webContents.executeJavaScript(`(async () => { ${c} })()`);
  const shot = async n => { await sleep(1200); await js(`$('toast').classList.add('hidden')`); fs.writeFileSync(`/tmp/shot-${n}.png`, (await control().capturePage()).toPNG()); };
  const tv = async n => { await sleep(300); fs.writeFileSync(`/tmp/shot-${n}.png`, (await output().capturePage()).toPNG()); };
  const D = '/home/claude/mediatest/';
  await js(`closeHelp();
    await addMediaResults(await api.addMediaPaths(['${D}Афіша.jpg', '${D}Боком.jpg', '${D}Молодіжне.jpg', '${D}Свідчення.mp4']));
    setTab('media'); renderMediaList(); await loadItem({ type: 'media' }, { sel: 0 }); goLive(0, 0); sel = selEnd = 1; renderSlides(); renderMonitors();`);
  await sleep(2500);
  await shot('25-vertical');            // вертикальна афіша на екрані, фото боком у перегляді
  await tv('25b-tv-vertical');
  await js(`photoAction('prev', 'rotr');`);
  await js(`photoAction('live', 'zin'); photoAction('live', 'zin'); photoAction('live', 'zin');`);
  await js(`const m = data.media[0]; m.py = -0.12; applyMediaChange(m, true);`);
  await shot('26-rotated-zoomed');
  await tv('26b-tv-zoomed');
  await js(`openCdSettings(); $('cdTitle').value = 'Служіння почнеться через'; $('cdMsgs').value = 'Будь ласка, вимкніть звук телефонів\\nЛаскаво просимо до церкви!\\nПісля служіння — спільний обід'; $('cdEvery').value = '8'; $('cdQuiet').value = '30'; $('cdEnd').value = '';`);
  await shot('27-cd-settings');
  await js(`saveCdSettings(); startCountdown(Date.now() + 4 * 60000 + 59000);`);
  await shot('28-cd-message');
  await tv('28b-tv-message');
  await js(`startCountdown(Date.now() + 25500);`);
  await sleep(600);
  await tv('29-tv-quiet');
  await quitSafely();
};

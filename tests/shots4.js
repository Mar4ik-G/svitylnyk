const fs = require('fs');
const sleep = ms => new Promise(r => setTimeout(r, ms));
module.exports = async ({ control, quitSafely }) => {
  const js = c => control().webContents.executeJavaScript(`(async () => { ${c} })()`);
  const shot = async n => { await sleep(1100); fs.writeFileSync(`/tmp/shot-${n}.png`, (await control().capturePage()).toPNG()); };
  await js(`closeHelp(); const sid = data.songs[0].id; await loadItem({ type: 'song', id: sid }); goLive(3, 3); $('toast').classList.add('hidden');`);
  await shot('v13-songs');
  await js(`setTab('bible'); await goToRef('Ів 3:16'); $('toast').classList.add('hidden');`);
  await shot('v13-bible');
  console.log('ERR', await js('return window.__errCount || 0'));
  await quitSafely();
};

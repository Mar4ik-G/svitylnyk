const fs = require('fs');
const sleep = ms => new Promise(r => setTimeout(r, ms));
module.exports = async ({ control, quitSafely }) => {
  const js = c => control().webContents.executeJavaScript(`(async () => { ${c} })()`);
  const shot = async n => { await sleep(1200); fs.writeFileSync(`/tmp/shot-${n}.png`, (await control().capturePage()).toPNG()); };
  await js(`closeHelp(); const sid = data.songs[0].id;
    await loadItem({ type: 'song', id: sid }); goLive(3, 3);
    $('freeText').value = 'Сьогодні о 18:00 — молодіжне зібрання'; await showFreeText();
    setTab('bible'); await goToRef('Пс 23:1'); showTarget(); await goToRef('Ів 3:16'); showTarget(); $('toast').classList.add('hidden');`);
  await shot('2-bible');
  await js(`$('bibleSel').value = bibleList.find(b => b.id.includes('npu')).id; await $('bibleSel').onchange({ target: $('bibleSel') }); await goToRef('Мт 5:3'); showTarget(); $('toast').classList.add('hidden');`);
  await shot('4-translations');
  await js(`setTab('songs'); await loadItem({ type: 'song', id: data.songs[0].id }); goLive(3, 3); $('toast').classList.add('hidden');`);
  await shot('1-songs');
  await quitSafely();
};

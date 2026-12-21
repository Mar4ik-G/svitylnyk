const fs = require('fs');
const sleep = ms => new Promise(r => setTimeout(r, ms));
module.exports = async ({ control, quitSafely }) => {
  const js = c => control().webContents.executeJavaScript(`(async () => { ${c} })()`);
  const shot = async n => { await sleep(1000); fs.writeFileSync(`/tmp/shot-${n}.png`, (await control().capturePage()).toPNG()); };
  await js(`closeHelp(); const sid = data.songs[0].id;
    setTab('bible'); await goToRef('Пс 23:1'); showTarget(); await goToRef('Ів 3:16'); showTarget();
    $('freeText').value = 'Сьогодні о 18:00 — молодіжне зібрання'; await showFreeText();
    setTab('songs'); await loadItem({ type: 'song', id: sid }); goLive(3, 3); $('toast').classList.add('hidden');`);
  for (const t of ['dark', 'light', 'navy', 'contrast']) {
    await js(`data.settings.uiTheme = '${t}'; applyUiTheme(); $('toast').classList.add('hidden');`);
    await shot('theme-' + t);
  }
  await js(`data.settings.uiTheme = 'dark'; applyUiTheme(); data.settings.layout = { left: 300, right: 290 }; applyColumns(); refreshMonitorSize();`);
  await shot('narrow');
  // перевірка перетягування мишкою
  const g = await js(`const r = document.querySelector('.panel.right > .gutter').getBoundingClientRect(); return [r.left + 4, r.top + r.height / 2]`);
  const wc = control().webContents;
  wc.sendInputEvent({ type: 'mouseDown', x: Math.round(g[0]), y: Math.round(g[1]), button: 'left', clickCount: 1 });
  for (let i = 1; i <= 10; i++) { wc.sendInputEvent({ type: 'mouseMove', x: Math.round(g[0]) - i * 15, y: Math.round(g[1]), button: 'left' }); await sleep(30); }
  wc.sendInputEvent({ type: 'mouseUp', x: Math.round(g[0]) - 150, y: Math.round(g[1]), button: 'left', clickCount: 1 });
  await sleep(500);
  console.log('RIGHT WIDTH after drag', await js(`return [data.settings.layout.right, Math.round(document.querySelector('.panel.right').getBoundingClientRect().width), window.__errCount || 0]`));
  await js(`$('styleDrawer').classList.remove('hidden');`);
  await shot('picker');
  await quitSafely();
};

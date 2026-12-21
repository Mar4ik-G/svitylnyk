const fs = require('fs');
const sleep = ms => new Promise(r => setTimeout(r, ms));
module.exports = async ({ control, quitSafely }) => {
  const wc = control().webContents;
  const js = c => wc.executeJavaScript(`(async () => { ${c} })()`);
  await js(`closeHelp(); $('helpModal').classList.add('hidden');
    const add = (title, author) => { const s = { id: uid(), title, author, text: 'Куплет 1\\n' + title + '\\nТи — моя сила й надія\\n\\nПриспів\\nАлілуя, алілуя\\nСлава Тобі навіки', created: Date.now() }; data.songs.push(s); return s; };
    const ids = [add('Великий Бог', 'Hillsong UA'), add('Благодать', ''), add('Ти добрий', 'Слово Життя'), add('Святий Дух, прийди', '')].map(s => s.id);
    data.pins = [data.songs[0].id, ...ids.slice(0, 3)];
    save(); setTab('songs'); renderSongList(); renderPinned();
    await loadItem({ type: 'song', id: data.songs[0].id }); goLive(1, 1); sel = selEnd = 2; renderSlides(); renderMonitors();`);
  await sleep(1500);
  const shot = async n => { await js(`$('toast').classList.add('hidden')`); await sleep(400); fs.writeFileSync(`/tmp/skin-${n}.png`, (await control().capturePage()).toPNG()); };
  await shot('0-current');
  for (const n of ['studio', 'light', 'big']) {
    const raw = fs.readFileSync(`${__dirname}/skins/${n}.css`, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    const css = raw.replace(/([^{}]+)\{/g, (m, sel) => sel.split(',').map(x => { x = x.trim(); return x.startsWith('body') ? 'html ' + x.replace(/^body/, 'body[data-ui]') : 'html body[data-ui] ' + x; }).join(', ') + ' {');
    const key = await wc.insertCSS(css);
    await js(`window.dispatchEvent(new Event('resize')); renderMonitors();`); await sleep(900);
    await shot(n);
    await wc.removeInsertedCSS(key);
  }
  await quitSafely();
};

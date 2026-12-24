// «Стрес-клікер»: справжні кліки мишкою і клавіші по всьому пульту
const fs = require('fs');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const FX = process.env.SV_FIXTURES || '/home/claude';
module.exports = async ({ control, output, dataFile, quitSafely }) => {
  const wc = control().webContents;
  const js = c => wc.executeJavaScript(`(async () => { ${c} })()`);
  const results = [];
  const check = (name, ok, info = '') => { results.push(ok); console.log(`${ok ? '✅' : '❌'} ${name}${info ? ' — ' + info : ''}`); };
  const click = async (x, y, count = 1) => {
    for (let c = 1; c <= count; c++) {
      wc.sendInputEvent({ type: 'mouseDown', x, y, button: 'left', clickCount: c });
      wc.sendInputEvent({ type: 'mouseUp', x, y, button: 'left', clickCount: c });
    }
  };
  const key = k => { wc.sendInputEvent({ type: 'keyDown', keyCode: k }); wc.sendInputEvent({ type: 'char', keyCode: k }); wc.sendInputEvent({ type: 'keyUp', keyCode: k }); };
  const center = sel => js(`const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return null; e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); return [Math.round(r.left + r.width / 2), Math.round(r.top + r.height / 2)]`);
  const outText = () => output().webContents.executeJavaScript(`(() => { const l = [...document.querySelectorAll('.sv-layer')].find(x => getComputedStyle(x).opacity === '1'); return l ? l.innerText : ''; })()`);

  await js(`await addMediaResults(await api.addMediaPaths(['${FX}/mediatest/photo1.jpg', '${FX}/mediatest/photo2.jpg', '${FX}/mediatest/video.mp4'])); data.media.push({ id: 'tc', kind: 'text', name: 'Оголошення', text: 'Оголошення', loop: true });`);
  await js(`closeHelp(); for (let i = 0; i < 40; i++) data.songs.push({ id: 'm' + i, title: 'Пісня ' + i, author: '', text: 'Куплет:\\nРядок ' + i + '\\n\\nПриспів:\\nАлилуя', created: Date.now() }); renderSongList();`);

  // --- точкові перевірки виправлених багів ---
  await js(`await loadItem({ type: 'song', id: data.songs.find(s => s.title === 'В Тебе я нуждаюсь').id });`);
  let p = await center('.slide:nth-child(3)');
  await click(p[0], p[1], 2); await sleep(500);
  check('Подвійний клік мишкою показує саме цей слайд', (await js('return live.index')) === 2);
  p = await center('#btnNext'); await click(p[0], p[1]); await sleep(300);
  check('Кнопка «Далі» мишкою: +1 слайд', (await js('return live.index')) === 3);
  key('Space'); await sleep(300);
  check('Після кліку по «Далі» Пробіл перемикає рівно на 1 (без подвійного)', (await js('return live.index')) === 4);
  key('Return'); await sleep(300);
  check('Enter показує слайд із перегляду (наступний)', (await js('return live.index')) === 5);
  await js(`data.plans = []; data.settings.activePlan = null; setTab('bible'); await goToRef('Ів 3:16'); showTarget(); await addToPlan();`);
  check('«В план» додає вірш, що на екрані (а не наступний)', (await js('return activePlan().items[0].title')) === 'Від Івана 3:16', await js('return activePlan().items[0].title'));
  await js(`setTab('songs')`);

  // --- випадкові кліки ---
  const SKIP = ['btnBgImg', 'btnBgImg2', 'btnBibleImport', 'btnEdFile', 'btnEdImport', 'edFile', 'btnOutput', 'btnAddMedia', 'btnImportBook', 'btnAddPres', 'btnAddFont', 'remoteOn', 'remoteNewPin'];
  const SKIP_TEXT = ['файл', 'папку', 'holychords'];
  let clicks = 0, keys = 0, typed = 0;
  const rnd = n => Math.floor(Math.random() * n);
  const keysList = ['Right', 'Left', 'Space', 'Return', 'Escape', 'B', '1', '3', 'Up', 'Down'];
  const t0 = Date.now();
  for (let i = 0; i < 1500; i++) {
    const r = Math.random();
    if (r < 0.7) {
      const target = await js(`
        const skip = ${JSON.stringify(SKIP)}, skipText = ${JSON.stringify(SKIP_TEXT)};
        const els = [...document.querySelectorAll('button, .list li, .slide, summary, input[type=checkbox], select')].filter(e => {
          if (e.disabled || skip.includes(e.id)) return false;
          if (skipText.some(t => (e.textContent || '').toLowerCase().includes(t))) return false;
          const rc = e.getBoundingClientRect(); if (rc.width < 4 || rc.height < 4) return false;
          const x = rc.left + rc.width / 2, y = rc.top + rc.height / 2;
          if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) return false;
          const top = document.elementFromPoint(x, y); return top && (top === e || e.contains(top));
        });
        if (!els.length) return null;
        const e = els[Math.floor(Math.random() * els.length)]; const rc = e.getBoundingClientRect();
        return [Math.round(rc.left + rc.width / 2), Math.round(rc.top + rc.height / 2), (e.id || e.className || e.tagName) + ''];`);
      if (target) { await click(target[0], target[1], Math.random() < 0.15 ? 2 : 1); clicks++; }
    } else if (r < 0.93) { key(keysList[rnd(keysList.length)]); keys++; }
    else {
      await js(`const f = document.activeElement; if (f && (f.tagName === 'INPUT' && ['text','search',''].includes(f.type) || f.tagName === 'TEXTAREA')) { f.value += 'Тест ' + ${i} + (Math.random() < .3 ? '\\n\\n' : ' '); f.dispatchEvent(new Event('input', { bubbles: true })); }`);
      typed++;
    }
    if (i % 25 === 0) await sleep(30);
  }
  await sleep(1500);
  const errs = await js('return window.__errCount || 0');
  check(`1500 випадкових дій (${clicks} кліків, ${keys} клавіш, ${typed} введень) без помилок`, errs === 0, `помилок: ${errs}, ${Math.round((Date.now() - t0) / 1000)} с`);
  // стан цілісний
  await js(`document.querySelectorAll('.modal').forEach(m => m.classList.add('hidden')); flushSave();`);
  const d = JSON.parse(fs.readFileSync(dataFile(), 'utf8'));
  check('Файл бібліотеки цілий після стрес-клікера', Array.isArray(d.songs) && d.songs.length >= 2 && d.songs.every(s => s.id && typeof s.text === 'string'), `пісень: ${d.songs.length}`);
  check('Ефір живий після стрес-клікера', typeof (await outText()) === 'string');
  check('Пульт відповідає', (await js('return 1 + 1')) === 2);
  console.log(results.every(Boolean) ? 'MONKEY PASS' : 'MONKEY FAIL');
  await quitSafely();
};

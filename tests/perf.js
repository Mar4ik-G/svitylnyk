// Вимірювання швидкодії. Запуск: tests/perf.sh [папка з даними]
// Затримка «клік → телевізор», блокування пульта, запис на диск, пошук, пам'ять.
const { monitorEventLoopDelay } = require('perf_hooks');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const med = a => { const s = [...a].sort((x, y) => x - y); return s[s.length >> 1] || 0; };
const max = a => Math.max(0, ...a);
const f = n => Math.round(n * 10) / 10;

module.exports = async ({ app, control, output, quitSafely }) => {
  const js = c => control().webContents.executeJavaScript(`(async () => { ${c} })()`);
  const oj = c => output().webContents.executeJavaScript(`(() => { ${c} })()`);
  const out = {}; const put = (k, v) => { out[k] = v; console.log(`PERF ${k}: ${typeof v === 'object' ? JSON.stringify(v) : v}`); };
  const loop = monitorEventLoopDelay({ resolution: 5 }); loop.enable();
  const mainMax = () => { const v = f(loop.max / 1e6); loop.reset(); return v; };
  if (global.__svStartup) put('запуск до готового пульта, мс', await global.__svStartup);

  await js(`$('helpModal').classList.add('hidden'); $('askModal').classList.add('hidden');
    window.__lt = []; new PerformanceObserver(l => { for (const e of l.getEntries()) __lt.push(e.duration); }).observe({ entryTypes: ['longtask'] });
    window.__now = () => performance.timeOrigin + performance.now();`);
  await oj(`const r = SV.render; window.__r = 0; SV.render = (...a) => { const x = r(...a); window.__r = performance.timeOrigin + performance.now(); return x; }; return 1;`);
  const longs = async () => js('const a = window.__lt.slice(); window.__lt.length = 0; return a;');
  await sleep(1500); await longs(); mainMax();

  // --- кліки по віршах: від натискання до намальованого екрана ---
  await js(`await loadItem({ type: 'bible', bibleId: data.settings.bibleId, book: 39, ch: 5 }, { sel: 0 });`);
  await sleep(600); await longs(); mainMax();
  const sync = [], lat = [];
  for (let i = 0; i < 20; i++) {
    const [t0, d] = await js(`const t = __now(); goLive(${i}, ${i}); return [t, __now() - t];`);
    let r = 0; for (let k = 0; k < 200; k++) { r = await oj('return window.__r'); if (r > t0) break; await sleep(5); }
    sync.push(d); lat.push(r - t0); await sleep(250);
  }
  await sleep(800);
  const l1 = await longs();
  put('вірш на екран, мс (середнє / найгірше)', `${f(med(lat))} / ${f(max(lat))}`);
  put('пульт зайнятий на клік, мс', `${f(med(sync))} / ${f(max(sync))}`);
  put('довгі завдання пульта за 20 кліків, мс', `${f(l1.reduce((a, b) => a + b, 0))} (найдовше ${f(max(l1))})`);
  put('головний процес зависав до, мс', mainMax());

  // --- повзунок оформлення ---
  const st = await js(`const a = []; for (let i = 0; i < 15; i++) { style().fontSize = 80 + i; const t = performance.now(); onStyleChange(); a.push(performance.now() - t); await new Promise(r => setTimeout(r, 30)); } return a;`);
  await sleep(1200); await longs();
  put('рух повзунка вигляду, мс', `${f(med(st))} / ${f(max(st))}`); mainMax();

  // --- велика бібліотека пісень ---
  await js(`for (let i = 0; i < 3000; i++) data.songs.push({ id: 'pf' + i, title: 'Пісня про благодать ' + i, author: 'Автор ' + (i % 40), text: ('Куплет:\\nТи мій Господь, Ти моя сила ' + i + '\\nІ я співаю про любов Твою\\n\\nПриспів:\\nАлилуя, алилуя, слава Богу навіки\\n').repeat(3), created: i });
    ${'if (typeof songsChanged === "function") songsChanged();'} setTab('songs');`);
  await sleep(500); await longs();
  put('пошук серед 3000 пісень, мс', f(med(await js(`const a = []; for (const q of ['с','сп','спі','спів','співаю','благодать 77','']) { $('songSearch').value = q; const t = performance.now(); renderSongList(); a.push(performance.now() - t); await new Promise(r => setTimeout(r, 20)); } return a;`))));
  put('відкрити пісню, мс', f(med(await js(`const a = []; for (let i = 0; i < 8; i++) { const t = performance.now(); await loadItem({ type: 'song', id: 'pf' + i * 9 }); a.push(performance.now() - t); await new Promise(r => setTimeout(r, 20)); } return a;`))));
  await sleep(1000); await longs(); mainMax();
  await js(`save(true)`); await sleep(1500);
  put('запис бібліотеки: головний процес зависав до, мс', mainMax());

  // --- пошук у Біблії ---
  await js(`setTab('bible')`); await sleep(100);
  const w0 = Date.now(); await js(`await warmBibleSearch()`); put('підготовка пошуку в Біблії, мс', Date.now() - w0);
  await sleep(300); const l2 = await longs();
  put('  з них пульт завмирав, мс', `${f(l2.reduce((a, b) => a + b, 0))} (найдовше ${f(max(l2))})`);
  const bs = await js(`const a = []; for (const q of ['так Бог полюбив світ', 'блажені лагидні', 'Господь мій пастир', 'не бійся бо Я з тобою']) { const t = performance.now(); await runBibleSearch(q, null); a.push(performance.now() - t); await new Promise(r => setTimeout(r, 30)); } return a;`);
  put('пошук цитати, мс', `${f(med(bs))} / ${f(max(bs))}`);
  const l3 = await longs(); put('  пульт завмирав під час пошуку, мс', f(max(l3)));
  await js(`await lsQuote('блаженні вбогі духом бо їхнє царство небесне')`); await sleep(1500);

  // --- пам'ять ---
  const m = app.getAppMetrics(); const mb = p => Math.round((p.memory.privateBytes || p.memory.workingSetSize) / 1024);
  put("пам'ять, МБ", { разом: m.reduce((s, p) => s + mb(p), 0), пульт: mb(m.find(p => p.pid === control().webContents.getOSProcessId()) || { memory: {} }), екран: mb(m.find(p => p.pid === output().webContents.getOSProcessId()) || { memory: {} }), головний: mb(m.find(p => p.type === 'Browser')) });
  put('помилок', await js('return window.__errCount || 0'));
  if (process.env.SV_RESULT) require('fs').writeFileSync(process.env.SV_RESULT, JSON.stringify(out, null, 1));
  await quitSafely();
};

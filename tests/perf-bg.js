// Швидкість показу з фоновим фото, запуск: tests/perf-bg.sh. Для кожного вигляду показує кілька віршів і рахує:
// скільки минає від натискання до кадру з новими словами і скільки роботи процесора коштує один показ.
// Робота процесора важливіша: швидкий комп'ютер її не помітить, а на слабкому саме вона стає затримкою.
const fs = require('fs');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const med = a => { const s = [...a].sort((x, y) => x - y); return Math.round(s[s.length >> 1] || 0); };
const CLICKS = +process.env.SV_CLICKS || 8;

module.exports = async ({ app, control, output, quitSafely }) => {
  const js = c => control().webContents.executeJavaScript(`(async () => { ${c} })()`);
  const oj = c => output().webContents.executeJavaScript(`(async () => { ${c} })()`);
  const cpu = () => { const o = {}; for (const m of app.getAppMetrics()) { const k = m.pid === output().webContents.getOSProcessId() ? 'екран' : m.pid === control().webContents.getOSProcessId() ? 'пульт' : m.type === 'GPU' ? 'графіка' : m.type === 'Browser' ? 'головний' : 'інше'; o[k] = (o[k] || 0) + m.cpu.cumulativeCPUUsage * 1000; } return o; };
  await js(`$('helpModal').classList.add('hidden'); $('askModal').classList.add('hidden');
    window.__now = () => performance.timeOrigin + performance.now();
    await loadItem({ type: 'bible', bibleId: data.settings.bibleId, book: 39, ch: 5 }, { sel: 0 }); return 1;`);
  await oj(`window.__f = { in: 0, frame: 0 }; const now = () => performance.timeOrigin + performance.now();
    const r = SV.render; SV.render = (...a) => { const x = r(...a); const f = window.__f = { in: now(), frame: 0 }; requestAnimationFrame(() => requestAnimationFrame(() => { f.frame = now(); })); return x; }; return 1;`);
  const b64 = fs.readFileSync(process.env.SV_PHOTO).toString('base64');
  const url = await js(`const b = '${b64}'; return api.saveBackground ? api.saveBackground(Uint8Array.from(atob(b), c => c.charCodeAt(0)), 'jpg') : 'data:image/jpeg;base64,' + b;`);
  const cases = [['без фото', { bgImage: '' }], ['фото', { bgImage: url }], ['фото з розмиттям', { bgImage: url, bgBlur: 12, bgSaturate: 80, bgVignette: 40 }]];
  const idle = {};
  for (const [name, st] of cases) {
    await js(`Object.assign(style(), { bgImage: '', bgBlur: 0, bgSaturate: 100, bgVignette: 0 }, ${JSON.stringify(st)}); onStyleChange(); goLive(20, 20); return 1;`);
    await sleep(2000);
    const c0 = cpu(); await sleep(1500); const c1 = cpu();   // спокій: на екрані щось є, нічого не натискають
    const rest = Object.fromEntries(Object.keys(c1).map(k => [k, (c1[k] - (c0[k] || 0)) / 1.5]));
    const first = [], busy = [], a = cpu();
    for (let i = 0; i < CLICKS; i++) {
      const [t0, d] = await js(`const t = __now(); goLive(${i}, ${i}); return [t, __now() - t];`); busy.push(d);
      await sleep(600);
      const f = await oj('return window.__f'); first.push(f.in > t0 && f.frame ? f.frame - t0 : 999);
    }
    const b = cpu(), per = {};   // разом із тим, що програма робить і без натискань: анімація в пульті теж забирає час у показу
    for (const k in b) { const v = (b[k] - (a[k] || 0)) / CLICKS; if (k !== 'інше') per[k] = Math.max(0, Math.round(v)); }
    const sum = Object.values(per).reduce((x, y) => x + y, 0);
    console.log(`PERF ${name}: слова на екрані за ${med(first)} мс (найгірше ${Math.round(Math.max(...first))}), пульт зайнятий ${med(busy)} мс, процесор на один показ (0,6 с) ${sum} мс ${JSON.stringify(per)}; у спокої ${Math.round(Object.values(rest).reduce((x, y) => x + y, 0) / 10)}% ${JSON.stringify(Object.fromEntries(Object.entries(rest).map(([k, v]) => [k, Math.round(v / 10)])))}`);
  }
  await quitSafely();
};

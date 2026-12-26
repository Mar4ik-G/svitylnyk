// Готовий фон (render.js, flatBackground): на вигляд такий самий, як звичайний CSS, і не переробляється без потреби.
const fs = require('fs');
const sleep = ms => new Promise(r => setTimeout(r, ms));
module.exports = async ({ control, output, quitSafely }) => {
  const js = c => control().webContents.executeJavaScript(`(async () => { ${c} })()`);
  const oj = c => output().webContents.executeJavaScript(`(async () => { ${c} })()`);
  const results = [], check = (name, ok, info = '') => { results.push(!!ok); console.log(`${ok ? '✅' : '❌'} ${name}${info !== '' ? ' — ' + info : ''}`); };
  const flat = () => oj(`return document.querySelector('.sv-stage').classList.contains('sv-flatted')`);
  const wait = async want => { for (let i = 0; i < 60; i++) { if (await flat() === want) return true; await sleep(50); } return false; };
  const shot = async () => (await output().webContents.capturePage()).toBitmap();
  const diff = (a, b) => { let s = 0, m = 0; for (let i = 0; i < a.length; i++) { const d = Math.abs(a[i] - b[i]); s += d; if (d > m) m = d; } return [s / a.length, m]; };
  await js(`closeHelp(); $('helpModal').classList.add('hidden');`);
  const b64 = fs.readFileSync(process.env.SV_FIXTURES + '/mediatest/photo2.jpg').toString('base64');   // 4:3 — перевіряє й обрізання країв
  const url = await js(`return api.saveBackground(Uint8Array.from(atob('${b64}'), c => c.charCodeAt(0)), 'jpg')`);
  for (const [name, st] of [['фото', {}], ['затемнення кольором', { bgDim: 0.5, bgDimColor: '#204080' }], ['розмиття, насиченість, краї', { bgBlur: 14, bgSaturate: 40, bgVignette: 70 }]]) {
    await js(`Object.assign(style(), { bgImage: '${url}', bgDim: 0.35, bgDimColor: '#000000', bgBlur: 0, bgSaturate: 100, bgVignette: 0 }, ${JSON.stringify(st)}); onStyleChange();`);
    await sleep(120); const ok = await wait(true); await sleep(200);
    const a = await shot(); await oj(`document.querySelector('.sv-stage').classList.remove('sv-flatted')`); await sleep(500);
    const b = await shot(), [avg, max] = diff(a, b); await oj(`document.querySelector('.sv-stage').classList.add('sv-flatted')`);
    check(`${name}: готовий фон такий самий, як CSS`, ok && a.length === b.length && avg < 1.5, `середня різниця ${avg.toFixed(2)} з 255, найбільша ${max}`);
  }
  check('Розмір картинки — як екран', await oj(`const c = document.querySelector('.sv-flat'); return c.width === Math.round(innerWidth * devicePixelRatio) && c.height === Math.round(innerHeight * devicePixelRatio)`));
  await oj(`window.__n = 0; const d = CanvasRenderingContext2D.prototype.drawImage; CanvasRenderingContext2D.prototype.drawImage = function (...a) { window.__n++; return d.apply(this, a); }`);
  await js(`await loadItem({ type: 'bible', bibleId: data.settings.bibleId, book: 39, ch: 5 }, { sel: 0 }); for (let i = 0; i < 5; i++) { goLive(i, i); await new Promise(r => setTimeout(r, 60)); } style().fontSize += 5; style().textColor = '#ffeeaa'; onStyleChange();`);
  await sleep(600);
  check('Нові слова й розмір шрифту фон не переробляють', (await oj('return window.__n')) === 0 && await flat());
  await js(`style().bgDim = 0.6; onStyleChange();`); await sleep(100);
  check('Зміна фону: одразу видно, картинка оновлюється слідом', await wait(true) && (await sleep(500), (await oj('return window.__n')) === 1), await oj('return window.__n'));
  const gif = await js(`return api.saveBackground(Uint8Array.from(atob('R0lGODlhAQABAIAAAP8AAP///yH5BAAAAAAALAAAAAABAAEAAAICRAEAOw=='), c => c.charCodeAt(0)), 'gif')`);
  await js(`style().bgImage = '${gif}'; onStyleChange();`); await sleep(600);
  check('Рухомий фон (gif) лишається браузеру', !(await flat()));
  await js(`style().bgImage = 'svmedia://media/nema.jpg'; onStyleChange();`); await sleep(600);
  check('Фото зникло — екран працює на кольорі', !(await flat()));
  await js(`style().bgImage = ''; onStyleChange(); goLive(1, 1);`); await sleep(500);
  check('Без фото картинки немає', !(await flat()) && (await oj(`return document.querySelector('.sv-flat').width`)) === 1);
  check('Помилок у пульті немає', (await js('return window.__errCount || 0')) === 0);
  console.log(results.every(Boolean) ? 'BGFLAT PASS' : 'BGFLAT FAIL');
  await quitSafely();
};

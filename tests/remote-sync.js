// Телефон і комп'ютер бачать однаковий список слайдів, навіть коли на комп'ютері додали вірші, переставили чи сховали слайди.
// Запуск: SV_TEST=1 SV_USERDATA=$(mktemp -d) SV_TEST_FILE=$PWD/tests/remote-sync.js electron . --no-sandbox
const fs = require('fs');
const { BrowserWindow } = require('electron');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const shot = require('./shot.js');
module.exports = async ({ control, quitSafely }) => {
  const js = c => control().webContents.executeJavaScript(`(async () => { ${c} })()`);
  const res = []; const check = (n, ok, i = '') => { res.push(!!ok); console.log(`${ok ? '✅' : '❌'} ${n}${i !== '' ? ' — ' + i : ''}`); };
  const waitFor = async (fn, ms = 6000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { try { if (await fn()) return true; } catch {} await sleep(150); } return false; };
  await js(`closeHelp(); $('helpModal').classList.add('hidden');
    window.__auto = setInterval(() => { if (!$('askModal').classList.contains('hidden')) { const b = $('askButtons').querySelector('.primary') || $('askButtons').lastChild; b.click(); } }, 80);
    const pg = k => ({ f: 'test/p-' + k + '.jpg', t: 'test/p-' + k + '.jpg', w: 1920, h: 1080 });
    data.presentations.push({ id: 'ptest', name: 'Чиє це?', pages: Array.from({ length: 15 }, (_, k) => pg(k + 1)), inserts: [], skip: [] });
    data = normalizeData(data); data.settings.remoteEnabled = true; await applyRemote();
    setTab('pres'); await loadItem({ type: 'pres', id: 'ptest' }); goLive(10, 10);`);
  const port = await js(`return remoteInfoCache.port`), pin = await js(`return data.settings.remotePin`);
  const ph = new BrowserWindow({ width: 430, height: 930, show: true, webPreferences: { backgroundThrottling: false, partition: 'phone-sync' } });
  ph.webContents.setUserAgent('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1');
  await ph.loadURL(`http://127.0.0.1:${port}/?k=${pin}`); await sleep(1500);
  const tj = c => ph.webContents.executeJavaScript(`(async () => { ${c} })()`);
  if (await tj(`return !!document.querySelector('[data-mode="full"]')`)) { await tj(`document.querySelector('[data-mode="full"]').click()`); await sleep(1000); }
  const phoneLive = () => tj(`const t = [...document.querySelectorAll('#view .tile')]; const i = t.findIndex(x => x.classList.contains('live')); return { n: t.length, i, num: i >= 0 ? t[i].querySelector('.num').textContent : '' }`);
  const deskLive = () => js(`return { label: live.slide.label, index: live.index, n: slides.length }`);

  check('Спочатку: на телефоні 15 слайдів, на екрані 11-й', await waitFor(async () => { const p = await phoneLive(); return p.n === 15 && p.i === 10 && p.num === '11'; }), JSON.stringify(await phoneLive()));
  // на комп'ютері додали 3 вірші після слайда 4 (як у вашій презентації)
  await js(`const p = data.presentations[0]; p.inserts.push({ id: 'bX', after: 4, bibleId: data.settings.bibleId, book: 0, ch: 2, v1: 15, v2: 15 }, { id: 'bY', after: 4, bibleId: data.settings.bibleId, book: 48, ch: 4, v1: 28, v2: 28 }, { id: 'bZ', after: 4, bibleId: data.settings.bibleId, book: 19, ch: 6, v1: 6, v2: 6 });
    if (p.order) { const k = p.order.indexOf('p3'); p.order.splice(k + 1, 0, 'bX', 'bY', 'bZ'); }
    save(); await presRefresh(p);`);
  const d1 = await deskLive();
  check('На комп’ютері: 18 слайдів, на екрані досі «Слайд 11»', d1.n === 18 && d1.label === 'Слайд 11', JSON.stringify(d1));
  check('Телефон сам оновив список: 18 слайдів і позначка на тому самому слайді', await waitFor(async () => { const p = await phoneLive(); return p.n === 18 && p.i === d1.index; }), JSON.stringify(await phoneLive()));
  check('Номери плиток як на комп’ютері (11-та лишається «11», вірші — книжкою)', await tj(`const t = [...document.querySelectorAll('#view .tile')]; return t[13].querySelector('.num').textContent === '11' && !!t[4].querySelector('.num svg')`), await tj(`return [...document.querySelectorAll('#view .tile .num')].map(x => x.textContent || '📖').join(' ')`));
  // перестановка на комп'ютері
  await js(`await moveSlide(slides.findIndex(s => s.uid === 'p14'), 0, 'before')`);
  const d2 = await deskLive();
  check('Після перестановки телефон знову збігається', await waitFor(async () => { const p = await phoneLive(); return p.n === 18 && p.i === d2.index; }), JSON.stringify(await phoneLive()) + ' / ' + d2.index);
  // натиск на плитку телефону показує саме той слайд
  await tj(`const t = [...document.querySelectorAll('#view .tile')]; t[1].click()`); await sleep(900);
  check('Натиснув на телефоні 2-гу плитку — на екрані те саме, що на ній', await js(`return live.slide.uid === slides[1].uid`), await js(`return live.slide.label`));
  // старий список на телефоні (індекс зсунувся), але натиск за жетоном — правильний слайд
  await js(`await remoteExec({ cmd: 'show', item: { type: 'pres', id: 'ptest' }, a: 3, z: 3, u: 'p9' })`);
  check('Навіть із застарілим номером показує натиснутий слайд (за жетоном)', await js(`return live.slide.uid === 'p9'`), await js(`return live.slide.label`));
  // схований слайд теж синхронізується
  await js(`const p = data.presentations[0]; await togglePresSkip(p, 'p12')`);
  check('Схований на комп’ютері — позначений і на телефоні', await waitFor(() => tj(`return [...document.querySelectorAll('#view .tile.skip')].length === 1`)));
  // медіа: перестановка теж оновлює список телефона
  const r0 = await js(`return remoteState().mediaRev`);
  await js(`data.media.push({ id: 'm1', kind: 'text', text: 'Оголошення 1' }, { id: 'm2', kind: 'text', text: 'Оголошення 2' }); save(); pushRemote();`);
  const r1 = await js(`return remoteState().mediaRev`);
  await js(`data.media.reverse(); save(); pushRemote();`);
  const r2 = await js(`return remoteState().mediaRev`);
  check('Порядок медіа має свою «версію» для телефона', r0 !== r1 && r1 !== r2);
  await shot(ph, 'sync-phone');
  check('Помилок немає', (await js('return window.__errCount||0')) === 0, await js('return window.__errCount||0'));
  console.log(res.every(Boolean) ? 'RSYNC PASS' : 'RSYNC FAIL');
  ph.destroy();
  await quitSafely();
};

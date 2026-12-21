// Перестановка слайдів презентації й медіа, нотатки для проповідника (пульт на комп'ютері).
// Запуск: SV_TEST=1 SV_USERDATA=$(mktemp -d) SV_TEST_FILE=$PWD/tests/presorder.js electron . --no-sandbox
// Файлів-зразків не треба: презентацію з 5 «сторінок» складаємо прямо в даних (картинки не завантажуються, але порядок, нумерація й нотатки перевіряються).
const sleep = ms => new Promise(r => setTimeout(r, ms));
module.exports = async ({ control, quitSafely, dataFile }) => {
  const wc = control().webContents;
  const js = c => wc.executeJavaScript(`(async () => { ${c} })()`);
  const res = []; const check = (n, ok, i = '') => { res.push(!!ok); console.log(`${ok ? '✅' : '❌'} ${n}${i !== '' ? ' — ' + i : ''}`); };
  const altKey = async k => { wc.focus(); wc.sendInputEvent({ type: 'keyDown', keyCode: k, modifiers: ['alt'] }); wc.sendInputEvent({ type: 'keyUp', keyCode: k, modifiers: ['alt'] }); await sleep(400); };
  const order = () => js(`return [...$('slides').children].map(c => c.querySelector('.sn') ? c.querySelector('.sn').textContent.trim() : '')`);
  await js(`closeHelp(); $('helpModal').classList.add('hidden');
    const pg = k => ({ f: 'test/p-00' + k + '.jpg', t: 'test/p-00' + k + '.jpg', w: 1920, h: 1080 });
    data.presentations.push({ id: 'ptest', name: 'Тестова', pages: [1, 2, 3, 4, 5].map(pg), inserts: [], skip: {} });
    normalizeData(data); setTab('pres'); await loadItem({ type: 'pres', id: 'ptest' });`);
  const p = 'data.presentations.find(x => x.id === "ptest")';
  check('Старі дані без порядку отримали порядок за замовчуванням', await js(`return JSON.stringify(${p}.order) === '["p0","p1","p2","p3","p4"]'`));
  check('Слайди можна перетягувати', await js(`return [...$('slides').children].every(c => c.draggable)`));

  // перетягування: слайд 1 після слайда 3
  await js(`await moveSlide(0, 2, 'after')`); await sleep(300);
  check('Слайд 1 перенесено після слайда 3', await js(`return JSON.stringify(${p}.order) === '["p1","p2","p0","p3","p4"]'`));
  check('Номери слайдів лишились за оригіналом (2, 3, 1, 4, 5)', JSON.stringify(await order()).includes('"2","3","1","4","5"'), JSON.stringify(await order()));
  check('Перенесений слайд вибрано', await js(`return slides[sel] && slides[sel].uid === 'p0'`));
  check('Є кнопка «Скасувати»', await js(`return !$('toastAction').classList.contains('hidden') && $('toastAction').textContent === 'Скасувати'`));
  await js(`$('toastAction').click()`); await sleep(300);
  check('«Скасувати» повертає порядок', await js(`return JSON.stringify(${p}.order) === '["p0","p1","p2","p3","p4"]'`));

  // клавіші Alt+→ / Alt+←
  await js(`sel = selEnd = 1; renderSlides()`);
  await altKey('Right');
  check('Alt+→ посуває вибраний слайд вперед', await js(`return JSON.stringify(${p}.order) === '["p0","p2","p1","p3","p4"]' && slides[sel].uid === 'p1'`));
  await altKey('Left'); await altKey('Left');
  check('Alt+← двічі — слайд на початку', await js(`return ${p}.order[0] === 'p1'`));
  await altKey('Left');
  check('Далі за початок не йде', await js(`return ${p}.order[0] === 'p1' && ${p}.order.length === 5`));

  // слайд на екрані лишається тим самим після перестановки
  await js(`goLive(2, 2)`); await sleep(300);
  const liveUid = await js(`return live.slide.uid`);
  await js(`await moveSlide(2, 4, 'after')`); await sleep(300);
  check('Слайд на екрані не змінився, а його номер у списку оновився', await js(`return live.slide.uid === '${liveUid}' && slides[live.index].uid === '${liveUid}' && live.index === 4`));

  // нотатки для проповідника
  check('На кожному слайді є кнопка нотатки', await js(`return [...$('slides').children].every(c => c.querySelector('[data-act="note"]'))`));
  await js(`window.__auto = setInterval(() => { if (!$('askModal').classList.contains('hidden')) { $('askArea').value = 'Привітання.\\nНагадати про молитву в середу'; $('askButtons').querySelector('.primary').click(); } }, 80);
    $('slides').children[0].querySelector('[data-act="note"]').click()`);
  await sleep(700); await js(`clearInterval(window.__auto)`);
  const firstTok = await js(`return PresOrder.tokenOf(slides[0])`);
  check('Нотатку збережено до слайда', await js(`return (${p}.notes || {})['${firstTok}'] === 'Привітання.\\nНагадати про молитву в середу'`));
  check('Нотатку видно на картці слайда', await js(`const n = $('slides').children[0].querySelector('.noteb'); return !!n && n.textContent.includes('Привітання.')`));
  await js(`setPresNote(${p}, '${firstTok}', '   '); save(); await presRefresh(${p})`);
  check('Порожня нотатка прибирається', await js(`return !('${firstTok}' in (${p}.notes || {}))`));
  await js(`setPresNote(${p}, '${liveUid}', 'Що говорити тут'); save(); await presRefresh(${p})`);
  check('Нотатка слайда на екрані йде на телефон', await js(`const s = remoteState(); return s.presenter && s.presenter.note === 'Що говорити тут' && s.presenter.total === 5`));

  // дані пережили збереження
  await js(`save(true)`);
  await sleep(1500);
  const saved = JSON.parse(require('fs').readFileSync(dataFile(), 'utf8')).presentations.find(x => x.id === 'ptest');
  check('Порядок і нотатки збережено у файлі', saved && saved.order.length === 5 && saved.notes[liveUid] === 'Що говорити тут');

  // пошкоджений порядок лагодиться під час завантаження
  await js(`${p}.order = ['p4', 'p4', 'zzz']; normalizeData(data)`);
  check('Пошкоджений порядок полагоджено', await js(`const o = ${p}.order; return o.length === 5 && new Set(o).size === 5 && o[0] === 'p4'`));

  // медіа: перестановка фото
  await js(`data.media = [1, 2, 3].map(k => ({ id: 'm' + k, kind: 'text', text: 'Оголошення ' + k })); setTab('media'); await loadItem({ type: 'media' })`);
  await js(`await moveSlide(0, 2, 'after')`); await sleep(300);
  check('Медіа: перше оголошення стало останнім', await js(`return data.media.map(m => m.id).join() === 'm2,m3,m1'`));
  check('Помилок немає', (await js('return window.__errCount || 0')) === 0);
  console.log(res.every(Boolean) ? 'PRESORDER PASS' : 'PRESORDER FAIL');
  await quitSafely();
};

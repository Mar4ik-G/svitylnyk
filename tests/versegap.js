// Порожні вірші (яких немає в перекладі) пропускаються: показ, «Далі»/«Назад», діапазони, презентація.
// Запуск: SV_TEST=1 SV_USERDATA=$(mktemp -d) SV_TEST_FILE=$PWD/tests/versegap.js npx electron .
module.exports = async ({ control, quitSafely }) => {
  const js = c => control().webContents.executeJavaScript(`(async () => { ${c} })()`);
  const res = []; const check = (n, got, want) => { const ok = JSON.stringify(got) === JSON.stringify(want); res.push(ok); console.log(`${ok ? '✅' : '❌'} ${n} — ${JSON.stringify(got)}`); };
  await js(`closeHelp(); $('helpModal').classList.add('hidden'); setTab('bible');
    const id = data.settings.bibleId, b = await getBible(id), v = Array.from({ length: 10 }, (_, i) => 'вірш ' + (i + 1));
    v[3] = ''; v[4] = '(у джерелі цього перекладу вірш відсутній)'; v[9] = '';   // немає 4, 5 і 10
    b.books[0].chapters[0] = v;
    window.T = { item: { type: 'bible', bibleId: id, book: 0, ch: 1 }, st: () => [live.index + 1, live.end + 1, sel + 1] };`);
  const go = (a, z) => js(`await loadItem(T.item, { sel: ${a - 1}, selEnd: ${z - 1} }); goLive(${a - 1}, ${z - 1}); return T.st();`);
  check('Після 3 у перегляді одразу 6', await go(3, 3), [3, 3, 6]);
  check('Далі: 3 → 6', await js(`step(1); return T.st();`), [6, 6, 7]);
  check('Назад: 6 → 3', await js(`step(-1); return T.st();`), [3, 3, 6]);
  check('Показати порожній 4 → 6', await go(4, 4), [6, 6, 7]);
  check('Перегляд порожнього 4 → 6', await js(`await loadItem(T.item, { sel: 3, selEnd: 3 }); return sel + 1;`), 6);
  check('Діапазон 3–6 без порожніх', await js(`await loadItem(T.item, { sel: 2, selEnd: 5 }); goLive(2, 5); return [live.slide.text, live.slide.ref.split(' ').pop()];`), ['³ вірш 3 ⁶ вірш 6', '1:3-6']);
  check('Діапазон 2–4 → 2–3', await go(2, 4), [2, 3, 6]);
  check('Назад по два: 6–7 → 2–3', await js(`goLive(5, 6); step(-1); return T.st();`), [2, 3, 6]);
  check('Кінець: після 9 порожній 10 не показуємо', await js(`goLive(8, 8); step(1); return T.st();`), [9, 9, 0]);
  check('Порожній 10 без наступного — екран не змінюється', await js(`goLive(9, 9); return live.index + 1;`), 9);
  const pres = (v1, v2, joined) => js(`return (await presBibleSlides({ id: 'x', bibleId: T.item.bibleId, book: 0, ch: 1, v1: ${v1}, v2: ${v2}, joined: ${joined} })).map(s => s.ref.split(' ').pop() + ' ' + s.text);`);
  check('Презентація: 3–6 окремо', await pres(3, 6, false), ['1:3 вірш 3', '1:6 вірш 6']);
  check('Презентація: 3–6 разом', await pres(3, 6, true), ['1:3-6 ³ вірш 3 ⁶ вірш 6']);
  check('Презентація: порожній 4 → 6', await pres(4, 4, false), ['1:6 вірш 6']);
  check('Помилок немає', await js('return window.__errCount || 0'), 0);
  console.log(res.every(Boolean) ? 'VERSEGAP PASS' : 'VERSEGAP FAIL');
  await quitSafely();
};

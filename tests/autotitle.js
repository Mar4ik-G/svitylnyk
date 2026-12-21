const fs = require('fs');
const sleep = ms => new Promise(r => setTimeout(r, ms));
module.exports = async ({ control, quitSafely }) => {
  const js = c => control().webContents.executeJavaScript(`(async () => { ${c} })()`);
  const res = []; const check = (n, ok, i='') => { res.push(!!ok); console.log(`${ok?'✅':'❌'} ${n} ${i}`); };
  await js(`closeHelp(); $('helpModal').classList.add('hidden');`); await sleep(500);
  const cases = [
    ['Куплет 1\nВ Тебе я нуждаюсь, Господь,\nкожен день', 'В Тебе я нуждаюсь, Господь'],
    ['[Intro]\nAm F C G\nx2\n\nСлава Тобі, Ісусе!\nДругий рядок', 'Слава Тобі, Ісусе!'],
    ['Приспів: Алілуя, алілуя —\nхвала', 'Алілуя, алілуя'],
    ['  \n\nОдин рядок дуже довгий який точно не поміститься у назву пісні бо він занадто довгий насправді', null],
  ];
  for (const [t, exp] of cases) {
    const r = await js(`return autoTitle(${JSON.stringify(t)})`);
    check('autoTitle', exp ? r === exp : (r.length <= 61 && r.endsWith('…')), JSON.stringify(r));
  }
  // збереження без назви
  await js(`setTab('songs'); openEditor(); $('edTitle').value=''; $('edText').value='Куплет 1\\nВеликий Бог, Тебе хвалю\\nусім життям'; $('edText').oninput();`);
  await sleep(400);
  check('Підказка в полі назви', (await js(`return $('edTitle').placeholder`)).includes('Великий Бог, Тебе хвалю'));
  fs.writeFileSync('/tmp/shot-31-autotitle.png', (await control().capturePage()).toPNG());
  await js(`await saveEditor()`); await sleep(400);
  check('Пісню збережено з назвою з першого рядка', await js(`return data.songs.some(s => s.title === 'Великий Бог, Тебе хвалю') && $('songModal').classList.contains('hidden')`));
  check('Вказана вручну назва має пріоритет', await js(`openEditor(); $('edTitle').value='Моя назва'; $('edText').value='Перший рядок'; await saveEditor(); return data.songs.some(s => s.title === 'Моя назва')`));
  check('Помилок немає', (await js('return window.__errCount||0')) === 0);
  console.log(res.every(Boolean) ? 'AUTOTITLE PASS' : 'AUTOTITLE FAIL');
  await quitSafely();
};

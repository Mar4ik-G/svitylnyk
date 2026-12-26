const fs = require('fs');
const sleep = ms => new Promise(r => setTimeout(r, ms));
module.exports = async ({ control, quitSafely, output }) => {
  const js = c => control().webContents.executeJavaScript(`(async () => { ${c} })()`);
  const results = [];
  const check = (name, ok, info = '') => { results.push(ok); console.log(`${ok ? '✅' : '❌'} ${name}${info ? ' — ' + info : ''}`); };
  const b64 = f => fs.readFileSync((process.env.SV_FIXTURES || '/home/claude') + '/vbmtest/' + f).toString('base64');
  // автоматично натискати головну кнопку в діалогах
  await js(`closeHelp(); window.__auto = setInterval(() => { if (!$('askModal').classList.contains('hidden')) { const b = $('askButtons').querySelector('.primary') || $('askButtons').lastChild; b.click(); } }, 50);`);
  const imp = f => js(`const r = await api.parseSongbook('${f}', Uint8Array.from(atob('${b64(f)}'), c => c.charCodeAt(0))); await importSongbooks([r]); return r.error || 'ok';`);
  check('Імпорт pv.vbm', (await imp('pv.vbm')) === 'ok');
  const pv = await js(`return data.songs.filter(s => s.book === 'Пісні Відродження').map(s => [s.num, s.title])`);
  check('3 пісні з номерами та назвою збірника', pv.length === 3 && pv[0][0] === 1 && pv[2][1] === 'В Тебе я нуждаюсь', JSON.stringify(pv));
  const sv = await js(`const s = data.songs.find(x => x.title === 'Святий, святий, святий'); return SongParse.toSlides(s.text).map(x => x.label + ':' + x.text)`);
  check('Блок «Вступ x2» не виходить на екран, номер частини → «Куплет 1»', sv.length === 2 && sv[0].startsWith('Куплет 1:') && sv[1].startsWith('Тег:'), JSON.stringify(sv));
  await imp('pv.vbm');
  check('Повторний імпорт не дублює пісні', (await js(`return data.songs.filter(s => s.book === 'Пісні Відродження').length`)) === 3);
  const t0 = Date.now();
  await imp('big.vbm');
  check('Імпорт збірника на 3000 пісень', (await js(`return data.songs.filter(s => s.book === 'Великий збірник').length`)) === 3000, `${Date.now() - t0} мс`);
  check('Фільтр збірника стоїть на новому збірнику', (await js(`return $('bookSel').value`)) === 'Великий збірник');
  check('Список обмежено 400 рядками (швидкість)', (await js(`return $('songList').querySelectorAll('li:not(.empty-li)').length`)) === 400);
  const byNum = await js(`$('songSearch').value = '2750'; renderSongList(); const li = $('songList').querySelector('li'); return li && li.innerText`);
  check('Пошук за номером пісні', byNum && byNum.includes('Пісня 2750'), byNum && byNum.replace(/\n/g, ' '));
  await js(`$('songSearch').value = ''; data.settings.bookFilter = ''; renderSongList();`);
  check('Помилка для пошкодженого файлу', (await imp('broken.vbm')).includes('пошкоджений'));
  check('Помилка для чужого файлу', (await imp('fake.vbm')).includes('не пісенник'));
  // показ пісні зі збірника
  await js(`const s = data.songs.find(x => x.title === 'Велика благодать'); await loadItem({ type: 'song', id: s.id }); goLive(0, 0);`);
  await sleep(400);
  const out = await output().webContents.executeJavaScript(`document.querySelector('#out').innerText`);
  check('Пісню зі збірника показано на екрані', out.includes('Велика благодать Христа'));
  // видалення блоку в редакторі
  await js(`clearInterval(window.__auto); openEditor(data.songs.find(x => x.title === 'Велика благодать').id);`);
  const before = await js(`return $('edPreview').querySelectorAll('.slide').length`);
  await js(`$('edPreview').querySelectorAll('.slide .del')[1].click();`);
  const after = await js(`return [$('edPreview').querySelectorAll('.slide').length, $('edText').value]`);
  check('Кошик на блоці видаляє його з тексту', before === 3 && after[0] === 2 && !after[1].includes('Ще другий куплет'), JSON.stringify(after[1]));
  await js(`$('toastAction').click();`);
  check('«Повернути» відновлює блок', (await js(`return $('edPreview').querySelectorAll('.slide').length`)) === 3);
  await js(`$('edPreview').querySelectorAll('.slide')[2].click();`);
  check('Клік по блоку виділяє його рядки в тексті', (await js(`const t = $('edText'); return t.value.slice(t.selectionStart, t.selectionEnd)`)).includes('Алилуя'));
  await js(`closeEditor(true);`);
  // видалення збірника
  await js(`window.__auto = setInterval(() => { if (!$('askModal').classList.contains('hidden')) [...$('askButtons').children].find(b => b.textContent === 'Видалити').click(); }, 50); showBooksManager();`);
  await js(`[...$('listBody').querySelectorAll('li')].find(li => li.innerText.includes('Великий збірник')).querySelector('button.danger').click();`);
  await sleep(500);
  check('Видалення цілого збірника', (await js(`return data.songs.filter(s => s.book === 'Великий збірник').length`)) === 0);
  check('Помилок у пульті немає', (await js('return window.__errCount || 0')) === 0);
  console.log(results.every(Boolean) ? 'VBM PASS' : 'VBM FAIL');
  await js(`clearInterval(window.__auto)`);
  await quitSafely();
};

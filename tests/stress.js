// Стрес-тести Світильника. Запуск: tests/run.sh
const fs = require('fs');
const sleep = ms => new Promise(r => setTimeout(r, ms));

module.exports = async ({ app, dataFile, quitSafely, control, output, getLastState }) => {
  const js = code => control().webContents.executeJavaScript(`(async () => { ${code} })()`);
  const outText = () => output().webContents.executeJavaScript(`(() => { const l = [...document.querySelectorAll('.sv-layer')].find(x => x.style.opacity === '1' || getComputedStyle(x).opacity === '1'); return l ? l.innerText : ''; })()`);
  const results = [];
  const check = (name, ok, info = '') => { results.push(ok); console.log(`${ok ? '✅' : '❌'} ${name}${info ? ' — ' + info : ''}`); };
  const phase = process.env.SV_PHASE;

  if (phase === '1') {
    check('Перший запуск: є пісня-приклад', await js('return data.songs.length') === 1);
    check('Перший запуск: відкрита довідка', await js(`return !$('helpModal').classList.contains('hidden')`));
    await js(`closeHelp()`);

    // 500 пісень через інтерфейс редактора
    const t0 = Date.now();
    await js(`for (let i = 0; i < 500; i++) { openEditor(null); $('edTitle').value = 'Тестова пісня ' + i; $('edAuthor').value = 'Гурт ' + (i % 7);
      $('edText').value = 'Куплет 1:\\nРядок перший ' + i + '\\nРядок другий\\n\\nПриспів:\\nАлилуя ' + i + '\\nАлилуя'; await saveEditor(); }`);
    check('Додано 500 пісень через редактор', await js('return data.songs.length') === 501, `${Date.now() - t0} мс`);
    await js('flushSave()');
    const onDisk = JSON.parse(fs.readFileSync(dataFile(), 'utf8'));
    check('Усі 501 пісня записані на диск', onDisk.songs.length === 501);

    // дубль назви -> питання, «Скасувати» нічого не додає
    await js(`openEditor(null); $('edTitle').value = 'Тестова пісня 5'; $('edText').value = 'Текст'; setTimeout(() => $('askModal')._cancel(), 300); await saveEditor(); closeEditor(true);`);
    check('Дублікат назви: питає і не додає без згоди', await js('return data.songs.length') === 501);

    // порожня пісня не зберігається
    await js(`openEditor(null); $('edTitle').value = 'Порожня'; $('edText').value = '   '; await saveEditor(); closeEditor(true);`);
    check('Порожня пісня не зберігається', await js('return data.songs.length') === 501);

    // пошук
    const found = await js(`$('songSearch').value = 'алилуя 49'; renderSongList(); const n = $('songList').querySelectorAll('li:not(.empty-li)').length; $('songSearch').value=''; renderSongList(); return n;`);
    check('Пошук за словами пісні', found >= 1, `знайдено ${found}`);

    // ефір і 3000 швидких натискань
    await js(`await loadItem({ type: 'song', id: data.songs.find(s => s.title === 'В Тебе я нуждаюсь').id }); goLive(0, 0);`);
    await sleep(500);
    check('Текст показано на екрані', (await outText()).includes('Вот моё сердце'));
    await js(`const keys = ['ArrowRight','ArrowRight','ArrowLeft',' ','Escape','Escape','b','b','Enter','1','5','9'];
      for (let i = 0; i < 3000; i++) { const k = keys[i % keys.length]; document.dispatchEvent(new KeyboardEvent('keydown', { key: k, code: k.length === 1 && /\\d/.test(k) ? 'Digit' + k : k === 'b' ? 'KeyB' : k === ' ' ? 'Space' : k, bubbles: true })); }`);
    await sleep(800);
    check('3000 швидких натискань без помилок', (await js('return window.__errCount || 0')) === 0);

    // Біблія
    const refs = ['Ів 3:16', 'Пс 23', 'Рим 8:28-31', '1 Кор 13:4-7', 'Об 22:21', 'Бут 1:1', 'Мт 5:3-12', 'Пс 119:105', 'Ів 99:1', 'абвгд 1:1', ''];
    let okRefs = 0;
    for (const r of refs) okRefs += (await js(`return await goToRef(${JSON.stringify(r)})`)) ? 1 : 0;
    check('Посилання на Біблію: 8 правильних знайдено, 3 неправильні відхилено без збою', okRefs === 8, `${okRefs}/8`);
    await js(`await goToRef('Ів 3:16-17'); showTarget();`);
    await sleep(500);
    check('Кілька віршів разом на екрані', (await outText()).includes('Від Івана 3:16-17'));
    const sr = await js(`$('bibleRef').value = 'світильник'; await smartBible('світильник', false); return $('bibleResults').querySelectorAll('li:not(.day)').length`);
    check('Пошук у Біблії', sr > 3, `${sr} віршів`);


    // свій текст
    await js(`setTab('text'); $('freeText').value = 'Ласкаво просимо на служіння!\\n\\nПісля служіння — спільний обід'; await showFreeText();`);
    await sleep(500);
    check('Вкладка «Текст»: свій текст показано на екрані', (await outText()).includes('Ласкаво просимо'));
    await js(`step(1)`); await sleep(400);
    check('Свій текст: «Далі» показує другу частину', (await outText()).includes('спільний обід'));
    check('Історія у вкладці «Текст»', await js(`return document.querySelector('.recent[data-kind="text"]').innerText.includes('Ласкаво просимо')`));
    check('Історія у вкладці «Біблія»', await js(`renderRecent('bible'); return document.querySelector('.recent[data-kind="bible"]').innerText.includes('Івана 3:16')`));
    check('Історія у вкладці «Пісні»', await js(`renderRecent('song'); return document.querySelector('.recent[data-kind="song"]').innerText.includes('В Тебе я нуждаюсь')`));
    // довге слово не вилазить
    await js(`setTab('songs'); openEditor(null); $('edTitle').value = 'Довге'; $('edText').value = 'Аааааааааааааааааааааааааааааааааааааааааааааааааааааааааааааааааааааааааааааааааааааааааааааааааааааааааааааааа слово'; await saveEditor();`);
    await sleep(300);
    check('Дуже довге слово не вилазить за блок слайду', await js(`const t = document.querySelector('.slide .txt'); return t.scrollWidth <= t.clientWidth + 1`));
    check('Слайди в одну колонку', await js(`const s = [...document.querySelectorAll('.slide')]; return s.length < 2 || s.every(x => x.offsetLeft === s[0].offsetLeft)`));
    // переклади
    const tr = await js(`return bibleList.map(b => b.name).join(' | ')`);
    check('4 переклади, Огієнко перший', tr.split(' | ').length === 4 && tr.startsWith('Українська (Огієнко)'), tr);
    await js(`data.settings.bibleId = bibleList.find(b => b.id.includes('npu')).id;`);
    check('Новий переклад: Ів 3:16', await js(`return await goToRef('Ів 3:16')`));
    check('Новий переклад: Старий Заповіт відхиляється з поясненням', !(await js(`return await goToRef('Бут 1:1')`)));
    await js(`data.settings.bibleId = bibleList.find(b => b.id.includes('kulish')).id;`);
    check('Куліш: Пс 23:1', await js(`await goToRef('Пс 23:1'); return slides[0].text.includes('пастир мій, не матиму недостатку')`));
    await js(`data.settings.bibleId = bibleList.find(b => b.id.includes('ohienko')).id; data.songs = data.songs.filter(s => s.title !== 'Довге');`);
    // план
    await js(`await loadItem({ type: 'song', id: data.songs[0].id }); await addToPlan(); await goToRef('Пс 23:1'); await addToPlan(); await openPlanItem(0); await openPlanItem(1);`);
    check('План служіння: 2 пункти, перемикання', (await js('return activePlan().items.length')) === 2);

    // падіння вікна ефіру
    const before = await outText();
    output().webContents.forcefullyCrashRenderer();
    await sleep(3000);
    const after = await outText();
    check('Вікно ефіру впало → перезапустилось само з тим самим текстом', after && after === before, after.slice(0, 40));

    // падіння пульта
    await js(`await loadItem({ type: 'song', id: data.songs.find(s => s.title === 'В Тебе я нуждаюсь').id }); goLive(3, 3);`);
    await sleep(500);
    const liveBefore = await outText();
    control().webContents.forcefullyCrashRenderer();
    await sleep(5000);
    check('Пульт впав → перезапустився сам', (await js('return data && data.songs.length')) === 501);
    check('Після падіння пульта: та сама пісня відкрита', (await js('return currentTitle')) === 'В Тебе я нуждаюсь');
    check('Після падіння пульта: текст на екрані не зник', (await outText()) === liveBefore);
    await js('step(1)'); await sleep(500);
    check('Після падіння пульта: «Далі» працює', (await outText()) !== liveBefore);

    // видалення + скасування
    await js(`const id = data.songs.find(s => s.title === 'Тестова пісня 1').id; setTimeout(() => [...$('askButtons').children].find(b => b.textContent === 'Видалити').click(), 200); await deleteSong(id);`);
    check('Видалення пісні → у кошику', (await js('return data.songs.length + "/" + data.trash.length')) === '500/1');
    await js(`$('toastAction').click()`);
    check('«Скасувати» повертає пісню', (await js('return data.songs.length')) === 501);

    // імпорт з недоступного сайту не ламає програму
    const imp = await js(`return await api.importUrl('https://nonexistent.invalid/song/1')`);
    check('Імпорт з недоступного сайту: зрозуміла помилка, без збою', imp && imp.ok === false, imp && imp.error);
    const imp2 = await js(`return await api.importUrl('')`);
    check('Імпорт з порожнім посиланням: без збою', imp2 && imp2.ok === false);

    // спроба записати пошкоджені дані відхиляється
    const bad = await js(`try { await api.saveData({ songs: 'зламано' }); return 'saved'; } catch (e) { return 'rejected'; }`);
    check('Пошкоджені дані не записуються на диск', bad === 'rejected' && JSON.parse(fs.readFileSync(dataFile(), 'utf8')).songs.length === 501);

    check('Помилок у пульті немає', (await js('return window.__errCount || 0')) === 0, 'errCount=' + (await js('return window.__errCount || 0')));

    // миттєвий вихід одразу після змін
    await js(`data.songs.push({ id: 'last-song', title: 'Остання перед виходом', author: '', text: 'Текст', created: Date.now() }); save();`);
    console.log(results.every(Boolean) ? 'PHASE1 PASS' : 'PHASE1 FAIL');
    await quitSafely();
    return;
  }

  if (phase === '2') {
    const n = await js('return data.songs.length');
    check('Після пошкодження файлу бібліотека відновлена', n >= 501, `пісень: ${n}`);
    check('Користувачу показано повідомлення про відновлення', await js(`return !$('askModal').classList.contains('hidden') && $('askTitle').textContent`) === 'Дані відновлено');
    check('Пошкоджений файл збережено окремо для аналізу', fs.readdirSync(require('path').dirname(dataFile())).some(f => f.includes('.corrupt-')));
    check('Помилок у пульті немає', (await js('return window.__errCount || 0')) === 0);
    console.log(results.every(Boolean) ? 'PHASE2 PASS' : 'PHASE2 FAIL');
    await quitSafely();
  }
};

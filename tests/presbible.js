// Місця з Біблії між слайдами презентації + сховані слайди
const fs = require('fs');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const D = '/home/claude/prestest/';
module.exports = async ({ control, output, quitSafely, dataFile }) => {
  const wc = control().webContents;
  const js = c => wc.executeJavaScript(`(async () => { ${c} })()`);
  const oj = c => output().webContents.executeJavaScript(`(() => { ${c} })()`);
  const res = []; const check = (n, ok, i = '') => { res.push(!!ok); console.log(`${ok ? '✅' : '❌'} ${n}${i !== '' ? ' — ' + i : ''}`); };
  const waitFor = async (fn, ms = 8000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { try { if (await fn()) return true; } catch {} await sleep(150); } return false; };
  const key = async k => { wc.focus(); wc.sendInputEvent({ type: 'keyDown', keyCode: k }); wc.sendInputEvent({ type: 'keyUp', keyCode: k }); await sleep(300); };
  const outText = () => oj(`const l = [...document.querySelectorAll('#out .sv-layer')].find(x => getComputedStyle(x).opacity === '1'); return l ? l.innerText : ''`);
  const outImg = () => oj(`const l = [...document.querySelectorAll('#out .sv-layer')].find(x => getComputedStyle(x).opacity === '1'); const i = l && l.querySelector('.sv-img'); return i ? decodeURIComponent(i.src) : ''`);
  await js(`closeHelp(); $('helpModal').classList.add('hidden'); window.__auto = setInterval(() => { if (!$('askModal').classList.contains('hidden')) { const b = $('askButtons').querySelector('.primary') || $('askButtons').lastChild; b.click(); } }, 80);`);
  await js(`setTab('pres'); await importPresentations(['${D}Проповідь (PDF).pdf'])`);
  await waitFor(() => js(`return data.presentations.length === 1`), 60000);
  const N = await js(`return data.presentations[0].pages.length`);
  await js(`await loadItem({ type: 'pres', id: data.presentations[0].id })`);
  check('Кнопка «Місце з Біблії» є лише в презентації', await js(`return !$('btnPresBible').classList.contains('hidden')`), `слайдів: ${N}`);
  check('На слайді при наведенні є «+ Біблія» і «Сховати»', await js(`const c = $('slides').children[1]; return !!c.querySelector('[data-act="add"]') && !!c.querySelector('[data-act="skip"]')`));

  // 1) вставка через кнопку на слайді 2 → після слайда 2
  await js(`$('slides').children[1].querySelector('[data-act="add"]').click()`); await sleep(300);
  check('Вікно вибору відкрилось, курсор у полі', await js(`return !$('bpModal').classList.contains('hidden') && document.activeElement === $('bpQuery')`));
  check('Підказка куди: між слайдами 2 і 3', await js(`return $('bpWhere').textContent.includes('2 і 3')`), await js(`return $('bpWhere').textContent`));
  await js(`$('bpQuery').value = 'Рим 8:28-30'; $('bpQuery').dispatchEvent(new Event('input'))`);
  check('Місце розпізнано, вірші виділено', await waitFor(() => js(`return bp.book === 44 && bp.ch === 8 && bp.a === 27 && bp.z === 29`)));
  check('Видно, що буде 3 слайди', await js(`return $('bpSel').innerText.includes('3 слайди')`), await js(`return $('bpSel').innerText.replace(/\\n/g,' ')`));
  check('Перегляд показує текст вірша', await js(`return $('bpPreview').innerText.length > 20`));
  await js(`$('toast').classList.add('hidden')`); await sleep(300);
  fs.writeFileSync('/tmp/shot-60-bpick.png', (await control().capturePage()).toPNG());
  await js(`$('bpOk').click()`); await sleep(600);
  const L1 = await js(`return slides.map(s => s.insId ? 'B' + s.verse : 'P' + (s.page + 1)).join(' ')`);
  check('Вставлено 3 вірші після слайда 2', L1.startsWith('P1 P2 B28 B29 B30 P3'), L1);
  check('Вибрано перший вставлений вірш', await js(`return slides[sel] && slides[sel].insId && slides[sel].verse === 28`));
  check('У заголовку: «+ 1 з Біблії»', await js(`return $('itemTitle').innerText.includes('+ 1 з Біблії')`));

  // 2) пошук за словами, одним слайдом, через кнопку вгорі (після вибраного = слайд 4)
  await js(`sel = selEnd = slides.findIndex(s => s.page === 3); renderSlides(); $('btnPresBible').click()`); await sleep(250);
  check('Кнопка вгорі — після вибраного слайда 4', await js(`return $('bpWhere').textContent.includes('4 і 5')`), await js(`return $('bpWhere').textContent`));
  await js(`$('bpQuery').value = 'так полюбив Бог світ'; $('bpQuery').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))`);
  check('Слова → знайдено Ів 3:16', await waitFor(() => js(`return bp.book === 42 && bp.ch === 3 && bp.a === 15`)), await js(`return [bp.book, bp.ch, bp.a].join(':')`));
  await js(`bp.z = 16; bp.joined = true; renderBp();`);
  check('«Усе на одному слайді» — 1 слайд', await js(`return $('bpSel').innerText.includes('1 слайд')`));
  await js(`document.activeElement.blur(); $('bpModal').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))`); await sleep(600);
  const L2 = await js(`return slides.map(s => s.insId ? 'B' + s.verse + (s.v2 ? '-' + s.v2 : '') : 'P' + (s.page + 1)).join(' ')`);
  check('Ів 3:16–17 одним слайдом після слайда 4', /P4 B16-17 P5/.test(L2), L2);

  // 3) сховати слайд 3 та один вірш
  await js(`const i = slides.findIndex(s => s.page === 2); $('slides').children[i].querySelector('[data-act="skip"]').click()`); await sleep(500);
  await js(`const i = slides.findIndex(s => s.insId && s.verse === 29); $('slides').children[i].querySelector('[data-act="skip"]').click()`); await sleep(500);
  check('Сховані позначені на картці', await js(`return $('slides').querySelectorAll('.slide.skipped').length === 2`));
  check('У заголовку: «2 сховані»', await js(`return $('itemTitle').innerText.includes('2 сховані')`));
  await js(`$('toast').classList.add('hidden'); sel = selEnd = slides.findIndex(s => s.insId && s.verse === 28); renderSlides(); renderMonitors();`); await sleep(400);
  fs.writeFileSync('/tmp/shot-61-pres.png', (await control().capturePage()).toPNG());

  // 4) показ: Далі проходить по порядку й пропускає сховані
  await js(`goLive(0, 0)`); await sleep(400);
  const seq = [];
  for (let k = 0; k < 6; k++) { await key('Right'); seq.push(await js(`const s = live.slide; return s.insId ? 'B' + s.verse : 'P' + (s.page + 1)`)); }
  check('«Далі»: P2 → Рим 8:28 → (29 сховано) 8:30 → (P3 сховано) P4 → Ів 3:16 → P5', seq.slice(0, 6).join(' ') === 'P2 B28 B30 P4 B16 P5', seq.join(' '));
  await key('Left'); await sleep(500);
  check('Вірш на телевізорі — текстом з програми', (await outText()).includes('полюбив'), (await outText()).slice(0, 60));
  await key('Left'); await key('Left');
  check('«Назад» теж пропускає сховані (P4 → B30)', await js(`return live.slide.insId && live.slide.verse === 30`), await js(`return live.slide.label`));
  // клікер, коли оператор відкрив іншу вкладку
  await js(`setTab('bible'); await goToRef('Пс 23');`);
  await js(`clickerStep(1)`); await sleep(200);
  check('Клікер з іншої вкладки: після Рим 8:30 → слайд 4 (3 сховано)', await js(`return live.slide.page === 3`), await js(`return live.slide.label`));
  await js(`clickerStep(1)`); await sleep(200);
  check('Клікер: далі — вставлений Ів 3:16', await js(`return live.slide.insId && live.slide.verse === 16`));
  check('Список презентацій показує, де зараз', await js(`setTab('pres'); renderPresList(); return $('presList').innerText.includes('Івана')`), await js(`return $('presList').innerText.replace(/\\n/g,' ').slice(0, 120)`));
  // ручний клік по схованому — показує
  await js(`await loadItem({ type: 'pres', id: data.presentations[0].id }); const i = slides.findIndex(s => s.page === 2); goLive(i, i);`); await sleep(300);
  check('Схований можна показати вручну (подвійним кліком)', await js(`return live.slide.page === 2`));
  // статистика бере вірші з презентації
  check('Показ вірша з презентації потрапив у статистику', await js(`return (data.stats.days[dayKey()].b['42:3'] || []).includes(16) && (data.stats.days[dayKey()].b['44:8'] || []).includes(28)`));

  // 5) редагування, коли на екрані — не губимо поточний слайд
  await js(`const i = slides.findIndex(s => s.page === 4); goLive(i, i);`); await sleep(200);
  await js(`const i = slides.findIndex(s => s.insId && s.verse === 16); $('slides').children[i].querySelector('[data-act="edit"]').click()`); await sleep(400);
  check('Редагування відкриває вибране місце', await js(`return $('bpTitle').textContent.includes('Змінити') && bp.book === 42 && bp.a === 15 && bp.z === 16`));
  await js(`bp.z = 17; bp.joined = false; renderBp(); $('bpOk').click()`); await sleep(700);
  check('Тепер 3 окремі вірші Ів 3:16–18', await js(`return slides.filter(s => s.insId && s.bref.book === 42).map(s => s.verse).join(',') === '16,17,18'`));
  check('На екрані лишився той самий слайд 5, індекс оновився', await js(`return live.slide.page === 4 && slides[live.index].page === 4`), await js(`return live.index + ' ' + live.slide.label`));
  // 6) видалення з «Повернути»
  await js(`const i = slides.findIndex(s => s.insId && s.bref.book === 44); $('slides').children[i].querySelector('[data-act="del"]').click()`); await sleep(500);
  check('Прибрано все місце Рим 8 (і сховану позначку)', await js(`const p = data.presentations[0]; return !slides.some(s => s.insId && s.bref.book === 44) && !p.skip.some(u => u.startsWith('b'))`));
  check('Індекс на екрані знову правильний', await js(`return slides[live.index].page === 4`));
  // 7) телефон бачить вставки й сховані
  const ro = await js(`return await remoteOpen({ type: 'pres', id: data.presentations[0].id })`);
  check('Телефон: вірші текстом, сховані позначені', ro.slides.some(s => s.k === 'bible' && s.t.includes('Бог')) && ro.slides.some(s => s.skip), `${ro.slides.length} плиток`);
  await js(`goLive(0, 0); await remoteExec({ cmd: 'next' }); await remoteExec({ cmd: 'next' });`);
  check('Телефон «Далі» пропускає схований P3', await js(`return live.slide.page === 3`), await js(`return live.slide.label`));
  // 8) збереження й перезапуск
  await js(`flushSave()`);
  const saved = JSON.parse(fs.readFileSync(dataFile(), 'utf8')).presentations[0];
  check('Збережено у файлі', saved.inserts.length === 1 && saved.skip.includes('p2'), JSON.stringify({ ins: saved.inserts.length, skip: saved.skip }));
  await js(`presCache.clear(); data = normalizeData(JSON.parse(JSON.stringify(data))); await loadItem({ type: 'pres', id: data.presentations[0].id });`);
  check('Після перезавантаження все на місці', await js(`return slides.filter(s => s.insId).length === 3 && slides.find(s => s.page === 2).skip`));
  // Esc закриває вікно
  await js(`await openBiblePick(data.presentations[0], { after: 0 })`);
  check('На початок: «перед першим слайдом»', await js(`return $('bpWhere').textContent.includes('перед першим')`));
  await js(`$('bpQuery').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`);
  check('Esc закриває вікно вибору', await js(`return $('bpModal').classList.contains('hidden')`));
  check('Помилок немає', (await js('return window.__errCount||0')) === 0, await js('return window.__errCount||0'));
  console.log(res.every(Boolean) ? 'PRESBIBLE PASS' : 'PRESBIBLE FAIL');
  await quitSafely();
};

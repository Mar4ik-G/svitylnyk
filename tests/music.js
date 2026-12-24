// Фонова музика + статистика
const fs = require('fs');
const path = require('path');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const FX = process.env.SV_FIXTURES || '/home/claude';
const shot = require('./shot.js');
module.exports = async ({ control, output, quitSafely, app, dataFile }) => {
  const js = c => control().webContents.executeJavaScript(`(async () => { ${c} })()`);
  const res = []; const check = (n, ok, i = '') => { res.push(!!ok); console.log(`${ok ? '✅' : '❌'} ${n}${i !== '' ? ' — ' + i : ''}`); };
  const waitFor = async (fn, ms = 6000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { try { if (await fn()) return true; } catch {} await sleep(120); } return false; };
  await js(`closeHelp(); window.__auto = setInterval(() => { if (!$('askModal').classList.contains('hidden')) { const b = $('askButtons').querySelector('.primary') || $('askButtons').lastChild; b.click(); } }, 80);`);

  // ---------- МУЗИКА ----------
  const files = fs.readdirSync(FX + '/mus').map(f => path.join(FX, 'mus', f)).concat([FX + '/mediatest/photo1.jpg']);
  await js(`await addMediaResults(await api.addMediaPaths(${JSON.stringify(files)}));`);
  check('MP3 потрапили в «Музику», фото — у «Медіа»', await js(`return data.music.length === 3 && data.media.length === 1 && data.media[0].kind === 'image'`));
  check('Відкрилась вкладка «Музика»', await js(`return $('pane-music').classList.contains('active')`));
  check('Тривалість прочитана', await waitFor(() => js(`return data.music.every(t => Math.round(t.dur) === 40)`)), await js(`return data.music.map(t => t.dur).join(',')`));
  check('Міні-плеєр у шапці схований, поки нічого не грає', await js(`return $('musicMini').classList.contains('hidden')`));
  await js(`$('plPlay').click()`);
  check('«Грати» — музика грає', await waitFor(() => js(`return musicPlaying() && music.el.currentTime > 0.3`)));
  const vol0 = await js(`await new Promise(r => setTimeout(r, 1600)); return music.el.volume`);
  check('Плавно набрала гучність до заданої (60%)', Math.abs(vol0 - Math.pow(0.6, 1.6)) < 0.02, vol0.toFixed(3));
  check('Міні-плеєр з’явився з назвою', await js(`return !$('musicMini').classList.contains('hidden') && $('musicMini').innerText.includes('Акустика') || $('musicMini').innerText.length > 3`), await js(`return $('musicMini').innerText`));
  await js(`$('plVol').value = 30; $('plVol').dispatchEvent(new Event('input'))`);
  check('Гучність змінюється одразу', await js(`return Math.abs(music.el.volume - Math.pow(0.3, 1.6)) < 0.01 && data.settings.musicVol === 30`));
  const first = await js(`return musicTrack().name`);
  await js(`$('plNext').click()`); await sleep(700);
  check('«Наступна» перемикає й грає далі', await js(`return musicPlaying() && musicTrack().name !== ${JSON.stringify(first)}`), await js(`return musicTrack().name`));
  // наприкінці пісні — наступна сама
  await js(`music.el.currentTime = music.el.duration - 0.4`);
  const before = await js(`return music.id`);
  check('Пісня закінчилась — сама почалась наступна', await waitFor(() => js(`return music.id !== ${JSON.stringify(before)} && musicPlaying()`), 5000));
  // по колу
  await js(`musicPlay(data.music[2].id, 0); await new Promise(r => setTimeout(r, 400)); music.el.currentTime = music.el.duration - 0.3;`);
  check('Після останньої — знову перша (по колу)', await waitFor(() => js(`return music.id === data.music[0].id && musicPlaying()`), 5000));
  // ручна пауза з коротким згасанням
  await js(`$('mmPlay').click()`);
  check('Пауза з шапки', await waitFor(() => js(`return music.el.paused`), 2500));
  check('Після паузи міні-плеєр лишається («Продовжити»)', await js(`return !$('musicMini').classList.contains('hidden') && $('plPlay').innerText.includes('Продовжити')`));
  await js(`$('mmPlay').click()`); await sleep(300);
  // плавне згасання
  await js(`data.settings.musicFadeSec = 2; $('plFade').click()`);
  await sleep(1000);
  const mid = await js(`return { v: music.el.volume, p: music.el.paused }`);
  check('«Плавно зупинити»: гучність спадає', !mid.p && mid.v < Math.pow(0.3, 1.6) - 0.01 && mid.v > 0, mid.v.toFixed(3));
  check('…і музика зупиняється', await waitFor(() => js(`return music.el.paused`), 3000));
  check('Гучність після згасання повертається для наступного запуску', await js(`return Math.abs(music.el.volume - musicVol()) < 0.01`));
  // клавіша M
  await js(`document.activeElement.blur(); document.dispatchEvent(new KeyboardEvent('keydown', { key: 'm', code: 'KeyM', bubbles: true }))`);
  check('Клавіша M — грати/пауза', await waitFor(() => js(`return musicPlaying()`), 2500));
  // відео зі звуком → пауза музики
  await js(`await addMediaResults(await api.addMediaPaths(['${FX}/mediatest/video.mp4'])); setTab('media'); await loadItem({ type: 'media' }, { sel: 1 }); goLive(1, 1);`);
  check('Відео на екрані — музика сама стала на паузу', await waitFor(() => js(`return music.el.paused && music.ducked`), 7000));
  check('У шапці видно «пауза через відео»', await js(`return $('musicMini').innerText.includes('через відео')`));
  await js(`toggleHidden(); stopSpecial && 0;`);
  // перетягування порядку
  const third = await js(`return data.music[2].name`);
  await js(`setTab('music'); const lis = $('musicList').querySelectorAll('li'); const dt = new DataTransfer(); dt.setData('text/x-music', '2'); lis[0].dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }));`);
  check('Порядок змінюється перетягуванням', await js(`return data.music[0].name === ${JSON.stringify(third)}`), await js(`return data.music.map(t => t.name).join(' | ')`));
  // телефон
  const rs = await js(`return remoteState().music`);
  check('Стан музики є для телефона', rs && rs.n === 3 && 'playing' in rs, JSON.stringify(rs));
  await js(`await remoteExec({ cmd: 'music', action: 'toggle' })`);
  check('Телефон: грати', await waitFor(() => js(`return musicPlaying()`), 2500));
  await js(`await remoteExec({ cmd: 'music', action: 'vol', d: 1 })`);
  check('Телефон: гучніше (+10%)', await js(`return data.settings.musicVol === 40`));
  await js(`await remoteExec({ cmd: 'music', action: 'fade' })`);
  check('Телефон: плавно стоп', await waitFor(() => js(`return music.el.paused`), 4000));
  // вихід звуку
  check('Список виходів звуку є', await js(`return $('musicSink').options.length >= 1 && $('musicSink').options[0].value === ''`));
  // скріншот вкладки
  await js(`setTab('music'); await musicPlay(data.music[1].id, 0); await new Promise(r => setTimeout(r, 1500)); $('toast').classList.add('hidden')`);
  await shot(control(), 'shot-50-music');
  // видалення поточної
  await js(`const t = musicTrack(); await deleteMusic(t);`); await sleep(400);
  check('Видалення того, що грає, — зупиняє й прибирає', await js(`return data.music.length === 2 && !music.id && $('musicMini').classList.contains('hidden')`));

  // ---------- СТАТИСТИКА ----------
  // 1) стара історія (до оновлення) переноситься
  await js(`
    const day = n => Date.now() - n * 864e5;
    const add = (title) => { const s = { id: uid(), title, author: '', text: 'Куплет\\n' + title + '\\nрядок', created: Date.now() }; data.songs.push(s); return s; };
    const A = add('Великий Бог'), B = add('Благодать'), C = add('Осанна'), D = add('Ти гідний'), E = add('Як олень прагне'), F = add('Світло світу');
    const bid = data.settings.bibleId, H = [];
    const hs = (n, s) => H.push({ t: day(n), item: { type: 'song', id: s.id, v1: 1, v2: 1 }, title: s.title });
    const hb = (n, book, ch, v1, v2, id = bid) => H.push({ t: day(n), item: { type: 'bible', bibleId: id, book, ch, v1, v2 }, title: 'x' });
    for (const n of [0, 7, 14, 21, 28, 35, 42]) { hs(n, A); hs(n + .01, A); }        // щонеділі, двічі на день
    for (const n of [0, 14, 28]) hs(n, B);
    for (const n of [7, 21]) hs(n, C);
    for (const n of [100, 107, 114, 121, 128]) hs(n, D);                            // давно не співали
    hs(400, E);
    for (const n of [0, 7, 14]) { for (let v = 16; v <= 18; v++) hb(n, 42, 3, v, v); }  // Ів 3:16-18 трічі
    hb(7, 44, 8, 28, 31); hb(21, 44, 8, 28, 31);                                        // Рим 8:28-31
    hb(14, 18, 23, 1, 6); hb(30, 18, 22, 1, 6, 'ru_synodal');                          // Пс 23 у двох нумераціях
    hb(35, 0, 1, 1, 3); hb(42, 39, 5, 3, 12);
    data.history = H.sort((a, b) => b.t - a.t); data.stats = null;
    data = normalizeData(data); save(true);`);
  check('Стара історія перенесена в статистику', await js(`return Object.keys(data.stats.days).length >= 10`), await js(`return Object.keys(data.stats.days).length + ' днів'`));
  await js(`$('btnStats').click()`); await sleep(500);
  check('Вікно статистики відкрилось', await js(`return !$('statsModal').classList.contains('hidden') && $('statsBody').innerText.includes('Пісні')`));
  const st = await js(`return computeStats(90)`);
  check('Пісня №1 — «Великий Бог», 7 днів (двічі за день = 1)', st.songs[0].title === 'Великий Бог' && st.songs[0].n === 7, `${st.songs[0].title} ${st.songs[0].n}`);
  check('«Давно не співали»: «Ти гідний» (5 разів, понад 2 міс.)', st.forgotten[0] && st.forgotten[0].title === 'Ти гідний' && st.forgotten[0].n === 5, JSON.stringify(st.forgotten.map(o => o.title)));
  check('«Як олень прагне» (рік тому) — не в 3 місяцях, але в «давно»', !st.songs.some(o => o.title === 'Як олень прагне') && st.forgotten.some(o => o.title === 'Як олень прагне'));
  const pl = st.places[0];
  check('Найчастіше місце — Ів 3:16–18 (3 дні)', pl && pl.b === 42 && pl.c === 3 && pl.v1 === 16 && pl.v2 === 18 && pl.n === 3, JSON.stringify(pl));
  check('Пс 22 синодальний = Пс 23 (рахуються разом)', st.chaps.find(c => c.b === 18 && c.c === 23)?.n === 2, JSON.stringify(st.chaps.filter(c => c.b === 18)));
  check('Старий/Новий Заповіт пораховано', st.ot > 0 && st.nt > st.ot, `СЗ ${st.ot} / НЗ ${st.nt}`);
  check('Пісні, яких жодного разу не показували', st.never >= 1, String(st.never));
  // періоди
  const m1 = await js(`return computeStats(30)`), all = await js(`return computeStats(0)`);
  check('Фільтр «Місяць» / «Весь час»', m1.days < all.days && all.songs.some(o => o.title === 'Як олень прагне'), `${m1.days} / ${all.days} днів`);
  await sleep(300);
  await shot(control(), 'shot-51-stats');
  // клік по місцю відкриває Біблію з виділеними віршами
  await js(`$('statsBody').querySelector('[data-place]').click()`); await sleep(700);
  check('Клік по місцю → Біблія, вірші виділено', await js(`return $('statsModal').classList.contains('hidden') && current.type === 'bible' && current.book === 42 && current.ch === 3 && sel === 15 && selEnd === 17`), await js(`return JSON.stringify([current.book, current.ch, sel, selEnd])`));
  // нові покази записуються наживо
  await js(`goLive(2, 2); await new Promise(r => setTimeout(r, 200)); goLive(2, 2);`);
  check('Показ вірша записався в сьогоднішній день', await js(`return (data.stats.days[dayKey()].b['42:3'] || []).includes(3)`));
  await js(`await loadItem({ type: 'song', id: data.songs.find(s => s.title === 'Світло світу').id }); goLive(0, 0);`);
  check('Показ пісні записався', await js(`return Object.values(data.stats.days[dayKey()].s).includes('Світло світу')`));
  // клік по пісні
  await js(`await openStats(); [...$('statsBody').querySelectorAll('[data-song]')].find(li => li.innerText.includes('Благодать')).click()`); await sleep(500);
  check('Клік по пісні відкриває її', await js(`return current.type === 'song' && currentTitle === 'Благодать'`));
  // Esc закриває
  await js(`await openStats(); document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`);
  check('Esc закриває статистику', await js(`return $('statsModal').classList.contains('hidden')`));
  // історія обрізана — статистика лишається
  await js(`data.history.length = 2; data = normalizeData(data);`);
  check('Очистка історії не стирає статистику', await js(`return computeStats(0).songs.length >= 5`));
  await js(`flushSave()`);
  const saved = JSON.parse(fs.readFileSync(dataFile(), 'utf8'));
  check('Збережено у файлі (музика + статистика)', saved.music.length === 2 && Object.keys(saved.stats.days).length >= 10);
  check('Помилок немає', (await js('return window.__errCount||0')) === 0, await js('return window.__errCount||0'));
  console.log(res.every(Boolean) ? 'MUSIC PASS' : 'MUSIC FAIL');
  await quitSafely();
};

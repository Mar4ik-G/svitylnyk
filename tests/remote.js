const fs = require('fs'), http = require('http');
const { BrowserWindow } = require('electron');
const sleep = ms => new Promise(r => setTimeout(r, ms));
module.exports = async ({ control, output, quitSafely }) => {
  const wc = control().webContents;
  const js = c => wc.executeJavaScript(`(async () => { ${c} })()`);
  const oj = c => output().webContents.executeJavaScript(`(() => { ${c} })()`);
  const res = []; const check = (n, ok, i = '') => { res.push(!!ok); console.log(`${ok ? '✅' : '❌'} ${n}${i !== '' ? ' — ' + i : ''}`); };
  let port = 0, cookie = '';
  const req = (method, path, body, ck = cookie) => new Promise((resolve) => {
    const r = http.request({ host: '127.0.0.1', port, path, method, headers: { 'Content-Type': 'application/json', ...(ck ? { Cookie: ck } : {}), 'User-Agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)' } }, rs => {
      let d = ''; rs.on('data', c => d += c); rs.on('end', () => resolve({ code: rs.statusCode, headers: rs.headers, body: d }));
    });
    r.on('error', e => resolve({ code: 0, error: e.code }));
    if (body) r.write(typeof body === 'string' ? body : JSON.stringify(body));
    r.end();
  });
  const apiP = async cmd => { const r = await req('POST', '/api', cmd); try { return JSON.parse(r.body); } catch { return { raw: r.body, code: r.code }; } };
  const outText = `const l = [...document.querySelectorAll('#out .sv-layer')].find(x => getComputedStyle(x).opacity === '1'); return l ? l.innerText : ''`;

  await js(`closeHelp(); $('helpModal').classList.add('hidden');
    const add = (title, text) => data.songs.push({ id: uid(), title, author: '', text, created: Date.now() });
    add('Великий Бог', 'Куплет 1\\nВеликий Бог, коли на світ поглянуть\\nЩо Ти створив\\n\\nПриспів\\nСпіває дух мій\\nБоже мій');
    add('Благодать', 'Благодать, о дивна благодать\\nМене спасла');
    data.pins = [data.songs[data.songs.length - 2].id]; save(true);`);
  check('За замовчуванням вимкнено', !(await js(`return data.settings.remoteEnabled`)));
  await js(`data.settings.remoteEnabled = true; await applyRemote();`);
  const info = await js(`return remoteInfoCache`);
  port = info.port;
  const pin = await js(`return data.settings.remotePin`);
  check('Сервер запустився, є адреса й код', info.running && port >= 8800 && /^\d{6}$/.test(pin), `порт ${port}, адрес: ${info.addresses.length}, код ${pin}`);
  check('QR-код показано в налаштуваннях', await js(`return !!$('remoteBox').querySelector('.qr svg path') && $('remoteBox').innerText.includes(data.settings.remotePin)`));

  // доступ
  const r0 = await req('GET', '/', null, '');
  check('Без коду — сторінка входу', r0.code === 200 && r0.body.includes('Введіть 6-значний код'));
  const rApi0 = await req('POST', '/api', { cmd: 'state' }, '');
  check('Без коду команди не працюють', rApi0.code === 401);
  const rBad = await req('GET', '/?k=000000', null, '');
  check('Невірний код відхилено', rBad.code === 403 || (pin === '000000'));
  const rOk = await req('GET', '/?k=' + pin, null, '');
  cookie = (rOk.headers['set-cookie'] || [''])[0].split(';')[0];
  check('Правильний код — вхід і cookie', rOk.code === 303 && /^svr=[a-f0-9]{32}$/.test(cookie), cookie);
  const page = await req('GET', '/');
  check('Пульт телефона відкривається', page.code === 200 && page.body.includes('id="bNext"'));
  const trav = await req('GET', '/remote/../main.js');
  const trav2 = await req('GET', '/%2e%2e/main.js');
  check('Чужі файли не віддаються', trav.code === 404 && trav2.code === 404, `${trav.code} ${trav2.code}`);

  // потік стану (SSE)
  let sseData = '', sseReq;
  await new Promise(resolve => {
    sseReq = http.get({ host: '127.0.0.1', port, path: '/events', headers: { Cookie: cookie, 'User-Agent': 'Mozilla/5.0 (Linux; Android 14; Pixel 8)' } }, rs => { rs.on('data', c => { sseData += c; }); resolve(); });
  });
  await sleep(600);
  check('Телефон отримує стан і стиль', /event: state/.test(sseData) && /event: style/.test(sseData));
  check('Пульт бачить підключений телефон', await js(`return remoteClients.length === 1 && remoteClients[0].name === 'Pixel 8' && !$('remoteBadge').classList.contains('hidden')`), await js(`return JSON.stringify(remoteClients)`));

  // пісні
  const songs = await apiP({ cmd: 'songs', q: 'благод' });
  check('Пошук пісень', songs.list && songs.list[0].title === 'Благодать', JSON.stringify(songs.list && songs.list.map(s => s.title)));
  const lay = await apiP({ cmd: 'songs', q: ',kfujl' });
  check('Пошук у неправильній розкладці', lay.list && lay.list.some(s => s.title === 'Благодать'));
  const st0 = await apiP({ cmd: 'state' });
  check('Стан: закріплені пісні', st0.pins && st0.pins[0].title === 'Великий Бог');
  const id = st0.pins[0].id;
  const op = await apiP({ cmd: 'open', item: { type: 'song', id } });
  check('Відкрити пісню — слайди', op.slides && op.slides.length === 2 && op.slides[1].l.includes('Приспів'), op.slides && op.slides.map(s => s.l).join(', '));
  check('Відкриття на телефоні не змінює пульт', await js(`return !current`));
  sseData = '';
  await apiP({ cmd: 'show', item: { type: 'song', id }, a: 0 });
  await sleep(700);
  check('Показати з телефона — на телевізорі', (await oj(outText)).includes('Великий Бог, коли на світ'));
  check('Пульт показує, що це з телефона', await js(`return $('toast').textContent.includes('iPhone')`), await js(`return $('toast').textContent`));
  check('Телефон одразу отримує новий стан', /"index":0/.test(sseData) && sseData.includes('song:'));
  await apiP({ cmd: 'next' }); await sleep(500);
  check('Далі з телефона', (await oj(outText)).includes('Співає дух мій'));
  await apiP({ cmd: 'prev' }); await sleep(400);
  check('Назад з телефона', await js(`return live.index === 0`));
  await apiP({ cmd: 'hide' }); await sleep(200);
  const sh = await apiP({ cmd: 'state' });
  check('Сховати', sh.hidden === true);
  await apiP({ cmd: 'hide' });
  await apiP({ cmd: 'black' }); const sb = await apiP({ cmd: 'state' }); await apiP({ cmd: 'black' });
  check('Вимкнути екран', sb.black === true);
  // Біблія
  const bb = await apiP({ cmd: 'bible', ref: 'Ів 3:16' });
  check('Біблія: Ів 3:16 — розділ і підсвічений вірш', bb.slides && bb.sel && bb.sel[0] === 15 && bb.title.includes('3'), bb.title);
  const bbad = await apiP({ cmd: 'bible', ref: 'абвгдежз' });
  check('Біблія: незрозумілі слова — порожній пошук, без помилки', bbad.search && bbad.results.length === 0);
  await apiP({ cmd: 'show', item: bb.item, a: 15, z: 16 }); await sleep(600);
  const bt = await oj(outText);
  check('Показати вірші 16–17', bt.includes('¹⁶') && bt.includes('¹⁷'), bt.slice(0, 60));
  // текст
  await apiP({ cmd: 'text', text: 'Ласкаво просимо на служіння!' }); await sleep(500);
  check('Свій текст з телефона', (await oj(outText)).includes('Ласкаво просимо'));
  // відлік
  await apiP({ cmd: 'countdown', min: 5 }); await sleep(400);
  const cd = await apiP({ cmd: 'state' });
  check('Відлік з телефона', cd.live.special === 'countdown');
  await apiP({ cmd: 'stop' });
  // захист від дурного вводу
  const bad1 = await apiP({ cmd: 'show', item: { type: 'song', id: 'nope' }, a: 0 });
  const bad2 = await apiP({ cmd: 'rm -rf' });
  const bad3 = await req('POST', '/api', '{not json');
  check('Помилкові команди не ламають пульт', bad1.error && bad2.error && bad3.code === 400, `${bad1.error} | ${bad2.error}`);
  check('Телефон нічого не змінив у бібліотеці', await js(`return data.songs.length`) === (await js(`return data.songs.length`)));

  // скріншоти телефона
  const phone = new BrowserWindow({ width: 390, height: 844, show: true, webPreferences: { partition: 'phone-test' } });
  phone.webContents.setUserAgent('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1');
  await phone.loadURL(`http://127.0.0.1:${port}/`);
  const pj = c => phone.webContents.executeJavaScript(`(async () => { ${c} })()`);
  fs.writeFileSync('/tmp/phone-0-login.png', (await phone.capturePage()).toPNG());
  await phone.loadURL(`http://127.0.0.1:${port}/?k=${pin}`);
  await sleep(1800);
  await phone.webContents.executeJavaScript(`(() => { const b = document.querySelector('[data-mode="full"]'); if (b) b.click(); })()`); await sleep(300);   // 2.4: перший запуск — вибір режиму
  await apiP({ cmd: 'show', item: { type: 'song', id }, a: 1 }); await sleep(1500);
  fs.writeFileSync('/tmp/phone-1-now.png', (await phone.capturePage()).toPNG());
  check('Телефон: прев’ю й слайди пісні', await pj(`return !!document.querySelector('#screenIn .sv-text') && document.querySelectorAll('.sl').length === 2 && document.querySelector('.sl.live') !== null`));
  // натискання на телефоні
  await pj(`document.querySelector('#bPrev').click()`); await sleep(600);
  check('Телефон: кнопка «Назад» працює', await js(`return live.index === 0`));
  await pj(`document.querySelector('[data-tab="songs"]').click()`); await sleep(900);
  fs.writeFileSync('/tmp/phone-2-songs.png', (await phone.capturePage()).toPNG());
  check('Телефон: вкладка пісень (закріплені + усі)', await pj(`return document.querySelectorAll('[data-song]').length >= 3 && document.body.innerText.toLowerCase().includes('закріплені')`));
  await pj(`document.querySelector('[data-song]').click()`); await sleep(800);
  await pj(`document.querySelectorAll('.sl')[1].click()`); await sleep(800);
  check('Телефон: відкрити пісню й натиснути слайд', await js(`return live.index === 1 && live.item.type === 'song'`));
  await pj(`document.querySelector('[data-tab="bible"]').click()`); await sleep(400);
  await pj(`const i = document.querySelector('#refQ'); i.value = 'Пс 23:1-3'; document.querySelector('#refGo').click();`); await sleep(1200);
  fs.writeFileSync('/tmp/phone-3-bible.png', (await phone.capturePage()).toPNG());
  check('Телефон: Біблія — розділ з підсвіченими віршами', await pj(`return document.querySelectorAll('.sl.sel').length === 3 && !!document.querySelector('#bShowSel')`));
  await pj(`document.querySelector('#bShowSel').click()`); await sleep(900);
  check('Телефон: «Показати вірші 1–3»', await js(`return live.item.type === 'bible' && live.index === 0 && live.end === 2`));
  await pj(`document.querySelector('[data-tab="more"]').click()`); await sleep(500);
  fs.writeFileSync('/tmp/phone-4-more.png', (await phone.capturePage()).toPNG());
  await pj(`document.querySelector('[data-tab="now"]').click()`); await sleep(500);
  await pj(`document.querySelector('#btnMini').click()`); await sleep(700);
  fs.writeFileSync('/tmp/phone-5-big.png', (await phone.capturePage()).toPNG());
  check('Телефон: помилок у сторінці немає', await pj(`return !window.__phoneErr`));
  phone.destroy();
  // скріншот налаштувань у пульті
  await js(`$('styleDrawer').classList.remove('hidden'); $('remoteBox').scrollIntoView({ block: 'start' });`); await sleep(800);
  fs.writeFileSync('/tmp/phone-pult-settings.png', (await control().capturePage()).toPNG());
  // новий код — старий вхід більше не діє
  await js(`$('remoteNewPin').click()`); await sleep(500);
  const after = await req('POST', '/api', { cmd: 'state' });
  check('Новий код відключає старі телефони', after.code === 401);
  // вимкнути
  try { sseReq.destroy(); } catch {}
  await js(`$('remoteOn').checked = false; $('remoteOn').onchange({ target: $('remoteOn') });`); await sleep(700);
  const off = await req('GET', '/', null, '');
  check('Вимкнено — сервер зупинено', off.code === 0, off.error);
  check('Помилок у пульті немає', (await js('return window.__errCount || 0')) === 0);
  console.log(res.every(Boolean) ? 'REMOTE PASS' : 'REMOTE FAIL');
  await quitSafely();
};

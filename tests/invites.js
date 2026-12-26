// Запрошення проповідника від початку до кінця, зі справжньою сторінкою в прихованому вікні.
// Потрібен локальний сайт: (cd cloud && npx wrangler dev --port 8799 --var ADMIN_KEY:test-key)
// Запуск: SV_TEST=1 SV_CLOUD=http://127.0.0.1:8799 SV_USERDATA=$(mktemp -d) SV_TEST_FILE=$PWD/tests/invites.js npx electron .
const { BrowserWindow } = require('electron');
const fs = require('fs'), path = require('path');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const URL0 = process.env.SV_CLOUD, SHOTS = process.env.SV_SHOTS;
// PDF на n сторінок без сторонніх бібліотек
function pdf(n) {
  const o = ['<< /Type /Catalog /Pages 2 0 R >>', `<< /Type /Pages /Count ${n} /Kids [${Array.from({ length: n }, (_, i) => `${4 + i * 2} 0 R`).join(' ')}] >>`, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
  for (let i = 0; i < n; i++) { const s = `BT /F1 90 Tf 200 230 Td (Slide ${i + 1}) Tj ET`; o.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 960 540] /Resources << /Font << /F1 3 0 R >> >> /Contents ${5 + i * 2} 0 R >>`, `<< /Length ${s.length} >>\nstream\n${s}\nendstream`); }
  let t = '%PDF-1.4\n'; const at = o.map((x, i) => { const p = t.length; t += `${i + 1} 0 obj\n${x}\nendobj\n`; return p; }), x = t.length;
  return t + `xref\n0 ${o.length + 1}\n0000000000 65535 f \n${at.map(a => String(a).padStart(10, '0') + ' 00000 n \n').join('')}trailer << /Size ${o.length + 1} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF`;
}
module.exports = async ({ app, control }) => {
  const res = []; const check = (n, ok, i = '') => { res.push(!!ok); console.log(`${ok ? '✅' : '❌'} ${n}${i !== '' ? ' — ' + i : ''}`); };
  const run = wc => c => wc.executeJavaScript(`(async () => { ${c} })()`, true);
  const js = run(control().webContents);
  const until = async (f, ms = 15000) => { for (const t = Date.now(); Date.now() - t < ms; await sleep(150)) if (await f()) return true; return false; };
  const shot = async (w, n) => { if (SHOTS) fs.writeFileSync(path.join(SHOTS, n + '.png'), (await w.webContents.capturePage()).toPNG()); };
  try {
    await js(`closeHelp(); $('helpModal').classList.add('hidden'); setTab('pres'); $('btnInvite').click()`);
    check('Без налаштувань відкриваються налаштування', await js(`return !$('styleDrawer').classList.contains('hidden')`));
    await js(`$('cloudUrl').value='${URL0}'; $('cloudKey').value='wrong'; $('cloudSave').click()`);
    check('Невірний ключ не приймається', await until(() => js(`return $('cloudState').textContent === 'Невірний ключ' && !data.settings.cloud`)));
    await js(`$('cloudKey').value='${process.env.SV_CLOUD_KEY || 'test-key'}'; $('cloudSave').click()`);
    check('Сайт підключено', await until(() => js(`return !!data.settings.cloud`)));
    await js(`$('styleDrawer').classList.add('hidden'); $('btnInvite').click(); $('invSpeaker').value='Тестовий <b>гість</b>'; $('invTitle').value='Неділя'`);
    await sleep(400); await shot(control(), 'invite'); await js(`$('invCreate').click()`);
    check('Посилання створено', await until(() => js(`return data.invites.length === 1`)));
    const link = await js(`return data.invites[0].link`);
    check('Посилання в буфері обміну', await until(() => js(`return (await api.readClipboard()) === data.invites[0].link`)));
    check('Ім’я не стає HTML', await js(`return !$('inviteBox').querySelector('b')`));

    const w = new BrowserWindow({ width: 1000, height: 900, show: false, webPreferences: { backgroundThrottling: false, partition: 'preacher', offscreen: true } });
    w.webContents.on('console-message', e => console.log('PAGE', e.message));
    await w.loadURL(link); const pg = run(w.webContents);
    check('Сторінка проповідника відкрилась', await until(() => pg(`return !document.getElementById('start').classList.contains('hidden')`)));
    const drop = (n, name) => pg(`const f=new File([${JSON.stringify(pdf(n))}],'${name}',{type:'application/pdf'}); const d=new DataTransfer(); d.items.add(f); window.dispatchEvent(new DragEvent('drop',{dataTransfer:d,cancelable:true}))`);
    await drop(3, 'Благодать.pdf');
    check('3 слайди в списку', await until(() => pg(`return document.querySelectorAll('#list li').length === 3`)));
    check('Мініатюри намальовано', await until(() => pg(`return document.querySelectorAll('.th img').length === 3`)));
    const pick = async (tok, q, bible) => {
      await pg(`document.querySelector('li[data-t="${tok}"] [data-a=add]').click(); document.getElementById('bible').value='${bible}'; const q=document.getElementById('q'); q.value='${q}'; q.dispatchEvent(new Event('input'))`);
      const ok = await until(() => pg(`return !document.getElementById('pOk').disabled`)) && await pg(`return [...document.querySelectorAll('#verses button')].every(b => b.scrollHeight <= b.clientHeight + 1)`); await sleep(300); await shot(w, 'pick-' + bible); await pg(`document.getElementById('pOk').click()`); return ok;
    };
    check('Рим 8:28-30 вставлено', await pick('p0', 'Рим 8:28-30', 'church'));
    check('Пс 22:1 (Синодальний) вставлено', await pick('p2', 'Пс 22:1', 'ru_synodal'));
    await pg(`const t=document.querySelector('li[data-t=p1] textarea'); t.value='Розповісти <історію>'; t.dispatchEvent(new Event('input',{bubbles:true})); document.querySelector('li[data-t=p2] [data-a=up]').click()`);
    await sleep(600); await w.webContents.reload(); 
    check('Чернетка пережила перезавантаження', await until(() => pg(`const t=document.querySelector('li[data-t=p1] textarea'); return !!t && t.value==='Розповісти <історію>' && document.querySelectorAll('#list li').length===5`)));
    await until(() => pg(`return document.querySelectorAll('.th img').length === 3`)); await shot(w, 'page');
    w.setSize(390, 844); await sleep(1500);
    check('Мініатюра на телефоні має розмір', await pg(`const r = document.querySelector('.th img').getBoundingClientRect(); return r.width > 250 && r.height > 120`), await pg(`const c=document.querySelector('.th img'), r=c.getBoundingClientRect(); return r.width+'x'+r.height`));
    await shot(w, 'page-phone');
    check('На телефоні нічого не вилазить убік', await pg(`return document.documentElement.scrollWidth <= innerWidth`));
    await pg(`document.getElementById('btnSend').click()`);
    check('Надіслано', await until(() => pg(`return document.getElementById('btnSend').textContent === 'Надіслано'`)), await pg(`return document.getElementById('status').textContent`));

    await js(`await pollInvites()`);
    check('Програма бачить презентацію', await js(`return !!$('inviteBox').querySelector('[data-a=take]')`)); await sleep(500);
    check('Рядок запрошення вміщається', await js(`return $('inviteBox').scrollWidth <= $('inviteBox').clientWidth`)); await shot(control(), 'ready');
    const church = await js(`return data.settings.bibleId`);
    await js(`$('inviteBox').querySelector('[data-a=take]').click()`);
    check('Прийнято', await until(() => js(`return data.invites[0].gotRev === 1 && !invBusy`), 30000));
    const p = await js(`return data.presentations[0]`);
    check('Слайди, порядок і нотатка на місці', p.pages.length === 3 && p.order.filter(t => /^p/.test(t)).join() === 'p0,p2,p1' && p.notes.p1 === 'Розповісти <історію>', p.order.join());
    check('«Як у церкві» взяло переклад програми', p.inserts[0].bibleId === church && p.inserts[0].book === 44 && p.inserts[0].v2 === 30, p.inserts[0].bibleId);
    check('Синодальний лишився Синодальним', p.inserts[1].bibleId === 'builtin:ru_synodal.json' && p.inserts[1].ch === 22);
    check('Вірші стали слайдами', await js(`return slides.length === 3 + 3 + 1 && slides.filter(s => s.kind === 'bible').every(s => s.text)`)); await sleep(400); await shot(control(), 'accepted');

    await pg(`const n=document.getElementById('name'); n.value='Нова назва'; n.dispatchEvent(new Event('input'))`); await drop(2, 'нова.pdf');
    await until(() => pg(`return document.querySelectorAll('.th').length === 2`)); await pg(`document.getElementById('btnSend').click()`);
    await until(() => pg(`return document.getElementById('btnSend').textContent === 'Надіслано'`));
    await js(`await pollInvites(); $('inviteBox').querySelector('[data-a=take]').click()`);
    check('Нова версія прийнята, стара лишилась', await until(() => js(`return data.invites[0].gotRev === 2 && !invBusy && data.presentations.length === 2 && data.presentations[0].pages.length === 2 && data.presentations[0].name.endsWith('Нова назва') && data.presentations[1].name.endsWith('(попередня версія)')`), 30000));

    // інший комп'ютер: сайт не підключено, посилання просто вставили
    await js(`window.keep = { inv: data.invites, cloud: data.settings.cloud, n: data.presentations.length }; data.invites = []; data.settings.cloud = null; await api.writeClipboard('Ось: ' + ${JSON.stringify(link)}); $('btnInviteAdd').click()`);
    check('Посилання з буфера вже в полі', await until(() => js(`return $('askInput').value === ${JSON.stringify(link)}`))); await sleep(200); await shot(control(), 'add-link');
    await js(`[...$('askButtons').querySelectorAll('button')].pop().click()`);
    check('За вставленим посиланням прийшла презентація', await until(() => js(`return data.invites.length === 1 && data.invites[0].added && data.invites[0].gotRev === 2 && !invBusy && data.presentations.length === keep.n + 1`), 30000));
    const q = await js(`return { a: data.presentations[0], b: data.presentations[1] }`);
    check('Ті самі місця, порядок і нотатки', JSON.stringify([q.a.inserts, q.a.order, q.a.notes]) === JSON.stringify([q.b.inserts, q.b.order, q.b.notes]) && q.a.inserts.length > 0, JSON.stringify([q.a.order, q.a.notes]));
    await js(`$('btnInviteAdd').click()`); await sleep(300); await js(`[...$('askButtons').querySelectorAll('button')].pop().click()`); await sleep(1500);
    check('Вдруге те саме посилання дубля не робить', await js(`return data.invites.length === 1 && data.presentations.length === keep.n + 1`));
    await js(`$('inviteBox').querySelector('[data-a=del]').click()`); await sleep(200); await js(`[...$('askButtons').querySelectorAll('button')].pop().click()`); await sleep(300);
    check('Прибрати зі списку: посилання на сайті живе', await js(`return data.invites.length === 0`) && (await fetch(URL0 + '/api/i/' + link.split('#')[1])).status === 200);
    await js(`data.invites = keep.inv; data.settings.cloud = keep.cloud; await pollInvites(); data.invites[0].rev = 0; await pollInvites()`);

    const w2 = new BrowserWindow({ show: false, webPreferences: { backgroundThrottling: false, partition: 'other', offscreen: true } }); await w2.loadURL(link); const p2 = run(w2.webContents);
    check('На іншому пристрої відкривається надіслане', await until(() => p2(`return document.getElementById('name').value === 'Нова назва' && document.querySelectorAll('#list li').length === 4`)));
    const id = link.split('#')[1], f = (u, o) => fetch(URL0 + '/api' + u, o).then(r => r.status);
    check('Без ключа не створити й не видалити', await f('/invites', { method: 'POST', body: '{}' }) === 403 && await f('/i/' + id, { method: 'DELETE' }) === 403);
    check('Не-PDF відхилено', await f(`/i/${id}/pdf/${'a'.repeat(16)}/0`, { method: 'PUT', body: 'hello' }) === 415);
    check('Зіпсовані дані відхилено', await f(`/i/${id}/sub`, { method: 'PUT', body: '{"pdf":{"id":"../x"}}' }) === 400);
    await js(`$('inviteBox').querySelector('[data-a=del]').click()`); await sleep(200);
    await js(`[...$('askButtons').querySelectorAll('button')].pop().click()`);
    check('Посилання скасовано', await until(async () => await js(`return data.invites.length === 0`) && await f('/i/' + id) === 404));
  } catch (e) { check('Тест без винятків', false, e.stack); }
  console.log(`РАЗОМ: ${res.filter(Boolean).length}/${res.length}`); app.exit(res.every(Boolean) ? 0 : 1);
};

// Сторінка проповідника: PDF + нотатки + місця з Біблії → «Надіслати».
// Чернетка (разом із PDF) лежить у цьому браузері, на сервер іде лише після «Надіслати».
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const PART = 20 * 1024 * 1024, MAX = 4 * PART, MAX_PAGES = 400;
const id = location.hash.slice(1);
const { BibleRef, BibleSearch, PresOrder } = window;
const rnd = n => [...crypto.getRandomValues(new Uint8Array(n))].map(x => x.toString(16).padStart(2, '0')).join('');

let st = null;      // { name, notes, inserts, order, pdf: {id,size,parts}, rev, dirty, uploaded }
let blob = null, doc = null, sending = false;

function status(t = '', err = false) { $('status').textContent = t; $('status').classList.toggle('err', err); }
async function call(path, opt) {
  let r;
  try { r = await fetch('/api/i/' + id + path, opt); } catch { throw new Error('Немає зв’язку. Перевірте інтернет і спробуйте ще раз.'); }
  if (!r.ok) { const e = new Error((await r.json().catch(() => ({}))).error || 'Помилка сервера'); e.status = r.status; throw e; }
  return r;
}

// ---------- чернетка ----------
const db = new Promise((res, rej) => { const r = indexedDB.open('svitylnyk', 1); r.onupgradeneeded = () => r.result.createObjectStore('d'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
db.catch(() => {});
async function dbDo(mode, fn) { const d = await db; return new Promise((res, rej) => { const t = d.transaction('d', mode), q = fn(t.objectStore('d')); t.oncomplete = () => res(q.result); t.onerror = t.onabort = () => rej(t.error); }); }
let draftWarned = false;
const draftFail = () => { if (!draftWarned) { draftWarned = true; status('Браузер не дозволяє зберегти чернетку. Не закривайте сторінку, доки не надішлете.', true); } };
const saveState = () => dbDo('readwrite', s => s.put(JSON.parse(JSON.stringify(st)), id + ':s')).catch(draftFail);
const savePdf = () => dbDo('readwrite', s => s.put(blob, id + ':p')).catch(draftFail);
let timer;
function changed() {
  st.dirty = true; clearTimeout(timer); timer = setTimeout(saveState, 300);
  sendBtn(); status(st.rev ? 'Є зміни, яких церква ще не отримала. Натисніть «Надіслати».' : 'Чернетка зберігається на цьому пристрої. Коли все готово, натисніть «Надіслати».');
}
addEventListener('pagehide', () => { if (st) saveState(); });
function sendBtn() { $('btnSend').classList.toggle('hidden', !st); $('btnSend').disabled = sending || !st || !st.dirty; $('btnSend').textContent = sending ? 'Надсилаю…' : st && st.rev ? (st.dirty ? 'Надіслати зміни' : 'Надіслано') : 'Надіслати'; }

// ---------- PDF ----------
let lib;
async function openPdf(b) {
  lib ||= await import('./pdfjs/pdf.min.mjs');
  lib.GlobalWorkerOptions.workerSrc = new URL('./pdfjs/pdf.worker.min.mjs', location.href).href;
  const base = new URL('./pdfjs/', location.href).href;
  return lib.getDocument({ data: new Uint8Array(await b.arrayBuffer()), cMapUrl: base + 'cmaps/', cMapPacked: true, standardFontDataUrl: base + 'standard_fonts/', isEvalSupported: false }).promise;
}
async function takeFile(f) {
  if (!f || sending) return;
  if (!/\.pdf$/i.test(f.name) && f.type !== 'application/pdf') return status('Потрібен саме PDF. Збережіть презентацію як PDF і спробуйте ще раз.', true);
  if (f.size > MAX) return status('Файл більший за 80 МБ. Збережіть PDF зі стисненими зображеннями.', true);
  status('Відкриваю PDF…');
  let d;
  try { d = await openPdf(f); } catch (e) { return status(e && e.name === 'PasswordException' ? 'PDF захищено паролем. Збережіть його без пароля.' : 'Не вдалося прочитати цей PDF.', true); }
  if (d.numPages > MAX_PAGES) return status(`У файлі ${d.numPages} сторінок, а можна до ${MAX_PAGES}.`, true);
  doc = d; blob = f;
  const old = st;
  st = { name: old ? old.name : f.name.replace(/\.pdf$/i, ''), notes: old ? old.notes : {}, inserts: old ? old.inserts : [], order: old ? old.order : [], rev: old ? old.rev : 0,
    pdf: { id: rnd(8), size: f.size, parts: Math.ceil(f.size / PART) }, uploaded: false };
  savePdf(); show(); changed();
}
$('file').onchange = e => { takeFile(e.target.files[0]); e.target.value = ''; };
$('btnReplace').onclick = () => { if (!sending) $('file').click(); };
addEventListener('dragover', e => { e.preventDefault(); $('drop').classList.add('over'); });
addEventListener('dragleave', () => $('drop').classList.remove('over'));
addEventListener('drop', e => { e.preventDefault(); $('drop').classList.remove('over'); if (id && e.dataTransfer.files[0]) takeFile(e.dataTransfer.files[0]); });

// мініатюри малюємо по одній, коли до них догортали
const cache = new Map(); let queue = Promise.resolve();
const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { io.unobserve(e.target); thumb(e.target); } }), { rootMargin: '400px' });
function thumb(box) {
  const i = +box.dataset.page, d = doc, hit = cache.get(i);
  if (hit) return box.replaceChildren(hit);
  queue = queue.then(async () => {
    if (d !== doc) return;
    const pg = await d.getPage(i + 1), v = pg.getViewport({ scale: 1 }), vp = pg.getViewport({ scale: 480 / v.width });
    const c = document.createElement('canvas'); c.width = Math.round(vp.width); c.height = Math.round(vp.height);
    await pg.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
    if (d !== doc) return;
    const img = new Image(); img.alt = `Слайд ${i + 1}`; img.src = c.toDataURL('image/jpeg', 0.8); c.width = c.height = 0; await img.decode();
    if (d !== doc) return;
    cache.set(i, img); const now = document.querySelector(`[data-page="${i}"]`); if (now) now.replaceChildren(img);
  }).catch(e => console.warn(e));
}

// ---------- список ----------
const pseudo = () => ({ pages: { length: doc.numPages }, inserts: st.inserts, order: st.order });
function order() { const p = pseudo(); st.order = PresOrder.ensure(p); return st.order; }
function show() { cache.clear(); $('start').classList.add('hidden'); $('editor').classList.remove('hidden'); $('name').value = st.name; draw(); sendBtn(); }
function draw() {
  const ord = order();
  // нотатки сторінок, яких у новому PDF уже немає
  for (const k of Object.keys(st.notes)) if (!ord.includes(k)) delete st.notes[k];
  $('list').innerHTML = ord.map((t, i) => {
    const x = st.inserts.find(q => q.id === t), what = x ? esc(x.ref) : `Слайд ${+t.slice(1) + 1}`;
    return `<li data-t="${t}">${x ? `<div class="vs"><b>${esc(x.ref)}</b>${esc(x.text)}</div>` : `<div class="th" data-page="${t.slice(1)}"></div>`}
      <div><label><span class="cap">${what} · нотатка</span><textarea maxlength="4000" placeholder="Про що говорити">${esc(st.notes[t] || '')}</textarea></label>
      <div class="acts"><button data-a="add">+ Місце з Біблії після</button><button data-a="up" aria-label="${what}: вище" ${i ? '' : 'disabled'}>↑</button><button data-a="down" aria-label="${what}: нижче" ${i < ord.length - 1 ? '' : 'disabled'}>↓</button>${x ? '<button data-a="del">Прибрати</button>' : ''}</div></div></li>`;
  }).join('');
  document.querySelectorAll('.th').forEach(b => io.observe(b));
}
$('name').oninput = () => { st.name = $('name').value; changed(); };
$('list').oninput = e => { const t = e.target.closest('li').dataset.t, v = e.target.value; if (v.trim()) st.notes[t] = v; else delete st.notes[t]; changed(); };
$('list').onclick = e => {
  const b = e.target.closest('[data-a]'); if (!b) return;
  const t = b.closest('li').dataset.t, a = b.dataset.a;
  if (a === 'add') return openPick(t);
  if (a === 'del') { st.inserts = st.inserts.filter(x => x.id !== t); delete st.notes[t]; }
  else { const p = pseudo(); PresOrder.step(p, t, a === 'up' ? -1 : 1); st.order = p.order; }
  draw(); changed();
  const li = document.querySelector(`li[data-t="${t}"]`); if (li) { li.scrollIntoView({ block: 'nearest' }); const n = li.querySelector(`[data-a="${a}"]`); if (n) n.focus(); }
};

// ---------- Біблія ----------
const BIBLES = [['church', 'Як у церкві'], ['uk_kulish', 'Куліш–Пулюй'], ['uk_npu', 'Новий переклад (Новий Завіт)'], ['ru_synodal', 'Русский (Синодальный)']];
$('bible').innerHTML = BIBLES.map(([v, n]) => `<option value="${v}">${n}</option>`).join('');
const loaded = {};
const fileOf = () => $('bible').value === 'church' ? 'uk_kulish' : $('bible').value;
function getBible(f) {
  return loaded[f] ||= fetch(`/bibles/${f}.json`).then(r => { if (!r.ok) throw 0; return r.json(); }).catch(() => { delete loaded[f]; throw new Error('Не вдалося завантажити Біблію. Перевірте інтернет.'); });
}
let pk = null, seq = 0;
function openPick(after) {
  pk = { after, book: -1, ch: 0, a: -1, z: -1 }; $('q').value = ''; $('verses').innerHTML = ''; $('pOk').disabled = true;
  hint(); $('pick').showModal(); $('q').focus(); getBible(fileOf()).catch(e => { $('pHint').textContent = e.message; });
}
function hint() { $('pHint').textContent = $('bible').value === 'church' ? 'На екрані буде переклад вашої церкви. Тут для орієнтиру показано текст Куліша.' : 'Клацніть перший вірш, потім останній.'; }
async function find() {
  const n = ++seq, q = $('q').value.trim(); if (!q) { $('verses').innerHTML = ''; $('pOk').disabled = true; return; }
  let B; try { B = await getBible(fileOf()); } catch (e) { $('pHint').textContent = e.message; return; }
  if (n !== seq) return;
  const r = BibleRef.parse(q, B.books.map(b => b.name));
  if (r) return chapter(B, r.book, r.chapter, r.v1, r.v2);
  pk.book = -1; $('pOk').disabled = true;
  const res = BibleSearch.search(q, [{ id: 'x', bible: B }], { limit: 30 });
  $('verses').innerHTML = res.results.map(x => `<button data-r="${x.b},${x.c},${x.v + 1}"><b>${esc(B.books[x.b].name)} ${x.c}:${x.v + 1}</b> ${BibleSearch.highlight(B.books[x.b].chapters[x.c - 1][x.v], res.stems, esc)}</button>`).join('') || '<p class="hint">Нічого не знайдено. Спробуйте інші слова або напишіть місце, наприклад Ів 3:16.</p>';
}
function chapter(B, book, ch, v1, v2) {
  const C = B.books[book] && B.books[book].chapters[ch - 1];
  pk.book = -1; $('pOk').disabled = true;
  if (!C || !C.length) { $('verses').innerHTML = '<p class="hint">У цьому перекладі такого розділу немає.</p>'; return; }
  const a = v1 && v1 <= C.length ? v1 : -1;
  Object.assign(pk, { B, book, ch, C, a, z: a > 0 ? Math.max(a, Math.min(v2 || a, C.length)) : -1 }); verses();
  const on = $('verses').querySelector('.on'); if (on) on.scrollIntoView({ block: 'center' });
}
function verses() {
  $('verses').innerHTML = `<b>${esc(pk.B.books[pk.book].name)} ${pk.ch}</b>` + pk.C.map((t, i) => { const on = i + 1 >= pk.a && i + 1 <= pk.z; return `<button data-v="${i + 1}" aria-pressed="${on}" class="${on ? 'on' : ''}"><b>${i + 1}</b> ${esc(t || '—')}</button>`; }).join('');
  $('pOk').disabled = pk.a < 1;
}
$('verses').onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.r) { const [bk, c, v] = b.dataset.r.split(',').map(Number); getBible(fileOf()).then(B => chapter(B, bk, c, v, v)); return; }
  const v = +b.dataset.v;
  if (pk.a > 0 && pk.a === pk.z && v > pk.a) pk.z = v; else pk.a = pk.z = v;
  const top = $('verses').scrollTop; verses(); $('verses').scrollTop = top;
};
let qt; $('q').oninput = () => { clearTimeout(qt); qt = setTimeout(find, 250); };
$('q').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); clearTimeout(qt); find(); } };
$('bible').onchange = () => { hint(); find(); };
$('pOk').onclick = () => {
  const { a, z, book, ch, B, C } = pk; if (book < 0 || a < 1) return;
  const x = { id: 'b' + rnd(8), bibleId: `builtin:${fileOf()}.json`, church: $('bible').value === 'church', book, ch, v1: a, v2: z, joined: $('joined').checked && z > a,
    ref: `${B.books[book].name} ${ch}:${a}${z > a ? '–' + z : ''}`, text: C.slice(a - 1, z).join(' ') };
  st.inserts.push(x); const p = pseudo(); PresOrder.placeNew(p, x.id, pk.after); st.order = p.order;
  $('pick').close(); draw(); changed();
  document.querySelector(`li[data-t="${x.id}"]`).scrollIntoView({ block: 'center' });
};

// ---------- надсилання ----------
$('btnSend').onclick = async () => {
  if (sending || !st || !st.dirty) return;
  sending = true; sendBtn(); $('editor').inert = true;
  try {
    if (!st.uploaded) {
      for (let k = 0; k < st.pdf.parts; k++) {
        status(st.pdf.parts > 1 ? `Надсилаю слайди: частина ${k + 1} з ${st.pdf.parts}…` : 'Надсилаю слайди…');
        await call(`/pdf/${st.pdf.id}/${k}`, { method: 'PUT', body: blob.slice(k * PART, (k + 1) * PART) });
      }
      st.uploaded = true;
    }
    const r = await (await call('/sub', { method: 'PUT', body: JSON.stringify({ name: st.name, notes: st.notes, inserts: st.inserts, order: order(), pdf: st.pdf }) })).json();
    st.rev = r.rev; st.dirty = false; clearTimeout(timer); await saveState();
    status('Надіслано. Церква отримає презентацію, коли відкриє Світильник. Ви можете змінити її й надіслати ще раз.');
  } catch (e) { status(e.message + ' Ваша робота збережена на цьому пристрої.', true); }
  finally { sending = false; $('editor').inert = false; sendBtn(); }
};

// ---------- старт ----------
async function fromServer(sub) {
  const bufs = [];
  for (let k = 0; k < sub.pdf.parts; k++) bufs.push(await (await call(`/pdf/${sub.pdf.id}/${k}`)).blob());
  blob = new Blob(bufs, { type: 'application/pdf' }); doc = await openPdf(blob);
  for (const x of sub.inserts) {
    const B = await getBible(x.bibleId.replace(/^builtin:|\.json$/g, '')), bk = B.books[x.book];
    x.ref = `${bk.name} ${x.ch}:${x.v1}${x.v2 > x.v1 ? '–' + x.v2 : ''}`; x.text = ((bk.chapters || [])[x.ch - 1] || []).slice(x.v1 - 1, x.v2).join(' ');
  }
  st = { ...sub, dirty: false, uploaded: true };
  await savePdf(); await saveState();
}
(async () => {
  if (!/^[a-f0-9]{32}$/.test(id)) return status('Відкрийте повне посилання, яке вам надіслала церква.', true);
  let inv = null, offline = null;
  try { inv = await (await call('')).json(); } catch (e) { if (e.status) return status(e.status === 404 ? 'Посилання вже не діє. Попросіть церкву надіслати нове.' : e.message, true); offline = e; }
  if (inv) {
    $('hTitle').textContent = inv.title || 'Презентація для служіння';
    $('hSub').textContent = `${inv.speaker ? inv.speaker + ' · ' : ''}діє до ${new Date(inv.exp * 1000).toLocaleDateString('uk-UA', { day: 'numeric', month: 'long' })}`;
  }
  const s = await dbDo('readonly', o => o.get(id + ':s')).catch(() => null), p = await dbDo('readonly', o => o.get(id + ':p')).catch(() => null);
  const newer = inv && inv.sub && (!s || !p || (!s.dirty && inv.sub.rev > s.rev));
  if (newer) await fromServer(inv.sub);
  else if (s && p) { st = s; blob = p; doc = await openPdf(p); }
  else if (offline) throw offline;
  if (st) { show(); status(st.dirty ? 'Відкрито чернетку з цього пристрою. Церква її ще не отримала.' : 'Презентацію вже надіслано. Можна змінити її й надіслати ще раз.'); }
  else { $('start').classList.remove('hidden'); status(); }
})().catch(e => { console.error(e); status(e.message || 'Не вдалося відкрити сторінку.', true); });
addEventListener('hashchange', () => location.reload());

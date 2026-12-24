// Світильник — логіка пульта
const $ = id => document.getElementById(id);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

const SAMPLE_SONG = {
  title: 'В Тебе я нуждаюсь', author: 'M.Worship', source: 'https://holychords.pro/79698',
  text: `Intro:

1 Куплет:
Вот моё сердце здесь,
Иду к Тебе как есть.
Всё что имею, отдаю!

Вот моя вера, Бог,
С горчичное зерно.
Всё что имею, отдаю!

Пред припев:
В обещаниях Твоих есть надежда!
Края прикоснусь Твоей я одежды!

Припев:
В Тебе я нуждаюсь, о Иисус!
Я жить Тобой жажду, быть там где Ты есть?
Бегу я туда где, Господь, Твоё сердце,
Где славы Твоей я коснусь очень нежно.

2 Куплет:
Ты совершен во всём,
Я знаю, день за днём,
Лишь Ты мне жажду утолишь!

Возлюбленный мой Бог,
Кроме Тебя никто
Не в силах душу напоить!

Пред припев:
В обещаниях Твоих есть надежда!
Края прикоснусь Твоей я одежды!

Припев:
В Тебе я нуждаюсь, о Иисус!
Я жить Тобой жажду, быть там где Ты есть?
Бегу я туда где, Господь, Твоё сердце,
Где славы Твоей я коснусь очень нежно.

Проигрыш:
Ооооо
Я к Тебе прикоснусь.

Бридж:
Вот я! Боже
Яви мне Себя, о Иисус!
До края наполни.
Коснусь я Тебя мой Иисус!`
};


const PRESETS = [
  { name: 'Класика', s: { textColor: '#ffffff', bgColor: '#000000', bgImage: '', refColor: '#ffd36b', shadowStrength: 70, outlineWidth: 0 } },
  { name: 'Ніч', s: { textColor: '#ffffff', bgColor: '#0d1b3d', bgImage: '', refColor: '#9cc3ff', shadowStrength: 70, outlineWidth: 0 } },
  { name: 'Тепло', s: { textColor: '#fff4dc', bgColor: '#3a1f0b', bgImage: '', refColor: '#ffc46b', shadowStrength: 70, outlineWidth: 0 } },
  { name: 'Світлий', s: { textColor: '#111111', bgColor: '#f5f3ee', bgImage: '', refColor: '#8a5a00', shadowStrength: 0, outlineWidth: 0 } },
  { name: 'Жовтий', s: { textColor: '#ffe14d', bgColor: '#000000', bgImage: '', refColor: '#ffffff', shadowStrength: 70, outlineWidth: 0 } },
  { name: 'Хромакей', s: { textColor: '#ffffff', bgColor: '#00b140', bgImage: '', refColor: '#ffffff', shadowStrength: 60, outlineWidth: 1, outlineColor: '#000000', valign: 'bottom' } }
];
// готові поєднання шрифту, товщини та інтервалів
const FONT_PRESETS = [
  { name: 'Сучасний', s: { fontFamily: 'Montserrat', fontUrl: '', fontWeight: 700, italic: false, uppercase: false, letterSpacing: 0, lineHeight: 1.25 } },
  { name: 'Строгий', s: { fontFamily: 'Oswald', fontUrl: '', fontWeight: 500, italic: false, uppercase: true, letterSpacing: 3, lineHeight: 1.2 } },
  { name: 'Легкий', s: { fontFamily: 'Manrope', fontUrl: '', fontWeight: 500, italic: false, uppercase: false, letterSpacing: 0, lineHeight: 1.35 } },
  { name: 'Класичний', s: { fontFamily: 'PT Serif', fontUrl: '', fontWeight: 700, italic: false, uppercase: false, letterSpacing: 0, lineHeight: 1.3 } },
  { name: 'Святковий', s: { fontFamily: 'Playfair Display', fontUrl: '', fontWeight: 600, italic: true, uppercase: false, letterSpacing: 0, lineHeight: 1.3 } },
  { name: 'Великий і чіткий', s: { fontFamily: 'Rubik', fontUrl: '', fontWeight: 800, italic: false, uppercase: true, letterSpacing: 1, lineHeight: 1.15 } }
];
const SYSTEM_FONTS = ['Arial', 'Segoe UI', 'Calibri', 'Verdana', 'Tahoma', 'Trebuchet MS', 'Georgia', 'Times New Roman', 'Cambria', 'Palatino Linotype', 'Impact', 'Arial Black', 'Franklin Gothic Medium', 'Helvetica Neue', 'Avenir Next', 'Futura', 'Gill Sans', 'Optima', 'Noto Sans', 'Ubuntu'];

// ---------- Стан ----------
let data = null;
let bibleList = [];
const bibleCache = {};
let current = null;      // {type:'song', id} | {type:'bible', bibleId, book, ch}
let currentTitle = '';
let slides = [];
let sel = -1, selEnd = -1;
let selAuto = false;   // true, коли перегляд сам перейшов на наступний слайд після показу
let live = { key: null, index: -1, end: -1, slide: null, label: '', item: null };
let hidden = false, black = false;
let outRes = { width: 1920, height: 1080 };
let planPos = -1;
let editingId = null;
let outputOpen = true;
let lastDisplays = null;

const style = () => data.settings.style;
const itemKey = it => !it ? null : it.type === 'song' ? 'song:' + it.id : it.type === 'text' ? 'text:' + hashStr(it.text || '') : it.type === 'media' ? 'media' : it.type === 'pres' ? 'pres:' + it.id : `bible:${it.bibleId}:${it.book}:${it.ch}`;
const mode = () => black ? 'black' : (hidden || !live.slide) ? 'clear' : 'text';
// Набрано не в тій розкладці: «dtkbrf» → «велика» (укр./рос.), «мук» → «ver»
const EN = "qwertyuiop[]asdfghjkl;'zxcvbnm,.`";
const UK = "йцукенгшщзхїфівапролджєячсмитьбю'";
const RU = "йцукенгшщзхъфывапролджэячсмитьбюё";
const mapStr = (q, from, to) => [...q].map(c => { const i = from.indexOf(c); return i < 0 ? c : to[i]; }).join('');
function layoutVariants(q) {
  q = (q || '').toLowerCase();
  const out = new Set([q]);
  if (/[a-z;'\[\],.`]/.test(q)) { out.add(mapStr(q, EN, UK)); out.add(mapStr(q, EN, RU)); }
  if (/[а-яіїєґё]/.test(q)) { out.add(mapStr(q, UK, EN)); out.add(mapStr(q, RU, EN)); }
  return [...out].filter(Boolean);
}
const normTitle = s => (s || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

// ---------- Помилки: ніколи не «падаємо» ----------
window.addEventListener('error', e => { reportError(e.error || e.message); });
window.addEventListener('unhandledrejection', e => { reportError(e.reason); });
let lastErrToast = 0;
function reportError(err) {
  window.__errCount = (window.__errCount || 0) + 1;
  const msg = (err && (err.stack || err.message)) || String(err);
  try { api.log(msg); } catch {}
  console.error(err);
  if (Date.now() - lastErrToast > 4000) { lastErrToast = Date.now(); toast('Сталася дрібна помилка, але програма працює далі. Її записано в журнал.', { err: true }); }
}
// обгортка для обробників кнопок
const guard = fn => function (...a) { try { const r = fn.apply(this, a); if (r && r.catch) r.catch(reportError); return r; } catch (e) { reportError(e); } };

// ---------- Збереження ----------
let saveTimer = null, saving = false, pendingSave = false, saveFails = 0;
function setSaveState(kind, text) { const el = $('saveState'); el.className = 'save ' + kind; el.textContent = text; }
function save(immediate) {
  clearTimeout(saveTimer);
  pushRemote();
  setSaveState('busy', 'Зберігаю…');
  saveTimer = setTimeout(doSave, immediate ? 0 : 300);
}
async function doSave() {
  if (saving) { pendingSave = true; return; }
  saving = true;
  try {
    await api.saveData(data);
    saveFails = 0;
    setSaveState('ok', 'Усе збережено');
  } catch (e) {
    saveFails++;
    api.log('Помилка збереження: ' + (e && e.message));
    setSaveState('err', 'Не вдалося зберегти — повторюю…');
    if (saveFails === 3) toast('Не вдається зберегти дані. Перевірте, чи є місце на диску. Програма пробуватиме далі.', { err: true, ms: 8000 });
    setTimeout(() => save(true), Math.min(10000, 1000 * saveFails));
  } finally {
    saving = false;
    if (pendingSave) { pendingSave = false; save(true); }
  }
}
window.flushSave = () => { clearTimeout(saveTimer); try { return api.saveDataSync(data); } catch (e) { return false; } };
window.addEventListener('beforeunload', () => { if (data) window.flushSave(); });

function pushSession() {
  try {
    api.setSession({ current, sel, selEnd, live, hidden, black, planPos });
    if (current) data.settings.lastItem = current;
  } catch {}
}

// ---------- Повідомлення / діалоги ----------
function toast(msg, opts = {}) {
  const t = $('toast');
  $('toastText').textContent = msg;
  t.className = 'toast' + (opts.err ? ' err' : '');
  const b = $('toastAction');
  if (opts.action) { b.textContent = opts.action; b.classList.remove('hidden'); b.onclick = () => { t.classList.add('hidden'); opts.onAction(); }; }
  else b.classList.add('hidden');
  clearTimeout(t._t); t._t = setTimeout(() => t.classList.add('hidden'), opts.ms || (opts.action ? 7000 : opts.err ? 5000 : 2500));
}

// buttons: [{label, value, primary, danger}]
function ask({ title, text = '', input = null, area = null, buttons }) {
  return new Promise(res => {
    $('askTitle').textContent = title;
    $('askText').textContent = text;
    const multi = area !== null;
    const inp = multi ? $('askArea') : $('askInput');
    $('askInput').classList.toggle('hidden', multi || input === null);
    $('askArea').classList.toggle('hidden', !multi);
    $('askModal').querySelector('.dialog').classList.toggle('wide', multi);
    const hasInput = multi || input !== null;
    inp.value = (multi ? area : input) || '';
    const box = $('askButtons'); box.innerHTML = '<span class="spacer"></span>';
    const val = () => multi ? inp.value.replace(/\r/g, '').trim() : inp.value.trim();
    const done = v => { $('askModal').classList.add('hidden'); inp.onkeydown = null; res(v); };
    buttons = buttons || (hasInput ? [{ label: 'Скасувати', value: null }, { label: 'OK', value: '__input', primary: true }] : [{ label: 'OK', value: true, primary: true }]);
    for (const b of buttons) {
      const el = document.createElement('button');
      el.textContent = b.label;
      if (b.primary) el.className = 'primary';
      if (b.danger) el.className = 'danger';
      el.onclick = () => done(b.value === '__input' ? val() : b.value);
      box.appendChild(el);
    }
    inp.onkeydown = e => {
      if (e.key === 'Escape') done(null);
      else if (e.key === 'Enter' && (!multi || e.ctrlKey || e.metaKey)) { e.preventDefault(); done(val()); }
    };
    $('askModal').classList.remove('hidden');
    setTimeout(() => { if (hasInput) { inp.focus(); if (!multi) inp.select(); } else box.lastChild.focus(); });
    $('askModal')._cancel = () => done(null);
  });
}
const confirmAsk = (title, text, yes = 'Так', danger = true) => ask({ title, text, buttons: [{ label: 'Скасувати', value: false }, { label: yes, value: true, primary: !danger, danger }] });
const anyModalOpen = () => ['songModal', 'askModal', 'helpModal', 'listModal', 'cdModal', 'styleModal', 'statsModal', 'bpModal'].some(id => !$(id).classList.contains('hidden'));

// ---------- Біблія ----------
async function getBible(id) {
  if (!bibleCache[id]) {
    try { bibleCache[id] = JSON.parse(await api.bibleLoad(id)); }
    catch (e) { reportError(e); toast('Не вдалося відкрити цей переклад Біблії', { err: true }); throw e; }
  }
  return bibleCache[id];
}
function shortBook(name) {
  let s = name.replace(/^(Від|От|До|Послання до)\s+/i, '').replace(/^(\d)\s+(до|к)\s+/i, '$1 ');
  s = s.charAt(0).toUpperCase() + s.slice(1);
  return s.length > 11 ? s.slice(0, 10) + '.' : s;
}
async function renderBooks() {
  const bible = await getBible(data.settings.bibleId);
  const mk = (from, to, box) => {
    box.innerHTML = '';
    for (let i = from; i < to && i < bible.books.length; i++) {
      const b = document.createElement('button');
      b.textContent = shortBook(bible.books[i].name);
      b.title = bible.books[i].name;
      if (current && current.type === 'bible' && current.book === i) b.className = 'active';
      if (!bible.books[i].chapters.length) { b.disabled = true; b.title += ' — немає в цьому перекладі'; }
      b.onclick = guard(() => showChapters(i));
      box.appendChild(b);
    }
  };
  mk(0, 39, $('booksOT'));
  const hasOT = bible.books.slice(0, 39).some(b => b.chapters.length);
  $('booksOT').classList.toggle('hidden', !hasOT);
  $('booksOT').previousElementSibling.classList.toggle('hidden', !hasOT);
  mk(39, bible.books.length, $('booksNT'));
}
async function showChapters(bookIdx) {
  const bible = await getBible(data.settings.bibleId);
  const book = bible.books[bookIdx];
  $('chapBook').textContent = book.name + ' — оберіть розділ';
  const g = $('chapGrid'); g.innerHTML = '';
  book.chapters.forEach((_, i) => {
    const b = document.createElement('button');
    b.textContent = i + 1;
    if (current && current.type === 'bible' && current.book === bookIdx && current.ch === i + 1) b.className = 'active';
    b.onclick = guard(async () => { await loadItem({ type: 'bible', bibleId: data.settings.bibleId, book: bookIdx, ch: i + 1 }, { sel: 0 }); showChapters(bookIdx); });
    g.appendChild(b);
  });
  $('bibleNav').classList.add('hidden');
  $('bibleResultsBox').classList.add('hidden');
  $('chapterBox').classList.remove('hidden');
}
function showBooks() {
  $('chapterBox').classList.add('hidden');
  $('bibleResultsBox').classList.add('hidden');
  $('bibleNav').classList.remove('hidden');
  renderBooks();
}
async function goToRef(text) {
  if (!text.trim()) { toast('Напишіть місце, наприклад: Ів 3:16', { err: true }); return false; }
  const bible = await getBible(data.settings.bibleId);
  const names = bible.books.map(b => b.name);
  let r = BibleRef.parse(text, names);
  if (!r) for (const v of layoutVariants(text).slice(1)) { r = BibleRef.parse(v, names); if (r) break; }
  if (!r) { toast('Не зрозумів посилання. Спробуйте так: Ів 3:16, Пс 23, Рим 8:28-31', { err: true }); return false; }
  const book = bible.books[r.book];
  if (book && !book.chapters.length) { toast(`Книги «${book.name}» немає в перекладі «${bible.name}». Оберіть інший переклад угорі.`, { err: true, ms: 6000 }); return false; }
  if (!book || r.chapter < 1 || r.chapter > book.chapters.length) { toast(`У книзі «${book ? book.name : '?'}» лише ${book ? book.chapters.length : 0} розділів`, { err: true }); return false; }
  const n = book.chapters[r.chapter - 1].length;
  if (r.v1 && r.v1 > n) toast(`У розділі лише ${n} віршів — показую останній`);
  const v1 = r.v1 ? Math.min(r.v1, n) : 1;
  const v2 = r.v2 ? Math.min(Math.max(r.v2, v1), n) : v1;
  await loadItem({ type: 'bible', bibleId: data.settings.bibleId, book: r.book, ch: r.chapter }, { sel: v1 - 1, selEnd: v2 - 1 });
  showChapters(r.book);
  if (!r.v1) {
    // назвали лише розділ — одразу даємо шукати вірш у ньому
    setTimeout(() => $('chapFind').focus(), 50);
    toast('Розділ відкрито. Напишіть кілька слів з вірша вгорі — знайду його', { ms: 4000 });
  } else toast('Знайдено й підсвічено. Натисніть Enter або клацніть вірш — і він з’явиться на екрані', { ms: 4000 });
  return true;
}
// ---------- Розумний пошук у Біблії ----------
// Переклад для показу — першим; решта допомагають знайти цитату, сказану іншими словами.
// Псалми з нумерацією Септуаґінти: Синодальний і переклади, які імпорт позначив numbering: 'lxx'
const isLxx = (id, bible) => (bible && bible.numbering === 'lxx') || /synodal/i.test(id) || /синодал/i.test((bible && bible.name) || '');
async function searchBibles() {
  const ids = [data.settings.bibleId, ...bibleList.map(b => b.id).filter(id => id !== data.settings.bibleId)];
  const out = [];
  for (const id of ids) { try { const bible = await getBible(id); out.push({ id, bible, lxxPsalms: isLxx(id, bible) }); } catch {} }
  return out;
}
let bsWarm = null;
function warmBibleSearch() {
  if (!bsWarm) bsWarm = (async () => { for (const b of await searchBibles()) { BibleSearch.indexOf(b.bible); await new Promise(r => setTimeout(r, 40)); } })().catch(() => { bsWarm = null; });
  return bsWarm;
}
// канонічний номер розділу (як у більшості перекладів) ↔ номер у перекладі для показу
const toDisplayCh = (book, c) => book === 18 && isLxx(data.settings.bibleId, bibleCache[data.settings.bibleId]) ? BibleSearch.hebrewPsalmToSynodal(c) : c;
const toCanonCh = (book, c) => book === 18 && isLxx(data.settings.bibleId, bibleCache[data.settings.bibleId]) ? BibleSearch.synodalPsalmToHebrew(c) : c;
function historyBoost() {
  const set = new Set();
  for (const h of data.history.slice(0, 1500)) {
    const it = h.item; if (!it || it.type !== 'bible' || !it.v1) continue;
    const c = it.book === 18 && isLxx(it.bibleId, bibleCache[it.bibleId]) ? BibleSearch.synodalPsalmToHebrew(it.ch) : it.ch;
    for (let v = it.v1; v <= (it.v2 || it.v1) && v < it.v1 + 6; v++) set.add(`${it.book}:${c}:${v - 1}`);
  }
  return set;
}
// що написали: точне місце, розділ + слова, чи просто слова
function parseBibleQuery(raw, names) {
  raw = String(raw || '').trim();
  if (!raw) return null;
  const tryRef = t => { let r = BibleRef.parse(t, names); if (!r) for (const v of layoutVariants(t).slice(1)) { r = BibleRef.parse(v, names); if (r) break; } return r; };
  const r = tryRef(raw);
  if (r) return { kind: 'ref', r };
  const toks = raw.split(/\s+/);
  for (let k = Math.min(3, toks.length - 1); k >= 1; k--) {
    const head = toks.slice(0, k).join(' ');
    if (!/\d/.test(head)) continue;
    const h = tryRef(head);
    if (h && h.v1) return { kind: 'ref', r: h };
    if (h) return { kind: 'words', q: toks.slice(k).join(' '), scope: { book: h.book, chapter: h.chapter } };
  }
  return { kind: 'words', q: raw, scope: null };
}
async function runBibleSearch(q, scope, limit = 60) {
  const bibles = await searchBibles();
  let res = BibleSearch.search(q, bibles, { scope: scope ? { book: scope.book, chapter: toCanonCh(scope.book, scope.chapter) } : null, boost: historyBoost(), limit });
  let used = q;
  if (!res.results.length) for (const v of layoutVariants(q).slice(1)) { const r2 = BibleSearch.search(v, bibles, { scope: scope ? { book: scope.book, chapter: toCanonCh(scope.book, scope.chapter) } : null, limit }); if (r2.results.length) { res = r2; used = v; break; } }
  const disp = bibles[0].bible, names = Object.fromEntries(bibles.map(b => [b.id, b.bible.name]));
  const results = res.results.map(x => {
    const ch = toDisplayCh(x.b, x.c);
    const book = disp.books[x.b];
    let text = book && book.chapters[ch - 1] && book.chapters[ch - 1][x.v];
    let fromOther = false;
    if (!text || text.startsWith('(у джерелі')) {
      const src = bibles.find(b => b.id === x.via).bible, sc = x.via !== bibles[0].id && isLxx(x.via, src) && x.b === 18 ? BibleSearch.hebrewPsalmToSynodal(x.c) : x.c;
      text = (src.books[x.b].chapters[sc - 1] || [])[x.v] || ''; fromOther = true;
    }
    const bookName = (book && book.name) || bibles.find(b => b.id === x.via).bible.books[x.b].name;
    return { b: x.b, ch, v: x.v, ref: `${bookName} ${ch}:${x.v + 1}`, text, via: x.own ? '' : names[x.via], fromOther, score: x.score, exists: !!(book && book.chapters[ch - 1] && book.chapters[ch - 1][x.v]) };
  });
  return { results, stems: res.stems || [], used, changedLayout: used !== q };
}
let bibleSearchSeq = 0, bibleSearchTimer = null, lastBibleResults = [];
async function smartBible(raw, enter) {
  const bible = await getBible(data.settings.bibleId);
  const names = bible.books.map(b => b.name);
  const p = parseBibleQuery(raw, names);
  if (!p) { showBooks(); return; }
  if (p.kind === 'ref') {
    if (!enter) { $('bibleHint').textContent = 'Enter — відкрити це місце'; return; }
    if (await goToRef(raw)) $('bibleRef').blur();
    return;
  }
  const words = BibleSearch.queryWords(p.q).words;
  if (!words.length || (!p.scope && words.join('').length < 3)) {
    if (enter) toast('Напишіть місце (Ів 3:16) або кілька слів з цитати');
    return;
  }
  const seq = ++bibleSearchSeq;
  $('bibleHint').textContent = 'Шукаю…';
  const r = await runBibleSearch(p.q, p.scope);
  if (seq !== bibleSearchSeq) return;
  lastBibleResults = r.results;
  const scopeName = p.scope ? `${names[p.scope.book]} ${p.scope.chapter}` : '';
  $('bibleHint').textContent = r.changedLayout ? `Шукаю «${r.used}» (інша розкладка клавіатури)` : p.scope ? `Шукаю лише в: ${scopeName}` : 'Шукаю в усіх перекладах. Найкращий збіг — першим.';
  const box = $('bibleResults');
  box.innerHTML = r.results.length
    ? `<li class="day">${p.scope ? `У ${esc(scopeName)}: ` : ''}знайдено ${r.results.length}${r.results.length >= 60 ? '+' : ''} · Enter — перший</li>`
    : `<li class="empty-li">Нічого не знайдено.${p.scope ? ' Можливо, це інший розділ — спробуйте без номера розділу.' : ' Спробуйте менше слів або інші — головні з цитати.'}</li>`;
  r.results.forEach((x, i) => {
    const li = document.createElement('li');
    if (i === 0) li.classList.add('best');
    li.innerHTML = `<span class="t" style="white-space:normal"><b>${esc(x.ref)}</b>${x.via ? `<span class="via">збіг у: ${esc(x.via)}</span>` : ''}<span class="snip">${BibleSearch.highlight(x.text, r.stems, esc)}</span></span>`;
    li.title = 'Клік — підсвітити у перегляді. Подвійний клік — одразу на екран';
    li.onclick = guard(() => openBibleResult(x));
    li.ondblclick = guard(async () => { await openBibleResult(x); goLive(sel, selEnd); });
    box.appendChild(li);
  });
  $('bibleNav').classList.add('hidden');
  $('chapterBox').classList.add('hidden');
  $('bibleResultsBox').classList.remove('hidden');
  if (enter && r.results.length) openBibleResult(r.results[0]);
}
async function openBibleResult(x) {
  await loadItem({ type: 'bible', bibleId: data.settings.bibleId, book: x.b, ch: x.ch }, { sel: x.v, selEnd: x.v });
  if (!x.exists) toast('У вибраному перекладі цього вірша немає — оберіть інший переклад угорі', { err: true, ms: 5000 });
}
// пошук вірша всередині відкритого розділу
let chapFindTimer = null, chapMatches = { key: '', set: new Set() };
async function chapFind(q, enter) {
  document.querySelectorAll('#slides .slide.match').forEach(el => el.classList.remove('match'));
  chapMatches = { key: '', set: new Set() };
  if (!current || current.type !== 'bible') return;
  if (!BibleSearch.queryWords(q).words.length) { $('chapFind').classList.remove('nores'); return; }
  const r = await runBibleSearch(q, { book: current.book, chapter: current.ch }, 30);
  if ($('chapFind').value !== q) return;
  const hits = r.results.filter(x => x.ch === current.ch).map(x => x.v);
  $('chapFind').classList.toggle('nores', !hits.length);
  chapMatches = { key: itemKey(current), set: new Set(hits) };
  const els = $('slides').children;
  hits.forEach(v => els[v] && els[v].classList.add('match'));
  if (hits.length) {
    sel = selEnd = hits[0]; selAuto = false;
    renderSlides(); renderMonitors();
    els[hits[0]] && els[hits[0]].scrollIntoView({ block: 'center', behavior: 'smooth' });
    if (enter) { goLive(sel, selEnd); $('chapFind').blur(); }
  } else if (enter) toast('У цьому розділі не знайшов. Спробуйте інші слова.');
}

const BIBLE_NOTES = {
  synodal: 'У Синодальному перекладі більшість псалмів мають номер на 1 менший: «Господь — Пастырь мой» — це Пс 22 (в Огієнка — Пс 23).',
  kulish: 'Переклад 1905 року, старий правопис. У джерелі бракує кількох віршів у кінці деяких розділів (напр. Йоіл 2:28–32, Мал 4) — для них відкрийте Огієнка.',
  npu: 'Сучасний переклад, лише Новий Завіт. © 2022 Biblica, Inc., ліцензія CC BY-SA 4.0 (open.bible).'
};
function updateBibleNote() {
  const id = data.settings.bibleId || '';
  const key = Object.keys(BIBLE_NOTES).find(k => id.includes(k));
  $('bibleNote').classList.toggle('hidden', !key);
  if (key) $('bibleNote').textContent = BIBLE_NOTES[key];
}

// ---------- Пункти (пісня / розділ Біблії) ----------
function textTitle(t) { const l = (t || '').trim().split('\n')[0] || 'Текст'; return l.length > 50 ? l.slice(0, 48) + '…' : l; }
function hashStr(s) { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36); }
async function buildSlides(item) {
  if (item.type === 'song') {
    const song = data.songs.find(s => s.id === item.id);
    if (!song) return { title: '(пісню видалено)', slides: [] };
    return {
      title: song.title, sub: song.author,
      slides: SongParse.toSlides(song.text, data.settings.maxLines).map(s => ({ ...s, kind: 'song', title: song.title }))
    };
  }
  if (item.type === 'pres') {
    const p = data.presentations.find(x => x.id === item.id);
    if (!p) return { title: '(презентацію видалено)', slides: [] };
    return { title: p.name, sub: presSub(p), slides: await buildPresSlides(p) };
  }
  if (item.type === 'media') {
    const n = data.media.length;
    return { title: 'Медіа', sub: n ? `${n} ${plural(n, 'елемент', 'елементи', 'елементів')} · порядок — перетягуванням` : '', slides: data.media.map(mediaSlide) };
  }
  if (item.type === 'text') {
    const parts = (item.text || '').replace(/\r/g, '').split(/\n\s*\n/).map(p => p.trim()).filter(Boolean);
    return { title: textTitle(item.text), sub: 'свій текст', slides: parts.map((p, i) => ({ label: parts.length > 1 ? `Частина ${i + 1}` : 'Текст', text: p, kind: 'text' })) };
  }
  const bible = await getBible(item.bibleId);
  const book = bible.books[item.book];
  if (!book) return { title: '?', slides: [] };
  const verses = book.chapters[item.ch - 1] || [];
  return {
    title: `${book.name} ${item.ch}`, sub: bible.name,
    slides: verses.map((t, i) => ({ label: String(i + 1), text: (t && t.trim()) || '(у цьому перекладі вірша немає)', kind: 'bible', verse: i + 1, ref: `${book.name} ${item.ch}:${i + 1}`, missing: noVerse(t) }))
  };
}
// Вірші, яких немає в перекладі (порожні), на екран не йдуть: беремо наступний вірш із текстом.
const noVerse = t => !(t && t.trim()) || t.startsWith('(у джерелі');
const isGap = s => !!s && s.kind === 'bible' && !!s.missing;
function skipGaps(list, i, dir) { while (isGap(list[i])) i += dir; return i; }
// вибрано порожній вірш — у перегляд ставимо наступний із текстом (якщо далі такого немає, лишаємо як є)
function fixSelGap() {
  if (sel < 0 || !isGap(slides[sel])) return;
  const k = skipGaps(slides, sel, 1); if (k >= slides.length) return;
  selEnd = Math.max(k, selEnd); sel = k;
}
async function loadItem(item, opts = {}) {
  const b = await buildSlides(item);
  current = item;
  slides = b.slides;
  currentTitle = b.title;
  $('itemTitle').innerHTML = esc(b.title) + (b.sub ? `<span class="sub">${esc(b.sub)}</span>` : '');
  $('btnAddPlan').disabled = false;
  $('btnEdit').disabled = item.type !== 'song';
  updatePinBtn(); renderPinned();
  $('btnPresBible').classList.toggle('hidden', item.type !== 'pres');
  { const isB = item.type === 'bible'; $('chapFindBox').classList.toggle('hidden', !isB); if (chapMatches.key !== itemKey(item)) { chapMatches = { key: '', set: new Set() }; $('chapFind').value = ''; $('chapFind').classList.remove('nores'); } }
  // «ціль» — підсвічений вірш/слайд, який покаже Enter (наприклад, після «Ів 3:16»)
  const liveHere = live.key === itemKey(item);
  // у перегляді: заданий слайд, або наступний після того, що на екрані, або перший
  sel = opts.sel != null ? Math.min(opts.sel, slides.length - 1)
      : liveHere ? (live.end + 1 < slides.length ? live.end + 1 : -1)
      : (slides.length ? 0 : -1);
  selEnd = opts.selEnd != null ? Math.min(opts.selEnd, slides.length - 1) : sel;
  fixSelGap();
  selAuto = false;
  if (opts.planPos == null) planPos = -1;
  renderSlides();
  renderMonitors();
  renderSongList();
  if ($('pane-plan').classList.contains('active')) renderPlans();
  if (item.type === 'media') renderMediaList();
  scrollToSel();
  pushSession();
}
function clearItem() {
  current = null; slides = []; sel = selEnd = -1; currentTitle = '';
  $('itemTitle').textContent = ''; $('btnAddPlan').disabled = true; $('btnEdit').disabled = true; $('btnPin').classList.add('hidden'); $('btnPresBible').classList.add('hidden'); renderPinned();
  renderSlides(); renderMonitors();
}
function secClass(label) {
  const l = (label || '').toLowerCase();
  if (/пред|перед|pre/.test(l)) return 'sec-pre';
  if (/припев|приспів|chorus|refrain/.test(l)) return 'sec-chorus';
  if (/бридж|брідж|мост|міст|bridge/.test(l)) return 'sec-bridge';
  return '';
}
function welcomeHTML() {
  return `<div class="welcome"><h3>Що показати на екрані?</h3>
    <div class="stp"><div class="num">1</div><div>Оберіть <b>пісню</b> зліва, відкрийте вкладку <b>Біблія</b> або <b>Текст</b>.</div></div>
    <div class="stp"><div class="num">2</div><div>Тут з’являться слайди одним списком.</div></div>
    <div class="stp"><div class="num">3</div><div><b>Клацніть слайд</b> — він з’явиться в «Перегляді». Червона кнопка, <kbd>Enter</kbd> або подвійний клік — і його побачать люди.</div></div>
    <div class="stp"><div class="num">4</div><div>Далі натискайте <kbd>${icon('arrow-right')}</kbd> або <kbd>Пробіл</kbd>.</div></div></div>`;
}
async function presCardAction(act, s) {
  const p = current && current.type === 'pres' && data.presentations.find(x => x.id === current.id); if (!p) return;
  if (act === 'skip') return togglePresSkip(p, s.uid);
  if (act === 'add') return openBiblePick(p, { afterTok: s.uid });
  if (act === 'edit') return openBiblePick(p, { editId: s.insId });
  if (act === 'del') return removePresInsert(p, s.insId);
  if (act === 'note') return editPresNote(p, s);
}
function renderSlides() {
  const box = $('slides');
  const keepScroll = box.dataset.key === itemKey(current) ? box.scrollTop : null;   // той самий пункт — не зсуваємо список
  box.dataset.key = itemKey(current) || '';
  box.className = 'slides' + (current && current.type === 'bible' ? ' bible' : current && current.type === 'media' ? ' media' : current && current.type === 'pres' ? ' pres' : '');
  box.innerHTML = '';
  if (!current) { box.innerHTML = welcomeHTML(); return; }
  if (!slides.length) { box.innerHTML = current.type === 'media' ? '<div class="welcome"><h3>Медіа поки порожнє</h3>Додайте фото чи відео кнопкою зліва або просто перетягніть файли у вікно.</div>' : '<div class="welcome"><h3>Тут ще немає тексту</h3>Натисніть «Редагувати» вгорі, щоб додати слова.</div>'; return; }
  const isLive = live.key === itemKey(current) && mode() !== 'black';
  const [a, z] = [Math.min(sel, selEnd), Math.max(sel, selEnd)];
  const frag = document.createDocumentFragment();
  slides.forEach((s, i) => {
    const d = document.createElement('div');
    d.className = 'slide ' + secClass(s.section);
    if (isLive && i >= live.index && i <= live.end) d.classList.add('live');
    else if (sel >= 0 && i >= a && i <= z) d.classList.add('target');
    if (s.missing) d.classList.add('missing');
    if (current.type === 'pres') {
      const noteBtn = `<button class="pa${s.note ? ' on' : ''}" data-act="note" title="${s.note ? 'Нотатка для проповідника: ' + esc(s.note.slice(0, 120)) : 'Додати нотатку для проповідника (видно лише на планшеті, не на екрані)'}">${icon('message')}</button>`;
      const eye = `<button class="pa" data-act="skip" title="${s.skip ? 'Знову показувати цей слайд' : 'Сховати: «Далі» й клікер пропустять цей слайд'}">${icon(s.skip ? 'eye' : 'eye-off')}</button>`;
      if (s.insId) {
        d.classList.add('bins');
        d.innerHTML = `<div class="sn">${icon('book')}</div><div class="pth bth"><div class="br">${esc(s.label)}</div><div class="bt">${esc(s.text)}</div></div>`
          + `<div class="pacts">${eye}${noteBtn}<button class="pa" data-act="edit" title="Змінити місце">${icon('edit')}</button><button class="pa" data-act="del" title="Прибрати ${s.insN > 1 ? 'все місце ' + esc(s.insRef || '') : 'це місце'} з презентації">${icon('trash')}</button></div>`;
      } else {
        d.innerHTML = `<div class="sn">${s.num || s.page + 1}</div><div class="pth"><img loading="lazy" src="${s.thumb}" alt=""></div>`
          + `<div class="pacts">${eye}${noteBtn}<button class="pa add" data-act="add" title="Вставити місце з Біблії після цього слайда">${icon('book')}<b>+</b></button></div>`;
      }
      if (s.note) d.insertAdjacentHTML('beforeend', `<div class="noteb" title="${esc(s.note)}">${icon('message')}${esc(s.note.split('\n')[0].slice(0, 60))}</div>`);
      if (s.skip) { d.classList.add('skipped'); d.insertAdjacentHTML('beforeend', `<div class="skipb">${icon('eye-off')}схований</div>`); }
    } else if (current.type === 'media') {
      const m = data.media.find(x => x.id === s.mediaId) || {};
      const th = m.kind === 'text' ? `<div class="mth text">${esc((m.text || '').slice(0, 90))}</div>`
        : `<div class="mth">${m.thumb ? thumbImg(m) : icon(m.kind === 'video' ? 'video' : 'image')}${m.kind === 'video' && m.duration ? `<span class="vb">${fmtDur(m.duration)}</span>` : ''}</div>`;
      d.innerHTML = `<div class="sn">${i + 1}</div>${th}<div class="body"><div class="lbl">${esc(s.label)}</div><div class="txt">${esc(m.missing ? s.text + ' — файл не знайдено' : s.text)}</div></div>`;
    } else if (current.type === 'bible') d.innerHTML = `<div class="lbl"><span>${esc(s.label || '')}</span></div><div class="txt">${esc(s.text)}</div>`;
    else d.innerHTML = `<div class="sn" title="${i < 9 ? 'Клавіша ' + (i + 1) + ' — одразу на екран' : ''}">${i + 1}</div><div class="body">${s.label ? `<div class="lbl"><span>${esc(s.label)}</span></div>` : ''}<div class="txt">${esc(s.text)}</div></div>`;
    const instant = !!data.settings.instant;
    d.title = (instant ? 'Клік — одразу на екран' : 'Клік — у перегляд. Подвійний клік або Enter — на екран') + (current.type === 'bible' && !instant ? '. Shift+клік — кілька віршів' : '') + (canReorder() ? '. Перетягніть, щоб переставити (або Alt+← / Alt+→)' : '');
    d.onclick = guard(async e => {
      const act = e.target.closest('[data-act]');
      if (act) { e.stopPropagation(); return presCardAction(act.dataset.act, s); }
      if (e.shiftKey && current.type === 'bible' && sel >= 0) selEnd = i;
      else { sel = selEnd = i; fixSelGap(); }
      selAuto = false;
      if (instant && !e.shiftKey) goLive(i, i);
      else { renderSlides(); renderMonitors(); }
    });
    d.ondblclick = guard(e => { if (e.target.closest('[data-act]')) return; goLive(i, i); });
    if (canReorder()) bindSlideDrag(d, i);
    if (chapMatches.key && chapMatches.key === itemKey(current) && chapMatches.set.has(i)) d.classList.add('match');
    frag.appendChild(d);
  });
  box.appendChild(frag);
  if (keepScroll != null) box.scrollTop = keepScroll;
}
// ---------- Перестановка слайдів (презентація й медіа) ----------
// Перетягніть картку слайда на інше місце, або виберіть слайд і натисніть Alt+← / Alt+→.
const canReorder = () => !!current && (current.type === 'pres' || current.type === 'media');
let slideDrag = null;   // { from }
function bindSlideDrag(d, i) {
  d.draggable = true;
  d.ondragstart = e => { slideDrag = { from: i }; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/x-slide', String(i)); d.classList.add('dragging'); };
  d.ondragend = () => { slideDrag = null; d.classList.remove('dragging'); document.querySelectorAll('#slides .slide.drop-before, #slides .slide.drop-after').forEach(x => x.classList.remove('drop-before', 'drop-after')); };
  const side = e => { const r = d.getBoundingClientRect(); return (r.width > r.height * 1.6 ? e.clientY > r.top + r.height / 2 : e.clientX > r.left + r.width / 2) ? 'after' : 'before'; };
  d.ondragover = e => {
    if (!slideDrag || ![...e.dataTransfer.types].includes('text/x-slide')) return;
    e.preventDefault(); e.dataTransfer.dropEffect = 'move';
    const sd = side(e); d.classList.toggle('drop-before', sd === 'before'); d.classList.toggle('drop-after', sd === 'after');
  };
  d.ondragleave = () => d.classList.remove('drop-before', 'drop-after');
  d.ondrop = guard(async e => {
    if (!slideDrag) return;
    e.preventDefault(); e.stopPropagation();
    const from = slideDrag.from, sd = side(e); slideDrag = null;
    d.classList.remove('drop-before', 'drop-after');
    await moveSlide(from, i, sd);
  });
}
// перенести слайд from перед/після слайда to (індекси в поточному списку)
async function moveSlide(from, to, sd) {
  if (!canReorder() || from === to || !slides[from] || !slides[to]) return false;
  if (current.type === 'media') {
    const id = slides[from].mediaId, tid = slides[to].mediaId;
    const prev = data.media.slice();
    const m = data.media.find(x => x.id === id); if (!m) return false;
    data.media = data.media.filter(x => x.id !== id);
    let k = data.media.findIndex(x => x.id === tid); if (k < 0) k = data.media.length; else if (sd === 'after') k++;
    data.media.splice(k, 0, m);
    if (data.media.every((x, j) => x === prev[j])) return false;
    await afterMediaMove(id);
    toast('Порядок змінено', { action: 'Скасувати', onAction: guard(async () => { data.media = prev; await afterMediaMove(id); }) });
    return true;
  }
  const p = data.presentations.find(x => x.id === current.id); if (!p) return false;
  const tok = PresOrder.tokenOf(slides[from]), target = PresOrder.tokenOf(slides[to]);
  if (tok === target) return false;
  const prev = PresOrder.ensure(p).slice();
  const ok = sd === 'after' ? PresOrder.moveAfter(p, tok, target) : PresOrder.moveBefore(p, tok, target);
  if (!ok) return false;
  save(); await presRefresh(p, tok);
  toast('Слайд переставлено', { action: 'Скасувати', onAction: guard(async () => { p.order = prev; PresOrder.syncAfter(p); save(); await presRefresh(p, tok); }) });
  return true;
}
// Alt+← / Alt+→: вибраний слайд на одне місце назад / вперед
async function stepSlide(dir) {
  if (!canReorder() || sel < 0 || !slides[sel]) return false;
  if (current.type === 'media') {
    const j = sel + dir; if (j < 0 || j >= slides.length) return false;
    return moveSlide(sel, j, dir > 0 ? 'after' : 'before');
  }
  const p = data.presentations.find(x => x.id === current.id); if (!p) return false;
  const tok = PresOrder.tokenOf(slides[sel]);
  if (!PresOrder.step(p, tok, dir)) return false;
  save(); await presRefresh(p, tok);
  return true;
}
async function afterMediaMove(id) {
  save(true);
  // слайд, що зараз на екрані, лишається тим самим — оновлюємо лише його номер у списку
  if (live.key === 'media' && live.slide && live.slide.mediaId) {
    const k = data.media.findIndex(x => x.id === live.slide.mediaId);
    if (k >= 0) live = { ...live, index: k, end: k };
  }
  renderMediaList(); renderLoopBox();
  if (current && current.type === 'media') await loadItem(current, { sel: Math.max(0, data.media.findIndex(x => x.id === id)) });
  pushRemote();
}
// прокручуємо лише тоді, коли потрібний слайд не видно — щоб список не «тікав» з-під мишки
function scrollToSel() {
  requestAnimationFrame(() => {
    const box = $('slides');
    const el = box.querySelector('.slide.target') || box.querySelector('.slide.live');
    if (!el) return;
    const r = el.getBoundingClientRect(), b = box.getBoundingClientRect();
    if (r.top >= b.top && r.bottom <= b.bottom) return;
    el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  });
}
const SUP = { 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' };
function composeSlide(a, z) {
  if (a < 0 || !slides[a]) return null;
  if (z < 0 || !slides[z]) z = a;
  if (a > z) [a, z] = [z, a];
  if (a === z || slides[a].mediaId || slides[a].presId) return { ...slides[a], media: slides[a].media ? { ...slides[a].media } : undefined };
  const part = slides.slice(a, z + 1).filter(s => !isGap(s));
  if (!part.length) return { ...slides[a] };
  if (part.length === 1) return { ...part[0] };
  const first = part[0];
  if (first.kind === 'bible') {
    return {
      kind: 'bible',
      text: part.map(s => String(s.verse).replace(/\d/g, d => SUP[d]) + ' ' + s.text).join(' '),
      ref: first.ref.replace(/:\d+$/, `:${part[0].verse}-${part[part.length - 1].verse}`)
    };
  }
  return { ...first, text: part.map(s => s.text).join('\n') };
}

// ---------- Ефір ----------
function sendLive() {
  // нотатка для проповідника на екран не йде
  const outSlide = live.slide && live.slide.note ? (({ note, ...rest }) => rest)(live.slide) : live.slide;
  try { api.live({ mode: mode(), slide: outSlide, style: style() }); } catch (e) { reportError(e); }
  renderMonitors();
  $('btnClear').classList.toggle('on', hidden);
  $('btnClear').innerHTML = hidden ? icon('eye') + 'Показати знову<kbd>Esc</kbd>' : icon('eye-off') + 'Сховати<kbd>Esc</kbd>';
  $('btnBlack').classList.toggle('on', black);
  $('btnBlack').innerHTML = black ? icon('sun') + 'Увімкнути екран<kbd>B</kbd>' : icon('power') + 'Вимкнути екран<kbd>B</kbd>';
  renderVideoBar();
  syncClicker();
  pushSession();
  pushRemote();
}
function goLive(a, z) {
  if (!current || a == null || a < 0 || !slides[a]) { toast('Клацніть слайд, який треба показати'); return; }
  if (z == null || z < 0 || !slides[z]) z = a;
  if (a > z) [a, z] = [z, a];
  if (isGap(slides[a])) {
    const k = skipGaps(slides, a, 1);
    if (k >= slides.length) { toast('У цьому перекладі цього вірша немає — оберіть інший переклад', { err: true }); return; }
    if (k > z) toast(`Вірша ${slides[a].verse} у цьому перекладі немає — показую ${slides[k].verse}`);
    a = k; z = Math.max(z, k);
  }
  z = Math.max(a, skipGaps(slides, z, -1));
  if (slides[a].missing) { toast('Файл цього елемента не знайдено. Видаліть його й додайте заново.', { err: true }); return; }
  if (slides[a].mediaId) z = a;
  const key = itemKey(current);
  const changedItem = live.key !== key;
  live = { key, index: a, end: z, slide: composeSlide(a, z), label: currentTitle, item: { ...current } };
  hidden = false; black = false;
  // у перегляді — наступний слайд, щоб було видно, що далі
  { const nx = current.type === 'pres' ? nextShown(slides, z + 1, 1) : skipGaps(slides, z + 1, 1); if (nx < slides.length) sel = selEnd = nx; else sel = selEnd = -1; }
  if (current.type === 'pres' && slides[a].bref) { try { const s0 = slides[a]; statRecord(data.stats, { type: 'bible', ...s0.bref }, s0.verse, s0.v2 || s0.verse, Date.now(), s0.ref); } catch (e) { console.warn('stats', e); } }
  selAuto = sel >= 0;
  if ((changedItem || current.type === 'bible') && current.type !== 'media' && current.type !== 'pres') addHistory(current, a, z);
  if (current.type === 'media') renderMediaList();
  if (current.type === 'pres') renderPresList();
  sendLive();
  renderSlides();
  if ($('pane-plan').classList.contains('active')) renderPlans();
  scrollToSel();
}
// Enter: показати підсвічене (напр. після «Ів 3:16»), інакше — повернути поточний / перший слайд
function showTarget() {
  if (!current) return;
  if (sel >= 0) return goLive(Math.min(sel, selEnd), Math.max(sel, selEnd));
  if (live.key === itemKey(current)) return goLive(live.index, live.end);
  const f = current.type === 'pres' ? Math.max(0, Math.min(slides.length - 1, nextShown(slides, 0, 1))) : 0;
  goLive(f, f);
}
function step(dir) {
  if (liveSpecial('loop') && !hidden && !black) { loopStep(dir); return; }
  if (!current || !slides.length) return;
  const key = itemKey(current);
  if (live.key !== key || hidden || black) {
    // цей пункт ще не на екрані — стрілки рухають вибір у перегляді
    let n = Math.max(0, Math.min(slides.length - 1, (sel < 0 ? -1 : sel) + dir));
    if (current.type === 'pres') { const k = nextShown(slides, n, dir); if (k >= 0 && k < slides.length) n = k; }
    else if (isGap(slides[n])) { const k = skipGaps(slides, n, dir); if (!slides[k]) return; n = k; }
    sel = selEnd = n; selAuto = false; renderSlides(); renderMonitors(); scrollToSel();
    return;
  }
  const span = live.end - live.index;
  const len = current.type === 'bible' ? span + 1 : 1;
  // порожні вірші пропускаємо; назад — рахуємо від останнього вірша з текстом, щоб нічого не загубити
  let a = dir > 0 ? skipGaps(slides, live.end + 1, 1) : skipGaps(slides, live.index - 1, -1) + 1 - len;
  if (current.type === 'pres') a = nextShown(slides, a, dir);
  if (a < 0) { toast('Це перший слайд'); return; }
  if (a >= slides.length) {
    const p = activePlan();
    if (planPos >= 0 && p && planPos + 1 < p.items.length) toast(`Кінець. Далі в плані: «${p.items[planPos + 1].title}»`, { action: 'Відкрити', onAction: () => openPlanItem(planPos + 1) });
    else toast('Це останній слайд');
    return;
  }
  const z = Math.min(a + (current.type === 'bible' ? span : 0), slides.length - 1);
  goLive(a, z);
}
function toggleHidden() { hidden = !hidden; if (!hidden) black = false; sendLive(); renderSlides(); }
function toggleBlack() { black = !black; sendLive(); renderSlides(); }

function renderMonitors() {
  if (!data) return;
  const ps = composeSlide(sel, selEnd);
  SV.render($('monPrevInner'), { mode: 'text', slide: ps, style: style() }, { width: outRes.width, height: outRes.height, scaleTo: $('monPrevInner') });
  $('prevLabel').textContent = ps ? (ps.ref || ps.label || '') : 'клацніть слайд';
  $('btnGoLive').disabled = !ps;
  SV.render($('monLiveInner'), { mode: mode(), slide: live.slide, style: style() }, { width: outRes.width, height: outRes.height, scaleTo: $('monLiveInner') });
  let specialLbl = '';
  if (live.slide && live.slide.loop) specialLbl = `Слайд-шоу · ${SV.loopIndex(live.slide.loop) + 1} з ${live.slide.loop.items.length}`;
  if (live.slide && live.slide.countdown) { const f = SV.frameOf(live.slide); specialLbl = f && f.countdownTime ? `Відлік · ${f.countdownTime}` : 'Відлік завершено'; }
  $('liveLabel').textContent = black ? 'екран вимкнено' : hidden ? 'сховано' : specialLbl || (live.slide ? (live.slide.ref || (live.slide.mediaId ? `${live.slide.label} · ${live.slide.text}` : `${live.label}${live.slide.label ? ' · ' + live.slide.label : ''}`)) : 'порожньо');
  $('liveBadge').classList.toggle('off', mode() !== 'text');
  $('sizeVal').textContent = Math.round(style().fontSize / 90 * 100) + '%';
  renderPhotoTools();
}

// ---------- Пісні ----------
const MY_SONGS = '__mine__';
function renderBookSel() {
  const books = {};
  for (const x of data.songs) if (x.book) books[x.book] = (books[x.book] || 0) + 1;
  const names = Object.keys(books).sort((a, b) => a.localeCompare(b, 'uk'));
  const sel = $('bookSel');
  sel.classList.toggle('hidden', !names.length);
  if (!names.length) { data.settings.bookFilter = ''; return; }
  if (data.settings.bookFilter && data.settings.bookFilter !== MY_SONGS && !books[data.settings.bookFilter]) data.settings.bookFilter = '';
  const mine = data.songs.length - Object.values(books).reduce((a, b) => a + b, 0);
  sel.innerHTML = `<option value="">Усі пісні (${data.songs.length})</option>` + (mine ? `<option value="${MY_SONGS}">Мої пісні (${mine})</option>` : '') +
    names.map(n => `<option value="${esc(n)}">${esc(n)} (${books[n]})</option>`).join('');
  sel.value = data.settings.bookFilter || '';
}
const SONG_LIST_LIMIT = 400;
function renderSongList() {
  renderBookSel();
  const q = $('songSearch').value.trim().toLowerCase();
  const bf = data.settings.bookFilter || '';
  const ul = $('songList'); ul.innerHTML = '';
  const isNum = /^\d+$/.test(q);
  const qs = isNum ? [q] : layoutVariants(q);
  const list = data.songs
    .filter(s => !bf || (bf === MY_SONGS ? !s.book : s.book === bf))
    .filter(s => !q || (isNum && String(s.num) === q) || qs.some(v => s.title.toLowerCase().includes(v) || (s.author || '').toLowerCase().includes(v) || s.text.toLowerCase().includes(v)))
    .sort((a, b) => (isNum ? (String(b.num) === q) - (String(a.num) === q) : 0) || (bf && bf !== MY_SONGS && a.num && b.num ? a.num - b.num : a.title.localeCompare(b.title, 'uk')));
  const frag = document.createDocumentFragment();
  for (const s of list.slice(0, SONG_LIST_LIMIT)) {
    const li = document.createElement('li');
    if (current && current.type === 'song' && current.id === s.id) li.className = 'active';
    let snip = '';
    const hit = qs.find(v => s.title.toLowerCase().includes(v) || s.text.toLowerCase().includes(v)) || q;
    if (q && !isNum && !s.title.toLowerCase().includes(hit)) {
      const line = s.text.split('\n').find(l => l.toLowerCase().includes(hit));
      if (line) snip = `<span class="snip">${esc(line.trim())}</span>`;
    }
    const lead = s.num ? `<span class="num" title="${esc(s.book || '')}, № ${s.num}">${s.num}</span>` : `<span class="ic">${icon('music')}</span>`;
    const pinned = isPinned(s.id);
    li.innerHTML = `${lead}<span class="t" style="white-space:normal">${esc(s.title)}${snip}</span><span class="s">${esc(s.author || (!bf && s.book ? s.book : ''))}</span><button class="pn${pinned ? ' on' : ''}" title="${pinned ? 'Відкріпити' : 'Закріпити (зʼявиться внизу, у «Закріплених»)'}">${icon('pin')}</button>`;
    li.onclick = guard(e => { if (e.target.closest('.pn')) return togglePin(s.id); return loadItem({ type: 'song', id: s.id }); });
    li.ondblclick = guard(() => openEditor(s.id));
    li.title = 'Клік — відкрити, подвійний клік — редагувати';
    frag.appendChild(li);
  }
  if (list.length > SONG_LIST_LIMIT) { const li = document.createElement('li'); li.className = 'empty-li'; li.textContent = `Показано ${SONG_LIST_LIMIT} з ${list.length}. Уточніть пошук — назва, слова або номер пісні.`; frag.appendChild(li); }
  ul.appendChild(frag);
  if (!list.length) ul.innerHTML = q ? `<li class="empty-li">Нічого не знайдено за «${esc(q)}».<br>Можливо, цієї пісні ще немає. Натисніть «Додати».</li>` : '<li class="empty-li">Ще немає пісень. Натисніть «Додати» або імпортуйте збірник VisioBible кнопкою зі стрілкою.</li>';
  const alt = q && !isNum && list.length && !list.some(s => s.title.toLowerCase().includes(q) || s.text.toLowerCase().includes(q)) ? qs.find(v => v !== q && list.some(s => s.title.toLowerCase().includes(v) || s.text.toLowerCase().includes(v))) : '';
  $('songCount').textContent = `Пісень у бібліотеці: ${data.songs.length}` + (q || bf ? ` · показано: ${list.length}` : '') + (alt ? ` · шукаю «${alt}» (інша розкладка)` : '');
}

// ---------- Збірники VisioBible (.vbm) ----------
function vbmSongText(song) {
  return song.parts.map(p => {
    const text = String(p.text || '').replace(/\r\n?/g, '\n').trim();
    if (!text) return '';
    const kind = String(p.kind || '').trim();
    const head = !kind ? '' : /^\d+$/.test(kind) ? `[Куплет ${kind}]` : `[${kind.replace(/[\[\]]/g, '')}]`;
    return (head ? head + '\n' : '') + text;
  }).filter(Boolean).join('\n\n');
}
async function importSongbooks(results) {
  let total = 0;
  for (const r of results) {
    if (r.error) { await ask({ title: 'Не вдалося прочитати збірник', text: `${r.file}: ${r.error}.` }); continue; }
    const book = r.book;
    const name = (book.title || r.file.replace(/\.vbm$/i, '')).trim() || 'Збірник';
    const incoming = book.songs.map((x, i) => ({ title: (x.title || '').trim() || `Пісня ${i + 1}`, author: [x.author, x.composer].filter(Boolean).join(', '), text: vbmSongText(x), num: i + 1 })).filter(x => x.text.trim());
    const exists = new Set(data.songs.filter(x => x.book === name).map(x => normTitle(x.title) + '|' + x.text));
    const fresh = incoming.filter(x => !exists.has(normTitle(x.title) + '|' + x.text));
    if (!incoming.length) { await ask({ title: `Збірник «${name}» порожній`, text: 'У файлі немає пісень з текстом.' }); continue; }
    if (!fresh.length) { await ask({ title: `Збірник «${name}» уже імпортовано`, text: `Усі ${incoming.length} пісень із цього файлу вже є в бібліотеці.` }); continue; }
    const ok = await ask({
      title: `Імпортувати збірник «${name}»?`,
      text: `Пісень у файлі: ${incoming.length}.` + (fresh.length < incoming.length ? ` Нових: ${fresh.length} (інші вже є).` : '') + ' Пісні з’являться в бібліотеці з номерами, як у VisioBible.',
      buttons: [{ label: 'Скасувати', value: false }, { label: `Імпортувати ${fresh.length}`, value: true, primary: true }]
    });
    if (!ok) continue;
    const now = Date.now();
    for (const x of fresh) data.songs.push({ id: uid(), ...x, book: name, source: 'VisioBible: ' + r.file, created: now });
    total += fresh.length;
    data.settings.bookFilter = name;
  }
  if (total) { save(true); renderBookSel(); renderSongList(); setTab('songs'); toast(`Імпортовано пісень: ${total}`); }
}
async function pickSongbooks() { const res = await api.pickSongbooks(); if (res && res.length) await importSongbooks(res); }
function showBooksManager() {
  const books = {};
  for (const x of data.songs) if (x.book) books[x.book] = (books[x.book] || 0) + 1;
  showList('Збірники пісень', 'Імпортовані збірники VisioBible. Видалення прибирає всі пісні збірника; перед цим автоматично робиться резервна копія.', Object.keys(books).sort().map(n => ({
    label: n, sub: `${books[n]} пісень`, action: 'Видалити',
    onClick: async li => {
      if (!(await confirmAsk(`Видалити збірник «${n}»?`, `${books[n]} пісень буде прибрано з бібліотеки. Повернути їх можна через «Автоматичні резервні копії» або повторним імпортом.`, 'Видалити'))) return;
      const ids = new Set(data.songs.filter(x => x.book === n).map(x => x.id));
      data.songs = data.songs.filter(x => !ids.has(x.id));
      if (current && current.type === 'song' && ids.has(current.id)) clearItem();
      save(true); renderBookSel(); renderSongList(); li.remove(); toast(`Збірник «${n}» видалено`);
    }
  })));
}

function openEditor(id, prefill) {
  editingId = id;
  const s = id ? data.songs.find(x => x.id === id) : null;
  const p = prefill || s || { title: '', author: '', text: '', source: '' };
  $('songModalTitle').textContent = id ? 'Редагування пісні' : 'Нова пісня';
  $('edTitle').value = p.title || '';
  $('edAuthor').value = p.author || '';
  $('edText').value = p.text || '';
  $('edUrl').value = p.source || '';
  $('edTitle').classList.remove('invalid'); $('edText').classList.remove('invalid');
  $('btnEdDelete').classList.toggle('hidden', !id);
  $('songModal').classList.remove('hidden');
  $('songModal')._initial = JSON.stringify([$('edTitle').value, $('edAuthor').value, $('edText').value]);
  renderEdPreview();
  setTimeout(() => (p.title || p.text ? $('edText') : $('edTitle')).focus());
}
async function closeEditor(force) {
  const changed = $('songModal')._initial !== JSON.stringify([$('edTitle').value, $('edAuthor').value, $('edText').value]);
  if (!force && changed) {
    const r = await ask({ title: 'Зберегти зміни?', text: 'Ви змінили пісню, але ще не зберегли.', buttons: [{ label: 'Не зберігати', value: 'discard', danger: true }, { label: 'Повернутись', value: 'back' }, { label: 'Зберегти', value: 'save', primary: true }] });
    if (r === 'save') return saveEditor();
    if (r !== 'discard') return;
  }
  $('songModal').classList.add('hidden'); editingId = null;
}
function renderEdPreview() {
  updateTitleHint();
  const box = $('edPreview'); box.innerHTML = '';
  const text = $('edText').value;
  const sl = SongParse.toSlides(text, data.settings.maxLines);
  $('edCount').textContent = sl.length ? `— ${sl.length} ${plural(sl.length, 'слайд', 'слайди', 'слайдів')}` : '';
  if (!sl.length) box.innerHTML = '<div class="muted">Тут з’являться слайди, коли ви вставите текст ліворуч.</div>';
  sl.forEach((s, i) => {
    const d = document.createElement('div');
    d.className = 'slide ' + secClass(s.section);
    d.title = 'Клік — показати ці рядки в тексті ліворуч';
    d.innerHTML = `<div class="sn">${i + 1}</div><div class="body">${s.label ? `<div class="lbl">${esc(s.label)}</div>` : ''}<div class="txt">${esc(s.text)}</div></div><button class="del" title="Видалити цей блок із пісні">${icon('trash')}</button>`;
    d.querySelector('.del').onclick = guard(e => {
      e.stopPropagation();
      const before = $('edText').value;
      $('edText').value = SongParse.removeSlide(before, i, data.settings.maxLines);
      renderEdPreview();
      toast(`Блок «${s.label || 'без назви'}» видалено`, { action: 'Повернути', onAction: () => { $('edText').value = before; renderEdPreview(); } });
    });
    d.onclick = guard(() => selectEdLines(s.header != null && s.lines[0] - s.header <= 1 ? [s.header, ...s.lines] : s.lines));
    box.appendChild(d);
  });
}
// виділити в полі тексту рядки, з яких зроблено блок
function selectEdLines(nums) {
  const ta = $('edText'); const lines = ta.value.split('\n');
  const a = Math.min(...nums), z = Math.max(...nums);
  let start = 0; for (let i = 0; i < a; i++) start += lines[i].length + 1;
  let end = start; for (let i = a; i <= z; i++) end += lines[i].length + (i < z ? 1 : 0);
  ta.focus(); ta.setSelectionRange(start, end);
  const lh = parseFloat(getComputedStyle(ta).lineHeight) || 22;
  ta.scrollTop = Math.max(0, a * lh - ta.clientHeight / 3);
}
function plural(n, one, few, many) { const m10 = n % 10, m100 = n % 100; return m10 === 1 && m100 !== 11 ? one : m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14) ? few : many; }
function fillEditorFromImport(r) {
  if (!$('edTitle').value.trim() && r.title) $('edTitle').value = r.title;
  if (!$('edAuthor').value.trim() && r.author) $('edAuthor').value = r.author;
  if ($('edText').value.trim() && !confirm('Замінити текст, який уже є в редакторі?')) return;
  $('edText').value = r.text;
  if (r.source) $('edUrl').value = r.source;
  renderEdPreview();
}
let importing = false;
async function importFromSite() {
  if (importing) return;
  const url = $('edUrl').value.trim();
  if (!url) { $('edUrl').classList.add('invalid'); $('edUrl').focus(); toast('Вставте посилання на пісню, наприклад holychords.pro/79698', { err: true }); return; }
  $('edUrl').classList.remove('invalid');
  importing = true;
  const btn = $('btnEdImport'); const old = btn.textContent; btn.textContent = '⏳ Завантажую…'; btn.disabled = true;
  try {
    const r = await api.importUrl(url);
    if (!r || !r.ok) { toast('Не вдалося завантажити: ' + ((r && r.error) || 'невідома помилка') + '. Можна скопіювати текст із сайту й натиснути «Вставити скопійоване».', { err: true, ms: 9000 }); return; }
    const t = SongParse.splitTitle(r.title);
    let text = SongParse.cleanImported(r.text, t.title);
    if (!text) {
      text = (r.body || '').trim();
      toast('Не знайшов текст пісні автоматично — вставив усю сторінку. Видаліть зайве.', { err: true, ms: 7000 });
    } else toast('Готово! Перевірте текст праворуч і натисніть «Зберегти пісню»');
    fillEditorFromImport({ title: t.title, author: t.author, text, source: r.url });
  } finally { importing = false; btn.textContent = old; btn.disabled = false; }
}
async function pasteIntoEditor() {
  const txt = await api.readClipboard();
  if (!txt || !txt.trim()) { toast('Буфер обміну порожній. Спочатку скопіюйте текст (Ctrl+C / ⌘+C)', { err: true }); return; }
  const cleaned = SongParse.stripChords(txt);
  fillEditorFromImport({ text: cleaned });
  toast('Текст вставлено' + (cleaned.length < txt.trim().length ? ', акорди прибрано' : ''));
}
// назва за замовчуванням — перший рядок слів (без «Куплет 1», «x2», акордів)
function autoTitle(text) {
  let first = '';
  try {
    for (const sec of SongParse.parseSections(text || '')) {
      const l = sec.lines.find(x => x.t.trim() && !SongParse.isJunkLine(x.t));
      if (l) { first = l.t; break; }
    }
  } catch {}
  first = first.replace(/\s+/g, ' ').trim().replace(/[\s,.;:—–-]+$/, '');
  if (first.length > 60) first = first.slice(0, 60).replace(/\s+\S*$/, '') + '…';
  return first;
}
function updateTitleHint() {
  const t = autoTitle($('edText').value);
  $('edTitle').placeholder = t ? `Назва: «${t}» (можна змінити)` : 'Назва пісні (якщо не вказати — візьметься перший рядок)';
}
async function saveEditor() {
  const text = $('edText').value.replace(/\r/g, '').trim();
  const title = $('edTitle').value.trim() || autoTitle(text);
  $('edTitle').classList.remove('invalid');
  $('edText').classList.toggle('invalid', !text);
  if (!text) { toast('Додайте слова пісні', { err: true }); $('edText').focus(); return; }
  if (!title) { toast('Напишіть назву пісні', { err: true }); $('edTitle').focus(); return; }
  const obj = { title, author: $('edAuthor').value.trim(), text, source: $('edUrl').value.trim(), updated: Date.now() };
  let id = editingId;
  if (!id) {
    const dup = data.songs.find(s => normTitle(s.title) === normTitle(title));
    if (dup) {
      const r = await ask({ title: 'Така пісня вже є', text: `У бібліотеці вже є «${dup.title}»${dup.author ? ' — ' + dup.author : ''}. Що зробити?`, buttons: [{ label: 'Скасувати', value: null }, { label: 'Замінити стару', value: 'replace', danger: true }, { label: 'Зберегти як нову', value: 'new', primary: true }] });
      if (!r) return;
      if (r === 'replace') id = dup.id;
    }
  }
  if (id) { const s = data.songs.find(x => x.id === id); if (s) Object.assign(s, obj); else data.songs.push({ id, ...obj, created: Date.now() }); }
  else { id = uid(); data.songs.push({ id, ...obj, created: Date.now() }); }
  save(true);
  $('songModal').classList.add('hidden'); editingId = null;
  await loadItem({ type: 'song', id });
  // якщо пісня зараз на екрані — оновити текст
  if (live.key === 'song:' + id) { live.slide = composeSlide(Math.min(live.index, slides.length - 1), Math.min(live.end, slides.length - 1)); sendLive(); }
  toast('Пісню збережено');
}
async function deleteSong(id) {
  const s = data.songs.find(x => x.id === id); if (!s) return;
  if (!(await confirmAsk('Видалити пісню?', `«${s.title}» перейде в кошик. Її можна буде відновити: Налаштування → Кошик.`, 'Видалити'))) return;
  data.songs = data.songs.filter(x => x.id !== id); data.pins = data.pins.filter(x => x !== id);
  data.trash.unshift({ ...s, deletedAt: Date.now() });
  data.trash = data.trash.filter(x => Date.now() - x.deletedAt < 90 * 864e5).slice(0, 500);
  save(true);
  $('songModal').classList.add('hidden'); editingId = null;
  if (current && current.type === 'song' && current.id === id) clearItem();
  renderSongList();
  toast(`Пісню «${s.title}» видалено`, { action: 'Скасувати', onAction: () => restoreSong(s.id) });
}
function restoreSong(id) {
  const i = data.trash.findIndex(x => x.id === id); if (i < 0) return;
  const [s] = data.trash.splice(i, 1); delete s.deletedAt;
  if (!data.songs.find(x => x.id === s.id)) data.songs.push(s);
  save(true); renderSongList(); toast(`«${s.title}» відновлено`);
}
async function addTextFiles(files) {
  const PRES_RE = /\.(pdf|pptx?|pps|ppsx|pptm|key|odp)$/i;
  const pres = [...files].filter(f => PRES_RE.test(f.name));
  if (pres.length) {
    const paths = pres.map(f => api.pathForFile(f)).filter(Boolean);
    if (paths.length) await importPresentations(paths); else toast('Не вдалося прочитати ці файли', { err: true });
    files = [...files].filter(f => !PRES_RE.test(f.name));
    if (!files.length) return;
  }
  const MEDIA_RE = /\.(jpe?g|png|webp|gif|bmp|mp4|m4v|mov|webm|mkv|ogv|avi|mp3|m4a|aac|wav|ogg|oga|opus|flac)$/i;
  const med = [...files].filter(f => MEDIA_RE.test(f.name));
  if (med.length) {
    const paths = med.map(f => api.pathForFile(f)).filter(Boolean);
    if (paths.length) await addMediaResults(await api.addMediaPaths(paths));
    else toast('Не вдалося прочитати ці файли', { err: true });
  }
  files = [...files].filter(f => !MEDIA_RE.test(f.name));
  if (!files.length) return;
  const vbms = [...files].filter(f => /\.vbm$/i.test(f.name));
  if (vbms.length) {
    const res = [];
    for (const f of vbms) res.push(await api.parseSongbook(f.name, new Uint8Array(await f.arrayBuffer())));
    await importSongbooks(res);
  }
  const txts = [...files].filter(f => /\.txt$/i.test(f.name) || f.type === 'text/plain');
  if (!txts.length) { if (!vbms.length) toast('Можна перетягувати файли .txt з текстом пісні або збірники VisioBible .vbm', { err: true }); return; }
  const read = async f => { let t = await f.text(); if (t.includes('�')) { try { t = new TextDecoder('windows-1251').decode(await f.arrayBuffer()); } catch {} } return t; };
  if (txts.length === 1) {
    const t = await read(txts[0]);
    openEditor(null, { title: txts[0].name.replace(/\.txt$/i, ''), text: SongParse.stripChords(t) });
    return;
  }
  let n = 0;
  for (const f of txts) {
    const t = SongParse.stripChords(await read(f));
    if (!t.trim()) continue;
    data.songs.push({ id: uid(), title: f.name.replace(/\.txt$/i, ''), author: '', text: t, source: '', created: Date.now() }); n++;
  }
  save(true); renderSongList(); toast(`Додано пісень: ${n}`);
}

// ---------- План ----------
function activePlan() { return data.plans.find(p => p.id === data.settings.activePlan) || null; }
function renderPlans() {
  const s = $('planSel'); s.innerHTML = '';
  if (!data.plans.length) s.innerHTML = '<option value="">— ще немає планів —</option>';
  for (const p of data.plans) {
    const o = document.createElement('option'); o.value = p.id; o.textContent = p.name;
    if (p.id === data.settings.activePlan) o.selected = true;
    s.appendChild(o);
  }
  const plan = activePlan();
  $('btnRenamePlan').disabled = $('btnDelPlan').disabled = !plan;
  const ul = $('planList'); ul.innerHTML = '';
  if (!plan) { ul.innerHTML = '<li class="empty-li">Створіть план кнопкою «Новий», потім відкрийте пісню чи вірш і натисніть «В план» над слайдами.</li>'; return; }
  if (!plan.items.length) { ul.innerHTML = '<li class="empty-li">План порожній. Відкрийте пісню або вірш і натисніть «В план» над слайдами.</li>'; }
  plan.items.forEach((it, i) => {
    const li = document.createElement('li');
    li.draggable = true;
    if (i === planPos) li.classList.add('active');
    if (live.item && itemKey(live.item) === itemKey(it)) li.classList.add('playing');
    li.innerHTML = `<span class="ic">${icon(it.type === 'song' ? 'music' : it.type === 'text' ? 'text' : it.type === 'media' ? 'image' : it.type === 'pres' ? 'presentation' : 'book')}</span><span class="t">${esc(it.title)}</span><button class="x" title="Прибрати з плану">${icon('x')}</button>`;
    li.title = 'Клік — відкрити. Перетягніть, щоб змінити порядок';
    li.onclick = guard(e => {
      if (e.target.classList.contains('x')) {
        plan.items.splice(i, 1); if (planPos >= plan.items.length) planPos = -1; save(); renderPlans();
        toast('Прибрано з плану', { action: 'Скасувати', onAction: () => { plan.items.splice(i, 0, it); save(); renderPlans(); } });
        return;
      }
      openPlanItem(i);
    });
    li.ondragstart = e => { e.dataTransfer.setData('text/x-plan', String(i)); };
    li.ondragover = e => { e.preventDefault(); li.classList.add('dragover'); };
    li.ondragleave = () => li.classList.remove('dragover');
    li.ondrop = e => {
      e.preventDefault(); e.stopPropagation(); li.classList.remove('dragover');
      const from = +e.dataTransfer.getData('text/x-plan');
      if (isNaN(from) || from === i) return;
      const [m] = plan.items.splice(from, 1);
      plan.items.splice(i, 0, m);
      if (planPos === from) planPos = i;
      save(); renderPlans();
    };
    ul.appendChild(li);
  });
  $('btnPlanPrev').disabled = !(planPos > 0);
  $('btnPlanNext').disabled = !(plan.items.length && planPos + 1 < plan.items.length);
}
async function openPlanItem(i) {
  const plan = activePlan(); if (!plan || !plan.items[i]) return;
  const it = plan.items[i];
  if (it.type === 'song') {
    if (!data.songs.find(s => s.id === it.id)) { toast('Цієї пісні вже немає в бібліотеці (можливо, вона в кошику)', { err: true }); return; }
    planPos = i;
    await loadItem({ type: 'song', id: it.id }, { planPos: i });
  } else if (it.type === 'text') {
    planPos = i;
    await loadItem({ type: 'text', text: it.text }, { planPos: i });
  } else if (it.type === 'pres') {
    if (!data.presentations.find(p => p.id === it.id)) { toast('Цієї презентації вже немає', { err: true }); return; }
    planPos = i;
    await loadItem({ type: 'pres', id: it.id }, { sel: 0, planPos: i });
  } else if (it.type === 'media') {
    const idx = data.media.findIndex(m => m.id === it.id);
    if (idx < 0) { toast('Цього файлу вже немає в «Медіа»', { err: true }); return; }
    planPos = i;
    await loadItem({ type: 'media' }, { sel: idx, planPos: i });
  } else {
    planPos = i;
    await loadItem({ type: 'bible', bibleId: it.bibleId, book: it.book, ch: it.ch }, { sel: (it.v1 || 1) - 1, selEnd: (it.v2 || it.v1 || 1) - 1, planPos: i });
  }
  renderPlans();
}
async function newPlan() {
  const d = new Date();
  const name = await ask({ title: 'Назва плану', text: 'Наприклад: Недільне служіння', input: `Служіння ${d.toLocaleDateString('uk-UA')}` });
  if (!name) return null;
  const p = { id: uid(), name, created: Date.now(), items: [] };
  data.plans.unshift(p); data.settings.activePlan = p.id; planPos = -1; save(true); renderPlans();
  return p;
}
async function addToPlan() {
  if (!current) return;
  let plan = activePlan();
  if (!plan) {
    plan = { id: uid(), name: `Служіння ${new Date().toLocaleDateString('uk-UA')}`, created: Date.now(), items: [] };
    data.plans.unshift(plan); data.settings.activePlan = plan.id;
  }
  let it;
  if (current.type === 'song') {
    const s = data.songs.find(x => x.id === current.id);
    it = { type: 'song', id: current.id, title: s ? s.title : 'Пісня' };
  } else if (current.type === 'text') {
    it = { type: 'text', text: current.text, title: textTitle(current.text) };
  } else if (current.type === 'pres') {
    const p = data.presentations.find(x => x.id === current.id);
    if (!p) return;
    it = { type: 'pres', id: p.id, title: p.name };
  } else if (current.type === 'media') {
    const i = sel >= 0 && !(selAuto && live.key === 'media') ? sel : live.key === 'media' ? live.index : -1;
    const m = slides[i] && data.media.find(x => x.id === slides[i].mediaId);
    if (!m) { toast('Спершу клацніть фото чи відео, яке додати в план'); return; }
    it = { type: 'media', id: m.id, title: m.name };
  } else {
    const liveHere = live.key === itemKey(current);
    let [a, z] = sel >= 0 && !(selAuto && liveHere) ? [Math.min(sel, selEnd), Math.max(sel, selEnd)] : liveHere ? [live.index, live.end] : [0, 0];
    const bible = await getBible(current.bibleId);
    const name = bible.books[current.book].name;
    const v1 = a + 1, v2 = z + 1;
    it = { type: 'bible', bibleId: current.bibleId, book: current.book, ch: current.ch, v1, v2, title: `${name} ${current.ch}:${v1}${v2 > v1 ? '-' + v2 : ''}` };
  }
  plan.items.push(it);
  save(true); renderPlans();
  toast(`Додано в план «${plan.name}» (пункт ${plan.items.length})`);
}

// ---------- Історія ----------
function addHistory(item, a, z) {
  if (!['song', 'bible', 'text'].includes(item.type)) return;
  let title;
  if (item.type === 'song') { const s = data.songs.find(x => x.id === item.id); title = s ? s.title : 'Пісня'; }
  else if (item.type === 'text') title = textTitle(item.text);
  else { const sl = composeSlide(a, z); title = sl ? sl.ref : currentTitle; }
  if (item.type !== 'text') { try { statRecord(data.stats, item, a + 1, z + 1, Date.now(), title); } catch (e) { console.warn('stats', e); } }
  const kind = item.type;
  const last = data.history.find(h => (h.item.type || 'bible') === kind);
  if (last && last.title === title && Date.now() - last.t < 10 * 60 * 1000) return;
  data.history.unshift({ t: Date.now(), item: { ...item, v1: a + 1, v2: z + 1 }, title });
  if (data.history.length > 3000) data.history.length = 3000;
  save();
  renderRecent(kind);
}
function fmtWhen(t) {
  const d = new Date(t), now = new Date();
  const time = d.toLocaleTimeString('uk-UA', { hour: '2-digit', minute: '2-digit' });
  const day0 = x => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((day0(now) - day0(d)) / 864e5);
  if (diff === 0) return 'сьогодні ' + time;
  if (diff === 1) return 'вчора ' + time;
  return d.toLocaleDateString('uk-UA', { day: 'numeric', month: 'short' }) + ' ' + time;
}
const RECENT_TITLE = { song: 'Нещодавно показані пісні', bible: 'Нещодавно показані вірші', text: 'Нещодавно показаний текст' };
function renderRecent(kind) {
  const box = document.querySelector(`.recent[data-kind="${kind}"]`);
  if (!box) return;
  const all = data.history.filter(h => h.item.type === kind);
  const seen = new Set();
  const list = all.filter(h => { if (seen.has(h.title)) return false; seen.add(h.title); return true; }).slice(0, box._full ? 300 : 12);
  const open = data.settings.recentOpen?.[kind] !== false;
  box.innerHTML = `<div class="recent-head"><button class="link rtoggle">${icon(open ? 'chev-down' : 'chev-right')}${icon('history')}${RECENT_TITLE[kind]}</button><span class="spacer"></span>${all.length ? '<button class="link rclear" title="Очистити цю історію">очистити</button>' : ''}</div>`;
  box.querySelector('.rtoggle').onclick = () => { data.settings.recentOpen = { ...(data.settings.recentOpen || {}), [kind]: !open }; save(); renderRecent(kind); };
  const clr = box.querySelector('.rclear');
  if (clr) clr.onclick = guard(async () => {
    if (await confirmAsk('Очистити історію?', `${RECENT_TITLE[kind]} — список буде очищено. Самі пісні й тексти залишаться.`, 'Очистити')) {
      data.history = data.history.filter(h => h.item.type !== kind); save(); renderRecent(kind);
    }
  });
  box.classList.toggle('closed', !open);
  if (!open) return;
  const ul = document.createElement('ul'); ul.className = 'list';
  if (!list.length) ul.innerHTML = `<li class="empty-li">Тут з’являтиметься те, що ви показували на екрані.</li>`;
  for (const h of list) {
    const li = document.createElement('li');
    li.innerHTML = `<span class="t">${esc(h.title)}</span><span class="s">${fmtWhen(h.t)}</span>`;
    li.title = 'Клік — відкрити';
    li.onclick = guard(() => openFromHistory(h));
    ul.appendChild(li);
  }
  if (all.length > list.length && !box._full) {
    const li = document.createElement('li'); li.className = 'more';
    li.innerHTML = '<span class="t">Показати всю історію…</span>';
    li.onclick = () => { box._full = true; renderRecent(kind); };
    ul.appendChild(li);
  }
  box.appendChild(ul);
}
// ---------- Закріплені пісні ----------
function isPinned(id) { return data.pins.includes(id); }
function togglePin(id, on = !isPinned(id)) {
  data.pins = data.pins.filter(x => x !== id);
  if (on) data.pins.push(id);
  save(); renderSongList(); renderPinned(); updatePinBtn();
  if (on) { const s = data.songs.find(x => x.id === id); toast(`Закріплено: «${s ? s.title : ''}»`); }
}
function updatePinBtn() {
  const b = $('btnPin'); if (!b) return;
  const song = current && current.type === 'song';
  b.classList.toggle('hidden', !song);
  if (!song) return;
  const on = isPinned(current.id);
  b.classList.toggle('on', on);
  b.querySelector('span').textContent = on ? 'Закріплено' : 'Закріпити';
  b.title = on ? 'Відкріпити цю пісню' : 'Закріпити пісню зліва, щоб швидко відкрити під час служіння';
}
function renderPinned() {
  const box = $('pinBox'); if (!box) return;
  const songs = data.pins.map(id => data.songs.find(s => s.id === id)).filter(Boolean);
  const open = data.settings.recentOpen?.pins !== false;
  box.innerHTML = `<div class="recent-head"><button class="link rtoggle">${icon(open ? 'chev-down' : 'chev-right')}${icon('pin')}Закріплені пісні${songs.length ? ` <span class="cnt">· ${songs.length}</span>` : ''}</button><span class="spacer"></span>${songs.length ? '<button class="link rclear" title="Відкріпити всі (самі пісні залишаться)">очистити</button>' : ''}</div>`;
  box.querySelector('.rtoggle').onclick = () => { data.settings.recentOpen = { ...(data.settings.recentOpen || {}), pins: !open }; save(); renderPinned(); };
  const clr = box.querySelector('.rclear');
  if (clr) clr.onclick = guard(async () => {
    if (await confirmAsk('Відкріпити всі пісні?', 'Список закріплених буде очищено. Самі пісні залишаться в бібліотеці.', 'Очистити')) { data.pins = []; save(); renderPinned(); renderSongList(); updatePinBtn(); }
  });
  box.classList.toggle('closed', !open);
  if (!open) return;
  const ul = document.createElement('ul'); ul.className = 'list';
  if (!songs.length) ul.innerHTML = `<li class="empty-li">Натисніть ${icon('pin')} біля пісні, щоб закріпити її тут, — наприклад, пісні на сьогоднішнє служіння.</li>`;
  songs.forEach((s, i) => {
    const li = document.createElement('li'); li.draggable = true;
    if (current && current.type === 'song' && current.id === s.id) li.classList.add('active');
    li.innerHTML = `<span class="pnum">${i + 1}</span><span class="t">${esc(s.title)}</span><button class="x" title="Відкріпити">${icon('x')}</button>`;
    li.title = 'Клік — відкрити. Перетягніть, щоб змінити порядок';
    li.onclick = guard(e => { if (e.target.closest('.x')) return togglePin(s.id, false); return loadItem({ type: 'song', id: s.id }); });
    li.ondragstart = e => e.dataTransfer.setData('text/x-pin', String(i));
    li.ondragover = e => { if ([...e.dataTransfer.types].includes('text/x-pin')) { e.preventDefault(); li.classList.add('dragover'); } };
    li.ondragleave = () => li.classList.remove('dragover');
    li.ondrop = e => {
      const from = +e.dataTransfer.getData('text/x-pin'); li.classList.remove('dragover');
      if (isNaN(from) || from === i) return;
      e.preventDefault(); e.stopPropagation();
      const ids = songs.map(x => x.id); const [x] = ids.splice(from, 1); ids.splice(i, 0, x);
      data.pins = ids; save(); renderPinned();
    };
    ul.appendChild(li);
  });
  box.appendChild(ul);
}

function renderAllRecent() { ['song', 'bible', 'text'].forEach(renderRecent); }
async function openFromHistory(h) {
  const it = h.item;
  if (it.type === 'song') {
    if (data.songs.find(s => s.id === it.id)) await loadItem({ type: 'song', id: it.id });
    else toast('Цієї пісні вже немає в бібліотеці', { err: true });
  } else if (it.type === 'text') {
    $('freeText').value = it.text;
    await loadItem({ type: 'text', text: it.text }, { sel: 0, selEnd: 0 });
    toast('Текст відкрито. Клацніть слайд або Enter, щоб показати');
  } else {
    await loadItem({ type: 'bible', bibleId: it.bibleId, book: it.book, ch: it.ch }, { sel: it.v1 - 1, selEnd: it.v2 - 1 });
    toast('Вірш підсвічено. Клацніть його або натисніть Enter, щоб показати');
  }
}

// ---------- Свій текст ----------
async function showFreeText() {
  const t = $('freeText').value.replace(/\r/g, '').trim();
  if (!t) { toast('Напишіть текст, який треба показати', { err: true }); $('freeText').focus(); return; }
  await loadItem({ type: 'text', text: t });
  goLive(0, 0);
}
function renderTemplates() {
  const ul = $('textTemplates'); ul.innerHTML = '';
  if (!data.texts.length) { ul.innerHTML = '<li class="empty-li">Збережіть тексти, які часто показуєте (оголошення, привітання, молитву) — кнопка «Зберегти як шаблон».</li>'; return; }
  for (const tpl of data.texts) {
    const li = document.createElement('li');
    li.innerHTML = `<span class="t">${esc(textTitle(tpl.text))}</span><button class="x" title="Видалити шаблон">${icon('x')}</button>`;
    li.title = 'Клік — вставити в поле';
    li.onclick = guard(async e => {
      if (e.target.classList.contains('x')) {
        if (!(await confirmAsk('Видалити шаблон?', textTitle(tpl.text), 'Видалити'))) return;
        data.texts = data.texts.filter(x => x !== tpl); save(); renderTemplates(); return;
      }
      $('freeText').value = tpl.text;
      await loadItem({ type: 'text', text: tpl.text });
    });
    ul.appendChild(li);
  }
}


// ---------- Медіа: фото, відео, оголошення ----------
const mediaUrl = m => 'svmedia://media/' + encodeURIComponent(m.file);
const fmtDur = s => SV.fmtTime(s || 0);
const fmtSize = b => b > 1e9 ? (b / 1e9).toFixed(1) + ' ГБ' : b > 1e6 ? Math.round(b / 1e6) + ' МБ' : Math.max(1, Math.round(b / 1e3)) + ' КБ';
let videoSt = null, seeking = false, videoErrShown = '';

function mediaMeta(m) {
  if (m.missing) return 'файл не знайдено';
  if (m.kind === 'text') return 'Оголошення';
  if (m.kind === 'video') return 'Відео' + (m.duration ? ' · ' + fmtDur(m.duration) : '') + (m.size ? ' · ' + fmtSize(m.size) : '');
  return 'Фото' + (m.w ? ` · ${m.w}×${m.h}` : '');
}
function mediaSlide(m) {
  if (m.kind === 'text') return { kind: 'text', label: 'Оголошення', text: m.text, mediaId: m.id };
  const fit = data.settings.mediaFit || 'contain';
  const geo = { w: m.w || 0, h: m.h || 0, rot: m.rot || 0, zoom: m.zoom || 0, px: m.px || 0, py: m.py || 0 };
  const media = m.kind === 'video'
    ? { kind: 'video', url: mediaUrl(m), file: m.file, thumb: m.thumb || '', fit, ...geo, autoplay: data.settings.videoAutoplay !== false, volume: 1, muted: false, loop: false }
    : { kind: 'image', url: mediaUrl(m), fit, ...geo };
  return { kind: 'media', label: m.kind === 'video' ? 'Відео' : 'Фото', text: m.name, mediaId: m.id, missing: !!m.missing, media };
}
function makeThumb(m) {
  return new Promise(res => {
    let done = false;
    const finish = v => { if (!done) { done = true; res(v); } };
    const draw = (el, w, h) => {
      try {
        // мініатюра в справжніх пропорціях (важливо для вертикальних фото й відео)
        const k = Math.min(320 / w, 240 / h, 1);
        const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
        c.getContext('2d').drawImage(el, 0, 0, c.width, c.height);
        m.thumbV = 2;
        return c.toDataURL('image/jpeg', 0.75);
      } catch (e) { return ''; }
    };
    setTimeout(() => finish(''), 20000);
    if (m.kind === 'image') {
      const img = new Image(); img.crossOrigin = 'anonymous';
      img.onload = () => { m.w = img.naturalWidth; m.h = img.naturalHeight; finish(draw(img, m.w, m.h)); };
      img.onerror = () => finish('');
      img.src = mediaUrl(m);
    } else {
      const v = document.createElement('video'); v.crossOrigin = 'anonymous'; v.muted = true; v.preload = 'auto';
      v.onloadedmetadata = () => { m.duration = v.duration; m.w = v.videoWidth; m.h = v.videoHeight; v.currentTime = Math.min(1, (v.duration || 10) / 10); };
      v.onseeked = () => { const t = draw(v, v.videoWidth, v.videoHeight); v.removeAttribute('src'); v.load(); finish(t); };
      v.onerror = () => { m.unsupported = true; finish(''); };
      v.src = mediaUrl(m);
    }
  });
}
async function addMediaResults(results) {
  if (results.some(r => r.kind === 'audio')) { await addMusicResults(results.filter(r => r.kind === 'audio')); results = results.filter(r => r.kind !== 'audio'); }
  const ok = results.filter(r => !r.error), bad = results.filter(r => r.error);
  if (!ok.length && !bad.length) return;
  if (ok.length) toast(`Додаю ${ok.length} ${plural(ok.length, 'файл', 'файли', 'файлів')}…`, { ms: 2000 });
  for (const r of ok) {
    const m = { id: uid(), kind: r.kind, name: r.name, file: r.file, size: r.size, loop: r.kind === 'image', added: Date.now() };
    m.thumb = await makeThumb(m);
    data.media.push(m);
    if (m.unsupported) bad.push({ name: m.name, error: 'відео в незвичному форматі, може не відтворитись — краще MP4' });
  }
  save(true);
  renderMediaList();
  if (current && current.type === 'media') await loadItem(current, { sel, selEnd, planPos });
  if (bad.length) await ask({ title: 'Деякі файли не додано', text: bad.map(b => `${b.name}: ${b.error}`).join('\n') });
  else if (ok.length) toast(`Додано: ${ok.length}`);
}
async function pickMedia() { setTab('media'); await addMediaResults(await api.pickMedia()); }
async function addCard(m) {
  const t = await ask({ title: m ? 'Редагувати оголошення' : 'Нове оголошення', text: 'Текст для показу на екрані й у слайд-шоу. Ctrl/⌘ + Enter — зберегти.', area: m ? m.text : '' });
  if (!t) return;
  if (m) { m.text = t; m.name = textTitle(t); }
  else data.media.push({ id: uid(), kind: 'text', name: textTitle(t), text: t, loop: true, added: Date.now() });
  save(true); renderMediaList();
  if (current && current.type === 'media') await loadItem(current, { sel, selEnd, planPos });
}
async function deleteMedia(m) {
  if (!(await confirmAsk('Видалити з медіа?', `«${m.name}» буде видалено з програми.` + (m.file ? ' Оригінальний файл на вашому диску не зміниться.' : ''), 'Видалити'))) return;
  data.media = data.media.filter(x => x.id !== m.id);
  if (m.file) api.deleteMedia(m.file);
  if (live.slide && live.slide.mediaId === m.id) { live = { key: null, index: -1, end: -1, slide: null, label: '', item: null }; sendLive(); }
  save(true); renderMediaList();
  if (current && current.type === 'media') await loadItem(current, {});
}
function renderMediaList() {
  const ul = $('mediaList'); if (!ul) return;
  ul.innerHTML = '';
  if (!data.media.length) ul.innerHTML = '<li class="empty-li">Додайте фото чи відео кнопкою вгорі або просто перетягніть файли у вікно програми. Вони зберігаються в Світильнику, тож флешка потім не потрібна.</li>';
  data.media.forEach((m, i) => {
    const li = document.createElement('li');
    li.draggable = true;
    if (current && current.type === 'media' && sel === i) li.classList.add('active');
    const th = m.kind === 'text' ? `<span class="th text">${icon('text')}</span>` : m.thumb ? `<span class="th">${thumbImg(m)}</span>` : `<span class="th">${icon(m.kind === 'video' ? 'video' : 'image')}</span>`;
    li.innerHTML = `${th}<span class="info"><span class="t">${esc(m.name)}</span><span class="m${m.missing ? ' bad' : ''}">${esc(mediaMeta(m))}</span></span>` +
      `<button class="lp${m.loop ? ' on' : ''}" ${m.kind === 'video' ? 'disabled' : ''} title="${m.loop ? 'У слайд-шоу (натисніть, щоб прибрати)' : 'Додати в слайд-шоу'}">${icon('images')}</button><button class="x" title="Видалити">${icon('x')}</button>`;
    li.title = 'Клік — відкрити. Подвійний клік — перейменувати. Перетягніть, щоб змінити порядок';
    li.onclick = guard(e => {
      if (e.target.closest('.x')) return deleteMedia(m);
      if (e.target.closest('.lp')) { m.loop = !m.loop; save(); renderMediaList(); renderLoopBox(); return; }
      loadItem({ type: 'media' }, { sel: i });
    });
    li.ondblclick = guard(async e => {
      if (e.target.closest('button')) return;
      if (m.kind === 'text') return addCard(m);
      const n = await ask({ title: 'Назва', input: m.name }); if (n) { m.name = n; save(); renderMediaList(); if (current && current.type === 'media') loadItem(current, { sel, selEnd }); }
    });
    li.ondragstart = e => e.dataTransfer.setData('text/x-media', String(i));
    li.ondragover = e => { if ([...e.dataTransfer.types].includes('text/x-media')) { e.preventDefault(); li.classList.add('dragover'); } };
    li.ondragleave = () => li.classList.remove('dragover');
    li.ondrop = e => {
      const from = +e.dataTransfer.getData('text/x-media'); li.classList.remove('dragover');
      if (isNaN(from) || from === i) return;
      e.preventDefault(); e.stopPropagation();
      const [x] = data.media.splice(from, 1); data.media.splice(i, 0, x);
      save(); renderMediaList();
      if (current && current.type === 'media') loadItem(current, { sel: i });
    };
    ul.appendChild(li);
  });
  renderLoopBox();
}


// ---------- Презентації ----------
const presUrl = f => 'svmedia://media/' + encodeURIComponent(f);
function presSlide(p, i, num = i + 1) {
  const pg = p.pages[i], n = p.pages.length;
  return { kind: 'media', label: `Слайд ${num}`, text: p.name, ref: `${p.name} · слайд ${num} з ${n}`, presId: p.id, thumb: presUrl(pg.t || pg.f), num,
    media: { kind: 'image', url: presUrl(pg.f), fit: 'contain', w: pg.w, h: pg.h, rot: 0, zoom: 0, px: 0, py: 0 } };
}
let pdfjsLib = null;
async function loadPdfjs() {
  if (!pdfjsLib) {
    pdfjsLib = await import('./vendor/pdfjs/pdf.min.mjs');
    pdfjsLib.GlobalWorkerOptions.workerSrc = new URL('./vendor/pdfjs/pdf.worker.min.mjs', location.href).href;
  }
  return pdfjsLib;
}
const canvasJpeg = (cv, q) => new Promise((res, rej) => cv.toBlob(b => b ? b.arrayBuffer().then(x => res(new Uint8Array(x)), rej) : rej(new Error('не вдалося зберегти слайд')), 'image/jpeg', q));
let presBusy = null;   // { name, done, total }
const PRES_MAX_PAGES = 400;
async function pdfToPresentation(name, bytes) {
  const lib = await loadPdfjs();
  const base = new URL('./vendor/pdfjs/', location.href).href;
  const doc = await lib.getDocument({ data: bytes, cMapUrl: base + 'cmaps/', cMapPacked: true, standardFontDataUrl: base + 'standard_fonts/', isEvalSupported: false }).promise;
  const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6).replace(/[^a-z0-9]/g, '');
  const total = Math.min(doc.numPages, PRES_MAX_PAGES);
  const pages = [];
  presBusy = { name, done: 0, total }; renderPresList();
  try {
    for (let i = 1; i <= total; i++) {
      const page = await doc.getPage(i);
      const vp1 = page.getViewport({ scale: 1 });
      const scale = Math.min(2560 / vp1.width, 1440 / vp1.height);
      const vp = page.getViewport({ scale });
      const cv = document.createElement('canvas');
      cv.width = Math.round(vp.width); cv.height = Math.round(vp.height);
      const ctx = cv.getContext('2d');
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cv.width, cv.height);
      await page.render({ canvasContext: ctx, viewport: vp }).promise;
      const n3 = String(i).padStart(3, '0');
      const f = `pr-${id}-${n3}.jpg`, t = `pr-${id}-${n3}-t.jpg`;
      await api.presSavePage(f, await canvasJpeg(cv, 0.9));
      const tc = document.createElement('canvas');
      tc.width = 400; tc.height = Math.max(1, Math.round(400 * cv.height / cv.width));
      tc.getContext('2d').drawImage(cv, 0, 0, tc.width, tc.height);
      await api.presSavePage(t, await canvasJpeg(tc, 0.82));
      pages.push({ f, t, w: cv.width, h: cv.height });
      cv.width = cv.height = 0; page.cleanup();
      presBusy.done = i; renderPresList();
    }
  } catch (e) {
    for (const pg of pages) { api.deleteMedia(pg.f).catch(() => {}); api.deleteMedia(pg.t).catch(() => {}); }
    throw e;
  } finally { presBusy = null; try { doc.destroy(); } catch {} }
  if (!pages.length) throw new Error('у файлі немає сторінок');
  return { id, name, pages, added: Date.now(), cut: doc.numPages > total ? doc.numPages : 0 };
}
const NEED_PDF_TEXT = () => (navigator.platform.startsWith('Mac')
  ? 'Щоб відкрити цей файл, потрібен Keynote, PowerPoint або безкоштовний LibreOffice.'
  : 'Щоб відкрити PowerPoint-файл, на комп’ютері потрібен PowerPoint або безкоштовний LibreOffice.')
  + '\n\nНайпростіше — збережіть презентацію як PDF (Файл → Зберегти як → PDF або «Експорт → PDF») і перетягніть PDF сюди. Так слайди виглядатимуть точно як в оригіналі.';
let presImporting = false;
async function importPresentations(paths) {
  if (presImporting) { toast('Зачекайте, попередня презентація ще готується'); return; }
  presImporting = true;
  setTab('pres');
  const bad = []; let last = null;
  try {
    for (const src of paths) {
      const nm = String(src).split(/[\\/]/).pop();
      presBusy = { name: nm.replace(/\.[^.]+$/, ''), done: 0, total: 0, converting: !/\.pdf$/i.test(nm) }; renderPresList();
      const r = await api.presToPdf(src);
      if (!r.ok) { bad.push(r.error === 'NEED_PDF' ? `${nm}: не вдалося відкрити.\n${NEED_PDF_TEXT()}` : `${nm}: ${r.error}`); continue; }
      try {
        const p = await pdfToPresentation(r.name, r.data);
        data.presentations.unshift(p); save(true); last = p;
        if (p.cut) bad.push(`${nm}: показано перші ${PRES_MAX_PAGES} з ${p.cut} сторінок`);
      } catch (e) { console.warn(e); bad.push(`${nm}: не вдалося прочитати (${e.message || e})`); }
    }
  } finally { presBusy = null; presImporting = false; renderPresList(); }
  if (last) { await loadItem({ type: 'pres', id: last.id }, { sel: 0 }); toast(`Презентацію додано: ${last.pages.length} ${plural(last.pages.length, 'слайд', 'слайди', 'слайдів')}`); }
  if (bad.length) await ask({ title: bad.length === paths.length ? 'Презентацію не додано' : 'Не все вдалося', text: bad.join('\n\n') });
}
function renderPresList() {
  const ul = $('presList'); if (!ul) return;
  ul.innerHTML = '';
  if (presBusy) {
    const li = document.createElement('li'); li.className = 'busy';
    const pct = presBusy.total ? Math.round(presBusy.done / presBusy.total * 100) : 4;
    li.innerHTML = `<span class="t">${presBusy.total ? `Готую «${esc(presBusy.name)}»: слайд ${presBusy.done} з ${presBusy.total}` : presBusy.converting ? `Відкриваю «${esc(presBusy.name)}» через PowerPoint / Keynote… (може зайняти до хвилини)` : `Відкриваю «${esc(presBusy.name)}»…`}</span><span class="bar"><i style="width:${pct}%"></i></span>`;
    ul.appendChild(li);
  }
  if (!data.presentations.length && !presBusy) {
    ul.innerHTML = `<li class="empty-li">Перетягніть сюди PDF або PowerPoint (.pptx).<br><br>Презентацію, зроблену в Claude, завантажте як PDF чи PowerPoint і теж просто перетягніть у вікно.</li>`;
    return;
  }
  data.presentations.forEach((p, i) => {
    const li = document.createElement('li'); li.draggable = true;
    if (current && current.type === 'pres' && current.id === p.id) li.classList.add('active');
    const isLive = live.key === 'pres:' + p.id;
    if (isLive) li.classList.add('live-now');
    const L = presList(p), ls = isLive ? L[live.index] : null;
    const where = ls ? (ls.insId ? ls.label : `слайд ${ls.num || ls.page + 1} з ${p.pages.length}`) : '';
    li.innerHTML = `<span class="th"><img loading="lazy" src="${presUrl(p.pages[0].t || p.pages[0].f)}" alt=""></span><span class="info"><span class="t">${esc(p.name)}</span><span class="m">${isLive ? `на екрані · ${esc(where)}` : esc(presSub(p))}</span></span><button class="x" title="Видалити">${icon('x')}</button>`;
    li.title = 'Клік — відкрити. Подвійний клік — перейменувати. Перетягніть, щоб змінити порядок';
    li.onclick = guard(e => { if (e.target.closest('.x')) return deletePresentation(p); return loadItem({ type: 'pres', id: p.id }, { sel: isLive ? undefined : 0 }); });
    li.ondblclick = guard(async e => {
      if (e.target.closest('button')) return;
      const nm = await ask({ title: 'Назва презентації', input: p.name });
      if (nm) { p.name = nm; save(); renderPresList(); if (current && current.type === 'pres' && current.id === p.id) loadItem(current, { sel, selEnd }); }
    });
    li.ondragstart = e => e.dataTransfer.setData('text/x-pres', String(i));
    li.ondragover = e => { if ([...e.dataTransfer.types].includes('text/x-pres')) { e.preventDefault(); li.classList.add('dragover'); } };
    li.ondragleave = () => li.classList.remove('dragover');
    li.ondrop = e => {
      const from = +e.dataTransfer.getData('text/x-pres'); li.classList.remove('dragover');
      if (isNaN(from) || from === i) return;
      e.preventDefault(); e.stopPropagation();
      const [x] = data.presentations.splice(from, 1); data.presentations.splice(i, 0, x);
      save(); renderPresList();
    };
    ul.appendChild(li);
  });
}
async function deletePresentation(p) {
  if (live.key === 'pres:' + p.id && !hidden && !black) { toast('Ця презентація зараз на екрані. Спершу сховайте її або покажіть інше.', { err: true }); return; }
  if (!await confirmAsk('Видалити презентацію?', `«${p.name}» буде видалено з програми. Ваш оригінальний файл на комп’ютері залишиться.`, 'Видалити')) return;
  data.presentations = data.presentations.filter(x => x.id !== p.id);
  save(true);
  for (const pg of p.pages) { api.deleteMedia(pg.f).catch(() => {}); if (pg.t) api.deleteMedia(pg.t).catch(() => {}); }
  if (current && current.type === 'pres' && current.id === p.id) { current = null; slides = []; sel = selEnd = -1; $('itemTitle').textContent = ''; renderSlides(); renderMonitors(); }
  renderPresList();
}

// ---------- Керування з телефону ----------
// Телефон надсилає команди сюди, а пульт виконує їх тими самими функціями, що й кнопки.
// Телефон нічого не редагує: лише відкриває, показує, гортає.
const R_TYPES = ['song', 'bible', 'text', 'media', 'pres'];
let remoteClients = [], remoteInfoCache = null;
const toPhoneUrl = json => json.split('svmedia://media/').join('/m/');
function randomPin() { const a = new Uint32Array(1); crypto.getRandomValues(a); return String(a[0] % 1000000).padStart(6, '0'); }
function randomSecret() { const a = new Uint8Array(16); crypto.getRandomValues(a); return [...a].map(x => x.toString(16).padStart(2, '0')).join(''); }
// «версія» списку слайдів: телефон за нею бачить, що на комп'ютері переставили, сховали чи додали слайди

function listRev(item) {
  if (!item) return '';
  if (item.type === 'pres') {
    const p = data.presentations.find(x => x.id === item.id); if (!p) return '';
    return hashStr([PresOrder.ensure(p).join(','), (p.skip || []).join(','), (p.inserts || []).map(x => [x.id, x.bibleId, x.book, x.ch, x.v1, x.v2, x.joined ? 1 : 0].join(':')).join(','), JSON.stringify(p.notes || {})].join('|'));
  }
  if (item.type === 'media') return mediaRev();
  if (item.type === 'song') { const so = data.songs.find(x => x.id === item.id); return so ? hashStr(so.title + '|' + so.text) : ''; }
  return '';
}
const mediaRev = () => hashStr(data.media.map(m => m.id + (m.loop ? 'L' : '')).join(','));
function remoteSlide(s) {
  const m = s.mediaId ? data.media.find(x => x.id === s.mediaId) : null;
  const u = s.uid || s.mediaId;
  const no = s.presId && s.page != null ? s.page + 1 : s.insId ? 0 : undefined;   // номер як на комп'ютері (0 — вірш, іконка книжки)
  return { l: s.label || '', t: (s.text || '').slice(0, 400), th: s.thumb || (m && m.thumb) || '', k: m ? m.kind : s.kind || '', miss: !!s.missing, skip: !!s.skip, ...(s.note ? { n: s.note } : {}), ...(u ? { u } : {}), ...(no != null ? { no } : {}) };
}
function remoteItemTitle(it) {
  if (!it) return '';
  if (it.type === 'song') { const s = data.songs.find(x => x.id === it.id); return s ? s.title : 'Пісня'; }
  if (it.type === 'pres') { const p = data.presentations.find(x => x.id === it.id); return p ? p.name : 'Презентація'; }
  if (it.type === 'text') return textTitle(it.text);
  if (it.type === 'media') return 'Медіа';
  return it.title || '';
}
function remoteState() {
  const v = liveVideo(), vs = v && videoSt && videoSt.file === v.file ? videoSt : null;
  const plan = activePlan();
  const n = loopItems().length;
  return {
    live: { key: live.key, item: live.item, index: live.index, end: live.end, rev: listRev(live.item), label: live.label || '', ref: (live.slide && (live.slide.ref || live.slide.label)) || '', special: live.slide && (live.slide.countdown ? 'countdown' : live.slide.loop ? 'loop' : '') || '' },
    hidden, black,
    screen: { mode: mode(), slide: live.slide },
    video: v ? { playing: !!(vs && !vs.paused && !vs.ended), t: vs ? vs.t : 0, d: vs ? vs.d : 0, loop: !!(vs && vs.loop), muted: !!(vs && vs.muted) } : null,
    pins: data.pins.map(id => data.songs.find(s => s.id === id)).filter(Boolean).map(s => ({ id: s.id, title: s.title, author: s.author || '' })),
    plan: plan ? { name: plan.name, items: plan.items.map(it => ({ ...it, title: it.title || remoteItemTitle(it) })) } : null,
    pres: data.presentations.map(p => ({ id: p.id, name: p.name, n: p.pages.length, th: presUrl(p.pages[0].t || p.pages[0].f) })),
    mediaCount: data.media.length,
    mediaRev: mediaRev(),
    loop: { n, running: !!liveSpecial('loop') },
    bible: data.settings.bibleId,
    bibleName: (bibleList.find(b => b.id === data.settings.bibleId) || {}).name || '',
    presenter: presenterState(),
    songsTotal: data.songs.length,
    music: { n: data.music.length, playing: musicPlaying(), name: (musicTrack() || {}).name || '', vol: data.settings.musicVol }
  };
}
// для планшета проповідника: нотатка до слайда на екрані й що буде далі (як «режим доповідача» в Google Slides)
function presenterState() {
  if (!live.key || !live.key.startsWith('pres:') || !live.slide) return null;
  const p = data.presentations.find(x => 'pres:' + x.id === live.key); if (!p) return null;
  const L = presList(p), i = live.index;
  const nx = L[nextShown(L, live.end + 1, 1)];
  const k = L.filter(s => !s.skip).indexOf(L[i]);
  return {
    name: p.name, pos: k >= 0 ? k + 1 : 0, total: L.filter(s => !s.skip).length,
    note: live.slide.note || '', label: live.slide.label || '',
    next: nx ? { l: nx.label || '', th: nx.thumb || '', t: nx.insId ? (nx.text || '').slice(0, 200) : '', n: nx.note || '' } : null
  };
}
let remoteTimer = null, remoteStyleLast = '';
function pushRemote() {
  if (!data || !data.settings.remoteEnabled) return;
  clearTimeout(remoteTimer);
  remoteTimer = setTimeout(() => {
    try {
      api.remoteState(toPhoneUrl(JSON.stringify(remoteState())));
      const st = toPhoneUrl(JSON.stringify(style()));
      if (st !== remoteStyleLast) { remoteStyleLast = st; api.remoteStyle(st); }
    } catch (e) { console.warn('remote push', e); }
  }, 120);
}
function searchSongs(q, limit = 80) {
  q = String(q || '').trim().toLowerCase();
  const isNum = /^\d+$/.test(q), qs = isNum ? [q] : layoutVariants(q);
  return data.songs
    .filter(s => !q || (isNum && String(s.num) === q) || qs.some(v => s.title.toLowerCase().includes(v) || (s.author || '').toLowerCase().includes(v) || s.text.toLowerCase().includes(v)))
    .sort((a, b) => (isNum ? (String(b.num) === q) - (String(a.num) === q) : 0) || (q ? (qs.some(v => b.title.toLowerCase().startsWith(v)) - qs.some(v => a.title.toLowerCase().startsWith(v))) : 0) || a.title.localeCompare(b.title, 'uk'))
    .slice(0, limit).map(s => ({ id: s.id, title: s.title, author: s.author || '', num: s.num || '', book: s.book || '' }));
}
function checkItem(it) {
  if (!it || !R_TYPES.includes(it.type)) throw new Error('Невідомий тип');
  if (it.type === 'song' && !data.songs.some(s => s.id === it.id)) throw new Error('Цієї пісні вже немає');
  if (it.type === 'pres' && !data.presentations.some(p => p.id === it.id)) throw new Error('Цієї презентації вже немає');
  if (it.type === 'text' && !String(it.text || '').trim()) throw new Error('Порожній текст');
  if (it.type === 'bible') return { type: 'bible', bibleId: String(it.bibleId || data.settings.bibleId), book: +it.book, ch: +it.ch };
  if (it.type === 'text') return { type: 'text', text: String(it.text).slice(0, 5000) };
  if (it.type === 'media') return { type: 'media' };
  return { type: it.type, id: String(it.id) };
}
async function remoteOpen(item) {
  const b = await buildSlides(item);
  const here = live.key === itemKey(item);
  return { item, title: b.title, sub: b.sub || '', slides: b.slides.map(remoteSlide), live: here ? [live.index, live.end] : null, rev: listRev(item) };
}
async function remoteBible(ref) {
  const bible = await getBible(data.settings.bibleId);
  const names = bible.books.map(b => b.name);
  const p = parseBibleQuery(ref, names);
  if (!p) throw new Error('Напишіть місце (Ів 3:16) або слова з цитати');
  if (p.kind === 'words') {
    if (!BibleSearch.queryWords(p.q).words.length) throw new Error('Напишіть кілька слів з цитати');
    const r = await runBibleSearch(p.q, p.scope, 40);
    return { search: true, title: p.scope ? `Пошук у: ${names[p.scope.book]} ${p.scope.chapter}` : 'Пошук за словами', results: r.results.map(x => ({ b: x.b, ch: x.ch, v: x.v, ref: x.ref, via: x.via, h: BibleSearch.highlight(x.text, r.stems, esc) })) };
  }
  const r = p.r;
  const book = bible.books[r.book];
  if (!book || !book.chapters.length) throw new Error('Цієї книги немає в перекладі «' + bible.name + '»');
  if (r.chapter < 1 || r.chapter > book.chapters.length) throw new Error(`У книзі «${book.name}» лише ${book.chapters.length} розділів`);
  const n = book.chapters[r.chapter - 1].length;
  const a = r.v1 ? Math.min(r.v1, n) - 1 : 0, z = r.v2 ? Math.min(Math.max(r.v2, r.v1), n) - 1 : a;
  const o = await remoteOpen({ type: 'bible', bibleId: data.settings.bibleId, book: r.book, ch: r.chapter });
  return { ...o, sel: r.v1 ? [a, z] : null, hasVerse: !!r.v1 };
}
async function remoteShow(item, a, z, u) {
  item = checkItem(item);
  a = Math.max(0, +a || 0); z = z == null ? a : Math.max(0, +z);
  if (u && a === z) {
    // телефон міг бачити старий порядок — шукаємо саме той слайд, який натиснули
    const b = await buildSlides(item), k = b.slides.findIndex(s => (s.uid || s.mediaId) === u);
    if (k < 0) { pushRemote(); throw new Error('Цей слайд на комп’ютері змінили. Список оновлено — натисніть ще раз.'); }
    a = z = k;
  }
  await loadItem(item, { sel: a, selEnd: z });
  if (!slides[a]) throw new Error('Такого слайда немає');
  goLive(a, z);
  return { ok: true };
}
async function remoteExec(cmd) {
  const c = cmd.cmd, from = cmd.from || 'Телефон';
  switch (c) {
    case 'state': return remoteState();
    case 'next': clickerStep(1); return { ok: true };
    case 'prev': clickerStep(-1); return { ok: true };
    case 'hide': toggleHidden(); return { ok: true };
    case 'black': toggleBlack(); return { ok: true };
    case 'open': { const it = checkItem(cmd.item); const o = await remoteOpen(it); if (Array.isArray(cmd.sel)) o.sel = [+cmd.sel[0] || 0, +cmd.sel[1] || 0]; return o; }
    case 'show': { const r = await remoteShow(cmd.item, cmd.a, cmd.z, typeof cmd.u === 'string' ? cmd.u : ''); toast(`${from}: на екрані «${currentTitle}»`); return r; }
    case 'songs': return { list: searchSongs(cmd.q), total: data.songs.length };
    case 'bible': return remoteBible(String(cmd.ref || ''));
    case 'books': { const bible = await getBible(data.settings.bibleId); return { name: bible.name, books: bible.books.map((b, i) => ({ name: b.name, short: bible.books.length === 66 ? BibleRef.shortName(i) : '', n: (b.chapters || []).length })) }; }
    case 'text': { const r = await remoteShow({ type: 'text', text: cmd.text }, 0, 0); toast(`${from}: показано текст`); return r; }
    case 'media': return { rev: mediaRev(), list: data.media.map((m, i) => ({ i, id: m.id, kind: m.kind, name: m.name || (m.kind === 'text' ? (m.text || '').split('\n')[0] : ''), th: m.thumb || '', loop: !!m.loop })) };
    case 'video': if (!liveVideo()) throw new Error('Зараз на екрані немає відео'); videoCmd(['toggle', 'restart', 'mute', 'loop'].includes(cmd.action) ? cmd.action : 'toggle'); return { ok: true };
    case 'loop': startLoop(); return { ok: true };
    case 'countdown': { const min = Math.max(1, Math.min(180, +cmd.min || 5)); startCountdown(Date.now() + min * 60000 + 900); toast(`${from}: відлік ${min} хв`); return { ok: true }; }
    case 'music': {
      const act = cmd.action;
      if (act === 'toggle') musicToggle(); else if (act === 'next') musicNext(1); else if (act === 'fade') musicFadeOut();
      else if (act === 'vol') musicSetVol(data.settings.musicVol + (+cmd.d > 0 ? 10 : -10));
      else if (act === 'play' && cmd.id) await musicPlay(String(cmd.id));
      else if (act === 'list') return { list: data.music.map(t => ({ id: t.id, name: t.name, dur: t.dur || 0 })) };
      return { ok: true };
    }
    case 'stop': if (live.slide && (live.slide.countdown || live.slide.loop)) stopSpecial(); else if (!hidden) toggleHidden(); return { ok: true };
    default: throw new Error('Невідома команда');
  }
}
// ---- налаштування доступу ----
async function applyRemote() {
  const S = data.settings;
  if (!/^\d{6}$/.test(S.remotePin || '')) { S.remotePin = randomPin(); save(); }
  if (!/^[a-f0-9]{32}$/.test(S.remoteSecret || '')) { S.remoteSecret = randomSecret(); save(); }
  try { remoteInfoCache = await api.remoteConfig({ enabled: !!S.remoteEnabled, pin: S.remotePin, secret: S.remoteSecret }); }
  catch (e) { remoteInfoCache = { running: false, error: e.message }; }
  if (S.remoteEnabled && remoteInfoCache && !remoteInfoCache.running) toast('Не вдалося ввімкнути керування з телефону: ' + (remoteInfoCache.error || ''), { err: true });
  remoteStyleLast = '';
  pushRemote(); renderRemoteBox();
}
function remoteUrl(withPin = true) {
  const i = remoteInfoCache; if (!i || !i.running || !i.addresses.length) return '';
  const ip = (i.addresses.find(a => a.address === data.settings.remoteIp) || i.addresses[0]).address;
  return `http://${ip}${i.port === 80 ? '' : ':' + i.port}/${withPin ? '?k=' + data.settings.remotePin : ''}`;
}
function qrSvg(text) {
  const q = qrcode(0, 'M'); q.addData(text); q.make();
  const n = q.getModuleCount(); let d = '';
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x} ${y}h1v1h-1z`;
  return `<svg viewBox="-2 -2 ${n + 4} ${n + 4}" xmlns="http://www.w3.org/2000/svg" shape-rendering="crispEdges"><path d="${d}" fill="#000"/></svg>`;
}
function renderRemoteBox() {
  const box = $('remoteBox'); if (!box) return;
  const S = data.settings, i = remoteInfoCache || {};
  let h = `<label class="chk"><input type="checkbox" id="remoteOn"${S.remoteEnabled ? ' checked' : ''}> Дозволити керування з телефону (iPhone чи Android у цій же Wi-Fi мережі)</label>`;
  if (S.remoteEnabled && i.running && i.addresses && i.addresses.length) {
    const url = remoteUrl();
    h += `<div class="rq"><div class="qr">${qrSvg(url)}</div><div class="ri">
      <div class="muted small">Наведіть камеру телефона на QR-код — і пульт відкриється в браузері. Або відкрийте адресу і введіть код:</div>
      <div class="addr">${esc(remoteUrl(false))}</div><div class="pin">${esc(S.remotePin)}</div></div></div>`;
    if (i.addresses.length > 1) h += `<div class="row"><span class="muted small grow">Мережа</span><select id="remoteIp">${i.addresses.map(a => `<option value="${a.address}"${a.address === (S.remoteIp || i.addresses[0].address) ? ' selected' : ''}>${esc(a.address)} (${esc(a.name)})</option>`).join('')}</select></div>`;
    h += `<div class="devs">${remoteClients.length ? remoteClients.map(c => `<div class="dev">${icon('phone')}<span>${esc(c.name)}</span><span class="muted">${esc(c.ip)}</span></div>`).join('') : '<div class="muted small">Поки жоден телефон не підключено.</div>'}</div>
      <div class="row"><button id="remoteNewPin"><i data-i="reset"></i>Новий код (відключить усі телефони)</button></div>
      <div class="muted small">Телефон лише керує показом — змінити пісні чи налаштування з нього не можна. Коли Windows спитає про доступ до мережі — поставте обидві галочки (приватні й загальнодоступні мережі) і натисніть «Дозволити». Якщо телефон не відкриває сторінку, у церковній Wi-Fi пристрої можуть бути ізольовані — тоді увімкніть на ноутбуці точку доступу (хот-спот) і підключіть телефон до неї.</div>`;
  } else if (S.remoteEnabled && i.running) {
    h += `<div class="muted small">Комп’ютер не підключений до жодної мережі. Підключіться до Wi-Fi або увімкніть точку доступу.</div>`;
  } else if (S.remoteEnabled && !i.running) {
    h += `<div class="muted small">Не вдалося запустити: ${esc(i.error || 'невідома причина')}</div>`;
  }
  box.innerHTML = h; hydrateIcons(box);
  $('remoteOn').onchange = e => { S.remoteEnabled = e.target.checked; save(); applyRemote(); };
  if ($('remoteIp')) $('remoteIp').onchange = e => { S.remoteIp = e.target.value; save(); renderRemoteBox(); };
  if ($('remoteNewPin')) $('remoteNewPin').onclick = guard(async () => {
    S.remotePin = randomPin(); save();
    remoteInfoCache = await api.remoteSetPin(S.remotePin);
    renderRemoteBox(); toast('Новий код: ' + S.remotePin);
  });
  const badge = $('remoteBadge');
  badge.classList.toggle('hidden', !(S.remoteEnabled && remoteClients.length));
  badge.querySelector('span').textContent = remoteClients.length;
  badge.title = 'Підключені телефони: ' + remoteClients.map(c => c.name).join(', ');
}
function bindRemote() {
  api.onRemoteCmd(async (id, cmd) => {
    let r;
    try { r = await remoteExec(cmd || {}); } catch (e) { r = { error: e.message || String(e) }; }
    try { api.remoteReply(id, r && typeof r === 'object' ? JSON.parse(toPhoneUrl(JSON.stringify(r))) : r); } catch (e) { api.remoteReply(id, { error: String(e) }); }
  });
  api.onRemoteClients(list => {
    const before = remoteClients.length;
    remoteClients = list || [];
    if (remoteClients.length > before) toast(`Підключився телефон: ${remoteClients[remoteClients.length - 1].name}`);
    renderRemoteBox();
  });
  $('remoteBadge').onclick = () => $('styleDrawer').classList.remove('hidden');
  applyRemote();
}

// ---------- Клікер ----------
let clickerState = false;
function syncClicker() {
  const want = data.settings.clickerGlobal !== false && !!(live.key && live.key.startsWith('pres:'));
  if (want === clickerState) return;
  clickerState = want;
  try { api.clickerGlobal(want).catch(() => {}); } catch {}
}
// «Далі/Назад» з клікера: якщо на екрані презентація, гортаємо саме її, навіть коли оператор уже відкрив іншу пісню
function clickerStep(dir) {
  const p = live.key && live.key.startsWith('pres:') && !liveSpecial('loop') ? data.presentations.find(x => 'pres:' + x.id === live.key) : null;
  if (p && !(current && itemKey(current) === live.key)) {
    if (black || hidden) { black = false; hidden = false; sendLive(); return; }
    const L = presList(p), a = nextShown(L, live.index + dir, dir);
    if (a < 0) { toast('Це перший слайд'); return; }
    if (a >= L.length) { toast('Це останній слайд презентації'); return; }
    const s0 = L[a];
    live = { ...live, index: a, end: a, slide: { ...s0, media: s0.media ? { ...s0.media } : undefined } };
    if (s0.bref) { try { statRecord(data.stats, { type: 'bible', ...s0.bref }, s0.verse, s0.v2 || s0.verse, Date.now(), s0.ref); } catch {} }
    sendLive(); renderPresList();
    return;
  }
  if (p && (black || hidden)) { black = false; hidden = false; sendLive(); renderSlides(); return; }
  step(dir);
  if (current && current.type === 'pres') renderPresList();
}
// кнопка запуску на клікері (F5): показати поточний слайд або повернути екран
function clickerStart() {
  if (black || hidden) { black = false; hidden = false; sendLive(); renderSlides(); return; }
  if (current && live.key !== itemKey(current)) { const i = sel >= 0 ? Math.min(sel, selEnd) : current.type === 'pres' ? Math.max(0, nextShown(slides, 0, 1)) : 0; goLive(i, current.type === 'bible' ? Math.max(sel, selEnd) : i); }
}

// ---------- Слайд-шоу і відлік ----------
const loopItems = () => data.media.filter(m => m.loop && !m.missing && (m.kind === 'image' || m.kind === 'text')).map(m => m.kind === 'text' ? { kind: 'text', text: m.text } : { kind: 'image', url: mediaUrl(m) });
const liveSpecial = k => live.slide && live.slide[k];
function renderLoopBox() {
  const n = loopItems().length;
  $('loopInfo').textContent = n ? `У слайд-шоу: ${n} (позначені значком у списку)` : 'Позначте фото чи оголошення значком праворуч у списку, щоб вони показувались по колу.';
  const running = liveSpecial('loop');
  $('btnLoop').innerHTML = running ? icon('square') + 'Зупинити' : icon('play') + 'Запустити';
  $('btnLoop').className = running ? 'danger grow' : 'primary grow';
  $('btnLoop').disabled = !running && !n;
  $('loopInterval').value = String(data.settings.loopInterval || 10);
}
function showSpecial(slide, label) {
  live = { key: 'special:' + slide.kind, index: 0, end: 0, slide, label, item: null };
  hidden = false; black = false;
  sendLive(); renderSlides(); renderLoopBox();
}
function stopSpecial() {
  live = { key: null, index: -1, end: -1, slide: null, label: '', item: null };
  sendLive(); renderSlides(); renderLoopBox();
}
function startLoop() {
  if (liveSpecial('loop')) return stopSpecial();
  const items = loopItems();
  if (!items.length) { toast('Спершу позначте фото чи оголошення для слайд-шоу', { err: true }); return; }
  showSpecial({ kind: 'loop', label: 'Слайд-шоу', loop: { items, interval: +data.settings.loopInterval || 10, startedAt: Date.now(), fit: data.settings.mediaFit || 'contain' } }, 'Слайд-шоу');
}
function loopStep(dir) {
  const L = live.slide.loop, n = L.items.length;
  const idx = (SV.loopIndex(L) + dir + n) % n;
  L.startedAt = Date.now() - idx * L.interval * 1000 - 1;
  sendLive();
}
function cdConfig() {
  const S = data.settings;
  return { title: S.cdTitle || '', endText: S.cdEnd || '', messages: (S.cdMessages || '').split('\n').map(x => x.trim()).filter(Boolean), msgEvery: +S.cdEvery || 8, quiet: +S.cdQuiet || 0 };
}
function startCountdown(target) {
  if (target <= Date.now()) { toast('Цей час уже минув', { err: true }); return; }
  showSpecial({ kind: 'countdown', label: 'Відлік', countdown: { target, started: Date.now(), ...cdConfig() } }, 'Відлік');
}
function renderCdInfo() {
  const c = cdConfig();
  const parts = [c.title ? `«${c.title}»` : 'без тексту над таймером'];
  if (c.messages.length) parts.push(`${c.messages.length} ${plural(c.messages.length, 'повідомлення', 'повідомлення', 'повідомлень')}`);
  if (c.quiet) parts.push(`останні ${c.quiet} с — лише таймер`);
  $('cdInfo').textContent = parts.join(' · ');
}
function openCdSettings() {
  const S = data.settings;
  $('cdTitle').value = S.cdTitle || ''; $('cdMsgs').value = S.cdMessages || ''; $('cdEnd').value = S.cdEnd || '';
  $('cdEvery').value = String(S.cdEvery || 8); $('cdQuiet').value = String(S.cdQuiet ?? 30);
  $('cdModal').classList.remove('hidden');
  setTimeout(() => $('cdTitle').focus());
}
function saveCdSettings() {
  const S = data.settings;
  S.cdTitle = $('cdTitle').value.trim(); S.cdMessages = $('cdMsgs').value.replace(/\r/g, '').trim(); S.cdEnd = $('cdEnd').value.trim();
  S.cdEvery = +$('cdEvery').value; S.cdQuiet = +$('cdQuiet').value;
  save(); renderCdInfo(); $('cdModal').classList.add('hidden');
  // якщо відлік уже йде — оновити його на екрані
  if (liveSpecial('countdown')) { Object.assign(live.slide.countdown, cdConfig()); sendLive(); }
  toast('Налаштування відліку збережено');
}

// ---------- Поворот, масштаб, зсув фото й відео ----------
function toolTarget(which) {
  const sl = which === 'live' ? (mode() === 'text' ? live.slide : null) : composeSlide(sel, selEnd);
  if (!sl || !sl.mediaId || !sl.media) return null;
  const m = data.media.find(x => x.id === sl.mediaId);
  return m && m.kind !== 'text' ? m : null;
}
const curZoom = m => m.zoom || ((data.settings.mediaFit === 'cover') ? SV.coverZoom(m, outRes.width, outRes.height) : 1);
// мініатюра з урахуванням повороту
function thumbImg(m) {
  const r = (((m.rot || 0) % 360) + 360) % 360;
  return r ? `<img class="rot${r % 180 ? ' sw' : ''}" style="--r:${r}deg" src="${m.thumb}" alt="">` : `<img src="${m.thumb}" alt="">`;
}
function applyMediaChange(m, persist = true) {
  const fresh = mediaSlide(m).media;
  slides.forEach(x => { if (x.mediaId === m.id) x.media = fresh; });
  if (live.slide && live.slide.mediaId === m.id && live.slide.media) {
    const keep = live.slide.media;
    live.slide.media = { ...fresh, volume: keep.volume, muted: keep.muted, loop: keep.loop, autoplay: keep.autoplay };
    api.live({ mode: mode(), slide: live.slide, style: style() });
  }
  renderMonitors();
  if (persist) save();
}
function photoAction(which, act) {
  const m = toolTarget(which); if (!m) return;
  const clampZ = z => Math.max(0.2, Math.min(8, z));
  if (act === 'rotl' || act === 'rotr') { m.rot = (((m.rot || 0) + (act === 'rotr' ? 90 : 270)) % 360); m.px = 0; m.py = 0; if (m.zoom) m.zoom = 0; }
  if (act === 'zin') m.zoom = clampZ(curZoom(m) * 1.15);
  if (act === 'zout') m.zoom = clampZ(curZoom(m) / 1.15);
  if (act === 'fit') { m.zoom = 1; m.px = 0; m.py = 0; }
  if (act === 'fill') { m.zoom = SV.coverZoom(m, outRes.width, outRes.height); m.px = 0; m.py = 0; }
  if (act === 'reset') { m.rot = 0; m.zoom = 0; m.px = 0; m.py = 0; }
  applyMediaChange(m);
  if (act === 'rotl' || act === 'rotr' || act === 'reset') { if (current && current.type === 'media') renderSlides(); renderMediaList(); }
}
function renderPhotoTools() {
  for (const [which, id, mon] of [['prev', 'ptPrev', 'monPrev'], ['live', 'ptLive', 'monLive']]) {
    const m = toolTarget(which);
    $(id).classList.toggle('hidden', !m);
    $(mon).classList.toggle('pannable', !!m);
    $(mon).title = m ? 'Перетягніть мишкою, щоб зсунути; колесо миші — масштаб' : '';
    if (m) $(id).querySelector('.zv').textContent = Math.round(curZoom(m) * 100) + '%';
  }
}
function bindPhotoTools() {
  for (const [which, id, mon] of [['prev', 'ptPrev', 'monPrev'], ['live', 'ptLive', 'monLive']]) {
    $(id).querySelectorAll('button').forEach(b => b.onclick = guard(() => photoAction(which, b.dataset.act)));
    const el = $(mon);
    el.addEventListener('mousedown', guard(e => {
      const m = toolTarget(which); if (!m || e.button !== 0) return;
      e.preventDefault();
      const r = el.getBoundingClientRect(), x0 = e.clientX, y0 = e.clientY, px0 = m.px || 0, py0 = m.py || 0;
      const clamp = v => Math.max(-1.5, Math.min(1.5, v));
      let raf = 0;
      const move = ev => { m.px = clamp(px0 + (ev.clientX - x0) / r.width); m.py = clamp(py0 + (ev.clientY - y0) / r.height); cancelAnimationFrame(raf); raf = requestAnimationFrame(() => applyMediaChange(m, false)); };
      const up = () => { document.removeEventListener('mousemove', move); document.removeEventListener('mouseup', up); cancelAnimationFrame(raf); applyMediaChange(m, true); };
      document.addEventListener('mousemove', move); document.addEventListener('mouseup', up);
    }));
    el.addEventListener('wheel', e => {
      const m = toolTarget(which); if (!m) return;
      e.preventDefault();
      m.zoom = Math.max(0.2, Math.min(8, curZoom(m) * (e.deltaY < 0 ? 1.08 : 1 / 1.08)));
      applyMediaChange(m, false); clearTimeout(el._zs); el._zs = setTimeout(() => save(), 400);
    }, { passive: false });
  }
}

// ---------- Панель відео ----------
const liveVideo = () => live.slide && live.slide.media && live.slide.media.kind === 'video' ? live.slide.media : null;
function renderVideoBar() {
  pushRemote();
  const m = liveVideo();
  $('videoBar').classList.toggle('hidden', !m);
  if (!m) return;
  const st = videoSt && videoSt.file === m.file ? videoSt : null;
  const playing = st && !st.paused && !st.ended;
  $('vPlay').innerHTML = icon(playing ? 'pause' : 'play');
  $('vPlay').title = playing ? 'Пауза (Пробіл)' : 'Пуск (Пробіл)';
  $('vTime').textContent = st ? `${fmtDur(st.t)} / ${fmtDur(st.d)}` + (st.ended ? ' · завершено' : '') : 'завантаження…';
  if (!seeking) $('vSeek').value = st && st.d ? Math.round(st.t / st.d * 1000) : 0;
  $('vMute').innerHTML = icon(st && (st.muted || st.volume === 0) ? 'mute' : 'volume');
  $('vMute').classList.toggle('on', !!(st && st.muted));
  $('vLoop').classList.toggle('on', !!(st && st.loop));
  if (st && document.activeElement !== $('vVol')) $('vVol').value = Math.round((st.volume ?? 1) * 100);
  $('vErr').classList.toggle('hidden', !(st && st.error));
  $('vErr').textContent = st && st.error ? st.error : '';
  if (st && st.error && videoErrShown !== m.file) { videoErrShown = m.file; toast(st.error + '. Спробуйте файл MP4 (H.264).', { err: true, ms: 8000 }); }
}
function videoCmd(cmd, extra = {}) {
  const m = liveVideo(); if (!m) return;
  // запам’ятати налаштування, щоб після перезапуску вікна відео було таким самим
  if (cmd === 'loop') m.loop = !!extra.value;
  if (cmd === 'mute') m.muted = !!extra.value;
  if (cmd === 'volume') { m.volume = +extra.value; m.muted = false; }
  if (['loop', 'mute', 'volume'].includes(cmd)) api.live({ mode: mode(), slide: live.slide, style: style() });
  api.videoCmd({ cmd, ...extra });
}

// ---------- Вигляд ----------
const FONT_CATS = [['sans', 'Без засічок'], ['display', 'Виразні'], ['serif', 'З засічками'], ['hand', 'Рукописні']];
const allScreenFonts = () => [{ name: 'Inter', cat: 'sans', min: 400, max: 700 }, ...(window.SCREEN_FONTS || [])];
let sysFontCache = null;
function installedSystemFonts() {
  if (sysFontCache) return sysFontCache;
  const c = document.createElement('canvas').getContext('2d'), probe = 'Слава Богу Mmwil 0123';
  const w = f => { c.font = `40px ${f}`; return c.measureText(probe).width; };
  const base = ['monospace', 'serif', 'sans-serif'].map(w);
  sysFontCache = SYSTEM_FONTS.filter(f => ['monospace', 'serif', 'sans-serif'].some((b, i) => w(`"${f}", ${b}`) !== base[i]));
  return sysFontCache;
}
function fontMeta(name) { return allScreenFonts().find(f => f.name === name) || null; }
function chooseFont(name, url = '') {
  const st = style(); st.fontFamily = name; st.fontUrl = url;
  const m = fontMeta(name);
  if (m) st.fontWeight = Math.max(m.min, Math.min(m.max, st.fontWeight || 700));
  syncStyleInputs(); onStyleChange(); renderFontPick();
}
function renderFontPick() {
  const box = $('fontPick'); if (!box) return;
  const st = style(), cur = st.fontFamily;
  const sample = 'Слава Тобі, Ісусе';
  const item = (name, note, url = '', del = '') => `<button class="fp${cur === name ? ' on' : ''}" data-f="${esc(name)}" data-u="${esc(url)}" title="${esc(name)}"><span class="fp-s" style="font-family:'${esc(name).replace(/'/g, '')}', sans-serif;font-weight:${Math.min(700, Math.max(400, st.fontWeight || 700))}">${sample}</span><span class="fp-n">${esc(name)}${note ? ' · ' + note : ''}</span>${del}</button>`;
  let h = '';
  for (const [cat, title] of FONT_CATS) {
    const list = allScreenFonts().filter(f => f.cat === cat);
    if (!list.length) continue;
    h += `<div class="fg">${title}</div>` + list.map(f => item(f.name, f.min === f.max ? '1 товщина' : '')).join('');
  }
  if (data.customFonts.length) h += `<div class="fg">Мої шрифти</div>` + data.customFonts.map(f => item(f.name, '', presUrl(f.file), `<span class="x" data-del="${esc(f.file)}" title="Прибрати шрифт">${icon('x')}</span>`)).join('');
  const sys = installedSystemFonts();
  if (sys.length) h += `<div class="fg">Встановлені на цьому комп’ютері</div>` + sys.map(f => item(f, '')).join('');
  box.innerHTML = h;
  // зареєструвати власні шрифти для прикладу в списку
  for (const f of data.customFonts) {
    if (!document.fonts || [...document.fonts].some(x => x.family.replace(/"/g, '') === f.name)) continue;
    try { const ff = new FontFace(f.name, `url("${presUrl(f.file)}")`, { weight: '1 1000' }); document.fonts.add(ff); ff.load().catch(() => {}); } catch {}
  }
  const on = box.querySelector('.fp.on'); if (on && !box._scrolled) { on.scrollIntoView({ block: 'center' }); box._scrolled = true; }
}
async function addCustomFonts(paths) {
  const r = await api.addFonts(paths);
  if (!r || !r.length) return;
  for (const f of r) { let n = f.name, i = 2; while (data.customFonts.some(x => x.name === n) || fontMeta(n)) n = `${f.name} ${i++}`; data.customFonts.push({ name: n, file: f.file }); }
  save(true);
  const last = data.customFonts[data.customFonts.length - 1];
  chooseFont(last.name, presUrl(last.file));
  toast(r.length > 1 ? `Додано шрифтів: ${r.length}` : `Шрифт «${last.name}» додано`);
}
function removeCustomFont(file) {
  const f = data.customFonts.find(x => x.file === file); if (!f) return;
  data.customFonts = data.customFonts.filter(x => x.file !== file);
  if (style().fontFamily === f.name) chooseFont('Montserrat');
  save(true); api.deleteMedia(file).catch(() => {}); renderFontPick();
}
// великий живий перегляд у вікні «Вигляд на екрані»
let swSample = 'song';
const SW_SAMPLES = {
  song: { kind: 'song', text: 'В Тебе я нуждаюсь, Господь,\nКожен день і кожну мить', title: 'В Тебе я нуждаюсь' },
  bible: { kind: 'bible', text: '16 Бо так полюбив Бог світ, що дав Сина Свого Однородженого, щоб кожен, хто вірує в Нього, не загинув, але мав життя вічне.', ref: 'Івана 3:16' },
  long: { kind: 'song', text: 'Великий Бог, коли на світ поглянуть,\nЩо Ти створив Своїм всесильним словом,\nНа зорі ясні, на громи, що грянуть,\nНа все, що Ти вчинив з такою любов’ю,\nСпіває дух мій: Боже мій, мій Бог', title: 'Великий Бог' }
};
function renderStyleWin() {
  if ($('styleModal').classList.contains('hidden')) return;
  let sl = SW_SAMPLES[swSample];
  if (swSample === 'current') sl = (sel >= 0 && slides[sel] && !slides[sel].media && slides[sel].kind !== 'countdown') ? composeSlide(Math.min(sel, selEnd), Math.max(sel, selEnd)) : (live.slide && !live.slide.media ? live.slide : SW_SAMPLES.song);
  SV.render($('swStage'), { mode: 'text', slide: sl, style: style() }, { width: outRes.width, height: outRes.height, scaleTo: $('swStage') });
  document.querySelectorAll('#swSample button').forEach(b => b.classList.toggle('on', b.dataset.v === swSample));
}
function openStyleWin() {
  $('styleDrawer').classList.add('hidden');
  $('styleModal').classList.remove('hidden');
  $('fontPick')._scrolled = false;
  syncStyleInputs(); renderFontPick();
  requestAnimationFrame(renderStyleWin);
}
function closeStyleWin() { $('styleModal').classList.add('hidden'); }
const WEIGHT_NAMES = { 100: 'Найтонший', 200: 'Дуже тонкий', 300: 'Тонкий', 400: 'Звичайний', 500: 'Середній', 600: 'Напівжирний', 700: 'Жирний', 800: 'Дуже жирний', 900: 'Найжирніший' };
function bindStyle() {
  const mkPresets = (box, list) => {
    $(box).innerHTML = '';
    for (const p of list) {
      const b = document.createElement('button');
      b.innerHTML = p.s.bgColor ? `<span class="sw" style="background:${p.s.bgColor};box-shadow:inset 0 -5px 0 ${p.s.textColor}"></span>${p.name}` : `<span style="font-family:'${p.s.fontFamily}';font-weight:${p.s.fontWeight};font-style:${p.s.italic ? 'italic' : 'normal'};${p.s.uppercase ? 'text-transform:uppercase;' : ''}">${p.name}</span>`;
      b.onclick = guard(() => { Object.assign(style(), p.s); syncStyleInputs(); onStyleChange(); $('fontPick')._scrolled = false; renderFontPick(); });
      $(box).appendChild(b);
    }
  };
  mkPresets('presets', PRESETS); mkPresets('swPresets', PRESETS); mkPresets('swFontPresets', FONT_PRESETS);
  document.querySelectorAll('[id^="st-"]').forEach(el => {
    const key = el.id.slice(3);
    const handler = guard(() => {
      let v = el.type === 'checkbox' ? el.checked : el.value;
      if (el.type === 'range') v = parseFloat(v);
      style()[key] = v;
      updateRangeLabel(el);
      onStyleChange();
      if (key === 'fontWeight') renderFontPick();
    });
    el.addEventListener('input', handler);
    el.addEventListener('change', handler);
  });
  document.querySelectorAll('.seg[data-st]').forEach(seg => seg.addEventListener('click', e => {
    const b = e.target.closest('button[data-v]'); if (!b) return;
    style()[seg.dataset.st] = b.dataset.v; syncStyleInputs(); onStyleChange();
  }));
  $('swSample').addEventListener('click', e => { const b = e.target.closest('button[data-v]'); if (b) { swSample = b.dataset.v; renderStyleWin(); } });
  $('fontPick').addEventListener('click', e => {
    const del = e.target.closest('[data-del]');
    if (del) { e.stopPropagation(); removeCustomFont(del.dataset.del); return; }
    const b = e.target.closest('.fp'); if (b) chooseFont(b.dataset.f, b.dataset.u);
  });
  $('btnAddFont').onclick = guard(() => addCustomFonts());
  $('set-maxLines').onchange = guard(e => { data.settings.maxLines = +e.target.value; save(); if (current) loadItem(current, { sel, selEnd, planPos }); });
  const pickBg = guard(async () => { try { const img = await api.pickImage(); if (img) { style().bgImage = img; syncStyleInputs(); onStyleChange(); toast('Фото встановлено'); } } catch (e) { toast('Не вдалося відкрити фото: ' + e.message, { err: true }); } });
  $('btnBgImg').onclick = pickBg; $('btnBgImg2').onclick = pickBg;
  $('btnBgClear').onclick = () => { style().bgImage = ''; syncStyleInputs(); onStyleChange(); };
  const resize = k => { const st = style(); st.fontSize = Math.max(30, Math.min(200, Math.round(st.fontSize * k))); st.bibleFontSize = Math.max(30, Math.min(200, Math.round(st.bibleFontSize * k))); syncStyleInputs(); onStyleChange(); };
  $('btnSizeUp').onclick = () => resize(1.1);
  $('btnSizeDown').onclick = () => resize(1 / 1.1);
  $('set-instant').onchange = e => { data.settings.instant = e.target.checked; save(); renderSlides(); };
  $('btnStyleMore').onclick = openStyleWin;
  $('btnOpenStyleWin').onclick = openStyleWin;
  $('btnStyleWinClose').onclick = closeStyleWin;
  $('styleModal').addEventListener('mousedown', e => { if (e.target === $('styleModal')) closeStyleWin(); });
  $('btnStyleClose').onclick = () => $('styleDrawer').classList.add('hidden');
  $('btnStyleReset').onclick = guard(async () => { if (await confirmAsk('Скинути вигляд?', 'Шрифт, кольори, розміри й інтервали повернуться до стандартних.', 'Скинути')) { data.settings.style = { ...SV.DEFAULT_STYLE }; syncStyleInputs(); onStyleChange(); renderFontPick(); } });
  syncStyleInputs();
}
function updateRangeLabel(el) {
  if (el.type !== 'range') return;
  const span = el.parentElement.querySelector('span');
  if (!span) return;
  const v = +el.value, f = el.dataset.fmt;
  span.textContent = f === 'weight' ? (WEIGHT_NAMES[v] || v)
    : f === 'pct' ? v + '%'
    : f === 'x' ? '×' + v.toFixed(2)
    : f === 'ls' ? (v > 0 ? '+' : '') + v
    : f === 'off' ? (v ? v : 'немає')
    : f === 'offpct' ? (v ? v + '%' : 'немає')
    : f === 'dim' ? Math.round(v * 100) + '%'
    : f === 'sat' ? (v === 0 ? 'ч/б' : v + '%')
    : el.step && el.step < 1 ? v.toFixed(2) : String(v);
}
function syncStyleInputs() {
  const st = style();
  document.querySelectorAll('[id^="st-"]').forEach(el => {
    const key = el.id.slice(3);
    if (el.type === 'checkbox') el.checked = !!st[key]; else el.value = st[key];
    updateRangeLabel(el);
  });
  document.querySelectorAll('.seg[data-st]').forEach(seg => seg.querySelectorAll('button').forEach(b => b.classList.toggle('on', st[seg.dataset.st] === b.dataset.v)));
  const m = fontMeta(st.fontFamily), w = $('st-fontWeight');
  if (w) { w.min = m ? Math.floor(m.min / 100) * 100 : 100; w.max = m ? Math.ceil(Math.min(900, m.max) / 100) * 100 : 900; w.disabled = !!(m && m.min === m.max); }
  for (const id of ['st-bgDim', 'st-bgDimColor', 'st-bgBlur', 'st-bgSaturate']) $(id).disabled = !st.bgImage;
  $('bgPhotoNote').classList.toggle('hidden', !!st.bgImage);
  $('set-maxLines').value = String(data.settings.maxLines || 0);
  $('set-instant').checked = !!data.settings.instant;
}
let styleTimer = null;
function onStyleChange() {
  renderMonitors();
  renderStyleWin();
  clearTimeout(styleTimer);
  styleTimer = setTimeout(() => { api.live({ mode: mode(), slide: live.slide, style: style() }); save(); }, 60);
}

// ---------- Телевізор ----------
function renderTv(d) {
  lastDisplays = d;
  outputOpen = d.outputOpen;
  const cur = d.list.find(x => x.id === d.current);
  const onExternal = cur && !cur.primary;
  const btn = $('tvStatus');
  let cls, label, title, text;
  if (!d.outputOpen) { cls = 'off'; label = 'Екран вимкнено'; title = 'Екран для телевізора вимкнено'; text = 'Натисніть «Увімкнути екран», щоб знову показувати текст.'; }
  else if (onExternal && d.fullscreen) { cls = 'ok'; label = 'Телевізор: показ працює'; title = 'Усе гаразд'; text = `Текст показується на телевізорі / проекторі (${cur.width}×${cur.height}).`; }
  else if (onExternal) { cls = 'warn'; label = 'Телевізор: не на весь екран'; title = 'Екран на телевізорі, але у вікні'; text = 'Натисніть «Весь екран / вікно».'; }
  else if (d.hasExternal) { cls = 'warn'; label = 'Екран на ноутбуці'; title = 'Телевізор підключено, але екран на ноутбуці'; text = 'Оберіть телевізор у списку нижче.'; }
  else { cls = 'warn'; label = 'Телевізор не знайдено'; title = 'Телевізор не підключено'; text = 'Поки телевізора немає, екран показується у вікні на цьому комп’ютері. Підключіть HDMI — Світильник сам перенесе екран.'; }
  btn.className = 'tv ' + cls;
  btn.querySelector('.lbl').textContent = label;
  $('tvPopTitle').textContent = title;
  $('tvPopText').textContent = text;
  $('displaySel').innerHTML = d.list.map(x => `<option value="${x.id}" ${x.id === d.current ? 'selected' : ''}>${esc(x.label)}</option>`).join('');
  $('btnOutput').innerHTML = icon('power') + (d.outputOpen ? 'Вимкнути екран' : 'Увімкнути екран');
  $('btnOutput').className = 'grow' + (d.outputOpen ? ' danger' : ' primary');
  $('btnFull').disabled = !d.outputOpen;
  const target = cur || d.list.find(x => !x.primary) || d.list[0];
  if (target && (target.width !== outRes.width || target.height !== outRes.height)) {
    outRes = { width: target.width, height: target.height };
    if (data) { $('monLiveInner').innerHTML = ''; $('monPrevInner').innerHTML = ''; renderMonitors(); }
  }
  if (data && d.outputOpen) api.live({ mode: mode(), slide: live.slide, style: style() });
}


// ---------- Тема пульта і ширина колонок ----------
const UI_THEMES = [
  { id: 'dark', name: 'Темна', sw: ['#15171c', '#262a34', '#f2b544'] },
  { id: 'light', name: 'Світла', sw: ['#eceff4', '#ffffff', '#e0a020'] },
  { id: 'navy', name: 'Синя ніч', sw: ['#0d1524', '#1b2a47', '#4fa8ff'] },
  { id: 'contrast', name: 'Великий контраст', sw: ['#000000', '#161616', '#ffd400'] }
];
const UI_SKINS = [
  { id: 'standard', name: 'Стандартний', note: 'як зараз' },
  { id: 'studio', name: 'Студія', note: 'графіт, як пульт трансляції' },
  { id: 'light', name: 'Світлий', note: 'спокійний, як папір' },
  { id: 'big', name: 'Великий', note: 'крупні кнопки й текст' }
];
function applyUiTheme() {
  const id = UI_THEMES.find(t => t.id === data.settings.uiTheme) ? data.settings.uiTheme : 'dark';
  document.body.dataset.ui = id;
  const skin = UI_SKINS.find(t => t.id === data.settings.uiSkin) ? data.settings.uiSkin : 'standard';
  if (skin === 'standard') delete document.body.dataset.skin; else document.body.dataset.skin = skin;
  const sb = $('uiSkins'); sb.innerHTML = '';
  for (const t of UI_SKINS) {
    const b = document.createElement('button');
    if (t.id === skin) b.className = 'on';
    b.innerHTML = `<span class="sk"><b>${t.name}</b><span>${t.note}</span></span>`;
    b.onclick = () => { data.settings.uiSkin = t.id; save(); applyUiTheme(); renderMonitors(); };
    sb.appendChild(b);
  }
  $('uiThemes').classList.toggle('dim', skin !== 'standard');
  $('uiThemes').title = skin !== 'standard' ? 'Кольори задає вибраний дизайн пульта. Ці теми діють для «Стандартного».' : '';
  const box = $('uiThemes'); box.innerHTML = '';
  for (const t of UI_THEMES) {
    const b = document.createElement('button');
    if (t.id === id) b.className = 'on';
    b.innerHTML = `<span class="sw2">${t.sw.map(c => `<i style="background:${c}"></i>`).join('')}</span>${t.name}`;
    b.onclick = () => { data.settings.uiTheme = t.id; save(); applyUiTheme(); };
    box.appendChild(b);
  }
}
const COL_DEFAULT = { left: 360, right: 340 };
const COL_LIMIT = { left: [240, 560], right: [260, 720] };
function applyColumns() {
  const L = data.settings.layout || {};
  const clamp = (side, v) => Math.max(COL_LIMIT[side][0], Math.min(COL_LIMIT[side][1], v || COL_DEFAULT[side]));
  const g = document.querySelector('.grid');
  g.style.setProperty('--left-w', clamp('left', L.left) + 'px');
  g.style.setProperty('--right-w', clamp('right', L.right) + 'px');
}
function refreshMonitorSize() { $('monLiveInner').innerHTML = ''; $('monPrevInner').innerHTML = ''; renderMonitors(); }
function bindGutters() {
  document.querySelectorAll('.gutter').forEach(gu => {
    const side = gu.dataset.side;
    gu.onmousedown = e => {
      e.preventDefault();
      const startX = e.clientX;
      const panel = gu.parentElement;
      const startW = panel.getBoundingClientRect().width;
      document.body.classList.add('resizing'); gu.classList.add('drag');
      let raf = 0;
      const move = ev => {
        const dx = ev.clientX - startX;
        let w = side === 'left' ? startW + dx : startW - dx;
        w = Math.max(COL_LIMIT[side][0], Math.min(COL_LIMIT[side][1], w));
        // центральна колонка має лишатися щонайменше 360 px
        const other = side === 'left' ? $('slides').closest('.grid').children[2].getBoundingClientRect().width : $('slides').closest('.grid').children[0].getBoundingClientRect().width;
        w = Math.min(w, innerWidth - other - 360);
        data.settings.layout = { ...(data.settings.layout || {}), [side]: Math.round(w) };
        applyColumns();
        cancelAnimationFrame(raf); raf = requestAnimationFrame(refreshMonitorSize);
      };
      const up = () => {
        document.removeEventListener('mousemove', move); document.removeEventListener('mouseup', up);
        document.body.classList.remove('resizing'); gu.classList.remove('drag');
        refreshMonitorSize(); save();
      };
      document.addEventListener('mousemove', move); document.addEventListener('mouseup', up);
    };
    gu.ondblclick = () => { data.settings.layout = { ...(data.settings.layout || {}), [side]: COL_DEFAULT[side] }; applyColumns(); refreshMonitorSize(); save(); };
  });
}

// ---------- Клавіатура ----------
function handleKey(e, remote) {
  // клікер: PageDown/PageUp гортають, F5 / Shift+F5 — показати. Працює й тоді, коли курсор у полі пошуку
  if ((e.key === 'PageDown' || e.key === 'PageUp' || e.key === 'F5') && !e.metaKey && !e.ctrlKey && !e.altKey) {
    const inArea = !remote && document.activeElement && document.activeElement.tagName === 'TEXTAREA';
    if (e.clicker || !inArea) { if (e.key === 'F5') clickerStart(); else clickerStep(e.key === 'PageDown' ? 1 : -1); return true; }
  }
  if (anyModalOpen()) {
    if (e.key === 'Escape') {
      if (!$('songModal').classList.contains('hidden') && $('askModal').classList.contains('hidden')) closeEditor();
      else if (!$('askModal').classList.contains('hidden')) $('askModal')._cancel && $('askModal')._cancel();
      else if (!$('helpModal').classList.contains('hidden')) closeHelp();
      else if (!$('listModal').classList.contains('hidden')) $('listModal').classList.add('hidden');
      else if (!$('cdModal').classList.contains('hidden')) $('cdModal').classList.add('hidden');
      else if (!$('styleModal').classList.contains('hidden')) closeStyleWin();
      else if (!$('statsModal').classList.contains('hidden')) closeStats();
      else if (!$('bpModal').classList.contains('hidden')) closeBiblePick();
      return true;
    }
    if ((e.metaKey || e.ctrlKey) && (e.key === 's' || e.code === 'KeyS') && !$('songModal').classList.contains('hidden')) { saveEditor(); return true; }
    return false;
  }
  const tag = !remote && document.activeElement ? document.activeElement.tagName : '';
  if (['INPUT', 'TEXTAREA', 'SELECT'].includes(tag)) {
    if (e.key === 'Escape') { document.activeElement.blur(); return true; }
    return false;
  }
  if (!remote && e.altKey && !e.metaKey && !e.ctrlKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'ArrowUp' || e.key === 'ArrowDown') && canReorder()) {
    stepSlide(e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 1).catch(err => console.warn(err)); return true;
  }
  if (e.metaKey || e.ctrlKey || e.altKey) return false;
  const k = e.key, c = e.code;
  if (k === ' ' && liveVideo() && !hidden && !black) { videoCmd('toggle'); return true; }
  if (k === 'ArrowRight' || k === 'ArrowDown' || k === ' ') { clickerStep(1); return true; }
  if (k === 'ArrowLeft' || k === 'ArrowUp') { clickerStep(-1); return true; }
  if (k === 'Enter') { showTarget(); return true; }
  if (k === 'Escape') {
    if (!$('styleDrawer').classList.contains('hidden')) { $('styleDrawer').classList.add('hidden'); return true; }
    if (!$('tvPop').classList.contains('hidden')) { $('tvPop').classList.add('hidden'); return true; }
    toggleHidden(); return true;
  }
  if (c === 'KeyB' || c === 'Period') { toggleBlack(); return true; }
  if (c === 'KeyM' && data.music.length) { musicToggle(); return true; }
  if (c === 'Slash') { setTab('songs'); $('songSearch').focus(); return true; }
  const m = c && c.match(/^(?:Digit|Numpad)([1-9])$/);
  if (m && current && current.type === 'song') { const i = +m[1] - 1; if (slides[i]) goLive(i, i); return true; }
  return false;
}

// ---------- Вкладки ----------
function setTab(name) {
  document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('active', b.dataset.tab === name));
  document.querySelectorAll('.tabpane').forEach(p => p.classList.toggle('active', p.id === 'pane-' + name));
  data.settings.tab = name; save();
  renderAllRecent(); renderPinned();
  if (name === 'text') renderTemplates();
  if (name === 'media') renderMediaList();
  if (name === 'music') { renderMusicList(); renderMusicUi(); fillMusicSinks(); }
  if (name === 'pres') renderPresList();
  if (name === 'bible') setTimeout(warmBibleSearch, 600);
  if (name === 'plan') renderPlans();
  if (name === 'bible') renderBooks();
}

// ---------- Презентації: місця з Біблії між слайдами та сховані слайди ----------
const presCache = new Map();          // id → зібраний список слайдів (сторінки + вставки з Біблії)
const SUPS = n => String(n).replace(/\d/g, d => SUP[d]);
const chFor = (bibleId, b, canon) => b === 18 && isLxx(bibleId, bibleCache[bibleId]) ? BibleSearch.hebrewPsalmToSynodal(canon) : canon;
const canonFor = (bibleId, b, ch) => b === 18 && isLxx(bibleId, bibleCache[bibleId]) ? BibleSearch.synodalPsalmToHebrew(ch) : ch;
async function presBibleSlides(x) {
  let bible, bid = x.bibleId;
  try { bible = await getBible(bid); } catch { bid = data.settings.bibleId; bible = await getBible(bid); }
  const book = bible.books[x.book], vs = (book && book.chapters[x.ch - 1]) || [];
  const name = book ? book.name : '?';
  const v1 = Math.max(1, x.v1), v2 = Math.max(v1, Math.min(x.v2 || v1, vs.length || v1));
  const list = []; for (let v = v1; v <= v2; v++) list.push({ v, t: (vs[v - 1] || '').trim() || '(у цьому перекладі вірша немає)' });
  // порожні вірші пропускаємо; якщо порожнє все місце — беремо наступний вірш із текстом
  if (list.some(o => noVerse(vs[o.v - 1]))) {
    const full = list.filter(o => !noVerse(vs[o.v - 1]));
    if (!full.length) { const k = vs.findIndex((t, i) => i >= v2 && !noVerse(t)); if (k >= 0) full.push({ v: k + 1, t: vs[k].trim() }); }
    if (full.length) list.splice(0, list.length, ...full);
  }
  const f1 = list[0].v, f2 = list[list.length - 1].v;
  const refR = `${name} ${x.ch}:${f1}${f2 > f1 ? '-' + f2 : ''}`;
  const base = { kind: 'bible', insId: x.id, bref: { bibleId: bid, book: x.book, ch: x.ch } };
  if (x.joined) return [{ ...base, uid: x.id, label: refR.replace('-', '–'), text: list.map(o => SUPS(o.v) + ' ' + o.t).join(' '), ref: refR, verse: f1, v2: f2, insFirst: true, insN: list.length }];
  return list.map((o, k) => ({ ...base, uid: x.id + ':' + o.v, label: `${name} ${x.ch}:${o.v}`, text: o.t, ref: `${name} ${x.ch}:${o.v}`, verse: o.v, insFirst: k === 0, insN: list.length, insRef: refR.replace('-', '–') }));
}
async function buildPresSlides(p) {
  // порядок — p.order (сторінки й місця з Біблії разом); оператор може його міняти перетягуванням
  const order = PresOrder.ensure(p);
  const ins = new Map((p.inserts || []).map(x => [x.id, x]));
  const skip = new Set(p.skip || []), out = [];
  for (const t of order) {
    const note = (p.notes && p.notes[t]) || '';
    if (PresOrder.isPage(t)) { const i = +t.slice(1); out.push({ ...presSlide(p, i), uid: t, page: i, note }); continue; }   // номер — як у файлі, навіть після перестановки
    try { out.push(...(await presBibleSlides(ins.get(t))).map(s => ({ ...s, note }))); } catch (e) { console.warn('pres bible', e); }
  }
  for (const s of out) if (skip.has(s.uid)) s.skip = true;
  presCache.set(p.id, out);
  return out;
}
const presList = p => presCache.get(p.id) || PresOrder.ensure(p).filter(PresOrder.isPage).map(t => { const i = +t.slice(1); return { ...presSlide(p, i), uid: t, page: i }; });
function presSub(p) {
  const n = p.pages.length, ni = (p.inserts || []).length, ns = (p.skip || []).length;
  return `${n} ${plural(n, 'слайд', 'слайди', 'слайдів')}` + (ni ? ` + ${ni} з Біблії` : '') + (ns ? ` · ${ns} ${plural(ns, 'схований', 'сховані', 'схованих')}` : '');
}
// наступний слайд, який не сховано (для «Далі», клікера й телефона)
function nextShown(list, from, dir) {
  let i = from;
  while (i >= 0 && i < list.length && list[i] && list[i].skip) i += dir;
  return i;
}
// після зміни вставок — перебудувати й не загубити слайд, що на екрані
async function presRefresh(p, focusUid) {
  const wasLive = live.key === 'pres:' + p.id, liveUid = wasLive && live.slide ? live.slide.uid : null;
  const curOpen = current && current.type === 'pres' && current.id === p.id;
  const selUid = curOpen && sel >= 0 && slides[sel] ? slides[sel].uid : null;
  const list = await buildPresSlides(p);
  if (wasLive && liveUid) {
    const i = list.findIndex(s => s.uid === liveUid);
    if (i >= 0) live = { ...live, index: i, end: i, slide: { ...list[i], media: list[i].media ? { ...list[i].media } : undefined } };
  }
  if (curOpen) {
    let i = focusUid ? list.findIndex(s => s.uid === focusUid || s.uid.startsWith(focusUid + ':')) : -1;
    if (i < 0 && selUid) i = list.findIndex(s => s.uid === selUid);
    await loadItem(current, i >= 0 ? { sel: i } : {});
    if (focusUid && i >= 0) requestAnimationFrame(() => { const el = $('slides').children[i]; el && el.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); });
  }
  renderPresList(); pushRemote();
}
// нотатки для проповідника до слайда: видно на планшеті (режим «ведучого»), на екран не йдуть
async function editPresNote(p, s) {
  const tok = PresOrder.tokenOf(s);
  const name = s.insId ? (s.insRef || s.label) : `слайд ${s.num || s.page + 1}`;
  const t = await ask({ title: `Нотатка до: ${name}`, text: 'Коротко, про що говорити на цьому слайді. Її бачить лише проповідник на телефоні чи планшеті, на екран вона не йде. Ctrl/⌘ + Enter — зберегти.', area: (p.notes && p.notes[tok]) || '' });
  if (t === null || t === undefined) return;
  setPresNote(p, tok, t);
  save(); await presRefresh(p, tok);
  toast(t.trim() ? 'Нотатку збережено' : 'Нотатку прибрано');
}
function setPresNote(p, tok, text) {
  p.notes ||= {};
  const v = String(text || '').replace(/\r/g, '').trim().slice(0, 4000);
  if (v) p.notes[tok] = v; else delete p.notes[tok];
}
async function togglePresSkip(p, uid) {
  const s = new Set(p.skip || []);
  if (s.has(uid)) s.delete(uid); else s.add(uid);
  p.skip = [...s]; save();
  await presRefresh(p);
  toast(s.has(uid) ? 'Слайд сховано: «Далі» й клікер його пропустять. Показати можна, клацнувши його вручну.' : 'Слайд знову показується');
}
async function removePresInsert(p, insId) {
  const x = (p.inserts || []).find(i => i.id === insId); if (!x) return;
  const ref = (presList(p).find(s => s.insId === insId) || {}).insRef || (presList(p).find(s => s.insId === insId) || {}).label || 'місце';
  if (live.key === 'pres:' + p.id && live.slide && live.slide.insId === insId && !hidden && !black) { toast('Це місце зараз на екрані. Спершу перейдіть на інший слайд.', { err: true }); return; }
  const order0 = PresOrder.ensure(p).slice();
  p.inserts = p.inserts.filter(i => i.id !== insId);
  p.skip = (p.skip || []).filter(u => u !== insId && !u.startsWith(insId + ':'));
  p.order = order0.filter(t => t !== insId);
  save(true);
  await presRefresh(p);
  toast(`«${ref}» прибрано з презентації`, { action: 'Повернути', onAction: guard(async () => { p.inserts.push(x); p.order = order0; PresOrder.ensure(p); PresOrder.syncAfter(p); save(true); await presRefresh(p, x.id); }) });
}

// ---- вікно вибору місця ----
const bp = { p: null, afterTok: null, editId: null, bibleId: '', book: -1, ch: 0, a: -1, z: -1, joined: false, verses: [], timer: null, results: null };
function presInsertPos() {
  // куди вставляти з кнопки вгорі: після вибраного слайда, інакше в кінець
  const p = current && current.type === 'pres' && data.presentations.find(x => x.id === current.id);
  if (!p) return null;
  const s = sel >= 0 ? slides[Math.max(sel, selEnd)] : null;
  return { p, afterTok: s ? PresOrder.tokenOf(s) : null };   // null — у кінець
}
async function openBiblePick(p, opts = {}) {
  // куди вставити: afterTok — після цього слайда ('^' — на початок, null — у кінець); after — по-старому, після сторінки №
  let afterTok = opts.afterTok !== undefined ? opts.afterTok : null;
  if (opts.afterTok === undefined && opts.after != null) {
    const n = p.pages.length, ord = PresOrder.ensure(p).filter(PresOrder.isPage);
    afterTok = opts.after <= 0 ? '^' : opts.after >= n ? null : ord[opts.after - 1];
  }
  Object.assign(bp, { p, afterTok, editId: opts.editId || null, results: null });
  const ed = opts.editId ? (p.inserts || []).find(i => i.id === opts.editId) : null;
  bp.bibleId = ed ? ed.bibleId : data.settings.bibleId;
  bp.joined = ed ? !!ed.joined : !!data.settings.presBibleJoined;
  $('bpBible').innerHTML = bibleList.map(b => `<option value="${b.id}" ${b.id === bp.bibleId ? 'selected' : ''}>${esc(b.name)}</option>`).join('');
  $('bpTitle').textContent = ed ? 'Змінити місце з Біблії' : 'Місце з Біблії в презентацію';
  $('bpOk').innerHTML = icon('check') + (ed ? 'Зберегти' : 'Вставити');
  $('bpWhere').textContent = bpWhereText();
  $('bpModal').classList.remove('hidden');
  if (ed) { await bpOpenChapter(ed.book, ed.ch, ed.v1 - 1, (ed.v2 || ed.v1) - 1); $('bpQuery').value = ''; }
  else { bp.book = -1; bp.ch = 0; bp.a = bp.z = -1; bp.verses = []; $('bpQuery').value = ''; renderBp(); }
  setTimeout(() => $('bpQuery').focus(), 30);
}
function bpWhereText() {
  const p = bp.p, n = p.pages.length;
  if (bp.editId) return '';
  const order = PresOrder.ensure(p), nums = PresOrder.pageNumbers(p), k = bp.afterTok === '^' ? -1 : bp.afterTok == null ? order.length - 1 : order.indexOf(bp.afterTok);
  const prev = order.slice(0, k + 1).filter(PresOrder.isPage).pop(), next = order.slice(k + 1).find(PresOrder.isPage);
  const num = t => nums.get(+t.slice(1));
  if (!prev) return 'на початок, перед першим слайдом';
  if (!next) return `у кінець, після слайда ${n}`;
  return `між слайдами ${num(prev)} і ${num(next)}`;
}
function closeBiblePick() { $('bpModal').classList.add('hidden'); clearTimeout(bp.timer); }
async function bpOpenChapter(book, ch, a = -1, z = -1) {
  const bible = await getBible(bp.bibleId);
  const B = bible.books[book];
  if (!B || !B.chapters.length) { toast('Цієї книги немає в перекладі «' + bible.name + '»', { err: true }); return false; }
  ch = Math.max(1, Math.min(ch, B.chapters.length));
  Object.assign(bp, { book, ch, verses: B.chapters[ch - 1] || [], results: null });
  const n = bp.verses.length;
  bp.a = a >= 0 ? Math.min(a, n - 1) : -1; bp.z = z >= 0 ? Math.min(Math.max(z, bp.a), n - 1) : bp.a;
  renderBp();
  requestAnimationFrame(() => { const el = $('bpList').querySelector('.on'); el && el.scrollIntoView({ block: 'center' }); });
  return true;
}
async function bpQueryRun(enter) {
  const q = $('bpQuery').value;
  const bible = await getBible(bp.bibleId), names = bible.books.map(b => b.name);
  const pq = parseBibleQuery(q, names);
  if (!pq) { bp.results = null; renderBp(); return; }
  if (pq.kind === 'ref') {
    const r = pq.r, ok = await bpOpenChapter(r.book, r.chapter, r.v1 ? r.v1 - 1 : -1, r.v1 ? (r.v2 || r.v1) - 1 : -1);
    if (ok && enter && bp.a >= 0) bpCommit();
    else if (ok && enter) $('bpHint').classList.add('flash'), setTimeout(() => $('bpHint').classList.remove('flash'), 900);
    return;
  }
  if (!BibleSearch.queryWords(pq.q).words.length) return;
  const r = await runBibleSearch(pq.q, pq.scope, 40);
  if ($('bpQuery').value !== q) return;
  bp.results = { list: r.results, stems: r.stems };
  renderBp();
  if (enter && r.results[0]) bpPickResult(r.results[0]);
}
async function bpPickResult(x) {
  const canon = toCanonCh(x.b, x.ch);
  await bpOpenChapter(x.b, chFor(bp.bibleId, x.b, canon), x.v, x.v);
}
function renderBp() {
  const list = $('bpList'), bibleName = (bibleList.find(b => b.id === bp.bibleId) || {}).name || '';
  const names = (bibleCache[bp.bibleId] || { books: [] }).books.map(b => b.name);
  if (bp.results) {
    $('bpChap').textContent = bp.results.list.length ? 'Знайдено за словами' : 'Нічого не знайшов';
    $('bpPrev').disabled = $('bpNext').disabled = true;
    list.innerHTML = bp.results.list.map((x, i) => `<button class="bp-res" data-r="${i}"><b>${esc(x.ref)}</b><span>${BibleSearch.highlight(x.text, bp.results.stems, esc)}</span></button>`).join('') || '<div class="bp-empty">Спробуйте інші слова або напишіть місце, наприклад «Рим 8:28».</div>';
    list.querySelectorAll('[data-r]').forEach(b => b.onclick = guard(() => bpPickResult(bp.results.list[+b.dataset.r])));
  } else if (bp.book >= 0) {
    $('bpChap').textContent = `${names[bp.book] || ''} ${bp.ch}`;
    $('bpPrev').disabled = bp.ch <= 1; $('bpNext').disabled = !(bibleCache[bp.bibleId] && bp.ch < bibleCache[bp.bibleId].books[bp.book].chapters.length);
    const [a, z] = [Math.min(bp.a, bp.z), Math.max(bp.a, bp.z)];
    list.innerHTML = bp.verses.map((t, i) => `<button class="bp-v${bp.a >= 0 && i >= a && i <= z ? ' on' : ''}" data-v="${i}"><b>${i + 1}</b><span>${esc(t || '(у цьому перекладі вірша немає)')}</span></button>`).join('');
    list.querySelectorAll('[data-v]').forEach(b => {
      b.onclick = e => { const i = +b.dataset.v; if (e.shiftKey && bp.a >= 0) bp.z = i; else bp.a = bp.z = i; renderBp(); };
      b.ondblclick = () => { bp.a = bp.z = +b.dataset.v; bpCommit(); };
    });
  } else {
    $('bpChap').textContent = '—'; $('bpPrev').disabled = $('bpNext').disabled = true;
    list.innerHTML = `<div class="bp-empty">Напишіть угорі місце — <b>Ів 3:16</b>, <b>Рим 8:28-31</b>, <b>Пс 23</b> — або кілька слів з цитати.<br>Потім клацніть вірш; Shift+клік — кілька віршів підряд.</div>`;
  }
  // правий бік: що вставиться
  const [a, z] = [Math.min(bp.a, bp.z), Math.max(bp.a, bp.z)];
  const has = bp.a >= 0 && bp.book >= 0;
  const n = has ? z - a + 1 : 0;
  const ref = has ? `${names[bp.book]} ${bp.ch}:${a + 1}${z > a ? '–' + (z + 1) : ''}` : '';
  $('bpSel').innerHTML = has ? `<b>${esc(ref)}</b><span>${esc(bibleName)} · ${n} ${plural(n, 'вірш', 'вірші', 'віршів')} → ${bp.joined || n === 1 ? '1 слайд' : n + ' ' + plural(n, 'слайд', 'слайди', 'слайдів')}</span>` : '<span>Ще нічого не вибрано</span>';
  $('bpOk').disabled = !has;
  document.querySelectorAll('#bpMode button').forEach(b => b.classList.toggle('on', (+b.dataset.m === 1) === bp.joined));
  $('bpMode').classList.toggle('dim', n <= 1);
  const len = has ? bp.verses.slice(a, z + 1).join(' ').length : 0;
  $('bpWarn').textContent = has && bp.joined && len > 650 ? 'Багато тексту для одного слайда — шрифт стане дрібним. Краще «Кожен вірш — окремий слайд».' : '';
  let slide = null;
  if (has) {
    const t = i => (bp.verses[i] || '').trim();
    slide = bp.joined || n === 1
      ? { kind: 'bible', text: n === 1 ? t(a) : Array.from({ length: n }, (_, k) => SUPS(a + k + 1) + ' ' + t(a + k)).join(' '), ref: ref.replace('–', '-') }
      : { kind: 'bible', text: t(a), ref: `${names[bp.book]} ${bp.ch}:${a + 1}` };
  }
  SV.render($('bpPreview'), { mode: 'text', slide, style: style() }, { width: outRes.width, height: outRes.height, scaleTo: $('bpPreview') });
}
async function bpCommit() {
  if (bp.a < 0 || bp.book < 0) return;
  const p = bp.p, [a, z] = [Math.min(bp.a, bp.z), Math.max(bp.a, bp.z)];
  p.inserts ||= [];
  const rec = { bibleId: bp.bibleId, book: bp.book, ch: bp.ch, v1: a + 1, v2: z + 1, joined: bp.joined && z > a };
  let id;
  if (bp.editId) {
    const x = p.inserts.find(i => i.id === bp.editId); if (!x) return closeBiblePick();
    p.skip = (p.skip || []).filter(u => u !== x.id && !u.startsWith(x.id + ':'));
    Object.assign(x, rec); id = x.id;
  } else {
    PresOrder.ensure(p);
    const x = { id: 'b' + uid(), after: 0, ...rec }; id = x.id;
    p.inserts.push(x);
    PresOrder.placeNew(p, x.id, bp.afterTok);
  }
  data.settings.presBibleJoined = bp.joined;
  save(true);
  closeBiblePick();
  if (!(current && current.type === 'pres' && current.id === p.id)) await loadItem({ type: 'pres', id: p.id });
  await presRefresh(p, id);
  toast(bp.editId ? 'Місце змінено' : `Додано в презентацію: ${$('bpSel').querySelector('b') ? $('bpSel').querySelector('b').textContent : ''}`);
}
function bindBiblePick() {
  $('bpClose').onclick = $('bpCancel').onclick = closeBiblePick;
  $('bpModal').addEventListener('mousedown', e => { if (e.target === $('bpModal')) closeBiblePick(); });
  $('bpOk').onclick = guard(bpCommit);
  $('bpQuery').oninput = () => { clearTimeout(bp.timer); bp.timer = setTimeout(guard(() => bpQueryRun(false)), 220); };
  $('bpQuery').onkeydown = e => {
    if (e.key === 'Enter') { e.preventDefault(); clearTimeout(bp.timer); guard(() => bpQueryRun(true))(); }
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeBiblePick(); }
  };
  $('bpBible').onchange = guard(async e => {
    const canon = bp.book >= 0 ? canonFor(bp.bibleId, bp.book, bp.ch) : 0;
    bp.bibleId = e.target.value;
    await getBible(bp.bibleId);
    if (bp.book >= 0) await bpOpenChapter(bp.book, chFor(bp.bibleId, bp.book, canon), bp.a, bp.z); else renderBp();
  });
  $('bpPrev').onclick = guard(() => bpOpenChapter(bp.book, bp.ch - 1));
  $('bpNext').onclick = guard(() => bpOpenChapter(bp.book, bp.ch + 1));
  document.querySelectorAll('#bpMode button').forEach(b => b.onclick = () => { bp.joined = +b.dataset.m === 1; renderBp(); });
  $('btnPresBible').onclick = guard(async () => { const pos = presInsertPos(); if (pos) await openBiblePick(pos.p, pos); });
  // Enter у вікні (коли фокус не в полі пошуку) — вставити
  $('bpModal').addEventListener('keydown', e => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeBiblePick(); }
    else if (e.key === 'Enter' && e.target !== $('bpQuery') && !$('bpOk').disabled) { e.preventDefault(); e.stopPropagation(); bpCommit(); }
  });
}

// ---------- Фонова музика ----------
// Грає з цього комп'ютера (в колонки чи мікшер), а не на телевізорі. Плавно вмикається й згасає.
const music = { el: null, id: null, fadeTok: 0, fading: false, ducked: false, lastUi: 0, order: [] };
const MUSIC_DEF = { musicVol: 60, musicRepeat: true, musicShuffle: false, musicDuck: true, musicFadeSec: 4, musicSink: '' };
const musicTrack = id => data.music.find(t => t.id === (id || music.id));
const musicPlaying = () => !!(music.el && !music.el.paused && !music.fading);
const musicVol = () => Math.max(0, Math.min(1, (+data.settings.musicVol || 0) / 100)) ** 1.6;   // на слух рівномірніше
function musicAudio() {
  if (music.el) return music.el;
  const a = music.el = new Audio();
  a.preload = 'auto';
  a.addEventListener('ended', () => musicNext(1, true));
  a.addEventListener('play', () => renderMusicUi());
  a.addEventListener('pause', () => renderMusicUi());
  a.addEventListener('loadedmetadata', () => { const t = musicTrack(); if (t && isFinite(a.duration) && Math.abs((t.dur || 0) - a.duration) > 1) { t.dur = a.duration; save(); renderMusicList(); } renderMusicUi(); });
  a.addEventListener('timeupdate', () => { const n = performance.now(); if (n - music.lastUi > 400) { music.lastUi = n; renderMusicTime(); } });
  a.addEventListener('error', () => {
    const t = musicTrack(); if (!t) return;
    toast(`Не вдалося відтворити «${t.name}». Пропускаю.`, { err: true });
    if (data.music.length > 1 && !music.errLoop) { music.errLoop = true; setTimeout(() => { musicNext(1, true); music.errLoop = false; }, 600); }
  });
  applyMusicSink();
  return a;
}
async function applyMusicSink() {
  const a = music.el; if (!a || typeof a.setSinkId !== 'function') return;
  try { await a.setSinkId(data.settings.musicSink || ''); }
  catch (e) { console.warn('sink', e); if (data.settings.musicSink) { toast('Вибраний вихід звуку недоступний — граю через стандартний', { err: true }); data.settings.musicSink = ''; save(); try { await a.setSinkId(''); } catch {} } }
}
// плавна зміна гучності; повертає проміс, що виконується в кінці
function musicFadeTo(target, ms) {
  const a = musicAudio(), tok = ++music.fadeTok, from = a.volume, t0 = performance.now();
  return new Promise(res => {
    if (ms <= 0) { a.volume = target; return res(true); }
    const step = () => {
      if (tok !== music.fadeTok) return res(false);
      const k = Math.min(1, (performance.now() - t0) / ms);
      a.volume = Math.max(0, Math.min(1, from + (target - from) * (k * k * (3 - 2 * k))));
      if (k < 1) setTimeout(step, 30); else res(true);
    };
    step();
  });
}
async function musicPlay(id, fadeMs = 1200) {
  if (!data.music.length) { toast('Спершу додайте музику — кнопка «Додати музику» або перетягніть файли у вікно', { err: true }); setTab('music'); return; }
  const a = musicAudio();
  if (id && id !== music.id || !music.id || !musicTrack()) {
    const t = musicTrack(id) || data.music[0];
    music.id = t.id;
    a.src = 'svmedia://media/' + encodeURIComponent(t.file);
  }
  music.fading = false; music.ducked = false;
  a.volume = 0;
  try { await a.play(); } catch (e) { if (e.name !== 'AbortError') { toast('Не вдалося ввімкнути музику: ' + e.message, { err: true }); } return; }
  renderMusicUi(); pushRemote();
  await musicFadeTo(musicVol(), fadeMs);
}
async function musicPause(fadeMs = 700) {
  const a = music.el; if (!a || a.paused) return;
  music.fading = true; renderMusicUi();
  const done = await musicFadeTo(0, fadeMs);
  if (!done) return;                       // посеред згасання натиснули «грати»
  a.pause(); music.fading = false; a.volume = musicVol();
  renderMusicUi(); pushRemote();
}
function musicToggle() { if (musicPlaying()) musicPause(); else musicPlay(); }
function musicFadeOut() { if (musicPlaying()) { toast(`Музика плавно згасає (${data.settings.musicFadeSec} с)`); musicPause(data.settings.musicFadeSec * 1000); } }
function musicNext(dir = 1, auto = false) {
  const L = data.music; if (!L.length) return;
  musicAudio();
  const i = L.findIndex(t => t.id === music.id);
  let j;
  if (data.settings.musicShuffle && L.length > 1) { do j = Math.floor(Math.random() * L.length); while (j === i); }
  else j = i + dir;
  if (j >= L.length) { if (auto && !data.settings.musicRepeat) { music.el.currentTime = 0; music.el.pause(); music.id = null; renderMusicUi(); pushRemote(); return; } j = 0; }
  if (j < 0) j = L.length - 1;
  if (!auto && music.el && music.el.currentTime > 4 && dir < 0) { music.el.currentTime = 0; return; }   // «назад» — спершу на початок пісні
  const wasPlaying = auto || musicPlaying();
  music.id = L[j].id; music.el.src = 'svmedia://media/' + encodeURIComponent(L[j].file);
  if (wasPlaying) musicPlay(L[j].id, auto ? 600 : 400); else { renderMusicUi(); pushRemote(); }
}
function musicSetVol(v) {
  data.settings.musicVol = Math.max(0, Math.min(100, Math.round(v))); save();
  if (music.el && !music.fading) { ++music.fadeTok; music.el.volume = musicVol(); }
  renderMusicUi(); pushRemote();
}
// відео зі звуком на екрані → музика на паузу
function musicCheckDuck() {
  if (!data.settings.musicDuck || !musicPlaying() || !videoSt) return;
  const v = liveVideo();
  if (v && videoSt.file === v.file && !videoSt.paused && !videoSt.ended && !videoSt.muted && !hidden && !black) {
    musicPause(1500); music.ducked = true;
    toast('Музику призупинено — на екрані відео зі звуком');
  }
}
async function addMusicResults(results) {
  const ok = results.filter(r => !r.error && r.kind === 'audio'), bad = results.filter(r => r.error);
  for (const r of ok) data.music.push({ id: uid(), name: r.name, file: r.file, size: r.size, dur: 0, added: Date.now() });
  if (ok.length) {
    save(true); setTab('music'); renderMusicList();
    for (const t of ok.map(r => data.music.find(x => x.file === r.file))) probeDuration(t);
    toast(`Додано музики: ${ok.length}`);
  }
  if (bad.length) await ask({ title: 'Деякі файли не додано', text: bad.map(b => `${b.name}: ${b.error}`).join('\n') });
}
function probeDuration(t) {
  const a = new Audio(); a.preload = 'metadata';
  const done = () => { a.onloadedmetadata = a.onerror = null; a.removeAttribute('src'); a.load(); };
  a.onloadedmetadata = () => { if (isFinite(a.duration)) { t.dur = a.duration; delete t.bad; save(); renderMusicList(); } done(); };
  a.onerror = () => { t.bad = true; done(); renderMusicList(); };
  a.src = 'svmedia://media/' + encodeURIComponent(t.file);
}
async function deleteMusic(t) {
  if (!(await confirmAsk('Видалити з музики?', `«${t.name}» буде видалено з програми. Оригінальний файл на вашому диску не зміниться.`, 'Видалити'))) return;
  if (music.id === t.id) { if (music.el) { music.el.pause(); music.el.removeAttribute('src'); music.el.load(); } music.id = null; }
  data.music = data.music.filter(x => x.id !== t.id);
  api.deleteMedia(t.file);
  save(true); renderMusicList(); renderMusicUi(); pushRemote();
}
function renderMusicList() {
  const ul = $('musicList'); if (!ul) return;
  ul.innerHTML = '';
  if (!data.music.length) { ul.innerHTML = `<li class="empty-li">Додайте пісні для фону — перед служінням, на перерві, під час причастя.<br>MP3, M4A, WAV, OGG чи FLAC. Можна перетягнути файли просто у вікно.</li>`; return; }
  data.music.forEach((t, i) => {
    const li = document.createElement('li'); li.draggable = true;
    const cur = t.id === music.id;
    li.className = (cur ? 'active' : '') + (cur && musicPlaying() ? ' playing' : '') + (t.bad ? ' bad' : '');
    li.innerHTML = `<span class="mi">${cur && musicPlaying() ? '<span class="eq on"><i></i><i></i><i></i></span>' : icon('play')}</span><span class="t">${esc(t.name)}</span><span class="s">${t.bad ? 'не читається' : t.dur ? fmtDur(t.dur) : ''}</span><button class="icon-btn x" title="Видалити">${icon('trash')}</button>`;
    li.onclick = guard(async e => { if (e.target.closest('.x')) return deleteMusic(t); if (cur && musicPlaying()) await musicPause(); else await musicPlay(t.id); });
    li.ondragstart = e => e.dataTransfer.setData('text/x-music', String(i));
    li.ondragover = e => { if ([...e.dataTransfer.types].includes('text/x-music')) { e.preventDefault(); li.classList.add('dragover'); } };
    li.ondragleave = () => li.classList.remove('dragover');
    li.ondrop = e => {
      const from = +e.dataTransfer.getData('text/x-music'); li.classList.remove('dragover');
      if (isNaN(from) || from === i) return; e.preventDefault(); e.stopPropagation();
      const [x] = data.music.splice(from, 1); data.music.splice(i, 0, x); save(); renderMusicList();
    };
    ul.appendChild(li);
  });
}
function renderMusicTime() {
  const a = music.el, d = a && isFinite(a.duration) ? a.duration : (musicTrack() || {}).dur || 0, t = a ? a.currentTime : 0;
  if ($('plTime')) { $('plTime').textContent = fmtDur(t); $('plDur').textContent = fmtDur(d); if (!music.seeking) $('plSeek').value = d ? Math.round(t / d * 1000) : 0; }
  const mm = $('musicMini').querySelector('.tm'); if (mm) mm.textContent = d ? `${fmtDur(t)} / ${fmtDur(d)}` : '';
}
function renderMusicUi() {
  if (!data) return;
  const S = data.settings, t = musicTrack(), on = musicPlaying();
  const ico = on ? 'pause' : 'play';
  if ($('plPlay')) {
    $('plPlay').innerHTML = icon(ico) + (on ? 'Пауза' : music.el && music.el.currentTime > 0 && t ? 'Продовжити' : 'Грати');
    $('plTitle').textContent = t ? t.name : data.music.length ? 'Натисніть «Грати» або пісню в списку' : 'Нічого не грає';
    $('musicPlayer').classList.toggle('on', on);
    $('plFade').disabled = !on;
    $('plVol').value = S.musicVol; $('plVolN').textContent = S.musicVol + '%';
    $('plRepeat').classList.toggle('on', !!S.musicRepeat); $('plShuffle').classList.toggle('on', !!S.musicShuffle);
  }
  const mini = $('musicMini');
  mini.classList.toggle('hidden', !t || (!on && !(music.el && music.el.currentTime > 0)));
  mini.classList.toggle('on', on);
  $('mmPlay').innerHTML = icon(ico);
  mini.querySelector('.nm').textContent = t ? (music.ducked && !on ? 'пауза через відео · ' : '') + t.name : '';
  renderMusicTime();
  if ($('pane-music').classList.contains('active')) {
    // підсвітити поточну без повного перемальовування
    const lis = $('musicList').children;
    if (data.music.some((x, i) => { const li = lis[i]; if (!li) return false; const cur = x.id === music.id; return li.classList.contains('playing') !== (cur && on) || li.classList.contains('active') !== cur; })) renderMusicList();
  }
}
async function fillMusicSinks() {
  const sel = $('musicSink'); if (!sel) return;
  let outs = [];
  try { outs = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'audiooutput' && d.deviceId !== 'default' && d.deviceId !== 'communications'); } catch {}
  const cur = data.settings.musicSink || '';
  sel.innerHTML = `<option value="">Як у системі (стандартний)</option>` + outs.map((d, i) => `<option value="${esc(d.deviceId)}"${d.deviceId === cur ? ' selected' : ''}>${esc(d.label || 'Пристрій ' + (i + 1))}</option>`).join('');
  if (cur && !outs.some(d => d.deviceId === cur)) sel.insertAdjacentHTML('beforeend', `<option value="${esc(cur)}" selected>Вибраний раніше (зараз не підключено)</option>`);
}
function bindMusic() {
  const S = data.settings;
  $('btnAddMusic').onclick = guard(async () => addMusicResults(await api.pickMusic()));
  $('plPlay').onclick = guard(() => musicToggle());
  $('mmPlay').onclick = guard(() => musicToggle());
  $('mmName').onclick = () => setTab('music');
  $('plNext').onclick = guard(() => musicNext(1));
  $('plPrev').onclick = guard(() => musicNext(-1));
  $('plFade').onclick = guard(() => musicFadeOut());
  $('mmFade').onclick = guard(() => musicFadeOut());
  $('plVol').oninput = e => musicSetVol(+e.target.value);
  $('plSeek').oninput = () => { music.seeking = true; };
  $('plSeek').onchange = e => { music.seeking = false; const a = music.el; if (a && isFinite(a.duration)) a.currentTime = +e.target.value / 1000 * a.duration; renderMusicTime(); };
  $('plRepeat').onclick = () => { S.musicRepeat = !S.musicRepeat; save(); renderMusicUi(); };
  $('plShuffle').onclick = () => { S.musicShuffle = !S.musicShuffle; save(); renderMusicUi(); };
  $('musicDuck').checked = !!S.musicDuck; $('musicDuck').onchange = e => { S.musicDuck = e.target.checked; save(); };
  $('musicFadeSec').value = String(S.musicFadeSec); $('musicFadeSec').onchange = e => { S.musicFadeSec = +e.target.value || 4; save(); };
  $('musicSink').onchange = guard(async e => { S.musicSink = e.target.value; save(); await applyMusicSink(); toast('Вихід звуку змінено'); });
  try { navigator.mediaDevices.addEventListener('devicechange', () => fillMusicSinks()); } catch {}
  fillMusicSinks();
  renderMusicList(); renderMusicUi();
  for (const t of data.music) if (!t.dur || t.bad) probeDuration(t);
}

// ---------- Статистика ----------
// Окремий стислий журнал по днях: які пісні звучали й що читали з Біблії. Не обрізається, як історія.
const dayKey = (t = Date.now()) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
function statRecord(stats, item, v1, v2, t, title) {
  if (!item || !['song', 'bible'].includes(item.type)) return;
  const day = (stats.days[dayKey(t)] ||= { s: {}, b: {} });
  if (item.type === 'song') { if (item.id) day.s[item.id] = String(title || 'Пісня'); return; }
  if (!(item.book >= 0 && item.book < 66) || !(item.ch > 0) || !(v1 > 0)) return;
  const ch = item.book === 18 && isLxx(item.bibleId || '') ? BibleSearch.synodalPsalmToHebrew(item.ch) : item.ch;
  const k = item.book + ':' + ch, set = new Set(day.b[k] || []);
  for (let v = v1; v <= Math.max(v1, v2 || v1) && v < v1 + 60; v++) set.add(v);
  day.b[k] = [...set].sort((x, y) => x - y);
}
function seedStats(d) {
  const st = { days: {} };
  for (const h of [...d.history].reverse()) { try { statRecord(st, h.item, h.item.v1, h.item.v2, h.t, h.title); } catch {} }
  return st;
}
const fmtDay = k => { const [y, m, d] = k.split('-').map(Number); const dt = new Date(y, m - 1, d); return dt.toLocaleDateString('uk-UA', { day: 'numeric', month: 'short', ...(y !== new Date().getFullYear() ? { year: 'numeric' } : {}) }); };
function daysAgo(k) { const [y, m, d] = k.split('-').map(Number); const t0 = new Date(); t0.setHours(0, 0, 0, 0); return Math.round((t0 - new Date(y, m - 1, d)) / 864e5); }
function computeStats(period) {
  const cutoff = period ? dayKey(Date.now() - (period - 1) * 864e5) : '';
  const all = Object.keys(data.stats.days).sort();
  const keys = all.filter(k => k >= cutoff);
  const songs = new Map(), songsAll = new Map(), books = new Map(), chaps = new Map(), places = new Map();
  let verses = 0, ot = 0, nt = 0;
  const songTitle = (id, t) => (data.songs.find(s => s.id === id) || {}).title || t;
  for (const k of all) for (const [id, t] of Object.entries(data.stats.days[k].s || {})) {
    const o = songsAll.get(id) || { id, title: t, n: 0, last: '' }; o.n++; o.last = k; o.title = t; songsAll.set(id, o);
  }
  for (const k of keys) {
    const D = data.stats.days[k];
    for (const [id, t] of Object.entries(D.s || {})) { const o = songs.get(id) || { id, title: t, n: 0, last: '' }; o.n++; o.last = k; songs.set(id, o); }
    for (const [bc, vs] of Object.entries(D.b || {})) {
      const [b, c] = bc.split(':').map(Number);
      const bo = books.get(b) || { b, n: 0, v: 0, days: new Set() }; bo.days.add(k); bo.v += vs.length; books.set(b, bo);
      const co = chaps.get(bc) || { b, c, n: 0, v: 0, last: '' }; co.n++; co.v += vs.length; co.last = k; chaps.set(bc, co);
      verses += vs.length; if (b < 39) ot += vs.length; else nt += vs.length;
      // місця — суцільні шматки віршів, прочитані того дня
      for (let i = 0; i < vs.length;) {
        let j = i; while (j + 1 < vs.length && vs[j + 1] === vs[j] + 1) j++;
        const pk = `${b}:${c}:${vs[i]}:${vs[j]}`, po = places.get(pk) || { b, c, v1: vs[i], v2: vs[j], n: 0, last: '' }; po.n++; po.last = k; places.set(pk, po);
        i = j + 1;
      }
    }
  }
  for (const o of [...songs.values(), ...songsAll.values()]) o.title = songTitle(o.id, o.title);
  for (const o of books.values()) o.n = o.days.size;
  const byN = (a, b) => b.n - a.n || (b.last || '').localeCompare(a.last || '');
  const forgotten = [...songsAll.values()].filter(o => daysAgo(o.last) >= 60 && data.songs.some(s => s.id === o.id)).sort((a, b) => b.n - a.n || a.last.localeCompare(b.last));
  const usedIds = new Set(songsAll.keys());
  return {
    days: keys.filter(k => Object.keys(data.stats.days[k].s || {}).length || Object.keys(data.stats.days[k].b || {}).length).length,
    first: all[0] || '',
    songs: [...songs.values()].sort(byN), forgotten, never: data.songs.filter(s => !usedIds.has(s.id)).length,
    books: [...books.values()].sort((a, b) => b.n - a.n || b.v - a.v), chaps: [...chaps.values()].sort(byN), places: [...places.values()].sort(byN),
    verses, ot, nt
  };
}
let statsPeriod = 90;
async function openStats() {
  $('statsModal').classList.remove('hidden');
  document.querySelectorAll('#statsPeriod button').forEach(b => b.classList.toggle('on', +b.dataset.p === statsPeriod));
  await renderStats();
}
function closeStats() { $('statsModal').classList.add('hidden'); }
async function renderStats() {
  const box = $('statsBody');
  let names = [];
  try { names = (await getBible(data.settings.bibleId)).books.map(b => b.name); } catch {}
  const bn = b => names[b] || `Книга ${b + 1}`;
  const chDisp = (b, c) => toDisplayCh(b, c);
  const S = computeStats(statsPeriod);
  const bar = (n, max) => `<span class="sbar"><i style="width:${max ? Math.max(4, Math.round(n / max * 100)) : 0}%"></i></span>`;
  const per = { 30: 'за місяць', 90: 'за 3 місяці', 365: 'за рік', 0: 'за весь час' }[statsPeriod];
  if (!S.first) {
    box.innerHTML = `<div class="stats-empty">${icon('chart')}<div><b>Поки що порожньо</b><br>Статистика збирається сама: щойно ви покажете на екрані пісню чи вірш, це з’явиться тут. Ніякої окремої роботи не треба.</div></div>`;
    return;
  }
  const maxS = S.songs[0] ? S.songs[0].n : 0, maxB = S.books[0] ? S.books[0].n : 0;
  const tile = (n, l) => `<div class="tile"><b>${n}</b><span>${l}</span></div>`;
  const ref = (b, c, v1, v2) => `${bn(b)} ${chDisp(b, c)}${v1 ? ':' + v1 + (v2 && v2 !== v1 ? '–' + v2 : '') : ''}`;
  const heat = Array.from({ length: 66 }, (_, b) => { const o = S.books.find(x => x.b === b); const k = o && maxB ? Math.min(1, .18 + o.n / maxB * .82) : 0; return `<button class="hb" data-book="${b}" style="--k:${k}" title="${esc(bn(b))}${o ? ` — ${o.n} ${plural(o.n, 'день', 'дні', 'днів')}, ${o.v} ${plural(o.v, 'вірш', 'вірші', 'віршів')}` : ' — не читали'}"></button>`; });
  const otp = S.verses ? Math.round(S.ot / S.verses * 100) : 0;
  box.innerHTML = `
    <div class="tiles">${tile(S.days, plural(S.days, 'день служіння', 'дні служіння', 'днів служіння') + ' ' + per)}${tile(S.songs.length, plural(S.songs.length, 'різна пісня', 'різні пісні', 'різних пісень'))}${tile(S.chaps.length, plural(S.chaps.length, 'розділ Біблії', 'розділи Біблії', 'розділів Біблії'))}${tile(S.verses, plural(S.verses, 'вірш на екрані', 'вірші на екрані', 'віршів на екрані'))}</div>
    <div class="stats-cols">
      <section>
        <h3>${icon('music')}Пісні — найчастіше <span class="muted small">скільки днів звучала</span></h3>
        <ol class="srank">${S.songs.slice(0, 12).map(o => `<li data-song="${esc(o.id)}"><span class="t">${esc(o.title)}</span>${bar(o.n, maxS)}<span class="n">${o.n}×</span><span class="d">${fmtDay(o.last)}</span></li>`).join('') || '<li class="none">У цей період пісень не показували</li>'}</ol>
        <h3>${icon('history')}Давно не співали <span class="muted small">колись звучали, але понад 2 місяці тому</span></h3>
        <ol class="srank plain">${S.forgotten.slice(0, 8).map(o => `<li data-song="${esc(o.id)}"><span class="t">${esc(o.title)}</span><span class="n">${o.n}×</span><span class="d">${fmtDay(o.last)}</span></li>`).join('') || '<li class="none">Таких немає — усе співаєте регулярно</li>'}</ol>
        ${S.never ? `<div class="muted small sfoot">Ще ${S.never} ${plural(S.never, 'пісня', 'пісні', 'пісень')} з бібліотеки жодного разу не показувались на екрані${S.first ? ` (від ${fmtDay(S.first)})` : ''}.</div>` : ''}
      </section>
      <section>
        <h3>${icon('book')}Біблія — книги</h3>
        <div class="heat" title="Кожен квадратик — книга Біблії. Чим яскравіший — тим частіше читали. Наведіть, щоб побачити назву"><div class="hg ot">${heat.slice(0, 39).join('')}</div><div class="hg nt">${heat.slice(39).join('')}</div></div>
        <div class="muted small otl"><span class="ot">Старий Заповіт · ${otp}% віршів</span><span class="nt">Новий Заповіт · ${S.verses ? 100 - otp : 0}%</span></div>
        <ol class="srank">${S.books.slice(0, 8).map(o => `<li data-book="${o.b}"><span class="t">${esc(bn(o.b))}</span>${bar(o.n, maxB)}<span class="n">${o.n} ${plural(o.n, 'день', 'дні', 'днів')}</span></li>`).join('') || '<li class="none">У цей період Біблію не відкривали на екрані</li>'}</ol>
        <h3>${icon('bookmark')}Місця, які читали найчастіше</h3>
        <ol class="srank plain">${S.places.slice(0, 8).map(o => `<li data-place="${o.b}:${o.c}:${o.v1}:${o.v2}"><span class="t">${esc(ref(o.b, o.c, o.v1, o.v2))}</span><span class="n">${o.n}×</span><span class="d">${fmtDay(o.last)}</span></li>`).join('') || '<li class="none">—</li>'}</ol>
        <h3>${icon('list-plus')}Розділи</h3>
        <ol class="srank plain">${S.chaps.slice(0, 6).map(o => `<li data-place="${o.b}:${o.c}:0:0"><span class="t">${esc(ref(o.b, o.c))}</span><span class="n">${o.n} ${plural(o.n, 'день', 'дні', 'днів')}</span><span class="d">${fmtDay(o.last)}</span></li>`).join('') || '<li class="none">—</li>'}</ol>
      </section>
    </div>
    <div class="muted small sfoot">Клацніть пісню чи місце — і воно відкриється в перегляді. Рахується один раз на день, скільки б разів не показували. Статистика збирається від ${fmtDay(S.first)}.</div>`;
  box.querySelectorAll('[data-song]').forEach(li => li.onclick = guard(async () => { const id = li.dataset.song; if (!data.songs.some(s => s.id === id)) return toast('Цієї пісні вже немає в бібліотеці', { err: true }); closeStats(); setTab('songs'); await loadItem({ type: 'song', id }); }));
  box.querySelectorAll('[data-place]').forEach(li => li.onclick = guard(async () => {
    const [b, c, v1, v2] = li.dataset.place.split(':').map(Number);
    closeStats(); setTab('bible');
    await loadItem({ type: 'bible', bibleId: data.settings.bibleId, book: b, ch: toDisplayCh(b, c) }, v1 ? { sel: v1 - 1, selEnd: v2 - 1 } : {});
  }));
  box.querySelectorAll('[data-book]').forEach(el => el.onclick = guard(async () => {
    const b = +el.dataset.book, o = S.chaps.find(x => x.b === b);
    closeStats(); setTab('bible');
    await loadItem({ type: 'bible', bibleId: data.settings.bibleId, book: b, ch: o ? toDisplayCh(b, o.c) : 1 });
  }));
}
function bindStats() {
  $('btnStats').onclick = guard(openStats);
  $('btnStatsClose').onclick = closeStats;
  $('statsModal').addEventListener('mousedown', e => { if (e.target === $('statsModal')) closeStats(); });
  document.querySelectorAll('#statsPeriod button').forEach(b => b.onclick = guard(async () => { statsPeriod = +b.dataset.p; document.querySelectorAll('#statsPeriod button').forEach(x => x.classList.toggle('on', x === b)); await renderStats(); }));
}

// ---------- Довідка ----------
function openHelp() { $('helpOnStart').checked = !!data.settings.showHelp; $('helpModal').classList.remove('hidden'); }
function closeHelp() { data.settings.showHelp = $('helpOnStart').checked; save(); $('helpModal').classList.add('hidden'); }

// ---------- Меню налаштувань ----------
function showMenu(anchor) {
  document.querySelectorAll('.popmenu').forEach(m => m.remove());
  const m = document.createElement('div'); m.className = 'popmenu';
  const r = anchor.getBoundingClientRect();
  m.style.top = r.bottom + 6 + 'px'; m.style.right = (innerWidth - r.right) + 'px';
  const add = (ic, label, fn) => { const b = document.createElement('button'); b.innerHTML = icon(ic) + esc(label); b.onclick = guard(() => { m.remove(); fn(); }); m.appendChild(b); };
  const sep = () => m.appendChild(document.createElement('hr'));
  add('type', 'Вигляд тексту на екрані', openStyleWin);
  add('palette', 'Тема пульта та інші налаштування', () => $('styleDrawer').classList.remove('hidden'));
  sep();
  add('trash', 'Кошик (видалені пісні)', showTrash);
  add('upload', 'Імпортувати збірник VisioBible (.vbm)…', pickSongbooks);
  add('music', 'Збірники пісень…', showBooksManager);
  add('restore', 'Автоматичні резервні копії', showBackups);
  add('download', 'Зберегти копію бібліотеки у файл…', async () => { if (await api.exportLibrary(JSON.stringify({ app: 'svitylnyk', version: 2, exported: Date.now(), songs: data.songs, plans: data.plans }, null, 1))) toast('Копію збережено'); });
  add('upload', 'Додати пісні з файлу копії…', async () => {
    const txt = await api.importLibrary(); if (!txt) return;
    let o; try { o = JSON.parse(txt); } catch (e) { toast('Цей файл пошкоджений або не є копією Світильника', { err: true }); return; }
    if (!Array.isArray(o.songs)) { toast('У файлі немає пісень', { err: true }); return; }
    let n = 0;
    for (const s of o.songs) {
      if (!s || !s.title || typeof s.text !== 'string') continue;
      if (!data.songs.find(x => x.id === s.id || (normTitle(x.title) === normTitle(s.title) && x.text === s.text))) { data.songs.push({ ...s, id: data.songs.find(x => x.id === s.id) ? uid() : (s.id || uid()) }); n++; }
    }
    for (const p of o.plans || []) if (p && p.id && Array.isArray(p.items) && !data.plans.find(x => x.id === p.id)) data.plans.push(p);
    save(true); renderSongList(); renderPlans(); toast(`Додано нових пісень: ${n}`);
  });
  add('folder', 'Відкрити папку з даними', () => api.openDataFolder());
  sep();
  add('external', 'Відкрити holychords.pro', () => api.openExternal('https://holychords.pro'));
  add('help', 'Довідка', openHelp);
  document.body.appendChild(m);
  setTimeout(() => document.addEventListener('click', function off(ev) { if (!m.contains(ev.target)) { m.remove(); document.removeEventListener('click', off); } }), 0);
}
function showList(title, text, items) {
  $('listTitle').textContent = title; $('listText').textContent = text;
  const ul = $('listBody'); ul.innerHTML = '';
  if (!items.length) ul.innerHTML = '<li class="empty-li">Тут порожньо</li>';
  for (const it of items) {
    const li = document.createElement('li');
    li.innerHTML = `<span class="t">${esc(it.label)}</span><span class="s">${esc(it.sub || '')}</span>`;
    const b = document.createElement('button'); b.className = 'act'; b.textContent = it.action;
    b.onclick = guard(() => it.onClick(li));
    li.appendChild(b); ul.appendChild(li);
  }
  $('listModal').classList.remove('hidden');
}
function showTrash() {
  showList('Кошик', 'Видалені пісні зберігаються тут 90 днів.', data.trash.map(s => ({
    label: s.title, sub: new Date(s.deletedAt).toLocaleDateString('uk-UA'), action: 'Відновити',
    onClick: li => { restoreSong(s.id); li.remove(); }
  })));
}
async function showBackups() {
  const list = await api.listBackups();
  showList('Резервні копії', 'Світильник щодня сам робить копію бібліотеки (зберігає 30 днів). Відновлення додає пісні з копії, які зникли, нічого не видаляючи.', list.map(b => ({
    label: new Date(b.time).toLocaleString('uk-UA'), sub: b.file.startsWith('daily') ? 'щоденна' : 'перед великою зміною', action: 'Відновити пісні',
    onClick: async () => {
      const o = await api.restoreBackup(b.file);
      let n = 0;
      for (const s of o.songs) if (!data.songs.find(x => x.id === s.id)) { data.songs.push(s); n++; }
      for (const p of o.plans || []) if (!data.plans.find(x => x.id === p.id)) data.plans.push(p);
      save(true); renderSongList(); renderPlans();
      toast(n ? `Відновлено пісень: ${n}` : 'Усі пісні з цієї копії вже є в бібліотеці');
    }
  })));
}

// ---------- Старт ----------
function normalizeData(d) {
  if (!d || typeof d !== 'object') d = {};
  d.songs = Array.isArray(d.songs) ? d.songs.filter(s => s && typeof s === 'object') : [];
  for (const s of d.songs) { s.id ||= uid(); s.title = String(s.title || 'Без назви'); s.text = String(s.text || ''); s.author = String(s.author || ''); }
  // прибрати дублікати id
  const seen = new Set(); for (const s of d.songs) { if (seen.has(s.id)) s.id = uid(); seen.add(s.id); }
  d.plans = Array.isArray(d.plans) ? d.plans.filter(p => p && Array.isArray(p.items)) : [];
  d.pins = Array.isArray(d.pins) ? [...new Set(d.pins.filter(x => typeof x === 'string' && d.songs.some(s => s.id === x)))] : [];
  d.presentations = Array.isArray(d.presentations) ? d.presentations.filter(p => p && p.id && Array.isArray(p.pages) && p.pages.length) : [];
  for (const p of d.presentations) {
    p.inserts = Array.isArray(p.inserts) ? p.inserts.filter(x => x && x.id && x.book >= 0 && x.ch > 0 && x.v1 > 0) : [];
    p.skip = Array.isArray(p.skip) ? p.skip.filter(u => typeof u === 'string') : [];
    // 2.4: нотатки до слайдів ({ 'p3': 'текст', 'b…': 'текст' })
    p.notes = p.notes && typeof p.notes === 'object' && !Array.isArray(p.notes) ? Object.fromEntries(Object.entries(p.notes).filter(([k, v]) => typeof v === 'string' && v.trim()).map(([k, v]) => [k, v.slice(0, 4000)])) : {};
    PresOrder.ensure(p);   // 2.4: порядок слайдів (старі дані — як було: сторінки по черзі, вставки за after)
  }
  normalizeInvites(d);
  d.history = Array.isArray(d.history) ? d.history.filter(h => h && h.item && h.title) : [];
  d.trash = Array.isArray(d.trash) ? d.trash : [];
  d.texts = Array.isArray(d.texts) ? d.texts.filter(x => x && typeof x.text === 'string') : [];
  d.media = Array.isArray(d.media) ? d.media.filter(m => m && m.id && (m.kind === 'text' ? typeof m.text === 'string' : typeof m.file === 'string')) : [];
  d.settings = Object.assign({ maxLines: 0, loopInterval: 10, mediaFit: 'contain', videoAutoplay: true, cdTitle: 'Служіння почнеться через', cdEnd: '', cdMessages: '', cdEvery: 8, cdQuiet: 30, clickerGlobal: true, tab: 'songs', activePlan: null, bibleId: null, showHelp: false }, d.settings || {});
  {
    // перенесення старих налаштувань (жирний / тінь / контур були галочками)
    const old = d.settings.style || {}, mig = {};
    if (old.fontWeight == null && 'bold' in old) mig.fontWeight = old.bold === false ? 400 : 700;
    if (old.outlineWidth == null && 'outline' in old) mig.outlineWidth = old.outline ? 1 : 0;
    if (old.shadowStrength == null && 'shadow' in old) mig.shadowStrength = old.shadow === false ? 0 : 70;
    d.settings.style = Object.assign({}, SV.DEFAULT_STYLE, old, mig);
  }
  d.music = Array.isArray(d.music) ? d.music.filter(t => t && t.id && typeof t.file === 'string') : [];
  for (const k in MUSIC_DEF) if (d.settings[k] == null) d.settings[k] = MUSIC_DEF[k];
  if (!d.stats || typeof d.stats !== 'object' || !d.stats.days || typeof d.stats.days !== 'object') d.stats = seedStats(d);
  d.customFonts = Array.isArray(d.customFonts) ? d.customFonts.filter(f => f && f.name && /^font-[a-z0-9]+\.(ttf|otf|woff2?)$/.test(f.file)) : [];
  return d;
}

async function init() {
  hydrateIcons();
  let loaded = null, recovered = null;
  try { const r = await api.loadData(); loaded = r.data; recovered = r.recoveredFrom; }
  catch (e) { reportError(e); }
  const firstRun = !loaded;
  data = normalizeData(loaded);
  if (firstRun) data.songs.push({ id: uid(), ...SAMPLE_SONG, created: Date.now() });

  bibleList = await api.bibleList();
  if (!bibleList.find(b => b.id === data.settings.bibleId)) data.settings.bibleId = (bibleList.find(b => b.id.includes('uk_ohienko')) || bibleList[0]).id;
  const fillBibles = () => { updateBibleNote(); $('bibleSel').innerHTML = bibleList.map(b => `<option value="${b.id}" ${b.id === data.settings.bibleId ? 'selected' : ''}>${esc(b.name)}</option>`).join(''); };
  fillBibles();

  const on = (id, ev, fn) => { $(id)[ev] = guard(fn); };
  document.querySelectorAll('#tabs button').forEach(b => b.onclick = guard(() => setTab(b.dataset.tab)));
  on('songSearch', 'oninput', renderSongList);
  on('songSearch', 'onkeydown', e => { if (e.key === 'Enter') { const li = $('songList').querySelector('li:not(.empty-li)'); if (li) li.click(); e.target.blur(); } });
  on('btnNewSong', 'onclick', () => openEditor(null));
  on('btnImportBook', 'onclick', pickSongbooks);
  on('bookSel', 'onchange', e => { data.settings.bookFilter = e.target.value; save(); renderSongList(); });
  on('edText', 'oninput', () => { $('edText').classList.remove('invalid'); renderEdPreview(); });
  on('edTitle', 'oninput', () => $('edTitle').classList.remove('invalid'));
  on('edUrl', 'onkeydown', e => { if (e.key === 'Enter') importFromSite(); });
  on('btnEdImport', 'onclick', importFromSite);
  on('btnEdPaste', 'onclick', pasteIntoEditor);
  on('btnEdFile', 'onclick', () => $('edFile').click());
  on('edFile', 'onchange', async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; let t = await f.text(); if (t.includes('�')) t = new TextDecoder('windows-1251').decode(await f.arrayBuffer()); if (!$('edTitle').value.trim()) $('edTitle').value = f.name.replace(/\.txt$/i, ''); fillEditorFromImport({ text: SongParse.stripChords(t) }); });
  on('btnEdStrip', 'onclick', () => { $('edText').value = SongParse.stripChords($('edText').value); renderEdPreview(); });
  on('btnEdCancel', 'onclick', () => closeEditor());
  on('btnEdClose', 'onclick', () => closeEditor());
  on('btnEdSave', 'onclick', saveEditor);
  on('btnEdDelete', 'onclick', () => editingId && deleteSong(editingId));
  on('btnEdit', 'onclick', () => { if (current && current.type === 'song') openEditor(current.id); });
  on('btnAddPlan', 'onclick', addToPlan);
  on('btnAddPres', 'onclick', async () => { const paths = await api.pickPresentations(); if (paths.length) await importPresentations(paths); });
  $('clickerGlobal').checked = data.settings.clickerGlobal !== false;
  on('clickerGlobal', 'onchange', e => { data.settings.clickerGlobal = e.target.checked; save(); syncClicker(); });
  on('btnPin', 'onclick', () => { if (current && current.type === 'song') togglePin(current.id); });

  on('bibleSel', 'onchange', async e => {
    data.settings.bibleId = e.target.value; save();
    updateBibleNote();
    if (current && current.type === 'bible') await loadItem({ ...current, bibleId: data.settings.bibleId }, { sel, selEnd });
    showBooks();
  });
  on('btnBibleImport', 'onclick', async () => {
    try { const id = await api.bibleImport(); if (id) { bibleList = await api.bibleList(); data.settings.bibleId = id; fillBibles(); save(); showBooks(); toast('Переклад додано'); } }
    catch (e) { toast('Не вдалося додати переклад: ' + (e.message || e), { err: true }); }
  });
  on('btnBibleGo', 'onclick', () => smartBible($('bibleRef').value, true));
  on('bibleRef', 'onkeydown', e => { if (e.key === 'Enter') { e.preventDefault(); clearTimeout(bibleSearchTimer); smartBible(e.target.value, true); } });
  on('bibleRef', 'oninput', e => {
    clearTimeout(bibleSearchTimer);
    if (!e.target.value.trim()) { $('bibleHint').textContent = 'Можна писати своїми словами, з помилками, російською — шукаю в усіх перекладах. «Мт 5 лагідні» — шукає лише в 5-му розділі.'; showBooks(); return; }
    bibleSearchTimer = setTimeout(() => smartBible(e.target.value, false), 320);
  });
  on('bibleRef', 'onfocus', () => warmBibleSearch());
  on('chapFind', 'oninput', e => { clearTimeout(chapFindTimer); chapFindTimer = setTimeout(() => chapFind(e.target.value, false), 220); });
  on('chapFind', 'onkeydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); clearTimeout(chapFindTimer); chapFind(e.target.value, true); }
    if (e.key === 'Escape') { e.target.value = ''; chapFind(''); e.target.blur(); }
  });
  on('btnBackBooks', 'onclick', showBooks);
  on('btnBackFromSearch', 'onclick', () => { $('bibleRef').value = ''; showBooks(); });

  on('planSel', 'onchange', e => { data.settings.activePlan = e.target.value; planPos = -1; save(); renderPlans(); });
  on('btnNewPlan', 'onclick', newPlan);
  on('btnRenamePlan', 'onclick', async () => { const p = activePlan(); if (!p) return; const n = await ask({ title: 'Нова назва плану', input: p.name }); if (n) { p.name = n; save(); renderPlans(); } });
  on('btnDelPlan', 'onclick', async () => {
    const p = activePlan(); if (!p || !(await confirmAsk('Видалити план?', `План «${p.name}» буде видалено. Самі пісні залишаться в бібліотеці.`, 'Видалити'))) return;
    const idx = data.plans.indexOf(p);
    data.plans = data.plans.filter(x => x.id !== p.id); data.settings.activePlan = data.plans[0] ? data.plans[0].id : null; planPos = -1; save(true); renderPlans();
    toast('План видалено', { action: 'Скасувати', onAction: () => { data.plans.splice(idx, 0, p); data.settings.activePlan = p.id; save(true); renderPlans(); } });
  });
  on('btnPlanNext', 'onclick', () => { const p = activePlan(); if (p && planPos + 1 < p.items.length) openPlanItem(planPos + 1); });
  on('btnPlanPrev', 'onclick', () => { const p = activePlan(); if (p && planPos > 0) openPlanItem(planPos - 1); });

  on('btnAddMedia', 'onclick', pickMedia);
  on('btnAddCard', 'onclick', () => addCard(null));
  on('btnLoop', 'onclick', startLoop);
  on('loopInterval', 'onchange', e => { data.settings.loopInterval = +e.target.value; save(); if (liveSpecial('loop')) { live.slide.loop.interval = +e.target.value; live.slide.loop.startedAt = Date.now(); sendLive(); } });
  on('mediaFit', 'onchange', e => { data.settings.mediaFit = e.target.value; save(); if (current && current.type === 'media') loadItem(current, { sel, selEnd }); });
  on('videoAuto', 'onchange', e => { data.settings.videoAutoplay = e.target.checked; save(); if (current && current.type === 'media') loadItem(current, { sel, selEnd }); });
  document.querySelectorAll('.cd-quick button').forEach(b => b.onclick = guard(() => startCountdown(Date.now() + (+b.dataset.min) * 60000 + 500)));
  on('cdTime', 'onkeydown', e => { if (e.key === 'Enter') $('btnCdTime').click(); });
  on('btnCdTime', 'onclick', () => {
    const m = $('cdTime').value.trim().replace(/[.,\s-]/g, ':').match(/^(\d{1,2}):?(\d{2})$/);
    if (!m || +m[1] > 23 || +m[2] > 59) { toast('Вкажіть час так: 10:00', { err: true }); $('cdTime').focus(); return; }
    const h = +m[1], mi = +m[2]; const t = new Date(); t.setHours(h, mi, 0, 0);
    startCountdown(t.getTime());
  });
  $('mediaFit').value = data.settings.mediaFit || 'contain';
  $('videoAuto').checked = data.settings.videoAutoplay !== false;
  on('btnCdSettings', 'onclick', openCdSettings);
  on('btnCdSave', 'onclick', saveCdSettings);
  on('btnCdCancel', 'onclick', () => $('cdModal').classList.add('hidden'));
  on('btnCdClose', 'onclick', () => $('cdModal').classList.add('hidden'));
  renderCdInfo();
  bindPhotoTools();
  // старі мініатюри відео перерахувати в справжніх пропорціях
  (async () => { for (const m of data.media.filter(x => x.kind === 'video' && x.thumbV !== 2 && !x.missing)) { const t = await makeThumb(m); if (t) { m.thumb = t; save(); } } })().catch(() => {});
  on('vPlay', 'onclick', () => videoCmd('toggle'));
  on('vRestart', 'onclick', () => videoCmd('restart'));
  on('vLoop', 'onclick', () => videoCmd('loop', { value: !(videoSt && videoSt.loop) }));
  on('vMute', 'onclick', () => videoCmd('mute', { value: !(videoSt && videoSt.muted) }));
  $('vSeek').addEventListener('input', () => { seeking = true; const d = videoSt && videoSt.d; if (d) $('vTime').textContent = `${fmtDur($('vSeek').value / 1000 * d)} / ${fmtDur(d)}`; });
  $('vSeek').addEventListener('change', guard(() => { const d = videoSt && videoSt.d; if (d) videoCmd('seek', { t: $('vSeek').value / 1000 * d }); seeking = false; }));
  $('vVol').addEventListener('input', guard(() => videoCmd('volume', { value: $('vVol').value / 100 })));
  api.onVideoStatus(st => { try { videoSt = st; renderVideoBar(); musicCheckDuck(); } catch (e) { reportError(e); } });
  // відлік і слайд-шоу тікають і в мініатюрі
  setInterval(() => { try { if (live.slide && (live.slide.countdown || live.slide.loop)) renderMonitors(); } catch (e) { reportError(e); } }, 500);
  // перевірити, чи всі медіафайли на місці
  api.mediaMissing(data.media.filter(m => m.file).map(m => m.file)).then(miss => { const set = new Set(miss); data.media.forEach(m => { if (m.file) m.missing = set.has(m.file); }); renderMediaList(); }).catch(() => {});
  on('btnTextShow', 'onclick', showFreeText);
  on('freeText', 'onkeydown', e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); showFreeText(); } });
  on('btnTextClear', 'onclick', () => { $('freeText').value = ''; $('freeText').focus(); });
  on('btnTextSave', 'onclick', () => {
    const t = $('freeText').value.replace(/\r/g, '').trim();
    if (!t) { toast('Поле порожнє — нема чого зберігати', { err: true }); return; }
    if (data.texts.find(x => x.text === t)) { toast('Такий шаблон уже є'); return; }
    data.texts.unshift({ id: uid(), text: t, created: Date.now() }); save(true); renderTemplates(); toast('Шаблон збережено');
  });

  on('btnGoLive', 'onclick', () => showTarget());
  on('btnNext', 'onclick', () => step(1));
  on('btnPrev', 'onclick', () => step(-1));
  on('btnClear', 'onclick', toggleHidden);
  on('btnBlack', 'onclick', toggleBlack);

  on('tvStatus', 'onclick', e => { e.stopPropagation(); $('tvPop').classList.toggle('hidden'); });
  document.addEventListener('click', e => { if (!$('tvPop').contains(e.target) && e.target !== $('tvStatus')) $('tvPop').classList.add('hidden'); });
  on('btnOutput', 'onclick', () => { if (outputOpen) api.closeOutput(); else api.openOutput(); });
  on('btnFull', 'onclick', () => api.toggleFullscreen());
  on('displaySel', 'onchange', e => api.setDisplay(+e.target.value));
  on('btnMenu', 'onclick', e => { e.stopPropagation(); showMenu($('btnMenu')); });
  on('btnHelp', 'onclick', openHelp);
  on('btnHelpClose', 'onclick', closeHelp);
  on('btnHelpOk', 'onclick', closeHelp);
  on('btnListClose', 'onclick', () => $('listModal').classList.add('hidden'));

  // перетягування файлів .txt
  let dragDepth = 0;
  const hasFiles = e => e.dataTransfer && [...e.dataTransfer.types].includes('Files');
  document.addEventListener('dragenter', e => { if (hasFiles(e)) { dragDepth++; $('dropzone').classList.remove('hidden'); } });
  document.addEventListener('dragleave', e => { if (hasFiles(e) && --dragDepth <= 0) { dragDepth = 0; $('dropzone').classList.add('hidden'); } });
  document.addEventListener('dragover', e => { if (hasFiles(e)) e.preventDefault(); });
  document.addEventListener('drop', guard(e => { if (!hasFiles(e)) return; e.preventDefault(); dragDepth = 0; $('dropzone').classList.add('hidden'); addTextFiles(e.dataTransfer.files); }));

  // після кліку мишкою кнопка не тримає фокус — інакше Пробіл/Enter натиснули б її ще раз
  document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('button'); if (b && e.detail > 0) setTimeout(() => b.blur(), 0); }, true);
  document.addEventListener('keydown', e => { try { if (handleKey(e)) e.preventDefault(); } catch (err) { reportError(err); } });
  api.onRemoteKey(k => { try { handleKey(k, true); } catch (err) { reportError(err); } });
  api.onNotify(msg => toast(msg, { ms: 5000 }));
  addEventListener('resize', () => { clearTimeout(window._rz); window._rz = setTimeout(() => { $('monLiveInner').innerHTML = ''; $('monPrevInner').innerHTML = ''; renderMonitors(); }, 100); });

  applyUiTheme();
  applyColumns();
  bindGutters();
  bindStyle();
  bindRemote();
  bindMusic();
  bindStats();
  bindBiblePick();
  bindInvites();
  bindListen();
  renderSongList();
  renderPlans();
  setTab(['songs', 'bible', 'text', 'media', 'music', 'pres', 'plan'].includes(data.settings.tab) ? data.settings.tab : 'songs');
  renderTemplates();

  // відновлення після перезапуску пульта (вікно ефіру при цьому не гасне)
  const s = await api.getSession().catch(() => null);
  if (s && s.current) {
    live = s.live || live; hidden = !!s.hidden; black = !!s.black;
    try { await loadItem(s.current, { sel: s.sel, selEnd: s.selEnd, planPos: s.planPos }); planPos = s.planPos ?? -1; } catch (e) { reportError(e); }
    toast('Пульт відновлено — на екрані нічого не змінилось');
  } else if (data.settings.lastItem) {
    try { await loadItem(data.settings.lastItem); } catch { renderSlides(); }
  } else renderSlides();
  renderMonitors();
  sendLive();
  if (lastDisplays) renderTv(lastDisplays);
  save();

  if (recovered) ask({ title: 'Дані відновлено', text: `Основний файл бібліотеки був пошкоджений (наприклад, через раптове вимкнення комп’ютера). Світильник автоматично відновив усе з резервної копії. Пісень: ${data.songs.length}.` });
  else if (!s && (firstRun || data.settings.showHelp)) openHelp();
}

api.onDisplays(d => { try { renderTv(d); } catch (e) { reportError(e); } });
init().catch(e => { reportError(e); toast('Помилка запуску: ' + e.message, { err: true, ms: 15000 }); });

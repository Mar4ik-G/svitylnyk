// Розумний пошук у Біблії: місце, розділ + слова або просто слова цитати.
import { app, itemKey } from './state.js';
import { $, esc, layoutVariants, on } from './util.js';
import { guard } from './errors.js';
import { toast } from './dialogs.js';
import { getBible, goToRef, isLxx, showBooks, toCanonCh } from './bible.js';
import { searchBible, warmSearch } from './bible-worker.js';
import { loadItem } from './items.js';
import { renderSlides } from './slides.js';
import { goLive, renderMonitors } from './live.js';

let warm = null;
/** Завчасно підготувати пошук (вкладку «Біблія» відкрито — скоро шукатимуть). */
export function warmBibleSearch() { return warm ||= warmSearch(app.data.settings.bibleId).catch(() => { warm = null; }); }

// місця, які вже показували, — трохи вище: проповідники повторюються
function historyBoost() {
  const set = new Set();
  for (const { item: it } of app.data.history.slice(0, 1500)) {
    if (!it || it.type !== 'bible' || !it.v1) continue;
    const c = it.book === 18 && isLxx(it.bibleId) ? BibleSearch.synodalPsalmToHebrew(it.ch) : it.ch;
    for (let v = it.v1; v <= (it.v2 || it.v1) && v < it.v1 + 6; v++) set.add(`${it.book}:${c}:${v - 1}`);
  }
  return [...set];
}
// що написали: точне місце, розділ + слова, чи просто слова
export function parseBibleQuery(raw, names) {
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
export function runBibleSearch(q, scope, limit = 60) {
  return searchBible({
    variants: layoutVariants(q), display: app.data.settings.bibleId, boost: historyBoost(), limit,
    scope: scope ? { book: scope.book, chapter: toCanonCh(scope.book, scope.chapter) } : null
  });
}
let bibleSearchSeq = 0, bibleSearchTimer = null;
export async function smartBible(raw, enter) {
  const bible = await getBible(app.data.settings.bibleId);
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
  const scopeName = p.scope ? `${names[p.scope.book]} ${p.scope.chapter}` : '';
  $('bibleHint').textContent = r.changedLayout ? `Шукаю «${r.used}» (інша розкладка клавіатури)` : p.scope ? `Шукаю лише в: ${scopeName}` : `Спершу — ${bible.name}, далі інші переклади.`;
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
    li.ondblclick = guard(async () => { await openBibleResult(x); goLive(app.sel, app.selEnd); });
    box.appendChild(li);
  });
  $('bibleNav').classList.add('hidden');
  $('chapterBox').classList.add('hidden');
  $('bibleResultsBox').classList.remove('hidden');
  if (enter && r.results.length) openBibleResult(r.results[0]);
}
async function openBibleResult(x) {
  await loadItem({ type: 'bible', bibleId: app.data.settings.bibleId, book: x.b, ch: x.ch }, { sel: x.v, selEnd: x.v });
  if (!x.exists) toast('У вибраному перекладі цього вірша немає — оберіть інший переклад угорі', { err: true, ms: 5000 });
}
// пошук вірша всередині відкритого розділу
export let chapFindTimer = null, chapMatches = { key: '', set: new Set() };
// відкрили інший розділ — попередній пошук у ньому вже не потрібен
export function chapFindFor(key) {
  if (chapMatches.key === key) return;
  chapMatches = { key: '', set: new Set() };
  $('chapFind').value = ''; $('chapFind').classList.remove('nores');
}
export async function chapFind(q, enter) {
  document.querySelectorAll('#slides .slide.match').forEach(el => el.classList.remove('match'));
  chapMatches = { key: '', set: new Set() };
  if (!app.current || app.current.type !== 'bible') return;
  if (!BibleSearch.queryWords(q).words.length) { $('chapFind').classList.remove('nores'); return; }
  const r = await runBibleSearch(q, { book: app.current.book, chapter: app.current.ch }, 30);
  if ($('chapFind').value !== q) return;
  const hits = r.results.filter(x => x.ch === app.current.ch).map(x => x.v);
  $('chapFind').classList.toggle('nores', !hits.length);
  chapMatches = { key: itemKey(app.current), set: new Set(hits) };
  const els = $('slides').children;
  hits.forEach(v => els[v] && els[v].classList.add('match'));
  if (hits.length) {
    app.sel = app.selEnd = hits[0]; app.selAuto = false;
    renderSlides(); renderMonitors();
    els[hits[0]] && els[hits[0]].scrollIntoView({ block: 'center', behavior: 'smooth' });
    if (enter) { goLive(app.sel, app.selEnd); $('chapFind').blur(); }
  } else if (enter) toast('У цьому розділі не знайшов. Спробуйте інші слова.');
}
export function bindBibleSearch() {
  on('btnBibleGo', 'onclick', () => smartBible($('bibleRef').value, true));
  on('bibleRef', 'onkeydown', e => { if (e.key === 'Enter') { e.preventDefault(); clearTimeout(bibleSearchTimer); smartBible(e.target.value, true); } });
  on('bibleRef', 'oninput', e => {
    clearTimeout(bibleSearchTimer);
    if (!e.target.value.trim()) { $('bibleHint').textContent = 'Можна писати своїми словами, з помилками, російською. Спершу шукаю у вибраному перекладі, потім в інших. «Мт 5 лагідні» — шукає лише в 5-му розділі.'; showBooks(); return; }
    bibleSearchTimer = setTimeout(() => smartBible(e.target.value, false), 320);
  });
  on('bibleRef', 'onfocus', () => warmBibleSearch());
  on('chapFind', 'oninput', e => { clearTimeout(chapFindTimer); chapFindTimer = setTimeout(() => chapFind(e.target.value, false), 220); });
  on('chapFind', 'onkeydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); clearTimeout(chapFindTimer); chapFind(e.target.value, true); }
    if (e.key === 'Escape') { e.target.value = ''; chapFind(''); e.target.blur(); }
  });
}

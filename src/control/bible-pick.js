// Вікно «Місце з Біблії»: вставити вірші між слайдами презентації.
import { app, style } from './state.js';
import { $, esc, plural, uid } from './util.js';
import { guard } from './errors.js';
import { save } from './saving.js';
import { toast } from './dialogs.js';
import { bibleCache, getBible, toCanonCh } from './bible.js';
import { parseBibleQuery, runBibleSearch } from './bible-search.js';
import { loadItem } from './items.js';
import { canonFor, chFor, presInsertPos, presRefresh, SUPS } from './pres-slides.js';

// ---- вікно вибору місця ----
export const bp = { p: null, afterTok: null, editId: null, bibleId: '', book: -1, ch: 0, a: -1, z: -1, joined: false, verses: [], timer: null, results: null };
export async function openBiblePick(p, opts = {}) {
  // куди вставити: afterTok — після цього слайда ('^' — на початок, null — у кінець); after — по-старому, після сторінки №
  let afterTok = opts.afterTok !== undefined ? opts.afterTok : null;
  if (opts.afterTok === undefined && opts.after != null) {
    const n = p.pages.length, ord = PresOrder.ensure(p).filter(PresOrder.isPage);
    afterTok = opts.after <= 0 ? '^' : opts.after >= n ? null : ord[opts.after - 1];
  }
  Object.assign(bp, { p, afterTok, editId: opts.editId || null, results: null });
  const ed = opts.editId ? (p.inserts || []).find(i => i.id === opts.editId) : null;
  bp.bibleId = ed ? ed.bibleId : app.data.settings.bibleId;
  bp.joined = ed ? !!ed.joined : !!app.data.settings.presBibleJoined;
  $('bpBible').innerHTML = app.bibleList.map(b => `<option value="${b.id}" ${b.id === bp.bibleId ? 'selected' : ''}>${esc(b.name)}</option>`).join('');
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
export function closeBiblePick() { $('bpModal').classList.add('hidden'); clearTimeout(bp.timer); }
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
export function renderBp() {
  const list = $('bpList'), bibleName = (app.bibleList.find(b => b.id === bp.bibleId) || {}).name || '';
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
  SV.render($('bpPreview'), { mode: 'text', slide, style: style() }, { width: app.outRes.width, height: app.outRes.height, scaleTo: $('bpPreview') });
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
  app.data.settings.presBibleJoined = bp.joined;
  save(true);
  closeBiblePick();
  if (!(app.current && app.current.type === 'pres' && app.current.id === p.id)) await loadItem({ type: 'pres', id: p.id });
  await presRefresh(p, id);
  toast(bp.editId ? 'Місце змінено' : `Додано в презентацію: ${$('bpSel').querySelector('b') ? $('bpSel').querySelector('b').textContent : ''}`);
}
export function bindBiblePick() {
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

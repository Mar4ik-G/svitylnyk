// Пункт показу (пісня, розділ, текст, медіа, презентація) → слайди.
import { app, itemKey, textTitle } from './state.js';
import { $, esc, plural } from './util.js';
import { pushSession } from './saving.js';
import { getBible, noVerse } from './bible.js';
import { chapFindFor } from './bible-search.js';
import { renderSlides, scrollToSel } from './slides.js';
import { renderMonitors } from './live.js';
import { markOpenSong } from './songs.js';
import { renderPlans } from './plans.js';
import { renderPinned, updatePinBtn } from './pins.js';
import { mediaSlide, renderMediaList } from './media.js';
import { buildPresSlides, presSub } from './pres-slides.js';

export async function buildSlides(item) {
  if (item.type === 'song') {
    const song = app.data.songs.find(s => s.id === item.id);
    if (!song) return { title: '(пісню видалено)', slides: [] };
    return {
      title: song.title, sub: song.author,
      slides: SongParse.toSlides(song.text, app.data.settings.maxLines).map(s => ({ ...s, kind: 'song', title: song.title }))
    };
  }
  if (item.type === 'pres') {
    const p = app.data.presentations.find(x => x.id === item.id);
    if (!p) return { title: '(презентацію видалено)', slides: [] };
    return { title: p.name, sub: presSub(p), slides: await buildPresSlides(p) };
  }
  if (item.type === 'media') {
    const n = app.data.media.length;
    return { title: 'Медіа', sub: n ? `${n} ${plural(n, 'елемент', 'елементи', 'елементів')} · порядок — перетягуванням` : '', slides: app.data.media.map(mediaSlide) };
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
    slides: verses.map((t, i) => ({ label: String(i + 1), text: (t && t.trim()) || (bible.merged ? '(у цьому перекладі — разом із попереднім віршем)' : '(у цьому перекладі вірша немає)'), kind: 'bible', verse: i + 1, ref: `${book.name} ${item.ch}:${i + 1}`, missing: noVerse(t), inPrev: !!bible.merged && noVerse(t) }))
  };
}
export const isGap = s => !!s && s.kind === 'bible' && !!s.missing;
export function skipGaps(list, i, dir) { while (isGap(list[i])) i += dir; return i; }
// куди перейти з порожнього вірша: до наступного з текстом, а якщо переклад об'єднав його з попереднім — до попереднього
export function fromGap(i) {
  const back = app.slides[i].inPrev ? skipGaps(app.slides, i, -1) : -1;
  return back >= 0 ? back : skipGaps(app.slides, i, 1);
}
// вибрано порожній вірш — у перегляд ставимо той, де є текст (якщо такого немає, лишаємо як є)
export function fixSelGap() {
  if (app.sel < 0 || !isGap(app.slides[app.sel])) return;
  const k = fromGap(app.sel); if (k >= app.slides.length) return;
  app.selEnd = k < app.sel && app.selEnd === app.sel ? k : Math.max(k, app.selEnd); app.sel = k;
}
export async function loadItem(item, opts = {}) {
  const b = await buildSlides(item);
  app.current = item;
  app.slides = b.slides;
  app.currentTitle = b.title;
  $('itemTitle').innerHTML = esc(b.title) + (b.sub ? `<span class="sub">${esc(b.sub)}</span>` : '');
  $('btnAddPlan').disabled = false;
  $('btnEdit').disabled = item.type !== 'song';
  updatePinBtn(); renderPinned();
  $('btnPresBible').classList.toggle('hidden', item.type !== 'pres');
  $('chapFindBox').classList.toggle('hidden', item.type !== 'bible');
  chapFindFor(itemKey(item));
  // «ціль» — підсвічений вірш/слайд, який покаже Enter (наприклад, після «Ів 3:16»)
  const liveHere = app.live.key === itemKey(item);
  // у перегляді: заданий слайд, або наступний після того, що на екрані, або перший
  app.sel = opts.sel != null ? Math.min(opts.sel, app.slides.length - 1)
      : liveHere ? (app.live.end + 1 < app.slides.length ? app.live.end + 1 : -1)
      : (app.slides.length ? 0 : -1);
  app.selEnd = opts.selEnd != null ? Math.min(opts.selEnd, app.slides.length - 1) : app.sel;
  fixSelGap();
  app.selAuto = false;
  if (opts.planPos == null) app.planPos = -1;
  renderSlides();
  renderMonitors();
  markOpenSong();
  if ($('pane-plan').classList.contains('active')) renderPlans();
  if (item.type === 'media') renderMediaList();
  scrollToSel();
  pushSession();
}
export function clearItem() {
  app.current = null; app.slides = []; app.sel = app.selEnd = -1; app.currentTitle = '';
  $('itemTitle').textContent = ''; $('btnAddPlan').disabled = true; $('btnEdit').disabled = true; $('btnPin').classList.add('hidden'); $('btnPresBible').classList.add('hidden'); renderPinned();
  renderSlides(); renderMonitors();
}
export const SUP = { 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' };
export function composeSlide(a, z) {
  if (a < 0 || !app.slides[a]) return null;
  if (z < 0 || !app.slides[z]) z = a;
  if (a > z) [a, z] = [z, a];
  if (a === z || app.slides[a].mediaId || app.slides[a].presId) return { ...app.slides[a], media: app.slides[a].media ? { ...app.slides[a].media } : undefined };
  const part = app.slides.slice(a, z + 1).filter(s => !isGap(s));
  if (!part.length) return { ...app.slides[a] };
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

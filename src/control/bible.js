// Вкладка «Біблія»: переклади, книги, розділи, відкриття місця за посиланням.
import { app } from './state.js';
import { $, esc, layoutVariants, on } from './util.js';
import { guard, reportError } from './errors.js';
import { save } from './saving.js';
import { toast } from './dialogs.js';
import { bibleUrl } from './bible-worker.js';
import { loadItem } from './items.js';

export const bibleCache = {};

const loading = {};
/** Переклад цілком. У вікні тримаємо лише ті, які показували; шукає по всіх окремий потік. */
export async function getBible(id) {
  if (bibleCache[id]) return bibleCache[id];
  loading[id] ||= fetch(bibleUrl(id)).then(r => { if (!r.ok) throw new Error('немає файлу ' + id); return r.json(); }).finally(() => { delete loading[id]; });
  try { return bibleCache[id] = await loading[id]; }
  catch (e) { reportError(e); toast('Не вдалося відкрити цей переклад Біблії', { err: true }); throw e; }
}
function shortBook(name) {
  let s = name.replace(/^(Від|От|До|Послання до)\s+/i, '').replace(/^(\d)\s+(до|к)\s+/i, '$1 ');
  s = s.charAt(0).toUpperCase() + s.slice(1);
  return s.length > 11 ? s.slice(0, 10) + '.' : s;
}
export async function renderBooks() {
  const bible = await getBible(app.data.settings.bibleId);
  const mk = (from, to, box) => {
    box.innerHTML = '';
    for (let i = from; i < to && i < bible.books.length; i++) {
      const b = document.createElement('button');
      b.textContent = shortBook(bible.books[i].name);
      b.title = bible.books[i].name;
      if (app.current && app.current.type === 'bible' && app.current.book === i) b.className = 'active';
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
  const bible = await getBible(app.data.settings.bibleId);
  const book = bible.books[bookIdx];
  $('chapBook').textContent = book.name + ' — оберіть розділ';
  const g = $('chapGrid'); g.innerHTML = '';
  book.chapters.forEach((_, i) => {
    const b = document.createElement('button');
    b.textContent = i + 1;
    if (app.current && app.current.type === 'bible' && app.current.book === bookIdx && app.current.ch === i + 1) b.className = 'active';
    b.onclick = guard(async () => { await loadItem({ type: 'bible', bibleId: app.data.settings.bibleId, book: bookIdx, ch: i + 1 }, { sel: 0 }); showChapters(bookIdx); });
    g.appendChild(b);
  });
  $('bibleNav').classList.add('hidden');
  $('bibleResultsBox').classList.add('hidden');
  $('chapterBox').classList.remove('hidden');
}
export function showBooks() {
  $('chapterBox').classList.add('hidden');
  $('bibleResultsBox').classList.add('hidden');
  $('bibleNav').classList.remove('hidden');
  renderBooks();
}
export async function goToRef(text) {
  if (!text.trim()) { toast('Напишіть місце, наприклад: Ів 3:16', { err: true }); return false; }
  const bible = await getBible(app.data.settings.bibleId);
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
  await loadItem({ type: 'bible', bibleId: app.data.settings.bibleId, book: r.book, ch: r.chapter }, { sel: v1 - 1, selEnd: v2 - 1 });
  showChapters(r.book);
  if (!r.v1) {
    // назвали лише розділ — одразу даємо шукати вірш у ньому
    setTimeout(() => $('chapFind').focus(), 50);
    toast('Розділ відкрито. Напишіть кілька слів з вірша вгорі — знайду його', { ms: 4000 });
  } else toast('Знайдено й підсвічено. Натисніть Enter або клацніть вірш — і він з’явиться на екрані', { ms: 4000 });
  return true;
}
// Псалми з нумерацією Септуаґінти: Синодальний і переклади, які імпорт позначив numbering: 'lxx'
export const isLxx = id => { const b = app.bibleList.find(x => x.id === id); return b ? !!b.lxx : /synodal/i.test(id); };
// канонічний номер розділу (як у більшості перекладів) ↔ номер у перекладі для показу
export const toDisplayCh = (book, c) => book === 18 && isLxx(app.data.settings.bibleId) ? BibleSearch.hebrewPsalmToSynodal(c) : c;
export const toCanonCh = (book, c) => book === 18 && isLxx(app.data.settings.bibleId) ? BibleSearch.synodalPsalmToHebrew(c) : c;

const BIBLE_NOTES = {
  synodal: 'У Синодальному перекладі більшість псалмів мають номер на 1 менший: «Господь — Пастырь мой» — це Пс 22 (в Огієнка — Пс 23).',
  kulish: 'Переклад 1905 року. Слова — перекладачів, правопис осучаснено, щоб було легко читати з екрана.',
  npu: 'Сучасний переклад, лише Новий Завіт. © 2022 Biblica, Inc., ліцензія CC BY-SA 4.0 (open.bible).'
};
function updateBibleNote() {
  const id = app.data.settings.bibleId || '';
  const key = Object.keys(BIBLE_NOTES).find(k => id.includes(k));
  $('bibleNote').classList.toggle('hidden', !key);
  if (key) $('bibleNote').textContent = BIBLE_NOTES[key];
}
// Вірші, яких немає в перекладі (порожні), на екран не йдуть: беремо наступний вірш із текстом.
export const noVerse = t => !(t && t.trim()) || t.startsWith('(у джерелі');
export function fillBibles() { updateBibleNote(); $('bibleSel').innerHTML = app.bibleList.map(b => `<option value="${b.id}" ${b.id === app.data.settings.bibleId ? 'selected' : ''}>${esc(b.name)}</option>`).join(''); }
export function bindBible() {
  on('bibleSel', 'onchange', async e => {
    app.data.settings.bibleId = e.target.value; save();
    updateBibleNote();
    if (app.current && app.current.type === 'bible') await loadItem({ ...app.current, bibleId: app.data.settings.bibleId }, { sel: app.sel, selEnd: app.selEnd });
    showBooks();
  });
  on('btnBibleImport', 'onclick', async () => {
    try { const id = await api.bibleImport(); if (id) { app.bibleList = await api.bibleList(); app.data.settings.bibleId = id; fillBibles(); save(); showBooks(); toast('Переклад додано'); } }
    catch (e) { toast('Не вдалося додати переклад: ' + (e.message || e), { err: true }); }
  });
  on('btnBackBooks', 'onclick', showBooks);
  on('btnBackFromSearch', 'onclick', () => { $('bibleRef').value = ''; showBooks(); });
}

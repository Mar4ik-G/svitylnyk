// Вкладка «Пісні»: список, пошук, вибір збірника.
import { app } from './state.js';
import { $, esc, layoutVariants, on } from './util.js';
import { save } from './saving.js';
import { loadItem } from './items.js';
import { pickSongbooks } from './songbooks.js';
import { openEditor } from './song-editor.js';
import { isPinned, togglePin } from './pins.js';

const MY_SONGS = '__mine__';
export function renderBookSel() {
  const books = {};
  for (const x of app.data.songs) if (x.book) books[x.book] = (books[x.book] || 0) + 1;
  const names = Object.keys(books).sort((a, b) => a.localeCompare(b, 'uk'));
  const sel = $('bookSel');
  sel.classList.toggle('hidden', !names.length);
  if (!names.length) { app.data.settings.bookFilter = ''; return; }
  if (app.data.settings.bookFilter && app.data.settings.bookFilter !== MY_SONGS && !books[app.data.settings.bookFilter]) app.data.settings.bookFilter = '';
  const mine = app.data.songs.length - Object.values(books).reduce((a, b) => a + b, 0);
  const html = `<option value="">Усі пісні (${app.data.songs.length})</option>` + (mine ? `<option value="${MY_SONGS}">Мої пісні (${mine})</option>` : '') +
    names.map(n => `<option value="${esc(n)}">${esc(n)} (${books[n]})</option>`).join('');
  if (sel._html !== html) sel.innerHTML = sel._html = html;
  sel.value = app.data.settings.bookFilter || '';
}
const SONG_LIST_LIMIT = 400;
const byName = new Intl.Collator('uk').compare;
// малі літери кожної пісні рахуємо раз; змінили текст — рядок уже інший, і рахуємо знову
const lowered = new WeakMap();
function low(s) {
  let c = lowered.get(s);
  if (!c || c.src !== s.text || c.name !== s.title || c.who !== s.author) {
    lowered.set(s, c = { src: s.text, name: s.title, who: s.author, title: s.title.toLowerCase(), text: s.text.toLowerCase(), author: (s.author || '').toLowerCase() });
  }
  return c;
}
/** Пошук за номером, назвою, автором або словами; також якщо набрано не в тій розкладці. */
function findSongs(q, pool = app.data.songs) {
  const isNum = /^\d+$/.test(q), qs = isNum ? [q] : layoutVariants(q);
  const inTitleOrText = (s, v) => low(s).title.includes(v) || low(s).text.includes(v);
  const list = !q ? pool.slice() : pool.filter(s => (isNum && String(s.num) === q) || qs.some(v => inTitleOrText(s, v) || low(s).author.includes(v)));
  const numFirst = (a, b) => isNum ? (String(b.num) === q) - (String(a.num) === q) : 0;
  return { list, qs, isNum, numFirst, inTitleOrText };
}

export function renderSongList() {
  renderBookSel();
  const q = $('songSearch').value.trim().toLowerCase(), bf = app.data.settings.bookFilter || '';
  const { list, qs, isNum, numFirst, inTitleOrText } = findSongs(q, bf ? app.data.songs.filter(s => bf === MY_SONGS ? !s.book : s.book === bf) : undefined);
  list.sort((a, b) => numFirst(a, b) || (bf && bf !== MY_SONGS && a.num && b.num ? a.num - b.num : byName(a.title, b.title)));
  const frag = document.createDocumentFragment();
  const note = html => { const li = document.createElement('li'); li.className = 'empty-li'; li.innerHTML = html; frag.appendChild(li); };
  for (const s of list.slice(0, SONG_LIST_LIMIT)) {
    const li = document.createElement('li');
    li.dataset.id = s.id;
    let snip = '';
    if (q && !isNum) {
      const hit = qs.find(v => inTitleOrText(s, v)) || q;
      if (!low(s).title.includes(hit)) {
        const line = s.text.split('\n').find(l => l.toLowerCase().includes(hit));
        if (line) snip = `<span class="snip">${esc(line.trim())}</span>`;
      }
    }
    const lead = s.num ? `<span class="num" title="${esc(s.book || '')}, № ${s.num}">${s.num}</span>` : `<span class="ic">${icon('music')}</span>`;
    const pinned = isPinned(s.id);
    li.innerHTML = `${lead}<span class="t" style="white-space:normal">${esc(s.title)}${snip}</span><span class="s">${esc(s.author || (!bf && s.book ? s.book : ''))}</span><button class="pn${pinned ? ' on' : ''}" title="${pinned ? 'Відкріпити' : 'Закріпити (зʼявиться внизу, у «Закріплених»)'}">${icon('pin')}</button>`;
    li.title = 'Клік — відкрити, подвійний клік — редагувати';
    frag.appendChild(li);
  }
  if (list.length > SONG_LIST_LIMIT) note(`Показано ${SONG_LIST_LIMIT} з ${list.length}. Уточніть пошук — назва, слова або номер пісні.`);
  if (!list.length) note(q ? `Нічого не знайдено за «${esc(q)}».<br>Можливо, цієї пісні ще немає. Натисніть «Додати».` : 'Ще немає пісень. Натисніть «Додати» або імпортуйте збірник VisioBible кнопкою зі стрілкою.');
  $('songList').replaceChildren(frag);
  markOpenSong();
  const other = q && !isNum && !list.some(s => inTitleOrText(s, q)) && qs.find(v => v !== q && list.some(s => inTitleOrText(s, v)));
  $('songCount').textContent = `Пісень у бібліотеці: ${app.data.songs.length}` + (q || bf ? ` · показано: ${list.length}` : '') + (other ? ` · шукаю «${other}» (інша розкладка)` : '');
}
/** Підсвітити відкриту пісню — без перемальовування списку. */
export function markOpenSong() {
  const id = app.current && app.current.type === 'song' ? app.current.id : null;
  for (const li of $('songList').children) li.classList.toggle('active', !!id && li.dataset.id === id);
}
// список пісень для телефона
export function searchSongs(q, limit = 80) {
  q = String(q || '').trim().toLowerCase();
  const { list, qs, numFirst } = findSongs(q);
  const starts = s => !!q && qs.some(v => low(s).title.startsWith(v));
  return list.sort((a, b) => numFirst(a, b) || starts(b) - starts(a) || byName(a.title, b.title))
    .slice(0, limit).map(s => ({ id: s.id, title: s.title, author: s.author || '', num: s.num || '', book: s.book || '' }));
}
export function bindSongs() {
  on('songSearch', 'oninput', renderSongList);
  on('songSearch', 'onkeydown', e => { if (e.key === 'Enter') { const li = $('songList').querySelector('li:not(.empty-li)'); if (li) li.click(); e.target.blur(); } });
  // один обробник на весь список, а не на кожен із сотень рядків
  const songAt = e => { const li = e.target.closest('li[data-id]'); return li && li.dataset.id; };
  on('songList', 'onclick', e => { const id = songAt(e); if (id) return e.target.closest('.pn') ? togglePin(id) : loadItem({ type: 'song', id }); });
  on('songList', 'ondblclick', e => { const id = songAt(e); if (id) openEditor(id); });
  on('btnNewSong', 'onclick', () => openEditor(null));
  on('btnImportBook', 'onclick', pickSongbooks);
  on('bookSel', 'onchange', e => { app.data.settings.bookFilter = e.target.value; save(); renderSongList(); });
  on('btnEdit', 'onclick', () => { if (app.current && app.current.type === 'song') openEditor(app.current.id); });
}

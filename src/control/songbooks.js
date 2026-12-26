// Збірники пісень: імпорт VisioBible (.vbm), куди додавати нові пісні, об'єднання, перейменування, видалення.
// Збірник — це назва в полі book пісні; пісні без нього — «Мої пісні».
import { app, itemKey } from './state.js';
import { normTitle, plural, uid } from './util.js';
import { save } from './saving.js';
import { ask, confirmAsk, showList, toast } from './dialogs.js';
import { clearItem } from './items.js';
import { renderBookSel, renderSongList } from './songs.js';
import { renderPinned } from './pins.js';
import { renderPlans } from './plans.js';
import { setTab } from './tabs.js';

const MINE = '', OWN = '\u0001own', NEW = '\u0001new';
const nSongs = n => `${n} ${plural(n, 'пісня', 'пісні', 'пісень')}`;
const label = book => book ? `«${book}»` : '«Мої пісні»';
const inBook = book => app.data.songs.filter(x => (x.book || MINE) === book);
const sameSong = x => normTitle(x.title) + '|' + x.text;
/** Назви збірників → скільки в них пісень */
export function bookCounts() { const m = new Map(); for (const x of app.data.songs) if (x.book) m.set(x.book, (m.get(x.book) || 0) + 1); return new Map([...m].sort((a, b) => a[0].localeCompare(b[0], 'uk'))); }
/** Номер для нової пісні: у збірнику з номерами — наступний, інакше без номера. */
export function nextNum(book) { const nums = book ? inBook(book).map(x => +x.num || 0) : []; const max = Math.max(0, ...nums); return max ? max + 1 : undefined; }

/** Запитати, куди додати пісні. own — варіант «як у файлі». → назва збірника, OWN або null (скасовано) */
async function askBook({ title, text, own, exclude, ok }) {
  const books = [...bookCounts()].filter(([n]) => n !== exclude);
  const r = await ask({
    title, text, input: '',
    select: { newValue: NEW, options: [...(own ? [[OWN, own]] : []), ...books.map(([n, k]) => [n, `${n} (${k})`]), ...(exclude === MINE ? [] : [[MINE, 'Мої пісні (без збірника)']]), [NEW, 'Новий збірник…']] },
    buttons: [{ label: 'Скасувати', value: null }, { label: ok, value: '__input', primary: true }]
  });
  return r ? (r.select === NEW ? r.input : r.select) : null;
}
/** Додати пісні у збірник. Однакові (назва й текст) не дублюємо; зайняті номери продовжуємо після останнього. → скільки додано */
function addSongs(book, list, extra = {}) {
  const have = inBook(book), seen = new Set(have.map(sameSong)), fresh = [], now = Date.now();
  for (const x of list) { const k = sameSong(x); if (!seen.has(k)) { seen.add(k); fresh.push(x); } }
  const used = new Set(have.map(x => +x.num || 0).filter(Boolean)), clash = fresh.some(x => used.has(+x.num));
  let last = Math.max(0, ...used);
  for (const x of fresh) {
    const { num, ...song } = x, n = !book ? undefined : clash || (used.size && !num) ? ++last : num;
    app.data.songs.push({ id: uid(), ...song, ...(n ? { num: n } : {}), ...(book ? { book } : {}), ...extra, created: now });
  }
  return fresh.length;
}
function songsAdded(n, book) {
  app.data.settings.bookFilter = book;
  save(true); renderBookSel(); renderSongList(); setTab('songs');
  toast(n ? `Додано пісень: ${n}${book ? ` · збірник «${book}»` : ''}` : `Усі ці пісні вже є${book ? ` у збірнику «${book}»` : ''}`, { ms: 4000 });
}

function vbmSongText(song) {
  return song.parts.map(p => {
    const text = String(p.text || '').replace(/\r\n?/g, '\n').trim();
    if (!text) return '';
    const kind = String(p.kind || '').trim();
    const head = !kind ? '' : /^\d+$/.test(kind) ? `[Куплет ${kind}]` : `[${kind.replace(/[\[\]]/g, '')}]`;
    return (head ? head + '\n' : '') + text;
  }).filter(Boolean).join('\n\n');
}
export async function importSongbooks(results) {
  const books = [];
  for (const r of results) {
    if (r.error) { await ask({ title: 'Не вдалося прочитати збірник', text: `${r.file}: ${r.error}.` }); continue; }
    const name = (r.book.title || r.file.replace(/\.vbm$/i, '')).trim() || 'Збірник';
    const songs = r.book.songs.map((x, i) => ({ title: (x.title || '').trim() || `Пісня ${i + 1}`, author: [x.author, x.composer].filter(Boolean).join(', '), text: vbmSongText(x), num: i + 1 })).filter(x => x.text.trim());
    if (!songs.length) { await ask({ title: `Збірник «${name}» порожній`, text: 'У файлі немає пісень з текстом.' }); continue; }
    books.push({ name, songs, file: r.file });
  }
  if (!books.length) return;
  const total = books.reduce((n, b) => n + b.songs.length, 0), have = bookCounts();
  const to = await askBook({
    title: 'Куди додати пісні?', ok: `Додати ${total}`,
    text: books.map(b => `«${b.name}» — ${nSongs(b.songs.length)}`).join('; ') + '. Пісні, які там уже є, вдруге не додаються.',
    own: books.length > 1 ? 'Кожен файл — окремим збірником' : `${have.has(books[0].name) ? 'Збірник' : 'Новий збірник'} «${books[0].name}»`
  });
  if (to === null) return;
  let n = 0;
  for (const b of books) n += addSongs(to === OWN ? b.name : to, b.songs, { source: 'VisioBible: ' + b.file });
  songsAdded(n, to === OWN ? books[books.length - 1].name : to);
}
/** Кілька пісень із файлів .txt */
export async function importTexts(songs) {
  if (!songs.length) return;
  const to = await askBook({ title: 'Куди додати пісні?', text: `Файлів із текстом: ${songs.length}.`, ok: `Додати ${songs.length}` });
  if (to !== null) songsAdded(addSongs(to, songs), to);
}
export async function pickSongbooks() { const res = await api.pickSongbooks(); if (res && res.length) await importSongbooks(res); }

/** Перенести всі пісні збірника в інший (так само й перейменування). Плани, закріплені, історія й статистика лишаються цілими. */
export function moveBook(from, to) {
  if (from === to) return { moved: 0, same: 0, undo() {} };
  const before = app.data.songs, kept = new Map(inBook(to).map(x => [sameSong(x), x.id])), twins = new Map();   // twins: зайва копія → пісня, що лишається
  const used = new Set(inBook(to).map(x => +x.num || 0).filter(Boolean)), list = inBook(from);
  for (const x of list) if (kept.has(sameSong(x))) twins.set(x.id, kept.get(sameSong(x)));
  const rest = list.filter(x => !twins.has(x.id)).sort((a, b) => (+a.num || 1e9) - (+b.num || 1e9)), clash = rest.some(x => used.has(+x.num));
  let last = Math.max(0, ...used);
  const next = new Map(rest.map(x => {
    const { book, num, ...song } = x, n = !to ? undefined : clash || (used.size && !num) ? ++last : num;
    return [x.id, { ...song, ...(n ? { num: n } : {}), ...(to ? { book: to } : {}) }];
  }));
  app.data.songs = before.filter(x => !twins.has(x.id)).map(x => next.get(x.id) || x);
  if (twins.size) replaceSongs(twins);
  if (app.data.settings.bookFilter === from || from === MINE) app.data.settings.bookFilter = to;
  const refresh = () => { save(true); renderBookSel(); renderSongList(); renderPinned(); if (planOpen()) renderPlans(); };
  refresh();
  const undo = () => { const ids = new Set(before.map(x => x.id)); app.data.songs = [...before, ...app.data.songs.filter(x => !ids.has(x.id))]; app.data.settings.bookFilter = from; refresh(); };
  return { moved: next.size, same: twins.size, undo };
}
const planOpen = () => document.getElementById('pane-plan').classList.contains('active');
// замість зайвих копій усюди підставляємо пісню, що лишилася
function replaceSongs(ids) {
  const id = x => ids.get(x) || x, fix = it => it && it.type === 'song' && ids.has(it.id) ? { ...it, id: id(it.id) } : it;
  for (const p of app.data.plans) p.items = p.items.map(fix);
  app.data.pins = [...new Set(app.data.pins.map(id))];
  for (const h of app.data.history) h.item = fix(h.item);
  for (const d of Object.values(app.data.stats.days)) if (d.s) d.s = Object.fromEntries(Object.entries(d.s).map(([k, t]) => [id(k), t]));
  app.data.settings.lastItem = fix(app.data.settings.lastItem);
  app.current = fix(app.current);
  if (app.live.item) { const it = fix(app.live.item); if (it !== app.live.item) app.live = { ...app.live, item: it, key: itemKey(it) }; }
}

async function mergeInto(from) {
  const n = inBook(from).length;
  const to = await askBook({ title: `Куди перенести ${label(from)}?`, text: `${nSongs(n)}. Однакові пісні не дублюються. Якщо номери вже зайняті, пісні отримають наступні вільні.`, exclude: from, ok: 'Перенести' });
  if (to === null || to === from) return;
  const r = moveBook(from, to);
  toast(`Перенесено в ${label(to)}: ${r.moved}` + (r.same ? ` · однакових не додано: ${r.same}` : ''), { action: 'Скасувати', onAction: () => { r.undo(); if (!document.getElementById('listModal').classList.contains('hidden')) showBooksManager(); } });
}
async function renameBook(from) {
  const to = await ask({ title: 'Назва збірника', input: from });
  if (!to || to === from) return;
  const k = bookCounts().get(to);
  if (k && !(await confirmAsk(`Збірник «${to}» уже є`, `Об’єднати їх? У «${to}» зараз ${nSongs(k)}.`, 'Об’єднати', false))) return;
  moveBook(from, to);
  toast(k ? `Збірники об’єднано в «${to}»` : `Тепер збірник називається «${to}»`);
}
async function deleteBook(n) {
  if (!(await confirmAsk(`Видалити збірник «${n}»?`, `${nSongs(inBook(n).length)} буде прибрано з бібліотеки. Повернути їх можна через «Автоматичні резервні копії» або повторним імпортом.`, 'Видалити'))) return;
  const ids = new Set(inBook(n).map(x => x.id));
  app.data.songs = app.data.songs.filter(x => !ids.has(x.id));
  if (app.current && app.current.type === 'song' && ids.has(app.current.id)) clearItem();
  save(true); renderBookSel(); renderSongList(); toast(`Збірник «${n}» видалено`);
}
export function showBooksManager() {
  const mine = inBook(MINE).length, act = (l, fn, danger) => ({ label: l, danger, onClick: async () => { await fn(); showBooksManager(); } });
  showList('Збірники пісень', '«Перенести…» додає всі пісні збірника в інший, тож два збірники стають одним. Перед видаленням автоматично робиться резервна копія.', [
    ...(mine ? [{ label: 'Мої пісні (без збірника)', sub: nSongs(mine), actions: [act('Перенести…', () => mergeInto(MINE))] }] : []),
    ...[...bookCounts()].map(([n, k]) => ({ label: n, sub: nSongs(k), actions: [act('Перенести…', () => mergeInto(n)), act('Перейменувати', () => renameBook(n)), act('Видалити', () => deleteBook(n), true)] }))
  ]);
}

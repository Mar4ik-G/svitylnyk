// Збірники VisioBible (.vbm): імпорт і видалення.
import { app } from './state.js';
import { normTitle, uid } from './util.js';
import { save } from './saving.js';
import { ask, confirmAsk, showList, toast } from './dialogs.js';
import { clearItem } from './items.js';
import { renderBookSel, renderSongList } from './songs.js';
import { setTab } from './tabs.js';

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
  let total = 0;
  for (const r of results) {
    if (r.error) { await ask({ title: 'Не вдалося прочитати збірник', text: `${r.file}: ${r.error}.` }); continue; }
    const book = r.book;
    const name = (book.title || r.file.replace(/\.vbm$/i, '')).trim() || 'Збірник';
    const incoming = book.songs.map((x, i) => ({ title: (x.title || '').trim() || `Пісня ${i + 1}`, author: [x.author, x.composer].filter(Boolean).join(', '), text: vbmSongText(x), num: i + 1 })).filter(x => x.text.trim());
    const exists = new Set(app.data.songs.filter(x => x.book === name).map(x => normTitle(x.title) + '|' + x.text));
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
    for (const x of fresh) app.data.songs.push({ id: uid(), ...x, book: name, source: 'VisioBible: ' + r.file, created: now });
    total += fresh.length;
    app.data.settings.bookFilter = name;
  }
  if (total) { save(true); renderBookSel(); renderSongList(); setTab('songs'); toast(`Імпортовано пісень: ${total}`); }
}
export async function pickSongbooks() { const res = await api.pickSongbooks(); if (res && res.length) await importSongbooks(res); }
export function showBooksManager() {
  const books = {};
  for (const x of app.data.songs) if (x.book) books[x.book] = (books[x.book] || 0) + 1;
  showList('Збірники пісень', 'Імпортовані збірники VisioBible. Видалення прибирає всі пісні збірника; перед цим автоматично робиться резервна копія.', Object.keys(books).sort().map(n => ({
    label: n, sub: `${books[n]} пісень`, action: 'Видалити',
    onClick: async li => {
      if (!(await confirmAsk(`Видалити збірник «${n}»?`, `${books[n]} пісень буде прибрано з бібліотеки. Повернути їх можна через «Автоматичні резервні копії» або повторним імпортом.`, 'Видалити'))) return;
      const ids = new Set(app.data.songs.filter(x => x.book === n).map(x => x.id));
      app.data.songs = app.data.songs.filter(x => !ids.has(x.id));
      if (app.current && app.current.type === 'song' && ids.has(app.current.id)) clearItem();
      save(true); renderBookSel(); renderSongList(); li.remove(); toast(`Збірник «${n}» видалено`);
    }
  })));
}

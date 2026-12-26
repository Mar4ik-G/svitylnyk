// Довідка, меню «⋯», кошик і резервні копії.
import { app } from './state.js';
import { $, esc, normTitle, on, uid } from './util.js';
import { guard } from './errors.js';
import { save } from './saving.js';
import { showList, toast } from './dialogs.js';
import { renderSongList } from './songs.js';
import { pickSongbooks, showBooksManager } from './songbooks.js';
import { restoreSong } from './song-editor.js';
import { renderPlans } from './plans.js';
import { openStyleWin } from './look.js';

export function openHelp() { $('helpOnStart').checked = !!app.data.settings.showHelp; $('helpModal').classList.remove('hidden'); }
export function closeHelp() { app.data.settings.showHelp = $('helpOnStart').checked; save(); $('helpModal').classList.add('hidden'); }

export function showMenu(anchor) {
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
  add('music', 'Збірники пісень: об’єднати, перейменувати…', showBooksManager);
  add('restore', 'Автоматичні резервні копії', showBackups);
  add('download', 'Зберегти копію бібліотеки у файл…', async () => { if (await api.exportLibrary(JSON.stringify({ app: 'svitylnyk', version: 2, exported: Date.now(), songs: app.data.songs, plans: app.data.plans }, null, 1))) toast('Копію збережено'); });
  add('upload', 'Додати пісні з файлу копії…', async () => {
    const txt = await api.importLibrary(); if (!txt) return;
    let o; try { o = JSON.parse(txt); } catch (e) { toast('Цей файл пошкоджений або не є копією Світильника', { err: true }); return; }
    if (!Array.isArray(o.songs)) { toast('У файлі немає пісень', { err: true }); return; }
    let n = 0;
    for (const s of o.songs) {
      if (!s || !s.title || typeof s.text !== 'string') continue;
      if (!app.data.songs.find(x => x.id === s.id || (normTitle(x.title) === normTitle(s.title) && x.text === s.text))) { app.data.songs.push({ ...s, id: app.data.songs.find(x => x.id === s.id) ? uid() : (s.id || uid()) }); n++; }
    }
    for (const p of o.plans || []) if (p && p.id && Array.isArray(p.items) && !app.data.plans.find(x => x.id === p.id)) app.data.plans.push(p);
    save(true); renderSongList(); renderPlans(); toast(`Додано нових пісень: ${n}`);
  });
  add('folder', 'Відкрити папку з даними', () => api.openDataFolder());
  sep();
  add('external', 'Відкрити holychords.pro', () => api.openExternal('https://holychords.pro'));
  add('help', 'Довідка', openHelp);
  document.body.appendChild(m);
  setTimeout(() => document.addEventListener('click', function off(ev) { if (!m.contains(ev.target)) { m.remove(); document.removeEventListener('click', off); } }), 0);
}
function showTrash() {
  showList('Кошик', 'Видалені пісні зберігаються тут 90 днів.', app.data.trash.map(s => ({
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
      for (const s of o.songs) if (!app.data.songs.find(x => x.id === s.id)) { app.data.songs.push(s); n++; }
      for (const p of o.plans || []) if (!app.data.plans.find(x => x.id === p.id)) app.data.plans.push(p);
      save(true); renderSongList(); renderPlans();
      toast(n ? `Відновлено пісень: ${n}` : 'Усі пісні з цієї копії вже є в бібліотеці');
    }
  })));
}
export function bindHelp() {
  on('btnMenu', 'onclick', e => { e.stopPropagation(); showMenu($('btnMenu')); });
  on('btnHelp', 'onclick', openHelp);
  on('btnHelpClose', 'onclick', closeHelp);
  on('btnHelpOk', 'onclick', closeHelp);
}

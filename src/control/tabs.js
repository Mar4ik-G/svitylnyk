// Вкладки ліворуч.
import { app } from './state.js';
import { guard } from './errors.js';
import { saveLater } from './saving.js';
import { renderBooks } from './bible.js';
import { warmBibleSearch } from './bible-search.js';
import { renderPlans } from './plans.js';
import { renderAllRecent } from './history.js';
import { renderPinned } from './pins.js';
import { renderTemplates } from './texts.js';
import { renderMediaList } from './media.js';
import { renderPresList } from './pres.js';
import { fillMusicSinks, renderMusicList, renderMusicUi } from './music.js';

export function setTab(name) {
  document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('active', b.dataset.tab === name));
  document.querySelectorAll('.tabpane').forEach(p => p.classList.toggle('active', p.id === 'pane-' + name));
  app.data.settings.tab = name; saveLater();
  renderAllRecent(); renderPinned();
  if (name === 'text') renderTemplates();
  if (name === 'media') renderMediaList();
  if (name === 'music') { renderMusicList(); renderMusicUi(); fillMusicSinks(); }
  if (name === 'pres') renderPresList();
  if (name === 'bible') setTimeout(warmBibleSearch, 600);
  if (name === 'plan') renderPlans();
  if (name === 'bible') renderBooks();
}
export function bindTabs() {
  document.querySelectorAll('#tabs button').forEach(b => b.onclick = guard(() => setTab(b.dataset.tab)));
}

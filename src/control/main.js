// Запуск пульта: завантажити дані, під’єднати кнопки, відновити стан.
import { app } from './state.js';
import { uid } from './util.js';
import { reportError } from './errors.js';
import { save } from './saving.js';
import { ask, bindDialogs, toast } from './dialogs.js';
import { normalizeData, SAMPLE_SONG } from './data.js';
import { bindBible, fillBibles } from './bible.js';
import { bindBibleSearch } from './bible-search.js';
import { bindPreachers } from './preachers.js';
import { loadItem } from './items.js';
import { renderSlides } from './slides.js';
import { bindLive, renderMonitors, sendLive } from './live.js';
import { bindSongs, renderSongList } from './songs.js';
import { bindFileDrop, bindSongEditor } from './song-editor.js';
import { bindPlans, renderPlans } from './plans.js';
import { bindPins } from './pins.js';
import { bindTexts, renderTemplates } from './texts.js';
import { bindMedia } from './media.js';
import { bindVideoBar } from './video.js';
import { bindPhotoTools } from './photo-tools.js';
import { bindSpecial } from './special.js';
import { bindPres } from './pres.js';
import { bindBiblePick } from './bible-pick.js';
import { bindRemote } from './phone.js';
import { bindClicker } from './clicker.js';
import { shrinkOldBackground } from './background.js';
import { bindStyle, onStyleChange } from './look.js';
import { bindTv, renderTv } from './tv.js';
import { applyColumns, applyUiTheme, bindGutters } from './theme.js';
import { bindKeyboard } from './keyboard.js';
import { bindTabs, setTab } from './tabs.js';
import { bindMusic } from './music.js';
import { bindStats } from './stats.js';
import { bindHelp, openHelp } from './menu.js';
import { bindListen } from './listen.js';
import { bindInvites } from './invites.js';

async function init() {
  hydrateIcons();
  let loaded = null, recovered = null;
  try { const r = await api.loadData(); loaded = r.data; recovered = r.recoveredFrom; }
  catch (e) { reportError(e); }
  const firstRun = !loaded;
  app.data = normalizeData(loaded);
  if (firstRun) app.data.songs.push({ id: uid(), ...SAMPLE_SONG, created: Date.now() });

  app.bibleList = await api.bibleList();
  if (!app.bibleList.find(b => b.id === app.data.settings.bibleId)) app.data.settings.bibleId = (app.bibleList.find(b => b.id.includes('uk_ohienko')) || app.bibleList[0]).id;

  applyUiTheme(); applyColumns(); fillBibles();
  for (const bind of [bindTabs, bindSongs, bindSongEditor, bindFileDrop, bindPins, bindPlans, bindBible, bindBibleSearch, bindPreachers, bindTexts, bindMedia, bindPhotoTools, bindVideoBar, bindSpecial,
    bindPres, bindBiblePick, bindMusic, bindLive, bindClicker, bindKeyboard, bindTv, bindStyle, bindGutters, bindDialogs, bindHelp, bindStats, bindInvites, bindRemote, bindListen]) bind();
  renderSongList();
  renderPlans();
  setTab(['songs', 'bible', 'text', 'media', 'music', 'pres', 'plan'].includes(app.data.settings.tab) ? app.data.settings.tab : 'songs');
  renderTemplates();

  // відновлення після перезапуску пульта (вікно ефіру при цьому не гасне)
  const s = await api.getSession().catch(() => null);
  if (s && s.current) {
    app.live = s.live || app.live; app.hidden = !!s.hidden; app.black = !!s.black;
    try { await loadItem(s.current, { sel: s.sel, selEnd: s.selEnd, planPos: s.planPos }); app.planPos = s.planPos ?? -1; } catch (e) { reportError(e); }
    toast('Пульт відновлено — на екрані нічого не змінилось');
  } else if (app.data.settings.lastItem) {
    try { await loadItem(app.data.settings.lastItem); } catch { renderSlides(); }
  } else renderSlides();
  renderMonitors();
  sendLive();
  if (app.lastDisplays) renderTv(app.lastDisplays);
  save();
  shrinkOldBackground().then(ok => { if (ok) onStyleChange(); }).catch(reportError);

  if (recovered) ask({ title: 'Дані відновлено', text: `Основний файл бібліотеки був пошкоджений (наприклад, через раптове вимкнення комп’ютера). Світильник автоматично відновив усе з резервної копії. Пісень: ${app.data.songs.length}.` });
  else if (!s && (firstRun || app.data.settings.showHelp)) openHelp();
}

api.onDisplays(d => { try { renderTv(d); } catch (e) { reportError(e); } });
if (new URLSearchParams(location.search).has('test')) await import('./testing.js');
init().then(() => { window.__ready = true; }).catch(e => { reportError(e); toast('Помилка запуску: ' + e.message, { err: true, ms: 15000 }); });

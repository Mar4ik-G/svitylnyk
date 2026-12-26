// Клавіатура.
import { app } from './state.js';
import { $ } from './util.js';
import { reportError } from './errors.js';
import { anyModalOpen } from './dialogs.js';
import { canReorder, stepSlide } from './slides.js';
import { goLive, showTarget, toggleBlack, toggleHidden } from './live.js';
import { closeEditor, saveEditor } from './song-editor.js';
import { liveVideo, videoCmd } from './video.js';
import { closeBiblePick } from './bible-pick.js';
import { clickerStart, clickerStep } from './clicker.js';
import { closeStyleWin } from './look.js';
import { setTab } from './tabs.js';
import { musicToggle } from './music.js';
import { closeStats } from './stats.js';
import { closeHelp } from './menu.js';
import { closePreachers } from './preachers.js';

export function handleKey(e, remote) {
  // клікер: PageDown/PageUp гортають, F5 / Shift+F5 — показати. Працює й тоді, коли курсор у полі пошуку
  if ((e.key === 'PageDown' || e.key === 'PageUp' || e.key === 'F5') && !e.metaKey && !e.ctrlKey && !e.altKey) {
    const inArea = !remote && document.activeElement && document.activeElement.tagName === 'TEXTAREA';
    if (e.clicker || !inArea) { if (e.key === 'F5') clickerStart(); else clickerStep(e.key === 'PageDown' ? 1 : -1); return true; }
  }
  if (anyModalOpen()) {
    if (e.key === 'Escape') {
      if (!$('songModal').classList.contains('hidden') && $('askModal').classList.contains('hidden')) closeEditor();
      else if (!$('askModal').classList.contains('hidden')) $('askModal')._cancel && $('askModal')._cancel();
      else if (!$('helpModal').classList.contains('hidden')) closeHelp();
      else if (!$('listModal').classList.contains('hidden')) $('listModal').classList.add('hidden');
      else if (!$('cdModal').classList.contains('hidden')) $('cdModal').classList.add('hidden');
      else if (!$('styleModal').classList.contains('hidden')) closeStyleWin();
      else if (!$('statsModal').classList.contains('hidden')) closeStats();
      else if (!$('bpModal').classList.contains('hidden')) closeBiblePick();
      else if (!$('preachModal').classList.contains('hidden')) closePreachers();
      return true;
    }
    if ((e.metaKey || e.ctrlKey) && (e.key === 's' || e.code === 'KeyS') && !$('songModal').classList.contains('hidden')) { saveEditor(); return true; }
    return false;
  }
  const tag = !remote && document.activeElement ? document.activeElement.tagName : '';
  if (['INPUT', 'TEXTAREA', 'SELECT'].includes(tag)) {
    if (e.key === 'Escape') { document.activeElement.blur(); return true; }
    return false;
  }
  if (!remote && e.altKey && !e.metaKey && !e.ctrlKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'ArrowUp' || e.key === 'ArrowDown') && canReorder()) {
    stepSlide(e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 1).catch(err => console.warn(err)); return true;
  }
  if (e.metaKey || e.ctrlKey || e.altKey) return false;
  const k = e.key, c = e.code;
  if (k === ' ' && liveVideo() && !app.hidden && !app.black) { videoCmd('toggle'); return true; }
  if (k === 'ArrowRight' || k === 'ArrowDown' || k === ' ') { clickerStep(1); return true; }
  if (k === 'ArrowLeft' || k === 'ArrowUp') { clickerStep(-1); return true; }
  if (k === 'Enter') { showTarget(); return true; }
  if (k === 'Escape') {
    if (!$('styleDrawer').classList.contains('hidden')) { $('styleDrawer').classList.add('hidden'); return true; }
    if (!$('tvPop').classList.contains('hidden')) { $('tvPop').classList.add('hidden'); return true; }
    toggleHidden(); return true;
  }
  if (c === 'KeyB' || c === 'Period') { toggleBlack(); return true; }
  if (c === 'KeyM' && app.data.music.length) { musicToggle(); return true; }
  if (c === 'Slash') { setTab('songs'); $('songSearch').focus(); return true; }
  const m = c && c.match(/^(?:Digit|Numpad)([1-9])$/);
  if (m && app.current && app.current.type === 'song') { const i = +m[1] - 1; if (app.slides[i]) goLive(i, i); return true; }
  return false;
}
export function bindKeyboard() {
  // після кліку мишкою кнопка не тримає фокус — інакше Пробіл/Enter натиснули б її ще раз
  document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('button'); if (b && e.detail > 0) setTimeout(() => b.blur(), 0); }, true);
  document.addEventListener('keydown', e => { try { if (handleKey(e)) e.preventDefault(); } catch (err) { reportError(err); } });
  api.onRemoteKey(k => { try { handleKey(k, true); } catch (err) { reportError(err); } });
}

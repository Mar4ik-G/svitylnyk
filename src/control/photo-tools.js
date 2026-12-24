// Поворот, масштаб і зсув фото й відео.
import { app, mode, style } from './state.js';
import { $ } from './util.js';
import { guard } from './errors.js';
import { save } from './saving.js';
import { composeSlide } from './items.js';
import { renderSlides } from './slides.js';
import { renderMonitors } from './live.js';
import { mediaSlide, renderMediaList } from './media.js';

function toolTarget(which) {
  const sl = which === 'live' ? (mode() === 'text' ? app.live.slide : null) : composeSlide(app.sel, app.selEnd);
  if (!sl || !sl.mediaId || !sl.media) return null;
  const m = app.data.media.find(x => x.id === sl.mediaId);
  return m && m.kind !== 'text' ? m : null;
}
export const curZoom = m => m.zoom || ((app.data.settings.mediaFit === 'cover') ? SV.coverZoom(m, app.outRes.width, app.outRes.height) : 1);
export function applyMediaChange(m, persist = true) {
  const fresh = mediaSlide(m).media;
  app.slides.forEach(x => { if (x.mediaId === m.id) x.media = fresh; });
  if (app.live.slide && app.live.slide.mediaId === m.id && app.live.slide.media) {
    const keep = app.live.slide.media;
    app.live.slide.media = { ...fresh, volume: keep.volume, muted: keep.muted, loop: keep.loop, autoplay: keep.autoplay };
    api.live({ mode: mode(), slide: app.live.slide, style: style() });
  }
  renderMonitors();
  if (persist) save();
}
export function photoAction(which, act) {
  const m = toolTarget(which); if (!m) return;
  const clampZ = z => Math.max(0.2, Math.min(8, z));
  if (act === 'rotl' || act === 'rotr') { m.rot = (((m.rot || 0) + (act === 'rotr' ? 90 : 270)) % 360); m.px = 0; m.py = 0; if (m.zoom) m.zoom = 0; }
  if (act === 'zin') m.zoom = clampZ(curZoom(m) * 1.15);
  if (act === 'zout') m.zoom = clampZ(curZoom(m) / 1.15);
  if (act === 'fit') { m.zoom = 1; m.px = 0; m.py = 0; }
  if (act === 'fill') { m.zoom = SV.coverZoom(m, app.outRes.width, app.outRes.height); m.px = 0; m.py = 0; }
  if (act === 'reset') { m.rot = 0; m.zoom = 0; m.px = 0; m.py = 0; }
  applyMediaChange(m);
  if (act === 'rotl' || act === 'rotr' || act === 'reset') { if (app.current && app.current.type === 'media') renderSlides(true); renderMediaList(); }
}
export function renderPhotoTools() {
  for (const [which, id, mon] of [['prev', 'ptPrev', 'monPrev'], ['live', 'ptLive', 'monLive']]) {
    const m = toolTarget(which);
    $(id).classList.toggle('hidden', !m);
    $(mon).classList.toggle('pannable', !!m);
    $(mon).title = m ? 'Перетягніть мишкою, щоб зсунути; колесо миші — масштаб' : '';
    if (m) $(id).querySelector('.zv').textContent = Math.round(curZoom(m) * 100) + '%';
  }
}
export function bindPhotoTools() {
  for (const [which, id, mon] of [['prev', 'ptPrev', 'monPrev'], ['live', 'ptLive', 'monLive']]) {
    $(id).querySelectorAll('button').forEach(b => b.onclick = guard(() => photoAction(which, b.dataset.act)));
    const el = $(mon);
    el.addEventListener('mousedown', guard(e => {
      const m = toolTarget(which); if (!m || e.button !== 0) return;
      e.preventDefault();
      const r = el.getBoundingClientRect(), x0 = e.clientX, y0 = e.clientY, px0 = m.px || 0, py0 = m.py || 0;
      const clamp = v => Math.max(-1.5, Math.min(1.5, v));
      let raf = 0;
      const move = ev => { m.px = clamp(px0 + (ev.clientX - x0) / r.width); m.py = clamp(py0 + (ev.clientY - y0) / r.height); cancelAnimationFrame(raf); raf = requestAnimationFrame(() => applyMediaChange(m, false)); };
      const up = () => { document.removeEventListener('mousemove', move); document.removeEventListener('mouseup', up); cancelAnimationFrame(raf); applyMediaChange(m, true); };
      document.addEventListener('mousemove', move); document.addEventListener('mouseup', up);
    }));
    el.addEventListener('wheel', e => {
      const m = toolTarget(which); if (!m) return;
      e.preventDefault();
      m.zoom = Math.max(0.2, Math.min(8, curZoom(m) * (e.deltaY < 0 ? 1.08 : 1 / 1.08)));
      applyMediaChange(m, false); clearTimeout(el._zs); el._zs = setTimeout(() => save(), 400);
    }, { passive: false });
  }
}

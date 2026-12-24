// Керування відео, що на екрані.
import { app, mode, style } from './state.js';
import { $, fmtDur, on } from './util.js';
import { guard, reportError } from './errors.js';
import { toast } from './dialogs.js';
import { pushRemote } from './phone.js';
import { musicCheckDuck } from './music.js';

export let videoSt = null, seeking = false, videoErrShown = '';

export const liveVideo = () => app.live.slide && app.live.slide.media && app.live.slide.media.kind === 'video' ? app.live.slide.media : null;
export function renderVideoBar() {
  pushRemote();
  const m = liveVideo();
  $('videoBar').classList.toggle('hidden', !m);
  if (!m) return;
  const st = videoSt && videoSt.file === m.file ? videoSt : null;
  const playing = st && !st.paused && !st.ended;
  $('vPlay').innerHTML = icon(playing ? 'pause' : 'play');
  $('vPlay').title = playing ? 'Пауза (Пробіл)' : 'Пуск (Пробіл)';
  $('vTime').textContent = st ? `${fmtDur(st.t)} / ${fmtDur(st.d)}` + (st.ended ? ' · завершено' : '') : 'завантаження…';
  if (!seeking) $('vSeek').value = st && st.d ? Math.round(st.t / st.d * 1000) : 0;
  $('vMute').innerHTML = icon(st && (st.muted || st.volume === 0) ? 'mute' : 'volume');
  $('vMute').classList.toggle('on', !!(st && st.muted));
  $('vLoop').classList.toggle('on', !!(st && st.loop));
  if (st && document.activeElement !== $('vVol')) $('vVol').value = Math.round((st.volume ?? 1) * 100);
  $('vErr').classList.toggle('hidden', !(st && st.error));
  $('vErr').textContent = st && st.error ? st.error : '';
  if (st && st.error && videoErrShown !== m.file) { videoErrShown = m.file; toast(st.error + '. Спробуйте файл MP4 (H.264).', { err: true, ms: 8000 }); }
}
export function videoCmd(cmd, extra = {}) {
  const m = liveVideo(); if (!m) return;
  // запам’ятати налаштування, щоб після перезапуску вікна відео було таким самим
  if (cmd === 'loop') m.loop = !!extra.value;
  if (cmd === 'mute') m.muted = !!extra.value;
  if (cmd === 'volume') { m.volume = +extra.value; m.muted = false; }
  if (['loop', 'mute', 'volume'].includes(cmd)) api.live({ mode: mode(), slide: app.live.slide, style: style() });
  api.videoCmd({ cmd, ...extra });
}
export function bindVideoBar() {
  on('vPlay', 'onclick', () => videoCmd('toggle'));
  on('vRestart', 'onclick', () => videoCmd('restart'));
  on('vLoop', 'onclick', () => videoCmd('loop', { value: !(videoSt && videoSt.loop) }));
  on('vMute', 'onclick', () => videoCmd('mute', { value: !(videoSt && videoSt.muted) }));
  $('vSeek').addEventListener('input', () => { seeking = true; const d = videoSt && videoSt.d; if (d) $('vTime').textContent = `${fmtDur($('vSeek').value / 1000 * d)} / ${fmtDur(d)}`; });
  $('vSeek').addEventListener('change', guard(() => { const d = videoSt && videoSt.d; if (d) videoCmd('seek', { t: $('vSeek').value / 1000 * d }); seeking = false; }));
  $('vVol').addEventListener('input', guard(() => videoCmd('volume', { value: $('vVol').value / 100 })));
  api.onVideoStatus(st => { try { videoSt = st; renderVideoBar(); musicCheckDuck(); } catch (e) { reportError(e); } });
}

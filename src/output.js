// Вікно ефіру: текст/фото/відлік/слайд-шоу малює render.js, відео — тут
const out = document.getElementById('out');
const vbox = document.getElementById('vbox');
let state = { mode: 'clear', slide: null, style: {} };
let video = null, curFile = null, wasPlaying = false, lastReport = 0;

const draw = animate => SV.render(out, state, { width: innerWidth, height: innerHeight, animate, player: true });
const videoMedia = s => { const m = s && s.slide && s.slide.media; return m && m.kind === 'video' ? m : null; };

function report(force) {
  const now = Date.now();
  if (!force && now - lastReport < 250) return;
  lastReport = now;
  window.api.sendVideoStatus(video ? {
    file: curFile, t: video.currentTime || 0, d: isFinite(video.duration) ? video.duration : 0,
    paused: video.paused, ended: video.ended, volume: video.volume, muted: video.muted, loop: video.loop,
    error: video.error ? 'Не вдалося відтворити це відео (формат або кодек не підтримується)' : ''
  } : { file: null });
}
function play() { if (video) video.play().catch(e => { report(true); }); }
function destroy() {
  if (!video) return;
  try { video.pause(); video.removeAttribute('src'); video.load(); } catch {}
  video.remove(); video = null; curFile = null; wasPlaying = false;
  report(true);
}
function create(m) {
  video = document.createElement('video');
  curFile = m.file;
  video.preload = 'auto';
  video.src = m.url;
  video.loop = !!m.loop;
  video.volume = m.volume == null ? 1 : m.volume;
  video.muted = !!m.muted;
  SV.placeMedia(video, m, innerWidth, innerHeight);
  ['timeupdate', 'play', 'pause', 'ended', 'loadedmetadata', 'seeked', 'volumechange', 'error'].forEach(ev => video.addEventListener(ev, () => report(ev !== 'timeupdate')));
  if (m.autoplay) video.addEventListener('canplay', () => { if (state.mode === 'text' && videoMedia(state) && videoMedia(state).file === m.file) play(); }, { once: true });
  vbox.appendChild(video);
}
function syncVideo() {
  const m = videoMedia(state);
  if (!m) { destroy(); vbox.style.opacity = 0; return; }
  if (!video || curFile !== m.file) { destroy(); create(m); }
  else SV.placeMedia(video, m, innerWidth, innerHeight);
  const visible = state.mode === 'text';
  vbox.style.opacity = visible ? 1 : 0;
  if (!visible) { if (!video.paused) { wasPlaying = true; video.pause(); } }
  else if (wasPlaying) { wasPlaying = false; play(); }
}

// Повільний показ записуємо в журнал: за ним видно, чи встигає цей комп'ютер
let slowLogged = 0;
function watchSpeed() {
  const t = performance.now();
  requestAnimationFrame(() => requestAnimationFrame(() => {
    const ms = Math.round(performance.now() - t);
    if (ms > 250 && Date.now() - slowLogged > 60000) { slowLogged = Date.now(); window.api.log(`Повільний показ: ${ms} мс, фон: ${state.style && state.style.bgImage ? 'фото' : 'колір'}, екран ${innerWidth}×${innerHeight}`); }
  }));
}
window.api.onRender(s => { state = s; draw(true); syncVideo(); tick(); watchSpeed(); });
window.api.onVideoCmd(c => {
  if (!video || !c) return;
  switch (c.cmd) {
    case 'play': play(); break;
    case 'pause': video.pause(); break;
    case 'toggle': if (video.paused) play(); else video.pause(); break;
    case 'restart': video.currentTime = 0; play(); break;
    case 'seek': if (isFinite(c.t)) video.currentTime = Math.max(0, Math.min(c.t, video.duration || c.t)); break;
    case 'volume': video.volume = Math.max(0, Math.min(1, +c.value)); if (video.volume > 0) video.muted = false; break;
    case 'mute': video.muted = !!c.value; break;
    case 'loop': video.loop = !!c.value; break;
    case 'restore': {
      const go = () => { if (isFinite(c.t)) video.currentTime = c.t; if (c.playing && state.mode === 'text') play(); };
      if (video.readyState >= 1) go(); else video.addEventListener('loadedmetadata', go, { once: true });
      break;
    }
  }
  report(true);
});
// відлік і слайд-шоу оновлюються самі, навіть якщо пульт зайнятий; решту часу таймера немає — екран не витрачає нічого
let ticking = null;
function tick() {
  const moving = !!(state.slide && (state.slide.countdown || state.slide.loop));
  if (moving === !!ticking) return;
  clearInterval(ticking);
  ticking = moving ? setInterval(() => draw(true), 250) : null;
}
addEventListener('resize', () => { draw(false); const m = videoMedia(state); if (video && m) SV.placeMedia(video, m, innerWidth, innerHeight); });
// керування клавішами навіть коли фокус на вікні ефіру
addEventListener('keydown', e => { window.api.sendKey({ key: e.key, code: e.code }); e.preventDefault(); });
draw(false);

// Фонова музика.
import { app } from './state.js';
import { $, esc, fmtDur, uid } from './util.js';
import { guard } from './errors.js';
import { save } from './saving.js';
import { ask, confirmAsk, toast } from './dialogs.js';
import { liveVideo, videoSt } from './video.js';
import { pushRemote } from './phone.js';
import { setTab } from './tabs.js';

// Грає з цього комп'ютера (в колонки чи мікшер), а не на телевізорі. Плавно вмикається й згасає.
export const music = { el: null, id: null, fadeTok: 0, fading: false, ducked: false, lastUi: 0, order: [] };
export const MUSIC_DEF = { musicVol: 60, musicRepeat: true, musicShuffle: false, musicDuck: true, musicFadeSec: 4, musicSink: '' };
export const musicTrack = id => app.data.music.find(t => t.id === (id || music.id));
export const musicPlaying = () => !!(music.el && !music.el.paused && !music.fading);
export const musicVol = () => Math.max(0, Math.min(1, (+app.data.settings.musicVol || 0) / 100)) ** 1.6;   // на слух рівномірніше
function musicAudio() {
  if (music.el) return music.el;
  const a = music.el = new Audio();
  a.preload = 'auto';
  a.addEventListener('ended', () => musicNext(1, true));
  a.addEventListener('play', () => renderMusicUi());
  a.addEventListener('pause', () => renderMusicUi());
  a.addEventListener('loadedmetadata', () => { const t = musicTrack(); if (t && isFinite(a.duration) && Math.abs((t.dur || 0) - a.duration) > 1) { t.dur = a.duration; save(); renderMusicList(); } renderMusicUi(); });
  a.addEventListener('timeupdate', () => { const n = performance.now(); if (n - music.lastUi > 400) { music.lastUi = n; renderMusicTime(); } });
  a.addEventListener('error', () => {
    const t = musicTrack(); if (!t) return;
    toast(`Не вдалося відтворити «${t.name}». Пропускаю.`, { err: true });
    if (app.data.music.length > 1 && !music.errLoop) { music.errLoop = true; setTimeout(() => { musicNext(1, true); music.errLoop = false; }, 600); }
  });
  applyMusicSink();
  return a;
}
async function applyMusicSink() {
  const a = music.el; if (!a || typeof a.setSinkId !== 'function') return;
  try { await a.setSinkId(app.data.settings.musicSink || ''); }
  catch (e) { console.warn('sink', e); if (app.data.settings.musicSink) { toast('Вибраний вихід звуку недоступний — граю через стандартний', { err: true }); app.data.settings.musicSink = ''; save(); try { await a.setSinkId(''); } catch {} } }
}
// плавна зміна гучності; повертає проміс, що виконується в кінці
function musicFadeTo(target, ms) {
  const a = musicAudio(), tok = ++music.fadeTok, from = a.volume, t0 = performance.now();
  return new Promise(res => {
    if (ms <= 0) { a.volume = target; return res(true); }
    const step = () => {
      if (tok !== music.fadeTok) return res(false);
      const k = Math.min(1, (performance.now() - t0) / ms);
      a.volume = Math.max(0, Math.min(1, from + (target - from) * (k * k * (3 - 2 * k))));
      if (k < 1) setTimeout(step, 30); else res(true);
    };
    step();
  });
}
export async function musicPlay(id, fadeMs = 1200) {
  if (!app.data.music.length) { toast('Спершу додайте музику — кнопка «Додати музику» або перетягніть файли у вікно', { err: true }); setTab('music'); return; }
  const a = musicAudio();
  if (id && id !== music.id || !music.id || !musicTrack()) {
    const t = musicTrack(id) || app.data.music[0];
    music.id = t.id;
    a.src = 'svmedia://media/' + encodeURIComponent(t.file);
  }
  music.fading = false; music.ducked = false;
  a.volume = 0;
  try { await a.play(); } catch (e) { if (e.name !== 'AbortError') { toast('Не вдалося ввімкнути музику: ' + e.message, { err: true }); } return; }
  renderMusicUi(); pushRemote();
  await musicFadeTo(musicVol(), fadeMs);
}
async function musicPause(fadeMs = 700) {
  const a = music.el; if (!a || a.paused) return;
  music.fading = true; renderMusicUi();
  const done = await musicFadeTo(0, fadeMs);
  if (!done) return;                       // посеред згасання натиснули «грати»
  a.pause(); music.fading = false; a.volume = musicVol();
  renderMusicUi(); pushRemote();
}
export function musicToggle() { if (musicPlaying()) musicPause(); else musicPlay(); }
export function musicFadeOut() { if (musicPlaying()) { toast(`Музика плавно згасає (${app.data.settings.musicFadeSec} с)`); musicPause(app.data.settings.musicFadeSec * 1000); } }
export function musicNext(dir = 1, auto = false) {
  const L = app.data.music; if (!L.length) return;
  musicAudio();
  const i = L.findIndex(t => t.id === music.id);
  let j;
  if (app.data.settings.musicShuffle && L.length > 1) { do j = Math.floor(Math.random() * L.length); while (j === i); }
  else j = i + dir;
  if (j >= L.length) { if (auto && !app.data.settings.musicRepeat) { music.el.currentTime = 0; music.el.pause(); music.id = null; renderMusicUi(); pushRemote(); return; } j = 0; }
  if (j < 0) j = L.length - 1;
  if (!auto && music.el && music.el.currentTime > 4 && dir < 0) { music.el.currentTime = 0; return; }   // «назад» — спершу на початок пісні
  const wasPlaying = auto || musicPlaying();
  music.id = L[j].id; music.el.src = 'svmedia://media/' + encodeURIComponent(L[j].file);
  if (wasPlaying) musicPlay(L[j].id, auto ? 600 : 400); else { renderMusicUi(); pushRemote(); }
}
export function musicSetVol(v) {
  app.data.settings.musicVol = Math.max(0, Math.min(100, Math.round(v))); save();
  if (music.el && !music.fading) { ++music.fadeTok; music.el.volume = musicVol(); }
  renderMusicUi(); pushRemote();
}
// відео зі звуком на екрані → музика на паузу
export function musicCheckDuck() {
  if (!app.data.settings.musicDuck || !musicPlaying() || !videoSt) return;
  const v = liveVideo();
  if (v && videoSt.file === v.file && !videoSt.paused && !videoSt.ended && !videoSt.muted && !app.hidden && !app.black) {
    musicPause(1500); music.ducked = true;
    toast('Музику призупинено — на екрані відео зі звуком');
  }
}
export async function addMusicResults(results) {
  const ok = results.filter(r => !r.error && r.kind === 'audio'), bad = results.filter(r => r.error);
  for (const r of ok) app.data.music.push({ id: uid(), name: r.name, file: r.file, size: r.size, dur: 0, added: Date.now() });
  if (ok.length) {
    save(true); setTab('music'); renderMusicList();
    for (const t of ok.map(r => app.data.music.find(x => x.file === r.file))) probeDuration(t);
    toast(`Додано музики: ${ok.length}`);
  }
  if (bad.length) await ask({ title: 'Деякі файли не додано', text: bad.map(b => `${b.name}: ${b.error}`).join('\n') });
}
function probeDuration(t) {
  const a = new Audio(); a.preload = 'metadata';
  const done = () => { a.onloadedmetadata = a.onerror = null; a.removeAttribute('src'); a.load(); };
  a.onloadedmetadata = () => { if (isFinite(a.duration)) { t.dur = a.duration; delete t.bad; save(); renderMusicList(); } done(); };
  a.onerror = () => { t.bad = true; done(); renderMusicList(); };
  a.src = 'svmedia://media/' + encodeURIComponent(t.file);
}
export async function deleteMusic(t) {
  if (!(await confirmAsk('Видалити з музики?', `«${t.name}» буде видалено з програми. Оригінальний файл на вашому диску не зміниться.`, 'Видалити'))) return;
  if (music.id === t.id) { if (music.el) { music.el.pause(); music.el.removeAttribute('src'); music.el.load(); } music.id = null; }
  app.data.music = app.data.music.filter(x => x.id !== t.id);
  api.deleteMedia(t.file);
  save(true); renderMusicList(); renderMusicUi(); pushRemote();
}
export function renderMusicList() {
  const ul = $('musicList'); if (!ul) return;
  ul.innerHTML = '';
  if (!app.data.music.length) { ul.innerHTML = `<li class="empty-li">Додайте пісні для фону — перед служінням, на перерві, під час причастя.<br>MP3, M4A, WAV, OGG чи FLAC. Можна перетягнути файли просто у вікно.</li>`; return; }
  app.data.music.forEach((t, i) => {
    const li = document.createElement('li'); li.draggable = true;
    const cur = t.id === music.id;
    li.className = (cur ? 'active' : '') + (cur && musicPlaying() ? ' playing' : '') + (t.bad ? ' bad' : '');
    li.innerHTML = `<span class="mi">${cur && musicPlaying() ? '<span class="eq on"><i></i><i></i><i></i></span>' : icon('play')}</span><span class="t">${esc(t.name)}</span><span class="s">${t.bad ? 'не читається' : t.dur ? fmtDur(t.dur) : ''}</span><button class="icon-btn x" title="Видалити">${icon('trash')}</button>`;
    li.onclick = guard(async e => { if (e.target.closest('.x')) return deleteMusic(t); if (cur && musicPlaying()) await musicPause(); else await musicPlay(t.id); });
    li.ondragstart = e => e.dataTransfer.setData('text/x-music', String(i));
    li.ondragover = e => { if ([...e.dataTransfer.types].includes('text/x-music')) { e.preventDefault(); li.classList.add('dragover'); } };
    li.ondragleave = () => li.classList.remove('dragover');
    li.ondrop = e => {
      const from = +e.dataTransfer.getData('text/x-music'); li.classList.remove('dragover');
      if (isNaN(from) || from === i) return; e.preventDefault(); e.stopPropagation();
      const [x] = app.data.music.splice(from, 1); app.data.music.splice(i, 0, x); save(); renderMusicList();
    };
    ul.appendChild(li);
  });
}
function renderMusicTime() {
  const a = music.el, d = a && isFinite(a.duration) ? a.duration : (musicTrack() || {}).dur || 0, t = a ? a.currentTime : 0;
  if ($('plTime')) { $('plTime').textContent = fmtDur(t); $('plDur').textContent = fmtDur(d); if (!music.seeking) $('plSeek').value = d ? Math.round(t / d * 1000) : 0; }
  const mm = $('musicMini').querySelector('.tm'); if (mm) mm.textContent = d ? `${fmtDur(t)} / ${fmtDur(d)}` : '';
}
export function renderMusicUi() {
  if (!app.data) return;
  const S = app.data.settings, t = musicTrack(), on = musicPlaying();
  const ico = on ? 'pause' : 'play';
  if ($('plPlay')) {
    $('plPlay').innerHTML = icon(ico) + (on ? 'Пауза' : music.el && music.el.currentTime > 0 && t ? 'Продовжити' : 'Грати');
    $('plTitle').textContent = t ? t.name : app.data.music.length ? 'Натисніть «Грати» або пісню в списку' : 'Нічого не грає';
    $('musicPlayer').classList.toggle('on', on);
    $('plFade').disabled = !on;
    $('plVol').value = S.musicVol; $('plVolN').textContent = S.musicVol + '%';
    $('plRepeat').classList.toggle('on', !!S.musicRepeat); $('plShuffle').classList.toggle('on', !!S.musicShuffle);
  }
  const mini = $('musicMini');
  mini.classList.toggle('hidden', !t || (!on && !(music.el && music.el.currentTime > 0)));
  mini.classList.toggle('on', on);
  $('mmPlay').innerHTML = icon(ico);
  mini.querySelector('.nm').textContent = t ? (music.ducked && !on ? 'пауза через відео · ' : '') + t.name : '';
  renderMusicTime();
  if ($('pane-music').classList.contains('active')) {
    // підсвітити поточну без повного перемальовування
    const lis = $('musicList').children;
    if (app.data.music.some((x, i) => { const li = lis[i]; if (!li) return false; const cur = x.id === music.id; return li.classList.contains('playing') !== (cur && on) || li.classList.contains('active') !== cur; })) renderMusicList();
  }
}
export async function fillMusicSinks() {
  const sel = $('musicSink'); if (!sel) return;
  let outs = [];
  try { outs = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'audiooutput' && d.deviceId !== 'default' && d.deviceId !== 'communications'); } catch {}
  const cur = app.data.settings.musicSink || '';
  sel.innerHTML = `<option value="">Як у системі (стандартний)</option>` + outs.map((d, i) => `<option value="${esc(d.deviceId)}"${d.deviceId === cur ? ' selected' : ''}>${esc(d.label || 'Пристрій ' + (i + 1))}</option>`).join('');
  if (cur && !outs.some(d => d.deviceId === cur)) sel.insertAdjacentHTML('beforeend', `<option value="${esc(cur)}" selected>Вибраний раніше (зараз не підключено)</option>`);
}
export function bindMusic() {
  const S = app.data.settings;
  $('btnAddMusic').onclick = guard(async () => addMusicResults(await api.pickMusic()));
  $('plPlay').onclick = guard(() => musicToggle());
  $('mmPlay').onclick = guard(() => musicToggle());
  $('mmName').onclick = () => setTab('music');
  $('plNext').onclick = guard(() => musicNext(1));
  $('plPrev').onclick = guard(() => musicNext(-1));
  $('plFade').onclick = guard(() => musicFadeOut());
  $('mmFade').onclick = guard(() => musicFadeOut());
  $('plVol').oninput = e => musicSetVol(+e.target.value);
  $('plSeek').oninput = () => { music.seeking = true; };
  $('plSeek').onchange = e => { music.seeking = false; const a = music.el; if (a && isFinite(a.duration)) a.currentTime = +e.target.value / 1000 * a.duration; renderMusicTime(); };
  $('plRepeat').onclick = () => { S.musicRepeat = !S.musicRepeat; save(); renderMusicUi(); };
  $('plShuffle').onclick = () => { S.musicShuffle = !S.musicShuffle; save(); renderMusicUi(); };
  $('musicDuck').checked = !!S.musicDuck; $('musicDuck').onchange = e => { S.musicDuck = e.target.checked; save(); };
  $('musicFadeSec').value = String(S.musicFadeSec); $('musicFadeSec').onchange = e => { S.musicFadeSec = +e.target.value || 4; save(); };
  $('musicSink').onchange = guard(async e => { S.musicSink = e.target.value; save(); await applyMusicSink(); toast('Вихід звуку змінено'); });
  try { navigator.mediaDevices.addEventListener('devicechange', () => fillMusicSinks()); } catch {}
  fillMusicSinks();
  renderMusicList(); renderMusicUi();
  for (const t of app.data.music) if (!t.dur || t.bad) probeDuration(t);
}

// Слайд-шоу оголошень і зворотний відлік.
import { app } from './state.js';
import { $, on, plural } from './util.js';
import { guard, reportError } from './errors.js';
import { save } from './saving.js';
import { toast } from './dialogs.js';
import { renderSlides } from './slides.js';
import { renderMonitors, sendLive } from './live.js';
import { mediaUrl } from './media.js';

export const loopItems = () => app.data.media.filter(m => m.loop && !m.missing && (m.kind === 'image' || m.kind === 'text')).map(m => m.kind === 'text' ? { kind: 'text', text: m.text } : { kind: 'image', url: mediaUrl(m) });
export const liveSpecial = k => app.live.slide && app.live.slide[k];
export function renderLoopBox() {
  const n = loopItems().length;
  $('loopInfo').textContent = n ? `У слайд-шоу: ${n} (позначені значком у списку)` : 'Позначте фото чи оголошення значком праворуч у списку, щоб вони показувались по колу.';
  const running = liveSpecial('loop');
  $('btnLoop').innerHTML = running ? icon('square') + 'Зупинити' : icon('play') + 'Запустити';
  $('btnLoop').className = running ? 'danger grow' : 'primary grow';
  $('btnLoop').disabled = !running && !n;
  $('loopInterval').value = String(app.data.settings.loopInterval || 10);
}
function showSpecial(slide, label) {
  app.live = { key: 'special:' + slide.kind, index: 0, end: 0, slide, label, item: null };
  app.hidden = false; app.black = false;
  sendLive(); renderSlides(); renderLoopBox();
}
export function stopSpecial() {
  app.live = { key: null, index: -1, end: -1, slide: null, label: '', item: null };
  sendLive(); renderSlides(); renderLoopBox();
}
export function startLoop() {
  if (liveSpecial('loop')) return stopSpecial();
  const items = loopItems();
  if (!items.length) { toast('Спершу позначте фото чи оголошення для слайд-шоу', { err: true }); return; }
  showSpecial({ kind: 'loop', label: 'Слайд-шоу', loop: { items, interval: +app.data.settings.loopInterval || 10, startedAt: Date.now(), fit: app.data.settings.mediaFit || 'contain' } }, 'Слайд-шоу');
}
export function loopStep(dir) {
  const L = app.live.slide.loop, n = L.items.length;
  const idx = (SV.loopIndex(L) + dir + n) % n;
  L.startedAt = Date.now() - idx * L.interval * 1000 - 1;
  sendLive();
}
function cdConfig() {
  const S = app.data.settings;
  return { title: S.cdTitle || '', endText: S.cdEnd || '', messages: (S.cdMessages || '').split('\n').map(x => x.trim()).filter(Boolean), msgEvery: +S.cdEvery || 8, quiet: +S.cdQuiet || 0 };
}
export function startCountdown(target) {
  if (target <= Date.now()) { toast('Цей час уже минув', { err: true }); return; }
  showSpecial({ kind: 'countdown', label: 'Відлік', countdown: { target, started: Date.now(), ...cdConfig() } }, 'Відлік');
}
function renderCdInfo() {
  const c = cdConfig();
  const parts = [c.title ? `«${c.title}»` : 'без тексту над таймером'];
  if (c.messages.length) parts.push(`${c.messages.length} ${plural(c.messages.length, 'повідомлення', 'повідомлення', 'повідомлень')}`);
  if (c.quiet) parts.push(`останні ${c.quiet} с — лише таймер`);
  $('cdInfo').textContent = parts.join(' · ');
}
export function openCdSettings() {
  const S = app.data.settings;
  $('cdTitle').value = S.cdTitle || ''; $('cdMsgs').value = S.cdMessages || ''; $('cdEnd').value = S.cdEnd || '';
  $('cdEvery').value = String(S.cdEvery || 8); $('cdQuiet').value = String(S.cdQuiet ?? 30);
  $('cdModal').classList.remove('hidden');
  setTimeout(() => $('cdTitle').focus());
}
export function saveCdSettings() {
  const S = app.data.settings;
  S.cdTitle = $('cdTitle').value.trim(); S.cdMessages = $('cdMsgs').value.replace(/\r/g, '').trim(); S.cdEnd = $('cdEnd').value.trim();
  S.cdEvery = +$('cdEvery').value; S.cdQuiet = +$('cdQuiet').value;
  save(); renderCdInfo(); $('cdModal').classList.add('hidden');
  // якщо відлік уже йде — оновити його на екрані
  if (liveSpecial('countdown')) { Object.assign(app.live.slide.countdown, cdConfig()); sendLive(); }
  toast('Налаштування відліку збережено');
}
export function bindSpecial() {
  on('btnLoop', 'onclick', startLoop);
  on('loopInterval', 'onchange', e => { app.data.settings.loopInterval = +e.target.value; save(); if (liveSpecial('loop')) { app.live.slide.loop.interval = +e.target.value; app.live.slide.loop.startedAt = Date.now(); sendLive(); } });
  document.querySelectorAll('.cd-quick button').forEach(b => b.onclick = guard(() => startCountdown(Date.now() + (+b.dataset.min) * 60000 + 500)));
  on('cdTime', 'onkeydown', e => { if (e.key === 'Enter') $('btnCdTime').click(); });
  on('btnCdTime', 'onclick', () => {
    const m = $('cdTime').value.trim().replace(/[.,\s-]/g, ':').match(/^(\d{1,2}):?(\d{2})$/);
    if (!m || +m[1] > 23 || +m[2] > 59) { toast('Вкажіть час так: 10:00', { err: true }); $('cdTime').focus(); return; }
    const h = +m[1], mi = +m[2]; const t = new Date(); t.setHours(h, mi, 0, 0);
    startCountdown(t.getTime());
  });
  on('btnCdSettings', 'onclick', openCdSettings);
  on('btnCdSave', 'onclick', saveCdSettings);
  on('btnCdCancel', 'onclick', () => $('cdModal').classList.add('hidden'));
  on('btnCdClose', 'onclick', () => $('cdModal').classList.add('hidden'));
  renderCdInfo();
  // відлік і слайд-шоу тікають і в мініатюрі
  setInterval(() => { try { if (app.live.slide && (app.live.slide.countdown || app.live.slide.loop)) renderMonitors(); } catch (e) { reportError(e); } }, 500);
}

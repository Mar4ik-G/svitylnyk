// Вкладка «Медіа»: фото, відео, оголошення.
import { app, textTitle } from './state.js';
import { $, esc, fmtDur, fmtSize, on, plural, uid } from './util.js';
import { guard, reportError } from './errors.js';
import { save } from './saving.js';
import { ask, confirmAsk, toast } from './dialogs.js';
import { loadItem } from './items.js';
import { sendLive } from './live.js';
import { renderLoopBox } from './special.js';
import { setTab } from './tabs.js';
import { addMusicResults } from './music.js';

export const mediaUrl = m => 'svmedia://media/' + encodeURIComponent(m.file);

function mediaMeta(m) {
  if (m.missing) return 'файл не знайдено';
  if (m.kind === 'text') return 'Оголошення';
  if (m.kind === 'video') return 'Відео' + (m.duration ? ' · ' + fmtDur(m.duration) : '') + (m.size ? ' · ' + fmtSize(m.size) : '');
  return 'Фото' + (m.w ? ` · ${m.w}×${m.h}` : '');
}
export function mediaSlide(m) {
  if (m.kind === 'text') return { kind: 'text', label: 'Оголошення', text: m.text, mediaId: m.id };
  const fit = app.data.settings.mediaFit || 'contain';
  const geo = { w: m.w || 0, h: m.h || 0, rot: m.rot || 0, zoom: m.zoom || 0, px: m.px || 0, py: m.py || 0 };
  const media = m.kind === 'video'
    ? { kind: 'video', url: mediaUrl(m), file: m.file, thumb: m.thumb || '', fit, ...geo, autoplay: app.data.settings.videoAutoplay !== false, volume: 1, muted: false, loop: false }
    : { kind: 'image', url: mediaUrl(m), fit, ...geo };
  return { kind: 'media', label: m.kind === 'video' ? 'Відео' : 'Фото', text: m.name, mediaId: m.id, missing: !!m.missing, media };
}
function makeThumb(m) {
  return new Promise(res => {
    let done = false;
    const finish = v => { if (!done) { done = true; res(v); } };
    const draw = (el, w, h) => {
      try {
        // мініатюра в справжніх пропорціях (важливо для вертикальних фото й відео)
        const k = Math.min(320 / w, 240 / h, 1);
        const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
        c.getContext('2d').drawImage(el, 0, 0, c.width, c.height);
        m.thumbV = 2;
        return c.toDataURL('image/jpeg', 0.75);
      } catch (e) { return ''; }
    };
    setTimeout(() => finish(''), 20000);
    if (m.kind === 'image') {
      const img = new Image(); img.crossOrigin = 'anonymous';
      img.onload = () => { m.w = img.naturalWidth; m.h = img.naturalHeight; finish(draw(img, m.w, m.h)); };
      img.onerror = () => finish('');
      img.src = mediaUrl(m);
    } else {
      const v = document.createElement('video'); v.crossOrigin = 'anonymous'; v.muted = true; v.preload = 'auto';
      v.onloadedmetadata = () => { m.duration = v.duration; m.w = v.videoWidth; m.h = v.videoHeight; v.currentTime = Math.min(1, (v.duration || 10) / 10); };
      v.onseeked = () => { const t = draw(v, v.videoWidth, v.videoHeight); v.removeAttribute('src'); v.load(); finish(t); };
      v.onerror = () => { m.unsupported = true; finish(''); };
      v.src = mediaUrl(m);
    }
  });
}
export async function addMediaResults(results) {
  if (results.some(r => r.kind === 'audio')) { await addMusicResults(results.filter(r => r.kind === 'audio')); results = results.filter(r => r.kind !== 'audio'); }
  const ok = results.filter(r => !r.error), bad = results.filter(r => r.error);
  if (!ok.length && !bad.length) return;
  if (ok.length) toast(`Додаю ${ok.length} ${plural(ok.length, 'файл', 'файли', 'файлів')}…`, { ms: 2000 });
  for (const r of ok) {
    const m = { id: uid(), kind: r.kind, name: r.name, file: r.file, size: r.size, loop: r.kind === 'image', added: Date.now() };
    m.thumb = await makeThumb(m);
    app.data.media.push(m);
    if (m.unsupported) bad.push({ name: m.name, error: 'відео в незвичному форматі, може не відтворитись — краще MP4' });
  }
  save(true);
  renderMediaList();
  if (app.current && app.current.type === 'media') await loadItem(app.current, { sel: app.sel, selEnd: app.selEnd, planPos: app.planPos });
  if (bad.length) await ask({ title: 'Деякі файли не додано', text: bad.map(b => `${b.name}: ${b.error}`).join('\n') });
  else if (ok.length) toast(`Додано: ${ok.length}`);
}
async function pickMedia() { setTab('media'); await addMediaResults(await api.pickMedia()); }
export async function addCard(m) {
  const t = await ask({ title: m ? 'Редагувати оголошення' : 'Нове оголошення', text: 'Текст для показу на екрані й у слайд-шоу. Ctrl/⌘ + Enter — зберегти.', area: m ? m.text : '' });
  if (!t) return;
  if (m) { m.text = t; m.name = textTitle(t); }
  else app.data.media.push({ id: uid(), kind: 'text', name: textTitle(t), text: t, loop: true, added: Date.now() });
  save(true); renderMediaList();
  if (app.current && app.current.type === 'media') await loadItem(app.current, { sel: app.sel, selEnd: app.selEnd, planPos: app.planPos });
}
export async function deleteMedia(m) {
  if (!(await confirmAsk('Видалити з медіа?', `«${m.name}» буде видалено з програми.` + (m.file ? ' Оригінальний файл на вашому диску не зміниться.' : ''), 'Видалити'))) return;
  app.data.media = app.data.media.filter(x => x.id !== m.id);
  if (m.file) api.deleteMedia(m.file);
  if (app.live.slide && app.live.slide.mediaId === m.id) { app.live = { key: null, index: -1, end: -1, slide: null, label: '', item: null }; sendLive(); }
  save(true); renderMediaList();
  if (app.current && app.current.type === 'media') await loadItem(app.current, {});
}
export function renderMediaList() {
  const ul = $('mediaList'); if (!ul) return;
  ul.innerHTML = '';
  if (!app.data.media.length) ul.innerHTML = '<li class="empty-li">Додайте фото чи відео кнопкою вгорі або просто перетягніть файли у вікно програми. Вони зберігаються в Світильнику, тож флешка потім не потрібна.</li>';
  app.data.media.forEach((m, i) => {
    const li = document.createElement('li');
    li.draggable = true;
    if (app.current && app.current.type === 'media' && app.sel === i) li.classList.add('active');
    const th = m.kind === 'text' ? `<span class="th text">${icon('text')}</span>` : m.thumb ? `<span class="th">${thumbImg(m)}</span>` : `<span class="th">${icon(m.kind === 'video' ? 'video' : 'image')}</span>`;
    li.innerHTML = `${th}<span class="info"><span class="t">${esc(m.name)}</span><span class="m${m.missing ? ' bad' : ''}">${esc(mediaMeta(m))}</span></span>` +
      `<button class="lp${m.loop ? ' on' : ''}" ${m.kind === 'video' ? 'disabled' : ''} title="${m.loop ? 'У слайд-шоу (натисніть, щоб прибрати)' : 'Додати в слайд-шоу'}">${icon('images')}</button><button class="x" title="Видалити">${icon('x')}</button>`;
    li.title = 'Клік — відкрити. Подвійний клік — перейменувати. Перетягніть, щоб змінити порядок';
    li.onclick = guard(e => {
      if (e.target.closest('.x')) return deleteMedia(m);
      if (e.target.closest('.lp')) { m.loop = !m.loop; save(); renderMediaList(); renderLoopBox(); return; }
      loadItem({ type: 'media' }, { sel: i });
    });
    li.ondblclick = guard(async e => {
      if (e.target.closest('button')) return;
      if (m.kind === 'text') return addCard(m);
      const n = await ask({ title: 'Назва', input: m.name }); if (n) { m.name = n; save(); renderMediaList(); if (app.current && app.current.type === 'media') loadItem(app.current, { sel: app.sel, selEnd: app.selEnd }); }
    });
    li.ondragstart = e => e.dataTransfer.setData('text/x-media', String(i));
    li.ondragover = e => { if ([...e.dataTransfer.types].includes('text/x-media')) { e.preventDefault(); li.classList.add('dragover'); } };
    li.ondragleave = () => li.classList.remove('dragover');
    li.ondrop = e => {
      const from = +e.dataTransfer.getData('text/x-media'); li.classList.remove('dragover');
      if (isNaN(from) || from === i) return;
      e.preventDefault(); e.stopPropagation();
      const [x] = app.data.media.splice(from, 1); app.data.media.splice(i, 0, x);
      save(); renderMediaList();
      if (app.current && app.current.type === 'media') loadItem(app.current, { sel: i });
    };
    ul.appendChild(li);
  });
  renderLoopBox();
}
// мініатюра з урахуванням повороту
export function thumbImg(m) {
  const r = (((m.rot || 0) % 360) + 360) % 360;
  return r ? `<img class="rot${r % 180 ? ' sw' : ''}" style="--r:${r}deg" src="${m.thumb}" alt="">` : `<img src="${m.thumb}" alt="">`;
}
export function bindMedia() {
  on('btnAddMedia', 'onclick', pickMedia);
  on('btnAddCard', 'onclick', () => addCard(null));
  on('mediaFit', 'onchange', e => { app.data.settings.mediaFit = e.target.value; save(); if (app.current && app.current.type === 'media') loadItem(app.current, { sel: app.sel, selEnd: app.selEnd }); });
  on('videoAuto', 'onchange', e => { app.data.settings.videoAutoplay = e.target.checked; save(); if (app.current && app.current.type === 'media') loadItem(app.current, { sel: app.sel, selEnd: app.selEnd }); });
  $('mediaFit').value = app.data.settings.mediaFit || 'contain';
  $('videoAuto').checked = app.data.settings.videoAutoplay !== false;
  // старі мініатюри відео перерахувати в справжніх пропорціях
  (async () => { for (const m of app.data.media.filter(x => x.kind === 'video' && x.thumbV !== 2 && !x.missing)) { const t = await makeThumb(m); if (t) { m.thumb = t; save(); } } })().catch(() => {});
  // перевірити, чи всі медіафайли на місці
  api.mediaMissing(app.data.media.filter(m => m.file).map(m => m.file)).then(list => {
    const gone = new Set(list);
    app.data.media.forEach(m => { if (m.file) m.missing = gone.has(m.file); });
    renderMediaList();
    if (gone.size && app.current && app.current.type === 'media') return loadItem(app.current, { sel: app.sel, selEnd: app.selEnd });
  }).catch(reportError);
}

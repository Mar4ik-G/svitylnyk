// Редактор пісні: текст, перегляд слайдів, імпорт із сайту й файлів.
import { app } from './state.js';
import { $, esc, normTitle, on, plural, uid } from './util.js';
import { guard } from './errors.js';
import { save } from './saving.js';
import { ask, confirmAsk, toast } from './dialogs.js';
import { clearItem, composeSlide, loadItem } from './items.js';
import { secClass } from './slides.js';
import { sendLive } from './live.js';
import { renderSongList } from './songs.js';
import { bookCounts, importSongbooks, importTexts, nextNum } from './songbooks.js';
import { addMediaResults } from './media.js';
import { importPresentations } from './pres.js';

let editingId = null;

export function openEditor(id, prefill) {
  editingId = id;
  const s = id ? app.data.songs.find(x => x.id === id) : null;
  const p = prefill || s || { title: '', author: '', text: '', source: '' };
  $('songModalTitle').textContent = id ? 'Редагування пісні' : 'Нова пісня';
  $('edTitle').value = p.title || '';
  $('edAuthor').value = p.author || '';
  $('edText').value = p.text || '';
  $('edUrl').value = p.source || '';
  const books = [...bookCounts().keys()], open = app.data.settings.bookFilter;
  $('edBooks').innerHTML = books.map(n => `<option value="${esc(n)}">`).join('');
  $('edBook').value = s ? s.book || '' : books.includes(open) ? open : '';   // нова пісня — у той збірник, який зараз відкрито
  $('edTitle').classList.remove('invalid'); $('edText').classList.remove('invalid');
  $('btnEdDelete').classList.toggle('hidden', !id);
  $('songModal').classList.remove('hidden');
  $('songModal')._initial = edState();
  renderEdPreview();
  setTimeout(() => (p.title || p.text ? $('edText') : $('edTitle')).focus());
}
const edState = () => JSON.stringify(['edTitle', 'edAuthor', 'edText', 'edBook'].map(id => $(id).value));
export async function closeEditor(force) {
  const changed = $('songModal')._initial !== edState();
  if (!force && changed) {
    const r = await ask({ title: 'Зберегти зміни?', text: 'Ви змінили пісню, але ще не зберегли.', buttons: [{ label: 'Не зберігати', value: 'discard', danger: true }, { label: 'Повернутись', value: 'back' }, { label: 'Зберегти', value: 'save', primary: true }] });
    if (r === 'save') return saveEditor();
    if (r !== 'discard') return;
  }
  $('songModal').classList.add('hidden'); editingId = null;
}
function renderEdPreview() {
  updateTitleHint();
  const box = $('edPreview'); box.innerHTML = '';
  const text = $('edText').value;
  const sl = SongParse.toSlides(text, app.data.settings.maxLines);
  $('edCount').textContent = sl.length ? `— ${sl.length} ${plural(sl.length, 'слайд', 'слайди', 'слайдів')}` : '';
  if (!sl.length) box.innerHTML = '<div class="muted">Тут з’являться слайди, коли ви вставите текст ліворуч.</div>';
  sl.forEach((s, i) => {
    const d = document.createElement('div');
    d.className = 'slide ' + secClass(s.section);
    d.title = 'Клік — показати ці рядки в тексті ліворуч';
    d.innerHTML = `<div class="sn">${i + 1}</div><div class="body">${s.label ? `<div class="lbl">${esc(s.label)}</div>` : ''}<div class="txt">${esc(s.text)}</div></div><button class="del" title="Видалити цей блок із пісні">${icon('trash')}</button>`;
    d.querySelector('.del').onclick = guard(e => {
      e.stopPropagation();
      const before = $('edText').value;
      $('edText').value = SongParse.removeSlide(before, i, app.data.settings.maxLines);
      renderEdPreview();
      toast(`Блок «${s.label || 'без назви'}» видалено`, { action: 'Повернути', onAction: () => { $('edText').value = before; renderEdPreview(); } });
    });
    d.onclick = guard(() => selectEdLines(s.header != null && s.lines[0] - s.header <= 1 ? [s.header, ...s.lines] : s.lines));
    box.appendChild(d);
  });
}
// виділити в полі тексту рядки, з яких зроблено блок
function selectEdLines(nums) {
  const ta = $('edText'); const lines = ta.value.split('\n');
  const a = Math.min(...nums), z = Math.max(...nums);
  let start = 0; for (let i = 0; i < a; i++) start += lines[i].length + 1;
  let end = start; for (let i = a; i <= z; i++) end += lines[i].length + (i < z ? 1 : 0);
  ta.focus(); ta.setSelectionRange(start, end);
  const lh = parseFloat(getComputedStyle(ta).lineHeight) || 22;
  ta.scrollTop = Math.max(0, a * lh - ta.clientHeight / 3);
}
function fillEditorFromImport(r) {
  if (!$('edTitle').value.trim() && r.title) $('edTitle').value = r.title;
  if (!$('edAuthor').value.trim() && r.author) $('edAuthor').value = r.author;
  if ($('edText').value.trim() && !confirm('Замінити текст, який уже є в редакторі?')) return;
  $('edText').value = r.text;
  if (r.source) $('edUrl').value = r.source;
  renderEdPreview();
}
let importing = false;
async function importFromSite() {
  if (importing) return;
  const url = $('edUrl').value.trim();
  if (!url) { $('edUrl').classList.add('invalid'); $('edUrl').focus(); toast('Вставте посилання на пісню, наприклад holychords.pro/79698', { err: true }); return; }
  $('edUrl').classList.remove('invalid');
  importing = true;
  const btn = $('btnEdImport'); const old = btn.textContent; btn.textContent = '⏳ Завантажую…'; btn.disabled = true;
  try {
    const r = await api.importUrl(url);
    if (!r || !r.ok) { toast('Не вдалося завантажити: ' + ((r && r.error) || 'невідома помилка') + '. Можна скопіювати текст із сайту й натиснути «Вставити скопійоване».', { err: true, ms: 9000 }); return; }
    const t = SongParse.splitTitle(r.title);
    let text = SongParse.cleanImported(r.text, t.title);
    if (!text) {
      text = (r.body || '').trim();
      toast('Не знайшов текст пісні автоматично — вставив усю сторінку. Видаліть зайве.', { err: true, ms: 7000 });
    } else toast('Готово! Перевірте текст праворуч і натисніть «Зберегти пісню»');
    fillEditorFromImport({ title: t.title, author: t.author, text, source: r.url });
  } finally { importing = false; btn.textContent = old; btn.disabled = false; }
}
async function pasteIntoEditor() {
  const txt = await api.readClipboard();
  if (!txt || !txt.trim()) { toast('Буфер обміну порожній. Спочатку скопіюйте текст (Ctrl+C / ⌘+C)', { err: true }); return; }
  const cleaned = SongParse.stripChords(txt);
  fillEditorFromImport({ text: cleaned });
  toast('Текст вставлено' + (cleaned.length < txt.trim().length ? ', акорди прибрано' : ''));
}
// назва за замовчуванням — перший рядок слів (без «Куплет 1», «x2», акордів)
export function autoTitle(text) {
  let first = '';
  try {
    for (const sec of SongParse.parseSections(text || '')) {
      const l = sec.lines.find(x => x.t.trim() && !SongParse.isJunkLine(x.t));
      if (l) { first = l.t; break; }
    }
  } catch {}
  first = first.replace(/\s+/g, ' ').trim().replace(/[\s,.;:—–-]+$/, '');
  if (first.length > 60) first = first.slice(0, 60).replace(/\s+\S*$/, '') + '…';
  return first;
}
function updateTitleHint() {
  const t = autoTitle($('edText').value);
  $('edTitle').placeholder = t ? `Назва: «${t}» (можна змінити)` : 'Назва пісні (якщо не вказати — візьметься перший рядок)';
}
export async function saveEditor() {
  const text = $('edText').value.replace(/\r/g, '').trim();
  const title = $('edTitle').value.trim() || autoTitle(text);
  $('edTitle').classList.remove('invalid');
  $('edText').classList.toggle('invalid', !text);
  if (!text) { toast('Додайте слова пісні', { err: true }); $('edText').focus(); return; }
  if (!title) { toast('Напишіть назву пісні', { err: true }); $('edTitle').focus(); return; }
  const obj = { title, author: $('edAuthor').value.trim(), text, source: $('edUrl').value.trim(), updated: Date.now() };
  let id = editingId;
  if (!id) {
    const dup = app.data.songs.find(s => normTitle(s.title) === normTitle(title));
    if (dup) {
      const r = await ask({ title: 'Така пісня вже є', text: `У бібліотеці вже є «${dup.title}»${dup.author ? ' — ' + dup.author : ''}. Що зробити?`, buttons: [{ label: 'Скасувати', value: null }, { label: 'Замінити стару', value: 'replace', danger: true }, { label: 'Зберегти як нову', value: 'new', primary: true }] });
      if (!r) return;
      if (r === 'replace') id = dup.id;
    }
  }
  const book = $('edBook').value.trim();
  let s = id && app.data.songs.find(x => x.id === id);
  if (s) Object.assign(s, obj); else { id ||= uid(); app.data.songs.push(s = { id, ...obj, created: Date.now() }); }
  if ((s.book || '') !== book) {
    const num = nextNum(book); delete s.book; delete s.num;
    if (book) s.book = book;
    if (num) s.num = num;
  }
  save(true); renderSongList();
  $('songModal').classList.add('hidden'); editingId = null;
  await loadItem({ type: 'song', id });
  // якщо пісня зараз на екрані — оновити текст
  if (app.live.key === 'song:' + id) { app.live.slide = composeSlide(Math.min(app.live.index, app.slides.length - 1), Math.min(app.live.end, app.slides.length - 1)); sendLive(); }
  toast('Пісню збережено');
}
export async function deleteSong(id) {
  const s = app.data.songs.find(x => x.id === id); if (!s) return;
  if (!(await confirmAsk('Видалити пісню?', `«${s.title}» перейде в кошик. Її можна буде відновити: Налаштування → Кошик.`, 'Видалити'))) return;
  app.data.songs = app.data.songs.filter(x => x.id !== id); app.data.pins = app.data.pins.filter(x => x !== id);
  app.data.trash.unshift({ ...s, deletedAt: Date.now() });
  app.data.trash = app.data.trash.filter(x => Date.now() - x.deletedAt < 90 * 864e5).slice(0, 500);
  save(true);
  $('songModal').classList.add('hidden'); editingId = null;
  if (app.current && app.current.type === 'song' && app.current.id === id) clearItem();
  renderSongList();
  toast(`Пісню «${s.title}» видалено`, { action: 'Скасувати', onAction: () => restoreSong(s.id) });
}
export function restoreSong(id) {
  const i = app.data.trash.findIndex(x => x.id === id); if (i < 0) return;
  const [s] = app.data.trash.splice(i, 1); delete s.deletedAt;
  if (!app.data.songs.find(x => x.id === s.id)) app.data.songs.push(s);
  save(true); renderSongList(); toast(`«${s.title}» відновлено`);
}
async function addTextFiles(files) {
  const PRES_RE = /\.(pdf|pptx?|pps|ppsx|pptm|key|odp)$/i;
  const pres = [...files].filter(f => PRES_RE.test(f.name));
  if (pres.length) {
    const paths = pres.map(f => api.pathForFile(f)).filter(Boolean);
    if (paths.length) await importPresentations(paths); else toast('Не вдалося прочитати ці файли', { err: true });
    files = [...files].filter(f => !PRES_RE.test(f.name));
    if (!files.length) return;
  }
  const MEDIA_RE = /\.(jpe?g|png|webp|gif|bmp|mp4|m4v|mov|webm|mkv|ogv|avi|mp3|m4a|aac|wav|ogg|oga|opus|flac)$/i;
  const med = [...files].filter(f => MEDIA_RE.test(f.name));
  if (med.length) {
    const paths = med.map(f => api.pathForFile(f)).filter(Boolean);
    if (paths.length) await addMediaResults(await api.addMediaPaths(paths));
    else toast('Не вдалося прочитати ці файли', { err: true });
  }
  files = [...files].filter(f => !MEDIA_RE.test(f.name));
  if (!files.length) return;
  const vbms = [...files].filter(f => /\.vbm$/i.test(f.name));
  if (vbms.length) {
    const res = [];
    for (const f of vbms) res.push(await api.parseSongbook(f.name, new Uint8Array(await f.arrayBuffer())));
    await importSongbooks(res);
  }
  const txts = [...files].filter(f => /\.txt$/i.test(f.name) || f.type === 'text/plain');
  if (!txts.length) { if (!vbms.length) toast('Можна перетягувати файли .txt з текстом пісні або збірники VisioBible .vbm', { err: true }); return; }
  const read = async f => { let t = await f.text(); if (t.includes('�')) { try { t = new TextDecoder('windows-1251').decode(await f.arrayBuffer()); } catch {} } return t; };
  if (txts.length === 1) {
    const t = await read(txts[0]);
    openEditor(null, { title: txts[0].name.replace(/\.txt$/i, ''), text: SongParse.stripChords(t) });
    return;
  }
  const songs = [];
  for (const f of txts) { const t = SongParse.stripChords(await read(f)); if (t.trim()) songs.push({ title: f.name.replace(/\.txt$/i, ''), author: '', text: t, source: '' }); }
  await importTexts(songs);
}
export function bindSongEditor() {
  on('edText', 'oninput', () => { $('edText').classList.remove('invalid'); renderEdPreview(); });
  on('edTitle', 'oninput', () => $('edTitle').classList.remove('invalid'));
  on('edUrl', 'onkeydown', e => { if (e.key === 'Enter') importFromSite(); });
  on('btnEdImport', 'onclick', importFromSite);
  on('btnEdPaste', 'onclick', pasteIntoEditor);
  on('btnEdFile', 'onclick', () => $('edFile').click());
  on('edFile', 'onchange', async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; let t = await f.text(); if (t.includes('�')) t = new TextDecoder('windows-1251').decode(await f.arrayBuffer()); if (!$('edTitle').value.trim()) $('edTitle').value = f.name.replace(/\.txt$/i, ''); fillEditorFromImport({ text: SongParse.stripChords(t) }); });
  on('btnEdStrip', 'onclick', () => { $('edText').value = SongParse.stripChords($('edText').value); renderEdPreview(); });
  on('btnEdCancel', 'onclick', () => closeEditor());
  on('btnEdClose', 'onclick', () => closeEditor());
  on('btnEdSave', 'onclick', saveEditor);
  on('btnEdDelete', 'onclick', () => editingId && deleteSong(editingId));
}
export function bindFileDrop() {
  // перетягування файлів .txt
  let dragDepth = 0;
  const hasFiles = e => e.dataTransfer && [...e.dataTransfer.types].includes('Files');
  document.addEventListener('dragenter', e => { if (hasFiles(e)) { dragDepth++; $('dropzone').classList.remove('hidden'); } });
  document.addEventListener('dragleave', e => { if (hasFiles(e) && --dragDepth <= 0) { dragDepth = 0; $('dropzone').classList.add('hidden'); } });
  document.addEventListener('dragover', e => { if (hasFiles(e)) e.preventDefault(); });
  document.addEventListener('drop', guard(e => { if (!hasFiles(e)) return; e.preventDefault(); dragDepth = 0; $('dropzone').classList.add('hidden'); addTextFiles(e.dataTransfer.files); }));
}

// Вкладка «Текст»: свій текст і шаблони.
import { app, textTitle } from './state.js';
import { $, esc, on, uid } from './util.js';
import { guard } from './errors.js';
import { save } from './saving.js';
import { confirmAsk, toast } from './dialogs.js';
import { loadItem } from './items.js';
import { goLive } from './live.js';

export async function showFreeText() {
  const t = $('freeText').value.replace(/\r/g, '').trim();
  if (!t) { toast('Напишіть текст, який треба показати', { err: true }); $('freeText').focus(); return; }
  await loadItem({ type: 'text', text: t });
  goLive(0, 0);
}
export function renderTemplates() {
  const ul = $('textTemplates'); ul.innerHTML = '';
  if (!app.data.texts.length) { ul.innerHTML = '<li class="empty-li">Збережіть тексти, які часто показуєте (оголошення, привітання, молитву) — кнопка «Зберегти як шаблон».</li>'; return; }
  for (const tpl of app.data.texts) {
    const li = document.createElement('li');
    li.innerHTML = `<span class="t">${esc(textTitle(tpl.text))}</span><button class="x" title="Видалити шаблон">${icon('x')}</button>`;
    li.title = 'Клік — вставити в поле';
    li.onclick = guard(async e => {
      if (e.target.classList.contains('x')) {
        if (!(await confirmAsk('Видалити шаблон?', textTitle(tpl.text), 'Видалити'))) return;
        app.data.texts = app.data.texts.filter(x => x !== tpl); save(); renderTemplates(); return;
      }
      $('freeText').value = tpl.text;
      await loadItem({ type: 'text', text: tpl.text });
    });
    ul.appendChild(li);
  }
}
export function bindTexts() {
  on('btnTextShow', 'onclick', showFreeText);
  on('freeText', 'onkeydown', e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); showFreeText(); } });
  on('btnTextClear', 'onclick', () => { $('freeText').value = ''; $('freeText').focus(); });
  on('btnTextSave', 'onclick', () => {
    const t = $('freeText').value.replace(/\r/g, '').trim();
    if (!t) { toast('Поле порожнє — нема чого зберігати', { err: true }); return; }
    if (app.data.texts.find(x => x.text === t)) { toast('Такий шаблон уже є'); return; }
    app.data.texts.unshift({ id: uid(), text: t, created: Date.now() }); save(true); renderTemplates(); toast('Шаблон збережено');
  });
}

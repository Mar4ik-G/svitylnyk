// Спільний стан пульта: що відкрито, що вибрано, що зараз на екрані. Інші модулі читають і змінюють його через app.*

export const app = {
  data: null,            // уся база: пісні, плани, медіа, історія, налаштування (зберігає saving.js)
  bibleList: [],         // переклади: { id, name, lxx }
  current: null,         // відкритий пункт: {type:'song', id} | {type:'bible', bibleId, book, ch} | …
  currentTitle: '',
  slides: [],            // його слайди
  sel: -1, selEnd: -1,   // що вибрано для перегляду
  selAuto: false,        // true, коли перегляд сам перейшов на наступний слайд після показу
  live: { key: null, index: -1, end: -1, slide: null, label: '', item: null },   // що на екрані
  hidden: false, black: false,
  outRes: { width: 1920, height: 1080 },
  planPos: -1,
  outputOpen: true,
  lastDisplays: null
};

export const style = () => app.data.settings.style;
export const itemKey = it => !it ? null : it.type === 'song' ? 'song:' + it.id : it.type === 'text' ? 'text:' + hashStr(it.text || '') : it.type === 'media' ? 'media' : it.type === 'pres' ? 'pres:' + it.id : `bible:${it.bibleId}:${it.book}:${it.ch}`;
export const mode = () => app.black ? 'black' : (app.hidden || !app.live.slide) ? 'clear' : 'text';

export function textTitle(t) { const l = (t || '').trim().split('\n')[0] || 'Текст'; return l.length > 50 ? l.slice(0, 48) + '…' : l; }
export function hashStr(s) { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36); }

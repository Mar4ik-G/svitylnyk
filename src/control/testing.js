// Лише для перевірок (tests/): відкриває внутрішні функції й стан модулів як глобальні назви.
import { app } from './state.js';

const names = ['bible', 'bible-pick', 'bible-search', 'clicker', 'data', 'dialogs', 'errors', 'history', 'invites', 'items', 'keyboard', 'listen', 'live', 'look', 'media', 'menu', 'music', 'phone',
  'photo-tools', 'pins', 'plans', 'preachers', 'pres', 'pres-slides', 'saving', 'slides', 'song-editor', 'songbooks', 'songs', 'special', 'state', 'stats', 'tabs', 'texts', 'theme', 'tv', 'util', 'video'];
for (const key of Object.keys(app)) Object.defineProperty(window, key, { get: () => app[key], set: v => { app[key] = v; }, configurable: true });
for (const name of names) {
  const module = await import(`./${name}.js`);
  for (const key of Object.keys(module)) if (key !== 'app') Object.defineProperty(window, key, {
    get: () => module[key], configurable: true,
    set() { throw new Error(`${key} — функція модуля, підмінити її звідси не можна`); },   // інакше тест мовчки перевіряв би не те
  });
}

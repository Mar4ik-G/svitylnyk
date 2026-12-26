// Переклади Біблії: вбудовані (bibles/) і додані користувачем.
'use strict';
const fs = require('fs');
const path = require('path');
const files = require('./files');
const { builtinBibles, userBibles, src } = require('./paths');

const ORDER = ['uk_ohienko', 'uk_npu', 'uk_kulish', 'ru_synodal'];
const MAX = 60 * 1024 * 1024;

function fileOf(id) {
  const [kind, name] = String(id).split(':');
  return path.join(kind === 'builtin' ? builtinBibles : userBibles(), path.basename(name || ''));
}
// назва стоїть на початку файлу, позначка про нумерацію псалмів — на початку або в кінці; увесь файл (5 МБ) не читаємо
function describe(file) {
  const fd = fs.openSync(file, 'r');
  try {
    const { size } = fs.fstatSync(fd), n = Math.min(size, 600), a = Buffer.alloc(n), b = Buffer.alloc(n);
    fs.readSync(fd, a, 0, n, 0); fs.readSync(fd, b, 0, n, size - n);
    const head = a.toString('utf8'), m = /"name"\s*:\s*("(?:[^"\\]|\\.)*")/.exec(head);
    const lxx = /"numbering"\s*:\s*"lxx"/;
    return { name: m ? JSON.parse(m[1]) : '', lxx: lxx.test(head) || lxx.test(b.toString('utf8')) };
  } finally { fs.closeSync(fd); }
}
function list() {
  const names = (dir, kind) => { try { return fs.readdirSync(dir).filter(f => f.endsWith('.json')).map(f => `${kind}:${f}`); } catch { return []; } };
  const rank = id => { const i = ORDER.findIndex(o => id.includes(o)); return i < 0 ? 99 : i; };
  return [...names(builtinBibles, 'builtin'), ...names(userBibles(), 'user')].sort((x, y) => rank(x) - rank(y)).map(id => {
    let d = { name: '', lxx: false }, v = 0;
    try { d = describe(fileOf(id)); v = Math.round(fs.statSync(fileOf(id)).mtimeMs); } catch {}
    const name = d.name || id;
    // Псалми за Септуаґінтою: Синодальний і переклади, які імпорт позначив numbering: 'lxx'
    return { id, name, v, lxx: d.lxx || /synodal/i.test(id) || /синодал/i.test(name) };
  });
}
/** Додати переклад із файлу → { id, name, replaced }. Той самий переклад не дублюємо, а оновлюємо: id лишається, тож плани й профілі працюють. */
function add(file) {
  if (fs.statSync(file).size > MAX) throw new Error('файл завеликий для перекладу Біблії');
  const bible = require(src('bibleimport.js')).parse(path.basename(file), fs.readFileSync(file, 'utf8'));
  fs.mkdirSync(userBibles(), { recursive: true });
  const base = path.basename(file).replace(/\.[^.]+$/, '').replace(/[^\p{L}\p{N}_ .-]+/gu, '_').slice(0, 60) || 'bible';
  const same = list().find(b => b.id.startsWith('user:') && b.name === bible.name);
  let name = same ? same.id.slice(5) : base + '.json', k = 2;
  while (!same && fs.existsSync(path.join(userBibles(), name))) name = `${base}-${k++}.json`;
  files.writeSync(path.join(userBibles(), name), JSON.stringify(bible));
  return { id: 'user:' + name, name: bible.name, replaced: !!same };
}

module.exports = { list, fileOf, add };

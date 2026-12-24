// База програми (пісні, плани, історія, налаштування): збереження, резервні копії, відновлення.
// Вікно пульта надсилає готовий JSON-рядок, тож тут його не розбирають: зберегти велику бібліотеку коштує кілька мілісекунд.
'use strict';
const fs = require('fs');
const path = require('path');
const log = require('./log');
const files = require('./files');
const { dataDir, dataFile, backupDir } = require('./paths');

const DAILY = 30, BEFORE = 20;   // скільки копій тримаємо
let saved = { json: null, songs: 0 };   // що зараз лежить на диску
let version = 0;                        // номер останнього запиту на збереження
let queue = Promise.resolve();
let recoveredFrom = null;

const isValid = o => !!o && typeof o === 'object' && Array.isArray(o.songs);
const pack = d => {
  if (typeof d === 'string') { if (!d.startsWith('{')) throw new Error('Спроба записати невірні дані — відхилено'); return d; }
  if (!isValid(d)) throw new Error('Спроба записати невірні дані — відхилено');
  return JSON.stringify(d);
};

function backups() {
  try {
    return fs.readdirSync(backupDir()).filter(f => f.endsWith('.json'))
      .map(f => { const file = path.join(backupDir(), f); return { file, name: f, time: fs.statSync(file).mtimeMs }; })
      .sort((a, b) => b.time - a.time);
  } catch { return []; }
}

// ---------- Читання ----------
function load() {
  const main = dataFile();
  let broken = false;
  for (const f of [main, main + '.bak', ...backups().map(b => b.file)]) {
    if (!fs.existsSync(f)) continue;
    try {
      const json = fs.readFileSync(f, 'utf8'), o = JSON.parse(json);
      if (!isValid(o)) throw new Error('невірна структура');
      if (f !== main) {
        recoveredFrom = path.basename(f);
        log('Дані відновлено з', f);
        if (broken) { try { fs.renameSync(main, main + '.corrupt-' + Date.now()); } catch {} }
      }
      saved = { json, songs: o.songs.length };
      return o;
    } catch (e) {
      log('Пошкоджений файл даних', f, e.message);
      if (f === main) broken = true;
    }
  }
  return null;
}
function readBackup(name) {
  const o = JSON.parse(fs.readFileSync(path.join(backupDir(), path.basename(name)), 'utf8'));
  if (!isValid(o)) throw new Error('копія пошкоджена');
  return o;
}

// ---------- Запис ----------
const countSongs = json => { try { return JSON.parse(json).songs.length; } catch { return 0; } };
const dailyFile = () => path.join(backupDir(), `daily-${new Date().toISOString().slice(0, 10)}.json`);

// попередня вдала версія → .bak; якщо раптом зникло багато пісень — окремий знімок «до змін»
function keepPrevious(songs) {
  if (!saved.json || saved.songs - songs < 3) return;
  try {
    files.writeSync(path.join(backupDir(), `before-change-${Date.now()}.json`), saved.json);
    log('Кількість пісень зменшилась з', saved.songs, 'до', songs, '— зроблено знімок');
  } catch (e) { log('знімок', e); }
}
function prune() {
  const all = backups();
  for (const [prefix, keep] of [['daily-', DAILY], ['before-change-', BEFORE]]) {
    all.filter(b => b.name.startsWith(prefix)).slice(keep).forEach(b => { try { fs.unlinkSync(b.file); } catch {} });
  }
}

/** Зберегти у фоні. Записи йдуть по черзі; застарілий запис не затре новіший. */
function save(data, songs) {
  const json = pack(data), my = ++version;
  return queue = queue.catch(() => {}).then(async () => {
    if (my !== version || json === saved.json) return;
    const n = songs ?? countSongs(json), main = dataFile();
    await fs.promises.mkdir(backupDir(), { recursive: true });
    keepPrevious(n);
    try { await fs.promises.copyFile(main, main + '.bak'); } catch (e) { if (e.code !== 'ENOENT') log('bak', e); }
    if (!(await files.write(main, json, () => my === version))) return;
    saved = { json, songs: n };
    const daily = dailyFile();
    if (!fs.existsSync(daily)) { await files.write(daily, json); prune(); }
  });
}
/** Зберегти негайно — програма закривається. */
function saveNow(data, songs) {
  const json = pack(data), main = dataFile();
  version++;
  if (json === saved.json) return true;
  const n = songs ?? countSongs(json);
  fs.mkdirSync(backupDir(), { recursive: true });
  keepPrevious(n);
  try { fs.copyFileSync(main, main + '.bak'); } catch (e) { if (e.code !== 'ENOENT') log('bak', e); }
  files.writeSync(main, json);
  saved = { json, songs: n };
  if (!fs.existsSync(dailyFile())) { files.writeSync(dailyFile(), json); prune(); }
  return true;
}

module.exports = { load, save, saveNow, backups, readBackup, isValid, dataDir, recoveredFrom: () => recoveredFrom };

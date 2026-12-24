// Надійний запис файлів: спершу тимчасовий файл, тоді перейменування. Раптове вимкнення не лишить пів файла.
'use strict';
const fs = require('fs');

const pause = ms => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
// На Windows антивірус чи резервне копіювання може на мить тримати файл — пробуємо ще
function replace(tmp, file) {
  for (let i = 0; ; i++) {
    try { return fs.renameSync(tmp, file); }
    catch (e) { if (i >= 4 || !['EPERM', 'EACCES', 'EBUSY'].includes(e.code)) throw e; pause(15 * (i + 1)); }
  }
}
function writeSync(file, text) {
  const tmp = file + '.tmp', fd = fs.openSync(tmp, 'w');
  try { fs.writeSync(fd, text); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
  replace(tmp, file);
}
// Те саме у фоні. still() — чи запис досі потрібен (поки писали, могла з'явитися новіша версія)
async function write(file, text, still = () => true) {
  const tmp = file + '.part', fh = await fs.promises.open(tmp, 'w');
  try { await fh.writeFile(text); await fh.sync(); } finally { await fh.close(); }
  if (!still()) { fs.unlink(tmp, () => {}); return false; }
  replace(tmp, file);
  return true;
}
const isFile = f => { try { return fs.statSync(f).isFile(); } catch { return false; } };

module.exports = { writeSync, write, isFile };

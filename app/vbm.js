// Читання пісенників VisioBible (.vbm).
// Формат описано за відкритим проєктом FlammeBible (MIT): https://github.com/mallvielfrass/Flamme-bible
//   [0..16)  "VisioBibleModule"
//   [16..36) версія, розмір стиснутих даних, розмір розпакованих, прапорці, кодування (u32 LE)
//   [72..)   два рядки заголовка, далі (можливо) розширення, далі zlib-дані, у кінці 4 байти
// Рядок: u16 кількість UTF-16 символів + символи (LE).
const zlib = require('zlib');

const MAGIC = 'VisioBibleModule';
const HEADER_FIXED = 72;
const MAX_FILE = 64 << 20;
const MAX_UNPACKED = 256 << 20;
const MAX_COUNT = 1 << 20;

class Reader {
  constructor(buf, o = 0) { this.b = buf; this.o = o; }
  need(n) { if (this.o + n > this.b.length) throw new Error('файл пошкоджений (несподіваний кінець)'); }
  u16() { this.need(2); const v = this.b.readUInt16LE(this.o); this.o += 2; return v; }
  u32() { this.need(4); const v = this.b.readUInt32LE(this.o); this.o += 4; return v; }
  str() {
    const n = this.u16(); this.need(n * 2);
    const s = this.b.toString('utf16le', this.o, this.o + n * 2); this.o += n * 2; return s;
  }
  count() { const n = this.u32(); if (n > MAX_COUNT) throw new Error('файл пошкоджений (завелика кількість)'); return n; }
}

function parseVBM(buf) {
  if (!Buffer.isBuffer(buf)) buf = Buffer.from(buf);
  if (buf.length > MAX_FILE) throw new Error('файл завеликий');
  if (buf.length < HEADER_FIXED || buf.toString('latin1', 0, 16) !== MAGIC) throw new Error('це не пісенник VisioBible (.vbm)');
  const csize = buf.readUInt32LE(20);
  const usize = buf.readUInt32LE(24);
  if (csize > buf.length - 4) throw new Error('файл пошкоджений (неправильний розмір)');
  if (usize > MAX_UNPACKED) throw new Error('файл пошкоджений (завеликий вміст)');
  const head = new Reader(buf, HEADER_FIXED);
  const headerShort = head.str();
  const headerTitle = head.str();
  const start = buf.length - 4 - csize;
  if (start < head.o) throw new Error('файл пошкоджений (неправильний розмір)');
  let body;
  try { body = zlib.inflateSync(buf.subarray(start, buf.length - 4), { maxOutputLength: MAX_UNPACKED }); }
  catch (e) { throw new Error('файл пошкоджений (не вдалося розпакувати)'); }

  const r = new Reader(body);
  const book = { title: r.str(), shortName: r.str(), publisher: r.str(), revisionDate: r.str(), comment: r.str(), songs: [], groups: [] };
  const songCount = r.count();
  for (let i = 0; i < songCount; i++) {
    const song = { title: r.str(), altTitle: r.str(), author: r.str(), composer: r.str(), note: r.str(), properties: r.str(), parts: [] };
    const pc = r.count();
    for (let j = 0; j < pc; j++) song.parts.push({ kind: r.str(), text: r.str(), align: r.u32() });
    book.songs.push(song);
  }
  if (r.o < body.length) {
    try {
      const gc = r.count();
      for (let i = 0; i < gc; i++) {
        const g = { name: r.str(), songs: [] };
        const n = r.count();
        for (let k = 0; k < n; k++) g.songs.push(r.u32());
        book.groups.push(g);
      }
    } catch { /* групи необов’язкові — пісні вже прочитано */ }
  }
  book.title = book.title || headerTitle || headerShort;
  book.shortName = book.shortName || headerShort;
  return book;
}

module.exports = { parseVBM };

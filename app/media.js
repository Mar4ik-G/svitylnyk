// Файли показу: фото, відео, музика, слайди, шрифти, фон. Усе копіюється в папку даних, тож флешку можна вийняти.
// Вікна беруть їх за адресою svmedia://media/<файл>, переклади Біблії — svmedia://bible/<id>.
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { Readable } = require('stream');
const { protocol } = require('electron');
const log = require('./log');
const { mediaDir } = require('./paths');

const TYPES = {
  '.jpg': ['image', 'image/jpeg'], '.jpeg': ['image', 'image/jpeg'], '.png': ['image', 'image/png'], '.webp': ['image', 'image/webp'],
  '.gif': ['image', 'image/gif'], '.bmp': ['image', 'image/bmp'],
  '.mp4': ['video', 'video/mp4'], '.m4v': ['video', 'video/mp4'], '.mov': ['video', 'video/quicktime'], '.webm': ['video', 'video/webm'],
  '.mkv': ['video', 'video/x-matroska'], '.ogv': ['video', 'video/ogg'], '.avi': ['video', 'video/x-msvideo'],
  '.mp3': ['audio', 'audio/mpeg'], '.m4a': ['audio', 'audio/mp4'], '.aac': ['audio', 'audio/aac'], '.wav': ['audio', 'audio/wav'],
  '.ogg': ['audio', 'audio/ogg'], '.oga': ['audio', 'audio/ogg'], '.opus': ['audio', 'audio/ogg'], '.flac': ['audio', 'audio/flac']
};
const FONTS = { '.ttf': 'font/ttf', '.otf': 'font/otf', '.woff': 'font/woff', '.woff2': 'font/woff2' };
const SCHEME = 'svmedia', URL_BASE = 'svmedia://media/';

const extOf = f => path.extname(String(f)).toLowerCase();
const extsOf = (...kinds) => Object.keys(TYPES).filter(e => kinds.includes(TYPES[e][0])).map(e => e.slice(1));
const mimeOf = f => (TYPES[extOf(f)] || [])[1] || FONTS[extOf(f)] || (extOf(f) === '.pdf' ? 'application/pdf' : 'application/octet-stream');
const newName = (ext, prefix = '') => `${prefix}${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}${ext}`;
const url = file => URL_BASE + encodeURIComponent(file);

function pathOf(name) {
  const f = path.join(mediaDir(), path.basename(String(name || '')));
  if (!f.startsWith(mediaDir() + path.sep)) throw new Error('bad path');
  return f;
}

// ---------- Видача файлів вікнам ----------
// викликати до app.ready
function register() {
  protocol.registerSchemesAsPrivileged([{ scheme: SCHEME, privileges: { standard: true, secure: true, stream: true, supportFetchAPI: true, corsEnabled: true } }]);
}
/** Відповісти файлом; Range потрібен для перемотки відео й музики. */
async function serveFile(file, type, range) {
  const { size } = await fs.promises.stat(file);
  const headers = { 'Content-Type': type, 'Accept-Ranges': 'bytes', 'Access-Control-Allow-Origin': '*' };
  const stream = o => Readable.toWeb(fs.createReadStream(file, { highWaterMark: 256 * 1024, ...o }));
  const m = range && /bytes=(\d*)-(\d*)/.exec(range);
  if (!m) return new Response(stream(), { headers: { ...headers, 'Content-Length': String(size) } });
  let start = m[1] ? +m[1] : 0, end = m[2] ? +m[2] : size - 1;
  if (!m[1] && m[2]) { start = Math.max(0, size - +m[2]); end = size - 1; }
  end = Math.min(end, size - 1);
  if (start > end || start >= size) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } });
  return new Response(stream({ start, end }), { status: 206, headers: { ...headers, 'Content-Length': String(end - start + 1), 'Content-Range': `bytes ${start}-${end}/${size}` } });
}
/** bibleFile(id) → шлях до перекладу */
function serve(bibleFile) {
  protocol.handle(SCHEME, async request => {
    try {
      const u = new URL(request.url), name = decodeURIComponent(u.pathname.slice(1));
      const [file, type] = u.host === 'bible' ? [bibleFile(name), 'application/json; charset=utf-8'] : [pathOf(name), mimeOf(name)];
      return await serveFile(file, type, request.headers.get('Range'));
    } catch { return new Response('not found', { status: 404 }); }
  });
}

// ---------- Додавання ----------
// копія під тимчасовою назвою, тоді перейменування — недописаний файл не потрапить у показ
async function put(file, write) {
  await fs.promises.mkdir(mediaDir(), { recursive: true });
  const dst = pathOf(file);
  await write(dst + '.part');
  await fs.promises.rename(dst + '.part', dst);
  return file;
}
const copyIn = (src, file) => put(file, tmp => fs.promises.copyFile(src, tmp));
const writeIn = (bytes, file) => put(file, tmp => fs.promises.writeFile(tmp, Buffer.from(bytes)));

async function add(paths) {
  const out = [];
  for (const src of paths || []) {
    const name = path.basename(String(src)), ext = extOf(name);
    if (!TYPES[ext]) { out.push({ name, error: 'цей тип файлу не підтримується' }); continue; }
    try {
      const st = await fs.promises.stat(src);
      if (!st.isFile()) throw new Error('це не файл');
      out.push({ name: name.replace(/\.[^.]+$/, ''), file: await copyIn(src, newName(ext)), kind: TYPES[ext][0], size: st.size });
    } catch (e) { log('media add', src, e); out.push({ name, error: e.message }); }
  }
  return out;
}
async function addFonts(paths) {
  const out = [];
  for (const src of paths) {
    const ext = extOf(src);
    if (!FONTS[ext]) continue;
    const st = await fs.promises.stat(src);
    if (!st.isFile() || st.size > 30e6) continue;
    const name = path.basename(src, path.extname(src)).replace(/[-_]+/g, ' ').replace(/\b(Regular|Normal|Book|Roman)\b/ig, '').replace(/\s+/g, ' ').trim() || 'Мій шрифт';
    out.push({ name, file: await copyIn(src, 'font-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6) + ext) });
  }
  return out;
}
// сторінка презентації, яку намалювало вікно пульта
async function savePage(file, bytes) {
  if (!/^pr-[a-z0-9]+-\d{3}(-t)?\.jpg$/.test(String(file))) throw new Error('bad name');
  await writeIn(bytes, file);
  return true;
}
async function remove(file) { try { await fs.promises.unlink(pathOf(file)); } catch {} return true; }
const missing = files => (files || []).filter(f => { try { return !fs.existsSync(pathOf(f)); } catch { return true; } });

// ---------- Фонове фото ----------
// Раніше фото лежало просто в базі (мегабайти тексту), і кожен клік пересилав його між вікнами.
const hash = buf => crypto.createHash('sha1').update(buf).digest('hex').slice(0, 14);
/** Фото з пульта (вже зменшене під екран) → адреса */
async function saveBackground(bytes, ext) {
  if (!['jpg', 'png', 'webp', 'gif'].includes(ext)) throw new Error('bad type');
  const buf = Buffer.from(bytes);
  return url(await writeIn(buf, `bg-${hash(buf)}.${ext}`));
}
/** Дані старої версії: фото з бази переносимо у файл */
function moveBackgroundOut(data) {
  const st = data && data.settings && data.settings.style;
  const m = st && typeof st.bgImage === 'string' && /^data:image\/([a-z+]+);base64,/.exec(st.bgImage.slice(0, 40));
  if (!m) return data;
  try {
    const buf = Buffer.from(st.bgImage.slice(m[0].length), 'base64');
    const file = `bg-${hash(buf)}.${m[1].replace('jpeg', 'jpg')}`;
    fs.mkdirSync(mediaDir(), { recursive: true });
    if (!fs.existsSync(pathOf(file))) fs.writeFileSync(pathOf(file), buf);
    st.bgImage = url(file);
    log('Фонове фото перенесено у файл', file);
  } catch (e) { log('фонове фото', e); }   // не вийшло — лишається в базі й працює, як раніше
  return data;
}

module.exports = { register, serve, extsOf, pathOf, url, add, addFonts, savePage, remove, missing, saveBackground, moveBackgroundOut, FONT_EXTS: Object.keys(FONTS).map(e => e.slice(1)) };

// Файли-зразки для перевірок: фото, відео, музика, PDF, пісенники. Потрібен ffmpeg.
// node tests/fixtures.js ПАПКА
'use strict';
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const { execFileSync } = require('child_process');
const dir = process.argv[2];
if (!dir) { console.error('Вкажіть папку: node tests/fixtures.js ПАПКА'); process.exit(1); }
const sub = n => { const d = path.join(dir, n); fs.mkdirSync(d, { recursive: true }); return d; };
const ff = (...a) => execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...a]);

// ---------- фото й відео ----------
const M = sub('mediatest');
const pic = (name, size, src) => ff('-f', 'lavfi', '-i', `${src}=size=${size}:rate=1`, '-frames:v', '1', '-q:v', '3', path.join(M, name));
pic('photo1.jpg', '1920x1080', 'testsrc2'); pic('photo2.jpg', '1600x1200', 'smptebars'); pic('vertical.jpg', '1080x1920', 'testsrc2');
const clip = (name, size, sec, ...enc) => ff('-f', 'lavfi', '-i', `testsrc2=size=${size}:rate=25`, '-f', 'lavfi', '-i', 'sine=frequency=330', '-t', String(sec), ...enc, path.join(M, name));
const h264 = ['-c:v', 'libx264', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-movflags', '+faststart'];
clip('video.mp4', '1280x720', 8, ...h264); clip('vertical.mp4', '720x1280', 4, ...h264);
clip('old.avi', '320x240', 1, '-c:v', 'msvideo1', '-pix_fmt', 'rgb555le', '-c:a', 'pcm_s16le');
fs.writeFileSync(path.join(M, 'nope.txt'), 'це не фото');

// ---------- музика ----------
const mus = sub('mus');
['Акустика', 'Фортепіано', 'Скрипка'].forEach((n, i) => ff('-f', 'lavfi', '-i', `sine=frequency=${220 + i * 110}`, '-t', '40', '-c:a', 'libmp3lame', '-b:a', '64k', path.join(mus, `${i + 1} ${n}.mp3`)));

// ---------- PDF ----------
function pdf(pages, w, h) {
  const obj = [], add = s => obj.push(s);
  add('<< /Type /Catalog /Pages 2 0 R >>');
  add(`<< /Type /Pages /Count ${pages} /Kids [${Array.from({ length: pages }, (_, i) => `${4 + i * 2} 0 R`).join(' ')}] >>`);
  add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>');
  for (let i = 0; i < pages; i++) {
    add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${w} ${h}] /Resources << /Font << /F1 3 0 R >> >> /Contents ${5 + i * 2} 0 R >>`);
    const s = `0.${i + 1} 0.3 0.6 rg 0 0 ${w} ${h} re f 1 g BT /F1 72 Tf 60 ${h / 2} Td (Slide ${i + 1}) Tj ET`;
    add(`<< /Length ${s.length} >>\nstream\n${s}\nendstream`);
  }
  let out = '%PDF-1.4\n'; const at = [];
  obj.forEach((o, i) => { at.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const x = out.length;
  out += `xref\n0 ${obj.length + 1}\n0000000000 65535 f \n` + at.map(a => String(a).padStart(10, '0') + ' 00000 n \n').join('');
  return out + `trailer\n<< /Size ${obj.length + 1} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF\n`;
}
const P = sub('prestest');
for (const [n, k, w, h] of [['Проповідь.pdf', 6, 960, 540], ['Проповідь (PDF).pdf', 6, 960, 540], ['Оголошення 4x3.pdf', 3, 720, 540]]) fs.writeFileSync(path.join(P, n), pdf(k, w, h), 'latin1');
fs.writeFileSync(path.join(P, 'nothing.txt'), 'нічого');

// ---------- пісенники VisioBible ----------
function vbm(title, songs) {
  const u32 = n => { const b = Buffer.alloc(4); b.writeUInt32LE(n); return b; };
  const str = s => { const t = Buffer.from(s, 'utf16le'), b = Buffer.alloc(2); b.writeUInt16LE(s.length); return Buffer.concat([b, t]); };
  const body = Buffer.concat([str(title), str(''), str(''), str(''), str(''), u32(songs.length),
    ...songs.map(s => Buffer.concat([str(s.title), str(''), str(s.author || ''), str(''), str(''), str(''), u32(s.parts.length), ...s.parts.map(([k, t]) => Buffer.concat([str(k), str(t), u32(0)]))])), u32(0)]);
  const z = zlib.deflateSync(body), head = Buffer.alloc(72);
  head.write('VisioBibleModule', 0, 'latin1'); head.writeUInt32LE(1, 16); head.writeUInt32LE(z.length, 20); head.writeUInt32LE(body.length, 24);
  return Buffer.concat([head, str('п'), str(title), z, u32(0)]);
}
const V = sub('vbmtest');
const pv = vbm('Пісні Відродження', [
  { title: 'Велика благодать', parts: [['1', 'Велика благодать Христа\nСпасла мене колись'], ['2', 'Ще другий куплет\nпро Божу любов'], ['Приспів', 'Алилуя, алилуя\nСлава Тобі']] },
  { title: 'Святий, святий, святий', parts: [['1', 'Святий, святий, святий\nГосподь наш Бог'], ['Вступ x2', ''], ['Тег', 'Святий Господь\nСвятий Господь']] },
  { title: 'В Тебе я нуждаюсь', author: 'M.Worship', parts: [['1', 'Вот моё сердце здесь\nИду к Тебе как есть']] }
]);
fs.writeFileSync(path.join(V, 'pv.vbm'), pv);
fs.writeFileSync(path.join(V, 'big.vbm'), vbm('Великий збірник', Array.from({ length: 3000 }, (_, i) => ({ title: `Пісня ${i + 1}`, parts: [['1', `Рядок пісні ${i + 1}\nслова прославлення`], ['Приспів', 'Слава Тобі\nна віки']] }))));
fs.writeFileSync(path.join(V, 'broken.vbm'), pv.subarray(0, pv.length - 40));
fs.writeFileSync(path.join(V, 'fake.vbm'), Buffer.from('це зовсім інший файл, не збірник'.repeat(10)));
console.log('Зразки готові:', dir);

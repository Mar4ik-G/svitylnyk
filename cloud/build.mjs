// Складає сторінку проповідника в cloud/dist: власні файли + спільні модулі й Біблії з програми.
import { cpSync, mkdirSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const here = path.dirname(fileURLToPath(import.meta.url)), root = path.join(here, '..'), out = path.join(here, 'dist');
rmSync(out, { recursive: true, force: true });
mkdirSync(path.join(out, 'bibles'), { recursive: true });
cpSync(path.join(here, 'page'), out, { recursive: true });
for (const f of ['bibleref.js', 'biblesearch.js', 'presorder.js']) cpSync(path.join(root, 'src', f), path.join(out, f));
cpSync(path.join(root, 'src/vendor/pdfjs'), path.join(out, 'pdfjs'), { recursive: true });
// Лише переклади з вільною ліцензією (див. README). Огієнка на публічний сайт не викладаємо:
// проповідник вибирає «Як у церкві», а текст програма бере зі свого перекладу.
for (const f of ['uk_kulish.json', 'uk_npu.json', 'ru_synodal.json']) cpSync(path.join(root, 'bibles', f), path.join(out, 'bibles', f));

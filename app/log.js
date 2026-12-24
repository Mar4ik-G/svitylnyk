// Журнал: рядки збираємо й дописуємо у файл гуртом, щоб диск не гальмував показ.
// Помилки й вихід записуємо одразу — у журналі має бути видно, що сталося перед збоєм.
'use strict';
const fs = require('fs');
const path = require('path');
const { logFile } = require('./paths');

const LIMIT = 2 * 1024 * 1024;
let lines = [], timer = null;

const text = a => (a && a.stack) || (a && typeof a === 'object' ? JSON.stringify(a) : String(a));

function flush() {
  clearTimeout(timer); timer = null;
  if (!lines.length) return;
  const chunk = lines.join(''); lines = [];
  try {
    const f = logFile();
    fs.mkdirSync(path.dirname(f), { recursive: true });
    try { if (fs.statSync(f).size > LIMIT) fs.renameSync(f, f + '.old'); } catch {}
    fs.appendFileSync(f, chunk);
  } catch {}
}
function log(...args) {
  lines.push(new Date().toISOString() + ' ' + args.map(text).join(' ') + '\n');
  if (process.env.SV_TEST) console.log('LOG', ...args);
  if (args.some(a => a instanceof Error) || lines.length > 200) flush();
  else if (!timer) { timer = setTimeout(flush, 1000); timer.unref?.(); }
}

process.on('uncaughtException', e => log('uncaughtException', e));
process.on('unhandledRejection', e => log('unhandledRejection', e instanceof Error ? e : new Error(String(e))));
process.on('exit', flush);

module.exports = log;
module.exports.flush = flush;

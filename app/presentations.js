// Презентації → PDF (сторінки малює вже вікно пульта).
'use strict';
const { execFile } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const log = require('./log');
const { isFile } = require('./files');

// PDF відкривається напряму; PowerPoint/Keynote/OpenDocument спершу перетворюються на PDF
// тим, що є на комп'ютері: PowerPoint (Windows), Keynote або PowerPoint (Mac), LibreOffice (будь-де).
const PRES_EXT = ['.pdf', '.pptx', '.ppt', '.pps', '.ppsx', '.pptm', '.key', '.odp'];
const run = (cmd, args, opts = {}) => new Promise((res, rej) => {
  execFile(cmd, args, { timeout: 180000, windowsHide: true, maxBuffer: 4 << 20, ...opts }, (err, stdout, stderr) => err ? rej(Object.assign(err, { stderr: String(stderr || '') })) : res(String(stdout || '')));
});
function findSoffice() {
  const c = process.platform === 'win32'
    ? ['C:\\Program Files\\LibreOffice\\program\\soffice.exe', 'C:\\Program Files (x86)\\LibreOffice\\program\\soffice.exe']
    : process.platform === 'darwin' ? ['/Applications/LibreOffice.app/Contents/MacOS/soffice']
    : ['/usr/bin/soffice', '/usr/local/bin/soffice', '/usr/bin/libreoffice', '/snap/bin/libreoffice'];
  return c.find(isFile);
}
const hasData = f => { try { return fs.statSync(f).size > 0; } catch { return false; } };
async function viaPowerPointWin(src, out) {
  const ps = [
    "$ErrorActionPreference='Stop'",
    '$pp = New-Object -ComObject PowerPoint.Application',
    '$p = $pp.Presentations.Open($env:SV_IN, -1, 0, 0)',
    'try { $p.SaveAs($env:SV_OUT, 32) } finally { $p.Close() }',
    'if ($pp.Presentations.Count -eq 0) { $pp.Quit() }'
  ].join('; ');
  await run('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', ps], { env: { ...process.env, SV_IN: src, SV_OUT: out } });
}
async function viaAppleScript(app, src, out) {
  const scr = app === 'Keynote'
    ? ['on run argv', 'tell application "Keynote"', 'set d to open (POSIX file (item 1 of argv))', 'export d to (POSIX file (item 2 of argv)) as PDF', 'close d saving no', 'end tell', 'end run']
    : ['on run argv', 'tell application "Microsoft PowerPoint"', 'open (POSIX file (item 1 of argv))', 'save active presentation in (POSIX file (item 2 of argv)) as save as PDF', 'close active presentation saving no', 'end tell', 'end run'];
  const args = []; for (const l of scr) args.push('-e', l);
  await run('osascript', [...args, src, out]);
}
async function viaLibreOffice(soffice, src, dir) {
  const profile = 'file:///' + path.join(os.tmpdir(), 'svitylnyk-lo').replace(/\\/g, '/').replace(/^\/+/, '');
  await run(soffice, [`-env:UserInstallation=${profile}`, '--headless', '--norestore', '--convert-to', 'pdf', '--outdir', dir, src]);
  return path.join(dir, path.basename(src).replace(/\.[^.]+$/, '') + '.pdf');
}
async function presToPdf(src) {
  src = String(src);
  const ext = path.extname(src).toLowerCase();
  if (!PRES_EXT.includes(ext)) throw new Error('цей тип файлу не підтримується');
  if (!fs.statSync(src).isFile()) throw new Error('це не файл');
  const name = path.basename(src).replace(/\.[^.]+$/, '');
  if (ext === '.pdf') return { name, data: await fs.promises.readFile(src), via: 'pdf' };
  const dir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'svpres-'));
  const out = path.join(dir, 'slides.pdf');
  // окрема копія з простою назвою — так надійніше для PowerPoint/Keynote/LibreOffice
  const inp = path.join(dir, 'presentation' + ext);
  await fs.promises.copyFile(src, inp);
  const tries = [];
  if (process.platform === 'win32') tries.push(['PowerPoint', () => viaPowerPointWin(inp, out).then(() => out)]);
  if (process.platform === 'darwin') {
    if (ext === '.key' || fs.existsSync('/Applications/Keynote.app')) tries.push(['Keynote', () => viaAppleScript('Keynote', inp, out).then(() => out)]);
    if (ext !== '.key' && fs.existsSync('/Applications/Microsoft PowerPoint.app')) tries.push(['PowerPoint', () => viaAppleScript('PowerPoint', inp, out).then(() => out)]);
  }
  const so = findSoffice();
  if (so && ext !== '.key') tries.push(['LibreOffice', () => viaLibreOffice(so, inp, dir)]);
  const errs = [];
  try {
    for (const [via, fn] of tries) {
      try { const f = await fn(); if (hasData(f)) return { name, data: await fs.promises.readFile(f), via }; errs.push(via + ': не створив PDF'); }
      catch (e) { log('pres convert', via, e.message, e.stderr || ''); errs.push(via); }
    }
  } finally { fs.promises.rm(dir, { recursive: true, force: true }).catch(() => {}); }
  const err = new Error('NEED_PDF'); err.detail = errs.join(', '); throw err;
}

module.exports = { toPdf: presToPdf, EXTS: PRES_EXT.map(e => e.slice(1)) };

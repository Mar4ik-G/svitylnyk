// Керування з телефону: маленький вебсервер у локальній мережі.
// Телефон лише надсилає команди («показати», «далі»…), а виконує їх пульт — тож стан завжди один.
// Доступ — за 6-значним кодом (у QR-коді він уже є). Телефон нічого не редагує.
'use strict';
const http = require('http');
const os = require('os');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.otf': 'font/otf',
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.gif': 'image/gif', '.svg': 'image/svg+xml', '.ico': 'image/x-icon'
};
// які файли з src/ можна віддавати телефону
const STATIC = /^\/(remote\/[a-z0-9.-]+|render\.(js|css)|icons\.js|screenfonts\.css|fonts\.css|sfonts\/[a-z0-9.-]+\.woff2|fonts\/[a-z0-9.-]+\.woff2)$/i;

function lanAddresses() {
  const out = [];
  for (const [name, list] of Object.entries(os.networkInterfaces())) {
    for (const a of list || []) {
      if (a.family !== 'IPv4' && a.family !== 4) continue;
      if (a.internal || a.address.startsWith('169.254.')) continue;
      out.push({ name, address: a.address });
    }
  }
  // домашні/церковні мережі — першими
  const rank = ip => /^192\.168\./.test(ip) ? 0 : /^10\./.test(ip) ? 1 : /^172\.(1[6-9]|2\d|3[01])\./.test(ip) ? 2 : 3;
  return out.sort((a, b) => rank(a.address) - rank(b.address));
}

function deviceName(ua = '') {
  if (/iPhone/.test(ua)) return 'iPhone';
  if (/iPad/.test(ua)) return 'iPad';
  if (/Android/.test(ua)) { const m = ua.match(/Android [^;]*;\s*([^;)]+?)(?:\sBuild|\))/); return m && m[1] && !/^wv$|^K$/.test(m[1].trim()) ? m[1].trim() : 'Android'; }
  if (/Macintosh/.test(ua)) return 'Mac';
  if (/Windows/.test(ua)) return 'Windows';
  return 'Пристрій';
}

function createRemote({ srcDir, mediaPath, log, exec, onClients }) {
  let server = null, port = 0, pin = '', secret = '';
  let stateJson = '{}', styleJson = '{}';
  const streams = new Set();            // SSE-з'єднання
  const fails = new Map();              // ip -> {n, until}

  const cookieOf = req => { const m = /(?:^|;\s*)svr=([a-f0-9]{32})/.exec(req.headers.cookie || ''); return m ? m[1] : ''; };
  const sessionKey = () => crypto.createHmac('sha256', secret).update(pin).digest('hex').slice(0, 32);
  const authed = req => { const c = cookieOf(req); return !!c && c === sessionKey(); };

  function clients() {
    const list = [];
    for (const s of streams) list.push({ name: s.name, ip: s.ip, since: s.since });
    return list;
  }
  let clientsTimer = null;
  const reportClients = () => { clearTimeout(clientsTimer); clientsTimer = setTimeout(() => onClients && onClients(clients()), 100); };

  function send(res, code, body, type = 'text/plain; charset=utf-8', extra = {}) {
    res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', ...extra });
    res.end(body);
  }
  function sendFile(res, file, cache) {
    fs.stat(file, (err, st) => {
      if (err || !st.isFile()) return send(res, 404, 'Not found');
      res.writeHead(200, { 'Content-Type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Content-Length': st.size, 'Cache-Control': cache ? 'max-age=86400' : 'no-store', 'X-Content-Type-Options': 'nosniff' });
      fs.createReadStream(file).pipe(res);
    });
  }
  function readBody(req, limit = 64 * 1024) {
    return new Promise((resolve, reject) => {
      let size = 0; const chunks = [];
      req.on('data', c => { size += c.length; if (size > limit) { reject(new Error('too big')); req.destroy(); } else chunks.push(c); });
      req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
      req.on('error', reject);
    });
  }
  const ipOf = req => String(req.socket.remoteAddress || '').replace(/^::ffff:/, '');

  async function handle(req, res) {
    const url = new URL(req.url, 'http://x');
    const p = url.pathname;
    const ip = ipOf(req);

    // вхід за кодом: /?k=123456 (з QR) або форма
    if (p === '/' || p === '/login') {
      let code = url.searchParams.get('k') || '';
      if (req.method === 'POST' && p === '/login') { try { code = (new URLSearchParams(await readBody(req, 2048))).get('k') || ''; } catch { return send(res, 400, 'Bad request'); } }
      if (code) {
        const f = fails.get(ip) || { n: 0, until: 0 };
        if (f.until > Date.now()) return send(res, 429, loginPage('Забагато спроб. Зачекайте хвилину.'), TYPES['.html']);
        const ok = code.replace(/\D/g, '').length === 6 && crypto.timingSafeEqual(Buffer.from(code.replace(/\D/g, '').padEnd(6, '0')), Buffer.from(pin));
        if (!ok) {
          f.n++; if (f.n >= 8) { f.until = Date.now() + 60e3; f.n = 0; } fails.set(ip, f);
          return send(res, 403, loginPage('Невірний код. Подивіться його на пульті: Налаштування → Керування з телефону.'), TYPES['.html']);
        }
        fails.delete(ip);
        return send(res, 303, '', 'text/plain', { Location: '/', 'Set-Cookie': `svr=${sessionKey()}; Path=/; HttpOnly; SameSite=Strict; Max-Age=31536000` });
      }
      if (!authed(req)) return send(res, 200, loginPage(''), TYPES['.html']);
      return sendFile(res, path.join(srcDir, 'remote', 'index.html'));
    }
    if (p === '/manifest.webmanifest') return send(res, 200, JSON.stringify({ name: 'Світильник — пульт', short_name: 'Світильник', display: 'standalone', background_color: '#0e1117', theme_color: '#0e1117', start_url: '/', icons: [{ src: '/remote/icon.png', sizes: '512x512', type: 'image/png' }] }), 'application/manifest+json');
    if (STATIC.test(p)) {
      if (!p.startsWith('/remote/') && !authed(req)) return send(res, 401, 'Потрібен код');
      return sendFile(res, path.join(srcDir, p.slice(1)), /\.(woff2|png)$/.test(p));
    }
    if (!authed(req)) return send(res, 401, JSON.stringify({ error: 'auth' }), 'application/json');

    if (p === '/events') {
      res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-store', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
      res.write('retry: 1500\n\n');
      const s = { res, ip, name: deviceName(req.headers['user-agent']), since: Date.now() };
      streams.add(s);
      res.write(`event: style\ndata: ${styleJson}\n\n`);
      res.write(`event: state\ndata: ${stateJson}\n\n`);
      req.on('close', () => { streams.delete(s); reportClients(); });
      reportClients();
      return;
    }
    if (p.startsWith('/m/')) {
      let f;
      try { f = mediaPath(decodeURIComponent(p.slice(3))); } catch { return send(res, 404, 'Not found'); }
      return sendFile(res, f, true);
    }
    if (p === '/api' && req.method === 'POST') {
      let cmd;
      try { cmd = JSON.parse(await readBody(req)); } catch { return send(res, 400, JSON.stringify({ error: 'bad json' }), 'application/json'); }
      if (!cmd || typeof cmd.cmd !== 'string') return send(res, 400, JSON.stringify({ error: 'no cmd' }), 'application/json');
      cmd.from = deviceName(req.headers['user-agent']);
      try {
        const r = await exec(cmd);
        return send(res, 200, JSON.stringify(r === undefined ? { ok: true } : r), 'application/json');
      } catch (e) {
        return send(res, 200, JSON.stringify({ error: e.message || String(e) }), 'application/json');
      }
    }
    send(res, 404, 'Not found');
  }

  function loginPage(err) {
    return `<!doctype html><html lang="uk"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>Світильник</title>
<style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#0e1117;color:#eef1f6;font:16px/1.45 -apple-system,system-ui,Segoe UI,Roboto,sans-serif}
form{width:min(340px,88vw);display:flex;flex-direction:column;gap:14px;text-align:center}h1{font-size:22px;margin:0}p{color:#98a2b3;margin:0;font-size:14px}
input{font:600 30px/1 ui-monospace,Menlo,monospace;letter-spacing:.3em;text-align:center;padding:14px;border-radius:12px;border:1px solid #2b3240;background:#161b24;color:#fff}
button{font:600 17px/1 inherit;padding:16px;border-radius:12px;border:0;background:#e8b54a;color:#1a1405}.e{color:#ff7a7a}</style></head>
<body><form method="post" action="/login"><h1>Світильник</h1><p>Введіть 6-значний код з пульта<br>(Налаштування → Керування з телефону)</p>
${err ? `<p class="e">${err}</p>` : ''}<input name="k" inputmode="numeric" autocomplete="one-time-code" maxlength="7" autofocus placeholder="••••••"><button>Увійти</button></form></body></html>`;
  }

  function broadcast(event, json) {
    for (const s of streams) { try { s.res.write(`event: ${event}\ndata: ${json}\n\n`); } catch {} }
  }
  setInterval(() => { for (const s of streams) { try { s.res.write(': ping\n\n'); } catch {} } }, 15000).unref();

  return {
    async start(newPin, newSecret, preferPort = 8800) {
      pin = String(newPin); secret = String(newSecret);
      if (server) return this.info();
      for (let p = preferPort; p < preferPort + 15; p++) {
        try {
          await new Promise((resolve, reject) => {
            const srv = http.createServer((req, res) => handle(req, res).catch(e => { log && log('remote', e); try { send(res, 500, 'Error'); } catch {} }));
            srv.keepAliveTimeout = 30000;
            srv.once('error', reject);
            srv.listen(p, '0.0.0.0', () => { server = srv; port = p; resolve(); });
          });
          break;
        } catch (e) { if (e.code !== 'EADDRINUSE' && e.code !== 'EACCES') throw e; }
      }
      if (!server) throw new Error('Не вдалося відкрити порт для телефону');
      log && log('remote: слухаю порт', port);
      return this.info();
    },
    stop() {
      for (const s of streams) { try { s.res.end(); } catch {} }
      streams.clear();
      if (server) { try { server.close(); } catch {} server = null; port = 0; }
      reportClients();
      return this.info();
    },
    // новий код — усі телефони мусять увійти заново
    setPin(newPin) {
      pin = String(newPin);
      for (const s of streams) { try { s.res.write('event: logout\ndata: {}\n\n'); s.res.end(); } catch {} }
      streams.clear(); reportClients();
      return this.info();
    },
    setState(json) { if (json !== stateJson) { stateJson = json; broadcast('state', json); } },
    setStyle(json) { if (json !== styleJson) { styleJson = json; broadcast('style', json); } },
    info() { return { running: !!server, port, addresses: lanAddresses(), clients: clients() }; }
  };
}

module.exports = { createRemote, lanAddresses };

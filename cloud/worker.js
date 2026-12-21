// Підготовка презентації за посиланням. Сховище — Cloudflare KV, усе саме зникає після терміну дії.
//   inv:<id>            запрошення { title, speaker, created, exp }
//   sub:<id>            надіслане проповідником { rev, at, name, pdf: {id, size, parts}, notes, inserts, order }
//   pdf:<id>:<pdf>:<k>  частини PDF (KV приймає до 25 МБ на запис)
// Створює й видаляє запрошення лише програма (ADMIN_KEY). Проповідник має тільки випадковий id з посилання.
const PART = 20 * 1024 * 1024, MAX_PARTS = 4, MAX_SUB = 400 * 1024;
const ID = /^[a-f0-9]{32}$/, PDF_ID = /^[a-f0-9]{16}$/;

const json = (x, status = 200) => new Response(JSON.stringify(x), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });
const fail = (status, error) => json({ error }, status);
const hex = n => [...crypto.getRandomValues(new Uint8Array(n))].map(x => x.toString(16).padStart(2, '0')).join('');
const str = (v, n) => String(v ?? '').replace(/[\u0000-\u0008\u000b-\u001f]/g, '').trim().slice(0, n);

async function isAdmin(req, env) {
  const given = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  if (!env.ADMIN_KEY || !given) return false;
  const h = async s => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
  const [a, b] = await Promise.all([h(given), h(String(env.ADMIN_KEY).trim())]);
  let d = 0; for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i];
  return d === 0;
}

const int = (v, a, b) => Number.isInteger(v) && v >= a && v <= b;
function cleanSub(x) {
  if (!x || typeof x !== 'object' || !x.pdf || !PDF_ID.test(x.pdf.id) || !int(x.pdf.parts, 1, MAX_PARTS) || !int(x.pdf.size, 1, PART * MAX_PARTS)) return null;
  const inserts = (Array.isArray(x.inserts) ? x.inserts : []).slice(0, 200)
    .filter(i => i && /^b[a-z0-9]{1,30}$/.test(i.id) && int(i.book, 0, 65) && int(i.ch, 1, 151) && int(i.v1, 1, 180) && int(i.v2, i.v1, 180) && /^builtin:[a-z_]+\.json$/.test(i.bibleId))
    .map(i => ({ id: i.id, bibleId: i.bibleId, church: !!i.church, book: i.book, ch: i.ch, v1: i.v1, v2: i.v2, joined: !!i.joined, after: 0 }));
  const tok = t => typeof t === 'string' && (/^p\d{1,3}$/.test(t) || inserts.some(i => i.id === t));
  const notes = {};
  for (const [k, v] of Object.entries(x.notes && typeof x.notes === 'object' ? x.notes : {})) if (tok(k) && str(v, 4000)) notes[k] = str(v, 4000);
  return { name: str(x.name, 120), pdf: { id: x.pdf.id, size: x.pdf.size, parts: x.pdf.parts }, notes, inserts, order: (Array.isArray(x.order) ? x.order : []).filter(tok).slice(0, 700) };
}

const dropPdf = (env, id, pdf) => Promise.all(Array.from({ length: pdf.parts }, (_, k) => env.KV.delete(`pdf:${id}:${pdf.id}:${k}`)));

async function api(req, env, url) {
  const parts = url.pathname.split('/').slice(2), m = req.method;

  if (parts[0] === 'ping' && m === 'GET') return await isAdmin(req, env) ? json({ ok: true }) : fail(403, 'Невірний ключ');

  if (parts[0] === 'invites' && parts.length === 1 && m === 'POST') {
    if (!await isAdmin(req, env)) return fail(403, 'Невірний ключ');
    const b = await req.json().catch(() => ({})) || {};
    const days = Math.max(1, Math.min(90, Math.round(+b.days) || 30));
    const id = hex(16), now = Date.now();
    const inv = { title: str(b.title, 120), speaker: str(b.speaker, 80), created: now, exp: Math.floor(now / 1000) + days * 86400 };
    await env.KV.put('inv:' + id, JSON.stringify(inv), { expiration: inv.exp });
    return json({ id, ...inv });
  }

  if (parts[0] !== 'i' || !ID.test(parts[1] || '')) return fail(404, 'Не знайдено');
  const id = parts[1], inv = await env.KV.get('inv:' + id, 'json');
  if (!inv) return fail(404, 'Посилання не діє');
  const sub = () => env.KV.get('sub:' + id, 'json');

  if (parts.length === 2 && m === 'GET') return json({ ...inv, sub: await sub() });

  if (parts.length === 2 && m === 'DELETE') {
    if (!await isAdmin(req, env)) return fail(403, 'Невірний ключ');
    const s = await sub();
    if (s) await dropPdf(env, id, s.pdf);
    await env.KV.delete('sub:' + id); await env.KV.delete('inv:' + id);
    return json({ ok: true });
  }

  if (parts[2] === 'pdf' && parts.length === 5 && PDF_ID.test(parts[3]) && /^\d$/.test(parts[4]) && +parts[4] < MAX_PARTS) {
    const key = `pdf:${id}:${parts[3]}:${parts[4]}`;
    if (m === 'GET') {
      const body = await env.KV.get(key, 'stream');
      return body ? new Response(body, { headers: { 'Content-Type': 'application/octet-stream', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } }) : fail(404, 'Файл не знайдено');
    }
    if (m === 'PUT') {
      if (+(req.headers.get('Content-Length') || 0) > PART) return fail(413, 'Файл завеликий');
      const buf = await req.arrayBuffer();
      if (!buf.byteLength || buf.byteLength > PART) return fail(413, 'Файл завеликий');
      if (parts[4] === '0' && !new TextDecoder('latin1').decode(buf.slice(0, 1024)).includes('%PDF-')) return fail(415, 'Це не PDF');
      // щоб посиланням не заповнили сховище
      const n = +(await env.KV.get('cnt:' + id) || 0);
      if (n >= 60) return fail(429, 'Забагато завантажень за цим посиланням. Попросіть нове.');
      await env.KV.put('cnt:' + id, String(n + 1), { expiration: inv.exp });
      await env.KV.put(key, buf, { expiration: inv.exp });
      return json({ ok: true });
    }
  }

  if (parts[2] === 'sub' && parts.length === 3 && m === 'PUT') {
    const text = await req.text();
    if (text.length > MAX_SUB) return fail(413, 'Забагато тексту в нотатках');
    let s; try { s = cleanSub(JSON.parse(text)); } catch { s = null; }
    if (!s) return fail(400, 'Неправильні дані');
    const old = await sub();
    const next = { ...s, rev: (old ? old.rev : 0) + 1, at: Date.now() };
    await env.KV.put('sub:' + id, JSON.stringify(next), { expiration: inv.exp });
    if (old && old.pdf.id !== next.pdf.id) await dropPdf(env, id, old.pdf);
    return json({ rev: next.rev, at: next.at });
  }
  return fail(404, 'Не знайдено');
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(req);
    try { return await api(req, env, url); } catch (e) { console.error(e); return fail(500, 'Помилка сервера. Спробуйте ще раз.'); }
  }
};

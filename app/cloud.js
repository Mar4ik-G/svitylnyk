// Зв'язок із сайтом для підготовки презентацій (папка cloud/). Лише запити; логіка — у src/invites.js.
'use strict';
const PART = 20 * 1024 * 1024, MAX_PARTS = 4;

function baseUrl(raw) {
  let u;
  try { u = new URL(/^https?:\/\//i.test(raw) ? raw : 'https://' + raw); } catch { throw new Error('Неправильна адреса сайту'); }
  const local = ['localhost', '127.0.0.1'].includes(u.hostname);
  if (u.protocol !== 'https:' && !local) throw new Error('Адреса має починатися з https://');
  return u.origin;
}

function createCloud(fetchFn) {
  async function call(cfg, path, { method = 'GET', body, admin = false, ms = 20000 } = {}) {
    const headers = {};
    if (admin) headers.Authorization = 'Bearer ' + String(cfg.key || '').trim();
    if (body) headers['Content-Type'] = 'application/json';
    let r;
    const url = baseUrl(String(cfg.url || '').trim()) + path;
    try { r = await fetchFn(url, { method, headers, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(ms) }); }
    catch { throw new Error('Немає зв’язку із сайтом. Перевірте інтернет і адресу.'); }
    if (!r.ok) {
      const e = new Error((await r.json().catch(() => ({}))).error || `Сайт відповів помилкою (${r.status})`);
      e.status = r.status; throw e;
    }
    return r;
  }
  const idOk = id => { if (!/^[a-f0-9]{32}$/.test(id)) throw new Error('bad id'); return id; };
  return {
    ping: async cfg => (await call(cfg, '/api/ping', { admin: true })).json(),
    create: async (cfg, inv) => {
      const r = await (await call(cfg, '/api/invites', { method: 'POST', admin: true, body: inv })).json();
      return { ...r, link: `${baseUrl(cfg.url)}/#${idOk(r.id)}` };
    },
    // null — посилання вже не діє
    status: async (cfg, id) => { try { return await (await call(cfg, '/api/i/' + idOk(id))).json(); } catch (e) { if (e.status === 404) return null; throw e; } },
    remove: async (cfg, id) => { await call(cfg, '/api/i/' + idOk(id), { method: 'DELETE', admin: true }); return true; },
    pdf: async (cfg, id, pdf) => {
      if (!pdf || !/^[a-f0-9]{16}$/.test(pdf.id) || !(pdf.parts >= 1 && pdf.parts <= MAX_PARTS)) throw new Error('Неправильні дані презентації');
      const bufs = []; let size = 0;
      for (let k = 0; k < pdf.parts; k++) {
        const b = Buffer.from(await (await call(cfg, `/api/i/${idOk(id)}/pdf/${pdf.id}/${k}`, { ms: 180000 })).arrayBuffer());
        size += b.length; if (b.length > PART) throw new Error('Файл завеликий'); bufs.push(b);
      }
      if (size !== pdf.size) throw new Error('Файл завантажився не повністю. Спробуйте ще раз.');
      return new Uint8Array(Buffer.concat(bufs));
    }
  };
}
module.exports = { createCloud, baseUrl };

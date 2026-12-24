// Помилки: ніколи не «падаємо» — записуємо в журнал, повідомляємо й працюємо далі.
import { toast } from './dialogs.js';

let lastErrToast = 0;
export function reportError(err) {
  window.__errCount = (window.__errCount || 0) + 1;
  const msg = (err && (err.stack || err.message)) || String(err);
  try { api.log(msg); } catch {}
  console.error(err);
  if (Date.now() - lastErrToast > 4000) { lastErrToast = Date.now(); toast('Сталася дрібна помилка, але програма працює далі. Її записано в журнал.', { err: true }); }
}
// обгортка для обробників кнопок
export const guard = fn => function (...a) { try { const r = fn.apply(this, a); if (r && r.catch) r.catch(reportError); return r; } catch (e) { reportError(e); } };

window.addEventListener('error', e => reportError(e.error || e.message));
window.addEventListener('unhandledrejection', e => reportError(e.reason));

// Збереження бази й стану пульта.
import { app } from './state.js';
import { $ } from './util.js';
import { toast } from './dialogs.js';
import { pushRemote } from './phone.js';

const SOON = 300, LATER = 2500;   // мс
let timer = null, due = 0, saving = false, again = false, fails = 0;

function setSaveState(kind, text) { const el = $('saveState'); el.className = 'save ' + kind; el.textContent = text; }
function plan(ms) {
  const at = Date.now() + ms;
  if (timer && due <= at && ms === LATER) return;   // раніше збереження вже заплановано
  clearTimeout(timer); due = at;
  timer = setTimeout(run, ms);
}
/** Зберегти зміни. immediate — не чекати, поки оператор допише. */
export function save(immediate) {
  pushRemote();
  setSaveState('busy', 'Зберігаю…');
  plan(immediate ? 0 : SOON);
}
/** Історія й статистика показів: зберігаємо згодом, щоб під час показу диск і процесор були вільні. */
export function saveLater() { plan(LATER); }

async function run() {
  timer = null;
  if (saving) { again = true; return; }
  saving = true;
  try {
    // рядок, а не об'єкт: так великі бібліотеки передаються між процесами в рази швидше
    await api.saveData(JSON.stringify(app.data), app.data.songs.length);
    fails = 0;
    setSaveState('ok', 'Усе збережено');
  } catch (e) {
    fails++;
    api.log('Помилка збереження: ' + (e && e.message));
    setSaveState('err', 'Не вдалося зберегти — повторюю…');
    if (fails === 3) toast('Не вдається зберегти дані. Перевірте, чи є місце на диску. Програма пробуватиме далі.', { err: true, ms: 8000 });
    setTimeout(() => save(true), Math.min(10000, 1000 * fails));
  } finally {
    saving = false;
    if (again) { again = false; plan(0); }
  }
}
/** Вихід або перезавантаження вікна: дописати все, доки процес живий. */
export function flushSave() {
  clearTimeout(timer); timer = null;
  try { return api.saveDataSync(JSON.stringify(app.data), app.data.songs.length); } catch { return false; }
}
window.flushSave = flushSave;   // викликає головний процес перед виходом
window.addEventListener('beforeunload', () => { if (app.data) flushSave(); });

/** Стан пульта — щоб після збою вікна відкрити те саме місце. */
export function pushSession() {
  const { current, sel, selEnd, live, hidden, black, planPos } = app;
  api.setSession({ current, sel, selEnd, live, hidden, black, planPos });
  if (current) app.data.settings.lastItem = current;
}

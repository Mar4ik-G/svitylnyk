// Зв'язок із потоком пошуку в Біблії (src/workers/bible.js).
import { app } from './state.js';

export const bibleUrl = id => `svmedia://bible/${encodeURIComponent(id)}?${(app.bibleList.find(b => b.id === id) || {}).v || 0}`;

class Thread {
  constructor() { this.worker = null; this.waiting = new Map(); this.seq = 0; this.list = ''; }
  start() {
    this.worker = new Worker('workers/bible.js'); this.list = '';
    this.worker.onmessage = ({ data: { id, value, error } }) => {
      const w = this.waiting.get(id); if (!w) return;
      this.waiting.delete(id);
      if (error) w.reject(new Error(error)); else w.resolve(value);
    };
    // потік упав — тим, хто чекає, відповідаємо помилкою, а наступний запит запустить новий
    this.worker.onerror = e => { this.worker = null; for (const w of this.waiting.values()) w.reject(new Error(e.message || 'пошук зупинився')); this.waiting.clear(); };
  }
  send(op, args) {
    return new Promise((resolve, reject) => {
      const id = ++this.seq;
      this.waiting.set(id, { resolve, reject });
      this.worker.postMessage({ id, op, args });
    });
  }
  call(op, args) {
    if (!this.worker) this.start();
    const list = app.bibleList.map(b => ({ ...b, url: bibleUrl(b.id) })), key = list.map(b => b.url).join();
    if (key !== this.list) { this.list = key; this.send('setList', list).catch(() => {}); }
    return this.send(op, args);
  }
}
// окремі потоки: побудова індексу цитат (~1 с) не затримує пошук оператора
const searching = new Thread(), listening = new Thread();

export const searchBible = args => searching.call('search', args);
export const warmSearch = display => searching.call('warm', { display });
export const findQuote = (text, before) => listening.call('quote', { text, before });

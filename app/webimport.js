// Текст пісні зі сторінки сайту: відкриваємо її в прихованому вікні й беремо слова.
'use strict';
const { BrowserWindow } = require('electron');
const log = require('./log');

module.exports = async function importFromUrl(url) {
  url = String(url || '').trim();
  if (!url) return { ok: false, error: 'порожнє посилання' };
  if (!/^https?:\/\//i.test(url)) url = 'https://' + url;
  let win;
  try {
    new URL(url);
    win = new BrowserWindow({ show: false, webPreferences: { javascript: true, images: false, backgroundThrottling: false } });
    win.webContents.setAudioMuted(true);
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    win.webContents.setUserAgent(win.webContents.getUserAgent().replace(/Electron\/\S+\s?/, '').replace(/svitylnyk\/\S+\s?/i, ''));
    await Promise.race([
      win.loadURL(url),
      new Promise((_, rej) => setTimeout(() => rej(new Error('сайт не відповідає 25 секунд')), 25000))
    ]);
    let result = null;
    for (let i = 0; i < 12; i++) {
      result = await win.webContents.executeJavaScript(`(() => {
        const pick = sel => { const el = document.querySelector(sel); return el ? el.innerText : ''; };
        const sels = ['#music_text', 'pre#music_text', '.music_text', 'pre.chord-text', '.song-text', '.lyrics', '.song__text', 'pre'];
        let text = '';
        for (const s of sels) { text = pick(s); if (text && text.trim().length > 20) break; }
        const h1 = document.querySelector('h1');
        const og = document.querySelector('meta[property="og:title"]');
        return { text, title: (h1 && h1.innerText.trim()) || (og && og.content) || document.title, body: document.body ? document.body.innerText : '' };
      })()`);
      if (result.text && result.text.trim().length > 20) break;
      await new Promise(r => setTimeout(r, 500));
    }
    return { ok: true, url, title: result.title || '', text: result.text || '', body: result.text ? '' : (result.body || '').slice(0, 20000) };
  } catch (e) {
    log('Імпорт', url, e);
    const msg = /ERR_INTERNET_DISCONNECTED/.test(e.message) ? 'немає інтернету' : /ERR_NAME_NOT_RESOLVED|ERR_ADDRESS|Invalid URL/.test(e.message) ? 'неправильна адреса сайту' : /ERR_/.test(e.message) ? 'немає зв’язку з сайтом (перевірте інтернет і адресу)' : e.message;
    return { ok: false, error: msg };
  } finally {
    if (win && !win.isDestroyed()) win.destroy();
  }
};

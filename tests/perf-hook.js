// Підключається через «electron -r»: ловить мить, коли пульт готовий до роботи.
const { app } = require('electron');
let done; global.__svStartup = new Promise(r => { done = r; });
app.on('web-contents-created', (_e, wc) => {
  wc.once('dom-ready', () => {
    if (!/control\.html/.test(wc.getURL())) return;
    const t = setInterval(async () => {
      let ok = false;
      // init() підставляє переклади, а останнім кроком малює слайди (або вітання)
      try { ok = await wc.executeJavaScript(`!!document.querySelector('#bibleSel option') && !!document.querySelector('#slides > *') && document.querySelector('#saveState').className !== 'save'`); } catch {}
      if (ok) { clearInterval(t); done(Math.round(Date.now() - process.getCreationTime())); }
    }, 10);
  });
});

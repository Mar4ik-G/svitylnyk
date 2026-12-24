// Пульт на телефоні/планшеті: вибір режиму, режим «Проповідник» (лише Біблія), нотатки до слайдів.
// Запуск: SV_TEST=1 SV_USERDATA=$(mktemp -d) SV_TEST_FILE=$PWD/tests/remote-modes.js electron . --no-sandbox
const fs = require('fs');
const { BrowserWindow } = require('electron');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const snap = require('./shot.js');
module.exports = async ({ control, output, quitSafely }) => {
  const js = c => control().webContents.executeJavaScript(`(async () => { ${c} })()`);
  const res = []; const check = (n, ok, i = '') => { res.push(!!ok); console.log(`${ok ? '✅' : '❌'} ${n}${i !== '' ? ' — ' + i : ''}`); };
  await js(`closeHelp(); $('helpModal').classList.add('hidden');
    const pg = k => ({ f: 'test/p-00' + k + '.jpg', t: 'test/p-00' + k + '.jpg', w: 1920, h: 1080 });
    data.presentations.push({ id: 'ptest', name: 'Неділя', pages: [1, 2, 3].map(pg), inserts: [], skip: {}, notes: { p0: 'Вітання гостей.\\nОголошення про обід' } });
    normalizeData(data); data.settings.remoteEnabled = true; await applyRemote();`);
  const port = await js(`return remoteInfoCache.port`), pin = await js(`return data.settings.remotePin`);
  const tab = new BrowserWindow({ width: 820, height: 1180, show: true, webPreferences: { backgroundThrottling: false, partition: 'tablet-modes' } });
  tab.webContents.setUserAgent('Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1');
  await tab.loadURL(`http://127.0.0.1:${port}/?k=${pin}`); await sleep(1500);
  const tj = c => tab.webContents.executeJavaScript(`(async () => { ${c} })()`);
  const shot = n => snap(tab, `modes-${n}`);

  // 1) перший запуск — вибір режиму
  check('Перший запуск: вибір із двох режимів', await tj(`return document.querySelectorAll('.choice').length === 2 && document.body.classList.contains('choosing')`));
  check('Поки не вибрано, вкладок і кнопок керування не видно', await tj(`return getComputedStyle(document.querySelector('#tabs')).display === 'none' && getComputedStyle(document.querySelector('.ctl')).display === 'none'`));
  await shot('1-chooser');

  // 2) режим «Проповідник»
  await tj(`document.querySelector('[data-mode="bible"]').click()`); await sleep(1200);
  check('Режим «Біблія»: вкладок немає, кнопки великі', await tj(`return document.body.classList.contains('mode-bible') && getComputedStyle(document.querySelector('#tabs')).display === 'none' && document.querySelector('#bNext').offsetHeight >= 70`));
  check('Кнопки «Вимкнути екран» немає, «Сховати» є', await tj(`return getComputedStyle(document.querySelector('#bBlack')).display === 'none' && document.querySelector('#bHide').offsetHeight > 0`));
  check('Пошук і всі 66 книг', await tj(`return !!document.querySelector('#prQ') && document.querySelectorAll('.pr-book').length === 66`));
  await shot('2-preach');
  await tj(`document.querySelector('#prQ').value = 'Ів 3:16'; document.querySelector('#prGo').click()`); await sleep(1200);
  check('«Ів 3:16» відкриває розділ із виділеним віршем', await tj(`return document.querySelectorAll('.sl').length >= 36 && !!document.querySelector('.sl.sel')`));
  await tj(`document.querySelectorAll('.sl')[15].click()`); await sleep(900);
  check('Натиснув вірш 16 — він на екрані', await js(`return live.key.startsWith('bible') && live.index === 15`));
  await tj(`document.querySelector('#bNext').click()`); await sleep(700);
  check('«Далі» — вірш 17', await js(`return live.index === 16`));
  await tj(`document.querySelector('#bHide').click()`); await sleep(500);
  check('«Сховати» ховає текст', await js(`return hidden === true`));
  await tj(`document.querySelector('#bHide').click()`); await sleep(500);
  await tj(`document.querySelector('#bBack').click()`); await sleep(800);
  check('Нещодавні: «Ів 3:16»', await tj(`return [...document.querySelectorAll('.pr-chip')].some(b => b.textContent === 'Ів 3:16')`));
  check('Видно, що зараз на екрані', await tj(`return !!document.querySelector('#prLive') && document.querySelector('#prLive').textContent.includes('3:17')`), await tj(`return (document.querySelector('#prLive') || {}).textContent`));
  await tj(`document.querySelector('.pr-book[data-b="18"]').click()`); await sleep(500);
  check('Псалми: сітка зі 150 розділів', await tj(`return document.querySelectorAll('.pr-ch').length === 150`));
  await tj(`document.querySelector('.pr-ch[data-c="23"]').click()`); await sleep(1000);
  check('Псалом 23 відкрито', await tj(`return document.querySelectorAll('.sl').length >= 6 && document.querySelector('.bar').textContent.includes('23')`));
  await shot('3-psalm');

  // 3) режим пам'ятається на цьому пристрої
  await tab.reload(); await sleep(1800);
  check('Після перезавантаження — знову «Біблія», без вибору', await tj(`return document.body.classList.contains('mode-bible') && !document.querySelector('.choice') && !!document.querySelector('#prQ')`));

  // 4) повний пульт і нотатки до слайдів
  await tj(`document.querySelector('#btnMode').click()`); await sleep(300);
  check('Кнопка режиму вгорі знову відкриває вибір', await tj(`return document.querySelectorAll('.choice').length === 2 && !!document.querySelector('#bKeep')`));
  await tj(`document.querySelector('[data-mode="full"]').click()`); await sleep(600);
  check('Повний пульт: вкладки видно', await tj(`return !document.body.classList.contains('mode-bible') && getComputedStyle(document.querySelector('#tabs')).display !== 'none'`));
  await js(`await loadItem({ type: 'pres', id: 'ptest' }); goLive(0, 0)`); await sleep(1200);
  await tj(`document.querySelector('[data-tab="now"]').click()`); await sleep(800);
  check('Нотатка до слайда на планшеті', await tj(`const n = document.querySelector('.presenter .pnote'); return !!n && n.textContent.includes('Оголошення про обід')`));
  check('Видно, що далі: слайд 2', await tj(`return document.querySelector('.pnext').textContent.includes('Слайд 2')`));
  await shot('4-presenter');
  await tj(`document.querySelector('#bNext').click()`); await sleep(900);
  check('Слайд без нотатки — підказка, де її додати', await tj(`return !!document.querySelector('.pnote.empty')`));
  await js(`goLive(0, 0)`); await sleep(600);
  check('На телевізор нотатка не йде', !(await output().webContents.executeJavaScript(`document.body.innerText`)).includes('Оголошення про обід'));
  await tj(`document.querySelector('[data-tab="songs"]').click()`); await sleep(500);
  await tab.reload(); await sleep(1800);
  check('Остання вкладка запам’ятовується', await tj(`return document.querySelector('#tabs [data-tab="songs"]').classList.contains('on')`));
  check('Помилок немає', (await js('return window.__errCount || 0')) === 0);
  tab.destroy();
  console.log(res.every(Boolean) ? 'RMODES PASS' : 'RMODES FAIL');
  await quitSafely();
};

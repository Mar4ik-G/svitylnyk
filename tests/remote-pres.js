const fs = require('fs'), http = require('http');
const { BrowserWindow } = require('electron');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const FX = process.env.SV_FIXTURES || '/home/claude';
const PRES = process.platform === 'linux' ? 'pptx' : 'pdf';   // на Mac не чіпаємо Keynote й PowerPoint
const shot = require('./shot.js');
module.exports = async ({ control, output, quitSafely }) => {
  const js = c => control().webContents.executeJavaScript(`(async () => { ${c} })()`);
  const oj = c => output().webContents.executeJavaScript(`(() => { ${c} })()`);
  const res = []; const check = (n, ok, i = '') => { res.push(!!ok); console.log(`${ok ? '✅' : '❌'} ${n}${i !== '' ? ' — ' + i : ''}`); };
  const outSrc = `const l = [...document.querySelectorAll('#out .sv-layer')].find(x => getComputedStyle(x).opacity === '1'); const i = l && l.querySelector('.sv-img'); return i ? decodeURIComponent(i.src) : ''`;
  await js(`closeHelp(); $('helpModal').classList.add('hidden'); await importPresentations(['${FX}/prestest/Проповідь.${PRES}']); setTab('songs'); await loadItem({ type: 'song', id: data.songs[0].id });
    data.settings.remoteEnabled = true; await applyRemote();`);
  const port = await js(`return remoteInfoCache.port`), pin = await js(`return data.settings.remotePin`);
  check('Презентація завантажена в програму, оператор зараз на пісні', await js(`return data.presentations.length === 1 && current.type === 'song' && !live.key`));
  const phone = new BrowserWindow({ width: 390, height: 844, show: true, webPreferences: { backgroundThrottling: false, partition: 'phone-pres' } });
  phone.webContents.setUserAgent('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1');
  await phone.loadURL(`http://127.0.0.1:${port}/?k=${pin}`); await sleep(1500);
  await phone.webContents.executeJavaScript(`(() => { const b = document.querySelector('[data-mode="full"]'); if (b) b.click(); })()`); await sleep(300);   // 2.4: перший запуск — вибір режиму
  const pj = c => phone.webContents.executeJavaScript(`(async () => { ${c} })()`);
  await pj(`document.querySelector('[data-tab="media"]').click()`); await sleep(1200);
  check('Телефон: презентація у вкладці «Медіа» з мініатюрою', await pj(`const b = document.querySelector('[data-pres]'); const img = b && b.querySelector('img'); return !!(b && img && img.complete && img.naturalWidth > 0)`));
  await shot(phone, 'phone-6-media');
  await pj(`document.querySelector('[data-pres]').click()`);
  for (let i = 0; i < 40 && !(await pj(`const im = [...document.querySelectorAll('.tile img')]; return im.length === 6 && im.every(i => i.complete && i.naturalWidth > 0)`)); i++) await sleep(150);
  check('Телефон: слайди презентації сіткою (6 мініатюр завантажились)', await pj(`const im = [...document.querySelectorAll('.tile img')]; return im.length === 6 && im.every(i => i.complete && i.naturalWidth > 0)`));
  await pj(`document.querySelectorAll('.tile')[0].click()`); await sleep(1200);
  check('Телефон: натиснув слайд 1 — він на телевізорі', (await oj(outSrc)).includes('-001.jpg') && await js(`return live.key.startsWith('pres:')`));
  check('Клікер на ноутбуці теж одразу готовий гортати', require('electron').globalShortcut.isRegistered('PageDown'));
  for (let i = 0; i < 2; i++) { await pj(`document.querySelector('#bNext').click()`); await sleep(700); }
  check('Телефон: «Далі» двічі — слайд 3', (await oj(outSrc)).includes('-003.jpg') && await js(`return live.index === 2`));
  await sleep(600);
  check('Телефон: слайд 3 підсвічено як «на екрані»', await pj(`return document.querySelectorAll('.tile')[2].classList.contains('live')`));
  await shot(phone, 'phone-7-pres');
  await pj(`document.querySelectorAll('.tile')[5].click()`); await sleep(1000);
  check('Телефон: перескочити одразу на останній слайд', (await oj(outSrc)).includes('-006.jpg'));
  await pj(`document.querySelector('#bPrev').click()`); await sleep(700);
  check('Телефон: «Назад» — слайд 5', await js(`return live.index === 4`));
  await pj(`document.querySelector('#bBlack').click()`); await sleep(500);
  check('Телефон: затемнити екран', await js(`return black === true`));
  await pj(`document.querySelector('#bNext').click()`); await sleep(500);
  check('«Далі» після затемнення вмикає екран на тому ж слайді', await js(`return !black && live.index === 4`));
  check('Помилок немає', (await js('return window.__errCount || 0')) === 0);
  phone.destroy();
  console.log(res.every(Boolean) ? 'RPRES PASS' : 'RPRES FAIL');
  await quitSafely();
};

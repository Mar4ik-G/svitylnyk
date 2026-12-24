// Знімок вікна для перегляду очима. Невдалий знімок — не помилка програми, тест іде далі.
const fs = require('fs'), os = require('os'), path = require('path');
const dir = process.env.SV_LOGS || os.tmpdir();
module.exports = async (win, name) => {
  for (let i = 0; i < 3; i++) {
    try { fs.writeFileSync(path.join(dir, name + '.png'), (await win.capturePage()).toPNG()); return; }
    catch (e) { if (i === 2) console.log('знімок', name, 'не вийшов:', e.message); else await new Promise(r => setTimeout(r, 300)); }
  }
};

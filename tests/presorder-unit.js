// Порядок слайдів презентації (src/presorder.js). Запуск: node tests/presorder-unit.js
const O = require('../src/presorder.js');
const res = []; const check = (n, ok, i = '') => { res.push(!!ok); console.log(`${ok ? '✅' : '❌'} ${n}${i !== '' ? ' — ' + i : ''}`); };
const mk = () => ({ pages: [{}, {}, {}, {}, {}], inserts: [{ id: 'bA', after: 2 }, { id: 'bB', after: 4 }, { id: 'bC', after: 0 }] });
const str = p => p.order.join(' ');

let p = mk();
O.ensure(p);
check('Старі дані: порядок як у 2.3 (вставки за after)', str(p) === 'bC p0 p1 bA p2 p3 bB p4', str(p));
check('Номери сторінок по черзі', [...O.pageNumbers(p)].map(([i, n]) => i + '→' + n).join(',') === '0→1,1→2,2→3,3→4,4→5');

O.moveBefore(p, 'p3', 'p0');
check('Сторінку 4 на початок (перед сторінкою 1)', str(p) === 'bC p3 p0 p1 bA p2 bB p4', str(p));
check('Номери після перестановки: сторінка 4 тепер №2', O.pageNumbers(p).get(3) === 1 && O.pageNumbers(p).get(0) === 2);
check('after оновлено для старих версій', p.inserts.find(x => x.id === 'bA').after === 3 && p.inserts.find(x => x.id === 'bB').after === 4 && p.inserts.find(x => x.id === 'bC').after === 0);

O.moveAfter(p, 'bA', 'p4');
check('Вірші в кінець (після останньої сторінки)', str(p) === 'bC p3 p0 p1 p2 bB p4 bA', str(p));
check('Перенос на те саме місце нічого не міняє', O.moveAfter(p, 'bB', 'p2') === false && str(p) === 'bC p3 p0 p1 p2 bB p4 bA', str(p));

check('Крок назад', O.step(p, 'p0', -1) && str(p) === 'bC p0 p3 p1 p2 bB p4 bA', str(p));
check('Крок вперед', O.step(p, 'p0', 1) && str(p) === 'bC p3 p0 p1 p2 bB p4 bA', str(p));
check('Перший не йде далі назад', O.step(p, 'bC', -1) === false);
check('Останній не йде далі вперед', O.step(p, 'bA', 1) === false);

p.inserts.push({ id: 'bN', after: 0 }); O.placeNew(p, 'bN', 'p0');
check('Нова вставка — після вибраного слайда', str(p) === 'bC p3 p0 bN p1 p2 bB p4 bA', str(p));
p.inserts.push({ id: 'bS', after: 0 }); O.placeNew(p, 'bS', '^');
check('Нова вставка на початок', p.order[0] === 'bS');
p.inserts.push({ id: 'bE', after: 0 }); O.placeNew(p, 'bE', null);
check('Нова вставка в кінець', p.order[p.order.length - 1] === 'bE');

// пошкоджений / неповний порядок
const q = mk(); q.order = ['p4', 'p4', 'xx', 'bB', 'p9', 42, 'p0'];
O.ensure(q);
check('Зіпсований порядок лагодиться: без дублів і сміття, усі сторінки й вставки на місці', str(q) === 'bC p4 bB p0 p1 bA p2 p3', str(q));
check('Вставка, якої бракувало, стала після своєї сторінки', q.order.indexOf('bA') === q.order.indexOf('p1') + 1, str(q));
const r = mk(); r.inserts = r.inserts.filter(x => x.id !== 'bA'); r.order = O.legacyOrder(mk()); O.ensure(r);
check('Видалена вставка зникає з порядку', !r.order.includes('bA') && r.order.length === 7, str(r));
check('tokenOf: вірш → місце, сторінка → p#', O.tokenOf({ insId: 'bA', uid: 'bA:3' }) === 'bA' && O.tokenOf({ uid: 'p2' }) === 'p2');

console.log(res.every(Boolean) ? 'PRESORDER PASS' : 'PRESORDER FAIL');
process.exitCode = res.every(Boolean) ? 0 : 1;

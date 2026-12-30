const test = require('node:test'), assert = require('node:assert');
const KM = require('../assets/levels.js');

test('każda misja kampanii jest możliwa do przejścia na 3 gwiazdki', () => {
  for (const m of KM.MISSIONS) {
    const L = KM.load(m.i);
    assert.equal(KM.verify(L), null, 'misja ' + (m.i + 1));
    assert.equal(L.goal, m.goal);
  }
});

test('misja 1 ma liczby z nagrania', () => {
  const L = KM.load(0), v = L.ents.filter(KM.isFoe).map(e => e.val);
  assert.equal(L.power, 1533);
  for (const n of [256, 268, 1666, 278, 3033, 986, 777, 459, 247, 244, 627]) assert.ok(v.includes(n), n);
  assert.equal(1533 + 35 + 256, 1824);
});

test('w każdej misji jest wróg, na którego na starcie nie warto się rzucać', () => {
  for (const m of KM.MISSIONS) { const L = KM.load(m.i); assert.ok(L.ents.some(e => KM.isFoe(e) && e.val >= L.power), 'misja ' + (m.i + 1)); }
});

test('zachłanna gra (zawsze najsłabszy cel) - bez eliksiru ×2 nigdy nie utyka', () => {
  for (const m of KM.MISSIONS) {
    const L = KM.load(m.i), st = { power: L.power, keys: 0 }; let { x, y } = L.start;
    for (;;) {
      const o = L.ents.filter(e => e.alive && KM.Rules.canUse(e, st) && L.path(x, y, e.x, e.y));
      if (!o.length) break;
      const e = o.sort((a, b) => (a.mul || 0) - (b.mul || 0) || (a.val || 0) - (b.val || 0))[0], p = L.path(x, y, e.x, e.y);
      const s = p[p.length - 2] || p[0]; x = s.x; y = s.y; e.alive = false;
      if (KM.isFoe(e) || KM.isItem(e)) st.power = KM.Rules.gain(st.power, e);
      if (e.kind === 'key') st.keys++;
    }
    const left = L.ents.filter(e => e.alive).length;
    if (!L.x2) assert.equal(left, 0, 'misja ' + (m.i + 1));
    console.log(`misja ${m.i + 1}: ${L.goal}, start ${L.power}, koniec ${st.power}, istot ${L.ents.length}, zostało ${left}${L.x2 ? ' (x2)' : ''}`);
  }
});

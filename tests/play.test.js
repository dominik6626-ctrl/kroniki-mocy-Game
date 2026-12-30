/* Przechodzi całą kampanię w prawdziwym silniku gry (Chromium). Uruchom: node --test tests/play.test.js */
const test = require('node:test'), assert = require('node:assert'), path = require('path');
const { chromium } = require('playwright');
test('kampania, porażka, tarcza, zapis', async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 390, height: 844 } }), errs = [];
  p.on('pageerror', e => errs.push(e.stack)); const url = 'file://' + path.resolve(__dirname, '../assets/index.html'); await p.goto(url);
  const out = await p.evaluate(async () => {
    const K = window.__km, res = [], tick = async () => { K.step(0.05); for (let i = 0; i < 12; i++) await Promise.resolve(); };
    const settle = async () => { for (let i = 0; i < 2000 && K.s.busy; i++) await tick(); for (let i = 0; i < 60; i++) await tick(); };
    for (let i = 0; i < 24; i++) {
      const open = K.s.S.open; K.play(i);
      for (const id of K.s.lvl.solution) { K.order(K.s.lvl.ents[id]); await settle(); }
      const t = document.querySelector('#modal h2'); res.push([i + 1, open, t && t.textContent, K.s.S.stars[i]]);
    }
    K.play(0); K.order(K.s.lvl.ents[8]); await settle(); res.push(['blokada', K.s.lvl.ents[8].alive, document.querySelector('#toast').textContent]);
    const strong = K.s.lvl.ents.find(e => e.val === 3033); K.order(strong); await settle(); res.push(['porazka', document.querySelector('#modal h2').textContent]);
    K.s.S.up.shield = 1; K.play(0); K.order(K.s.lvl.ents.find(e => e.val === 3033)); await settle(); res.push(['tarcza', K.s.over, K.s.H.shield]); K.save();
    return res;
  });
  for (const r of out.slice(0, 24)) { assert.equal(r[1], r[0] - 1); assert.match(r[2] || '', /Zwycięstwo|Horda/, JSON.stringify(r)); assert.equal(r[3], 3, JSON.stringify(r)); }
  assert.equal(out[24][1], true); assert.match(out[24][2], /3033/); assert.equal(out[25][1], 'Porażka'); assert.deepEqual(out[26].slice(1), [false, 0]);
  await p.reload(); const s = await p.evaluate(() => __km.s.S); assert.equal(Object.keys(s.stars).length, 24); assert.ok(s.gold > 0);
  assert.deepEqual(errs, []); await b.close();
});

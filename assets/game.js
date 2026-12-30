/* Rozgrywka, kamera, dźwięk, ekrany i zapis. */
(function () {
  'use strict';
  const { T, DX, DY, Rules, WORLDS, MISSIONS, GOALS, PER, isFoe, isItem, rng } = KM, A = window.Art;
  const $ = s => document.querySelector(s), cv = $('#cv'), g = cv.getContext('2d', { alpha: false });
  const host = window.AndroidHost || null, buzz = ms => { try { if (host) host.vibrate(ms); else if (navigator.vibrate) navigator.vibrate(ms); } catch (e) { /* brak wibracji */ } };

  /* ---------- zapis ---------- */
  const KEY = 'kroniki-mocy-1';
  const fresh = () => ({ open: 0, stars: {}, gold: 0, up: { power: 0, shield: 0, purse: 0 }, stat: { foes: 0, bosses: 0, saved: 0, items: 0, wins: 0 }, claimed: {}, sound: true, seen: {} });
  let S = fresh();
  try { const o = JSON.parse(localStorage.getItem(KEY)); if (o) { S = Object.assign(fresh(), o); S.up = Object.assign(fresh().up, o.up); S.stat = Object.assign(fresh().stat, o.stat); } } catch (e) { /* uszkodzony zapis - zaczynamy od nowa */ }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* brak miejsca */ } };
  const starSum = () => Object.values(S.stars).reduce((a, b) => a + b, 0);

  /* ---------- dźwięk (syntezowany) ---------- */
  let ac = null, master, nextBar = 0, bar = 0;
  function audio() {
    if (!S.sound) return null;
    if (!ac) { try { ac = new (window.AudioContext || window.webkitAudioContext)(); master = ac.createGain(); master.gain.value = 0.5; master.connect(ac.destination); } catch (e) { return null; } }
    if (ac.state === 'suspended' && !document.hidden) ac.resume(); return ac;
  }
  function tone(f, t, d, type, v, f2) { const o = ac.createOscillator(), n = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d); n.gain.setValueAtTime(0.0001, t); n.gain.linearRampToValueAtTime(v, t + 0.012); n.gain.exponentialRampToValueAtTime(0.0001, t + d); o.connect(n).connect(master); o.start(t); o.stop(t + d + 0.02); }
  let nb; function noise(t, d, v, fr) { if (!nb) { nb = ac.createBuffer(1, ac.sampleRate * 0.5, ac.sampleRate); const b = nb.getChannelData(0); for (let i = 0; i < b.length; i++) b[i] = Math.random() * 2 - 1; } const s = ac.createBufferSource(), n = ac.createGain(), f = ac.createBiquadFilter(); s.buffer = nb; f.type = 'bandpass'; f.frequency.value = fr; n.gain.setValueAtTime(v, t); n.gain.exponentialRampToValueAtTime(0.0001, t + d); s.connect(f).connect(n).connect(master); s.start(t); s.stop(t + d); }
  function sfx(n) {
    if (!audio()) return; const t = ac.currentTime;
    if (n === 'tap') tone(620, t, 0.07, 'triangle', 0.2, 820);
    if (n === 'no') { tone(200, t, 0.12, 'square', 0.12, 150); tone(150, t + 0.1, 0.16, 'square', 0.12, 110); }
    if (n === 'step') noise(t, 0.05, 0.1, 500);
    if (n === 'hit') { noise(t, 0.16, 0.7, 2600); tone(1250, t, 0.14, 'triangle', 0.16, 500); tone(120, t, 0.14, 'sine', 0.5, 50); }
    if (n === 'gain') [523, 659, 784].forEach((f, i) => tone(f, t + i * 0.06, 0.16, 'triangle', 0.2));
    if (n === 'power') { [392, 523, 659, 784, 1047].forEach((f, i) => tone(f, t + i * 0.07, 0.35, 'triangle', 0.24)); tone(110, t, 0.8, 'sawtooth', 0.1, 440); noise(t, 0.5, 0.25, 1200); }
    if (n === 'win') [523, 523, 659, 784, 659, 784, 1047].forEach((f, i) => { tone(f, t + i * 0.13, 0.3, 'square', 0.09); tone(f / 2, t + i * 0.13, 0.3, 'triangle', 0.22); });
    if (n === 'lose') [392, 349, 294, 220].forEach((f, i) => tone(f, t + i * 0.2, 0.4, 'triangle', 0.26));
    if (n === 'gate') { noise(t, 0.4, 0.5, 260); tone(90, t, 0.5, 'sawtooth', 0.2, 50); }
  }
  function music() { // spokojna pętla w tle
    if (!ac || !S.sound || ac.state !== 'running') return; if (nextBar < ac.currentTime) nextBar = ac.currentTime + 0.05;
    if (nextBar - ac.currentTime > 0.6) return;
    const th = lvl ? lvl.theme : 0, root = [196, 185, 174.6, 164.8][th], q = 0.27, P = [0, 3, 5, 7, 10, 12, 15], prog = [0, -4, 3, -2][bar % 4], r = rng(((bar % 8) * 37 + th * 91) | 0), n = k => root * Math.pow(2, k / 12);
    for (let i = 0; i < 8; i++) { const t = nextBar + i * q; if (i % 4 === 0) { tone(n(prog - 12), t, q * 3.4, 'triangle', 0.09); tone(70, t, 0.14, 'sine', 0.16, 40); } if (i % 4 === 2) noise(t, 0.05, 0.05, 5000); if (r() < 0.55) tone(n(P[r.int(0, 6)] + 0), t, q * 1.6, 'triangle', 0.045); }
    nextBar += 8 * q; bar++;
  }

  /* ---------- stan gry ---------- */
  let lvl = null, mi = 0, H = null, statics = [], gnd = null, mode = 'menu', paused = false, token = 0;
  let W = 0, HH = 0, dpr = 1, zoom = 0.4, zoomUser = 1, time = 0, shake = 0;
  const cam = { x: 0, y: 0, px: 0, py: 0 }; let tweens = [], fx = [], done = false, over = false, busy = false, queued = null, hint = null;
  const zAt = (x, y) => { const c = lvl.at(Math.round(x), Math.round(y)); if (!c) return 0; if (c.t !== T.STAIR) return c.h; const u = (x - Math.round(x)) * DX[c.dir] + (y - Math.round(y)) * DY[c.dir]; return c.h + 0.5 + u; };
  const pos = e => A.proj(e.x, e.y, e.z);
  function tween(d, fn) { const k = token; return new Promise(res => tweens.push({ k, t: 0, d, fn: fn || (() => {}), res })); }
  const wait = d => tween(d);

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2.25); W = innerWidth; HH = innerHeight; cv.width = Math.round(W * dpr); cv.height = Math.round(HH * dpr); zoom = Math.min(W, HH * 0.6) / 920;
  }
  function setLevel(i) {
    token++; tweens = []; fx = []; mi = i; lvl = KM.load(i); done = over = busy = paused = false; queued = null; hint = null;
    for (const c of lvl.cells) c.wet = false;
    for (let y = 0; y < lvl.h; y++) for (let x = 0; x < lvl.w; x++) { const c = lvl.at(x, y); if (c.t === T.STAIR) c.wet = [1, 3, 0, 2].some(d => { const n = lvl.at(x + DX[d], y + DY[d]); return n && n.t === T.WATER; }); }
    if (gnd) gnd.c.width = 0; gnd = A.ground(lvl);
    const base = Math.round(lvl.power * (1 + 0.04 * S.up.power));
    H = { x: lvl.start.x, y: lvl.start.y, z: 0, power: base, shown: base, tier: 0, got: 0, keys: 0, shield: S.up.shield, face: 1, walk: 0, moving: false, atk: 0, fall: 0, lift: 0, foes: 0, items: 0, usedShield: false };
    H.z = zAt(H.x, H.y);
    for (const e of lvl.ents) { e.z = zAt(e.x, e.y); e.ph = (e.x * 1.7 + e.y * 2.9) % 6; e.atk = 0; e.fall = 0; e.gone = false; e.face = -1; e.pop = 1; }
    // elementy statyczne sortowane w głąb
    statics = []; const r = rng(i * 77 + 5), wk = (x, y) => lvl.walk(x, y);
    for (let y = 0; y < lvl.h; y++) for (let x = 0; x < lvl.w; x++) {
      const c = lvl.at(x, y), p = A.proj(x, y);
      if (c.t === T.BLOCK || c.t === T.WALL) statics.push({ k: x + y, x: p.x, y: p.y, s: A.block(lvl, x, y) });
      else if (c.t === T.STAIR) statics.push({ k: x + y, x: p.x, y: p.y, s: A.stair(lvl, x, y) });
      else if (c.t === T.GRASS || (c.t === T.SAND && r() < 0.06 && [0, 1, 2, 3].some(d => !wk(x + DX[d], y + DY[d])) && !lvl.entAt(x, y))) {
        const q = c.t === T.SAND ? 0.9 : r(), hides = [[1, 0], [0, 1], [1, 1], [2, 1], [1, 2], [2, 2]].some(([a, b]) => wk(x - a, y - b)), v = r.int(0, 2), jx = (r() - 0.5) * 0.4, jy = (r() - 0.5) * 0.4;
        let kind = q < 0.24 ? (hides ? 'bush' : 'tree') : q < 0.42 ? 'bush' : q < 0.5 ? 'rock' : q < 0.53 && !hides ? 'ruin' : q > 0.7 ? 'tuft' : null;
        if (kind) { const d = A.proj(x + jx, y + jy); statics.push({ k: x + jx + y + jy, x: d.x, y: d.y, s: A.decor(lvl.theme, kind, v) }); }
      }
    }
    const p = pos(H); cam.x = p.x; cam.y = p.y - 40; cam.px = cam.py = 0; zoomUser = 1;
  }

  /* ---------- sterowanie ---------- */
  function screenToWorld(sx, sy) { const z = zoom * zoomUser; return { x: (sx - W / 2) / z + cam.x + cam.px, y: (sy - HH * 0.52) / z + cam.y + cam.py }; }
  function pickAt(sx, sy) {
    const w = screenToWorld(sx, sy); let best = null, bd = 1e9; const pad = 26;
    for (const e of lvl.ents) if (e.alive) { const p = pos(e), h = A.size(e), hw = e.boss ? 80 : 50; if (w.x > p.x - hw - pad && w.x < p.x + hw + pad && w.y > p.y - h - 45 && w.y < p.y + 30) { const d = Math.hypot(w.x - p.x, (w.y - (p.y - h * 0.45)) * 0.7); if (d < bd) { bd = d; best = e; } } }
    if (best) return best;
    for (let z = 2; z >= 0; z--) { const a = w.x / A.TW, b = (w.y + z * A.HU) / A.TH, x = Math.round((a + b) / 2), y = Math.round((b - a) / 2); if (lvl.walk(x, y) && Math.abs(zAt(x, y) - z) <= 0.5) return { kind: 'ground', x, y }; }
    return null;
  }
  function toast(t) { const e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove('on'), 2400); }
  function tap(sx, sy) {
    if (mode !== 'play' || paused || over) return; const e = pickAt(sx, sy); if (!e) return; order(e);
  }
  function order(e) {
    const from = { x: Math.round(H.x), y: Math.round(H.y) };
    if (e.kind !== 'ground' && !lvl.path(from.x, from.y, e.x, e.y)) {
      const b = lvl.blocker(from.x, from.y, e); sfx('no');
      if (b) { b.shakeT = 0.5; toast(b.kind === 'gate' ? 'Brama zagradza drogę. Potrzebny klucz!' : isFoe(b) ? 'Drogę blokuje wróg o mocy ' + b.val + '!' : 'Coś leży na drodze.'); } return;
    }
    if (e.kind === 'ground' && lvl.entAt(e.x, e.y)) e = lvl.entAt(e.x, e.y);
    if (e.kind === 'gate' && !H.keys) { sfx('no'); e.shakeT = 0.5; toast('Zamknięte. Znajdź klucz!'); return; }
    sfx('tap'); hint = null; cam.px = cam.py = 0; const m = A.proj(e.x, e.y, zAt(e.x, e.y)); fx.push({ type: 'mark', x: m.x, y: m.y, t: 0, d: 0.45, col: isFoe(e) ? '#ff5a4a' : '#ffe14a' });
    if (busy) queued = e; else run(e);
  }
  async function run(e) {
    busy = true;
    try {
      while (e) { queued = null; const r = await walkTo(e); if (r === 'redirect') { e = queued; continue; } if (r && e.kind !== 'ground') await act(e); e = over ? null : queued; if (e && e.kind !== 'ground' && !e.alive) e = null; }
    } finally { busy = false; }
    if (!over) check();
  }
  async function walkTo(e) {
    const cx = Math.round(H.x), cy = Math.round(H.y), path = lvl.path(cx, cy, e.x, e.y); if (!path) return false;
    path.shift(); if (e.kind !== 'ground' && !isItem(e) && e.kind !== 'key') path.pop();
    for (const c of path) {
      const sx = H.x, sy = H.y, sz = H.z, d = Math.hypot(c.x - sx, c.y - sy), dx = c.x - c.y - (sx - sy); if (Math.abs(dx) > 0.1) H.face = Math.sign(dx);
      H.moving = true; sfx('step'); await tween(0.13 * d, k => { H.x = sx + (c.x - sx) * k; H.y = sy + (c.y - sy) * k; H.z = zAt(H.x, H.y); H.walk += 0.32; });
      H.x = c.x; H.y = c.y; H.z = zAt(c.x, c.y); if (queued) { H.moving = false; return 'redirect'; }
    }
    H.moving = false; const dx = e.x - e.y - (H.x - H.y); if (Math.abs(dx) > 0.1) H.face = Math.sign(dx); return true;
  }
  function burst(x, y, n, cols, sp, o) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, v = sp * (0.3 + Math.random()); fx.push(Object.assign({ type: 'dot', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.7 - sp * 0.4, g: 500, t: 0, d: 0.4 + Math.random() * 0.4, r: 3 + Math.random() * 5, col: cols[i % cols.length] }, o)); } }
  function floatText(e, s, col, dy) { const p = pos(e); fx.push({ type: 'text', x: p.x, y: p.y - (dy || 185), t: 0, d: 1.1, s, col }); }
  function setPower(v) { const a = H.shown; H.power = v; tween(0.5, k => { H.shown = Math.round(a + (v - a) * k); }).then(() => { H.shown = H.power; }); H.pop = 1; }

  async function strike(att, dfn, big) {
    await tween(0.24, k => { att.atk = k; }); const p = pos(dfn), q = pos(att); sfx('hit'); shake = big ? 12 : 6; buzz(big ? 30 : 14);
    fx.push({ type: 'slash', x: p.x, y: p.y - 60, t: 0, d: 0.22, dir: Math.sign(p.x - q.x) || 1, col: att === H ? A.HERO[H.tier].glow : '#ff8a5a' }); burst(p.x, p.y - 60, 10, ['#fff', '#ffd35a', '#ff8a4a'], 260); dfn.hurt = 0.2;
    await tween(0.16, k => { att.atk = 0.6 + k * 0.4; }); att.atk = 0;
  }
  async function act(e) {
    const st = { power: H.power, keys: H.keys };
    if (isFoe(e)) {
      e.face = pos(H).x < pos(e).x ? -1 : 1; if (Math.abs(pos(H).x - pos(e).x) < 5) H.face = 1;
      const win = Rules.beats(H.power, e);
      if (win) {
        await strike(H, e, e.boss); if (e.boss) { await strike(e, H); await strike(H, e, true); await strike(H, e, true); }
        e.alive = false; H.foes++; S.stat.foes++; if (e.boss) S.stat.bosses++; const p = pos(e), n = e.boss ? 16 : 8;
        for (let i = 0; i < n; i++) fx.push({ type: 'orb', x0: p.x + (Math.random() - 0.5) * 60, y0: p.y - 30 - Math.random() * 70, t: -i * 0.035, d: 0.5, b: (Math.random() - 0.5) * 180, col: '#38a8ff' });
        burst(p.x, p.y - 50, 14, ['#b7e08a', '#7ec850', '#fff'], 220); tween(0.35, k => { e.fall = k; }).then(() => tween(0.5, k => { e.fade = k; })).then(() => { e.gone = true; });
        await wait(0.4); sfx('gain'); floatText(H, '+' + e.val, '#1b3fd8'); setPower(Rules.gain(st.power, e));
      } else {
        await strike(H, e); await strike(e, H, true);
        if (H.shield > 0) { H.shield--; H.usedShield = true; const p = pos(H); fx.push({ type: 'ring', x: p.x, y: p.y - 50, t: 0, d: 0.5, col: '#6fd0ff' }); toast('Tarcza ocaliła Cię przed ciosem!'); sfx('no'); await wait(0.3); }
        else { over = true; sfx('lose'); await tween(0.4, k => { H.fall = k; }); await wait(0.7); lose(e); }
      }
    } else if (isItem(e)) {
      e.alive = false; e.gone = true; H.items++; H.got++; S.stat.items++; const p = pos(H); sfx('power'); buzz(25);
      fx.push({ type: 'pillar', x: p.x, y: p.y, t: 0, d: 1.05 }); shake = 7; burst(p.x, p.y - 20, 22, ['#fff', '#ffe98a', '#9fdcff'], 320);
      for (let i = 0; i < 5; i++) fx.push({ type: 'text', x: p.x - 60 + Math.random() * 120, y: p.y - 150 - Math.random() * 130, t: -i * 0.08, d: 0.8, s: '+1', col: '#5a8cf0', sz: 26 });
      await tween(0.3, k => { H.lift = Math.sin(k * 1.57) * 55; }); H.tier = Math.min(3, Math.floor((H.got + 1) / 2)); setPower(Rules.gain(st.power, e)); floatText(H, e.mul ? '×' + e.mul : '+' + e.val, '#1b3fd8', 190);
      await tween(0.35, k => { H.lift = Math.cos(k * 1.57) * 55; }); H.lift = 0;
    } else if (e.kind === 'key') { e.alive = false; e.gone = true; H.keys++; sfx('gain'); floatText(H, 'Klucz!', '#a5670f'); }
    else if (e.kind === 'gate') { H.keys--; sfx('gate'); shake = 10; const p = pos(e); burst(p.x, p.y - 50, 20, ['#c9b48a', '#8a7a60', '#ffd35a'], 260); await tween(0.5, k => { e.fade = k; }); e.alive = false; e.gone = true; }
    else if (e.kind === 'captive') { e.free = true; e.alive = false; S.stat.saved++; sfx('gain'); floatText(e, 'Dziękuję!', '#8a3bc0', 150); const p = pos(e); burst(p.x, p.y - 70, 18, ['#ff8ab8', '#ffd35a', '#fff'], 240); await wait(0.5); }
    save(); hud();
    if (!done && !over && Rules.goalDone(lvl, st)) { done = true; sfx('win'); toast('Cel osiągnięty!'); }
    hud();
  }
  const left = () => lvl.ents.filter(e => e.alive && (isFoe(e) || isItem(e)));
  function check() {
    if (over) return; const st = { power: H.power, keys: H.keys }, x = Math.round(H.x), y = Math.round(H.y), can = Rules.movesLeft(lvl, x, y, st);
    if (done && (!left().length || !can)) { over = true; hud(); wait(1).then(win); return; }
    if (!done && !can && !H.shield) { over = true; wait(0.8).then(stuck); return; }
    nextHint();
  }
  function nextHint() { hint = null; if (mi === 0 && !S.stars[0]) { const e = lvl.ents[[0, 1, 2, 3, 4].find(i => lvl.ents[i].alive)]; if (e && H.foes + H.items < 5) hint = e; } }

  const ptr = new Map(); let drag = null;
  cv.addEventListener('pointerdown', e => { audio(); ptr.set(e.pointerId, [e.clientX, e.clientY]); if (ptr.size === 1) drag = { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, moved: false }; else if (drag) { drag.moved = true; const [a, b] = [...ptr.values()]; drag.pinch = Math.hypot(a[0] - b[0], a[1] - b[1]); drag.z0 = zoomUser; } });
  cv.addEventListener('pointermove', e => {
    if (!ptr.has(e.pointerId) || !drag) return; ptr.set(e.pointerId, [e.clientX, e.clientY]); if (mode !== 'play') return;
    if (ptr.size === 2 && drag.pinch) { const [a, b] = [...ptr.values()]; zoomUser = Math.max(0.6, Math.min(1.6, drag.z0 * Math.hypot(a[0] - b[0], a[1] - b[1]) / drag.pinch)); return; }
    if (Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 12) drag.moved = true;
    if (drag.moved && ptr.size === 1) { const z = zoom * zoomUser; cam.px -= (e.clientX - drag.x) / z; cam.py -= (e.clientY - drag.y) / z; const mx = gnd.w * 0.42, my = gnd.h * 0.42, cx = gnd.x + gnd.w / 2, cy = gnd.y + gnd.h / 2; cam.px = Math.max(cx - mx, Math.min(cx + mx, cam.x + cam.px)) - cam.x; cam.py = Math.max(cy - my, Math.min(cy + my, cam.y + cam.py)) - cam.y; }
    drag.x = e.clientX; drag.y = e.clientY;
  });
  const up = e => { const had = ptr.delete(e.pointerId); if (had && !ptr.size && drag) { const d = drag; drag = null; if (!d.moved && e.type === 'pointerup') tap(e.clientX, e.clientY); } else if (ptr.size && drag) { const [a] = [...ptr.values()]; drag.x = a[0]; drag.y = a[1]; drag.pinch = 0; } };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);

  /* ---------- rysowanie ---------- */
  function label(x, y, s, col, sz) { g.font = sz + 'px Titan, sans-serif'; g.textAlign = 'center'; g.lineJoin = 'round'; g.lineWidth = sz * 0.3; g.strokeStyle = col; g.strokeText(s, x, y); g.fillStyle = '#fff'; g.fillText(s, x, y); }
  function shadow(x, y, r, a) { g.fillStyle = 'rgba(40,18,40,' + (a || 0.3) + ')'; g.beginPath(); g.ellipse(x, y, r, r * 0.4, 0, 0, 7); g.fill(); }
  function drawEnt(e) {
    const p = pos(e), sh = e.shakeT > 0 ? Math.sin(e.shakeT * 60) * 6 : 0; g.save(); g.translate(p.x + sh, p.y); if (e.fade) g.globalAlpha = 1 - e.fade;
    if (isFoe(e)) { shadow(0, 2, e.boss ? 62 : e.type === 'goblin' ? 28 : 44); if (e.hurt > 0) g.translate(Math.sin(e.hurt * 80) * 5, 0); if (e.face > 0) g.scale(-1, 1); if (e.fall) { g.translate(e.fall * 26, -e.fall * 8); g.rotate(e.fall * 1.45); } A.foe(g, e, lvl.theme, { t: time, ph: e.ph, atk: e.atk }); }
    else if (e.kind === 'item' || e.kind === 'key') { const b = Math.sin(time * 2.6 + e.ph) * 6; shadow(0, 0, 22, 0.35); A.glow(g, 0, -56 + b, 62, e.mul ? '#d060ff' : e.kind === 'key' ? '#ffc040' : '#50e0ff', 0.5); g.translate(0, -18 + b); A.item(g, e.kind === 'key' ? 'key' : e.item); }
    else if (e.kind === 'gate') { g.scale(1.25, 1.25); A.gate(g, e.d); } else if (e.kind === 'captive') { shadow(0, 2, 28); A.captive(g, lvl.theme, { t: time, free: e.free }); }
    g.restore();
  }
  function drawHero() {
    const p = pos(H); shadow(p.x, p.y + 2, 32); g.save(); g.translate(p.x, p.y - H.lift); if (H.hurt > 0) g.translate(Math.sin(H.hurt * 80) * 5, 0);
    if (H.tier) A.glow(g, 0, -55, 80, A.HERO[H.tier].glow, 0.28); g.scale(H.face * 1.06, 1.06); if (H.fall) { g.translate(-H.fall * 26, -H.fall * 6); g.rotate(-H.fall * 1.45); } A.hero(g, H.tier, { t: time, walk: H.walk, moving: H.moving, atk: H.atk }); g.restore();
  }
  function drawFx(dt) {
    for (const f of fx) {
      f.t += dt; const k = f.t / f.d; if (f.t < 0 || k >= 1) continue;
      if (f.type === 'dot') { f.vy += f.g * dt; f.x += f.vx * dt; f.y += f.vy * dt; g.globalAlpha = 1 - k; g.fillStyle = f.col; g.beginPath(); g.arc(f.x, f.y, f.r * (1 - k * 0.6), 0, 7); g.fill(); g.globalAlpha = 1; }
      if (f.type === 'orb') { const q = pos(H), e = k * k, x = f.x0 + (q.x - f.x0) * e, y = f.y0 + (q.y - 60 - f.y0) * e - Math.sin(k * 3.14) * Math.abs(f.b) * 0.4; A.glow(g, x, y, 34, f.col, 0.95); }
      if (f.type === 'slash') { g.save(); g.translate(f.x, f.y); g.scale(f.dir, 1); g.rotate(-0.9 + k * 1.5); g.globalAlpha = 1 - k; g.fillStyle = f.col; g.beginPath(); g.arc(0, 0, 78, -0.9, 0.9); g.arc(-26, 0, 76, 0.72, -0.72, true); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(0, 0, 74, -0.6, 0.6); g.arc(-14, 0, 78, 0.5, -0.5, true); g.fill(); g.restore(); }
      if (f.type === 'ring' || f.type === 'mark') { g.save(); g.translate(f.x, f.y); if (f.type === 'mark') g.scale(1, 0.5); g.globalAlpha = 1 - k; g.strokeStyle = f.col; g.lineWidth = 8 * (1 - k) + 2; g.beginPath(); g.arc(0, 0, 18 + k * (f.type === 'ring' ? 90 : 36), 0, 7); g.stroke(); g.restore(); }
      if (f.type === 'pillar') { const w = (k < 0.15 ? k / 0.15 : 1 - (k - 0.15) / 0.85) * 46, a = Math.min(1, (1 - k) * 2), y0 = f.y - 1500; g.save(); g.globalCompositeOperation = 'lighter'; const q = g.createLinearGradient(f.x - w * 1.8, 0, f.x + w * 1.8, 0); q.addColorStop(0, 'rgba(255,120,30,0)'); q.addColorStop(0.25, 'rgba(255,170,60,.75)'); q.addColorStop(0.5, '#e8e6ff'); q.addColorStop(0.75, 'rgba(255,170,60,.75)'); q.addColorStop(1, 'rgba(255,120,30,0)'); g.globalAlpha = a; g.fillStyle = q; g.fillRect(f.x - w * 1.8, y0, w * 3.6, 1500); g.restore(); g.save(); g.translate(f.x, f.y); g.scale(1, 0.5); A.glow(g, 0, 0, 90 + k * 170, '#ffd070', a); g.restore(); }
      if (f.type === 'text') { g.globalAlpha = Math.min(1, (1 - k) * 2.2); label(f.x, f.y - k * 60, f.s, f.col, f.sz || 40); g.globalAlpha = 1; }
    }
    fx = fx.filter(f => f.t < f.d);
  }
  function draw(dt) {
    const z = zoom * zoomUser * (mode === 'menu' ? 1.05 : 1), sx = shake > 0.3 ? (Math.random() - 0.5) * shake : 0, sy = shake > 0.3 ? (Math.random() - 0.5) * shake : 0; shake *= Math.pow(0.002, dt);
    const cx = cam.x + cam.px + sx, cy = cam.y + cam.py + sy; g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = A.THEMES[lvl.theme].out; g.fillRect(0, 0, cv.width, cv.height);
    const k = dpr * z; g.setTransform(k, 0, 0, k, cv.width / 2 - cx * k, cv.height * 0.52 - cy * k); g.imageSmoothingQuality = 'medium'; g.drawImage(gnd.c, gnd.x, gnd.y, gnd.w, gnd.h);
    const L = cx - W / 2 / z, R = cx + W / 2 / z, U = cy - HH * 0.52 / z, D = cy + HH * 0.48 / z, list = [];
    for (const s of statics) if (s.x + s.s.w - s.s.ox > L && s.x - s.s.ox < R && s.y + s.s.h - s.s.oy > U && s.y - s.s.oy < D) list.push(s);
    const vis = []; for (const e of lvl.ents) if (!e.gone) { const p = pos(e); if (p.x > L - 160 && p.x < R + 160 && p.y > U - 40 && p.y < D + 260) { vis.push(e); list.push({ k: e.x + e.y + 0.85, e }); } }
    list.push({ k: H.x + H.y + 0.9, hero: true }); list.sort((a, b) => a.k - b.k);
    for (const o of list) { if (o.s) g.drawImage(o.s.c, o.x - o.s.ox, o.y - o.s.oy, o.s.w, o.s.h); else if (o.hero) drawHero(); else drawEnt(o.e); }
    if (hint && hint.alive && !busy && mode === 'play') { const p0 = pos(hint), q = 1 + Math.sin(time * 5) * 0.08, mg = 70 / z * 0.42, p = { x: Math.max(L + 80, Math.min(R - 80, p0.x)), y: Math.max(U + 190 + mg, Math.min(D - 40, p0.y)) }; g.strokeStyle = '#6b4a10'; g.lineWidth = 17; g.beginPath(); g.arc(p.x, p.y - 52, 58 * q, 0, 7); g.stroke(); g.strokeStyle = '#ffe94a'; g.lineWidth = 11; g.stroke(); }
    if (mode === 'play') {
      for (const e of vis) if (e.alive) { const p = pos(e); if (isFoe(e)) label(p.x, p.y - A.size(e) - 12, String(e.val), '#b3202c', e.boss ? 48 : 38); else if (isItem(e)) label(p.x, p.y - 118, e.mul ? '×' + e.mul : '+' + e.val, e.mul ? '#8a1fc0' : '#1b3fd8', e.mul ? 46 : 38); }
      if (!H.fall) { const p = pos(H); H.pop = Math.max(0, (H.pop || 0) - dt * 2); label(p.x, p.y - 132 - H.lift - (H.tier ? 6 : 0), String(H.shown), '#1b3fd8', 42 + H.pop * 16); }
    }
    drawFx(dt);
  }
  let last = 0;
  function frame(ts) {
    requestAnimationFrame(frame); const dt = Math.min(0.05, (ts - last) / 1000 || 0); last = ts; step(dt); if (!document.hidden) draw(paused ? 0 : dt); music();
  }
  function step(dt) {
    if (paused) return; time += dt;
    const now = tweens; tweens = []; for (const w of now) { if (w.k !== token) continue; w.t += dt; const k = Math.min(1, w.t / w.d); w.fn(k); if (k < 1) tweens.push(w); else w.res(); }
    for (const e of lvl.ents) { if (e.shakeT > 0) e.shakeT -= dt; if (e.hurt > 0) e.hurt -= dt; } if (H.hurt > 0) H.hurt -= dt;
    if (mode === 'menu') { const c = A.proj(lvl.w / 2, lvl.h / 2); cam.x = c.x + Math.sin(time * 0.1) * 520; cam.y = c.y - 100 + Math.sin(time * 0.16) * 260; }
    else { const p = pos(H), q = 1 - Math.pow(0.004, dt); cam.x += (p.x - cam.x) * q; cam.y += (p.y - 40 - cam.y) * q; }
  }

  /* ---------- ekrany ---------- */
  const scr = $('#screen'), mod = $('#modal'); let page = 'title';
  const stars = n => '<span class="st">' + [1, 2, 3].map(i => (i <= n ? '<b>★</b>' : '★')).join('') + '</span>';
  const SND = on => '<svg viewBox="0 0 24 24" fill="#fff" stroke="#fff" stroke-width="2" stroke-linecap="round"><path d="M4 9h4l5-4v14l-5-4H4z"/>' + (on ? '<path d="M16.5 9q2 3 0 6M19.5 6.5q3.6 5.500 0 11" fill="none"/>' : '<path d="M17 9l5 6M22 9l-5 6" fill="none"/>') + '</svg>';
  function sndBtn() { document.querySelectorAll('.bSound').forEach(b => { b.innerHTML = SND(S.sound); b.onclick = () => { S.sound = !S.sound; save(); if (S.sound) { audio(); sfx('tap'); } else if (ac) ac.suspend(); sndBtn(); }; }); }
  function on(sel, fn) { document.querySelectorAll(sel).forEach(b => { b.onclick = () => { audio(); sfx('tap'); fn(b); }; }); }
  function modal(html) { mod.innerHTML = '<div class="card">' + html + '</div>'; mod.classList.remove('hide'); }
  const closeModal = () => { mod.classList.add('hide'); mod.innerHTML = ''; };
  function toMenu(p) { mode = 'menu'; paused = false; $('#hud').classList.add('hide'); closeModal(); if (over || H.foes || H.items || !lvl) setLevel(mi); token++; tweens = []; p(); }

  function title() {
    page = 'title'; scr.innerHTML = '<div class="title"><h1 class="logo">Kroniki<br><i>Mocy</i></h1><div class="menu"><button class="btn big" id="bPlay">Graj</button><button class="btn alt" id="bMap">Kampania</button><button class="btn alt" id="bQ">Zadania' + (claimable() ? ' (' + claimable() + ')' : '') + '</button><button class="btn gold" id="bUp">Kuźnia</button><button class="btn alt bSound" aria-label="Dźwięk"></button></div></div>';
    on('#bPlay', () => brief(Math.min(S.open, MISSIONS.length - 1))); on('#bMap', map); on('#bQ', quests); on('#bUp', forge); sndBtn();
  }
  const head = t => '<div class="bar"><button class="btn sq" id="bBack" aria-label="Wstecz">◀</button><h1>' + t + '</h1><div class="coin">' + S.gold + '</div></div>';
  function map() {
    page = 'map'; let h = '<div class="page">' + head('Kampania') + '<div class="scroll">';
    WORLDS.forEach((w, wi) => {
      const ms = MISSIONS.filter(m => m.world === wi), P = ms.map((m, k) => [170 + Math.sin(k * 1.25 + wi) * 105, 70 + k * 104]), H2 = 70 + ms.length * 104;
      let d = 'M' + P[0]; for (let i = 1; i < P.length; i++) { const my = (P[i][1] + P[i - 1][1]) / 2; d += `C${P[i - 1][0]} ${my} ${P[i][0]} ${my} ${P[i]}`; }
      h += `<section class="world w${wi}"><header><h2>${w.name}</h2><p>${w.intro}</p></header><div class="nodes" style="height:${H2}px"><svg viewBox="0 0 340 ${H2}"><path d="${d}" fill="none" stroke="rgba(29,16,38,.5)" stroke-width="20" stroke-linecap="round"/><path d="${d}" fill="none" stroke="#f6dfae" stroke-width="11" stroke-dasharray="2 20" stroke-linecap="round"/></svg>`;
      ms.forEach((m, k) => { const lock = m.i > S.open; h += `<button class="node ${k === PER - 1 ? 'boss' : ''} ${lock ? 'lock' : ''} ${m.i === S.open ? 'cur' : ''}" data-i="${m.i}" ${lock ? 'disabled' : ''} aria-label="Misja ${m.i + 1}: ${m.title}" style="left:${P[k][0]}px;top:${P[k][1]}px">${m.i + 1}${lock ? '' : '<small>' + stars(S.stars[m.i] || 0) + '</small>'}</button>`; });
      h += '</div></section>';
    });
    scr.innerHTML = h + '</div></div>'; on('#bBack', title); on('.node', b => brief(+b.dataset.i)); const c = scr.querySelector('.cur') || scr.querySelector('.node:last-of-type'); if (c && S.open) c.scrollIntoView({ block: 'center' });
  }
  function brief(i) {
    const m = MISSIONS[i]; modal(`<p style="margin:0">Misja ${i + 1} · ${WORLDS[m.world].name}</p><h2>${m.title}</h2><p>${m.text}</p><div class="goalb">${GOALS[m.goal]}</div><ul><li>★ osiągnij cel misji</li><li>★ pokonaj wszystkich wrogów</li><li>★ zbierz wszystkie skarby</li></ul><div class="stars" style="font-size:40px">${stars(S.stars[i] || 0)}</div><div class="col"><button class="btn big" id="mGo">Do walki!</button><button class="btn alt" id="mNo">Wróć</button></div>`);
    on('#mGo', () => play(i)); on('#mNo', closeModal);
  }
  function play(i) {
    closeModal(); scr.innerHTML = ''; page = 'game'; setLevel(i); mode = 'play'; $('#hud').classList.remove('hide'); $('#toast').classList.remove('on'); sndBtn(); hud(); nextHint();
    if (i === 0 && !S.stars[0]) toast('Dotknij celu. Wygrywa większa liczba!'); else if (lvl.x2 && i === 7) toast('Eliksir ×2 najlepiej wypić późno!'); else if (i === 1 && !S.stars[1]) toast('Przesuń palcem, aby rozejrzeć się po mapie.');
  }
  function hud() {
    if (mode !== 'play') return; const m = MISSIONS[mi], F = lvl.ents.filter(isFoe), I = lvl.ents.filter(isItem); let t = GOALS[m.goal]; if (m.goal === 'crystals') t += ' (' + lvl.ents.filter(e => e.crystal && !e.alive).length + '/3)';
    $('#gTitle').textContent = m.title; $('#gText').textContent = done ? 'Cel osiągnięty ✔' : t; $('#cFoes').textContent = 'Wrogowie ' + F.filter(e => !e.alive).length + '/' + F.length; $('#cItems').textContent = 'Skarby ' + I.filter(e => !e.alive).length + '/' + I.length;
    $('#cKeys').textContent = H.keys ? 'Klucz ✔' : ''; $('#cShield').textContent = H.shield ? 'Tarcza ' + H.shield : ''; $('#bFinish').classList.toggle('hide', !done || over);
  }
  function pause() {
    if (mode !== 'play' || over || paused) return; paused = true; modal('<h2>Pauza</h2><div class="col"><button class="btn big" id="mGo">Graj dalej</button><button class="btn gold" id="mR">Zacznij od nowa</button><button class="btn alt" id="mX">Mapa kampanii</button></div>');
    on('#mGo', resume); on('#mR', () => play(mi)); on('#mX', () => toMenu(map));
  }
  function resume() { paused = false; closeModal(); }
  function fail(t, p) { modal(`<h2>${t}</h2><p>${p}</p><div class="col"><button class="btn big" id="mGo">Spróbuj ponownie</button><button class="btn gold" id="mU">Kuźnia</button><button class="btn alt" id="mX">Mapa kampanii</button></div>`); on('#mGo', () => play(mi)); on('#mU', () => toMenu(forge)); on('#mX', () => toMenu(map)); }
  const lose = e => fail('Porażka', `Twoja moc: ${H.power}. Moc wroga: ${e.val}. Zacznij od słabszych i zbieraj skarby po drodze.`);
  const stuck = () => fail('Brak ruchów', `Z mocą ${H.power} nie pokonasz już nikogo w zasięgu.${lvl.x2 ? ' Spróbuj wypić eliksir ×2 później.' : ''}`);
  function win() {
    over = true; hud(); const F = lvl.ents.some(e => isFoe(e) && e.alive), I = lvl.ents.some(e => isItem(e) && e.alive), n = 1 + !F + !I, old = S.stars[mi] || 0, m = MISSIONS[mi];
    const gold = Math.round(((old ? 0.35 : 1) * m.reward + Math.max(0, n - old) * 30) * (1 + 0.15 * S.up.purse)); S.gold += gold; S.stat.wins++; S.stars[mi] = Math.max(old, n); const firstEnd = mi === MISSIONS.length - 1 && !old; if (mi === S.open && S.open < MISSIONS.length - 1) S.open++; save(); sfx('win');
    const next = mi < MISSIONS.length - 1;
    modal(`<h2>${firstEnd ? 'Horda pokonana!' : 'Zwycięstwo!'}</h2>${firstEnd ? '<p>Cytadela upadła, a kraina jest wolna. Kampania ukończona!</p>' : ''}<div class="stars">${stars(n)}</div><ul><li>✔ cel misji</li><li>${F ? '✘ zostali wrogowie' : '✔ wszyscy wrogowie'}</li><li>${I ? '✘ zostały skarby' : '✔ wszystkie skarby'}</li></ul><div class="g">+${gold}</div><div class="col">${next ? '<button class="btn big" id="mGo">Następna misja</button>' : ''}<button class="btn gold" id="mR">Zagraj jeszcze raz</button><button class="btn alt" id="mX">Mapa kampanii</button></div>`);
    on('#mGo', () => { const i = mi + 1; toMenu(map); brief(i); }); on('#mR', () => play(mi)); on('#mX', () => toMenu(map));
  }

  const UPS = [
    { k: 'power', n: 'Ostrzenie miecza', d: l => `Moc na starcie misji +${l * 4}%` + (l < 10 ? ` → +${l * 4 + 4}%` : ''), max: 10, c: l => 80 + l * 60 },
    { k: 'shield', n: 'Tarcza strażnika', d: l => (l ? `Ratuje po złym pojedynku: ${l}× na misję` : 'Przeżyj jeden zły pojedynek w misji'), max: 2, c: l => 250 + l * 450 },
    { k: 'purse', n: 'Głęboka sakiewka', d: l => `Złoto za misje +${l * 15}%` + (l < 5 ? ` → +${l * 15 + 15}%` : ''), max: 5, c: l => 100 + l * 90 }
  ];
  function forge() {
    page = 'forge'; scr.innerHTML = '<div class="page">' + head('Kuźnia') + '<div class="scroll"><canvas id="heroCv" width="780" height="720"></canvas><div class="list">' + UPS.map(u => { const l = S.up[u.k], mx = l >= u.max, c = u.c(l); return `<div class="row"><div><h3>${u.n} · ${l}/${u.max}</h3><p>${u.d(l)}</p></div><button class="btn gold bBuy" data-k="${u.k}" ${mx || S.gold < c ? 'disabled' : ''}>${mx ? 'Maks.' : '<span class="g">' + c + '</span>'}</button></div>`; }).join('') + '</div></div></div>';
    const c = $('#heroCv').getContext('2d'); c.translate(370, 640); c.scale(4.4, 4.4); A.hero(c, Math.min(3, Math.floor(S.up.power / 3)), { t: 0, walk: 0, moving: false, atk: 0 });
    on('#bBack', title); on('.bBuy', b => { const u = UPS.find(x => x.k === b.dataset.k), c2 = u.c(S.up[u.k]); if (S.gold >= c2 && S.up[u.k] < u.max) { S.gold -= c2; S.up[u.k]++; save(); sfx('power'); forge(); } });
  }
  const QS = [
    { k: 'foes', n: 'Pogromca hordy', d: 'Pokonaj wrogów', t: [10, 50, 150, 400] }, { k: 'items', n: 'Łowca skarbów', d: 'Zbierz skarby', t: [5, 25, 75, 150] }, { k: 'bosses', n: 'Królobójca', d: 'Pokonaj bossów', t: [1, 4, 8, 15] },
    { k: 'saved', n: 'Wybawca', d: 'Uwolnij jeńców', t: [1, 3, 5, 10] }, { k: 'wins', n: 'Weteran', d: 'Wygraj misje', t: [3, 8, 16, 24] }, { k: 'stars', n: 'Perfekcjonista', d: 'Zdobądź gwiazdki', t: [9, 27, 48, 72] }
  ];
  const qv = q => (q.k === 'stars' ? starSum() : S.stat[q.k]), qr = l => 60 * (l + 1) * (l + 1), claimable = () => QS.filter(q => { const l = S.claimed[q.k] || 0; return l < 4 && qv(q) >= q.t[l]; }).length;
  function quests() {
    page = 'quests'; scr.innerHTML = '<div class="page">' + head('Zadania') + '<div class="scroll"><div class="list">' + QS.map(q => { const l = S.claimed[q.k] || 0, end = l >= 4, t = q.t[Math.min(l, 3)], v = Math.min(qv(q), t); return `<div class="row"><div><h3>${q.n}</h3><p>${q.d}: ${v}/${t}</p><div class="prog"><i style="width:${(v / t) * 100}%"></i></div></div><button class="btn gold bGet" data-k="${q.k}" ${end || v < t ? 'disabled' : ''}>${end ? 'Gotowe' : '<span class="g">' + qr(l) + '</span>'}</button></div>`; }).join('') + '</div></div></div>';
    on('#bBack', title); on('.bGet', b => { const q = QS.find(x => x.k === b.dataset.k), l = S.claimed[q.k] || 0; if (l < 4 && qv(q) >= q.t[l]) { S.gold += qr(l); S.claimed[q.k] = l + 1; save(); sfx('gain'); quests(); } });
  }

  $('#bPause').onclick = () => { sfx('tap'); pause(); }; $('#bFinish').onclick = () => { if (done && !over && !busy) win(); };
  /* Przycisk "wstecz" w Androidzie: zwraca true, gdy gra ma się zamknąć. */
  window.onAndroidBack = () => { if (mode === 'play') { if (over) { if (!mod.classList.contains('hide')) toMenu(map); } else if (paused) resume(); else pause(); return false; } if (!mod.classList.contains('hide')) { closeModal(); return false; } if (page !== 'title') { title(); return false; } return true; };
  document.addEventListener('visibilitychange', () => { if (document.hidden) { pause(); if (ac) ac.suspend(); } else if (ac && S.sound) ac.resume(); });
  addEventListener('resize', resize); document.addEventListener('contextmenu', e => e.preventDefault());

  resize(); A.setScale(Math.min(2, Math.max(1, zoom * dpr * 1.25))); setLevel(0); title(); requestAnimationFrame(frame);
  if (document.fonts) document.fonts.load('40px Titan', '0×ą');
  window.__km = { get s() { return { lvl, H, S, mode, over, done, busy, paused, mi }; }, play, order, step, save, toMenu, map, forge, quests, screen(e) { const p = pos(e), z = zoom * zoomUser; return { x: (p.x - cam.x - cam.px) * z + W / 2, y: (p.y - 50 - cam.y - cam.py) * z + HH * 0.52 }; } };
})();

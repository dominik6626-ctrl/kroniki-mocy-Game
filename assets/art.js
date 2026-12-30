/* Cała grafika gry: rysowana wektorowo i buforowana w sprite'ach. */
(function () {
  'use strict';
  const { T, DX, DY, edge, rng } = KM;
  const TW = 64, TH = 32, HU = 36; // połówki pola i wysokość jednostki
  const INK = '#1d1026';
  let SS = 1.6;
  const cache = new Map();
  const proj = (x, y, z) => ({ x: (x - y) * TW, y: (x + y) * TH - (z || 0) * HU });

  const THEMES = [
    { g1: '#8fa04a', g2: '#74883a', g3: '#a9b45c', sand: '#e0b190', sandE: '#b99a5e', sand2: '#cf9b7c', w1: '#1fa3e6', w2: '#5fd0fa', cl: '#6f6a78', cl2: '#a29bab', out: '#1b8fd0',
      stone: ['#a9a99b', '#8c8d82'], side: ['#4c6a45', '#2f4a35'], trim: ['#d98a4c', '#a55a30'], leaf: ['#2f7a3a', '#4fa54a', '#8fd06a'], bloom: '#e85a8a' },
    { g1: '#d9a553', g2: '#c28c3f', g3: '#eac47a', sand: '#f3d79c', sandE: '#b9833c', sand2: '#e0bd7c', w1: '#18a9a4', w2: '#6be6d2', cl: '#94603a', cl2: '#c98f5a', out: '#14908f',
      stone: ['#e2c394', '#c9a674'], side: ['#b0713f', '#85492b'], trim: ['#3fa6a0', '#22716f'], leaf: ['#4d8a3c', '#74b04e', '#b8d873'], bloom: '#ff7a59' },
    { g1: '#dcebf5', g2: '#b9d3e6', g3: '#ffffff', sand: '#a9bdd2', sandE: '#7f98b5', sand2: '#93aac3', w1: '#2f6fc4', w2: '#8fd3ff', cl: '#5c7ba3', cl2: '#a9cdea', out: '#2a5fae',
      stone: ['#c3d3e4', '#9fb5cd'], side: ['#4d6690', '#34486f'], trim: ['#8fe0ff', '#4d9fd0'], leaf: ['#1f5a5c', '#2f7f78', '#e6f7ff'], bloom: '#9fe8ff' },
    { g1: '#4b3b45', g2: '#382b36', g3: '#665060', sand: '#a37a6c', sandE: '#5b3a3a', sand2: '#8c6459', w1: '#ff5a1f', w2: '#ffd04a', cl: '#2c1f2a', cl2: '#6a4650', out: '#d9440f',
      stone: ['#8b7b86', '#6d5d6a'], side: ['#4f3a4c', '#33243a'], trim: ['#e0642e', '#9c3418'], leaf: ['#5a2430', '#8a3436', '#ff8a3c'], bloom: '#ffb03c' }
  ];
  const GOLD = { stone: ['#ecd9a0', '#d8bd7c'], side: ['#c8943f', '#96662a'], trim: ['#f0bd58', '#b87b2c'] };

  function spr(key, w, h, ox, oy, fn) {
    let s = cache.get(key);
    if (!s) {
      const c = document.createElement('canvas'); c.width = Math.ceil(w * SS); c.height = Math.ceil(h * SS);
      const g = c.getContext('2d'); g.scale(SS, SS); g.translate(ox, oy); g.lineJoin = g.lineCap = 'round';
      fn(g); s = { c, w, h, ox, oy }; cache.set(key, s);
    }
    return s;
  }
  const blit = (g, s) => g.drawImage(s.c, -s.ox, -s.oy, s.w, s.h);
  function sh(g, d, fill, line, lw) {
    const p = typeof d === 'string' ? new Path2D(d) : d;
    if (line !== 0) { g.strokeStyle = line || INK; g.lineWidth = lw || 4; g.stroke(p); }
    if (fill) { g.fillStyle = fill; g.fill(p); }
  }
  const el = (x, y, a, b, r) => { const p = new Path2D(); p.ellipse(x, y, a, b, r || 0, 0, 7); return p; };
  function shade(hex, k) {
    const n = parseInt(hex.slice(1), 16), f = v => Math.max(0, Math.min(255, Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k))));
    return 'rgb(' + f(n >> 16) + ',' + f((n >> 8) & 255) + ',' + f(n & 255) + ')';
  }
  const lg = (g, x0, y0, x1, y1, a, b) => { const q = g.createLinearGradient(x0, y0, x1, y1); q.addColorStop(0, a); q.addColorStop(1, b); return q; };
  const glow = (g, x, y, r, col, a) => {
    const s = spr('glow' + col, 128, 128, 64, 64, q => { const z = q.createRadialGradient(0, 0, 0, 0, 0, 64); z.addColorStop(0, '#fff'); z.addColorStop(0.18, col); z.addColorStop(1, 'rgba(0,0,0,0)'); q.fillStyle = z; q.fillRect(-64, -64, 128, 128); });
    g.save(); g.globalAlpha *= a == null ? 1 : a; g.globalCompositeOperation = 'lighter'; g.drawImage(s.c, x - r, y - r, 2 * r, 2 * r); g.restore();
  };

  /* ---------- teren ---------- */
  function diamond(p, x, y, s, dy) {
    const c = proj(x, y); const a = TW * s, b = TH * s; dy = dy || 0;
    p.moveTo(c.x, c.y - b + dy); p.lineTo(c.x + a, c.y + dy); p.lineTo(c.x, c.y + b + dy); p.lineTo(c.x - a, c.y + dy); p.closePath();
  }
  function ground(L) {
    const th = THEMES[L.theme], W = (L.w + L.h) * TW, H = (L.w + L.h) * TH, k = Math.min(1.25, 4600 / W), r = rng(L.w * 31 + L.power);
    const cv = document.createElement('canvas'); cv.width = Math.ceil(W * k); cv.height = Math.ceil(H * k);
    const g = cv.getContext('2d', { alpha: false }), ox = L.h * TW, oy = TH; g.fillStyle = th.out; g.fillRect(0, 0, cv.width, cv.height);
    g.setTransform(k, 0, 0, k, ox * k, oy * k); g.lineJoin = g.lineCap = 'round';
    const all = new Path2D(), sand = new Path2D(), water = new Path2D(), water2 = new Path2D(), banks = [];
    for (let y = 0; y < L.h; y++) for (let x = 0; x < L.w; x++) {
      const c = L.at(x, y); diamond(all, x, y, 1.01);
      if (c.t === T.SAND) diamond(sand, x, y, 1.01);
      const wet = q => q && (q.t === T.WATER || q.t === T.BRIDGE || (q.t === T.STAIR && q.wet));
      if (wet(c)) { diamond(water, x, y, 0.93); diamond(water2, x, y, 1.02, 17); for (let d = 0; d < 4; d++) { const n = L.at(x + DX[d], y + DY[d]); if (n && !wet(n)) banks.push([x, y, d]); else if (n) { const m = proj(x + DX[d] / 2, y + DY[d] / 2); const p = new Path2D(); diamond(p, x + DX[d] / 2, y + DY[d] / 2, 0.93); water.addPath(p); } } }
    }
    sh(g, all, th.g1, shade(th.cl, -0.3), 26);
    g.save(); g.clip(all);
    for (let i = 0; i < L.w * L.h * 1.6; i++) {
      const p = proj(r() * L.w, r() * L.h); g.globalAlpha = 0.16 + r() * 0.2; g.fillStyle = r() < 0.5 ? th.g2 : th.g3;
      g.beginPath(); g.ellipse(p.x, p.y, 20 + r() * 60, 10 + r() * 24, 0, 0, 7); g.fill();
    }
    g.globalAlpha = 1;
    // piasek z miękkim, organicznym brzegiem
    g.strokeStyle = th.sandE; g.globalAlpha = 0.45; g.lineWidth = 46; g.stroke(sand); g.globalAlpha = 1; g.lineWidth = 26; g.strokeStyle = shade(th.sand2, 0.05); g.stroke(sand); g.lineWidth = 14; g.strokeStyle = th.sand; g.stroke(sand); g.fillStyle = th.sand; g.fill(sand);
    g.save(); g.clip(sand);
    for (let y = 0; y < L.h; y++) for (let x = 0; x < L.w; x++) if (L.at(x, y).t === T.SAND) for (let i = 0; i < 4; i++) {
      const p = proj(x + r() - 0.5, y + r() - 0.5), q = r(); g.globalAlpha = 0.13 + r() * 0.16;
      g.fillStyle = q < 0.55 ? th.sand2 : shade(th.sand, 0.45); g.beginPath(); g.ellipse(p.x, p.y, 14 + r() * 44, 5 + r() * 14, -0.2, 0, 7); g.fill();
      if (q > 0.86) { g.globalAlpha = 0.5; g.fillStyle = shade(th.sand2, -0.25); g.beginPath(); g.ellipse(p.x, p.y, 4 + r() * 5, 3, 0, 0, 7); g.fill(); g.globalAlpha = 0.8; g.fillStyle = shade(th.sand, 0.4); g.beginPath(); g.ellipse(p.x - 1, p.y - 2, 3, 1.6, 0, 0, 7); g.fill(); }
      if (q < 0.05) { g.globalAlpha = 0.35; g.strokeStyle = shade(th.sand2, -0.35); g.lineWidth = 2; g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x + 14, p.y + 5); g.lineTo(p.x + 20, p.y + 14); g.lineTo(p.x + 38, p.y + 16); g.stroke(); }
    }
    g.restore(); g.globalAlpha = 1;
    // rzeka wcięta w teren
    g.strokeStyle = th.g3; g.lineWidth = 34; g.globalAlpha = 0.5; g.stroke(water); g.globalAlpha = 1; g.strokeStyle = shade(th.cl, -0.35); g.lineWidth = 20; g.stroke(water); g.fillStyle = shade(th.cl, -0.2); g.fill(water);
    g.save(); g.clip(water); g.fillStyle = th.w1; g.fill(water2);
    for (let i = 0; i < L.w * L.h * 0.9; i++) { const p = proj(r() * L.w, r() * L.h); g.globalAlpha = 0.12 + r() * 0.25; g.fillStyle = r() < 0.7 ? th.w2 : shade(th.w1, -0.2); g.beginPath(); g.ellipse(p.x, p.y, 20 + r() * 40, 4 + r() * 6, 0, 0, 7); g.fill(); }
    g.restore(); g.globalAlpha = 1;
    // głazy na brzegach
    banks.sort((a, b) => a[0] + a[1] - b[0] - b[1]);
    for (const [x, y, d] of banks) for (let i = 0; i < 4; i++) {
      const u = (i + 0.5) / 4 - 0.5 + (r() - 0.5) * 0.12, p = proj(x + DX[d] * 0.5 + (DX[d] ? 0 : u), y + DY[d] * 0.5 + (DY[d] ? 0 : u)), s = 9 + r() * 6;
      const top = d >= 2; const hh = top ? 17 : 9;
      sh(g, el(p.x, p.y + (top ? 7 : 1), s, hh * 0.85), th.cl, INK, 2.5); sh(g, el(p.x - 1, p.y + (top ? 1 : -3), s * 0.82, hh * 0.45), th.cl2, 0);
    }
    g.restore();
    // mosty
    for (let y = 0; y < L.h; y++) for (let x = 0; x < L.w; x++) if (L.at(x, y).t === T.BRIDGE) {
      const ax = L.walk(x + 1, y) || L.walk(x - 1, y); const Q = (a, b, c, d2, f, z, ln) => { const P = new Path2D(); [[a, b], [c, b], [c, d2], [a, d2]].forEach(([u, v], i) => { const p = ax ? proj(x + u, y + v, z) : proj(x + v, y + u, z); i ? P.lineTo(p.x, p.y) : P.moveTo(p.x, p.y); }); P.closePath(); sh(g, P, f, ln === undefined ? INK : ln, 2.5); };
      Q(-0.56, -0.5, 0.56, 0.5, shade(th.side[1], -0.3), -0.3);
      for (let i = 0; i < 3; i++) Q(-0.56 + i * 0.374, -0.46, -0.56 + (i + 1) * 0.374, 0.46, i % 2 ? th.stone[0] : shade(th.stone[1], 0.12), 0.05);
      Q(-0.56, -0.56, 0.56, -0.42, th.trim[0], 0.16); Q(-0.56, 0.42, 0.56, 0.56, th.trim[0], 0.16);
    }
    return { c: cv, x: -ox, y: -oy, w: cv.width / k, h: cv.height / k };
  }

  function face(g, side, z0, z1, col, trim, r, arch) {
    g.save(); if (side) g.transform(TW, -TH, 0, -HU, 0, TH); else g.transform(TW, TH, 0, -HU, -TW, 0);
    const base = side ? col[1] : col[0];
    g.fillStyle = shade(base, -0.35); g.fillRect(-0.005, z0, 1.01, z1 - z0);
    const rows = Math.round((z1 - z0) * 1.7), rh = (z1 - z0) / rows;
    for (let i = 0; i < rows; i++) for (let j = -1; j < 3; j++) {
      const w = 0.42, x0 = Math.max(0, j * w + (i % 2 ? 0.2 : 0)), x1 = Math.min(1, (j + 1) * w + (i % 2 ? 0.2 : 0)); if (x1 - x0 < 0.03) continue;
      g.fillStyle = shade(base, (r() - 0.45) * 0.3); g.fillRect(x0 + 0.012, z0 + i * rh + 0.03, x1 - x0 - 0.024, rh - 0.06);
      g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(x0 + 0.012, z0 + (i + 1) * rh - 0.08, x1 - x0 - 0.024, 0.05);
    }
    if (arch) {
      const A = (a, b, t, f) => { g.fillStyle = f; g.beginPath(); g.moveTo(a, z0); g.lineTo(a, z0 + t * 0.6); g.quadraticCurveTo(a, z0 + t, (a + b) / 2, z0 + t); g.quadraticCurveTo(b, z0 + t, b, z0 + t * 0.6); g.lineTo(b, z0); g.fill(); };
      A(0.16, 0.84, 1.62, INK); A(0.18, 0.82, 1.56, trim[side ? 1 : 0]); A(0.28, 0.72, 1.3, '#150f1e'); A(0.34, 0.72, 1.16, shade(base, -0.6));
    }
    // pas ozdobny u góry
    g.fillStyle = INK; g.fillRect(-0.005, z1 - 0.36, 1.01, 0.36);
    for (let j = 0; j < 3; j++) { g.fillStyle = shade(trim[side ? 1 : 0], (r() - 0.5) * 0.18); g.fillRect(j / 3 + 0.012, z1 - 0.32, 1 / 3 - 0.024, 0.29); }
    g.fillStyle = lg(g, 0, z0, 0, z0 + 1, 'rgba(10,5,30,.42)', 'rgba(10,5,30,0)'); g.fillRect(0, z0, 1, 1);
    g.restore();
  }
  function vine(g, r, x, y, len, th) {
    g.strokeStyle = shade(th.leaf[0], -0.2); g.lineWidth = 3; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 8, y + len / 2, x, y + len); g.stroke();
    for (let i = 0; i < len; i += 8) { const a = i % 16 ? 5 : -5; g.fillStyle = th.leaf[i % 3 ? 1 : 2]; g.beginPath(); g.ellipse(x + a, y + i, 7, 4, a * 0.1, 0, 7); g.fill(); }
  }
  function block(L, x, y) {
    const c = L.at(x, y), th = THEMES[L.theme], m = c.mat && L.theme !== 3 ? GOLD : th, wall = c.t === T.WALL; let mask = 0;
    for (let d = 0; d < 4; d++) { const n = L.at(x + DX[d], y + DY[d]); if (!n || !(n.t === T.BLOCK || n.t === T.STAIR || n.t === T.WALL) || edge(n, (d + 2) % 4) !== c.h) mask |= 1 << d; }
    const v = (x * 7 + y * 13) % 6, key = ['b', L.theme, c.mat, c.h, mask, v, c.t].join(), top = c.h * HU;
    return spr(key, 148, 84 + top + 14, 74, 44 + top, g => {
      const r = rng(v * 77 + mask);
      if (mask & 2) face(g, 0, 0, c.h, m.side, m.trim, r, v === 1 || (wall && v === 4)); if (mask & 1) face(g, 1, 0, c.h, m.side, m.trim, r, v === 3 || (wall && v === 0));
      g.translate(0, -top);
      const P = new Path2D('M0-32L64 0L0 32L-64 0Z'); sh(g, P, m.stone[0], shade(m.stone[1], -0.12), 1.5);
      g.save(); g.clip(P); g.fillStyle = 'rgba(255,255,255,.14)'; if (v % 2) g.fill(new Path2D('M0-32L64 0L32 16L-32-16Z')); for (let i = 0; i < 3; i++) { g.globalAlpha = 0.25; g.fillStyle = m.stone[1]; g.beginPath(); g.ellipse((r() - 0.5) * 80, (r() - 0.5) * 36, 12 + r() * 14, 5, 0, 0, 7); g.fill(); }
      if (v === 2) { g.globalAlpha = 0.5; g.strokeStyle = shade(m.stone[1], -0.35); g.lineWidth = 2; g.stroke(new Path2D('M-20-6L-6 0L2 10L18 12')); } g.restore();
      g.strokeStyle = shade(m.stone[1], -0.2); g.lineWidth = 2; g.stroke(new Path2D('M-32-16L32 16'));
      // krawędź z cegieł
      const strip = d => { g.save(); if (d === 0 || d === 2) { g.transform(TW, TH, -TW, TH, 0, 0); } else g.transform(-TW, TH, TW, TH, 0, 0);
        const e = d === 0 || d === 1 ? 0.36 : -0.5; g.fillStyle = INK; g.fillRect(e, -0.5, 0.15, 1); for (let j = 0; j < 3; j++) { g.fillStyle = shade(m.trim[0], (r() - 0.35) * 0.3); g.fillRect(e + 0.02, -0.49 + j / 3, 0.115, 1 / 3 - 0.025); } g.restore(); };
      // osie: dir0 = +x (prawy dół), dir1 = +y (lewy dół)
      const map = d => { g.save(); if (d % 2) g.scale(-1, 1); strip(d % 2 ? (d === 1 ? 0 : 2) : d); g.restore(); };
      for (const d of [2, 3, 0, 1]) if (mask & (1 << d)) map(d);
      if (L.theme !== 1 && c.h >= 2 && (v === 5 || v === 2)) { if (mask & 2) vine(g, r, -34, 18, 22 + r() * 24, th); if (mask & 1) vine(g, r, 30, 18, 18 + r() * 28, th); }
      if (L.theme === 2) { g.globalAlpha = 0.55; g.fillStyle = '#fff'; g.beginPath(); g.ellipse(-8, -4, 34, 12, 0.1, 0, 7); g.fill(); }
    });
  }
  function stair(L, x, y) {
    const c = L.at(x, y), th = THEMES[L.theme], m = c.mat && L.theme !== 3 ? GOLD : th;
    return spr(['s', L.theme, c.mat, c.h, c.dir].join(), 140, 84 + 3 * HU, 70, 40 + 2 * HU, g => {
      const N = 4, st = []; for (let i = 0; i < N; i++) { const a = -0.5 + i / N, b = a + 1 / N, z = c.h + (i + 1) / N; let bx; if (c.dir === 0) bx = [a, -0.5, b, 0.5]; if (c.dir === 2) bx = [-b, -0.5, -a, 0.5]; if (c.dir === 1) bx = [-0.5, a, 0.5, b]; if (c.dir === 3) bx = [-0.5, -b, 0.5, -a]; st.push({ bx, z }); }
      st.sort((p, q) => p.bx[0] + p.bx[1] - q.bx[0] - q.bx[1]);
      const poly = (pts, f, l) => { const P = new Path2D(); pts.forEach((p, i) => { const q = proj(p[0], p[1], p[2]); i ? P.lineTo(q.x, q.y) : P.moveTo(q.x, q.y); }); P.closePath(); sh(g, P, f, l, 1.6); };
      for (const { bx: [a, b, u, w], z } of st) {
        poly([[a, w, 0], [u, w, 0], [u, w, z], [a, w, z]], c.dir % 2 ? shade(m.stone[1], -0.1) : m.side[0], INK); poly([[u, b, 0], [u, w, 0], [u, w, z], [u, b, z]], c.dir % 2 ? m.side[1] : shade(m.stone[1], -0.22), INK);
        poly([[a, b, z], [u, b, z], [u, w, z], [a, w, z]], shade(m.stone[0], 0.12), shade(m.stone[1], -0.35));
        const e = 0.13; if (c.dir % 2) { poly([[a, b, z], [a + e, b, z], [a + e, w, z], [a, w, z]], m.trim[0], INK); poly([[u - e, b, z], [u, b, z], [u, w, z], [u - e, w, z]], m.trim[0], INK); } else { poly([[a, b, z], [u, b, z], [u, b + e, z], [a, b + e, z]], m.trim[0], INK); poly([[a, w - e, z], [u, w - e, z], [u, w, z], [a, w, z]], m.trim[0], INK); }
      }
    });
  }

  /* ---------- rośliny i skały ---------- */
  function decor(theme, kind, v) {
    const th = THEMES[theme];
    return spr(['d', theme, kind, v].join(), 190, 230, 95, 200, g => {
      const r = rng(v * 991 + kind.length * 17); g.fillStyle = 'rgba(25,15,40,.25)';
      const frond = (a, len, col) => { g.save(); g.rotate(a); sh(g, `M0 0Q${len * 0.5} ${-len * 0.38} ${len} ${len * 0.12}Q${len * 0.5} ${-len * 0.06} 0 0Z`, col, shade(th.leaf[0], -0.45), 2.5); g.restore(); };
      if (kind === 'tree') {
        g.beginPath(); g.ellipse(0, 0, 52, 20, 0, 0, 7); g.fill();
        if (theme === 2) { sh(g, 'M-8 2L-6-34L6-34L8 2Z', '#6b4a3c'); for (let i = 0; i < 4; i++) { const y = -24 - i * 32, w = 56 - i * 12; sh(g, `M${-w} ${y}Q0 ${y + 16} ${w} ${y}L0 ${y - 58}Z`, th.leaf[i % 2], INK, 3); sh(g, `M${-w * 0.62} ${y - 18}Q${-w * 0.2} ${y - 6} 0 ${y - 15}Q${w * 0.3} ${y - 8} ${w * 0.5} ${y - 24}L0 ${y - 58}Z`, '#f2fbff', 0); } return; }
        if (theme === 3) { sh(g, 'M-10 2Q-4-30-12-60L-46-104L-40-108L-10-78L-6-126L2-128L4-84L40-118L46-112L10-58Q6-24 12 2Z', '#2b1c2b', INK, 3); g.strokeStyle = '#ff6a2a'; g.lineWidth = 2.5; g.stroke(new Path2D('M0-6Q4-34-2-60L-6-80M2-56L18-76')); return; }
        if (theme === 1) { sh(g, 'M-8 2Q2-60 14-112L24-110Q14-50 10 2Z', '#a5713f', INK, 3); g.strokeStyle = '#7a4c28'; g.lineWidth = 2; for (let i = 0; i < 7; i++) g.stroke(new Path2D(`M${-5 + i * 2.6} ${-12 - i * 14}l13 2`)); g.translate(19, -112); for (const a of [-3.5, -2.9, 0.35, -0.25, -2.2, -0.9]) frond(a, 66 + r() * 14, th.leaf[r() < 0.5 ? 0 : 1]); return; }
        sh(g, 'M-9 2Q-6-40-10-70L10-70Q6-40 11 2Z', '#6b4a35', INK, 3); const bl = [[-34, -82, 32], [32, -86, 34], [0, -118, 38], [-6, -76, 34], [24, -120, 24]];
        for (const [x, y, s] of bl) sh(g, el(x, y, s, s * 0.8), th.leaf[0], INK, 5); for (const [x, y, s] of bl) { sh(g, el(x - 3, y - 5, s * 0.86, s * 0.62), th.leaf[1], 0); }
        for (let i = 0; i < 34; i++) { const b = bl[i % 5]; g.fillStyle = i % 3 ? th.leaf[2] : shade(th.leaf[0], -0.1); g.globalAlpha = 0.75; g.beginPath(); g.ellipse(b[0] + (r() - 0.6) * b[2] * 1.3, b[1] + (r() - 0.7) * b[2] * 0.9, 7, 3.4, r() * 3, 0, 7); g.fill(); }
      } else if (kind === 'bush') {
        g.beginPath(); g.ellipse(0, 0, 34, 13, 0, 0, 7); g.fill();
        if (theme === 1 && v % 2) { sh(g, 'M-10 2L-10-20Q-30-18-30-44Q-24-52-18-44L-18-32L-10-32L-10-62Q0-76 10-62L10-24L18-24L18-46Q24-54 30-46Q32-14 10-12L10 2Z', '#5a9a48', INK, 3.5); g.strokeStyle = '#bfe08a'; g.lineWidth = 2; g.stroke(new Path2D('M0-62V-4M-5-56V-6M5-56V-6')); return; }
        if (theme === 3) { for (const [x, h, w] of [[-14, 30, 9], [12, 26, 8], [0, 50, 11]]) sh(g, `M${x - w} 2L${x - w * 0.7} ${-h * 0.7}L${x} ${-h}L${x + w} ${-h * 0.6}L${x + w} 2Z`, lg(g, 0, -h, 0, 2, '#ffc04a', '#b9251a'), INK, 3); return; }
        if (theme === 2) { for (const [x, h, w] of [[-14, 28, 9], [13, 24, 8], [0, 46, 11]]) sh(g, `M${x - w} 2L${x - w * 0.7} ${-h * 0.7}L${x} ${-h}L${x + w} ${-h * 0.6}L${x + w} 2Z`, lg(g, 0, -h, 0, 2, '#effcff', '#5aaee0'), INK, 3); return; }
        g.translate(0, -8); for (const a of [-3.3, -2.8, -2.3, 0.15, -0.35, -0.85, -1.2, -1.75]) frond(a, 36 + r() * 14, th.leaf[(r() * 2) | 0]); for (const a of [-2.6, -0.5, -1.5]) frond(a, 26, th.leaf[2]);
      } else if (kind === 'rock') {
        g.beginPath(); g.ellipse(0, 2, 34, 13, 0, 0, 7); g.fill(); sh(g, 'M-28 4L-30-12L-14-30L8-32L26-14L28 4Q0 14-28 4Z', th.cl, INK, 3.5); sh(g, 'M-26-12L-13-27L7-29L2-14L-14-8Z', th.cl2, 0); sh(g, 'M10 6L12-10L24-16L34-4L32 6Q22 10 10 6Z', shade(th.cl, 0.1), INK, 3);
      } else if (kind === 'ruin') {
        g.beginPath(); g.ellipse(0, 4, 40, 16, 0, 0, 7); g.fill(); sh(g, 'M-24 6V-6L0-14L24-6V6L0 16Z', th.side[0], INK, 3.5); const h = 40 + v * 16; sh(g, `M-15-2L-15 ${-h}L-6 ${-h - 10}L4 ${-h - 2}L15 ${-h - 12}L15-2Q0 8-15-2Z`, th.stone[1], INK, 3.5); sh(g, `M2 3L2 ${-h}L4 ${-h - 2}L15 ${-h - 12}L15-2Z`, 'rgba(20,10,40,.28)', 0); g.strokeStyle = shade(th.stone[1], -0.4); g.lineWidth = 2; for (let y = -14; y > -h; y -= 14) g.stroke(new Path2D(`M-15 ${y}Q0 ${y + 8} 15 ${y}`)); if (theme !== 1 && theme !== 3) vine(g, r, -8, -h, h * 0.7, th);
      } else { // kępka
        for (let i = 0; i < 7; i++) { const x = -15 + i * 5; g.strokeStyle = th.leaf[i % 3]; g.lineWidth = 3; g.beginPath(); g.moveTo(x, 0); g.quadraticCurveTo(x, -8, x + (i - 3) * 2.2, -12 - r() * 8); g.stroke(); }
        if (v % 2) { g.fillStyle = th.bloom; g.beginPath(); g.arc(6, -15, 4, 0, 7); g.arc(-8, -13, 3.4, 0, 7); g.fill(); }
      }
    });
  }

  /* ---------- postacie: części ciała składane w ruchu ---------- */
  const HERO = [
    { a: '#5b2b3a', a2: '#8c4350', m: '#e6b04a', cape: '#7a1f33', eye: '#5fd8ff', plume: '#2f62d8', glow: '#3f8cff' },
    { a: '#2b3f7a', a2: '#4f74c4', m: '#e9c46a', cape: '#1f2f66', eye: '#7ff0ff', plume: '#2f8cff', glow: '#4ab4ff' },
    { a: '#b8782a', a2: '#f3c552', m: '#fff0b0', cape: '#b3261e', eye: '#fff2a0', plume: '#ff5a2a', glow: '#ffae2a' },
    { a: '#4b2a86', a2: '#9a62ea', m: '#d8f4ff', cape: '#2a1658', eye: '#ff9df5', plume: '#5ff0e0', glow: '#c06aff' }
  ];
  const FOE = [
    { s: '#c8322c', s2: '#ef6650', d: '#7d1822', cl: '#2a2f58', cl2: '#46508c', m: '#8b8da8' },
    { s: '#b0742a', s2: '#e5ad4e', d: '#6b3d17', cl: '#5a2447', cl2: '#8f3d68', m: '#c9a45a' },
    { s: '#3f74b8', s2: '#7fb8ec', d: '#22406f', cl: '#d6dfea', cl2: '#ffffff', m: '#a9c4da' },
    { s: '#5a2f45', s2: '#97506a', d: '#2f1628', cl: '#2a1b26', cl2: '#ff6a2a', m: '#ff9a4a' }
  ];
  const at = (g, x, y, r, s) => { g.save(); g.translate(x, y); if (r) g.rotate(r); blit(g, s); g.restore(); };

  function weapon(g, t) {
    if (t === 0) { sh(g, 'M-3 6V-12H3V6Z', '#4a2a22'); sh(g, 'M-14-12Q0-20 14-12L11-7H-11Z', '#e6b04a'); sh(g, 'M-9-16L-12-62L-4-84L10-70L9-46L13-40L9-16Z', lg(g, -10, 0, 10, 0, '#20306e', '#5a86e8')); sh(g, 'M-1-20L-2-66L4-70L3-20Z', '#8fc2ff', 0); }
    if (t === 1) { sh(g, 'M-3 34L-2-74L3-74L3 34Z', '#5b3f8c'); sh(g, 'M-4-62Q16-104 56-74Q30-80 16-60Q8-50-4-54Z', lg(g, 0, -90, 40, -60, '#2f7ce0', '#bff4ff')); sh(g, 'M-3-74Q-16-72-20-60Q-10-64-2-60Z', '#e9c46a'); g.fillStyle = '#7ff0ff'; g.beginPath(); g.arc(1, -64, 5, 0, 7); g.fill(); }
    if (t === 2) { sh(g, 'M-3 8V-12H3V8Z', '#7a1f1f'); sh(g, 'M-17-10L-10-20H10L17-10L0-5Z', '#ffd35a'); sh(g, 'M-10-18L-13-66L0-96L13-66L10-18Z', lg(g, -10, 0, 12, 0, '#ff7a1f', '#fff0a0')); sh(g, 'M-2-22L-3-66L0-82L3-66L2-22Z', '#fffbe0', 0); }
    if (t === 3) { sh(g, 'M-3 40L-3-60H3V40Z', '#d8f4ff'); sh(g, 'M0-104L10-72L30-84L22-50L0-42L-22-50L-30-84L-10-72Z', lg(g, 0, -100, 0, -44, '#eaffff', '#a04aff')); sh(g, 'M0-94L5-66L0-52L-5-66Z', '#fff', 0); }
  }
  function hero(g, t, p) {
    const c = HERO[t], k = 'h' + t, S = (n, w, h, x, y, f) => spr(k + n, w, h, x, y, f);
    const leg = S('leg', 40, 46, 18, 8, q => { sh(q, 'M-7-4L8-4L7 18L10 28Q12 34 4 34H-8Q-12 30-8 24Z', c.a); sh(q, 'M-6 8Q1 4 8 8L7 18Q1 22-6 18Z', c.m, INK, 2.5); sh(q, 'M-7 26Q2 24 10 28L10 33H-9Z', c.a2, INK, 2.5); });
    const body = S('body', 84, 84, 42, 62, q => {
      sh(q, 'M-20-42Q-34-8-30 16L-14 10L-4 18L6 10L18 14Q22-10 18-42Z', c.cape); sh(q, 'M-18-40Q0-50 18-40L16-12Q12 0 0 2Q-12 0-16-12Z', c.a); sh(q, 'M-13-38Q0-44 13-38L9-22Q0-14-9-22Z', c.a2, INK, 2.5);
      sh(q, 'M0-35L6-28L0-18L-6-28Z', c.eye, c.m, 3); sh(q, 'M-16-13Q0-6 16-13L15-6Q0 1-15-6Z', c.m, INK, 2.5); sh(q, 'M-9-5L0 14L9-5Z', c.a2, INK, 2.5);
    });
    const head = S('head', 90, 92, 45, 66, q => {
      sh(q, 'M-8-34Q-34-58-38-30Q-40-10-26 2Q-28-20-6-24Z', c.plume); sh(q, 'M-20-8Q-22-34 2-36Q24-34 22-8Q18 8 2 10Q-16 8-20-8Z', c.a); sh(q, 'M-17-14Q-16-32 2-33Q16-32 19-18Q2-26-17-14Z', c.a2, 0);
      sh(q, 'M-6-12Q8-17 21-11L19 0Q8 6-3 0Z', '#120c22', INK, 2); q.fillStyle = c.eye; q.beginPath(); q.ellipse(4, -7, 4.4, 2.8, 0.25, 0, 7); q.ellipse(15, -7, 3.6, 2.8, -0.25, 0, 7); q.fill();
      sh(q, 'M10-36L16-58L20-32L10-16L4-32Z', c.m); sh(q, 'M-19-22L-34-42L-26-16L-16-8Z', c.m); sh(q, 'M-14 4Q4 14 20 3L16 10Q4 16-10 10Z', c.m, INK, 2.5);
    });
    const arm = S('arm', 40, 48, 20, 12, q => { sh(q, 'M-6-2H6L6 18Q8 28 0 29Q-8 28-6 18Z', c.a); sh(q, 'M-7 14H7L6 23H-6Z', c.m, INK, 2.5); sh(q, 'M-12 2Q-14-10 0-10Q14-10 12 2Q0 8-12 2Z', c.a2); sh(q, 'M-9 0Q0 5 9 0', null, c.m, 2.5); });
    const wpn = S('wpn', 110, 160, 45, 112, q => weapon(q, t));
    const wing = S('wing', 90, 110, 78, 76, q => { const cols = [0, ['#8fd8ff', '#eafcff'], ['#ffb43c', '#fff2b8'], ['#a35cff', '#e6d0ff']][t] || ['#000', '#000']; for (let i = 3; i >= 0; i--) { q.save(); q.rotate(-0.75 + i * 0.36); sh(q, `M0 0Q-34-16-${70 - i * 9}-2Q-44 12 0 8Z`, lg(q, 0, 0, -66, 0, cols[1], cols[0]), INK, 3); q.restore(); } });
    const w = Math.sin(p.walk), run = p.moving ? 1 : 0, bob = run ? Math.abs(Math.cos(p.walk)) * 5 : Math.sin(p.t * 2.6) * 1.5;
    const sw = p.atk > 0 ? (p.atk < 0.35 ? -1.5 * (p.atk / 0.35) : -1.5 + 3.9 * Math.min(1, (p.atk - 0.35) / 0.25)) : 0;
    if (t) { const f = Math.sin(p.t * (run ? 14 : 3.4)) * 0.16; at(g, -12, -62 - bob, f, wing); g.save(); g.translate(8, -62 - bob); g.scale(-0.7, 0.85); g.rotate(f); blit(g, wing); g.restore(); }
    at(g, -14, -56 - bob, run ? w * 0.7 : 0.15, arm);
    at(g, -7, -32, run * w * 0.8, leg); at(g, 7, -32, -run * w * 0.8, leg);
    at(g, 0, -30 - bob, run * 0.1 + sw * 0.06, body); at(g, 2, -78 - bob, run * 0.06, head);
    g.save(); g.translate(16, -58 - bob); g.rotate((run ? -w * 0.45 : -0.25 + Math.sin(p.t * 2.6) * 0.03) + sw * 0.75); at(g, 1, 24, 0.95 + sw * 0.35, wpn); blit(g, arm); g.restore();
  }

  /* Wrogowie rysowani przodem w lewo. */
  function goblin(g, th, p) {
    const c = FOE[th], k = 'g' + th, S = (n, w, h, x, y, f) => spr(k + n, w, h, x, y, f);
    const leg = S('leg', 34, 36, 18, 6, q => { sh(q, 'M-5-2H6L4 14L6 22Q6 26-2 26H-12Q-12 20-5 18Z', c.s); sh(q, 'M-5 6H5V14H-5Z', c.cl, INK, 2.5); });
    const body = S('body', 64, 66, 32, 50, q => { sh(q, 'M-15-34Q0-44 15-34Q20-16 14 0L4 10L0 2L-7 9L-14 0Q-20-16-15-34Z', c.cl); sh(q, 'M-15-28Q0-18 14-30L15-22Q0-10-16-20Z', c.cl2, 0); sh(q, 'M-15-8Q0-2 15-8V-2Q0 4-15-2Z', '#7a4c2a', INK, 2.5); sh(q, 'M-5-8H4V0H-5Z', c.m, INK, 2.5); });
    const head = S('head', 116, 84, 60, 58, q => {
      sh(q, 'M12-20Q34-46 52-44Q46-16 14-6Z', c.s); sh(q, 'M18-18Q34-36 45-38Q38-18 17-10Z', c.d, 0); sh(q, 'M-14-20Q-34-42-50-36Q-42-12-16-6Z', c.s); sh(q, 'M-20-17Q-34-31-43-31Q-36-15-19-9Z', c.d, 0);
      sh(q, 'M-21-12Q-20-34 0-36Q22-34 21-12Q18 8-2 10Q-20 8-21-12Z', c.s); sh(q, 'M-20-16Q-10-26 20-16Q24-38 0-42Q-6-54 6-52Q-24-52-20-16Z', c.cl); sh(q, 'M-14-26Q-4-34 14-27', null, c.cl2, 3);
      sh(q, 'M-15-14L-3-10L-4-5Q-12-4-15-14Z', '#ffe14a', INK, 2.5); sh(q, 'M14-14L3-10L4-5Q11-4 14-14Z', '#ffe14a', INK, 2.5); q.fillStyle = '#1a0a12'; q.beginPath(); q.arc(-7, -8, 1.8, 0, 7); q.arc(6, -8, 1.8, 0, 7); q.fill();
      sh(q, 'M-4-6Q-14-2-10 2Q-4 4 1-2Z', c.s2, INK, 2); sh(q, 'M-13 2Q0 10 13 0Q8 8-2 8Q-10 8-13 2Z', '#3a0a14', INK, 2); sh(q, 'M-8 5L-6 0L-3 6ZM5 6L7 0L9 3Z', '#fff', 0);
    });
    const arm = S('arm', 100, 100, 70, 46, q => { sh(q, 'M-5-2H6L4 16L-2 24L-10 18Z', c.s); sh(q, 'M-6 8H5L3 15H-7Z', c.cl, INK, 2.5); q.translate(-5, 21); q.rotate(0.62); sh(q, 'M7-3H-6V4H7Z', '#7a4c2a', INK, 3); sh(q, 'M-6-5Q-34 6-46-22Q-50 22-20 20Q-8 16-6 6Z', lg(q, -40, -10, -10, 20, '#eef4ff', '#8c9ac4'), INK, 3.5); sh(q, 'M-10 0Q-30 8-42-8', null, '#fff', 2); });
    const b = Math.sin(p.t * 3.2 + p.ph) * 2, a = p.atk > 0 ? Math.sin(p.atk * Math.PI) * 1.5 : 0;
    g.save(); g.translate(13, -42 + b); g.scale(0.92, 0.92); g.rotate(-0.55 + a); blit(g, arm); g.restore();
    at(g, -8, -24, 0, leg); at(g, 9, -24, 0, leg); at(g, 0, -20 + b * 0.5, -0.06, body); at(g, -5, -58 + b, b * 0.012 - a * 0.1, head); at(g, -15, -42 + b, a, arm);
  }
  function orc(g, th, p, boss) {
    const c = FOE[th], k = (boss ? 'o' : 'r') + th, S = (n, w, h, x, y, f) => spr(k + n, w, h, x, y, f);
    const leg = S('leg', 54, 50, 28, 8, q => { sh(q, 'M-11-4H12L10 20L13 32Q14 37 4 37H-18Q-20 28-10 24Z', c.s); sh(q, 'M-12-4H13L12 10L4 16L-4 10L-11 14Z', '#2b2233'); sh(q, 'M-16 33L-14 28L-10 33ZM-8 33L-6 28L-2 33Z', '#ffe9c4', 0); });
    const body = S('body', 130, 116, 65, 84, q => {
      sh(q, 'M-36-60Q0-76 36-60Q46-30 26-2Q0 12-26-2Q-46-30-36-60Z', c.s); sh(q, 'M-28-54Q-4-62-2-42Q-6-28-24-32Q-34-40-28-54Z', c.s2, 0); sh(q, 'M28-54Q8-62 4-42Q8-28 22-32Q34-40 28-54Z', c.s2, 0);
      q.strokeStyle = c.d; q.lineWidth = 3; q.stroke(new Path2D('M-1-54V-10M-24-31Q-10-24-2-32M22-31Q10-24 2-32M-13-20Q-1-16 11-20M-12-11Q-1-7 10-11')); sh(q, 'M-29-8Q0 6 29-8L27 4Q0 18-27 4Z', '#5a3524'); sh(q, 'M-8 0H8L6 14H-6Z', c.m, INK, 3); sh(q, 'M-34-56L22 0L28-6L-24-62Z', '#5a3524', INK, 3);
      if (boss) sh(q, 'M-14 6L-8 26L0 16L8 26L14 6Z', '#8c1f2a', INK, 3);
    });
    const head = S('head', 90, 100, 45, 66, q => {
      sh(q, 'M-20-14L-36-24L-24-2ZM20-14L36-24L24-2Z', c.s); sh(q, 'M-22-14Q-22-38 0-38Q22-38 22-14Q24 10 12 18H-14Q-24 10-22-14Z', c.s); sh(q, 'M-18-22Q0-34 16-24Q0-28-18-22Z', c.s2, 0);
      sh(q, 'M-20-16L-2-10L18-17L16-10L0-6L-18-9Z', c.d, INK, 2); sh(q, 'M-15-9L-5-6Q-10-1-15-9ZM13-9L4-6Q8-1 13-9Z', '#ffe14a', 0); sh(q, 'M-5-4H4L6 2H-7Z', c.s2, INK, 2);
      sh(q, 'M-17 6Q0-1 15 6L12 16H-14Z', '#3a0a14', INK, 3); sh(q, 'M-16 14L-15 0L-9 13ZM14 14L13 0L7 13Z', '#fff4d6', INK, 2); sh(q, 'M-6 16L-4 10L-1 16ZM1 16L3 10L5 16Z', '#fff4d6', 0);
      if (boss) { sh(q, 'M-6-36Q-12-60 4-62Q2-52 12-56Q12-44 8-36Z', '#20141f'); sh(q, 'M-18-32L-14-46L-5-37L0-50L6-37L15-46L18-32Q0-40-18-32Z', '#f0c04a'); } else sh(q, 'M-7-37Q-6-50 6-50Q2-44 6-37Z', '#20141f', INK, 3);
    });
    const arm = S('arm', 74, 88, 36, 26, q => { sh(q, 'M-12-6H12Q18 14 11 26L10 42Q8 50-2 50Q-12 50-11 40L-13 24Q-18 8-12-6Z', c.s); sh(q, 'M-9 0Q-14 12-8 20Q-2 12-2-2Z', c.s2, 0); sh(q, 'M-12 26H12L11 38H-12Z', '#2b2233', INK, 3); const m = boss ? '#6f8fd0' : c.m; sh(q, 'M-20 4Q-24-16 0-18Q24-16 20 4Q0 12-20 4Z', shade(m, -0.35)); sh(q, 'M-14-4Q-14-13 0-13Q12-13 13-5Q0-9-14-4Z', m, 0); sh(q, 'M-14-12L-20-26L-6-16ZM14-12L20-26L6-16Z', '#eee6d6', INK, 3); });
    const wpn = S('wpn', 170, 120, 140, 60, q => {
      if (boss) { sh(q, 'M24-4H-104V5H24Z', '#5a3524'); sh(q, 'M-70-6Q-60-44-96-52Q-122-30-118 0Q-122 30-96 52Q-60 44-70 6Z', lg(q, -118, 0, -64, 0, '#e8f0ff', '#6a7699')); sh(q, 'M-112-26Q-118 0-112 26', null, '#fff', 3); sh(q, 'M-78-9H-96V10H-78Z', '#f0c04a'); }
      else { sh(q, 'M12-5H-8V6H12Z', '#5a3524'); sh(q, 'M-8-15H-16V16H-8Z', '#8a8fa8'); sh(q, 'M-16-10L-86-9L-104 2L-84 11L-16 10Z', lg(q, 0, -10, 0, 12, '#f2f6ff', '#8792b8')); sh(q, 'M-20 0H-88', null, '#fff', 2); }
    });
    const b = Math.sin(p.t * 2.2 + p.ph) * 2, a = p.atk > 0 ? Math.sin(p.atk * Math.PI) * 1.4 : 0;
    at(g, 36, -84 + b, -0.12 - b * 0.02, arm); at(g, -15, -36, 0, leg); g.save(); g.translate(17, -36); g.scale(-1, 1); blit(g, leg); g.restore();
    at(g, 0, -34 + b * 0.4, 0, body); at(g, -5, -96 + b, -a * 0.08, head);
    g.save(); g.translate(-34, -84 + b); g.rotate(0.14 + a); at(g, -2, 42, 0.05 + a * 0.35, wpn); blit(g, arm); g.restore();
  }
  function captive(g, th, p) {
    const D = [['#6c3bb0', '#2f6ad8', '#ffd35a'], ['#c04a6a', '#e08a3a', '#4a2a1e'], ['#2f8c8a', '#dff2ff', '#c86a3a'], ['#8c2f3a', '#e0a040', '#f2e6d0']][th];
    const s = spr('cap' + th, 80, 130, 40, 116, q => {
      sh(q, 'M-14-60Q-24-20-26 2Q0 12 26 2Q22-22 13-60Z', D[0]); sh(q, 'M-6-56Q-10-20-8 5Q0 7 8 5Q8-20 5-56Z', shade(D[0], 0.35), 0); sh(q, 'M-15-46Q0-38 14-46V-39Q0-31-16-39Z', '#ffd35a', INK, 2.5);
      sh(q, 'M-14-58L-22-38L-6-32M13-58L22-38L6-32', null, INK, 12); sh(q, 'M-14-58L-22-38L-6-32M13-58L22-38L6-32', null, '#ffd9b8', 6);
      sh(q, 'M-22-84Q-28-50-18-44Q-8-52 0-52Q10-52 18-44Q28-50 22-84Z', D[2]); sh(q, 'M-18-80Q-18-100 0-100Q18-100 18-80Q16-62 0-60Q-16-62-18-80Z', '#ffd9b8'); sh(q, 'M-20-76Q-24-108 0-108Q24-108 20-76Q14-94-2-94Q-14-92-20-76Z', D[2]); sh(q, 'M-24-74Q-28-114 0-115Q28-114 24-74Q22-102 0-103Q-22-102-24-74Z', D[1]);
      q.fillStyle = INK; q.beginPath(); q.ellipse(-7, -79, 2.6, 4, 0, 0, 7); q.ellipse(7, -79, 2.6, 4, 0, 0, 7); q.fill(); q.fillStyle = '#fff'; q.beginPath(); q.arc(-6, -81, 1.2, 0, 7); q.arc(8, -81, 1.2, 0, 7); q.fill(); sh(q, 'M-4-69Q0-66 4-69', null, '#a0403a', 2);
    });
    g.save(); g.scale(1, 1 + Math.sin(p.t * 5) * 0.015); blit(g, s); g.restore();
    if (!p.free) { g.save(); g.translate(30, -150 + Math.sin(p.t * 4) * 5); blit(g, spr('bang', 74, 90, 37, 40, q => { sh(q, 'M0-34Q32-34 32-4Q32 22 6 25L0 42L-6 25Q-32 22-32-4Q-32-34 0-34Z', '#fff'); sh(q, 'M-6-24H6L4 4H-4Z', '#ffb52a', INK, 3); sh(q, el(0, 13, 5, 5), '#ffb52a', INK, 3); })); g.restore(); }
  }
  function item(g, kind) {
    blit(g, spr('i' + kind, 110, 130, 55, 100, q => {
      const G = (a, b) => lg(q, 0, -80, 0, 0, a, b);
      if (kind === 'sword') { q.rotate(0.3); q.translate(0, -14); q.scale(0.95, 0.95); sh(q, 'M-3 6V-10H3V6Z', '#7a4c2a'); sh(q, 'M-15-8L-9-17H9L15-8L0-4Z', '#ffd35a'); sh(q, 'M-8-16L-10-62L0-78L10-62L8-16Z', G('#e4fff4', '#1fb58c')); sh(q, 'M-1-20V-66', null, '#fff', 3); }
      else if (kind === 'scythe') { q.rotate(0.25); q.translate(-4, -30); q.scale(0.85, 0.85); weapon(q, 1); }
      else if (kind === 'axe') { q.rotate(0.25); sh(q, 'M-4 0V-74H4V0Z', '#7a4c2a'); sh(q, 'M4-72Q30-86 38-56Q34-32 4-40Z', G('#fff', '#8a93b8')); sh(q, 'M-4-72Q-24-78-28-56Q-24-38-4-42Z', G('#fff', '#8a93b8')); }
      else if (kind === 'armor') { sh(q, 'M-24-58L-10-64Q0-54 10-64L24-58L34-40L20-34V-8Q0 2-20-8V-34L-34-40Z', G('#f4f8ff', '#7f8fb8')); sh(q, 'M0-54V-8M-18-36Q0-26 18-36', null, '#e6b04a', 4); sh(q, el(0, -34, 6, 6), '#5fd8ff'); }
      else if (kind === 'helmet') { sh(q, 'M0-56Q-20-92-36-66Q-38-40-26-28Z', '#d8342f'); sh(q, 'M-24-20Q-28-62 2-62Q30-60 26-20L14-10V-30H-2L-6-10Z', G('#fff0b8', '#c9862a')); sh(q, 'M-2-32H26', null, INK, 5); }
      else if (kind === 'ring') { sh(q, el(0, -26, 21, 21), '#f0b83a'); sh(q, el(0, -26, 12, 12), '#5a3a14'); sh(q, 'M-12-54L0-68L12-54L0-40Z', '#ff5a8a'); sh(q, 'M-6-54L0-61L2-54Z', '#ffd0e0', 0); }
      else if (kind === 'crystal') { sh(q, 'M-20-34L-6-78L12-70L22-32L0-6Z', lg(q, -20, -70, 20, -10, '#aef6ff', '#6a3cff')); sh(q, 'M-6-74L0-34L-16-34ZM2-30L18-32L1-10Z', 'rgba(255,255,255,.45)', 0); }
      else if (kind === 'key') { q.rotate(0.35); sh(q, 'M-4-46H5V-2H18V-10H11V-16H18V-24H5Z', '#ffcf3f'); sh(q, el(0, -58, 17, 17), '#ffcf3f'); sh(q, el(0, -58, 7, 7), '#5a3a14'); }
      else if (kind === 'elixir') { sh(q, 'M-8-72H8V-50Q28-40 26-22Q24-4 0-4Q-24-4-26-22Q-28-40-8-50Z', 'rgba(235,225,255,.95)'); sh(q, 'M-22-28Q-10-34 0-28Q12-22 22-28Q24-8 0-8Q-24-8-22-28Z', lg(q, 0, -30, 0, -5, '#ff7af0', '#8a2be2'), 0); sh(q, 'M-10-80H10V-70H-10Z', '#a5713f'); sh(q, 'M-14-40Q-19-34-18-26', null, '#fff', 4); }
    }));
  }
  function gate(g, d) {
    g.save(); if (d % 2 === 0) g.scale(-1, 1);
    blit(g, spr('gate', 180, 200, 90, 160, q => {
      // brama w płaszczyźnie osi x (lewy górny - prawy dolny)
      q.transform(1, 0.5, 0, 1, 0, 0); sh(q, 'M-34 4V-84Q0-124 34-84V4Z', '#3a2a22'); for (let x = -26; x <= 26; x += 13) sh(q, `M${x} 2V${-96 + Math.abs(x) * 0.5}`, null, INK, 9); for (let x = -26; x <= 26; x += 13) sh(q, `M${x} 2V${-96 + Math.abs(x) * 0.5}`, null, '#b9a27a', 4); sh(q, 'M-32-34H32M-32-66H32', null, INK, 9); sh(q, 'M-32-34H32M-32-66H32', null, '#8f7a58', 4);
      sh(q, 'M-46 8V-88H-32V8ZM32 8V-88H46V8Z', '#8d8d96'); sh(q, 'M-50-88H-28V-100H-50ZM28-88H50V-100H28Z', '#e0b04a'); sh(q, 'M-13-36H13V-10H-13Z', '#ffcf3f'); sh(q, 'M-8-36V-46Q0-56 8-46V-36', null, INK, 8); sh(q, 'M-8-36V-46Q0-56 8-46V-36', null, '#d8dce8', 4); sh(q, el(0, -25, 4, 4), INK, 0);
    })); g.restore();
  }

  window.Art = {
    TW, TH, HU, INK, THEMES, HERO, proj, ground, block, stair, decor, blit, glow, spr, hero, item, gate, captive, shade,
    foe(g, e, theme, p) { if (e.type === 'goblin') goblin(g, theme, p); else if (e.boss) { g.save(); g.scale(1.42, 1.42); orc(g, theme, p, true); g.restore(); } else orc(g, theme, p, false); },
    size: e => (e.kind === 'foe' ? (e.boss ? 205 : e.type === 'goblin' ? 105 : 140) : e.kind === 'captive' ? 120 : e.kind === 'gate' ? 110 : 95),
    setScale(s) { SS = s; cache.clear(); }
  };
})();

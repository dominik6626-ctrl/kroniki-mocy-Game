/* Logika plansz: siatka, szukanie drogi, generator misji, kampania. Bez rysowania - da się testować w Node. */
(function (root) {
  'use strict';
  const T = { GRASS: 0, SAND: 1, WATER: 2, BLOCK: 3, STAIR: 4, BRIDGE: 5, WALL: 6 };
  // kierunki: 0:+x 1:+y 2:-x 3:-y
  const DX = [1, 0, -1, 0], DY = [0, 1, 0, -1];

  function rng(seed) {
    let a = seed >>> 0;
    const f = () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    f.int = (lo, hi) => lo + Math.floor(f() * (hi - lo + 1));
    f.pick = arr => arr[Math.floor(f() * arr.length)];
    f.shuffle = arr => {
      for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(f() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; }
      return arr;
    };
    return f;
  }

  class Level {
    constructor(w, h) {
      this.w = w; this.h = h; this.cells = []; this.ents = []; this.start = { x: 0, y: 0 };
      for (let i = 0; i < w * h; i++) this.cells.push({ t: T.GRASS, h: 0, dir: 0, mat: 0 });
    }
    at(x, y) { return x >= 0 && y >= 0 && x < this.w && y < this.h ? this.cells[y * this.w + x] : null; }
    rect(x, y, w, h, t, z, mat) {
      for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) {
        const c = this.at(i, j); if (c) { c.t = t; c.h = z || 0; c.mat = mat || 0; }
      }
    }
    // schody zajmują 2 pola i wspinają się w kierunku dir; (x,y) to dolne pole
    stairs(x, y, dir, mat) {
      for (let k = 0; k < 2; k++) {
        const c = this.at(x + DX[dir] * k, y + DY[dir] * k);
        c.t = T.STAIR; c.h = k; c.dir = dir; c.mat = mat || 0;
      }
    }
    add(kind, x, y, props) {
      const e = Object.assign({ id: this.ents.length, kind, x, y, alive: true }, props);
      this.ents.push(e); return e;
    }
    walk(x, y) { const c = this.at(x, y); return !!c && (c.t === T.SAND || c.t === T.BLOCK || c.t === T.STAIR || c.t === T.BRIDGE); }
    entAt(x, y) { return this.ents.find(e => e.alive && e.x === x && e.y === y); }
    step(x, y, d) {
      const nx = x + DX[d], ny = y + DY[d];
      if (!this.walk(x, y) || !this.walk(nx, ny)) return false;
      const a = edge(this.at(x, y), d), b = edge(this.at(nx, ny), (d + 2) % 4);
      return a !== null && a === b;
    }
    /* Droga z (sx,sy) do (tx,ty). Żywe istoty i przedmioty blokują pola poza celem. */
    path(sx, sy, tx, ty, ignoreEnts) {
      const W = this.w, key = (x, y) => y * W + x, N = W * this.h;
      const block = new Uint8Array(N);
      const cost = new Float64Array(N); // przy ignoreEnts zajęte pola są przechodnie, ale drogie: trasa omija wszystko, co się da
      for (const e of this.ents) if (e.alive) { if (ignoreEnts) cost[key(e.x, e.y)] = 1000; else block[key(e.x, e.y)] = 1; }
      const goal = key(tx, ty); block[goal] = 0;
      const dist = new Float64Array(N).fill(Infinity), prev = new Int32Array(N).fill(-1), done = new Uint8Array(N);
      const s = key(sx, sy); dist[s] = 0; const open = [s];
      while (open.length) {
        let bi = 0; for (let i = 1; i < open.length; i++) if (dist[open[i]] < dist[open[bi]]) bi = i;
        const cur = open.splice(bi, 1)[0]; if (done[cur]) continue; done[cur] = 1;
        if (cur === goal) break;
        const x = cur % W, y = (cur / W) | 0;
        const relax = (nx, ny, c) => { const k = key(nx, ny); c += cost[k]; if (dist[cur] + c < dist[k]) { dist[k] = dist[cur] + c; prev[k] = cur; open.push(k); } };
        const ok = [];
        for (let d = 0; d < 4; d++) {
          ok[d] = this.step(x, y, d) && !block[key(x + DX[d], y + DY[d])];
          if (ok[d]) relax(x + DX[d], y + DY[d], 1);
        }
        for (let d = 0; d < 4; d++) {
          const e = (d + 1) % 4; if (!ok[d] || !ok[e]) continue;
          const nx = x + DX[d] + DX[e], ny = y + DY[d] + DY[e];
          if (!this.walk(nx, ny) || block[key(nx, ny)]) continue;
          if (this.step(x + DX[d], y + DY[d], e) && this.step(x + DX[e], y + DY[e], d)) relax(nx, ny, 1.42);
        }
      }
      if (dist[goal] === Infinity) return null;
      const out = []; for (let k = goal; k !== -1; k = prev[k]) out.push({ x: k % W, y: (k / W) | 0 });
      return out.reverse();
    }
    /* Pierwsza przeszkoda na drodze do celu, gdy droga jest zamknięta. */
    blocker(sx, sy, e) {
      const p = this.path(sx, sy, e.x, e.y, true); if (!p) return null;
      for (const c of p) { const b = this.entAt(c.x, c.y); if (b && b !== e) return b; }
      return null;
    }
  }
  function edge(c, d) {
    if (c.t !== T.STAIR) return c.h;
    if (d === c.dir) return c.h + 1;
    if (d === (c.dir + 2) % 4) return c.h;
    return null;
  }

  const isFoe = e => e.kind === 'foe', isItem = e => e.kind === 'item';
  /* Reguły gry - wspólne dla gry i testów. */
  const Rules = {
    beats: (power, e) => power > e.val,
    gain: (power, e) => (e.mul ? power * e.mul : power + (e.val || 0)),
    goalDone(lvl, st) {
      switch (lvl.goal) {
        case 'boss': case 'gate': return !lvl.ents.some(e => e.boss && e.alive);
        case 'rescue': return !lvl.ents.some(e => e.kind === 'captive' && e.alive);
        case 'all': return !lvl.ents.some(e => isFoe(e) && e.alive);
        case 'crystals': return !lvl.ents.some(e => e.crystal && e.alive);
      }
    },
    canUse(e, st) { return isFoe(e) ? st.power > e.val : e.kind === 'gate' ? st.keys > 0 : true; },
    /* Czy zostało cokolwiek, co gracz może bezpiecznie zrobić? */
    movesLeft(lvl, x, y, st) { return lvl.ents.some(e => e.alive && Rules.canUse(e, st) && lvl.path(x, y, e.x, e.y)); }
  };

  const ITEM_KINDS = ['sword', 'armor', 'helmet', 'axe', 'ring'];

  /* Misja 1: układ i liczby odtworzone z nagrania. */
  function recorded() {
    const P = 5, L = new Level(33 + 2 * P, 27 + 2 * P), R = (x, y, w, h, t, z, m) => L.rect(x + P, y + P, w, h, t, z, m);
    R(7, -P, 2, 14, T.WATER); R(6, 8, 2, 13, T.WATER); R(6, 19, 27 + P, 2, T.WATER); R(24, 16, 2, 3, T.WATER); R(19, 13, 5, 1, T.WATER);
    R(15, 9, 9, 10, T.SAND); R(20, 13, 4, 1, T.WATER); R(24, 13, 1, 4, T.WATER);
    R(8, 10, 5, 5, T.BLOCK, 2, 1); L.stairs(14 + P, 12 + P, 2, 1);
    R(9, 3, 2, 7, T.BLOCK, 2, 0); L.stairs(7 + P, 4 + P, 0, 0);
    R(2, 2, 5, 6, T.SAND);
    R(17, 7, 1, 2, T.SAND); R(16, 3, 8, 4, T.SAND); R(24, 5, 2, 1, T.SAND); R(26, 2, 5, 6, T.SAND);
    R(26, 10, 5, 5, T.BLOCK, 2, 0); L.stairs(24 + P, 11 + P, 0, 0);
    R(17, 19, 1, 2, T.BRIDGE); R(12, 21, 8, 5, T.SAND);
    R(22, 19, 1, 2, T.BRIDGE); R(21, 21, 6, 5, T.SAND); R(20, 21, 1, 6, T.GRASS);
    R(1, 0, 6, 1, T.WALL, 4, 0); R(12, 0, 3, 7, T.WALL, 4, 0); R(26, -1, 5, 2, T.WALL, 5, 0); R(9, 1, 3, 1, T.WALL, 4, 0);
    L.start = { x: 15 + P, y: 12 + P };
    const foe = (x, y, val, type, o) => L.add('foe', x + P, y + P, Object.assign({ val, type }, o));
    L.add('item', 18 + P, 15 + P, { val: 35, item: 'scythe' });
    foe(17, 8, 256, 'orc'); foe(19, 4, 268, 'orc');
    foe(24, 5, 1666, 'ogre', { boss: true, name: 'Gorvak' });
    L.add('captive', 29 + P, 4 + P, {});
    foe(28, 6, 244, 'goblin');
    foe(16, 17, 278, 'goblin'); foe(17, 21, 3033, 'orc'); foe(13, 23, 459, 'orc'); foe(18, 24, 247, 'goblin');
    foe(22, 21, 986, 'goblin'); L.add('item', 25 + P, 23 + P, { val: 50, item: 'helmet' });
    foe(26, 11, 627, 'goblin'); L.add('item', 29 + P, 12 + P, { val: 45, item: 'armor' });
    L.add('item', 9 + P, 5 + P, { val: 40, item: 'sword' }); foe(4, 4, 777, 'goblin');
    L.power = 1533; L.goal = 'rescue'; L.theme = 0;
    L.solution = [0, 1, 2, 3, 4];
    const rest = L.ents.map(e => e.id).filter(i => i > 4);
    // reszta (opcjonalna): od najsłabszych, 3033 przed tym co jest za mostem
    L.solution.push(...rest.filter(i => ![7, 8, 9].includes(i)), 7, 8, 9);
    return L;
  }

  /* Generator: pokoje na siatce, połączenia szerokości 1 pola, strażnik przy każdym wejściu.
     Wartości nadawane są według kolejności rozwiązania, więc misja zawsze jest możliwa do przejścia. */
  function build(seed, o) {
    const r = rng(seed), P = 5, CS = 7, RS = 5;
    const L = new Level(o.cols * CS - 2 + 2 * P, o.rows * CS - 2 + 2 * P);
    const rooms = [], grid = {}, k = (c, w) => c + ',' + w;
    const mk = (c, w, parent, d) => {
      const room = { c, w, parent, d, kids: [], i: rooms.length, x: P + c * CS, y: P + w * CS, depth: parent ? parent.depth + 1 : 0, h: r() < 0.36 ? 2 : 0, mat: r() < 0.4 ? 1 : 0, doors: [] };
      if (parent) parent.kids.push(room);
      rooms.push(room); grid[k(c, w)] = room; return room;
    };
    mk(r.int(0, o.cols - 1), r.int(0, o.rows - 1), null, 0).h = 0;
    while (rooms.length < o.n) {
      const opts = [];
      for (const q of rooms) for (let d = 0; d < 4; d++) {
        const c = q.c + DX[d], w = q.w + DY[d];
        if (c >= 0 && w >= 0 && c < o.cols && w < o.rows && !grid[k(c, w)] && q.kids.length < 3) opts.push([c, w, q, d]);
      }
      if (!opts.length) return null;
      mk(...r.pick(opts));
    }
    const leaves = rooms.filter(q => !q.kids.length && q.parent).sort((a, b) => b.depth - a.depth);
    const last = leaves[0]; if (!last || last.depth < 2) return null;
    if (o.goal === 'gate') last.h = last.parent.h;
    // rzeki w przerwach między pokojami
    for (let c = 0; c < o.cols - 1; c++) if (r() < 0.6) L.rect(P + c * CS + RS, 0, 2, L.h, T.WATER);
    for (let w = 0; w < o.rows - 1; w++) if (r() < 0.6) L.rect(0, P + w * CS + RS, L.w, 2, T.WATER);
    for (const q of rooms) {
      if (q.h) L.rect(q.x, q.y, RS, RS, T.BLOCK, 2, q.mat);
      else {
        L.rect(q.x, q.y, RS, RS, T.SAND);
        for (const [cx, cy] of [[0, 0], [4, 0], [0, 4], [4, 4]]) if (r() < 0.45) L.at(q.x + cx, q.y + cy).t = T.GRASS;
      }
    }
    for (const q of rooms) if (q.parent) {
      const p = q.parent, off = r.int(1, 3), d = q.d;
      // pole wyjścia w rodzicu
      const ex = d === 0 ? p.x + 4 : d === 2 ? p.x : p.x + off, ey = d === 1 ? p.y + 4 : d === 3 ? p.y : p.y + off;
      const g1 = { x: ex + DX[d], y: ey + DY[d] }, g2 = { x: ex + 2 * DX[d], y: ey + 2 * DY[d] };
      if (p.h === q.h) for (const g of [g1, g2]) {
        const c = L.at(g.x, g.y);
        if (p.h) { c.t = T.BLOCK; c.h = 2; c.mat = p.mat; } else c.t = c.t === T.WATER ? T.BRIDGE : T.SAND;
      } else if (q.h > p.h) L.stairs(g1.x, g1.y, d, q.mat); else L.stairs(g2.x, g2.y, (d + 2) % 4, p.mat);
      p.doors.push({ x: ex, y: ey, d: (d + 2) % 4 });
      q.entry = { x: ex + 3 * DX[d], y: ey + 3 * DY[d] }; q.gate = g1; q.doors.push({ x: q.entry.x, y: q.entry.y, d });
    }
    // wysokie ruiny w pustych polach siatki
    for (let c = 0; c < o.cols; c++) for (let w = 0; w < o.rows; w++) if (!grid[k(c, w)] && r() < 0.75)
      L.rect(P + c * CS + 1, P + w * CS + 1, r.int(2, 3), r.int(2, 3), T.WALL, r.int(3, 4), r.int(0, 1));

    // kolejność rozwiązania: losowe otwieranie dostępnych pokoi, finał na końcu
    const order = [rooms[0]], front = rooms[0].kids.filter(q => q !== last);
    while (front.length) {
      const q = front.splice(Math.floor(r() * front.length), 1)[0];
      order.push(q); front.push(...q.kids.filter(z => z !== last));
    }
    order.push(last);
    const S = rooms[0]; L.start = { x: S.x + 2, y: S.y + 2 };
    const taken = [L.start];
    const spot = q => {
      const c = [];
      for (let y = 0; y < RS; y++) for (let x = 0; x < RS; x++) {
        const X = q.x + x, Y = q.y + y;
        if (!L.walk(X, Y)) continue;
        if (q.doors.some(D => Math.abs(D.x - X) + Math.abs(D.y - Y) <= 1)) continue;
        if (taken.some(t => Math.max(Math.abs(t.x - X), Math.abs(t.y - Y)) <= 1)) continue;
        c.push({ x: X, y: Y });
      }
      if (!c.length) return null; const s = r.pick(c); taken.push(s); return s;
    };
    let power = o.power; L.power = power; L.solution = [];
    const put = (kind, s, pr) => { const e = L.add(kind, s.x, s.y, pr); L.solution.push(e.id); if (kind === 'foe' || kind === 'item') power = Rules.gain(power, e); return e; };
    const foe = (s, extra) => {
      const f = o.f[0] + r() * (o.f[1] - o.f[0]);
      put('foe', s, Object.assign({ val: Math.max(1, Math.floor(power * f)), type: r() < 0.5 ? 'goblin' : 'orc' }, extra));
    };
    const item = (q, extra) => { const s = spot(q); if (!s) return false; put('item', s, Object.assign({ val: Math.max(5, Math.round(power * (0.05 + r() * 0.1) / 5) * 5), item: r.pick(ITEM_KINDS) }, extra)); return true; };
    const mids = order.slice(1, -1);
    const crystalRooms = o.goal === 'crystals' ? r.shuffle(mids.slice()).slice(0, 2).concat(last) : [];
    const keyRoom = o.goal === 'gate' ? mids[Math.floor(mids.length * (0.5 + r() * 0.49))] : null;
    const x2Room = o.x2 ? mids[Math.max(1, Math.floor(mids.length * 0.7))] : null;
    if (o.x2 && !x2Room) return null;
    for (const q of order) {
      const fin = q === last;
      if (fin && o.goal === 'gate') put('gate', q.gate, { d: q.d });
      if (!q.parent) { if (!item(q)) return null; if (r() < 0.6) { const s = spot(q); if (s) foe(s); } continue; }
      if (fin && (o.goal === 'rescue')) {
        put('foe', q.entry, { val: Math.floor(power * (0.78 + r() * 0.15)), type: 'ogre', boss: true, name: o.boss });
        const s = spot(q); if (!s) return null; put('captive', s, {});
        continue;
      }
      if (!(fin && o.goal === 'gate')) foe(q.entry);
      if (fin && o.goal !== 'crystals' && o.goal !== 'all') {
        const s = { x: q.x + 2, y: q.y + 2 }; if (taken.some(t => t.x === s.x && t.y === s.y)) return null; taken.push(s);
        put('foe', s, { val: Math.floor(power * (0.78 + r() * 0.15)), type: 'ogre', boss: true, name: o.boss });
        continue;
      }
      if (crystalRooms.includes(q)) { if (!item(q, { item: 'crystal', crystal: true })) return null; }
      if (q === keyRoom) { const s = spot(q); if (!s) return null; put('key', s, {}); }
      if (q === x2Room) { const s = spot(q); if (!s) return null; put('item', s, { mul: 2, item: 'elixir' }); }
      for (let n = r.int(0, 2); n > 0; n--) { const s = spot(q); if (s) foe(s); }
      if (r() < 0.5) item(q);
    }
    L.goal = o.goal; L.theme = o.theme; L.x2 = !!o.x2;
    return L;
  }

  /* Przechodzi misję zaplanowaną kolejnością; zwraca null albo opis błędu. */
  function verify(L) {
    const st = { power: L.power, keys: 0 }; let { x, y } = L.start, err = null, doneAt = -1;
    if (new Set(L.ents.map(e => e.x + ',' + e.y)).size !== L.ents.length) err = 'dwie istoty na jednym polu';
    L.solution.forEach((id, i) => {
      if (err) return;
      const e = L.ents[id], p = L.path(x, y, e.x, e.y);
      if (!p) { err = 'brak drogi do #' + id; return; }
      if (!Rules.canUse(e, st)) { err = 'za słaby na #' + id + ' (' + st.power + ' / ' + e.val + ')'; return; }
      const stop = isFoe(e) || e.kind === 'captive' || e.kind === 'gate' ? p[p.length - 2] || p[0] : p[p.length - 1];
      x = stop.x; y = stop.y; e.alive = false;
      if (isFoe(e) || isItem(e)) st.power = Rules.gain(st.power, e);
      if (e.kind === 'key') st.keys++; if (e.kind === 'gate') st.keys--;
      if (doneAt < 0 && Rules.goalDone(L, st)) doneAt = i;
    });
    if (!err && doneAt < 0) err = 'cel nieosiągnięty';
    if (!err && L.solution.length !== L.ents.length) err = 'rozwiązanie pomija istoty';
    L.ents.forEach(e => (e.alive = true)); L.finalPower = st.power;
    return err;
  }

  const WORLDS = [
    { name: 'Zaginiona Świątynia', boss: 'Gorvak', intro: 'Czerwona Horda wdarła się do świątyni w dżungli i porwała księżniczkę Elarę. Tylko Ty możesz ją odbić.' },
    { name: 'Spalone Piaski', boss: 'Szakhar', intro: 'Trop hordy prowadzi na pustynię. Pradawne ruiny kryją eliksiry, które podwajają moc - ale tylko raz.' },
    { name: 'Lodowe Szczyty', boss: 'Mroźny Uruk', intro: 'Za przełęczą czeka klan z lodu. Bramy są zamknięte, a klucze dobrze pilnowane.' },
    { name: 'Cytadela Ognia', boss: 'Władca Popiołów', intro: 'To tu zrodziła się horda. Zdobądź cytadelę i zakończ tę wojnę.' }
  ];
  // [tytuł, opis, cel]
  const M = [
    ['Odbij księżniczkę', 'Gorvak trzyma Elarę przy starej świątyni. Zbierz siły, zanim staniesz z nim twarzą w twarz.', 'rescue'],
    ['Zwiad w dżungli', 'Patrole hordy krążą między ruinami. Usuń dowódcę.', 'boss'],
    ['Kryształy strażników', 'Trzy kryształy zasilają tarczę świątyni. Znajdź je przed hordą.', 'crystals'],
    ['Czysta polana', 'Obóz hordy zagraża wiosce. Nie może zostać nikt.', 'all'],
    ['Jeniec z mostu', 'Kowal z wioski wpadł w ręce goblinów. Uwolnij go.', 'rescue'],
    ['Gniew Gorvaka', 'Gorvak wrócił, wściekły i silniejszy. Skończ z nim raz na zawsze.', 'boss'],
    ['Karawana widmo', 'Kupcy zniknęli bez śladu. Ktoś tu jednak przeżył.', 'rescue'],
    ['Podwójna moc', 'Pierwszy eliksir ×2! Im jesteś silniejszy, tym więcej daje. Nie pij go za wcześnie.', 'boss'],
    ['Oczy pustyni', 'Trzy klejnoty z posągu trafiły w ręce rabusiów.', 'crystals'],
    ['Zapieczętowany grobowiec', 'Za bramą śpi strażnik. Najpierw znajdź klucz.', 'gate'],
    ['Oaza bez wody', 'Horda zatruwa studnie. Przegoń ją co do jednego.', 'all'],
    ['Pan wydm', 'Szakhar czeka na szczycie ruin. Eliksir może przesądzić o wszystkim.', 'boss'],
    ['Zamarznięty bród', 'Przez lód widać ślady jeńców. Pospiesz się.', 'rescue'],
    ['Lodowa brama', 'Klucz do przełęczy nosi ktoś z klanu.', 'gate'],
    ['Serca zimy', 'Trzy lodowe serca podtrzymują zamieć.', 'crystals'],
    ['Wilcza przełęcz', 'Klan zajął cały wąwóz. Oczyść drogę dla armii.', 'all'],
    ['Wieża zimna', 'W wieży trzymają zwiadowczynię. Brama nie wchodzi w grę - idź górą.', 'rescue'],
    ['Tron z lodu', 'Mroźny Uruk zamknął się w twierdzy. Zdobądź klucz i wejdź.', 'gate'],
    ['Popielne pola', 'Ziemia pali w stopy, a horda dopiero się zbiera.', 'all'],
    ['Kuźnia hordy', 'Bez trzech żarowych kamieni kuźnia zgaśnie.', 'crystals'],
    ['Lochy cytadeli', 'Pod lawą są cele. Ktoś wciąż woła o pomoc.', 'rescue'],
    ['Czarna brama', 'Ostatnia brama przed tronem.', 'gate'],
    ['Ostatni garnizon', 'Nie zostawiaj wrogów za plecami.', 'all'],
    ['Władca Popiołów', 'To koniec drogi. Albo on, albo Ty.', 'boss']
  ];
  const PER = 6;
  const GOALS = {
    boss: 'Pokonaj bossa', rescue: 'Uwolnij jeńca', all: 'Pokonaj wszystkich wrogów', crystals: 'Zbierz 3 kryształy', gate: 'Znajdź klucz i pokonaj bossa'
  };
  const MISSIONS = M.map((m, i) => ({ i, world: Math.floor(i / PER), title: m[0], text: m[1], goal: m[2], reward: 60 + i * 15 }));

  function load(i) {
    if (i === 0) return recorded();
    const m = MISSIONS[i], w = m.world, t = i / (MISSIONS.length - 1);
    const n = Math.min(14, 6 + Math.floor(t * 9));
    const o = {
      cols: n > 9 ? 4 : 3, rows: n > 12 ? 5 : n > 7 ? 4 : 3, n, goal: m.goal, theme: w, boss: WORLDS[w].boss,
      power: Math.round(1533 * Math.pow(1.055, i)), f: [0.06, 0.42 - t * 0.17], x2: i === 7 || i === 11 || (w >= 2 && i % 2 === 1)
    };
    for (let s = 0; s < 400; s++) { const L = build(i * 7919 + s * 104729 + 11, o); if (L && !verify(L)) return L; }
    throw new Error('Nie udało się zbudować misji ' + i);
  }

  root.KM = { T, DX, DY, rng, Level, edge, Rules, WORLDS, MISSIONS, GOALS, PER, load, verify, isFoe, isItem };
  if (typeof module !== 'undefined') module.exports = root.KM;
})(typeof window !== 'undefined' ? window : globalThis);

// The demo city: a large, serviced, varied town that shows every system at work. For the title screen, visual checks and performance tests.
import { eveningPeak } from './modern/energy.js';
import { NET, WATER, DIRS } from './constants.js';
import { BUILDINGS, TOOLS } from './catalog.js';
import { hash2 } from './rng.js';
import { placeNear, placeNearSteps, wireTo, spine, populateSteps, watersideSteps, attach, joinBlocks, mendSteps } from './planner.js';
import { street } from './eras.js';

const L = 6; // block pitch: one street and five tiles
/** Lays everything with ordinary commands, then fills the lots. Works on any map; funds, speed and undo history are left as they were. From 2025 on it also shows the contemporary works. */
export function buildDemoCity(game, options) { const it = demoCitySteps(game, options); for (let r; ;) { r = it.next(); if (r.done) return r.value; } }
/**
 * The same city a little at a time: a generator that stops every few milliseconds of work, so that a page can go on drawing.
 * Each stop yields { part: 0..1, text }; the last value is what buildDemoCity returns. Nobody may play or save the game until it is over.
 */
export function* demoCitySteps(game, { fill = 0.93, level = 3.2, modern = game.state.year >= 2025 } = {}) {
  const s = game.state, keep = { sandbox: s.sandbox, unlocked: [...(s.unlocked || [])], editor: s.editor }, back = () => { s.sandbox = keep.sandbox; s.unlocked = keep.unlocked; s.editor = keep.editor; };
  s.sandbox = true; s.editor = false;
  try {
    const d = new Demo(game); d.modern = modern; let info = null;
    if (d.town.length) info = (yield* counted(d.build(fill, level), d));
    back(); game.clearUndo();
    if (!info) return { blocks: 0, buildings: 0 };
    d.part = .8; d.text = 'Una giornata di prova'; yield* counted(game.sim.primeSteps(), d);
    return { blocks: d.town.length, buildings: game.world.buildings.size, grown: info.grown, links: d.bridges, centre: d.hub, park: d.park && { x: d.park.X + 6, y: d.park.Y + 6 }, sites: d.sites };
  } finally { back(); }
}
/** Runs the inner work and tells how far along it is; the stretch up to the next stage fills up slowly. */
function* counted(it, d) { let stage = -1, k = 0; for (;;) { const r = it.next(); if (r.done) return r.value; if (d.part !== stage) { stage = d.part; k = 0; } yield { part: Math.min(.99, stage + (NEXT.find(q => q > stage) - stage) * (1 - 1 / (1 + ++k / 300))), text: d.text }; } }
const NEXT = [.08, .2, .3, .38, .52, .64, .68, .72, .8, 1];

class Demo {
  constructor(game) {
    this.g = game; this.w = game.world; this.n = game.world.size; this.year = game.state.year; this.sites = {}; this.bridges = 0; this.margin = this.n > 100 ? 8 : this.n > 70 ? 5 : 3;
    this.outline();
  }
  run(tool, x0, y0, x1 = x0, y1 = y0) { return this.g.exec({ tool, x0, y0, x1, y1 }).ok; }
  known(id) { const t = TOOLS[id] || TOOLS['b_' + id]; return !!t && t.year <= this.year; }
  at(a, b) { return this.grid.get(b * 100 + a); }

  // ------------------------------------------------------------------ the plan
  /** Usable blocks grouped in one town with an uneven edge: each direction stops at its own distance from the centre. */
  outline() {
    const { w, n, margin: m } = this, K = Math.floor((n - 2 * m - 1) / L), cells = new Map(), key = (a, b) => b * 100 + a;
    for (let b = 0; b < K; b++) for (let a = 0; a < K; a++) {
      const X = m + a * L, Y = m + b * L; let land = 0, lo = 99, hi = 0;
      for (let y = Y; y <= Y + L; y++) for (let x = X; x <= X + L; x++) if (!w.water[y * n + x]) { land++; lo = Math.min(lo, w.minH(x, y)); hi = Math.max(hi, w.maxH(x, y)); }
      if (land >= (L + 1) ** 2 - 4 && hi - lo <= 4) cells.set(key(a, b), { a, b, X, Y, flat: hi - lo });
    }
    const group = pool => { const seen = new Set(); let best = []; for (const c of pool.values()) { if (seen.has(c)) continue; const grp = [c]; seen.add(c); for (let q = 0; q < grp.length; q++) for (const [dx, dy] of DIRS) { const o = pool.get(key(grp[q].a + dx, grp[q].b + dy)); if (o && !seen.has(o)) { seen.add(o); grp.push(o); } } if (grp.length > best.length) best = grp; } return best; };
    let town = group(cells); this.grid = new Map(); this.town = town; if (!town.length) return;
    const mx = town.reduce((t, c) => t + c.a, 0) / town.length, my = town.reduce((t, c) => t + c.b, 0) / town.length; let far = 1;
    for (const c of town) { c.d = Math.hypot(c.a - mx, c.b - my); c.ang = Math.atan2(c.b - my, c.a - mx); far = Math.max(far, c.d); }
    if (town.length > 60) {
      const edge = c => far * (0.8 + 0.13 * Math.sin(c.ang * 3 + n) + 0.09 * Math.sin(c.ang * 5 + 1) + 0.05 * hash2(c.a, c.b, 17)), inside = new Map(town.filter(c => c.d < edge(c)).map(c => [key(c.a, c.b), c]));
      town = group(inside);
    }
    this.far = Math.max(1, ...town.map(c => c.d)); this.town = town.sort((p, q) => p.d - q.d || p.b - q.b || p.a - q.a);
    for (const c of town) { this.grid.set(key(c.a, c.b), c); c.h = hash2(c.a, c.b, 31); c.r = c.d / this.far; }
    const c = town[0]; this.center = c; this.hub = { x: c.X + 3, y: c.Y + 3 };
  }
  /** Who stands where: the centre, a great park, services at regular intervals, homes everywhere, works on one side and offices from the middle outwards. */
  zoning() {
    const { town, center } = this, free = c => c && !c.kind;
    center.kind = 'square';
    const parkAt = town.length > 40 && town.find(c => c.d > 1.4 && [[0, 0], [1, 0], [0, 1], [1, 1]].every(([x, y]) => free(this.at(c.a + x, c.b + y)) && this.at(c.a + x, c.b + y).a !== center.a && this.at(c.a + x, c.b + y).b !== center.b));
    if (parkAt) { this.park = parkAt; for (const [x, y] of [[0, 0], [1, 0], [0, 1], [1, 1]]) this.at(parkAt.a + x, parkAt.b + y).kind = 'park'; }
    const list = (type, every, start, min = 0) => { if (!this.known(type)) return; for (let k = start; k < town.length; k += every) { const c = town.slice(k).find(q => free(q) && !q.has && q.d >= min); if (!c) return; if (BUILDINGS[type].w > 3) c.kind = 'big'; c.has = type; } };
    list('s_police', 19, 3); list('s_fire', 23, 9); list('s_school', 20, 6); list('s_hospital', 30, 12); list('p_big', 11, 2); list('s_college', 80, 18); list('s_museum', 90, 4); list('p_arena', 400, 26); list('p_zoo', 400, 40); list('s_prison', 400, Math.floor(town.length * 0.85));
    const lots = this.lots = town.filter(free), PER = { z_rl: 15, z_rh: 82, z_cl: 13, z_ch: 100, z_il: 18, z_ih: 70 }, sum = re => lots.reduce((t, c) => t + (re.test(c.kind) ? PER[c.kind] * (c.has ? 0.6 : 1) : 0), 0);
    for (const c of lots) c.kind = c.r < 0.6 || c.h > 0.72 ? 'z_rh' : 'z_rl';
    // the industrial side is the one with most land away from the centre
    const side = town.at(-1).ang, off = c => Math.abs(Math.atan2(Math.sin(c.ang - side), Math.cos(c.ang - side))), edge = lots.filter(c => c.r > 0.45 && !c.has), works = (edge.length ? edge : lots.slice(1)).sort((p, q) => off(p) - p.r * 0.6 - off(q) + q.r * 0.6), shops = [...lots].sort((p, q) => p.r + p.h * 0.45 - q.r - q.h * 0.45);
    const big = Math.max(0, Math.min(1, Math.log10(Math.max(1, sum(/^z_r/) * 23 / 10000)))); // a town lives of workshops, a metropolis of offices
    this.side = side;
    for (let k = 0; k < works.length && sum(/^z_i/) < sum(/^z_r/) * (0.235 - 0.04 * big); k++) works[k].kind = works[k].h > 0.4 ? 'z_ih' : 'z_il';
    for (let k = 0; k < shops.length && sum(/^z_c/) < sum(/^z_r/) * (0.18 + 0.03 * big); k++) if (/^z_r/.test(shops[k].kind)) shops[k].kind = shops[k].r < 0.6 ? (shops[k].h > 0.36 ? 'z_cl' : 'z_ch') : 'z_cl';
    // rubbish is sorted and burnt among the works
    const bins = lots.filter(c => /^z_i/.test(c.kind) && !c.has), dumps = bins.length ? bins : lots.filter(c => !c.has).slice(-3), need = Math.max(1, Math.ceil(town.length / 12));
    for (let k = 0; k < Math.min(need, dumps.length); k++) dumps[Math.floor(k * dumps.length / need)].has = this.known('g_incin') ? 'g_incin' : 'g_landfill';
  }

  // ------------------------------------------------------------------ the works
  *build(fill, level) {
    const { town, w, g } = this, at = (part, text) => { this.part = part; this.text = text; };
    at(.01, 'Traccio le vie'); for (const c of town) if (c.flat && c.flat <= 2) { this.run('level', c.X + 3, c.Y + 3, c.X + 5, c.Y + 5); yield; }
    this.zoning(); yield* this.streets();
    at(.08, 'Preparo gli isolati'); for (const c of town) { this.block(c); yield; }
    for (const c of town) if (c.kind !== 'park') { spine(g, c.X, c.Y, L); yield; }
    yield* this.joints();
    at(.2, 'Porto le strade fuori città'); yield* this.exits(); yield* this.railway(); yield* this.highway();
    at(.3, 'Scavo il porto'); yield* this.harbour(); yield* this.airfield();
    at(.38, 'Accendo le centrali'); yield* this.energy(); yield* this.waterworks();
    at(.52, 'Sistemo il lungomare'); yield* this.transit(); yield* this.seafront(); yield* this.landmarks(); yield* this.hamlets();
    if (this.modern && this.contemporary) { at(.64, 'Aggiungo le cose di oggi'); yield* this.contemporary(); }
    at(.68, 'Arrivano gli abitanti'); const grown = yield* populateSteps(g, { share: fill, level });
    at(.72, 'Controllo le linee'); this.dark = yield* mendSteps(g, 120);
    for (const at of [this.sites.port, this.sites.airport]) if (at) for (let k = 0; k < at.W * at.H; k++) { if (wireTo(g, { x: at.x + k % at.W, y: at.y + ((k / at.W) | 0) }, 60)) break; yield; }
    // quays and runways open at once
    g.sim.recomputeUtilities(); yield; yield* g.sim.traffic.begin(); for (let k = 0; k < 45; k++) { g.sim.special.grow(); yield; }
    for (const b of w.buildings.values()) if (BUILDINGS[b.type]?.housing) b.people = Math.round(BUILDINGS[b.type].housing * 0.7);
    return { grown };
  }
  *streets() {
    for (const { X, Y } of this.town) { for (const [x0, y0, x1, y1] of [[X, Y, X + L, Y], [X, Y, X, Y + L], [X + L, Y, X + L, Y + L], [X, Y + L, X + L, Y + L]]) this.run('road', x0, y0, x1, y1); yield; }
    // streets that jump rivers and gaps between districts: the line tool turns them into bridges
    for (const c of this.town) for (const [dx, dy] of [[1, 0], [0, 1]]) {
      if (this.at(c.a + dx, c.b + dy)) continue;
      for (let k = 2; k <= 4; k++) { const o = this.at(c.a + dx * k, c.b + dy * k); if (!o) continue; if (this.run('road', c.X + dx * L, c.Y + dy * L, o.X, o.Y)) this.bridges++; break; }
    }
  }
  block(c) {
    const { X, Y, h, has } = c, put = (id, x, y) => this.known(id) && this.run('b_' + id, X + x, Y + y), tree = (x, y) => this.g.exec({ tool: 'tree', x0: X + x, y0: Y + y, radius: 0 });
    if (c.kind === 'square') { put('hw_loggia', 1, 1); put('hw_scalinata', 1, 4); for (const y of [1, 4]) put('p_plaza', 4, y); for (const [x, y] of [[1, 3], [5, 3]]) put('p_garden', x, y); return; }
    if (c.kind === 'park') return this.garden(c);
    if (c.kind === 'big') { // one large building: the rest of the block differs each time
      const def = BUILDINGS[has], u = 1 + ((h * 4 | 0) & 1) * (L - 1 - def.w), v = 1 + ((h * 4) >> 1) * (L - 1 - def.h); put(has, u, v);
      for (let y = 1; y < L; y++) for (let x = 1; x < L; x++) { if (this.w.bld[(Y + y) * this.n + X + x]) continue; const k = hash2(X + x, Y + y, 9); if (k < 0.3) put('p_garden', x, y); else if (k < 0.36) put('p_plaza', x, y); else if (k < 0.7) tree(x, y); }
      return;
    }
    if (has) { // a service takes a corner, lots fill what is left
      const { w: W, h: H } = BUILDINGS[has], u = (h * 4 | 0) & 1 ? L - W : 1, v = h >= .5 ? L - H : 1, ok = put(has, u, v);
      if (ok) { const id = /^g_/.test(has) ? 'g_recycle' : ['s_library', 's_clinic', 'p_plaza', 'p_garden'][(hash2(X, Y, 5) * 4) | 0], e = BUILDINGS[id]; put(id, u === 1 ? L - e.w : 1, v === 1 ? L - e.h : 1); }
    } else if (/^z_[rc]/.test(c.kind) && h > 0.25) { const [x, y] = [[3, 3], [1, 4], [4, 1], [4, 4], [2, 2]][(hash2(X, Y, 3) * 5) | 0]; put(['p_garden', 'p_plaza', 'p_garden', 's_clinic'][(hash2(Y, X, 3) * 4) | 0], x, y); }
    this.run(c.kind, X + 1, Y + 1, X + L - 1, Y + L - 1);
  }
  /** The great park: four blocks without streets, with a pond, woods, paths and a few attractions. */
  garden(c) {
    if (c !== this.park) return; const { X, Y } = c, S = 2 * L - 1, g = this.g;
    this.run('bulldoze', X + L, Y + 1, X + L, Y + S); this.run('bulldoze', X + 1, Y + L, X + S, Y + L);
    for (const [u, v] of [[1, 1], [S, S], [S, 1], [1, S]]) this.run('level', X + 6, Y + 6, X + u, Y + v); // a pond lies flat
    for (const [x, y] of [[5, 5], [6, 5], [5, 6], [6, 6], [7, 6], [6, 7], [7, 7], [4, 6]]) g.exec({ tool: 'water', x0: X + x, y0: Y + y, radius: 0 });
    for (const [id, x, y] of [['p_big', 1, 1], ['p_big', 9, 9], ['s_museum', 9, 1], ['p_plaza', 5, 1], ['p_plaza', 1, 6], ['p_plaza', 11, 6], ['p_plaza', 6, 11]]) this.run('b_' + id, X + x, Y + y);
    this.gallery = { x: X + 9, y: Y + 1 };
    if (this.known('bike')) { this.run('bike', X + 8, Y + 1, X + 8, Y + S); this.run('bike', X + 1, Y + 9, X + 7, Y + 9); }
    for (let y = 1; y <= S; y++) for (let x = 1; x <= S; x++) { const k = hash2(X + x, Y + y, 77); if (k < 0.42) g.exec({ tool: 'tree', x0: X + x, y0: Y + y, radius: 0 }); else if (k < 0.55) this.run('b_p_garden', X + x, Y + y); }
  }
  /** Current and mains cross every street; some neighbours of the same kind lose the street between them, so that the grid does not look ruled. */
  *joints() {
    for (const c of this.town) for (const [dx, dy] of [[1, 0], [0, 1]]) {
      const o = this.at(c.a + dx, c.b + dy); if (!o) continue;
      this.run('pipe', c.X + 3, c.Y + 3, c.X + 3 + dx * L, c.Y + 3 + dy * L); if (c.kind === 'park' || o.kind === 'park') continue;
      const avenue = dx ? o.a === this.center.a : o.b === this.center.b;
      if (!avenue && !c.joined && !o.joined && c.kind === o.kind && /^z_/.test(c.kind) && !c.has && !o.has && hash2(c.a * 2 + dx, c.b * 2 + dy, 47) < 0.6 && joinBlocks(this.g, c.X, c.Y, dx, dy, c.kind, L)) c.joined = o.joined = true;
      else this.run('wire', c.X + (dx ? L : 3), c.Y + (dx ? 3 : L));
      yield;
    }
    if (this.gallery) wireTo(this.g, this.gallery, 12);
  }

  // ------------------------------------------------------------------ outside the grid
  /** Best free rectangle near the town; `test` scores one (lower is better) or refuses it with null. */
  room(W, H, test, { relief = 3, near = 1, far = 14 } = {}) {
    const { w, n } = this, S = n + 1, busy = new Int32Array(S * S);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = y * n + x; busy[(y + 1) * S + x + 1] = (w.water[i] || w.bld[i] || w.zone[i] || w.net[i] ? 1 : 0) + busy[y * S + x + 1] + busy[(y + 1) * S + x] - busy[y * S + x]; }
    const gaps = this.gaps(W, H); let best = null, bs = Infinity;
    for (let y = 1; y + H < n; y++) for (let x = 1; x + W < n; x++) {
      if (busy[(y + H) * S + x + W] - busy[y * S + x + W] - busy[(y + H) * S + x] + busy[y * S + x]) continue;
      const gap = gaps[y * n + x]; if (gap < near || gap > far) continue;
      const v = test(x, y); if (v === null || v + gap >= bs) continue;
      let lo = 99, hi = 0; for (let v2 = y; v2 < y + H; v2++) for (let u = x; u < x + W; u++) { lo = Math.min(lo, w.minH(u, v2)); hi = Math.max(hi, w.maxH(u, v2)); } if (hi - lo > relief) continue;
      const q = v + gap + (hi - lo) * 1.5; if (q < bs) { bs = q; best = { x, y, W, H }; }
    }
    return best;
  }
  /** Tiles between a W x H rectangle anchored anywhere and the nearest block of the town. */
  gaps(W, H) {
    const { n } = this, all = (this.gapMaps ??= new Map()), key = W * 100 + H; if (all.has(key)) return all.get(key);
    if (!this.away) { // steps from every tile to the nearest block, two sweeps
      const d = this.away = new Uint8Array(n * n).fill(120); for (const c of this.town) for (let y = c.Y; y <= c.Y + L; y++) d.fill(0, y * n + c.X, y * n + c.X + L + 1);
      for (let i = 0; i < n * n; i++) { if (i % n) d[i] = Math.min(d[i], d[i - 1] + 1); if (i >= n) d[i] = Math.min(d[i], d[i - n] + 1); }
      for (let i = n * n - 1; i >= 0; i--) { if (i % n < n - 1) d[i] = Math.min(d[i], d[i + 1] + 1); if (i < n * n - n) d[i] = Math.min(d[i], d[i + n] + 1); }
    }
    const m = new Uint8Array(n * n).fill(99);
    for (let y = 0; y + H <= n; y++) for (let x = 0; x + W <= n; x++) { let g = 120; for (const v of [y, y + H - 1]) for (let u = x; u < x + W; u++) g = Math.min(g, this.away[v * n + u]); for (const u of [x, x + W - 1]) for (let v = y; v < y + H; v++) g = Math.min(g, this.away[v * n + u]); m[y * n + x] = Math.max(0, g - 1); }
    all.set(key, m); return m;
  }
  /** Cheapest street from the border of a rectangle to the town, and its power line. */
  *join({ x, y, W, H }) {
    const { w, n, g } = this, rim = []; let best = null;
    for (let u = x; u < x + W; u++) rim.push([u, y - 1], [u, y + H]); for (let v = y; v < y + H; v++) rim.push([x - 1, v], [x + W, v]);
    if (rim.some(([u, v]) => w.inb(u, v) && w.net[v * n + u] & NET.ROAD)) best = { near: true };
    else for (const [u, v] of rim) { yield; if (!w.inb(u, v) || w.water[v * n + u] || w.bld[v * n + u] || w.zone[v * n + u] || w.net[v * n + u]) continue; for (const c of this.town) for (const [X, Y] of [[c.X, c.Y], [c.X + L, c.Y + L]]) { const d = Math.abs(X - u) + Math.abs(Y - v); if (d < 34 && (!best || d < best.d)) { const p = g.preview({ tool: 'road', x0: u, y0: v, x1: X, y1: Y }); if (p.ok && !p.tiles.some(t => w.zone[t.y * n + t.x])) best = { d, line: [u, v, X, Y] }; } } }
    if (best?.line) { this.run('road', ...best.line); yield; }
    for (const [u, v] of [[x, y], [x + W - 1, y], [x, y + H - 1], [x + W - 1, y + H - 1]]) { if (wireTo(g, { x: u, y: v }, 40)) return true; yield; }
    return false;
  }
  height(x, y) { return this.w.minH(x, y); }
  *energy() {
    const { year, town, g, n, w, hub } = this, sideX = Math.cos(this.side), sideY = Math.sin(this.side), away = (x, y) => -((x - hub.x) * sideX + (y - hub.y) * sideY) * 0.35;
    const self = this, outside = function* (id, test = away, opt) { yield; const d = BUILDINGS[id], at = self.room(d.w, d.h, test, opt); yield; if (!at || !self.run('b_' + id, at.x, at.y)) return 0; if (!(yield* self.join(at))) { self.run('bulldoze', at.x, at.y); return 0; } self.sites[id] = at; return d.power; };
    let need = town.length * (16.5 + (this.modern ? 1.2 : 0)) * eveningPeak(year);
    // clean sources first: turbines on falls, mills on the ridges, panels on the plain
    for (let i = 0, k = 0, bad = 0; i < n * n && k < 3 && bad < 12; i++) if (w.water[i] === WATER.FRESH && !w.isFlat(i % n, (i / n) | 0)) { yield; const at = { x: i % n, y: (i / n) | 0 }; if (this.run('b_pp_hydro', at.x, at.y) && wireTo(g, at, 30)) { k++; need -= BUILDINGS.pp_hydro.power; i += 3; } else { bad++; this.run('bulldoze', at.x, at.y); } }
    if (this.known('pp_wind')) for (let k = 0; k < (n > 90 ? 9 : 4); k++) { yield; const last = this.mills?.at(-1), at = this.room(2, 2, (x, y) => (last && Math.max(Math.abs(x - last.x), Math.abs(y - last.y)) < 3 ? null : 30 - this.height(x, y) * 1.5 + (last ? Math.hypot(x - last.x, y - last.y) * 1.2 : 0)), { relief: 1, near: 2, far: 16 }); if (!at || !this.run('b_pp_wind', at.x, at.y)) break; if (!wireTo(g, at, 24)) { this.run('bulldoze', at.x, at.y); break; } (this.mills ??= []).push(at); need -= BUILDINGS.pp_wind.power * .7; }
    if (this.known('pp_solar')) for (let k = 0; k < (n > 90 ? 3 : 1); k++) need -= (yield* outside('pp_solar', (x, y) => -away(x, y) * 0.4)) * 0.5;
    if (this.known('pp_tidal')) { yield; const at = placeNear(g, 'pp_tidal', hub.x, hub.y, n, { access: false }); if (at && wireTo(g, at, 40)) need -= BUILDINGS.pp_tidal.power; }
    const pick = year >= 2072 ? ['pp_fusion', 'pp_geo'] : year >= 2045 ? ['pp_geo', 'pp_nuclear'] : year >= 1964 ? ['pp_nuclear', 'pp_gas'] : year >= 1908 ? ['pp_coal', 'pp_oil'] : ['pp_coal', 'pp_coal'];
    const safe = pick.find(q => q !== 'pp_nuclear'), reactors = [], near = (x, y) => reactors.some(q => Math.hypot(x - q.x, y - q.y) < 16); // never two reactors close enough to share an accident
    for (let k = 0, bad = 0; need > 0 && k < 14 && bad < 3; k++) { const id = pick[k % pick.length], got = (yield* outside(id, id === 'pp_nuclear' ? (x, y) => (near(x, y) ? null : away(x, y)) : away, { near: 2, far: id === 'pp_nuclear' ? 36 : 22 })) || (yield* outside(safe, away, { near: 1, far: 40, relief: 4 })); if (got) { need -= got; if (this.sites.pp_nuclear && !reactors.includes(this.sites.pp_nuclear)) reactors.push(this.sites.pp_nuclear); } else bad++; }
    // no room outside: a block of the works gives way
    while (need > 0) { yield; const c = [...this.lots].reverse().find(q => /^z_i/.test(q.kind) && !q.has) || [...this.lots].reverse().find(q => !q.has); if (!c) break; const id = pick.includes('pp_nuclear') && need > 200 && !near(c.X, c.Y) ? 'pp_nuclear' : safe; c.has = id; this.run('bulldoze', c.X + 1, c.Y + 1, c.X + 5, c.Y + 5); this.run('dezone', c.X + 1, c.Y + 1, c.X + 5, c.Y + 5); if (!this.run('b_' + id, c.X + 1, c.Y + 1)) continue; spine(g, c.X, c.Y, L); need -= BUILDINGS[id].power; if (id === 'pp_nuclear') reactors.push({ x: c.X, y: c.Y }); }
  }
  *waterworks() {
    const { g, hub, n, town } = this, need = town.length * 15; let got = 0;
    if (this.known('w_desal')) for (let k = 0, bad = 0; k < (n > 90 ? 3 : 1) && bad < 3; k++) { yield; const at = placeNear(g, 'w_desal', hub.x + bad * 9, hub.y - bad * 9, n, { access: false, gap: 5 }); if (!at) break; if (attach(g, at)) got += 180; else { bad++; k--; } }
    const pumps = Math.max(3, Math.ceil((need - got) / 72)), built = yield* watersideSteps(g, hub.x, hub.y, pumps, { gap: 4, reach: n * 0.6 });
    got += built * 72; for (let k = 0; got < need && k < 60; k++) { const a = k * 2.4, at = (yield, placeNear)(g, 'w_pump', Math.round(hub.x + Math.cos(a) * n * 0.4), Math.round(hub.y + Math.sin(a) * n * 0.4), 24, { access: false, gap: 3 }); if (at && attach(g, at)) got += 25; }
    const top = this.room(2, 2, (x, y) => 40 - this.height(x, y) * 2, { relief: 0, far: 10 }); for (const p of [top, { x: hub.x + 12, y: hub.y - 12 }]) { const at = p && placeNear(g, 'w_tower', p.x, p.y, 20, { access: false }); if (at) attach(g, at); }
    if (this.known('w_treat')) for (let k = 0; k < Math.ceil(town.length / 30); k++) { yield; const at = this.room(4, 3, () => k * 2, { far: 10 }); if (at && this.run('b_w_treat', at.x, at.y)) yield* this.join(at); }
  }
  /** Zones the first rectangle that ends up with both a street and current; places that cannot be joined are given back. */
  *special(tool, sizes, test, opt) {
    const { w, n } = this, bad = [];
    for (const [W, H] of sizes) for (let k = 0; k < 7; k++) { yield;
      const at = this.room(W, H, (x, y) => (bad.some(b => Math.abs(b.x - x) + Math.abs(b.y - y) < (tool === 'z_port' ? 5 : 12)) ? null : test(x, y, W, H)), opt); if (!at) break; const { x, y } = at;
      let low = [x, y]; for (let v = y; v < y + H; v++) for (let u = x; u < x + W; u++) if (w.isFlat(u, v) && (!w.isFlat(...low) || this.height(u, v) < this.height(...low))) low = [u, v]; // from the lowest flat tile, so that the shore stays where it is
      if (tool === 'z_air') for (const [u, v] of [[x, y], [x + W - 1, y], [x, y + H - 1], [x + W - 1, y + H - 1]]) this.run('level', ...low, u, v);
      if (this.run(tool, x, y, x + W - 1, y + H - 1)) {
        const wired = yield* this.join(at);
        // steep shore tiles stay out of the zone: quays need water beside the tiles that did get in
        let quay = 0; if (tool === 'z_port') for (let v = y; v < y + H; v++) for (let u = x; u < x + W; u++) if (w.zone[v * n + u] && w.maxH(u, v) - w.minH(u, v) <= 1) for (const [dx, dy] of DIRS) if (w.inb(u + dx, v + dy) && w.water[(v + dy) * n + u + dx] === WATER.SEA) quay++;
        if (tool === 'z_port' && quay < 4) { this.run('dezone', x, y, x + W - 1, y + H - 1); bad.push(at); continue; }
        let street = false; for (let u = x; u < x + W; u++) for (const v of [y - 1, y + H]) if (w.inb(u, v) && w.net[v * n + u] & NET.ROAD) street = true; for (let v = y; v < y + H; v++) for (const u of [x - 1, x + W]) if (w.inb(u, v) && w.net[v * n + u] & NET.ROAD) street = true;
        if (wired && street) return at; this.run('dezone', x, y, x + W - 1, y + H - 1);
      }
      bad.push(at);
    }
    return null;
  }
  /** Docks where the coast is longest and close to town. */
  *harbour() {
    const { w, n } = this, sea = (x, y) => w.inb(x, y) && w.water[y * n + x] === WATER.SEA;
    const at = yield* this.special('z_port', [[9, 4], [4, 9], [7, 4], [4, 7], [5, 3], [3, 5]], (x, y, W, H) => { let c = 0; for (let u = x; u < x + W; u++) c += sea(u, y - 1) + sea(u, y + H); for (let v = y; v < y + H; v++) c += sea(x - 1, v) + sea(x + W, v); return c < 4 ? null : 60 - Math.min(c, 9) * 5; }, { relief: 2, near: 0, far: 26 });
    if (at) this.sites.port = at;
  }
  *airfield() { const at = yield* this.special('z_air', [[16, 7], [7, 16], [13, 6], [6, 13], [10, 5], [5, 10], [7, 4], [4, 7]], () => 0, { relief: 5, near: 1, far: 30 }); if (at) this.sites.airport = at; }
  /** A tram ring and two radial lines, a metro cross with stations, bus depots. */
  *transit() {
    const { g, center, town } = this, row = town.filter(c => c.b === center.b), col = town.filter(c => c.a === center.a);
    for (const c of row) this.run('tram', c.X, center.Y, c.X + L, center.Y); for (const c of col) this.run('tram', center.X, c.Y, center.X, c.Y + L); yield;
    const R = town.length > 60 ? 3 : 2, ring = [[-R, -R, R + 1, -R], [-R, R + 1, R + 1, R + 1], [-R, -R, -R, R + 1], [R + 1, -R, R + 1, R + 1]]; for (const [a, b, c, d] of ring) for (let k = 0; k < 2 * R + 1; k++) { const x = center.X + (a + (c - a ? k : 0)) * L, y = center.Y + (b + (d - b ? k : 0)) * L; this.run('tram', x, y, x + (c - a ? L : 0), y + (d - b ? L : 0)); }
    if (this.known('metro')) {
      const near = t => t.filter(c => Math.abs(c.a - center.a) <= 5 && Math.abs(c.b - center.b) <= 5), xs = near(row).map(c => c.X), ys = near(col).map(c => c.Y), cx = center.X + 1, cy = center.Y + 3;
      this.run('metro', Math.min(...xs) + 1, cy, Math.max(...xs) + 1, cy); this.run('metro', cx, Math.min(...ys) + 3, cx, Math.max(...ys) + 3);
      const stop = (x, y) => { const b = this.w.buildingAt(x, y); if (b && BUILDINGS[b.type]) return; if (this.w.net[y * this.n + x]) this.run('bulldoze', x, y); this.run('dezone', x, y); if (this.run('b_t_metro', x, y)) this.stops = (this.stops || 0) + 1; };
      xs.filter((_, k) => k % 2 === 0).forEach(x => stop(x + 1, cy)); ys.filter((_, k) => k % 2 === 0).forEach(y => stop(cx, y + 3)); stop(cx, cy);
    }
    for (let k = 8; k < town.length; k += 30) if (this.known('t_bus')) placeNear(g, 't_bus', town[k].X + 2, town[k].Y + 2, 8, { gap: 8 });
  }
  /** Streets to the border on every side where one can pass. */
  *exits() {
    const { n } = this; this.ways = [];
    for (const side of [0, 1, 2, 3]) for (const c of [...this.town].sort((p, q) => [p.b - q.b, q.a - p.a, q.b - p.b, p.a - q.a][side] + (Math.abs(side % 2 ? p.b - this.center.b : p.a - this.center.a) - Math.abs(side % 2 ? q.b - this.center.b : q.a - this.center.a)) * 0.3).slice(0, 24)) {
      const x = side === 1 ? c.X + L : c.X, y = side === 2 ? c.Y + L : c.Y, line = [x, y, side === 1 ? n - 1 : side === 3 ? 0 : x, side === 0 ? 0 : side === 2 ? n - 1 : y];
      if (this.run('road', ...line)) { this.ways.push({ side, line }); break; } yield;
    }
  }
  /** A straight line just outside the town, from border to border when the land allows, with stations where it passes the streets. */
  *railway() {
    const { n, town, g } = this, X0 = Math.min(...town.map(c => c.X)), X1 = Math.max(...town.map(c => c.X)) + L, Y0 = Math.min(...town.map(c => c.Y)), Y1 = Math.max(...town.map(c => c.Y)) + L, tracks = [];
    for (const off of [1, 2, 3]) for (const [flat, at] of [[true, Y0 - off], [true, Y1 + off], [false, X0 - off], [false, X1 + off]]) if (at > 0 && at < n - 1) for (const [p, q] of [[0, n - 1], [0, (n * 0.7) | 0], [(n * 0.3) | 0, n - 1], [0, n >> 1], [n >> 1, n - 1]]) tracks.push({ flat, at, p, q, len: q - p });
    tracks.sort((a, b) => b.len - a.len);
    for (const t of tracks) {
      yield; if (!(t.flat ? this.run('rail', t.p, t.at, t.q, t.at) : this.run('rail', t.at, t.p, t.at, t.q))) continue;
      this.sites.rail = t; const mid = t.flat ? this.hub.x : this.hub.y;
      for (const o of [0, -22, 22]) { const u = Math.max(t.p + 3, Math.min(t.q - 4, mid + o)), at = placeNear(g, 't_rail', t.flat ? u : t.at, t.flat ? t.at : u, 14, { access: false, gap: 12 }); if (at) yield* this.join({ ...at, W: at.w, H: at.h }); }
      return;
    }
  }
  /** A bypass outside another side of the town, with ramps to its streets. */
  *highway() {
    if (!this.known('highway')) return; const { n, town } = this, tracks = [];
    for (const c of town) for (const [dx, dy] of DIRS) { if (this.at(c.a + dx, c.b + dy)) continue; const at = dx ? (dx > 0 ? c.X + L + 3 : c.X - 3) : dy > 0 ? c.Y + L + 3 : c.Y - 3, mid = dx ? c.Y : c.X; for (const [p, q] of [[0, n - 1], [0, mid + 14], [mid - 10, n - 1], [0, mid + 7], [mid - 4, n - 1], [mid - 15, mid + 15]]) tracks.push({ flat: !dx, at, p: Math.max(0, p), q: Math.min(n - 1, q), c, dx, dy }); }
    tracks.sort((a, b) => b.q - b.p - a.q + a.p);
    for (const t of tracks.slice(0, 160)) { yield;
      const rail = this.sites.rail; if (rail && rail.flat === t.flat && Math.abs(rail.at - t.at) < 4) continue;
      if (!(t.flat ? this.run('highway', t.p, t.at, t.q, t.at) : this.run('highway', t.at, t.p, t.at, t.q))) continue;
      let ramps = 0, steps = 1; const s = t.flat ? t.dy : t.dx;
      for (const c of town) { if (ramps > 2 || (t.flat ? c.Y + (s > 0 ? L : 0) : c.X + (s > 0 ? L : 0)) !== t.at - s * 3) continue; const x = t.flat ? c.X : t.at - s, y = t.flat ? t.at - s : c.Y; if (this.run('ramp', x, y)) { steps++; if (this.run('road', x, y, t.flat ? x : x - s * 2, t.flat ? y - s * 2 : y)) { steps++; ramps++; } } }
      if (ramps) { this.sites.highway = t; return; } while (steps--) this.g.undo(); // a bypass nobody can enter
    }
  }
  *seafront() {
    const { g, hub, n } = this;
    for (const [id, k] of [['p_beach', 5], ['p_marina', 2], ['t_ferry', 2]]) for (let q = 0; q < k; q++) { yield; const at = (yield* placeNearSteps(g, id, hub.x + (q % 2 ? 14 : -14), hub.y + (q > 1 ? 14 : -14), n, { access: false, gap: id === 'p_beach' ? 3 : 12 })); if (at) yield* this.join({ ...at, W: at.w, H: at.h }); }
  }
  *landmarks() {
    const { g, hub, n } = this, self = this, join = function* (id, at) { if (at) { self.sites[id] = at; yield* self.join({ ...at, W: at.w, H: at.h }); yield; } };
    const near = (id, dx, dy, r = 40) => placeNearSteps(g, id, hub.x + dx, hub.y + dy, r, { access: false });
    const high = this.room(4, 3, (x, y) => 60 - this.height(x, y) * 3, { relief: 2, near: 2, far: 16 }); if (high) { yield* join('hw_teatro', (yield* placeNearSteps(g, 'hw_teatro', high.x, high.y, 8, { access: false }))); yield* join('hw_belvedere', (yield* placeNearSteps(g, 'hw_belvedere', high.x + 5, high.y, 10, { access: false }))); }
    yield* join('hw_voci', yield* near('hw_voci', 9, -9)); yield* join('hw_orto', yield* near('hw_orto', -9, 9)); yield* join('hw_ruota', yield* near('hw_ruota', 14, 14)); yield* join('hw_vasche', yield* near('hw_vasche', 0, 0, n)); yield* join('hw_vivaio', yield* near('hw_vivaio', 6, 6, n));
    // great works: two finished, two with the scaffolding still up
    if (this.town.length > 60) for (const [id, phase] of [['gw_laguna', 'gw_laguna_4b'], ['gw_gradoni', 'gw_gradoni_4a'], ['gw_deriva', 'gw_deriva_2'], ['gw_saline', 'gw_saline_1']]) {
      if (!this.known(id)) continue; const at = (yield* placeNearSteps(g, id, hub.x, hub.y, n, { access: true })) || (yield* near(id, 0, 0, n)); if (!at) continue; yield* join(id, at); if (!g.sim.hasRoad(this.w.buildingAt(at.x, at.y))) street(g, at); if (wireTo(g, at, 70)) this.run('pipe', at.x, at.y); g.changeBuilding(this.w.buildingAt(at.x, at.y), { type: phase, pick: phase.at(-1) === 'b' ? 'b' : phase.at(-1) === 'a' ? 'a' : undefined, pace: 2 });
    }
  }
  /** What a town of these years has added to itself: network and sockets in every quarter, machines beside the house that uses their heat, wind out at sea with somewhere to keep it. */
  *contemporary() {
    const { g, town, hub, n, sites } = this, known = id => this.known(id);
    const put = function* (id, x, y, r = 10, opt) { const at = known(id) ? yield* placeNearSteps(g, id, x, y, r, opt) : null; yield; if (!at) return null; if (BUILDINGS[id].water < 0 && !attach(g, at)) return null; (sites.modern ??= {})[id] ??= at; return at; };
    // quarter by quarter: `every` blocks one, never two of a kind side by side
    const spread = function* (id, every, start, gap) { for (let k = start; k < town.length; k += every) yield* put(id, town[k].X + 3, town[k].Y + 3, 5, { gap }); };
    const works = [...town].reverse().find(c => /^z_i/.test(c.kind)) || town.at(-1);
    const hall = yield* put('m_datacenter', works.X, works.Y, 16);
    if (hall) { yield* put('m_exchange', hall.x + 2, hall.y - 2, 9); yield* put('m_heat', Math.round(hall.x + (hub.x - hall.x) * .2), Math.round(hall.y + (hub.y - hall.y) * .2), 9); }
    yield* spread('m_exchange', 26, 1, 14); yield* spread('m_mast', 15, 4, 9); yield* spread('m_locker', 9, 2, 6); yield* spread('m_charge', 13, 5, 7); yield* spread('m_mobility', 11, 7, 7); yield* spread('m_ebus', 40, 10, 12); yield* spread('m_heat', 45, 13, 14);
    for (const id of ['m_startup', 'm_control', 'm_vertical']) yield* put(id, hub.x, hub.y, 24);
    for (const id of ['m_logistics', 'm_hydrogen', ...(town.length > 60 ? ['m_capture', 'm_droneport'] : [])]) yield* put(id, works.X, works.Y, 30);
    const big = town.length > 60, sea = { access: false, gap: 5 }, line = function* (id, count) { for (let k = 0; k < count; k++) { const at = yield* put(id, hub.x, hub.y, n, sea); if (!at) return; if (!wireTo(g, at, 90)) { g.exec({ tool: 'bulldoze', x0: at.x, y0: at.y }); return; } yield; } };
    if (sites.port) { const at = yield* put('m_shore', sites.port.x, sites.port.y, 16, { access: false }); if (at) wireTo(g, at, 60); }
    yield* line('pp_offshore', big ? 4 : 1); yield* line('m_datasea', big ? 1 : 0); if (sites.modern?.m_datasea) yield* put('m_exchange', sites.modern.m_datasea.x, sites.modern.m_datasea.y, 12);
    for (let k = 0; k < (big ? 4 : 2); k++) { const at = yield* put('m_battery', works.X + 6, works.Y + 6, n, { access: false }); if (at) wireTo(g, at, 60); }
    if (this.known('pp_smr') && big) { const at = yield* put('pp_smr', works.X, works.Y, n, { access: false }); if (at) wireTo(g, at, 90); }
  }
  /** Homes strung along the roads that leave the town. */
  *hamlets() {
    const { w, n, g } = this;
    for (const { side, line: [x0, y0, x1, y1] } of this.ways) {
      const dx = Math.sign(x1 - x0), dy = Math.sign(y1 - y0), len = Math.abs(x1 - x0) + Math.abs(y1 - y0); if (len < 12) continue;
      const from = 3, to = Math.min(len - 3, from + 10 + ((hash2(side, n, 5) * 8) | 0)); let first = null; yield;
      for (let k = from; k <= to; k++) for (const o of [-2, -1, 1, 2]) { const x = x0 + dx * k + (dy ? o : 0), y = y0 + dy * k + (dx ? o : 0); if (!w.inb(x, y) || w.zone[y * n + x] || w.bld[y * n + x]) continue; if (this.run(k < from + 3 ? 'z_cl' : 'z_rl', x, y) && Math.abs(o) === 1) first ??= { x, y }; }
      if (!first) continue; const across = { x: 2 * x0 - first.x + 2 * dx * from, y: 2 * y0 - first.y + 2 * dy * from };
      wireTo(g, first, 30); if (w.inb(across.x, across.y) && w.zone[across.y * n + across.x]) wireTo(g, across, 30);
      attach(g, { x: x0 + dx * (from + 1), y: y0 + dy * (from + 1) }); this.run('pipe', x0 + dx, y0 + dy, x0 + dx * to, y0 + dy * to);
    }
  }
}

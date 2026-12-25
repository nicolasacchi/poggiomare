// A competent headless mayor. It only uses public commands and spends only what is in the till: used to prove that scenarios
// can be won (and lost), that big cities are reachable, and to tune the economy.
import { NET, UNDER, WATER, HAZ, DIRS } from '../src/core/constants.js';
import { BUILDINGS } from '../src/core/catalog.js';
import { greatOf, GREAT } from '../src/core/great.js';
import { placeNear, wireTo } from '../src/core/scenarios.js';

const L = 6, ZK = [null, 'R', 'R', 'C', 'C', 'I', 'I', 'P', 'A'];
export class Mayor {
  /** opts: clean (no fuel plants), green (parks, treatment, trees), tourist, rails, frugal, air, port, works (great works in order of preference, or false), thrift (florins never spent),
   *  noCoal, buffer (how much homes shun works), unsafe(block) (no homes there), reckless (borrows at once, spends to the last coin, services late) */
  constructor(game, opts = {}) {
    this.g = game; this.o = opts; this.w = game.world; this.n = game.world.size; this.cells = new Map(); this.fail = {}; this.note = [];
    this.survey(); if (!this.town.length) this.found();
  }
  get s() { return this.g.state; }
  get cash() { return this.s.sandbox ? 1e9 : this.s.funds - (this.o.thrift || 0); }
  ex(tool, x0, y0, x1 = x0, y1 = y0) { const r = this.g.exec({ tool, x0, y0, x1, y1 }); if (!r.ok) { const k = tool + ': ' + r.error; this.fail[k] = (this.fail[k] || 0) + 1; } return r.ok; }
  key(a, b) { return a + ',' + b; }
  at(a, b) { return this.cells.get(this.key(a, b)); }

  // ------------------------------------------------------------------ land
  survey() {
    const { w, n } = this, score = new Array(L * L).fill(0);
    // keep the street grid of an existing town, otherwise the phase that meets the least water
    let roads = 0; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (w.net[y * n + x] & NET.ROAD) { roads++; for (let k = 0; k < L; k++) { score[(y % L) * L + k] += 1; score[k * L + x % L] += 1; } }
    let ox = 1, oy = 1; if (roads) { const k = score.indexOf(Math.max(...score)); ox = k % L; oy = (k / L) | 0; }
    const m = Math.ceil(n / L);
    for (let b = 0; b < m; b++) for (let a = 0; a < m; a++) {
      const X = ox + a * L, Y = oy + b * L; if (X + L >= n || Y + L >= n) continue;
      let wet = 0, lo = 99, hi = 0, rough = 0, zone = {}, net = 0, bld = 0, coast = 0;
      for (let y = Y; y <= Y + L; y++) for (let x = X; x <= X + L; x++) {
        const i = y * n + x; if (w.water[i]) { wet++; if (w.water[i] === WATER.SEA) coast++; continue; } lo = Math.min(lo, w.minH(x, y)); hi = Math.max(hi, w.maxH(x, y)); if (!w.isFlat(x, y)) rough++;
        if (w.zone[i]) zone[ZK[w.zone[i]]] = (zone[ZK[w.zone[i]]] || 0) + 1; if (w.net[i] & NET.ROAD && (x === X || y === Y)) net++; if (w.bld[i]) bld++;
      }
      const c = { a, b, X, Y, wet, rough, relief: hi - lo, coast, kind: null, slots: null, ok: wet <= 3 && hi - lo <= 5 };
      const z = Object.entries(zone).sort((p, q) => q[1] - p[1])[0];
      if (z && z[1] >= 5 && net >= 5) { c.kind = z[0]; c.ok = true; } else if (net >= 11 && bld) { c.kind = 'X'; c.ok = true; } else if (bld) c.ok = false;
      this.cells.set(this.key(a, b), c);
    }
    this.town = [...this.cells.values()].filter(c => c.kind);
    this.center(); const ind = this.town.filter(c => c.kind === 'I');
    this.side = ind.length ? this.unit(ind.reduce((t, c) => t + c.a, 0) / ind.length - this.home.a, ind.reduce((t, c) => t + c.b, 0) / ind.length - this.home.b) : [1, 0];
  }
  unit(x, y) { const d = Math.hypot(x, y) || 1; return [x / d, y / d]; }
  center() { const t = this.town.length ? this.town : []; this.home = t.length ? { a: t.reduce((q, c) => q + c.a, 0) / t.length, b: t.reduce((q, c) => q + c.b, 0) / t.length } : { a: 0, b: 0 }; }
  // First stone: the best connected gentle area; industry towards the side with more land.
  found() {
    let best = null, bs = -1; const ok = [...this.cells.values()].filter(c => c.ok);
    for (const c of ok) { let k = 0; for (const o of ok) { const d = Math.hypot(o.a - c.a, o.b - c.b); if (d < 6) k += (1 - o.rough / 60) / (1 + d * 0.3); } if (k > bs) { bs = k; best = c; } }
    this.home = { a: best.a, b: best.b }; let m = 0; for (const [x, y] of DIRS) { const k = ok.filter(o => (o.a - best.a) * x + (o.b - best.b) * y > Math.hypot(o.a - best.a, o.b - best.b) * 0.7).length; if (k > m) { m = k; this.side = [x, y]; } }
    this.first = best; this.open('R', best); this.power(); this.open('I'); this.open('R'); this.open('C'); this.water(); this.water(); this.g.refreshUtilities();
  }
  around(c) { return DIRS.map(([x, y]) => this.at(c.a + x, c.b + y)).filter(Boolean); }
  dist(c) { return Math.hypot(c.a - this.home.a, c.b - this.home.b); }
  out(c) { return (c.a - this.home.a) * this.side[0] + (c.b - this.home.b) * this.side[1]; }
  /** With money to spare a hillside becomes a terrace. */
  terrace() {
    if (this.cash < 9000) return null; const { w, n } = this;
    const c = [...this.cells.values()].filter(q => !q.ok && !q.kind && !q.barred && q.wet <= 2 && q.relief <= 14 && this.around(q).some(o => o.kind)).sort((p, q) => p.relief - q.relief)[0]; if (!c) return null;
    let mid = null, bd = 99, sum = 0; for (let y = c.Y + 1; y < c.Y + L; y++) for (let x = c.X + 1; x < c.X + L; x++) { if (w.bld[y * n + x]) { c.barred = true; return this.terrace(); } sum += w.minH(x, y); } sum /= 25;
    for (let y = c.Y + 1; y < c.Y + L; y++) for (let x = c.X + 1; x < c.X + L; x++) { const d = Math.abs(w.minH(x, y) - sum); if (d < bd && !w.water[y * n + x]) { bd = d; mid = [x, y]; } }
    if (!mid) { c.barred = true; return null; } let ok = false; for (const [x, y] of [[c.X, c.Y], [c.X + L, c.Y], [c.X, c.Y + L], [c.X + L, c.Y + L]]) ok = this.ex('level', mid[0], mid[1], x, y) || ok;
    if (!ok) { c.barred = true; return null; } c.ok = true; c.relief = 1; return c;
  }
  frontier() { return [...this.cells.values()].filter(c => c.ok && !c.kind && this.around(c).some(o => o.kind)); }
  open(kind, forced = null, value = null) {
    const k = kind[0], list = forced ? [forced] : this.frontier(); if (!list.length) { const far = this.jump() || this.terrace(); if (!far) return null; list.push(far); }
    const v = value || (c => { let v = this.dist(c) + c.rough * 0.03 + c.wet; if (k === 'I' || k === 'B') v -= this.out(c) * 1.1; else if (k === 'R') v += Math.max(0, this.out(c)) * 0.9; if (this.around(c).some(o => o.kind === 'I' || o.kind === 'B') && (k === 'R' || k === 'S')) v += this.o.buffer ?? 2.5; if (this.around(c).some(o => o.kind === 'R') && (k === 'I' || k === 'B')) v += this.o.buffer ?? 2.5; if ('RSB'.includes(k) && this.o.unsafe?.(c, this)) v += 40; return v; });
    list.sort((p, q) => v(p) - v(q)); const c = list[0], { X, Y } = c;
    if (c.relief && c.relief <= 3 && this.cash > 4000) this.g.exec({ tool: 'level', x0: X + 3, y0: Y + 3, x1: X + 5, y1: Y + 5 });
    c.kind = k; this.town.push(c); this.streets(c);
    const tool = { R: 'z_rl', RH: 'z_rh', C: 'z_cl', CH: 'z_ch', I: 'z_il', IH: 'z_ih' }[kind];
    if (tool) this.ex(tool, X + 1, Y + 1, X + 5, Y + 5); else { c.slots = true; for (let q = 1; q < L; q++) { this.ex('wire', X + q, Y + 3); if (q !== 3) this.ex('wire', X + 3, Y + q); } }
    this.wires(c); this.pipes(c); return c;
  }
  // No land left next door: the cheapest street over a river or a hill to the next good spot, with its power line and main.
  jump() {
    const { g } = this, s = this.s; if (this.cash < 1500 || this.jumped === s.year * 12 + s.month) return null; this.jumped = s.year * 12 + s.month; let best = null;
    for (const c of this.cells.values()) {
      if (!c.ok || c.kind || c.barred || !this.around(c).some(o => o.ok && !o.kind)) continue;
      const near = this.town.map(o => [o, Math.abs(o.a - c.a) + Math.abs(o.b - c.b)]).filter(q => q[1] <= 7).sort((p, q) => p[1] - q[1]).slice(0, 3);
      for (const [o] of near) for (const [px, py] of [[0, 0], [L, L]]) for (const [qx, qy] of [[0, 0], [L, L]]) { const a = [o.X + px, o.Y + py, c.X + qx, c.Y + qy], p = g.preview({ tool: 'road', x0: a[0], y0: a[1], x1: a[2], y1: a[3] }); if (p.ok && p.cost && (!best || p.cost < best.cost)) best = { cost: p.cost, a, c, o }; }
    }
    if (!best || best.cost > this.cash * 0.5 || !this.ex('road', ...best.a)) { if (best && best.cost <= this.cash * 0.5) best.c.barred = true; return null; }
    const { c, o } = best; this.streets(c); this.ex('wire', c.X + 3, c.Y + 1, c.X + 3, c.Y + 5); if (!wireTo(g, { x: c.X + 3, y: c.Y + 3 }, 40)) { c.barred = true; return null; } this.ex('pipe', c.X + 3, c.Y + 3, o.X + 3, o.Y + 3); return c;
  }
  streets(c) { const { X, Y } = c; for (const [x0, y0, x1, y1] of [[X, Y, X + L, Y], [X, Y, X, Y + L], [X + L, Y, X + L, Y + L], [X, Y + L, X + L, Y + L]]) this.ex('road', x0, y0, x1, y1); }
  // One pylon over each shared street makes neighbouring blocks share the grid.
  wires(c) {
    const { w, n } = this, live = (x, y) => { const i = y * n + x; return w.bld[i] || w.zone[i] || w.net[i] & NET.WIRE; };
    for (const [dx, dy] of DIRS) {
      const o = this.at(c.a + dx, c.b + dy); if (!o?.kind) continue;
      const at = k => dx ? [c.X + (dx > 0 ? L : 0), c.Y + k] : [c.X + k, c.Y + (dy > 0 ? L : 0)], good = k => { const [x, y] = at(k); return w.net[y * n + x] & NET.WIRE && live(x - Math.abs(dx), y - Math.abs(dy)) && live(x + Math.abs(dx), y + Math.abs(dy)); };
      if ([3, 2, 4, 1, 5].some(good)) continue;
      for (const k of [3, 2, 4, 1, 5]) { const [x, y] = at(k), a = Math.abs(dx), b = Math.abs(dy); for (const s of [-1, 1]) if (!live(x + s * a, y + s * b)) this.ex('wire', x + s * a, y + s * b); this.ex('wire', x, y); if (good(k)) break; }
    }
  }
  pipes(c) { const { X, Y } = c; let any = false; for (const o of this.around(c)) if (o.kind) any = this.ex('pipe', X + 3, Y + 3, o.X + 3, o.Y + 3) || any; if (!any) this.ex('pipe', X + 2, Y + 3, X + 4, Y + 3); }

  // ------------------------------------------------------------------ buildings
  count(id) { let k = 0; for (const b of this.w.buildings.values()) if (b.type === id && !b.abandoned) k++; return k; }
  /** First place inside a block where the footprint fits, either way round; big ones hug the corners. */
  fits(id, cell) {
    if (cell.bad?.has(id)) return null; // the ground there has already refused it
    const { w, n } = this, d = BUILDINGS[id], free = (x, y) => { const i = y * n + x; return !w.bld[i] && !w.zone[i] && !w.water[i] && !w.hazard[i] && !(w.net[i] & ~NET.WIRE); };
    for (const [W, H] of d.w === d.h ? [[d.w, d.h]] : [[d.w, d.h], [d.h, d.w]]) for (let v = 0; v <= 5 - H; v++) for (let u = 0; u <= 5 - W; u++) {
      const x = cell.X + 1 + (u % 2 ? 5 - W - (u >> 1) : u >> 1), y = cell.Y + 1 + (v % 2 ? 5 - H - (v >> 1) : v >> 1); let ok = true;
      for (let b = y; b < y + H && ok; b++) for (let a = x; a < x + W && ok; a++) ok = free(a, b); if (ok) return { x, y, turn: W !== d.w };
    }
    return null;
  }
  put(id, cell) { const at = this.fits(id, cell); if (!at) return null; const r = this.g.exec({ tool: 'b_' + id, x0: at.x, y0: at.y, turn: at.turn }); if (!r.ok) { const k = id + ': ' + r.error; this.fail[k] = (this.fail[k] || 0) + 1; if (!/Fondi/.test(r.error)) (cell.bad ??= new Set()).add(id); return null; } cell.has = (cell.has || 0) + 1; return at; }
  /** Dirty plants go to blocks far out on the industrial side; `room` is how many florins must remain. */
  far(id, room = 300) {
    const d = BUILDINGS[id]; if (this.cash < d.cost + room) return null;
    for (const c of this.town) if (c.kind === 'B' && this.fits(id, c)) { const r = this.put(id, c); if (r) return r; }
    if (this.cash < d.cost + room + 400) return null;
    const c = this.open('B') || this.convert(q => q.kind === 'I', 'B', q => -this.out(q)); return c ? this.put(id, c) : null;
  }
  convert(test, kind, v) {
    const c = this.town.filter(test).sort((p, q) => v(p) - v(q))[0]; if (!c || this.cash < 300) return null; const { X, Y } = c;
    this.ex('bulldoze', X + 1, Y + 1, X + 5, Y + 5); this.ex('dezone', X + 1, Y + 1, X + 5, Y + 5); c.kind = kind; c.slots = null;
    if (kind === 'S' || kind === 'B') { c.slots = true; for (let q = 1; q < L; q++) { this.ex('wire', X + q, Y + 3); if (q !== 3) this.ex('wire', X + 3, Y + q); } }
    this.wires(c); this.pipes(c); return c;
  }
  homes() { const h = []; for (const b of this.w.buildings.values()) if (b.people > 0 && (/^R/.test(b.type) || BUILDINGS[b.type]?.housing)) h.push(b); return h; }
  /** A service goes where it reaches most people who lack it. */
  serve(id, room = 400) {
    const d = BUILDINGS[id]; if (this.cash < d.cost + room) return null;
    const homes = this.homes(), r = (d.radius || 9) * 0.85, same = []; for (const b of this.w.buildings.values()) if (b.type === id || (id === 's_clinic' && b.type === 's_hospital')) same.push(b);
    const need = homes.map(b => { let k = 0; for (const o of same) if (Math.hypot(o.x - b.x, o.y - b.y) <= r) k++; return b.people / (1 + 3 * k); });
    const gain = c => { let t = 0; for (let k = 0; k < homes.length; k++) if (Math.hypot(c.X + 3 - homes[k].x, c.Y + 3 - homes[k].y) <= r) t += need[k]; return t; };
    let best = null, bg = 0;
    const slot = this.town.filter(c => c.kind === 'S' && this.fits(id, c)); for (const c of slot) { const v = gain(c); if (v > bg) { bg = v; best = c; } }
    let fresh = null, fg = bg * (this.s.population > 20000 ? 2.4 : 1.35); for (const c of this.frontier()) { const v = gain(c) * (this.out(c) > 3 ? 0.7 : 1); if (v > fg) { fg = v; fresh = c; } }
    let swap = null, wg = Math.max(bg * 1.8, fg * 1.7); if (this.s.population > 6000) for (const c of this.town) if (c.kind === 'R' && !this.around(c).some(o => o.kind === 'S')) { const v = gain(c); if (v > wg) { wg = v; swap = c; } }
    if (swap && this.cash > d.cost + 800) best = this.convert(q => q === swap, 'S', () => 0); else if (fresh && this.cash > d.cost + 700) best = this.open('S', fresh);
    if (!best) best = this.town.find(c => c.kind === 'S' && this.fits(id, c)) || (this.cash > d.cost + 800 ? this.open('S') || this.convert(q => q.kind === 'R', 'S', q => this.dist(q)) : null);
    return best ? this.put(id, best) : null;
  }

  // ------------------------------------------------------------------ utilities
  power() {
    const s = this.s, y = s.year, need = Math.max(20, s.power.demand), f = this.cash, pick = [];
    const known = id => y >= BUILDINGS[id].year || s.ahead.includes(id), add = (id, ok = true) => { if (known(id) && ok) pick.push(id); };
    if (this.o.clean) { add('pp_deep', f > 9000); add('pp_geo', f > 4800); add('pp_nuclear', this.o.nuclear && f > 21000); if (known('pp_wind')) for (let k = 0; k < 6 && f > 900; k++) this.mill(); add('pp_solar'); add('pp_wave', false); }
    else { add('pp_oil', need < 36); add('pp_fusion', need > 700 && f > 38000); add('pp_deep', f > 9000); add('pp_nuclear', need > 300 && f > 21500); add('pp_geo', y > 1990 && f > 7000); add('pp_gas', y > 1970); add('pp_coal', !this.o.noCoal); add('pp_gas'); add('pp_oil'); }
    for (const p of pick) if (this.far(p, 200)) { this.g.refreshUtilities(); return true; } return false;
  }
  mill() { // windmills on the highest free ground by the city
    const { w, n } = this; let best = null, bs = -1; for (const c of this.town) for (let y = c.Y - 7; y < c.Y + 14; y += 1) for (let x = c.X - 7; x < c.X + 14; x += 1) { if (!w.inb(x, y)) continue; const i = y * n + x; if (w.water[i] || w.bld[i] || w.net[i] || w.zone[i] || !w.isFlat(x, y) || (x - 1) % L === 0) continue; const h = w.minH(x, y) - w.seaLevel; if (h > bs) { bs = h; best = { x, y }; } }
    if (best && this.ex('b_pp_wind', best.x, best.y)) { if (!wireTo(this.g, best, 14)) this.ex('bulldoze', best.x, best.y); else return true; } return false;
  }
  water() {
    const { w, n, g } = this, s = this.s; if (this.cash < 250) return false;
    if (s.year >= BUILDINGS.w_desal.year && this.cash > 2600 && s.water.demand > 250 && (this.dry || 0) < 3) { const at = placeNear(g, 'w_desal', Math.round(this.home.a * L), Math.round(this.home.b * L), n >> 1, { access: false }); if (at && wireTo(g, at, 40)) { this.join(at); g.refreshUtilities(); if (w.buildingAt(at.x, at.y)?.powered) return true; } if (at) this.ex('bulldoze', at.x, at.y); this.dry = (this.dry || 0) + 1; }
    // beside a river a pump gives three times as much
    if (!this.noRiver) { let best = null, bd = 1e9; for (const c of this.town) for (let y = c.Y - 12; y <= c.Y + 18; y++) for (let x = c.X - 12; x <= c.X + 18; x++) {
      if (!w.inb(x, y)) continue; const i = y * n + x; if (w.water[i] || w.bld[i] || w.net[i] || w.zone[i]) continue; let f = 0; for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) if (w.inb(x + u, y + v) && w.water[i + v * n + u] === WATER.FRESH) f++; if (f < 2) continue;
      const d = Math.max(0, c.X - x, x - c.X - L) + Math.max(0, c.Y - y, y - c.Y - L) - Math.min(3, f) * 2; if (d < bd) { bd = d; best = { x, y }; } }
    if (best && this.ex('b_w_pump', best.x, best.y)) { if (wireTo(g, best, 24)) { this.join(best, 1); g.refreshUtilities(); if (w.buildingAt(best.x, best.y)?.powered) return true; } this.ex('bulldoze', best.x, best.y); } this.noRiver = (this.noRiver || 0) + 1; if (this.noRiver < 3) this.noRiver = 0; }
    let c = this.town.find(q => q.kind === 'W' && q.free.length); if (!c) { c = this.open('W', null, q => this.dist(q) + q.relief) || this.convert(q => q.kind === 'I', 'W', q => this.dist(q)); if (c) { c.free = []; for (let y = 1; y < L; y++) for (let x = 1; x < L; x++) c.free.push([x, y]); } }
    let done = 0; while (c?.free.length && done < 3 && this.cash > 250) { const [x, y] = c.free.shift(); if (this.ex('b_w_pump', c.X + x, c.Y + y)) done++; } if (done) g.refreshUtilities(); return done > 0;
  }
  join(at, k) { const { w, n } = this; let t = null, td = 1e9; for (let i = 0; i < n * n; i++) if (w.under[i] & UNDER.PIPE) { const d = Math.abs(i % n - at.x) + Math.abs(((i / n) | 0) - at.y); if (d < td) { td = d; t = [i % n, (i / n) | 0]; } } if (t) this.ex('pipe', at.x, at.y, t[0], t[1]); }

  // ------------------------------------------------------------------ month
  month() {
    const { g, w } = this, s = this.s, sim = g.sim, y = s.year, pop = s.population, inc = sim.lastIncome, exp = sim.lastExpense, net = inc - exp, o = this.o, D = s.demand;
    for (const q of [...s.offers]) g.answerOffer(q.id, q.kind === 'deal' ? q.data.dir === 'buy' && s.funds > q.data.price : ['film', 'forest'].includes(q.kind) || (q.kind === 'regatta' && s.funds > 5000));
    for (const id of o.laws || []) if (!s.ordinances[id] && pop > 600 && (net > 200 || o.lawsFirst)) g.setOrdinance(id, true);
    if (s.disasters.length || this.hurt) this.rescue();
    if (s.month % 3 === 0) this.repair();
    if (s.month % 4 === 0) { // taxes follow the books
      const max = o.maxTax ?? 13, min = o.minTax ?? 8.5; let t = s.taxes.R; if (net < 0 || this.cash < 0) t = Math.min(max, t + 1); else if (net > inc * 0.25 && s.funds > inc * 0.5) t = Math.max(min, t - 0.5); if (t !== s.taxes.R) for (const k of ['R', 'C', 'I']) g.setTax(k, t); }
    // power and water first: nothing else matters without them
    const P = s.power, W = s.water; let guard = 0;
    while ((P.demand > P.capacity * (o.clean ? 0.7 : 0.84) || P.unserved > 3 && P.demand > P.capacity) && guard++ < 3) { if (this.power()) continue; if (this.cash < 4500 && P.unserved > 2 && s.loanLimit >= 5000 && !o.frugal) { if (!g.takeLoan(5000).ok) break; } else break; }
    const saving = P.unserved > 3 && P.demand > P.capacity;                 // a dark city saves for its next plant and does nothing else
    for (let k = 0; k < 2 + pop / 8000 && W.demand > W.supply * (W.storage ? 0.9 : 0.82) && this.cash > 500; k++) if (!this.water()) break;
    if (pop > 20000 && this.count('w_tower') < pop / 15000 && this.cash > 3000) this.serve('w_tower');
    if (pop > 900 && s.waste.uncollected + (s.waste.produced > s.waste.capacity * 0.95 ? 5 : 0) > 3) this.far(y >= 1973 ? (this.cash > 3500 ? 'g_recycle' : 'g_landfill') : 'g_landfill', 400) || (y >= 1973 && this.far('g_landfill', 300));
    if (pop > (o.reckless ? 4000 : 500) && !saving) this.civic(net);
    if (o.reckless) while (s.loans.length < 3 && s.funds < 3000 && s.loanLimit >= 5000 && g.takeLoan(5000).ok);
    if (!saving) this.links(pop);
    if (o.air !== false && pop > 25000 && !this.airport && this.cash > 14000) this.field(8, 2, 1);
    if (o.port && !this.docks && this.cash > 9000) this.harbour();
    this.honours(); if (o.works !== false && s.month % 3 === 0) this.grand(net);
    if (o.special) o.special(this);
    // --- land: a block at a time, for the sector that asks loudest
    const F = sim.freeLots, dense = pop > (o.denseAt ?? 2500) && W.supply > W.demand, keep = o.reckless ? 0 : 700 + Math.max(0, -net) * 1.5, lim = 10 + pop / 1500, most = 1 + pop / 7000;
    for (const k of saving || pop > (o.enough ?? Infinity) ? [] : ['R', 'C', 'I'].sort((a, b) => D[b] - D[a])) for (let t = 0; t < most; t++) if (D[k] > 0.15 && F[k] < lim * (t + 1) && this.cash > keep + 500) { if (!this.open(dense && k !== 'I' ? k + 'H' : k)) break; F[k] += 25; }
    // promote old low blocks once people crowd in
    if (dense && s.month % 2 === 0) for (let t = 0; t < 1 + pop / 10000; t++) { const c = this.town.filter(q => (q.kind === 'R' || q.kind === 'C' || (q.kind === 'I' && o.heavy)) && !q.high && D[q.kind] > 0.1).sort((p, q) => this.dist(p) - this.dist(q))[0]; if (!c || this.cash < keep + 600) break; this.ex({ R: 'z_rh', C: 'z_ch', I: 'z_ih' }[c.kind], c.X + 1, c.Y + 1, c.X + 5, c.Y + 5); c.high = true; }
    // no land left and one sector starving: turn a block of the sector nobody wants
    if (pop > 8000 && s.month % 3 === 1 && this.frontier().length < 3) { const [hi, , lo] = ['R', 'C', 'I'].sort((a, b) => D[b] - D[a]); if (D[hi] > 0.35 && D[lo] < -0.05 && F[hi] < 25) { const c = this.convert(q => q.kind === lo, hi, q => (hi === 'I' ? -1 : 1) * this.out(q)); if (c) { this.ex({ R: 'z_rh', C: 'z_ch', I: 'z_il' }[hi], c.X + 1, c.Y + 1, c.X + 5, c.Y + 5); c.high = hi !== 'I'; } } }
    // blocks that stay empty become homes
    if (pop > 8000 && s.month % 2 === 0 && D.R > 0.35 && F.R < 40 && F.I > 110) for (let t = 0; t < 2; t++) { const used = c => { let k = 0; for (let y = c.Y + 1; y < c.Y + L; y++) for (let x = c.X + 1; x < c.X + L; x++) { const b = w.buildingAt(x, y); if (b && !b.abandoned) k++; } return k; }, c = this.convert(q => q.kind === 'I' && used(q) < 7, 'R', used); if (!c) break; this.ex('z_rh', c.X + 1, c.Y + 1, c.X + 5, c.Y + 5); c.high = true; }
    this.center();
  }
  civic(net) {
    const s = this.s, pop = s.population, y = s.year, A = s.averages, S = this.g.sim.services, o = this.o, want = [];
    const add = (id, target, weight = 1) => { if (y < BUILDINGS[id].year) return; const lack = target - this.count(id); if (lack > 0) want.push([id, lack / Math.max(1, target) * weight]); };
    add('s_clinic', pop < 2500 ? 1 : 0, 3); add('s_school', Math.max(pop / 4000, A.education < 70 ? this.count('s_school') + 0.4 : 0), 3); add('s_hospital', pop > 2500 ? Math.max(pop / 11000, A.health < 80 ? this.count('s_hospital') + 0.4 : 0) : 0, 2.5);
    add('s_fire', pop > 900 ? Math.max(pop / 12000, A.fire < 70 ? this.count('s_fire') + 0.4 : 0) : 0, 2); add('s_police', pop > 1100 ? Math.max(pop / 9000, A.crime > 30 ? this.count('s_police') + 0.4 : 0) : 0, 2);
    add('p_big', Math.min(pop / 2200, 9 + pop / 9000) * (o.green ? 1.4 : 1), 1.2); add('p_garden', Math.min(90, pop / 700), 0.6); add('p_plaza', pop > 1500 ? Math.min(30, pop / 1800) : 0, 0.7); add('s_library', pop > 3000 ? pop / 11000 : 0, 1); add('s_college', pop > 6000 ? pop / 12500 : 0, 1.6); add('w_treat', pop > 2500 ? pop / 15200 * (o.green ? 1.3 : 1) : 0, 1.2);
    add('t_bus', pop > 3500 ? Math.max(pop / 9000, s.transport.congestion > 0.22 ? this.count('t_bus') + 0.4 : 0) : 0, 1.3); add('s_museum', pop > 9000 ? pop / 40000 : 0, 0.8); add('p_arena', pop > 11000 ? pop / 32000 : 0, 1.4); add('p_zoo', pop > 9000 ? pop / 38000 : 0, 1.4); add('s_prison', pop > 22000 && A.crime > 25 ? pop / 90000 : 0, 1);
    want.sort((a, b) => b[1] - a[1]); let done = 0; const max = 1 + pop / 6000;
    for (const [id] of want) { const d = BUILDINGS[id]; if (done >= max) break; if (net < d.upkeep * 0.7 && this.cash < 6000 + d.cost && (pop > 1500 || s.difficulty === 'hard') && !(s.funds > 12000)) continue; if (id === 'w_treat' ? this.far(id, 500) || this.serve(id) : this.serve(id)) done++; }
  }
  rescue() { // units on the spot, then clear the rubble
    const { g, w, n } = this, haz = []; for (let i = 0; i < n * n; i++) { const h = w.hazard[i]; if (h && h !== HAZ.RUBBLE) haz.push(i); }
    this.hurt = true; if (haz.length) for (const [tool, test] of [['dispatch_fire', h => h === HAZ.FIRE || h === HAZ.LAVA], ['dispatch_police', h => h === HAZ.RIOT], ['dispatch_medic', h => h === HAZ.FLOOD || h === HAZ.TOXIC || h === HAZ.RADIATION]]) { const l = haz.filter(i => test(w.hazard[i])); for (let k = 0; k < Math.min(4, l.length); k++) { const i = l[(k * 7919) % l.length]; g.exec({ tool, x0: i % n, y0: (i / n) | 0 }); } }
    if (!haz.length && !this.s.disasters.length) { this.repair(true); this.hurt = false; }
  }
  repair(all = false) {
    const { w, n } = this; for (const c of this.town) {
      let rub = 0, cut = 0; for (let y = c.Y; y <= c.Y + L; y++) for (let x = c.X; x <= c.X + L; x++) { const i = y * n + x; if (w.hazard[i] === HAZ.RUBBLE) rub++; if ((x === c.X || y === c.Y) && !w.net[i] && !w.water[i]) cut++; }
      if (rub && this.cash > 60) this.clearRubble(c); if (cut && this.cash > 200) this.streets(c); if (cut || rub || all) { this.wires(c); this.pipes(c); }
    }
    for (const b of w.buildings.values()) if (!b.powered && /^(w_|pp_|p_marina)/.test(b.type) && b.type !== 'w_tower') wireTo(this.g, b, 20);
    const P = this.s.power; if (P.unserved > 3 && this.s.funds < 300 && this.s.loanLimit >= 2000) this.g.takeLoan(2000);   // lights first, whatever it costs
    if (P.unserved > 3 && P.capacity > P.demand) { let k = 0; for (const c of this.town) if (!w.powered[(c.Y + 3) * n + c.X + 3] && !w.powered[(c.Y + 2) * n + c.X + 2] && k < 6) { k++; this.wires(c); wireTo(this.g, { x: c.X + 3, y: c.Y + 3 }, 40); this.g.refreshUtilities(); } }   // blocks left in the dark
    if (P.unserved > 3 && P.capacity > P.demand * 0.9) for (const b of w.buildings.values()) if (/^pp_/.test(b.type)) { const c = this.town.filter(q => q.kind !== 'B').sort((p, q) => Math.hypot(p.X - b.x, p.Y - b.y) - Math.hypot(q.X - b.x, q.Y - b.y))[0]; if (c) this.ex('wire', Math.min(b.x + b.w, n - 1), b.y, c.X + 3, c.Y + 3); } // a plant cut off from town
  }
  /** The town picks the work that answers what it lacks most, then finds it a place. */
  honours() {
    const { g, w } = this, s = this.s, hx = Math.round(this.home.a * L) + 3, hy = Math.round(this.home.b * L) + 3;
    for (const p of [...s.honours.proposals]) { const c = p.options.find(q => this.o.taste?.includes(q)) || p.options[0]; g.chooseHonour(p.id, c); this.note.push(`lode ${p.quality}${p.level} ${s.year}: ${c}`); }
    for (const u of s.unlocked) if (BUILDINGS[u]?.honour && !this.count(u) && (this.tried ??= {})[u] !== s.year) { this.tried[u] = s.year; const at = BUILDINGS[u].terrain ? placeNear(g, u, hx, hy, this.n >> 1, { access: false }) : this.serve(u, 100) || placeNear(g, u, hx, hy, 30, { access: false }); if (at) { wireTo(g, at, 40); this.join(at); } }
  }
  /** One great work at a time: a site, a street, current and water; the pace follows the till. */
  grand(net) {
    const { g } = this, s = this.s, list = g.sim.works.list(), open = list.filter(q => q.done < 4);
    for (const q of open) { if (q.key === 'scelta') { g.chooseWork(q.id, this.o.choice || (s.unemployment > 6 ? 'a' : 'b')); this.note.push(`${q.id} scelta ${s.year}`); } const pace = this.cash > 3500 || net > 2500 ? 2 : this.cash > 900 ? 1 : 0; if (q.pace !== pace) g.setWorkPace(q.id, pace); if (q.key === 'strada' && this.cash > 800) this.reach(q.b.x, q.b.y, q.b.w, q.b.h); }
    if (open.length || s.population < 6000 || !(this.cash > 7000 && net > 1500 || this.cash > 15000) || s.power.unserved > 3) return;
    for (const id of Array.isArray(this.o.works) ? this.o.works : ['gw_laguna', 'gw_gradoni', 'gw_deriva', 'gw_saline']) {
      if (list.some(q => q.id === id) || g.toolLock('b_' + id) || (this.sites ??= {})[id] === s.year) continue; this.sites[id] = s.year;
      const at = placeNear(g, id, Math.round(this.home.a * L) + 3, Math.round(this.home.b * L) + 3, this.n >> 1, { access: false }); if (!at) continue;
      this.reach(at.x, at.y, at.w, at.h); this.join(at); this.note.push(`${id} ${s.year}`); if (!g.sim.hasRoad(g.world.buildingAt(at.x, at.y))) { this.ex('bulldoze', at.x, at.y); this.note.push(id + ' senza strada'); continue; } return;
    }
  }
  clearRubble(c) { const { w, n } = this; for (let y = c.Y; y <= c.Y + L; y++) for (let x = c.X; x <= c.X + L; x++) if (w.hazard[y * n + x] === HAZ.RUBBLE) this.ex('bulldoze', x, y); }
  // Streets out of town on each side, cheapest first.
  links(pop) {
    const s = this.s, open = s.neighbors.map((q, k) => k).filter(k => !s.neighbors[k].links.road), have = 4 - open.length; if (!open.length || pop < [1200, 4000, 9000, 15000][have] || s.month % 2) return;
    let best = null; for (const c of this.town) for (const k of open) { const [x1, y1] = [[c.X, 0], [this.n - 1, c.Y], [c.X, this.n - 1], [0, c.Y]][k], p = this.g.preview({ tool: 'road', x0: c.X, y0: c.Y, x1, y1 }); if (p.ok && p.cost && (!best || p.cost < best.cost)) best = { cost: p.cost, a: [c.X, c.Y, x1, y1] }; }
    if (best && best.cost < this.cash * 0.6) this.ex('road', ...best.a);
  }
  // Airport: a rectangle of flat land that touches the town, levelled if needed.
  field(wide) {
    const { g, w, n } = this; let best = null, bs = 1e9;
    for (const [W, H] of [[14, 6], [6, 14], [12, 5], [5, 12], [10, 4], [4, 10]].filter(q => q[0] * q[1] * 250 + 2500 < this.cash)) for (let y = 1; y + H < n; y++) for (let x = 1; x + W < n; x++) {
      let bad = 0, rough = 0; for (let v = y - 1; v <= y + H && bad < 1; v++) for (let u = x - 1; u <= x + W; u++) { const i = v * n + u; if (w.water[i] || w.bld[i] || w.net[i] || w.zone[i] || w.hazard[i]) { bad++; break; } if (!w.isFlat(u, v)) rough++; }
      if (bad) continue; let d = 1e9; for (const c of this.town) if (c.kind !== 'W') d = Math.min(d, Math.max(0, c.X - x - W, x - c.X - L) + Math.max(0, c.Y - y - H, y - c.Y - L)); const v = rough * 0.6 + d * 2; if (d < 16 && v < bs) { bs = v; best = [x, y, W, H]; } }
    if (!best) { this.airport = 'no'; this.note.push('aeroporto: nessun terreno'); return false; }
    const [x, y, W, H] = best, m = [x + (W >> 1), y + (H >> 1)]; for (const [u, v] of [[x, y], [x + W - 1, y], [x, y + H - 1], [x + W - 1, y + H - 1]]) this.ex('level', m[0], m[1], u, v);
    if (!this.ex('z_air', x, y, x + W - 1, y + H - 1)) { this.airport = 'no'; this.note.push('aeroporto: zona rifiutata'); return false; }
    // a street along one side, joined to the nearest one, and current over the last crossing
    this.reach(x, y, W, H); this.airport = best; this.note.push(`aeroporto ${best} nel ${this.s.year}`); return true;
  }
  harbour() {
    const { w, n } = this; let best = null, bs = -1;
    for (const [W, H] of [[8, 4], [4, 8], [6, 4], [4, 6], [5, 3], [3, 5]]) for (let y = 0; y + H <= n; y++) for (let x = 0; x + W <= n; x++) { let bad = false, coast = 0; for (let v = y; v < y + H && !bad; v++) for (let u = x; u < x + W; u++) { const i = v * n + u; if (w.water[i] || w.bld[i] || w.net[i] || w.zone[i] || w.maxH(u, v) - w.minH(u, v) > 1) { bad = true; break; } for (const [dx, dy] of DIRS) if (w.inb(u + dx, v + dy) && w.water[i + dy * n + dx] === WATER.SEA) coast++; } if (bad || coast < 4) continue; let d = 1e9; for (const c of this.town) d = Math.min(d, Math.max(0, c.X - x - W, x - c.X - L) + Math.max(0, c.Y - y - H, y - c.Y - L)); const v = coast * 2 + W * H * 0.3 - d; if (d < 22 && v > bs) { bs = v; best = [x, y, W, H]; } }
    if (!best) { this.docks = 'no'; this.note.push('porto: nessuna costa'); return false; } const [x, y, W, H] = best;
    if (!this.ex('z_port', x, y, x + W - 1, y + H - 1)) { this.docks = 'no'; return false; } this.reach(x, y, W, H); this.docks = best; this.note.push(`porto ${best} nel ${this.s.year}`); return true;
  }
  reach(x, y, W, H) { // connect a special zone: the cheapest street from its border to the town, plus a power line
    const { g, w, n } = this; let best = null; const rim = []; for (let u = x - 1; u <= x + W; u += 2) rim.push([u, y - 1], [u, y + H]); for (let v = y - 1; v <= y + H; v += 2) rim.push([x - 1, v], [x + W, v]);
    for (const [u, v] of rim) if (w.inb(u, v) && !w.water[v * n + u] && !w.bld[v * n + u] && !w.zone[v * n + u]) for (const c of this.town) for (const [X, Y] of [[c.X, c.Y], [c.X + L, c.Y], [c.X, c.Y + L], [c.X + L, c.Y + L]]) { const d = Math.abs(X - u) + Math.abs(Y - v); if (d > 30 || (best && d * 10 >= best.cost)) continue; const p = g.preview({ tool: 'road', x0: u, y0: v, x1: X, y1: Y }); if (p.ok && (!best || p.cost < best.cost)) best = { cost: p.cost, a: [u, v, X, Y] }; }
    if (best) this.ex('road', ...best.a); else this.note.push('zona speciale senza strada');
    let ok = false; for (const [u, v] of [[x, y], [x + W - 1, y], [x, y + H - 1], [x + W - 1, y + H - 1], [x + (W >> 1), y], [x, y + (H >> 1)]]) if (wireTo(g, { x: u, y: v }, 40)) { ok = true; break; } if (!ok) this.note.push('zona speciale senza corrente');
  }
}
export function line(g, extra = '') {
  const s = g.state, sim = g.sim, T = s.transport, A = s.averages, f = v => Math.round(v), p = v => v.toFixed(2); let lv = 0, k = 0; for (const b of g.world.buildings.values()) if (/^R/.test(b.type)) { lv += b.level * b.w * b.w; k += b.w * b.w; }
  return `${s.year}/${String(s.month + 1).padStart(2)} pop ${String(s.population).padStart(6)} lv${p(lv / Math.max(1, k))} C${s.jobs.C} I${s.jobs.I} S${s.jobs.S} dem ${p(s.demand.R)}/${p(s.demand.C)}/${p(s.demand.I)} cap ${['R', 'C', 'I'].map(q => f(100 * s.caps[q].used / Math.max(1, s.caps[q].limit))).join('/')}% u${f(s.unemployment)} | ${f(s.funds)}f +${f(sim.lastIncome)}-${f(sim.lastExpense)} t${s.taxes.R} gr${f(s.approval)} | P${f(s.power.demand)}/${f(s.power.capacity)}(${f(s.power.unserved)}) W${f(s.water.demand)}/${f(s.water.supply)}(${f(s.water.unserved)}) G${f(s.waste.produced)}/${f(s.waste.capacity)} | nolav${p(T.failed)} via${f(T.avgCommute)} traf${p(T.congestion)} inq${f(A.pollution)} val${f(A.value)} cri${f(A.crime)} edu${f(A.education)} san${f(A.health)} eq${f(s.eq)} av${f(s.lifeExpectancy)} vuoti${f(sim.abandonRate * 100)}% lotti${Object.values(sim.freeLots)} tur${s.tourism} aria${f(sim.airPower)} porto${f(sim.portPower)} ${s.poll.issues.slice(0, 3).map(i => i.id + i.weight).join(',')}${extra}`;
}

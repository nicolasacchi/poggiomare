// A competent headless mayor. It only uses public commands and spends only what is in the till: used to prove that scenarios
// can be won (and lost), that big cities are reachable, and to tune the economy.
import { NET, UNDER, WATER, HAZ, DIRS } from '../src/core/constants.js';
import { BUILDINGS, ORDINANCES } from '../src/core/catalog.js';
import { greatOf, GREAT } from '../src/core/great.js';
import { placeNear, wireTo } from '../src/core/scenarios.js';
import { labelPower } from '../src/core/networks.js';
import { offers } from '../src/core/life/desk.js';

const L = 6, ZK = [null, 'R', 'R', 'C', 'C', 'I', 'I', 'P', 'A'];
export class Mayor {
  /** opts: clean (no fuel plants), green (parks, treatment, trees), tourist, rails, frugal, air, port, works (great works in order of preference, or false), thrift (florins never spent),
   *  noCoal, buffer (how much homes shun works), unsafe(block) (no homes there), reckless (borrows at once, spends to the last coin, services late) */
  constructor(game, opts = {}) {
    this.g = game; this.o = opts; this.w = game.world; this.n = game.world.size; this.cells = new Map(); this.fail = {}; this.note = [];
    this.survey(); if (!this.town.length) this.found(); game.on?.('land', () => this.wider());
  }
  /** Half the side of the known land. */
  get span() { const { w } = this; return Math.max(w.x1 - w.x0, w.y1 - w.y0) >> 1; }
  get s() { return this.g.state; }
  get cash() { return this.s.sandbox ? 1e9 : this.s.funds - (this.o.thrift || 0) - (this.saved || 0); }
  /** A town with a history: its mayor also looks after what others have built. Scenarios are too short for that. */
  get settled() { return !this.s.scenario && this.s.totalDays > 12 * 360 && !this.o.reckless; }
  ex(tool, x0, y0, x1 = x0, y1 = y0) { const r = this.g.exec({ tool, x0, y0, x1, y1 }); if (!r.ok) { const k = tool + ': ' + r.error; this.fail[k] = (this.fail[k] || 0) + 1; } return r.ok; }
  key(a, b) { return a + ',' + b; }
  at(a, b) { return this.cells.get(this.key(a, b)); }

  // ------------------------------------------------------------------ land
  survey() {
    const { w, n } = this, score = new Array(L * L).fill(0);
    // keep the street grid of an existing town, otherwise the phase that meets the least water
    let roads = 0; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (w.net[y * n + x] & NET.ROAD) { roads++; for (let k = 0; k < L; k++) { score[(y % L) * L + k] += 1; score[k * L + x % L] += 1; } }
    let ox = 1, oy = 1; if (roads) { const k = score.indexOf(Math.max(...score)); ox = k % L; oy = (k / L) | 0; }
    this.phase = [ox, oy]; this.wider();
    this.town = [...this.cells.values()].filter(c => c.kind);
    this.center(); const ind = this.town.filter(c => c.kind === 'I');
    this.side = ind.length ? this.unit(ind.reduce((t, c) => t + c.a, 0) / ind.length - this.home.a, ind.reduce((t, c) => t + c.b, 0) / ind.length - this.home.b) : [1, 0];
  }
  /** Blocks of the land that is known now and was not before. */
  wider() {
    const m = Math.ceil(this.n / L);
    for (let b = 0; b < m; b++) for (let a = 0; a < m; a++) if (!this.at(a, b)) { const c = this.block(a, b); if (c) this.cells.set(this.key(a, b), c); }
  }
  block(a, b) {
    const { w, n } = this, [ox, oy] = this.phase;
    const X = ox + a * L, Y = oy + b * L; if (X < w.x0 || Y < w.y0 || X + L >= w.x1 || Y + L >= w.y1) return null;
    let wet = 0, lo = 99, hi = 0, rough = 0, zone = {}, net = 0, bld = 0, coast = 0;
    for (let y = Y; y <= Y + L; y++) for (let x = X; x <= X + L; x++) {
      const i = y * n + x; if (w.water[i]) { wet++; if (w.water[i] === WATER.SEA) coast++; continue; } lo = Math.min(lo, w.minH(x, y)); hi = Math.max(hi, w.maxH(x, y)); if (!w.isFlat(x, y)) rough++;
      if (w.zone[i]) zone[ZK[w.zone[i]]] = (zone[ZK[w.zone[i]]] || 0) + 1; if (w.net[i] & NET.ROAD && (x === X || y === Y)) net++; if (w.bld[i]) bld++;
    }
    const c = { a, b, X, Y, wet, rough, relief: hi - lo, coast, kind: null, slots: null, ok: wet <= 3 && hi - lo <= 5 };
    const z = Object.entries(zone).sort((p, q) => q[1] - p[1])[0];
    if (z && z[1] >= 5 && net >= 5) { c.kind = z[0]; c.ok = true; } else if (net >= 11 && bld) { c.kind = 'X'; c.ok = true; } else if (bld) c.ok = false;
    return c;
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
    let mid = null, bd = 99, sum = 0; for (let y = c.Y + 1; y < c.Y + L; y++) for (let x = c.X + 1; x < c.X + L; x++) { if (w.bld[y * n + x] && !this.squat(x, y)) { c.barred = true; return this.terrace(); } sum += w.minH(x, y); } sum /= 25;
    for (let y = c.Y + 1; y < c.Y + L; y++) for (let x = c.X + 1; x < c.X + L; x++) { const d = Math.abs(w.minH(x, y) - sum); if (d < bd && !w.water[y * n + x]) { bd = d; mid = [x, y]; } }
    if (!mid) { c.barred = true; return null; } this.clear(c.X, c.Y, c.X + L, c.Y + L); let ok = false; for (const [x, y] of [[c.X, c.Y], [c.X + L, c.Y], [c.X, c.Y + L], [c.X + L, c.Y + L]]) ok = this.ex('level', mid[0], mid[1], x, y) || ok;
    if (!ok) { c.barred = true; return null; } c.ok = true; c.relief = 1; return c;
  }
  frontier() { return [...this.cells.values()].filter(c => c.ok && !c.kind && this.around(c).some(o => o.kind)); }
  open(kind, forced = null, value = null) {
    const k = kind[0], list = forced ? [forced] : this.frontier(); if (!list.length) { const far = this.jump() || this.terrace(); if (!far) return null; list.push(far); }
    const v = value || (c => { let v = this.dist(c) + c.rough * 0.03 + c.wet; if (k === 'I' || k === 'B') v -= this.out(c) * 1.1; else if (k === 'R') v += Math.max(0, this.out(c)) * 0.9; if (this.around(c).some(o => o.kind === 'I' || o.kind === 'B') && (k === 'R' || k === 'S')) v += this.o.buffer ?? 2.5; if (this.around(c).some(o => o.kind === 'R') && (k === 'I' || k === 'B')) v += this.o.buffer ?? 2.5; if ('RSB'.includes(k) && this.o.unsafe?.(c, this)) v += 40; return v; });
    list.sort((p, q) => v(p) - v(q)); const c = list[0], { X, Y } = c;
    if (c.relief && c.relief <= 3 && this.cash > 4000) this.g.exec({ tool: 'level', x0: X + 3, y0: Y + 3, x1: X + 5, y1: Y + 5 });
    this.clear(c.X + 1, c.Y + 1, c.X + L - 1, c.Y + L - 1); c.kind = k; this.town.push(c); this.streets(c);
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
  /** A house without a licence (legality): nobody keeps a whole block for it. Where the town builds it goes, as a person with the bulldozer would do. */
  squat(x, y) { return !!this.w.buildingAt(x, y)?.illegal; }
  clear(x0, y0, x1, y1) { if (this.s.legality) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (this.w.inb(x, y) && this.squat(x, y)) this.ex('bulldoze', x, y); }
  fits(id, cell) {
    if (cell.bad?.has(id)) return null; // the ground there has already refused it
    const { w, n } = this, d = BUILDINGS[id], free = (x, y) => { const i = y * n + x; return (!w.bld[i] || this.squat(x, y)) && !w.zone[i] && !w.water[i] && !w.hazard[i] && !(w.net[i] & ~NET.WIRE); };
    for (const [W, H] of d.w === d.h ? [[d.w, d.h]] : [[d.w, d.h], [d.h, d.w]]) for (let v = 0; v <= 5 - H; v++) for (let u = 0; u <= 5 - W; u++) {
      const x = cell.X + 1 + (u % 2 ? 5 - W - (u >> 1) : u >> 1), y = cell.Y + 1 + (v % 2 ? 5 - H - (v >> 1) : v >> 1); let ok = true;
      for (let b = y; b < y + H && ok; b++) for (let a = x; a < x + W && ok; a++) ok = free(a, b); if (ok) return { x, y, turn: W !== d.w };
    }
    return null;
  }
  put(id, cell) { const at = this.fits(id, cell); if (!at) return null; const D = BUILDINGS[id]; this.clear(at.x, at.y, at.x + (at.turn ? D.h : D.w) - 1, at.y + (at.turn ? D.w : D.h) - 1); const r = this.g.exec({ tool: 'b_' + id, x0: at.x, y0: at.y, turn: at.turn }); if (!r.ok) { const k = id + ': ' + r.error; this.fail[k] = (this.fail[k] || 0) + 1; if (!/Fondi/.test(r.error)) (cell.bad ??= new Set()).add(id); return null; } cell.has = (cell.has || 0) + 1; return at; }
  /** Dirty plants go to blocks far out on the industrial side; `room` is how many florins must remain. */
  far(id, room = 300) {
    const d = BUILDINGS[id]; if (this.cash < d.cost + room) return null;
    for (const c of this.town) if (c.kind === 'B' && this.fits(id, c)) { const r = this.put(id, c); if (r) return r; }
    if (this.cash < d.cost + room + 400) return null;
    // razing works for a plant that then does not fit, over and over, is how a town loses its jobs
    if (this.settled && this.s.year - ((this.vain ??= {})[id] ?? -99) < 8) return null;
    const works = this.town.filter(q => q.kind === 'I').length, c = this.open('B') || (!this.settled || works > 1 || this.s.power.unserved > 20 ? this.convert(q => q.kind === 'I', 'B', q => -this.out(q)) : null), at = c ? this.put(id, c) : null; if (!at && this.vain) this.vain[id] = this.s.year; return at;
  }
  /** Who lives or works in a block. */
  crowd(c) { let k = 0; const seen = new Set(); for (let y = c.Y + 1; y < c.Y + L; y++) for (let x = c.X + 1; x < c.X + L; x++) { const b = this.w.buildingAt(x, y); if (b && !seen.has(b.id)) { seen.add(b.id); k += b.abandoned ? 0 : b.people || 0; } } return k; }
  /** Gives a block another use. In a settled town only one that has emptied: a full block is worth more than whatever would replace it. */
  convert(test, kind, v, most = null) {
    const c = this.town.filter(q => test(q) && !(this.settled && this.crowd(q) >= (most ?? (q.kind === 'I' ? 400 : 150)))).sort((p, q) => v(p) - v(q))[0]; if (!c || this.cash < 300) return null; const { X, Y } = c;
    this.ex('bulldoze', X + 1, Y + 1, X + 5, Y + 5); this.ex('dezone', X + 1, Y + 1, X + 5, Y + 5); c.kind = kind; c.slots = null;
    if (kind === 'S' || kind === 'B') { c.slots = true; for (let q = 1; q < L; q++) { this.ex('wire', X + q, Y + 3); if (q !== 3) this.ex('wire', X + 3, Y + q); } }
    this.wires(c); this.pipes(c); return c;
  }
  homes() { const h = []; for (const b of this.w.buildings.values()) if (b.people > 0 && (/^R/.test(b.type) || BUILDINGS[b.type]?.housing)) h.push(b); return h; }
  /** A service goes where it reaches most people who lack it. */
  serve(id, room = 400) {
    const d = BUILDINGS[id]; if (this.cash < d.cost + room) return null;
    const homes = this.homes(), r = (d.radius || d.reach || 9) * 0.85, same = []; for (const b of this.w.buildings.values()) if (b.type === id || (id === 's_clinic' && b.type === 's_hospital')) same.push(b);
    const need = homes.map(b => { let k = 0; for (const o of same) if (Math.hypot(o.x - b.x, o.y - b.y) <= r) k++; return b.people / (1 + 3 * k); });
    const gain = c => { let t = 0; for (let k = 0; k < homes.length; k++) if (Math.hypot(c.X + 3 - homes[k].x, c.Y + 3 - homes[k].y) <= r) t += need[k]; return t; };
    // when a whole town is far from a doctor or a school, one inhabited block in two years is a fair price
    const A = this.s.averages, dire = this.settled && this.s.year - (this.cleared ?? -9) >= 2 && (/hospital|clinic/.test(id) && A.health < 70 || id === 's_school' && A.education < 80 || id === 's_fire' && A.fire < 45 || id === 's_police' && A.crime > 60);
    let best = null, bg = 0;
    const slot = this.town.filter(c => c.kind === 'S' && this.fits(id, c)); for (const c of slot) { const v = gain(c); if (v > bg) { bg = v; best = c; } }
    let fresh = null, fg = bg * (this.s.population > 20000 ? 2.4 : 1.35); for (const c of this.frontier()) { const v = gain(c) * (this.out(c) > 3 ? 0.7 : 1); if (v > fg) { fg = v; fresh = c; } }
    let swap = null, wg = Math.max(bg * 1.8, fg * 1.7); if (this.s.population > 6000) for (const c of this.town) if (c.kind === 'R' && !this.around(c).some(o => o.kind === 'S')) { const v = gain(c); if (v > wg) { wg = v; swap = c; } }
    if (swap && this.cash > d.cost + 800 && !(this.settled && !dire && this.crowd(swap) >= 150)) { best = this.convert(q => q === swap, 'S', () => 0, dire ? Infinity : null); if (dire) this.cleared = this.s.year; } else if (fresh && this.cash > d.cost + 700) best = this.open('S', fresh);
    if (!best) best = this.town.find(c => c.kind === 'S' && this.fits(id, c)) || (this.cash > d.cost + 800 ? this.open('S') || this.convert(q => q.kind === 'R', 'S', q => dire ? this.crowd(q) : this.dist(q), dire ? Infinity : null) : null);
    if (dire && best) this.cleared = this.s.year; return best ? this.put(id, best) : null;
  }

  // ------------------------------------------------------------------ utilities
  power() {
    if (this.settled && !this.o.clean) return this.plant();
    const s = this.s, y = s.year, need = Math.max(20, s.power.demand), f = this.cash, pick = [];
    const known = id => y >= BUILDINGS[id].year || s.ahead.includes(id), add = (id, ok = true) => { if (known(id) && ok) pick.push(id); };
    if (this.o.clean) { add('pp_deep', f > 9000); add('pp_geo', f > 4800); add('pp_nuclear', this.o.nuclear && f > 21000); if (known('pp_wind')) for (let k = 0; k < 6 && f > 900; k++) this.mill(); add('pp_solar'); add('pp_wave', false); }
    else { add('pp_oil', need < 36); add('pp_fusion', need > 700 && f > 38000); add('pp_deep', f > 9000); add('pp_nuclear', need > 300 && f > 21500); add('pp_geo', y > 1990 && f > 7000); add('pp_gas', y > 1970); add('pp_coal', !this.o.noCoal); add('pp_gas'); add('pp_oil'); }
    for (const p of pick) if (this.far(p, 200)) { this.g.refreshUtilities(); return true; } return false;
  }
  /** The plant that costs least a year, counting its wear, for the power really missing: no reactor for a village. */
  plant() {
    const s = this.s, P = s.power, y = s.year, dark = P.unserved > 2, gap = Math.max(15, P.demand / 0.78 - P.capacity), purse = dark ? this.s.funds - 250 : this.cash * 0.6, pick = [];
    for (const id of ['pp_oil', 'pp_coal', 'pp_gas', 'pp_geo', 'pp_deep', 'pp_smr', 'pp_nuclear', 'pp_fusion']) {
      const d = BUILDINGS[id]; if (!(y >= d.year || s.ahead.includes(id)) || d.cost > purse || (y > 2005 && /coal|oil/.test(id) && !dark) || (y > 2030 && id === 'pp_gas' && !dark)) continue;
      pick.push([id, (d.cost / d.life + d.upkeep) / Math.min(d.power, gap * 1.3)]);
    }
    for (const [id] of pick.sort((p, q) => p[1] - q[1])) if (this.far(id, 100)) { this.g.refreshUtilities(); return true; }
    // nowhere to put it: the machine that gives least for its ground makes room for one that gives four times as much
    const old = [...this.w.buildings.values()].filter(b => /^pp_(coal|oil|gas|geo|solar)$/.test(b.type) && !b.abandoned).sort((p, q) => BUILDINGS[p.type].power / (p.w * p.h) - BUILDINGS[q.type].power / (q.w * q.h))[0], big = ['pp_deep', 'pp_smr'].find(id => y >= BUILDINGS[id].year);
    if (dark && old && big && purse > BUILDINGS[big].cost * 1.3) { const c = this.town.find(q => old.x > q.X && old.x < q.X + L && old.y > q.Y && old.y < q.Y + L); if (c) { for (const b of [...this.w.buildings.values()]) if (/^pp_(oil|gas|geo|solar|coal)$/.test(b.type) && b.x > c.X && b.x < c.X + L && b.y > c.Y && b.y < c.Y + L) this.ex('bulldoze', b.x, b.y); c.bad = null; const ok = !!this.put(big, c); this.g.refreshUtilities(); return ok; } }
    return false;
  }
  mill() { // windmills on the highest free ground by the city
    const { w, n } = this; let best = null, bs = -1; for (const c of this.town) for (let y = c.Y - 7; y < c.Y + 14; y += 1) for (let x = c.X - 7; x < c.X + 14; x += 1) { if (!w.inb(x, y)) continue; const i = y * n + x; if (w.water[i] || w.bld[i] || w.net[i] || w.zone[i] || !w.isFlat(x, y) || (x - 1) % L === 0) continue; const h = w.minH(x, y) - w.seaLevel; if (h > bs) { bs = h; best = { x, y }; } }
    if (best && this.ex('b_pp_wind', best.x, best.y)) { if (!wireTo(this.g, best, 14)) this.ex('bulldoze', best.x, best.y); else return true; } return false;
  }
  water() {
    const { w, n, g } = this, s = this.s; if (this.cash < 250) return false;
    if (s.year >= BUILDINGS.w_desal.year && this.cash > 2600 && s.water.demand > 250 && (this.dry || 0) < 3) { const at = placeNear(g, 'w_desal', Math.round(this.home.a * L), Math.round(this.home.b * L), this.span, { access: false }); if (at && wireTo(g, at, 40)) { this.join(at); g.refreshUtilities(); if (w.buildingAt(at.x, at.y)?.powered) return true; } if (at) this.ex('bulldoze', at.x, at.y); this.dry = (this.dry || 0) + 1; }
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
    for (const q of [...offers(s)]) g.answerOffer(q.id, q.kind === 'deal' ? q.data.dir === 'buy' && s.funds > q.data.price : ['film', 'forest', 'rescue'].includes(q.kind) || (['rebate', 'gulf'].includes(q.kind) && s.funds > q.data.cost * 6 + 4000) || (['regatta', 'shore'].includes(q.kind) && s.funds > 5000));
    for (const id of o.laws || []) if (!s.ordinances[id] && pop > 600 && (net > 200 || o.lawsFirst)) g.setOrdinance(id, true);
    if (s.disasters.length || this.hurt) this.rescue();
    if (s.month % 3 === 0) this.repair();
    if (s.month % 4 === 0) { // taxes follow the books
      const max = o.maxTax ?? 13, min = o.minTax ?? 8.5; let t = s.taxes.R; if (net < 0 || this.cash < 0) t = Math.min(max, t + 1); else if (net > inc * (this.settled && s.funds > inc * 1.5 ? 0.03 : 0.25) && s.funds > inc * 0.5) t = Math.max(min, t - 0.5); if (t !== s.taxes.R) for (const k of ['R', 'C', 'I']) g.setTax(k, t); }
    if (this.settled) this.steward(net, inc);
    // power and water first: nothing else matters without them
    const P = s.power, W = s.water; let guard = 0;
    while ((P.demand > P.capacity * (o.clean ? 0.7 : 0.84) || P.unserved > 3 && P.demand > P.capacity) && guard++ < 3) { if (this.power()) continue; if (this.cash < 4500 && P.unserved > 2 && s.loanLimit >= 5000 && !o.frugal) { if (!g.takeLoan(5000).ok) break; } else break; }
    const saving = P.unserved > 3 && P.demand > P.capacity;                 // a dark city saves for its next plant and does nothing else
    for (let k = 0; k < 2 + pop / 8000 && W.demand > W.supply * (W.storage ? 0.9 : 0.82) && this.cash > 500; k++) if (!this.water()) break;
    if (pop > 20000 && this.count('w_tower') < pop / 15000 && this.cash > 3000) this.serve('w_tower');
    if (this.minds) { this.relink(); this.dumps(); }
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
    if (this.minds && this.settled && s.month % 3 === 2) this.infill(keep);
    if (this.settled) { if (s.month % 3 === 1) this.rebalance(); } else if (pop > 8000 && s.month % 3 === 1 && this.frontier().length < 3) { const [hi, , lo] = ['R', 'C', 'I'].sort((a, b) => D[b] - D[a]); if (D[hi] > 0.35 && D[lo] < -0.05 && F[hi] < 25) { const c = this.convert(q => q.kind === lo, hi, q => (hi === 'I' ? -1 : 1) * this.out(q)); if (c) { this.ex({ R: 'z_rh', C: 'z_ch', I: 'z_il' }[hi], c.X + 1, c.Y + 1, c.X + 5, c.Y + 5); c.high = hi !== 'I'; } } }
    // blocks that stay empty become homes
    if (!this.settled && pop > 8000 && s.month % 2 === 0 && D.R > 0.35 && F.R < 40 && F.I > 110) for (let t = 0; t < 2; t++) { const used = c => { let k = 0; for (let y = c.Y + 1; y < c.Y + L; y++) for (let x = c.X + 1; x < c.X + L; x++) { const b = w.buildingAt(x, y); if (b && !b.abandoned) k++; } return k; }, c = this.convert(q => q.kind === 'I' && used(q) < 7, 'R', used); if (!c) break; this.ex('z_rh', c.X + 1, c.Y + 1, c.X + 5, c.Y + 5); c.high = true; }
    this.center();
  }
  civic(net) {
    const s = this.s, pop = s.population, y = s.year, A = s.averages, o = this.o, want = []; this.goal = {};
    const add = (id, target, weight = 1) => { if (y < BUILDINGS[id].year) return; this.goal[id] = target; const lack = target - this.count(id); if (lack > 0) want.push([id, lack / Math.max(1, target) * weight]); };
    add('s_clinic', pop < 2500 ? 1 : 0, 3); add('s_school', Math.max(pop / 4000, A.education < 70 ? this.count('s_school') + 0.4 : 0), 3); add('s_hospital', pop > 2500 ? Math.max(pop / 11000, A.health < 80 ? this.count('s_hospital') + 0.4 : 0) : 0, 2.5);
    add('s_fire', pop > 900 ? Math.max(pop / 12000, A.fire < 70 ? this.count('s_fire') + 0.4 : 0) : 0, 2); add('s_police', pop > 1100 ? Math.max(pop / 9000, A.crime > 30 ? this.count('s_police') + 0.4 : 0) : 0, 2);
    add('p_big', Math.min(pop / 2200, 9 + pop / 9000) * (o.green ? 1.4 : 1), 1.2); add('p_garden', Math.min(90, pop / 700), 0.6); add('p_plaza', pop > 1500 ? Math.min(30, pop / 1800) : 0, 0.7); add('s_library', pop > 3000 ? pop / 11000 : 0, 1); add('s_college', pop > 6000 ? pop / 12500 : 0, 1.6); add('w_treat', pop > 2500 ? pop / 15200 * (o.green ? 1.3 : 1) : 0, 1.2);
    add('t_bus', pop > 3500 ? Math.max(pop / 9000, s.transport.congestion > 0.22 ? this.count('t_bus') + 0.4 : 0) : 0, 1.3); add('s_museum', pop > 9000 ? pop / 40000 : 0, 0.8); add('p_arena', pop > 11000 ? pop / 32000 : 0, 1.4); add('p_zoo', pop > 9000 ? pop / 38000 : 0, 1.4); add('s_prison', pop > 22000 && A.crime > 25 ? pop / 90000 : 0, 1);
    want.sort((a, b) => b[1] - a[1]); let done = 0; const max = 1 + pop / 6000;
    for (const [id] of want) { const d = BUILDINGS[id]; if (done >= max) break; if (net < d.upkeep * 0.7 && this.cash < 6000 + d.cost && (pop > 1500 || s.difficulty === 'hard') && !(s.funds > 12000)) continue; if (id === 'w_treat' ? this.far(id, 500) || this.serve(id) : this.serve(id)) done++; }
  }
  // --- a town with a history: books, old buildings, streets cut by a flood, trades that nobody opens any more
  /** Every month. In bad years: a loan for the till, higher taxes, surplus services closed, laws dropped. In good ones: debts repaid, advice of the present followed. */
  steward(net, inc) {
    if (this.s.month === 0) for (const c of this.town) c.bad = null;   // what the ground refused years ago may fit now
    const { g } = this, s = this.s, poor = s.funds < inc * 0.12, bad = net < 0, plants = [...this.w.buildings.values()].filter(b => BUILDINGS[b.type]?.power > 0 && !b.abandoned), P = s.power;
    if (s.funds < 0 && s.loanLimit >= 1000 && s.loans.length < 6) g.takeLoan(Math.min(s.loanLimit, Math.max(2000, Math.ceil((-s.funds + Math.max(0, -net) + 800) / 500) * 500)));
    if (s.loans.length && net > 0) { const k = s.loans.findIndex(l => s.funds > l.remaining * 1.3 + 2500 + inc * 0.1); if (k >= 0) g.repayLoan(k); }
    // machines near their end: what is not needed goes, the money for the others is put aside
    this.saved = 0; let spare = P.capacity - P.demand / 0.82; for (const b of plants.sort((p, q) => g.sim.ageYears(q) / (BUILDINGS[q.type].life || 1e9) - g.sim.ageYears(p) / (BUILDINGS[p.type].life || 1e9))) { const d = BUILDINGS[b.type]; if (!d.life || g.sim.ageYears(b) < d.life * 0.88) continue; if (spare > d.power * 1.05 && plants.length > 1) { this.ex('bulldoze', b.x, b.y); spare -= d.power; } else this.saved += d.cost * 0.8; }
    if (s.month % 4 === 0) {
      const t = s.taxes.R; if (bad && poor && t >= (this.o.maxTax ?? 13) && t < 15) for (const k of ['R', 'C', 'I']) g.setTax(k, t + 1);
      for (const k of ['parks', 'culture']) { const v = bad && poor ? 82 : 100; if (s.funding[k] !== v && (v === 82 || net > inc * 0.04)) g.setFunding(k, v); }
      if (net > inc * 0.05 && s.funds > 2000) for (const k in s.funding) if (s.funding[k] < 100 && k !== 'parks' && k !== 'culture') g.setFunding(k, 100);   // cuts left behind by a commissioner
    }
    if (bad && s.month % 3 === 0) { const on = ORDINANCES.filter(o => s.ordinances[o.id] && o.cost && !(this.o.laws || []).includes(o.id)).sort((p, q) => q.cost - p.cost)[0]; if (on && poor) g.setOrdinance(on.id, false); this.trim(); }
    if (s.transport.failed > 0.04 || s.month % 6 === 0) this.mend();
    if (!bad && s.month === 5) this.today(net, inc);
  }
  /** Closes the service that fewest people would miss, when there are more than this population needs. */
  trim() {
    const goal = this.goal || {}; let best = null; const homes = this.homes();
    for (const id in goal) {
      const d = BUILDINGS[id], all = [...this.w.buildings.values()].filter(b => b.type === id); if (all.length < 2 || all.length < goal[id] + 1.2 || d.upkeep < 15) continue; const r = d.radius || 12;
      for (const b of all) { let lost = 0; for (const h of homes) if (Math.hypot(h.x - b.x, h.y - b.y) <= r && !all.some(o => o !== b && Math.hypot(h.x - o.x, h.y - o.y) <= r)) lost += h.people; const v = lost / d.upkeep; if (!best || v < best.v) best = { b, v }; }
    }
    if (best && best.v < 6) { this.ex('bulldoze', best.b.x, best.b.y); this.note.push(`chiuso ${best.b.type} ${this.s.year}`); }
  }
  /** Out of land: the emptiest block of the trade there is most of goes to the one people ask for. Each keeps a share, or it would never come back. */
  rebalance() {
    const s = this.s, D = s.demand, F = this.g.sim.freeLots, own = { R: [], C: [], I: [] }; for (const c of this.town) if (own[c.kind]) own[c.kind].push(c); const all = own.R.length + own.C.length + own.I.length;
    if (all < 6 || this.frontier().length > 2) return;
    const zone = (c, k) => { this.ex({ R: 'z_rh', C: 'z_ch', I: this.o.heavy ? 'z_ih' : 'z_il' }[k], c.X + 1, c.Y + 1, c.X + 5, c.Y + 5); c.high = k !== 'I'; };
    // people without work and no land left: taller works on the same block, before anybody loses a home
    if (s.unemployment > 9 && D.I > 0.3 && F.I < 12) { const c = own.I.filter(q => !q.high).sort((p, q) => this.out(q) - this.out(p))[0]; if (c && this.ex('z_ih', c.X + 1, c.Y + 1, c.X + 5, c.Y + 5)) { c.high = true; this.note.push(`officine alte ${s.year}`); return; } }
    const least = { R: 0.45, C: 0.1, I: 0.1 }, short = k => own[k].length < all * least[k], hi = ['C', 'I', 'R'].filter(k => (D[k] > 0.3 || short(k) && D[k] > 0) && F[k] < 12).sort((a, b) => short(b) - short(a) || D[b] - D[a] || own[a].length - own[b].length)[0]; if (!hi) return;
    // ground that serves nobody any more goes first
    const idle = this.town.filter(c => (c.kind === 'S' || c.kind === 'B') && !this.built(c)).sort((p, q) => this.dist(p) - this.dist(q))[0];
    if (idle) { this.ex('bulldoze', idle.X + 1, idle.Y + 1, idle.X + 5, idle.Y + 5); idle.kind = hi; idle.slots = null; zone(idle, hi); this.note.push(`terreno libero in ${hi} ${s.year}`); return; }
    const lo = ['R', 'C', 'I'].filter(k => k !== hi && own[k].length - 1 >= Math.max(1, all * least[k]) && (D[k] < D[hi] - 0.35 || short(hi))).sort((a, b) => D[a] - D[b])[0]; if (!lo) return;
    // a trade that has all but vanished, or a third of the town out of work, is worth some homes: one block, then two years to see what grows there
    const hard = (short(hi) || hi === 'I' && s.unemployment > 20 && s.jobs.C + s.jobs.I + s.jobs.S < s.population * this.g.sim.workShare * 0.85) && s.year - (this.razed ?? -9) >= 2, c = this.convert(q => own[lo].includes(q), hi, q => this.crowd(q) + (hi === 'I' ? -1 : 1) * this.out(q) * 20, hard ? Infinity : null); if (!c) return;
    if (hard) this.razed = s.year; zone(c, hi); this.note.push(`${lo} in ${hi} ${s.year}`);
  }
  built(c) { for (let y = c.Y + 1; y < c.Y + L; y++) for (let x = c.X + 1; x < c.X + L; x++) if (this.w.bld[y * this.n + x]) return true; return false; }
  /** Every block must reach the others: after a flood or a landslide the cheapest street that joins the piece cut off. */
  mend() {
    const { w, n, g } = this, WAY = NET.ROAD | NET.HIGHWAY | NET.RAMP, comp = new Int32Array(n * n), size = [0], q = []; let nc = 0;
    for (const c of this.town) for (const [x0, y0, dx, dy] of [[c.X, c.Y, 1, 0], [c.X, c.Y, 0, 1]]) for (let k = 0; k <= L; k++) { const x = x0 + dx * k, y = y0 + dy * k, i = y * n + x; if (!w.net[i] && !w.water[i] && !w.bld[i] && !w.zone[i] && w.hazard[i] !== HAZ.RUBBLE && this.cash > 150) this.ex('road', x, y); }
    for (let i = 0; i < n * n; i++) if (w.net[i] & WAY && !comp[i]) { comp[i] = ++nc; q.length = 0; q.push(i); let k = 0; for (let h = 0; h < q.length; h++) { const j = q[h], x = j % n; k++; for (const [ok, o] of [[x > 0, j - 1], [x < n - 1, j + 1], [j >= n, j - n], [j < n * n - n, j + n]]) if (ok && w.net[o] & WAY && !comp[o]) { comp[o] = nc; q.push(o); } } size.push(k); }
    const main = size.indexOf(Math.max(...size)), at = (x, y) => comp[y * n + x], corners = c => [[c.X, c.Y], [c.X + L, c.Y], [c.X, c.Y + L], [c.X + L, c.Y + L]], inside = this.town.filter(c => corners(c).some(p => at(...p) === main)); let done = 0;
    for (const c of this.town) {
      if (done >= 2 || inside.includes(c) || c.kind === 'W' || c.kind === 'B') continue; let best = null;
      for (const o of inside.map(o => [o, Math.hypot(o.a - c.a, o.b - c.b)]).sort((p, r) => p[1] - r[1]).slice(0, 5)) for (const a of corners(c)) for (const b of corners(o[0])) if (at(...b) === main) { const p = g.preview({ tool: 'road', x0: a[0], y0: a[1], x1: b[0], y1: b[1] }); if (p.ok && (!best || p.cost < best.cost)) best = { cost: p.cost, a: [...a, ...b] }; }
      if (best && best.cost < this.cash * 0.7 && this.ex('road', ...best.a)) { done++; this.wires(c); this.pipes(c); this.note.push(`strada ritrovata ${this.s.year}`); }
    }
  }
  /** Once a year, one thing among those the window of the present suggests, when the books allow it. */
  today(net, inc) {
    const { g } = this, s = this.s, st = s.modern, pop = s.population, room = net - inc * 0.05, over = st.carbon.perHead > st.carbon.target && s.year >= 2025, ev = st.evShare > 0.08, law = (id, when) => when && !s.ordinances[id] && ORDINANCES.find(o => o.id === id).year <= s.year && (ORDINANCES.find(o => o.id === id).cost || 0) * pop / 1000 < room && g.setOrdinance(id, true);
    for (const [id, when] of [['m_exchange', st.fibreCover < 0.75], ['m_charge', ev && st.chargeCover < 0.6], ['m_mast', st.mobileCover < 0.7], ['m_heat', over && st.warmed < 0.6], ['m_locker', st.parcels.lockers < 0.4 && s.year > 2020], ['m_startup', s.demand.C > 0 && !this.count('m_startup')]]) { const d = BUILDINGS[id]; if (when && s.year >= d.year && d.upkeep < room && this.cash > d.cost + 1500 && (s.power.capacity - s.power.demand) > -Math.min(0, d.power) * 2 && this.serve(id, 1200)) return; }
    law('scudo_rete', st.fibreCover > 0.3) || law('conto_carbonio', over && s.demand.I > 0) || law('ricarica_notte', ev && st.grid.short > 0) || law('viali_ombra', st.heatMean > 0.03) || law('addio_caldaie', over) || law('bonus_spina', over);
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
    if (P.unserved > 1 && P.capacity > P.demand) { let k = 0; for (const b of w.buildings.values()) if (!b.powered && !b.abandoned && BUILDINGS[b.type]?.power < 0 && !BUILDINGS[b.type].grow && k++ < 5) wireTo(this.g, b, 30); }   // a single place left out: a great work, a mast
    if (P.unserved > 3 && P.capacity > P.demand * 0.9) for (const b of w.buildings.values()) if (/^pp_/.test(b.type)) { const c = this.town.filter(q => q.kind !== 'B').sort((p, q) => Math.hypot(p.X - b.x, p.Y - b.y) - Math.hypot(q.X - b.x, q.Y - b.y))[0]; if (c) this.ex('wire', Math.min(b.x + b.w, n - 1), b.y, c.X + 3, c.Y + 3); } // a plant cut off from town
  }
  /** The town picks the work that answers what it lacks most, then finds it a place. */
  honours() {
    const { g, w } = this, s = this.s, hx = Math.round(this.home.a * L) + 3, hy = Math.round(this.home.b * L) + 3;
    for (const p of [...s.honours.proposals]) { const c = p.options.find(q => this.o.taste?.includes(q)) || p.options[0]; g.chooseHonour(p.id, c); this.note.push(`lode ${p.quality}${p.level} ${s.year}: ${c}`); }
    for (const u of s.unlocked) if (BUILDINGS[u]?.honour && !this.count(u) && (this.tried ??= {})[u] !== s.year) { this.tried[u] = s.year; const at = BUILDINGS[u].terrain ? placeNear(g, u, hx, hy, this.span, { access: false }) : this.serve(u, 100) || placeNear(g, u, hx, hy, 30, { access: false }); if (at) { wireTo(g, at, 40); this.join(at); } }
  }
  /** One great work at a time: a site, a street, current and water; the pace follows the till. */
  grand(net) {
    const { g } = this, s = this.s, list = g.sim.works.list(), open = list.filter(q => q.done < 4);
    for (const q of open) { if (q.key === 'scelta') { g.chooseWork(q.id, this.o.choice || (s.unemployment > 6 ? 'a' : 'b')); this.note.push(`${q.id} scelta ${s.year}`); } const pace = this.cash > 3500 || net > 2500 ? 2 : this.cash > 900 ? 1 : 0; if (q.pace !== pace) g.setWorkPace(q.id, pace); if (q.key === 'strada' && this.cash > 800) this.reach(q.b.x, q.b.y, q.b.w, q.b.h); }
    if (open.length || s.population < 6000 || !(this.cash > 7000 && net > 1500 || this.cash > 15000) || s.power.unserved > 3) return;
    for (const id of Array.isArray(this.o.works) ? this.o.works : ['gw_laguna', 'gw_gradoni', 'gw_deriva', 'gw_saline']) {
      if (list.some(q => q.id === id) || g.toolLock('b_' + id) || (this.sites ??= {})[id] === s.year) continue; this.sites[id] = s.year;
      const at = placeNear(g, id, Math.round(this.home.a * L) + 3, Math.round(this.home.b * L) + 3, this.span, { access: false }); if (!at) continue;
      this.reach(at.x, at.y, at.w, at.h); this.join(at); this.note.push(`${id} ${s.year}`); if (!g.sim.hasRoad(g.world.buildingAt(at.x, at.y))) { this.ex('bulldoze', at.x, at.y); this.note.push(id + ' senza strada'); continue; } return;
    }
  }
  /** Outside the scenarios the mayor also does what any person would: nobody leaves half a town in the dark, or among rubbish, with the till full. What a long game measures is then the city, not this script. */
  get minds() { return !this.s.scenario && !this.s.sandbox && !this.o.reckless; }
  /** Somebody is in the dark though there is current enough: parts of the town that hang on no plant, or on one too small. The shortest line from each of them, the largest first, to the net with most plants. `repair` looks only for the largest net, which may well be the dark one. */
  relink() {
    const { g, w, n } = this, P = this.s.power; if (P.unserved < 1 || P.capacity < P.demand * 0.9 || this.cash < 60) return; const { label, count } = labelPower(w), have = new Float64Array(count + 1), dark = new Float64Array(count + 1);
    for (const b of w.buildings.values()) { const d = BUILDINGS[b.type], k = label[b.y * n + b.x]; if (b.abandoned) continue; if (d?.power > 0) have[k] += b.output ?? d.power; else if (!b.powered) dark[k] += 1 + (b.people || 0); }
    let live = 1; for (let k = 2; k <= count; k++) if (have[k] > have[live]) live = k; if (!have[live]) return; const lone = dark[live] ? k => have[k] : k => dark[k], done = [...dark.keys()].filter(k => k && k !== live && lone(k) > 0).sort((a, b) => lone(b) - lone(a)).slice(0, 3).filter(k => this.line(label, k, live)); if (done.length) g.refreshUtilities();
  }
  /** The shortest wire over dry ground from the net `from` to the net `to`; streets are crossed straight. */
  line(label, from, to, limit = 60) {
    const { w, n } = this, WAYS = [NET.ROAD | NET.TRAM | NET.BIKE, NET.RAIL, NET.HIGHWAY], ANY = WAYS[0] | WAYS[1] | WAYS[2], prev = new Int32Array(n * n).fill(-2), q = []; for (let i = 0; i < n * n; i++) if (label[i] === from) { prev[i] = -1; q.push(i); }
    const open = (x, y, dx, dy) => { const v = w.net[y * n + x]; if (v & (NET.RAMP | NET.BRIDGE | NET.TUNNEL)) return false; const over = WAYS.filter(f => v & f); return !over.length || over.length === 1 && ![[x + dx, y + dy], [x - dx, y - dy]].some(([a, b]) => w.inb(a, b) && w.net[b * n + a] & over[0]); };
    for (let h = 0; h < q.length; h++) {
      const i = q[h], x = i % n, y = (i / n) | 0; if (label[i] === to) { const path = []; for (let j = prev[i]; j >= 0 && prev[j] !== -1; j = prev[j]) path.push([j % n, (j / n) | 0]); if (!path.length || path.length > limit) return false; return (path.length === 1 ? this.g.exec({ tool: 'wire', x0: path[0][0], y0: path[0][1] }) : this.g.exec({ tool: 'wire', points: path })).ok; }
      for (const [dx, dy] of DIRS) { const X = x + dx, Y = y + dy, j = Y * n + X; if (!w.inb(X, Y) || prev[j] !== -2 || w.water[j] || w.hazard[j] || !open(X, Y, dx, dy) || w.net[i] & ANY && prev[i] >= 0 && j - i !== i - prev[i]) continue; prev[j] = i; q.push(j); }
    } return false;
  }
  /** No land left and people asking for homes: the empty ground between the services becomes homes, the emptiest blocks first; two blocks stay free for what the town will need. Without this the number of homes at the end was that of the blocks not yet given to services when the land ran out: chance, not the city. */
  infill(keep) {
    const s = this.s, { w, n } = this; if (s.demand.R < 0.45 || this.g.sim.freeLots.R > 12 || this.cash < keep + 900 || this.frontier().length > 2) return; const free = (x, y) => { const i = y * n + x; return (!w.bld[i] || this.squat(x, y)) && !w.zone[i] && !w.water[i] && !w.hazard[i] && !w.net[i]; };
    const room = this.town.filter(c => c.kind === 'S').map(c => { const l = []; for (let y = c.Y + 1; y < c.Y + L; y++) for (let x = c.X + 1; x < c.X + L; x++) if (free(x, y)) l.push([x, y]); return { c, l }; }).filter(q => q.l.length >= 4).sort((p, q) => q.l.length - p.l.length || this.dist(p.c) - this.dist(q.c)); if (room.length < 3) return;
    const { c, l } = room[2]; for (const [x, y] of l) { this.clear(x, y, x, y); this.ex('z_rh', x, y, x, y); } this.pipes(c); this.note.push(`case tra i servizi ${s.year}`);
  }
  /** Where the rubbish goes: a dump in time, before the last one closes. In a block if there is one, otherwise on open ground out of town with a street to it; with no ground at all the oldest full dump is cleared and begins again. */
  dumps() {
    const { g, w } = this, s = this.s, W = s.waste, y = s.year; if (s.population < 900 || !this.settled) return; let going = 0, full = null; for (const b of w.buildings.values()) if (b.type === 'g_landfill' && (b.fill || 0) > 0.88) { going += BUILDINGS.g_landfill.waste; if (!full || b.fill > full.fill) full = b; }
    if (W.capacity - going > W.produced * 1.08 && W.uncollected < 3) return; const ids = y >= 1973 && this.cash > 3500 ? ['g_recycle', 'g_landfill'] : ['g_landfill']; if (this.wasted === s.year * 12 + s.month >> 1) return; this.wasted = s.year * 12 + s.month >> 1;
    for (const id of ids) if (this.far(id, 300)) return; const hx = Math.round((this.home.a + this.side[0] * 3) * L) + 3, hy = Math.round((this.home.b + this.side[1] * 3) * L) + 3;
    for (const id of ids) { const d = BUILDINGS[id]; if (this.cash < d.cost + 500) continue; const at = placeNear(g, id, hx, hy, Math.min(this.span, 60), { access: false }); if (!at) continue; this.reach(at.x, at.y, d.w, d.h); if (g.sim.hasRoad(w.buildingAt(at.x, at.y))) { this.note.push(`${id} fuori città ${y}`); return; } this.ex('bulldoze', at.x, at.y); }
    if (full && this.cash > 800) { const { x, y: Y } = full; if (this.ex('bulldoze', x, Y) && this.ex('b_g_landfill', x, Y)) this.note.push(`discarica rifatta ${y}`); }
  }
  clearRubble(c) { const { w, n } = this; for (let y = c.Y; y <= c.Y + L; y++) for (let x = c.X; x <= c.X + L; x++) if (w.hazard[y * n + x] === HAZ.RUBBLE) this.ex('bulldoze', x, y); }
  // Streets out of town on each side, cheapest first.
  links(pop) {
    const s = this.s, open = s.neighbors.map((q, k) => k).filter(k => !s.neighbors[k].links.road), have = 4 - open.length; if (!open.length || pop < [1200, 4000, 9000, 15000][have] || s.month % 2) return;
    let best = null; for (const c of this.town) for (const k of open) { const [x1, y1] = [[c.X, this.w.y0], [this.w.x1 - 1, c.Y], [c.X, this.w.y1 - 1], [this.w.x0, c.Y]][k], p = this.g.preview({ tool: 'road', x0: c.X, y0: c.Y, x1, y1 }); if (p.ok && p.cost && (!best || p.cost < best.cost)) best = { cost: p.cost, a: [c.X, c.Y, x1, y1] }; }
    if (best && best.cost < this.cash * 0.6) this.ex('road', ...best.a);
  }
  // Airport: a rectangle of flat land that touches the town, levelled if needed.
  field(wide) {
    const { g, w, n } = this; let best = null, bs = 1e9;
    for (const [W, H] of [[14, 6], [6, 14], [12, 5], [5, 12], [10, 4], [4, 10]].filter(q => q[0] * q[1] * 250 + 2500 < this.cash)) for (let y = w.y0 + 1; y + H < w.y1; y++) for (let x = w.x0 + 1; x + W < w.x1; x++) {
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

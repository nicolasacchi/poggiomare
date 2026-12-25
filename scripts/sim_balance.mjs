// Headless player used to tune the simulation. It only uses public commands, spends only what it has, and logs yearly figures.
// usage: node scripts/sim_balance.mjs [years=25] [year,year,..] [difficulty,..] [mode: good|nopower|noroads|nowater|hightax|noservices] [size] [seed]
import { Game } from '../src/core/game.js';
import { BUILDINGS } from '../src/core/catalog.js';
import { NET, MAX_TAX } from '../src/core/constants.js';

const P = 7; // block pitch: one street plus six buildable tiles
export class Bot {
  constructor(game, mode = 'good') {
    this.g = game; this.mode = mode; this.n = game.world.size; this.cells = new Map(); this.sites = []; this.fail = {}; this.pick();
  }
  get s() { return this.g.state; }
  ex(tool, x0, y0, x1 = x0, y1 = y0) {
    const r = this.g.exec({ tool, x0, y0, x1, y1 }); if (!r.ok) this.fail[tool + ':' + r.error] = (this.fail[tool + ':' + r.error] || 0) + 1; return r.ok;
  }
  // Dry, gentle blocks ranked by distance from the best starting point.
  pick() {
    const w = this.g.world, m = Math.floor((this.n - 1) / P), good = new Map();
    for (let cy = 0; cy < m; cy++) for (let cx = 0; cx < m; cx++) {
      let wet = 0, slope = 0; for (let y = 0; y <= P; y++) for (let x = 0; x <= P; x++) { const X = cx * P + x, Y = cy * P + y; if (w.water[w.idx(X, Y)]) wet++; if (!w.isFlat(X, Y)) slope++; }
      if (wet <= 2 && slope < 46) good.set(cx + ',' + cy, { cx, cy, slope, wet });
    }
    let best = null, bs = -1; for (const c of good.values()) { let k = 0; for (const o of good.values()) { const d = Math.abs(o.cx - c.cx) + Math.abs(o.cy - c.cy); if (d < 5) k += (1 - o.slope / 40) / (1 + d * 0.3); } if (k > bs) { bs = k; best = c; } }
    this.good = good; this.home = best; this.order = [];
    // breadth-first so that every new block touches the city
    const seen = new Set([best.cx + ',' + best.cy]), q = [best]; while (q.length) { const c = q.shift(); this.order.push(c); for (const [dx, dy] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) { const k = (c.cx + dx) + ',' + (c.cy + dy); if (good.has(k) && !seen.has(k)) { seen.add(k); q.push(good.get(k)); } } }
  }
  cost(n) { return n * (this.s.sandbox ? 0 : 1); }
  // Opens a block: streets around, pipes under them, wires across to neighbours, then zoning (or nothing for services).
  open(kind, choose) {
    const free = this.order.filter(c => !this.cells.has(c.cx + ',' + c.cy)); if (!free.length || (free.length <= 6 && kind !== 'Sx')) return null;
    const near = free.filter(c => !this.cells.size || [[1, 0], [0, 1], [-1, 0], [0, -1]].some(([dx, dy]) => this.cells.has((c.cx + dx) + ',' + (c.cy + dy)))); if (!near.length) return null;
    near.sort((a, b) => choose(a) - choose(b)); const c = near[0], x = c.cx * P, y = c.cy * P;
    if (this.mode !== 'noroads') { this.ex('road', x, y, x + P, y); this.ex('road', x, y + P, x + P, y + P); this.ex('road', x, y, x, y + P); this.ex('road', x + P, y, x + P, y + P); }
    if (this.mode !== 'nowater') { this.ex('pipe', x, y, x + P, y); this.ex('pipe', x, y, x, y + P); }
    const z = { R: 'z_rl', RH: 'z_rh', C: 'z_cl', CH: 'z_ch', I: 'z_il', IH: 'z_ih' }[kind]; if (z) this.ex(z, x + 1, y + 1, x + P - 1, y + P - 1);
    else this.ex('wire', x + 1, y + 3, x + P - 1, y + 3), this.ex('wire', x + 3, y + 1, x + 3, y + P - 1);
    this.cells.set(c.cx + ',' + c.cy, { ...c, kind });
    this.connect(c);
    return c;
  }
  // Brings current across the streets around a block, checking that each crossing really exists.
  connect(c) {
    const w = this.g.world, x = c.cx * P, y = c.cy * P, live = i => w.bld[i] || w.zone[i] || w.net[i] & NET.WIRE;
    for (const [dx, dy] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
      if (!this.cells.has((c.cx + dx) + ',' + (c.cy + dy))) continue;
      const at = k => dx ? [dx > 0 ? x + P : x, y + k] : [x + k, dy > 0 ? y + P : y], a = dx ? 1 : 0, b = dy ? 1 : 0, joined = k => { const [X, Y] = at(k); return w.net[w.idx(X, Y)] & NET.WIRE && live(w.idx(X - a, Y - b)) && live(w.idx(X + a, Y + b)); };
      if ([1, 2, 3, 4, 5, 6].some(joined)) continue;
      for (const k of [3, 4, 2, 5, 1, 6]) { const [X, Y] = at(k); this.ex('wire', X - a, Y - b, X + a, Y + b) || this.ex('wire', X, Y); if (joined(k)) break; }
    }
  }
  dist(c) { return Math.hypot(c.cx - this.home.cx, c.cy - this.home.cy); }
  // Homes and industry pull towards opposite sides.
  east(c) { return (c.cx - this.home.cx) + (c.cy - this.home.cy) * 0.3; }
  zone(kind) {
    const k = kind[0]; return this.open(kind, c => { let v = this.dist(c); if (k === 'I') v -= this.east(c) * 0.9; else if (k === 'R') v += Math.max(0, this.east(c)) * 0.7; else v += Math.abs(this.east(c)) * 0.3; return v; });
  }
  // Puts a building in a service block, opening one if needed.
  put(id, dirty = false) {
    const d = BUILDINGS[id]; if (!this.s.sandbox && this.s.funds < d.cost + 150) return false;
    const kind = 'S' + (dirty ? 'x' : ''), n = this.n;
    const tryCells = () => { for (const c of this.cells.values()) if (c.kind === kind) for (let sy = 1; sy + d.h <= P; sy++) for (let sx = 1; sx + d.w <= P; sx++) {
      const x = c.cx * P + sx, y = c.cy * P + sy; let free = true; for (let b = y; b < y + d.h && free; b++) for (let a = x; a < x + d.w; a++) if (this.g.world.bld[b * n + a]) { free = false; break; } if (free && this.ex('b_' + id, x, y)) return [x, y]; } return false; };
    let r = tryCells(); if (r) return r;
    if (this.s.funds < d.cost + 400 && !this.s.sandbox) return false;
    if (!this.open(kind, c => this.dist(c) - (dirty ? this.east(c) * 1.6 : 0))) return false;
    r = tryCells(); if (r && !this.g.world.bld[this.g.world.idx(r[0], r[1])]) return false; return r;
  }
  count(id) { let k = 0; for (const b of this.g.world.buildings.values()) if (b.type === id && !b.abandoned) k++; return k; }
  start() {
    this.zone('R'); this.power(); this.zone('I'); this.zone('R'); if (this.s.funds > 5000) this.zone('C');
    this.water();
  }
  power() {
    if (this.mode === 'nopower') return; const y = this.s.year, f = this.s.sandbox ? 1e9 : this.s.funds, need = this.s.power.demand;
    const list = ['pp_fusion', 'pp_nuclear', 'pp_deep', 'pp_gas', 'pp_coal', 'pp_oil'].filter(p => { const d = BUILDINGS[p]; return d.year <= y && f > d.cost * (d.cost > 10000 ? 1.4 : 1.15) + 200 && (d.cost < 10000 || need > d.power * 0.4) && !(p === 'pp_deep' && need < 100); });
    for (const p of list) if (this.put(p, true)) return true; return false;
  }
  water() {
    if (this.mode === 'nowater') return; const w = this.g.world; let best = null, bd = 1e9;
    for (const c of this.cells.values()) for (let y = c.cy * P - 6; y < c.cy * P + 13; y++) for (let x = c.cx * P - 6; x < c.cx * P + 13; x++) {
      if (!w.inb(x, y) || w.water[w.idx(x, y)] || w.bld[w.idx(x, y)] || w.net[w.idx(x, y)] || w.zone[w.idx(x, y)]) continue; let f = 0; for (const [dx, dy] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) if (w.inb(x + dx, y + dy) && w.water[w.idx(x + dx, y + dy)] === 2) f++;
      if (f < 1) continue; const cx = Math.max(c.cx * P, Math.min(x, c.cx * P + P)), cy = Math.max(c.cy * P, Math.min(y, c.cy * P + P)), d = Math.abs(x - cx) + Math.abs(y - cy) - f; if (d < bd) { bd = d; best = [x, y, cx, cy]; }
    }
    if (best) { const [x, y, cx, cy] = best; if (this.ex('b_w_pump', x, y)) { this.ex('pipe', x, y, cx, cy); for (const [dx, dy] of [[Math.sign(cx - x), 0], [0, Math.sign(cy - y)], [1, 0], [-1, 0], [0, 1], [0, -1]]) if ((dx || dy) && w.inb(x + dx, y + dy) && !w.water[w.idx(x + dx, y + dy)] && !w.bld[w.idx(x + dx, y + dy)] && this.ex('wire', x + dx, y + dy, cx, cy)) break; const ix = Math.floor(cx / P) * P + 3, iy = Math.floor(cy / P) * P + 3; this.ex('wire', cx, cy, ix, iy); this.g.refreshUtilities(); if (w.powered[w.idx(x, y)]) return; this.ex('bulldoze', x, y); } }
    const at = this.put('w_pump'); if (at) { this.g.refreshUtilities(); const i = w.idx(...at); if (!w.powered[i]) this.ex('bulldoze', ...at); }
  }
  month() {
    const s = this.s, g = this.g, sim = g.sim, inc = sim.lastIncome, exp = sim.lastExpense, net = inc - exp, year = s.year, pop = s.population, free = sim.freeLots, D = s.demand;
    for (const o of [...s.offers]) g.answerOffer(o.id, ['deal', 'film', 'regatta', 'forest'].includes(o.kind) && (o.kind !== 'deal' || o.data.dir === 'sell' ? o.kind !== 'deal' : s.funds > o.data.price));
    if (this.mode === 'hightax') { if (s.taxes.R !== MAX_TAX) for (const k of ['R', 'C', 'I']) g.setTax(k, MAX_TAX); }
    else if (s.month % 6 === 0) { const t = net < 0 ? Math.min(13, s.taxes.R + 1) : net > inc * 0.25 && s.funds > inc ? Math.max(8, s.taxes.R - 0.5) : s.taxes.R; if (t !== s.taxes.R) for (const k of ['R', 'C', 'I']) g.setTax(k, t); }
    let cash = s.sandbox ? 1e9 : s.funds; const spare = () => (cash = s.sandbox ? 1e9 : s.funds);
    if (s.power.demand > s.power.capacity * 0.85 || s.power.unserved > 2 && s.power.demand > s.power.capacity) { if (!this.power() && cash < 4500 && s.power.unserved > 3 && s.loanLimit >= 4500) { const r = g.takeLoan(4500); if (r.ok) this.put('pp_coal', true) || this.power(); } else if (cash < 2600 && s.power.unserved > 6 && s.loanLimit >= 2500 && year >= 1950) { if (g.takeLoan(2500).ok) this.power(); } }
    if (s.water.demand > s.water.supply * 0.85 && pop > 80 && spare() > 700) for (let k = 0; k < 1 + pop / 6000; k++) this.water();
    if (pop > 1200 && s.waste.uncollected > 3 && spare() > 1300 && this.mode !== 'noservices') this.put(year >= BUILDINGS.g_recycle.year && this.s.funds > 6000 ? 'g_recycle' : 'g_landfill', true);
    if (this.mode !== 'noservices' && pop > 600) {
      const want = { s_fire: pop / 9000, s_police: pop / 8000, s_school: pop / 4300, s_hospital: pop / 8500, p_big: pop / 1500, s_library: pop / 12000, s_college: pop > 6000 ? pop / 14000 : 0, w_treat: year >= 1935 ? pop / 12000 : 0, s_museum: pop > 9000 ? pop / 30000 : 0, p_arena: pop > 12000 ? pop / 45000 : 0, p_zoo: pop > 10000 ? pop / 45000 : 0, t_bus: year >= 1920 && pop > 4000 ? pop / 7000 : 0, s_prison: pop > 25000 ? 1 : 0 };
      let built = 0; for (const id of Object.keys(want).sort((a, b) => BUILDINGS[a].upkeep / 1 - BUILDINGS[b].upkeep)) { if (built > 1) break; const lack = Math.min(40, Math.ceil(want[id] - 0.35)) - this.count(id); if (lack > 0 && spare() > BUILDINGS[id].cost + 900 && net > -200 + BUILDINGS[id].upkeep * 0.6) { this.put(id); built++; } }
    }
    if (s.month % 2 === 0 && this.mode !== 'nopower') for (const c of this.cells.values()) { let off = 0; for (let k = 1; k < P; k++) { const i = g.world.idx(c.cx * P + k, c.cy * P + k); if ((g.world.bld[i] || g.world.zone[i]) && !g.world.powered[i]) off++; } if (off > 1) this.connect(c); }
    if (pop > 1200 && !this.linked && spare() > 2500) this.linkOut();
    for (const u of s.unlocked) if (BUILDINGS[u]?.cost === 0 && !this.count(u)) this.put(u);
    const dense = pop > 2500, cap = { R: dense ? 'RH' : 'R', C: dense ? 'CH' : 'C', I: 'I' }, lim = 8 + pop / 900;
    const keep = (s.difficulty === 'hard' ? 500 : 1200) + Math.max(0, exp - inc) * 1.2;
    for (const k of ['R', 'C', 'I'].sort((a, b) => D[b] - D[a])) for (let t = 0; t < 1 + pop / 9000; t++) if (D[k] > 0.22 && free[k] < lim * (t + 1) && spare() > keep) { if (!this.zone(cap[k])) break; free[k] += 36; }
    // when land runs out, rebuild low blocks as high density, a block at a time
    if (dense && s.month % 4 === 3 && this.order.length - this.cells.size <= 7 && spare() > 5000) { const k = D.R > D.C ? 'R' : 'C', c = [...this.cells.values()].find(q => q.kind === k); if (c && D[k] > 0.15) { const x = c.cx * P, y = c.cy * P; this.ex('bulldoze', x + 1, y + 1, x + 6, y + 6); this.ex('dezone', x + 1, y + 1, x + 6, y + 6); this.ex(c.kind === 'R' ? 'z_rh' : 'z_ch', x + 1, y + 1, x + 6, y + 6); c.kind += 'H'; } }
  }
  linkOut() {
    let best = null; for (const c of this.cells.values()) { const x = c.cx * P, y = c.cy * P; for (const [d, a] of [[y, [x, y, x, 0]], [x, [x, y, 0, y]], [this.n - 1 - x, [x, y, this.n - 1, y]], [this.n - 1 - y, [x, y, x, this.n - 1]]]) { const p = this.g.preview({ tool: 'road', x0: a[0], y0: a[1], x1: a[2], y1: a[3] }); if (p.ok && (!best || p.cost < best[0])) best = [p.cost, a]; } }
    if (best && best[0] < this.s.funds * 0.5) this.linked = this.ex('road', ...best[1]);
  }
}
export function play({ years = 25, year = 1950, difficulty = 'normal', mode = 'good', size = 'large', seed = 11, log = true, disasters = false, terrain = { hills: 0.3, water: 0.3, trees: 0.4 } } = {}) {
  const game = Game.create({ seed, size, year, difficulty, terrain, sandbox: false }); game.state.settings.disasters = disasters;
  const bot = new Bot(game, mode); bot.start(); const marks = {};
  for (let m = 0; m < years * 12 && !game.state.over; m++) {
    game.runDays(30); bot.month(); const s = game.state, sim = game.sim;
    if (m % 12 === 11) { marks[(m + 1) / 12] = s.population; if (log) { const T = s.transport, A = s.averages, f = v => Math.round(v); console.log(`${String((m + 1) / 12).padStart(3)}a pop ${String(s.population).padStart(6)} jobs C${s.jobs.C} I${s.jobs.I} S${s.jobs.S} dem ${[s.demand.R, s.demand.C, s.demand.I].map(v => v.toFixed(2)).join('/')} u${f(s.unemployment)} | ƒ${f(s.funds)} +${f(sim.lastIncome)}-${f(sim.lastExpense)} tax${s.taxes.R} app${f(s.approval)} | P${f(s.power.demand)}/${f(s.power.capacity)}(${f(s.power.unserved)}) W${f(s.water.demand)}/${f(s.water.supply)}(${f(s.water.unserved)}) G${f(s.waste.produced)}/${f(s.waste.capacity)} | fail${T.failed.toFixed(2)} com${f(T.avgCommute)} cong${T.congestion.toFixed(2)} pol${f(A.pollution)} val${f(A.value)} cri${f(A.crime)} edu${f(A.education)} hea${f(A.health)} eq${f(s.eq)} LE${f(s.lifeExpectancy)} ab${(sim.abandonRate * 100).toFixed(0)}% free${Object.values(sim.freeLots)} ${s.poll.issues.slice(0, 3).map(i => i.id)}`); } }
  }
  return { game, bot, marks };
}
if (process.argv[1]?.endsWith('sim_balance.mjs')) {
  const [, , y = 25, ys = '1950', ds = 'normal', mode = 'good', size = 'large', seed = 11] = process.argv;
  for (const yr of ys.split(',')) for (const d of ds.split(',')) { console.log(`\n== ${yr} ${d} ${mode} ${size} #${seed}`); const t = Date.now(), { game, bot } = play({ years: +y, year: +yr, difficulty: d, mode, size, seed }); console.log(`   ${Date.now() - t} ms, blocchi ${bot.cells.size}/${bot.order.length}, stato ${game.state.over ? 'FINITA' : 'ok'}, blame ${JSON.stringify(game.sim.blame)}`); if (process.env.VERBOSE) console.log(bot.fail); }
}

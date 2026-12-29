// Throwaway prototype of system E (docs/vita/E-usura.md): the monthly and daily step of wear, fed by the real town. Not product code.
import { SimRng, hashSeed, clamp, clamp01, curve } from '../src/core/sim/util.js';
import { NET, UNDER, WATER } from '../src/core/constants.js';
import { TOOL_PRICE as P, LINE_KEEP as K, BRIDGE } from '../src/core/model.js';
import { defOf } from '../src/core/sim/shared.js';
import { spanAt } from '../src/core/networks.js';

export const CELL = 16, KINDS = ['strade', 'tubi', 'fogne', 'binari', 'edifici'];
export const LIFE = [24, 62, 72, 32, 46];                                       // years from new to nothing at ordinary care and average load
export const FRESH = 95;
export const POLICY = { rimanda: { pay: 0, floor: 25, rush: 1.22, care: -.45 }, normale: { pay: 1, floor: 52, rush: 1, care: 0 }, prevenire: { pay: 1.12, floor: 72, rush: .86, care: .6 } };
export const DRAIN = 4;                                                          // florins of sewer for a tile of pipe
export const dear = c => .8 + 1.5 * ((100 - c) / 100) ** 2;                     // price of a point of condition, times value/100
/** Not every square is called on the same day: its own threshold is up to 9 points away. */
const spread = (k, j) => (hashSeed(k + ':' + j) % 19) - 9;
const MONTHS = [2, 3, 4, 2, 3];

/** One pass over the worked area: what each square owns. */
export function survey(g) {
  const w = g.world, n = w.size, A = g.sim.area, cells = new Map(), spans = []; const seen = new Set();
  const cell = (x, y) => { const k = Math.floor((x - w.ox) / CELL) + '_' + Math.floor((y - w.oy) / CELL); let c = cells.get(k); if (!c) cells.set(k, c = { k, v: [0, 0, 0, 0, 0], roads: 0, load: 0, cross: 0, hot: 0, paved: 0, land: 0, sea: 0, low: 0, people: 0, yard: 0, jobs: 0, basin: 0 }); return c; };
  for (let y = A.y0; y < A.y1; y++) for (let x = A.x0; x < A.x1; x++) {
    const i = y * n + x, v = w.net[i], u = w.under[i], c = cell(x, y); if (w.water[i] === WATER.SEA) { c.sea++; continue; } if (w.water[i] && !v) continue; c.land++;
    if (v & (NET.ROAD | NET.HIGHWAY) || w.bld[i]) c.paved++;
    if (v & (NET.BRIDGE | NET.TUNNEL)) { if (v & ~(NET.WIRE | NET.BRIDGE | NET.TUNNEL)) { const s = spanAt(w, x, y); if (s && !seen.has(s.tiles[0])) { seen.add(s.tiles[0]); const m = s.flag === NET.TUNNEL ? 0 : BRIDGE; spans.push({ at: s.tiles[0], len: s.tiles.length, tunnel: !m, v: s.tiles.length * (m ? ((v & NET.HIGHWAY ? P.highway : 0) + (v & NET.ROAD ? P.road : 0) + (v & NET.RAIL ? P.rail : 0) + (v & NET.TRAM ? P.tram : 0)) * m : P.tunnel), load: Math.max(...s.tiles.map(t => w.traffic[t])) / 255, sea: s.tiles.some(t => w.water[t] === WATER.SEA) }); } } continue; }
    if (v & NET.ROAD) { c.v[0] += P.road; c.roads++; c.load += w.traffic[i]; let k = 0; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (w.inb(x + a, y + b) && w.net[(y + b) * n + x + a] & NET.ROAD) k++; if (k > 2) c.cross++; c.hot += w.traffic[i] / 255 * (k > 2 ? 2.5 : 1); if (w.minH(x, y) - w.seaLevel <= 1.5) c.low++; }
    if (v & (NET.HIGHWAY | NET.RAMP)) { c.v[0] += P.highway; c.roads++; c.load += w.traffic[i]; } if (v & NET.BIKE) c.v[0] += P.bike; if (v & NET.RAIL) c.v[3] += P.rail; if (v & NET.TRAM) c.v[3] += P.tram; if (u & UNDER.METRO) c.v[3] += P.metro * .35;
    if (u & UNDER.PIPE) { c.v[1] += P.pipe; c.v[2] += DRAIN; }
  }
  for (const b of w.buildings.values()) { const d = defOf(b.type); if (!d || b.abandoned) continue; const c = cell(b.x, b.y); if (d.g) { if (d.sector === 'R') { c.people += b.people || 0; if (d.grow === 'RL') c.yard += b.people || 0; } else c.jobs += b.people || 0; continue; } c.jobs += d.jobs || 0; if (d.cat === 'power' || d.power > 0 || d.id[0] === 'z' || d.id[0] === 'g' && d.id[1] === 'w') continue; c.v[4] += d.cost; }
  for (const [k, c] of cells) if (!c.v.some(v => v > 0)) cells.delete(k);
  return { cells, spans };
}
export class Wear {
  constructor(g, policy = 'normale', opt = {}) { this.g = g; this.rng = new SimRng(hashSeed(g.state.seed + ':usura')); this.policy = policy; this.o = { answer: 'default', ...opt }; this.c = new Map(); this.sp = new Map(); this.purse = 0; this.jobs = []; this.need = 0; this.log = []; this.spent = 0; this.paid = 0; this.floods = 0; this.flooded = 0; this.basins = 0; this.separate = false; this.streak = 0; this.injured = 0; this.lost = 0; this.asked = {}; this.year = []; this.lastFlood = -9999; }
  /** What was there before the switch has the age it can have: lines by the age of the buildings of their square. */
  start(S) { for (const [k, c] of S.cells) this.c.set(k, c.v.map(() => FRESH)); }
  month() {
    const { g } = this, s = g.state, sim = g.sim, S = this.S = this.o.frozen && this.S || survey(g), Q = POLICY[this.policy], fund = s.funding.transport / 100, wet = .9 + .25 * (s.weather.wetness || .4); let need = 0, backlog = 0, value = 0, care = 0; const avg = [0, 0, 0, 0, 0], sum = [0, 0, 0, 0, 0];
    for (const k of this.c.keys()) if (!S.cells.has(k)) this.c.delete(k);
    for (const [k, c] of S.cells) {
      let q = this.c.get(k); if (!q) this.c.set(k, q = [FRESH, FRESH, FRESH, FRESH, FRESH]); q.v ??= c.v.slice(); const salt = 1 + .35 * clamp01(c.sea / 90), tr = c.roads ? c.load / c.roads / 255 : 0;
      for (let j = 0; j < 5; j++) {
        if (!(c.v[j] > 0)) { q[j] = FRESH; q.v[j] = 0; continue; } if (c.v[j] > q.v[j]) q[j] = (q[j] * q.v[j] + 100 * (c.v[j] - q.v[j])) / c.v[j]; q.v[j] = c.v[j];   // what has just been laid is new
        const load = j === 0 ? .55 + 1.6 * tr : 1, lean = j === 0 || j === 3 ? 1 + .6 * Math.max(0, 1 - fund) : 1;
        const rate = 100 / (12 * LIFE[j]) * load * salt * (j ? 1 : wet) * lean * (.6 + .8 * (1 - q[j] / 100)); q[j] = Math.max(0, q[j] - rate * Q.rush);
        need += c.v[j] / 100 * 100 / LIFE[j] * load * salt * .8 * dear(52); if (q[j] < 52) backlog += c.v[j] / 100 * (FRESH - q[j]) * dear(q[j]); avg[j] += q[j] * c.v[j]; sum[j] += c.v[j]; value += c.v[j];
      }
      care += c.v[0] / P.road * K.road + c.v[1] / P.pipe * K.pipe + c.v[4] * .012;
    }
    this.avg = avg.map((v, j) => (sum[j] ? v / sum[j] : null)); this.backlog = backlog; this.need = need; this.value = value;
    // --- bridges and tunnels, one by one
    for (const [at] of this.sp) if (!S.spans.some(q => q.at === at)) this.sp.delete(at);
    for (const q of S.spans) { let p = this.sp.get(q.at); if (!p) this.sp.set(q.at, p = { c: 100, state: '' }); p.c = Math.max(0, p.c - 100 / (12 * 68) * (.7 + .9 * q.load) * (q.sea ? 1.3 : 1) * (.6 + .8 * (1 - p.c / 100)) * Q.rush); need += q.v / 68 * dear(52); p.v = q.v; this.bridge(q, p); }
    this.need = need;
    // --- money: a fund that fills to a year and stops at two
    let all = 0, own = 0; for (let j = 0; j < 5; j++) if (sum[j]) { all += sum[j]; own += this.avg[j] * sum[j]; } const young = .35 + .65 * clamp01((98 - own / Math.max(1, all)) / 18), yearly = need * Q.pay * young, taper = clamp01(3 - this.purse / Math.max(1, yearly)), pay = yearly * taper / 12, extra = care * Q.care / 12; this.purse += pay; this.money = pay + extra; this.paid += pay + extra;
    // --- works
    for (const w of this.jobs) { w.left--; if (!w.left) { const q = this.c.get(w.k); if (q) q[w.j] = Math.max(q[w.j], FRESH); } } this.jobs = this.jobs.filter(w => w.left > 0);
    const room = 2 + Math.ceil(S.cells.size / 5) + (this.policy === 'prevenire' ? 1 : 0), list = []; for (const [k, c] of S.cells) { const q = this.c.get(k); for (let j = 0; j < 5; j++) if (c.v[j] > 0 && q[j] < Q.floor + spread(k, j) && !this.jobs.some(w => w.k === k && w.j === j)) list.push([Q.floor + spread(k, j) - q[j] + (j === 2 ? 4 : 0), k, j, c.v[j] / 100 * (FRESH - q[j]) * dear(q[j]) ]); }
    list.sort((a, b) => b[0] - a[0]); for (const [, k, j, price] of list) { if (this.jobs.length >= room) break; const urgent = this.c.get(k)[j] < 25 && s.funds > 0; if (price > this.purse && !urgent) continue; const own = Math.min(this.purse, price); this.purse -= own; this.paid += price - own; this.now = (this.now || 0) + price - own; this.spent += price; this.jobs.push({ k, j, left: MONTHS[j] }); }
    this.roadworks = this.jobs.filter(w => w.j < 3).length;
    // --- accidents
    const y = s.year, a = curve([[1900, .12], [1930, .4], [1960, .95], [1975, 1.15], [2000, .78], [2030, .4], [2060, .2], [2100, .08]], y); let hurt = 0, worst = 0; for (const [k, c] of S.cells) { const q = this.c.get(k), h = c.hot * a * .45 * (1 + .5 * clamp01((60 - q[0]) / 60)); hurt += h; worst = Math.max(worst, h); } this.hurt = hurt * (this.o.calm ? .72 : 1); this.worst = worst; this.injured += this.hurt / 12;
    // --- kerbs
    const cars = (s.modern?.cars?.total || 0) / Math.max(1, s.population); let tight = 0, ppl = 0, rmax = 0; for (const c of S.cells.values()) { const own = curve([[1950, .05], [1970, .2], [2000, .45], [2050, .6]], y), dem = (c.people - c.yard) * cars * (1 - own) + c.yard * cars * .25 + c.jobs * .12 * Math.min(1, cars * 2), room = Math.max(1, c.roads * 14 - c.cross * 6); const r = dem / room; tight += clamp01((r - 1) / 3) * c.people; ppl += c.people; rmax = Math.max(rmax, r); } this.tight = ppl ? tight / ppl : 0; this.rmax = rmax;
    this.leak = this.avg[1] === null ? 0 : .04 + .34 * clamp01(1 - this.avg[1] / 100) ** 1.4;
    return this.effects();
  }
  bridge(q, p) {
    const s = this.g.state, day = s.totalDays, mend = () => { const price = q.v / 100 * (FRESH - p.c) * dear(p.c) * 1.2; this.paid += price; this.spans = (this.spans || 0) + price; p.c = FRESH; p.state = ''; return price; };
    if (this.policy === 'prevenire' && p.c < 65) { mend(); return; }
    if (this.policy === 'normale' && p.c < 52) { const price = q.v / 100 * (FRESH - p.c) * dear(p.c) * 1.2; if (price <= this.purse) { this.purse -= price; this.spent += price; p.c = FRESH; p.state = ''; return; } }
    if (p.c < 45 && p.state === '') { p.state = 'limit'; p.day = day; this.ask('ponte', day); if (this.o.answer === 'care') mend(); }
    else if (p.state === 'limit' && p.c < 25) { p.state = this.o.answer === 'gamble' ? 'risk' : 'shut'; p.day = day; this.ask('ponte2', day); if (this.o.answer === 'default') { mend(); } }
    else if (p.state === 'risk' && p.c < 14 && day - p.day > 360 && this.rng.chance(1 / 60)) { this.log.push(`${s.year} crolla un ponte di ${q.len}`); this.lost++; p.c = 100; p.state = ''; }
  }
  ask(kind, day) { (this.asked[kind] ??= []).push(this.g.state.year); }
  /** A day of rain: squares whose drains cannot swallow it. */
  day() {
    const { g, S } = this; if (!S) return; const s = g.state, w = s.weather, t = w.type; this.streak = w.rain >= .6 ? this.streak + 1 : 0; if (!(t === 'storm' && this.streak <= 2) && this.streak !== 5) return;
    const heavy = (t === 'storm' ? 1 : .88) * curve([[1950, 1], [2000, 1.04], [2050, 1.12], [2100, 1.18]], s.year) * (.5 - .088 * Math.log(1 - this.rng.next())), autumn = s.month === 9 || s.month === 10 ? .1 : 0; let hit = 0; const wetted = [];
    for (const [k, c] of S.cells) { if (!c.v[2] || c.roads < 8) continue; const q = this.c.get(k)[2], run = heavy * (.46 + .58 * c.paved / Math.max(1, c.land)) * (.85 + .5 * c.low / Math.max(1, c.roads)), cap = (.38 + .72 * q / 100) * (this.separate ? 1.22 : 1) * (1 - (this.policy === 'prevenire' ? .3 : 1) * autumn) * (1 - .4 * clamp01(g.sim.wasteRatio)) + .3 * this.basins; if (run > cap) wetted.push([run - cap, k]); }
    wetted.sort((a, b) => b[0] - a[0]); hit = Math.min(4, wetted.length); if (!hit || s.totalDays - this.lastFlood < 45) return; this.floods++; this.flooded += hit; const again = s.totalDays - this.lastFlood < 1080; this.lastFlood = s.totalDays; (this.fy ??= []).push(s.year);
    if (again && s.totalDays - (this.drainAsk ?? -9999) > 3600 && !(this.separate || this.basins >= 1)) { this.drainAsk = s.totalDays; this.ask('fogne'); if (this.o.answer === 'care') { this.separate = true; const v = [...S.cells.values()].reduce((a, c) => a + c.v[2], 0); this.paid += v * .7; } else if (this.o.answer === 'default') { this.basins = Math.min(1, this.basins + .34); this.paid += 350; } }
  }
  /** What the rest of the town feels. */
  effects() {
    const A = this.avg, low = (j, from) => (A[j] === null ? 0 : clamp01((from - A[j]) / from)), T = this.g.state.transport;
    return { water: this.leak / (1 - this.leak), slow: .45 * low(0, 60), eff: 1 - .3 * low(4, 50), transit: -.25 * low(3, 55), traffic: .1 * this.tight + .012 * Math.min(4, this.roadworks), health: -.02 * clamp01(this.hurt / Math.max(1, this.g.state.population) * 1000 / 4), worry: Math.min(.45, .5 * low(0, 55) + .25 * low(4, 45) + .15 * low(1, 45)) };
  }
}

// THROWAWAY prototype of system I (docs/vita/I-campagna.md): fields, fishing, feasts, team and great events, laid over a real running game without touching src/.
// It reads the real world and state every month and pushes its effects through places that already exist (modern.fx, bookYear, worries, goodwill, boosts), so ranges are measured with feedback.
import { NET, WATER, HAZ, DIFFICULTY } from '../src/core/constants.js';
import { hash2 } from '../src/core/rng.js';
import { clamp, clamp01, curve, SimRng, hashSeed } from '../src/core/sim/util.js';

// 0: the feasts of the default fund are a gift on top of today's game; 1: they are what today's game takes for granted, more pleases and less is missed; 2: the same for visitors
const NEUTRAL = +(process.env.NEUTRAL ?? 1);
export const HA = .16, DAYS = 100;                                   // hectares of a tile, days of work of a florin
// days: work for a hectare a year (1950); t: tonnes a hectare (1950); head: tonnes a person eats of it in a year; dry: wetness at which nothing grows / everything does; thirst: m3 a hectare a year when it is irrigated
// plant: days to plant a hectare; bears: years before a full crop; harvest: month; grows: months that count
export const CROPS = [null,
  { id: 'grano', days: 45, t: 1.6, head: .14, food: 'pane', dry: [.30, .46], thirst: 800, plant: 0, bears: 0, harvest: 5, grows: [10, 11, 0, 1, 2, 3, 4], modern: [[1900, .6], [1950, 1], [2000, 2.8], [2100, 3.2]] },
  { id: 'orto', days: 420, t: 20, head: .25, food: 'orto', dry: [.38, .62], thirst: 4500, plant: 60, bears: 0, harvest: 8, grows: [2, 3, 4, 5, 6, 7], modern: [[1900, .75], [1950, 1], [2000, 1.6], [2100, 1.9]] },
  { id: 'vigna', days: 160, t: 6, head: 0, food: null, dry: [.28, .43], thirst: 1200, plant: 900, bears: 4, harvest: 8, grows: [3, 4, 5, 6, 7], modern: [[1900, .8], [1950, 1], [2000, 1.3], [2100, 1.4]] },
  { id: 'ulivi', days: 70, t: .45, head: .012, food: 'olio', dry: [.25, .40], thirst: 700, plant: 500, bears: 9, harvest: 10, grows: [4, 5, 6, 7, 8, 9], modern: [[1900, .8], [1950, 1], [2000, 1.5], [2100, 1.7]] },
  { id: 'agrumi', days: 230, t: 18, head: .25, food: 'orto', dry: [.36, .56], thirst: 4000, plant: 1100, bears: 6, harvest: 0, grows: [4, 5, 6, 7, 8, 9, 10], modern: [[1900, .75], [1950, 1], [2000, 1.6], [2100, 1.8]] },
  { id: 'serra', days: 1400, t: 90, head: .25, food: 'orto', dry: [.05, .20], thirst: 6000, plant: 11000, bears: 0, harvest: 3, grows: [10, 11, 0, 1, 2], modern: [[1950, 1], [2000, 1.6], [2100, 2.6]] },
  { id: 'pascolo', days: 18, t: 1.2, head: .2, food: 'latte', dry: [.33, .50], thirst: 0, plant: 0, bears: 0, harvest: 4, grows: [9, 10, 11, 0, 1, 2, 3], modern: [[1900, .8], [1950, 1], [2000, 1.5], [2100, 1.6]] },
];
export const FALLOW = 8, BASKET = { pane: .25, orto: .35, olio: .12, latte: .13, pesce: .15 };
export const worth = c => HA * CROPS[c].days / DAYS * 1.6;           // florins a year of one tile, full crop
const AGE = [0, 4, 10, 25, 50, 90], NEED = [.05, .03, .02, .04, .08, .13, .17, .16, .12, .08, .06, .06]; // share of the irrigation of a year asked in each month
const era = {
  worked: y => curve([[1900, .92], [1950, .86], [1985, .6], [2020, .55], [2100, .7]], y),
  boat: y => curve([[1900, .55], [1950, .85], [1975, 1.25], [2000, 1.6], [2100, 1.6]], y),
  catchT: y => curve([[1900, 5], [1950, 12], [1990, 20], [2100, 22]], y),
  stays: y => curve([[1974, 0], [1995, .06], [2030, .16], [2100, .2]], y),
};
const inSeason = m => m >= 8 || m <= 4, ROUNDS = [2, 1, 2, 2, 1, 0, 0, 0, 2, 2, 1, 1];   // fourteen from September to May
const EVENTS = [['regata', s => s.sea * .6 + s.marina * .4, 1], ['mestieri', s => s.work * .6 + s.arena * .4, 1.1], ['giochi', s => s.arena * .7 + s.transit * .3, 1.5], ['musica', s => s.fair * .5 + s.life * .5, .8], ['gusto', s => s.table * .6 + s.fair * .4, .7], ['luce', s => s.culture * .6 + s.value * .4, .9]];

export class Life {
  /** who: 'careful' | 'average' | 'ignore'; parts can be switched off to measure them one by one */
  constructor(game, who, { on = true } = {}) {
    this.g = game; this.sim = game.sim; this.s = game.state; this.w = game.world; this.who = who; this.on = on; this.rng = new SimRng(hashSeed(game.state.seed + ':campagna'));
    this.farm = new Uint8Array(this.w.size ** 2); this.cost = 0; this.months = 0; this.ms = 0; this.maxMs = 0; this.log = []; this.asked = []; this.desk = null; this.last = {}; this.lastAsk = -9999;
    this.c = { land: 'open', water: 1, stays: true, vigour: .6, wet: {}, wetN: {}, yield: {}, stock: .8, boats: 4, restUntil: 0, blight: null, lost: [], peak: 0, treat: 0 };
    this.v = { feasts: 100, team: 60, crowd: 0, novelty: 1, div: 1, table: null, played: 0, titles: 0, ups: 0, downs: 0, event: null, eventEnd: -9999, glow: 0, places: 0 };
    this.f = {}; this.sum = { spent: 0, earned: 0 }; this.extra = { inc: 0, exp: 0 }; this.good = 0; this.hook();
  }
  hook() {
    const M = this.sim.modern, my = this; if (!this.on) return;
    const book = M.bookYear.bind(M); M.bookYear = (inc, exp) => { const r = book(inc, exp); inc.vita = my.extra.inc; exp.vita = my.extra.exp; return r; };
    const worries = M.worries.bind(M); M.worries = () => ({ ...worries(), ...my.worries() });
    const month = M.month.bind(M); M.month = function* (calm) { const r = yield* month(calm); if (!calm) { my.month(); const fx = my.s.modern.fx; for (const k in my.fx) fx[k] = (fx[k] || 0) + my.fx[k]; } return r; };
    const T = this.sim.traffic, commit = T.commit.bind(T); T.commit = function* () { my.crowd(T); return yield* commit(); };
    this.g.on('fields', e => { if (e.day === 13 || e.day === 25) this.values(); });
  }
  /** Extra vehicles on the streets around the place of the feast, before the month is read. */
  crowd(T) {
    const at = this.place, n = this.w.size, big = this.v.event?.phase === 'on'; if (!at || !this.v.crowd) return; const cars = this.v.crowd * (big ? .25 : .10 * .1) * (1 - .5 * clamp01(this.s.averages.transit / 160)), L = [];
    for (let y = Math.max(this.w.y0, at.y - 7); y < Math.min(this.w.y1, at.y + 8); y++) for (let x = Math.max(this.w.x0, at.x - 7); x < Math.min(this.w.x1, at.x + 8); x++) if (this.w.net[y * n + x] & NET.ROAD) L.push(y * n + x);
    for (const i of L) T.flow[i] += cars * (T.tripNo ? 1 : 0) / Math.max(8, L.length) * 12; // a feast: a tenth of the crowd drives, three days of thirty; a great event: a quarter, every day; six tiles in and six out
  }
  values() { const n = this.w.size, A = this.sim.area, { farm, w } = this; if (!this.near) return; for (let y = A.y0; y < A.y1; y++) for (let i = y * n + A.x0, to = y * n + A.x1; i < to; i++) if (this.near[i] && w.bld[i]) w.value[i] = Math.min(255, w.value[i] + Math.round(.4 * this.near[i])); }
  worries() { const c = this.c, q = {}; if (this.f.lostShare > .3 && this.months > 60) q.campagna = clamp01((this.f.lostShare - .3) / .6) * .12 * (c.land === 'keep' ? .4 : 1); if (this.v.feasts < 60) q.feste = (60 - this.v.feasts) / 60 * .10; if (this.v.crowd > 0) q.folla = Math.min(.12, this.v.crowd / Math.max(1500, this.s.population) * .06); return q; }

  // ------------------------------------------------------------------ the land
  survey(first) {
    const { w, farm, c, s } = this, n = w.size, A = this.sim.area, B = 4, bx0 = Math.floor((A.x0 - w.ox) / B), by0 = Math.floor((A.y0 - w.oy) / B), bx1 = Math.ceil((A.x1 - w.ox) / B), by1 = Math.ceil((A.y1 - w.oy) / B), W = bx1 - bx0, H = by1 - by0;
    const N = W * H, free = new Uint8Array(N), road = new Uint8Array(N), wet = new Uint8Array(N), sea = new Uint8Array(N), built = new Uint8Array(N), lo = new Uint8Array(N).fill(99), hi = new Uint8Array(N), pol = new Float32Array(N); let seaTiles = 0, reach = 0;
    const Hh = w.height, gentle = (x, y) => { const c = y * (n + 1) + x, p = Hh[c], q = Hh[c + 1], r = Hh[c + n + 1], z = Hh[c + n + 2]; return Math.max(p, q, r, z) - Math.min(p, q, r, z) <= 1; };
    const open = i => !w.bld[i] && !w.zone[i] && !w.water[i] && !w.trees[i] && !(w.net[i] & ~NET.WIRE) && !w.hazard[i];
    for (let y = A.y0; y < A.y1; y++) for (let x = A.x0; x < A.x1; x++) {
      const i = y * n + x, k = (Math.floor((y - w.oy) / B) - by0) * W + Math.floor((x - w.ox) / B) - bx0;
      if (w.water[i] === WATER.SEA) { sea[k]++; seaTiles++; } else if (w.water[i]) wet[k]++; if (w.bld[i]) built[k]++; if (w.net[i] & (NET.ROAD | NET.TRAM)) road[k] = 1;
      const h = w.height[y * (n + 1) + x]; if (h < lo[k]) lo[k] = h; if (h > hi[k]) hi[k] = h; if (open(i) && gentle(x, y)) { free[k]++; pol[k] += w.pollution[i]; }
    }
    const dist = new Uint8Array(N).fill(9), q = []; for (let k = 0; k < N; k++) if (road[k]) { dist[k] = 0; q.push(k); }
    for (let a = 0; a < q.length; a++) { const k = q[a], x = k % W, y = (k / W) | 0; if (dist[k] >= 3) continue; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + dx, Y = y + dy, j = Y * W + X; if (X < 0 || Y < 0 || X >= W || Y >= H || dist[j] < 9 || sea[j] > 12) continue; dist[j] = dist[k] + 1; q.push(j); } }
    const near = (a, k, r) => { const x = k % W, y = (k / W) | 0; for (let Y = Math.max(0, y - r); Y <= Math.min(H - 1, y + r); Y++) for (let X = Math.max(0, x - r); X <= Math.min(W - 1, x + r); X++) if (a[Y * W + X]) return true; return false; };
    // a twelfth of the blocks thinks again each month; the first time all of them
    const share = clamp(era.worked(s.year) * (.55 + .65 * c.vigour), .12, .97), F = this.f = { tiles: 0, by: new Float64Array(9), old: 0, seaTiles, reach: 0, pol: 0, thirsty: 0, lost: 0, orchard: 0, blocks: 0 };
    for (let k = 0; k < N; k++) {
      if (free[k] < 4 || dist[k] > 3) continue; reach += free[k]; const X = k % W + bx0, Y = ((k / W) | 0) + by0, h = hash2(X, Y, s.seed & 1023), turn = first || ((X * 7 + Y * 13) % 12 + 12) % 12 === s.month;
      const x0 = X * B + w.ox, y0 = Y * B + w.oy; let now = 0; for (let y = Math.max(A.y0, y0); y < Math.min(A.y1, y0 + B) && !now; y++) for (let x = Math.max(A.x0, x0); x < Math.min(A.x1, x0 + B) && !now; x++) now = farm[y * n + x] & 15;
      if (turn) {
        const up = lo[k] - w.seaLevel, slope = hi[k] - lo[k], water = near(wet, k, 1), coast = near(sea, k, 1), town = near(built, k, 1), nz = c2 => hash2(X, Y, 50 + c2) * .35;
        let to = FALLOW; if (h < share * (now && now < FALLOW ? 1.05 : .95)) { // farmers do not change their mind for nothing
          const sc = [0, .55 - slope * .15 - up * .02 + nz(1), (slope < 2 ? .3 : 0) + (water ? .35 : 0) + (town ? .2 : 0) + nz(2), .3 + Math.min(3, slope) * .1 + (up > 2 && up < 12 ? .15 : 0) + nz(3), .32 + Math.min(3, slope) * .08 + (coast ? .1 : 0) + nz(4), (coast && up < 6 ? .55 : 0) + (water ? .08 : 0) + nz(5), s.year >= 1962 && slope < 2 && up < 5 ? .3 + nz(6) : 0, .3 + (up > 8 ? .3 : 0) + (dist[k] === 3 ? .12 : 0) + nz(7)];
          to = 1; for (let q2 = 2; q2 <= 7; q2++) if (sc[q2] > sc[to]) to = q2; if (now && now < FALLOW && sc[now] > sc[to] - .3) to = now;
        }
        if (to !== now) for (let y = Math.max(A.y0, y0); y < Math.min(A.y1, y0 + B); y++) for (let x = Math.max(A.x0, x0); x < Math.min(A.x1, x0 + B); x++) { const i = y * n + x; if (open(i) && gentle(x, y)) farm[i] = to | (first && to < FALLOW ? (hash2(x0, y0, 9) * 4 | 0) << 4 : 0); }
      }
      F.blocks++;
    }
    // the count, and what the town has taken
    let gone = 0, paid = 0, polSum = 0;
    for (let y = A.y0; y < A.y1; y++) for (let i = y * n + A.x0, to = y * n + A.x1; i < to; i++) { const v = farm[i]; if (!v) continue; const cr = v & 15; if (!open(i)) { farm[i] = 0; if (cr < FALLOW && !w.hazard[i]) { gone++; paid += this.price(cr, v >> 4 & 7); } continue; } F.by[cr]++; if (cr < FALLOW) { F.tiles++; polSum += w.pollution[i]; if (cr === 4 && (v >> 4 & 7) >= 4) F.old++; if (s.month === 0 && !first) { const a = v >> 4 & 7; if (a < 5 && hash2(i % n - w.ox, (i / n | 0) - w.oy, s.year) < 1 / (AGE[a + 1] - AGE[a])) farm[i] = cr | a + 1 << 4; } } }
    F.pol = F.tiles ? polSum / F.tiles : 0; F.reach = reach; F.gone = gone; F.paid = paid * (c.land === 'keep' ? 3 : 1) * clamp01((s.totalDays - 720) / 2160); F.share = share;
  }
  /** What a farmer is paid for a tile that becomes something else: three crops, the plants, and the old trees nobody can buy again. */
  price(c, age) { return worth(c) * 3 + HA * CROPS[c].plant / DAYS * (c === 6 ? .5 : 1) + (c === 4 ? [0, 0, .5, 1.5, 3, 6][age] : 0); }

  // ------------------------------------------------------------------ the month
  month() {
    const t0 = performance.now(), { s, sim, c, v, w, f } = this, first = !this.months, D = DIFFICULTY[s.difficulty], pop = s.population, m = s.month, inc0 = Math.max(500, sim.lastIncome || 0); this.months++; this.fx = {}; this.extra = { inc: 0, exp: 0 };
    let fair = 0, press = 0, basin = 0, landing = 0, arena = 0, field = 0, marina = 0, plazas = 0; this.place = null; for (const b of w.buildings.values()) { if (b.type === 'p_arena' && b.powered) { arena++; this.place = b; } else if (b.type === 'p_marina') marina++; else if (b.type === 'z_pier') marina += .25; else if (b.type === 't_ferry') marina += .5; else if (b.type === 'p_plaza') { plazas++; this.place ??= b; } } const own = this.own ??= { fair: 0, press: 0, basin: 0, landing: 0, field: 0 }; ({ fair, press, basin, landing, field } = own);
    this.survey(first); const F = this.f; for (const [, q] of [[0, F]]) { c.lost.push(q.gone); if (c.lost.length > 60) c.lost.shift(); } c.peak = Math.max(c.peak * .9985, F.tiles); F.lostShare = c.peak > 60 ? 1 - F.tiles / c.peak : 0; if (F.paid) sim.charge('construction', F.paid);
    // --- water: how wet each crop is this month, by itself and with the hose
    const wet = s.weather.wetness, short = s.water.shortage || 0, cover = short > .02 ? 0 : [0, .6, 1][c.water]; let ask = 0, dryTiles = 0;
    for (let k = 1; k <= 7; k++) { const C = CROPS[k], n = F.by[k], base = clamp01((wet - C.dry[0]) / (C.dry[1] - C.dry[0])), hose = C.thirst ? (1 - base) * cover * (k === 6 ? 1 : .9) : 0; if (C.grows.includes(m)) { c.wet[k] = (c.wet[k] || 0) + base + hose; c.wetN[k] = (c.wetN[k] || 0) + 1; } ask += n * HA * C.thirst * NEED[m] * (1 - base) * cover * (C.grows.includes(m) ? 1 : 0); if (C.grows.includes(m) && base + hose < .35) dryTiles += n; }
    const units = Math.max(0, ask / 1000 * 1.05 - basin * 45), perHead = s.water.demand > 20 ? s.water.demand / Math.max(500, pop) : .02; F.water = units; F.dry = F.tiles ? dryTiles / F.tiles : 0; if (s.water.demand > 0) this.fx.water = Math.min(.25, units / s.water.demand);
    // --- harvests
    const dirt = 1 - .6 * clamp01((F.pol - 30) / 120); let product = 0, best = null; const fed = { pane: 0, orto: 0, olio: 0, latte: 0, pesce: 0 };
    for (let k = 1; k <= 7; k++) { const C = CROPS[k]; if (m === C.harvest && c.wetN[k]) { c.yield[k] = clamp((.3 + .7 * c.wet[k] / c.wetN[k]) * dirt * (.8 + .35 * this.rng.next()) * (c.blight?.crop === k ? c.blight.k : 1), .1, 1.15); c.wet[k] = c.wetN[k] = 0; if (F.by[k] > 60 && c.yield[k] < .5) this.log.push([s.year, `raccolto magro ${C.id} ${c.yield[k].toFixed(2)}`]); } const y = c.yield[k] ?? .8; product += F.by[k] * worth(k) * y * (1 + (press && (k === 3 || k === 4) ? .2 : 0)); if (C.food) fed[C.food] += F.by[k] * HA * C.t * curve(C.modern, s.year) * y / C.head; }
    if (c.blight && s.totalDays > c.blight.until) c.blight = null;
    // --- the sea
    const grounds = F.seaTiles / 45, law = (s.ordinances.fermo_pesca ? .83 : 1) * (s.totalDays < c.restUntil ? .25 : 1) * (c.quota ? .8 : 1), effort = grounds > 1 ? c.boats * era.boat(s.year) * law / grounds : 0, sea = s.averages.sea || 0;
    if (grounds > 1) { const r = .55 * (.35 + .65 * sea); c.stock = clamp(c.stock + (r * c.stock * (1 - c.stock) - r * .5 * effort * c.stock) / 12 + .0012, .03, 1); const room = 5 + grounds * .5 + marina * 6 + landing * 12, pay = c.stock * 2 * (.6 + .4 * sea); const want = Math.min(room, grounds * 1.8) * clamp01((pay - .25) / .55); c.boats = Math.max(0, c.boats + (want - c.boats) / (want > c.boats ? 60 : 30)); }
    const fish = c.boats * era.catchT(s.year) * c.stock * 1.6 * law; fed.pesce = fish / .018; const fishWorth = fish * .9; // four on board, ten florins a year of wages, gear and nafta: 12 t
    F.fish = fish; F.effort = effort;
    // --- the table: how much of what is eaten here comes from here
    let table = 0; for (const k in BASKET) table += BASKET[k] * clamp01(fed[k] / Math.max(150, pop)); F.table = table; F.product = product + fishWorth; const taste = Math.sqrt(table);
    this.fx.approval = .010 * taste; this.fx.health = .015 * taste; this.fx.demandC = .010 * taste;
    if (F.tiles > 40) { sim.boosts = sim.boosts.filter(b => !b.vita); const a = Math.min(.12, .10 * taste * (product > 0 ? 1 : 0) + (press ? .02 : 0)); sim.boosts.push({ sector: 'conserve', amount: a, until: s.totalDays + 31, vita: 1 }); }
    // --- how the country is doing, and who sleeps there
    const well = (c.yield[1] ?? .8) * .3 + (c.yield[2] ?? .8) * .4 + (c.yield[4] ?? .8) * .3, goal = clamp01(.12 + .55 * well + (c.land === 'keep' ? .18 : 0) + .15 * taste - .2 * clamp01(F.pol / 90) - .25 * clamp01((c.lost.reduce((a, b) => a + b, 0) / Math.max(80, F.tiles + 1)) / 1.2)); c.vigour += (goal - c.vigour) / 30;
    const kinds = [1, 2, 3, 4, 5, 7].map(k => F.by[k] / Math.max(1, F.tiles)), variety = 1 - kinds.reduce((a, b) => a + b * b, 0), sight = clamp01(F.tiles / 500) * clamp01(variety / .7) * dirt; F.sight = sight;
    const stays = c.stays ? F.tiles / 16 * era.stays(s.year) * (.4 + .6 * sight) : 0; F.stays = stays; this.fx.tourism = .05 * sight + Math.min(.12, stays * 9 / Math.max(300, s.tourism));
    this.extra.inc += (product + fishWorth) * (s.taxes.I / 100) * .7; if (c.land === 'keep') { this.fx.demandR = -.012; this.extra.exp += F.tiles * .05; }
    this.near = this.halo(c.land === 'keep' ? 1.3 : 1);

    // ------------------------------------------------------------------ feasts
    const k = v.feasts / 100, feast = (m === this.patron() ? 1 : 0), small = [0, 0, .15, .15, .2, .35, .45, .45, .3, .35, .1, .35][m]; v.novelty += (1 - .3 * clamp01(k - 1) - v.novelty) / 24; // too much of it and nobody looks up
    if (pop > 150) { const both = s.ordinances.festa_lampare ? .6 : 1, kk = Math.pow(k, .6) * v.novelty; this.extra.exp += (12 + pop * .009) * k; this.fx.approval += NEUTRAL ? (kk < 1 ? .012 : .020) * (kk - 1) * both : (.014 * kk - .008) * both; this.fx.tourism += (.02 + .10 * feast + .04 * small) * kk * both; v.crowd = (feast ? .55 : small * .18) * pop * kk + s.tourism * .4 * feast; if (feast) sim.goodwill += NEUTRAL ? 1.6 * (kk - 1) * both : .8 * kk * both; } else v.crowd = 0;
    // ------------------------------------------------------------------ the team
    if (pop > 900) this.league(m, arena, field);
    // ------------------------------------------------------------------ a great event
    this.great(inc0, { sea, marina: clamp01(marina / 2), arena: arena ? 1 : field ? .4 : 0, transit: clamp01(s.averages.transit / 120), work: clamp01(s.jobs.I / 6000), fair: fair ? 1 : plazas ? .45 : 0, life: clamp01(k), table: clamp01(taste * 1.6), culture: clamp01(sim.cultureReach), value: clamp01(s.averages.value / 150) }, arena, fair, D);
    if (v.glow > 0) { this.fx.tourism += v.glow; v.glow *= .985; }
    if (NEUTRAL > 1) this.fx.tourism -= .06; this.fx.tourism = Math.min(.40, this.fx.tourism); this.fx.approval = Math.min(.035, this.fx.approval);
    // ------------------------------------------------------------------ the desk
    this.decide(D, inc0); this.sum.spent += this.extra.exp / 12 + F.paid; this.sum.earned += this.extra.inc / 12; const ms = performance.now() - t0; this.ms += ms; this.maxMs = Math.max(this.maxMs, this.months > 3 ? ms : 0);
  }
  patron() { return 5 + this.s.seed % 4; }
  halo(k) { const n = this.w.size, A = this.sim.area, a = this.near ??= new Uint8Array(n * n), { farm } = this, sum = this.tmp ??= new Uint8Array(n * n); // fields within two tiles: up to 6 points of value
    for (let y = A.y0; y < A.y1; y++) { let r = 0; for (let x = A.x0 - 2; x < A.x1; x++) { const i = y * n + x + 2, j = y * n + x - 3, good = q => { const v = farm[q] & 15; return v && v < 7 && v !== 6 ? 1 : 0; }; if (x + 2 < A.x1) r += good(i); if (x - 3 >= A.x0) r -= good(j); if (x >= A.x0) sum[y * n + x] = r; } }
    for (let x = A.x0; x < A.x1; x++) { let r = 0; for (let y = A.y0 - 2; y < A.y1; y++) { if (y + 2 < A.y1) r += sum[(y + 2) * n + x]; if (y - 3 >= A.y0) r -= sum[(y - 3) * n + x]; if (y >= A.y0) a[y * n + x] = Math.round(6 * k * clamp01(r / 10)); } } return a; }

  league(m, arena, field) {
    const { s, v, sim, rng } = this, k = v.team / 100, base = [0, 38, 54, 68][v.div], size = 7 * Math.log10(Math.max(900, s.population) / 900);
    const place = arena ? 1 : field ? .55 : .15; v.strength = 24 + 15 * place + 16 * Math.pow(k, .7) + size + 5 * clamp((s.approval - 60) / 25, -1, 1) + 4 * clamp01(sim.services.schoolRatio) + (v.boost || 0); if (v.boost) v.boost *= .97;
    if (m === 8 || !v.table) { v.table = Array.from({ length: 8 }, (_, i) => ({ p: 0, s: i ? base + rng.range(-9, 9) : 0 })); v.played = 0; }
    const n = ROUNDS[m], play = (a, b, home) => { const d = (a - b + home) / 8, win = .76 / (1 + Math.exp(-d)), r = rng.next(); return r < win ? 3 : r < win + .24 ? 1 : 0; };
    let gate = 0; for (let q = 0; q < n && v.played < 14; q++) { const rot = [...v.table.keys()]; for (let j = rot.length - 1; j > 0; j--) { const z = rng.int(j + 1); [rot[j], rot[z]] = [rot[z], rot[j]]; } for (let j = 0; j < 8; j += 2) { const a = v.table[rot[j]], b = v.table[rot[j + 1]], A = rot[j] ? a.s : v.strength, B = rot[j + 1] ? b.s : v.strength, r = play(A, B, 3); a.p += r; b.p += r === 3 ? 0 : r === 1 ? 1 : 3; if (!rot[j]) gate++; if (!rot[j] || !rot[j + 1]) sim.goodwill += (rot[j] ? r === 0 : r === 3) ? .06 : r === 1 ? 0 : -.05; } v.played++; }
    const fans = Math.min(arena ? 9000 : field ? 1500 : 300, s.population * [0, .03, .05, .08][v.div]); this.extra.inc += gate * 12 * fans * .012 * [0, .5, 1, 1.6][v.div]; this.extra.exp += (18 + s.population * .0035) * [0, 1, 1.5, 2.2][v.div] * k; if (gate) this.fx.tourism += [0, 0, .01, .025][v.div];
    if (m === 4 && v.played >= 14) { const rank = 1 + v.table.slice(1).filter(q => q.p > v.table[0].p || q.p === v.table[0].p && q.s > v.strength).length; v.rank = rank; v.played = 99; this.season = (this.season || []); this.season.push([s.year, v.div, rank]); if (rank === 1) { if (v.div < 3) { v.div++; v.ups++; sim.goodwill += 2.5; } else { v.titles++; sim.goodwill += 3.5; } } else if (rank === 8 && v.div > 1) { v.div--; v.downs++; sim.goodwill -= 1.5; } }
  }
  great(inc, R, arena, fair, D) {
    const { s, v, sim, rng } = this, E = v.event; if (!E) return; const left = E.start - s.totalDays;
    if (E.phase === 'bid') { if (s.totalDays >= E.answer) { const p = clamp((.12 + .75 * E.ready + (E.big ? .08 : 0)) * D.deals, .08, .9); if (rng.chance(p)) { E.phase = 'prep'; E.start = s.totalDays + 720; E.done = 0; sim.goodwill += 1.5; this.log.push([s.year, `vinto ${E.kind} p${p.toFixed(2)}`]); } else { v.event = null; v.eventEnd = s.totalDays - 720; this.log.push([s.year, `perso ${E.kind} p${p.toFixed(2)}`]); } } return; }
    if (E.phase === 'prep') { this.extra.exp += E.cost / 2; E.done += (s.funds < 0 ? .5 : 1) / 24; if (left <= 0) { E.phase = 'on'; E.good = clamp(.35 + .45 * E.done + .2 * E.ready + rng.range(-.12, .12), .2, 1.1); E.until = s.totalDays + 30; const V = E.visitors * E.good; v.crowd = V * .25; s.tourism = Math.round(s.tourism + V * .10); sim.earn('tourism', V * .13); sim.earn('grants', E.cost * .22); this.sum.earned += V * .13 + E.cost * .22; this.sum.spent += 0; sim.goodwill += E.good > .7 ? 4 * E.good : -2.5; v.glow = E.good > .7 ? .05 * E.good * (E.big ? 1.4 : 1) : 0; this.log.push([s.year, `tenuto ${E.kind} riuscita ${E.good.toFixed(2)} costo ${Math.round(E.cost)} visitatori ${Math.round(V)} incasso ${Math.round(V * .13 + E.cost * .22)}`]); v.events = (v.events || 0) + 1; } return; }
    if (E.phase === 'on' && s.totalDays >= E.until) { E.phase = 'after'; }
  }
  // ------------------------------------------------------------------ what is asked
  decide(D, inc) {
    const { s, c, v, f, sim, rng } = this, day = s.totalDays, since = k => day - (this.last[k] ?? -9999), pop = s.population;
    if (this.desk) { const d = this.desk, wait = { careful: 30, average: 60, ignore: 9999 }[this.who]; if (day - d.day >= wait || day - d.day >= 90) { const a = day - d.day >= 90 && wait > 90 ? d.def : this.who === 'careful' ? d.good : d.mid; const o = d.opts[a], ok = !o.cost || s.funds >= o.cost || s.sandbox, z = ok ? a : d.def; if (d.opts[z].cost) { sim.charge('construction', d.opts[z].cost); this.sum.spent += d.opts[z].cost; } d.opts[z].do?.(); this.asked.push([s.year, s.month, d.kind, z]); this.desk = null; } return; }
    if (day - this.lastAsk < 240) return; const L = [], r50 = q => Math.max(20, Math.round(q / 10) * 10), add = (kind, gap, on, make) => { if (since(kind) >= gap && on) L.push([kind, make]); };
    add('event_after', 0, v.event?.phase === 'after', () => ({ opts: { smonta: { cost: r50(v.event.cost * .06), do: () => { v.event = null; v.eventEnd = day; } }, tieni: { cost: 0, do: () => { v.event = null; v.eventEnd = day; v.places++; sim.goodwill += 1; } }, vendi: { cost: 0, do: () => { sim.earn('grants', v.event.cost * .15); sim.goodwill -= 1.5; v.event = null; v.eventEnd = day; } } }, def: 'smonta', good: 'tieni', mid: 'vendi' }));
    add('siccita', 1440, f.dry > .30 && f.tiles > 120 && s.month >= 4 && s.month <= 7, () => { const loss = f.product * .3; return { opts: { niente: { do: () => { c.vigour = Math.max(0, c.vigour - .10); } }, autobotti: { cost: r50(f.tiles * .22), do: () => { for (let k = 1; k <= 7; k++) if (c.wetN[k]) c.wet[k] += .35 * c.wetN[k]; } }, tubi: { cost: r50(f.tiles * .10), do: () => { c.water = 2; for (let k = 1; k <= 7; k++) if (c.wetN[k]) c.wet[k] += .2 * c.wetN[k]; } } }, def: 'niente', good: 'tubi', mid: 'autobotti', loss }; });
    add('vincolo', 5400, c.land === 'open' && day > 1800 && f.tiles > 120 && f.lostShare > .3 && c.lost.reduce((a, b) => a + b, 0) > 60, () => ({ opts: { no: { do: () => { sim.goodwill -= 1; } }, si: { do: () => { c.land = 'keep'; sim.goodwill += 2; } } }, def: 'no', good: 'si', mid: 'no' }));
    const tree = [4, 3, 5].find(k => f.by[k] > 60); add('malattia', 5400, tree && rng.chance(.008 * D.disaster), () => { const n = f.by[tree]; return { opts: { niente: { do: () => { c.blight = { crop: tree, k: .45, until: day + 1800 }; } }, tagliare: { cost: r50(n * .25), do: () => { c.blight = { crop: tree, k: .8, until: day + 720 }; } }, curare: { cost: r50(n * .6), do: () => { c.blight = { crop: tree, k: .9, until: day + 360 }; } } }, def: 'niente', good: 'tagliare', mid: 'tagliare' }; });
    add('reti', 3600, c.stock < .42 && c.boats > 3 && f.seaTiles > 200, () => ({ opts: { niente: {}, fermo: { cost: r50(c.boats * 9), do: () => { c.restUntil = day + 540; } }, quote: { cost: r50(c.boats * 3), do: () => { c.quota = true; } } }, def: 'niente', good: 'quote', mid: 'fermo' }));
    add('villaggio', 5400, s.year > 1960 && f.tiles > 200 && f.seaTiles > 200 && s.tourism > 800 && rng.chance(.012), () => { const n = Math.min(64, Math.round(f.tiles * .12)); return { opts: { no: { do: () => { sim.goodwill += .5; } }, si: { do: () => { sim.earn('grants', 60 + n * 14); this.sum.earned += 60 + n * 14; s.tourism = Math.round(s.tourism * 1.06); sim.goodwill -= 2; this.drop(n); } } }, def: 'no', good: 'no', mid: 'si' }; });
    add('squadra', 3600, v.rank === 1 && v.div > 1 && s.month === 5 || v.div > 1 && v.rank >= 7 && s.month === 5, () => { const cost = r50(120 + pop * .02); return { opts: { niente: {}, investi: { cost, do: () => { v.boost = 9; } }, sponsor: { do: () => { sim.earn('grants', cost * .8); this.sum.earned += cost * .8; sim.goodwill -= 1.2; v.boost = 4; } } }, def: 'niente', good: 'investi', mid: 'sponsor' }; });
    add('evento', 1080, !v.event && pop > 3000 && day - v.eventEnd > 1440 && since('evento') > (v.refused ? 2160 : 1080) && s.funds > 0 && rng.chance(.03), () => { const list = EVENTS.filter(e => e[0] !== 'regata' && e[0] !== 'gusto' || (e[0] === 'regata' ? f.seaTiles > 200 : f.tiles > 100)), e = rng.pick(list); return { opts: { no: { do: () => { v.refused = 1; } }, sobrio: { cost: r50(inc * .008), do: () => this.bid(e, false, inc) }, grande: { cost: r50(inc * .016), do: () => this.bid(e, true, inc) } }, def: 'no', good: s.funds > inc * .5 ? 'grande' : 'sobrio', mid: 'sobrio', kind2: e[0] }; });
    if (!L.length) return; const [kind, make] = L[0]; this.desk = { kind, day, ...make() }; this.last[kind] = day; this.lastAsk = day;
  }
  bid([kind, ready, size], big, inc) { const s = this.s, w = this.w; let arena = 0, plaza = 0; for (const b of w.buildings.values()) { if (b.type === 'p_arena') arena = 1; if (b.type === 'p_plaza') plaza = 1; } const sim = this.sim, R = { sea: s.averages.sea, marina: 1, arena, transit: clamp01(s.averages.transit / 120), work: clamp01(s.jobs.I / 6000), fair: this.own.fair ? 1 : plaza ? .45 : 0, life: this.v.feasts / 100, table: clamp01(Math.sqrt(this.f.table) * 1.6), culture: clamp01(sim.cultureReach), value: clamp01(s.averages.value / 150) }; const visitors = (700 + 3.2 * Math.pow(s.population, .82)) * size * (big ? 1.5 : 1); this.v.refused = 0; this.v.event = { kind, big, phase: 'bid', answer: s.totalDays + 90, ready: clamp01(ready(R)), visitors, cost: visitors * .30, start: 1e9 }; }
  drop(n) { const N = this.w.size; let k = 0; const A = this.sim.area; for (let y = A.y0; y < A.y1 && k < n; y++) for (let x = A.x0; x < A.x1 && k < n; x++) { const v = this.farm[y * N + x] & 15; if (v && v < 8) { this.farm[y * N + x] = 0; k++; } } }
}

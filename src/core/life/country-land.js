// I - The country (docs/vita/I-campagna.md, 3 to 5): who works the empty land, what it gives, the sea, the table of the town. Pure figures of the slot, but for `survey`, which reads the map once a month and writes world.farm.
import { NET, WATER } from '../constants.js';
import { hash2 } from '../rng.js';
import { clamp, clamp01, curve } from '../sim/util.js';
import { farmable } from './index.js';
import { grain } from './districts.js';

export const HA = .16, SQUARE = 4, REACH = 3, FALLOW = 8;                 // hectares of a tile; tiles a side of a square; squares from a street
/** days: work for a hectare in a year; t: tonnes a hectare in 1950; head: tonnes of it a person eats in a year; dry: wetness at which nothing grows, and at which everything does; thirst: m3 a hectare in a year when it is given
 *  water; plant: days to plant a hectare; bears: years before a full crop; harvest: month; sow: month told by the window; grows: the months that count; modern: how the yield changes with the century. */
export const CROPS = Object.freeze([null,
  { id: 'grano', name: 'Grano', days: 45, t: 1.6, head: .14, food: 'pane', dry: [.30, .46], thirst: 800, plant: 0, bears: 0, sow: 10, harvest: 5, grows: [10, 11, 0, 1, 2, 3, 4], modern: [[1900, .6], [1950, 1], [2000, 2.8], [2100, 3.2]] },
  { id: 'orto', name: 'Orti', days: 420, t: 20, head: .25, food: 'orto', dry: [.38, .62], thirst: 4500, plant: 60, bears: 0, sow: 2, harvest: 8, grows: [2, 3, 4, 5, 6, 7], modern: [[1900, .75], [1950, 1], [2000, 1.6], [2100, 1.9]] },
  { id: 'vigna', name: 'Vigne', days: 160, t: 6, head: 0, food: null, dry: [.28, .43], thirst: 1200, plant: 900, bears: 4, sow: 2, harvest: 8, grows: [3, 4, 5, 6, 7], modern: [[1900, .8], [1950, 1], [2000, 1.3], [2100, 1.4]] },
  { id: 'ulivi', name: 'Ulivi', days: 70, t: .45, head: .012, food: 'olio', dry: [.25, .40], thirst: 700, plant: 500, bears: 9, sow: 1, harvest: 10, grows: [4, 5, 6, 7, 8, 9], modern: [[1900, .8], [1950, 1], [2000, 1.5], [2100, 1.7]] },
  { id: 'agrumi', name: 'Agrumi', days: 230, t: 18, head: .25, food: 'orto', dry: [.36, .56], thirst: 4000, plant: 1100, bears: 6, sow: 3, harvest: 0, grows: [4, 5, 6, 7, 8, 9, 10], modern: [[1900, .75], [1950, 1], [2000, 1.6], [2100, 1.8]] },
  { id: 'serra', name: 'Serre', days: 1400, t: 90, head: .25, food: 'orto', dry: [.05, .20], thirst: 6000, plant: 11000, bears: 0, sow: 9, harvest: 3, grows: [10, 11, 0, 1, 2], modern: [[1950, 1], [2000, 1.6], [2100, 2.6]] },
  { id: 'pascolo', name: 'Pascoli', days: 18, t: 1.2, head: .2, food: 'latte', dry: [.33, .50], thirst: 0, plant: 0, bears: 0, sow: 9, harvest: 4, grows: [9, 10, 11, 0, 1, 2, 3], modern: [[1900, .8], [1950, 1], [2000, 1.5], [2100, 1.6]] },
]);
/** The parts of a table, and how much each weighs. */
export const BASKET = Object.freeze({ pane: .25, orto: .35, olio: .12, latte: .13, pesce: .15 }), FOODS = Object.freeze({ pane: 'Pane', orto: 'Verdura e frutta', olio: 'Olio', latte: 'Latte e formaggio', pesce: 'Pesce' });
export const AGE = Object.freeze([0, 4, 10, 25, 50, 90]);                  // years at which each class of age begins
const NEED = [.05, .03, .02, .04, .08, .13, .17, .16, .12, .08, .06, .06]; // part of the water of a year that is asked in each month
const COVER = [0, .6, 1], HOSE = .9, SHORT = .02, OLD = [0, 0, .5, 1.5, 3, 6], GRACE = 720, FULL = 2160, KEEP = 3;
/** Years to be paid for a tile that is taken, florins of a tonne of fish, kilograms of it a person eats; numbers marked [c] in the document. */
export const L = Object.freeze({ paid: 3, fish: .9, eats: .018, tax: .7, keep: .05, taste: .012, health: .015, shops: .010, trade: .10, press: .02, crop: 1.2, sight: .05, rooms: .12, value: 6, pride: .06, usual: .66 });
const era = {
  worked: y => curve([[1900, .92], [1950, .86], [1985, .6], [2020, .55], [2100, .7]], y), boat: y => curve([[1900, .55], [1950, .85], [1975, 1.25], [2000, 1.6], [2100, 1.6]], y),
  catch: y => curve([[1900, 5], [1950, 12], [1990, 20], [2100, 22]], y), rooms: y => curve([[1974, 0], [1995, .06], [2030, .16], [2100, .2]], y),
};
/** Florins a year of one tile with a full crop. */
export const worth = c => HA * CROPS[c].days / 100 * 1.6;
export const cropOf = v => v & 15, ageOf = v => v >> 4 & 7;
export const cropName = c => (c === FALLOW ? 'Incolto' : CROPS[c]?.name ?? '');

// ------------------------------------------------------------------------------------------------ who works what
const WAYS = NET.ROAD | NET.TRAM | NET.HIGHWAY, spare = new WeakMap(), flat = (H, c, n) => { const a = H[c], b = H[c + 1], d = H[c + n + 1], e = H[c + n + 2]; return Math.max(a, b, d, e) - Math.min(a, b, d, e) <= 1; };
/** Arrays of one number for each square of the area, used again month after month. */
function desk(sim, N) { let q = spare.get(sim); if (!q || q.N < N) { q = { N }; for (const k of ['free', 'road', 'wet', 'sea', 'built', 'lo', 'hi', 'done', 'now', 'age', 'dist']) q[k] = new Uint8Array(N); q.queue = new Int32Array(N); spare.set(sim, q); } return q; }
/** The same number for four squares together, and a little of its own: crops lie in patches, not like salt and pepper. */
const taste = (X, Y, k) => .22 * hash2(X >> 1, Y + (X >> 1 & 1) >> 1, 50 + k) + .13 * hash2(X, Y, 50 + k);
/**
 * One look at the worked area: counts, then the farmers' choices. First: nothing has been worked yet, everybody chooses today. Afterwards one square in twelve thinks again each month, and any square that a new street has brought within reach, or that has
 * a hole left by something pulled down, is filled at once: the land follows the town without gaps. Every write asks again whether the tile is free, because a command may come between two turns.
 */
export function* survey(sim, first = false) {
  const w = sim.world, s = sim.state, c = s.country, n = w.size, A = sim.area, farm = w.farm, { ox, oy, bld, zone, water, trees, net, hazard, height } = w, none = { by: new Array(9).fill(0), tiles: 0, old: 0, sea: 0, dirt: 0, met: 0, wild: 0, reach: 0, at: null };
  if (!farm) return none; const bx = (A.x0 - ox) >> 2, by = (A.y0 - oy) >> 2, W = ((A.x1 - 1 - ox) >> 2) - bx + 1, H = ((A.y1 - 1 - oy) >> 2) - by + 1, N = W * H, q = desk(sim, N), { free, road, wet, sea, built, lo, hi, done, now, age, dist, queue } = q;
  for (const a of [free, road, wet, sea, built, hi, done, now, age]) a.fill(0, 0, N); lo.fill(255, 0, N); dist.fill(9, 0, N);
  const out = none, touched = new Map(), rows = Math.max(1, Math.floor(4000 / (A.x1 - A.x0))), pol = w.pollution; let smoke = 0;
  const mark = i => { const x = i % n, y = (i / n) | 0, k = ((y - oy) >> 4) * 4096 + ((x - ox) >> 4), r = touched.get(k); if (!r) touched.set(k, { x0: x, y0: y, x1: x, y1: y }); else { if (x < r.x0) r.x0 = x; if (x > r.x1) r.x1 = x; if (y < r.y0) r.y0 = y; if (y > r.y1) r.y1 = y; } };
  for (let y = A.y0; y < A.y1; y++) {
    const base = (((y - oy) >> 2) - by) * W - bx;
    for (let x = A.x0, i = y * n + x; x < A.x1; x++, i++) {
      const v = farm[i], k = base + ((x - ox) >> 2);
      if (water[i]) { if (water[i] === WATER.SEA) { sea[k]++; out.sea++; } else wet[k] = 1; if (v) { farm[i] = 0; mark(i); } continue; }
      if (bld[i]) { built[k] = 1; if (v) { farm[i] = 0; mark(i); } continue; }
      const h = height[y * (n + 1) + x], t = net[i]; if (h < lo[k]) lo[k] = h; if (h > hi[k]) hi[k] = h; if (t & WAYS) road[k] = 1;
      if (zone[i] || trees[i] || hazard[i] || t & ~NET.WIRE || !flat(height, y * (n + 1) + x, n)) { if (v) { farm[i] = 0; mark(i); if ((v & 15) < FALLOW && (trees[i] || hazard[i])) out.wild++; } continue; } // the woods and the misfortunes take land too: nobody has sold it
      free[k]++; if (!v) continue; const cr = v & 15; done[k]++; now[k] = cr; age[k] = v >> 4; out.by[cr]++; if (cr < FALLOW) { out.met++; smoke += pol[i]; }
    }
    if ((y - A.y0) % rows === rows - 1) yield;
  }
  let head = 0, tail = 0; for (let k = 0; k < N; k++) if (road[k]) { dist[k] = 0; queue[tail++] = k; }
  while (head < tail) { const k = queue[head++], x = k % W, d = dist[k] + 1; if (d > REACH) continue; const go = j => { if (dist[j] > d && sea[j] <= 12) { dist[j] = d; queue[tail++] = j; } }; if (x > 0) go(k - 1); if (x < W - 1) go(k + 1); if (k >= W) go(k - W); if (k < N - W) go(k + W); }
  yield; const near = (a, k) => { const x = k % W, y = (k / W) | 0; for (let Y = Math.max(0, y - 1); Y <= Math.min(H - 1, y + 1); Y++) for (let X = Math.max(0, x - 1); X <= Math.min(W - 1, x + 1); X++) if (a[Y * W + X]) return true; return false; };
  const share = clamp(era.worked(s.year) * (.55 + .65 * (c.vigour ?? .6)), .12, .97), salt = s.seed & 1023, level = w.seaLevel; let turns = 0;
  for (let k = 0; k < N; k++) {
    if (!free[k] && !done[k]) continue; const X = k % W + bx, Y = ((k / W) | 0) + by, turn = first || ((X * 7 + Y * 13) % 12 + 12) % 12 === s.month, was = now[k], on = free[k] >= 4 && dist[k] <= REACH; let to = was, a = age[k];
    if (!on) { if (!was || !turn) continue; to = 0; }                                     // nobody comes here any more: the grass closes over it
    else if (turn || !was) {
      to = choose(s, { X, Y, up: lo[k] - level, slope: hi[k] - lo[k], water: near(wet, k), coast: near(sea, k), town: near(built, k), far: dist[k] === REACH, was, lives: hash2(X, Y, salt) < share * (was && was < FALLOW ? 1.05 : .95) });
      a = to !== was ? (first && to < FALLOW ? (hash2(X, Y, 9) * 4) | 0 : 0) : to < FALLOW && a < 5 && hash2(X, Y, s.year) < 1 / (AGE[a + 1] - AGE[a]) ? a + 1 : a; if (to === was && a === age[k] && done[k] === free[k]) continue;
    } else if (done[k] === free[k]) continue;
    const v = to ? to | a << 4 : 0, x0 = Math.max(A.x0, X * SQUARE + ox), x1 = Math.min(A.x1, X * SQUARE + ox + SQUARE), y0 = Math.max(A.y0, Y * SQUARE + oy), y1 = Math.min(A.y1, Y * SQUARE + oy + SQUARE);
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const i = y * n + x, old = farm[i]; if (old === v || !farmable(w, i) || !flat(height, y * (n + 1) + x, n)) continue; if (old) out.by[old & 15]--; if (to) out.by[to]++; farm[i] = v; mark(i); }
    age[k] = a; now[k] = to; if (++turns % 200 === 0) yield;
  }
  yield; for (let k = 0; k < N; k++) { if (now[k] && now[k] < FALLOW && dist[k] <= REACH) out.reach++; if (now[k] === 4 && age[k] >= 4) out.old += done[k]; }
  for (let k = 1; k < FALLOW; k++) out.tiles += out.by[k] = Math.max(0, out.by[k]); out.dirt = out.met ? smoke / out.met : 0;
  for (const r of touched.values()) sim.game.emit('tiles', r); return out;
}
/** What the farmer of a square puts in it: the best for that ground, unless what is there is almost as good. */
export function choose(s, { X, Y, up, slope, water, coast, town, far, was, lives }) {
  if (!lives) return FALLOW; const g = Math.min(3, slope), k = [0,
    .55 - .15 * slope - .02 * up, (slope < 2 ? .3 : 0) + (water ? .35 : 0) + (town ? .2 : 0), .3 + .1 * g + (up > 2 && up < 12 ? .15 : 0), .32 + .08 * g + (coast ? .1 : 0), (coast && up < 6 ? .55 : 0) + (water ? .08 : 0), s.year >= 1962 && slope < 2 && up < 5 ? .3 : -1, .3 + (up > 8 ? .3 : 0) + (far ? .12 : 0)];
  let to = 1; for (let c = 1; c <= 7; c++) { k[c] += taste(X, Y, c); if (k[c] > k[to]) to = c; } return was && was < FALLOW && k[was] > k[to] - .3 ? was : to;
}

// ------------------------------------------------------------------------------------------------ water, harvests
/** How wet a crop is, by the sky and with the hose, 0..1. hose: part of what is missing that is given. */
export const wetOf = (crop, wetness, cover) => { const C = CROPS[crop], sky = clamp01((wetness - C.dry[0]) / (C.dry[1] - C.dry[0])); return { sky, all: sky + (C.thirst ? (1 - sky) * cover * HOSE : 0) }; };
/** Is the water itself not enough for the houses? Houses without a pipe are thirsty too, but the fields take nothing from them. */
export const waterless = state => (state.water.shortage || 0) > SHORT && (state.water.supply || 0) < (state.water.demand || 0);
/** The part of the thirst of the fields that is given: the mayor's setting, less what a drought has made him decide, nothing while the houses are short of water. */
export function coverOf(state, blow) { if (waterless(state)) return 0; const set = COVER[state.country.water] ?? 0; if (blow?.kind !== 'drought') return set; const act = String(blow.act ?? ''); return act === 'razionamento' ? 0 : act === 'invito' ? set / 2 : set; }
/** What each answer to a drought does to the fields, to stand on the card of times.js; empty when no field drinks from the mains. */
export function onDrought(state) { const c = state.country, none = { invito: '', razionamento: '', niente: '' }; if (!c?.crops || !c.water || c.crops.reduce((a, q, k) => a + (CROPS[k + 1].thirst ? q.n : 0), 0) < 20) return none; return { invito: ' Ai campi arriva metà dell’acqua.', razionamento: ' Ai campi non ne arriva: orti, vigne e ulivi danno circa mezzo raccolto.', niente: ' I campi bevono come prima.' }; }
/** Why the fields have less water than the mayor has set, in words; null when they have it all. */
export function heldBack(state, blow) { const set = COVER[state.country.water] ?? 0, now = coverOf(state, blow); return now >= set ? null : waterless(state) ? 'In città manca l’acqua: prima bevono le case, e ai campi non ne arriva.' : now ? 'Con l’invito a risparmiare, ai campi arriva metà dell’acqua.' : 'Finché l’acqua è razionata, ai campi non ne arriva.'; }
/** m3 (thousands) asked of the mains this month, in the same unit as state.water.demand. */
export function thirst(crops, month, wetness, cover) { let ask = 0; if (cover > 0) for (let k = 1; k < FALLOW; k++) { const C = CROPS[k]; if (C.thirst && crops[k - 1].n && C.grows.includes(month)) ask += crops[k - 1].n * HA * C.thirst * NEED[month] * (1 - wetOf(k, wetness, 0).sky) * cover; } return ask / 1000 * 1.05; }
/** How the smoke of the city weighs on the fields: 1 none. */
export const dirtOf = smoke => 1 - .6 * clamp01((smoke - 30) / 120);
export const newCrops = () => CROPS.slice(1).map(() => ({ n: 0, y: .8, wet: 0, k: 0 }));
/** The month of the fields: water gathered, harvest of the crops whose month it is. dice: the generator of the slot. Returns [{ crop, y }] of what has been brought in. */
export function grow(c, state, by, smoke, cover, dice) {
  const m = state.month, wet = state.weather.wetness, cut = []; c.crops.forEach((q, j) => {
    const k = j + 1, C = CROPS[k]; q.n = by[k];
    if (m === C.harvest) { const luck = .8 + .35 * dice.next(), mean = q.k ? q.wet / q.k : null; if (mean !== null) { q.y = clamp((.3 + .7 * mean) * dirtOf(smoke) * luck * (c.blight?.crop === k ? c.blight.k : 1), .1, 1.15); if (q.n) cut.push({ crop: k, y: q.y }); } q.wet = q.k = 0; } // the dice are thrown every year, whatever is sown: what one field does never moves the luck of another
    if (C.grows.includes(m)) { q.wet = Math.min(12, q.wet + wetOf(k, wet, cover).all); q.k = Math.min(12, q.k + 1); }
  }); return cut;
}
/** Part of the fields that is thirsty in this month, even with what is given. */
export function parched(crops, month, wetness, cover) { let dry = 0, all = 0; for (let k = 1; k < FALLOW; k++) { const n = crops[k - 1].n; all += n; if (CROPS[k].grows.includes(month) && wetOf(k, wetness, cover).all < .35) dry += n; } return all ? dry / all : 0; }

// ------------------------------------------------------------------------------------------------ the sea
const law = (state, sea) => (state.ordinances.fermo_pesca ? .83 : 1) * (state.totalDays < (sea.rest ?? 0) ? .25 : 1) * (sea.quota ? .8 : 1);
/** Tonnes of fish in a year. */
export const fishOf = state => { const S = state.country.sea; return S ? S.boats * era.catch(state.year) * S.stock * 1.6 * law(state, S) : 0; };
/** Fewer than forty-five tiles of sea: there is no fishing. room: places for boats beyond the first five. */
export function fish(c, state, tiles, room) {
  if (tiles < 45) { delete c.sea; return; } const S = c.sea ??= { stock: .8, boats: 4 }, grounds = tiles / 45, clean = state.averages.sea || 0, effort = S.boats * era.boat(state.year) * law(state, S) / grounds, r = .55 * (.35 + .65 * clean);
  S.stock = clamp(S.stock + (r * S.stock * (1 - S.stock) - .5 * r * effort * S.stock) / 12 + .0012, .03, 1); const want = Math.min(5 + .5 * grounds + room, 1.8 * grounds) * clamp01((2 * S.stock * (.6 + .4 * clean) - .25) / .55); S.boats = clamp(S.boats + (want - S.boats) / (want > S.boats ? 60 : 30), 0, 500);
}

// ------------------------------------------------------------------------------------------------ the table and what comes back
/** What the country puts on the table: { pane, orto, olio, latte, pesce } 0..1 of what the town eats, and all together. */
export function tableOf(state) {
  const c = state.country, fed = { pane: 0, orto: 0, olio: 0, latte: 0, pesce: fishOf(state) / L.eats }, pop = Math.max(150, state.population), out = {}; let all = 0;
  (c.crops || []).forEach((q, j) => { const C = CROPS[j + 1]; if (C.food) fed[C.food] += q.n * HA * C.t * curve(C.modern, state.year) * q.y / C.head; }); for (const k in BASKET) { out[k] = clamp01(fed[k] / pop); all += BASKET[k] * out[k]; } return { ...out, all: clamp01(all) };
}
/** Florins a year of what the fields and the boats bring in. press: is there a «Frantoio e cantina»? */
export const productOf = (state, press) => { let t = fishOf(state) * L.fish; (state.country.crops || []).forEach((q, j) => { t += q.n * worth(j + 1) * q.y * (press && (j === 2 || j === 3) ? L.crop : 1); }); return t; };
/** How much the land is worth looking at, 0..1: many fields, of more than one kind, in clean air. */
export function sightOf(crops, smoke) { let all = 0, same = 0; crops.forEach((q, j) => { if (j !== 5) all += q.n; }); if (!all) return 0; crops.forEach((q, j) => { if (j !== 5) same += (q.n / all) ** 2; }); return clamp01(all / 500) * clamp01((1 - same) / .7) * dirtOf(smoke); }
/** Rooms on farms. */
export const roomsOf = (tiles, year, sight) => tiles / 16 * era.rooms(year) * (.4 + .6 * sight);
/** Where the country is going, 0..1: harvests, the table, smoke, land lost in five years, and whether it is kept. */
export const goalOf = (c, taste, smoke) => { const y = k => c.crops[k - 1].y, tiles = c.crops.reduce((a, q) => a + q.n, 0), lost = (c.lost || []).reduce((a, b) => a + b, 0); return clamp01(.12 + .55 * (.3 * y(1) + .4 * y(2) + .3 * y(4)) + (c.land === 'tutelata' ? .18 : 0) + .15 * taste - .2 * clamp01(smoke / 90) - .25 * clamp01(lost / Math.max(80, tiles) / 1.2)); };
/** What a farmer is paid for a tile that becomes something else: three years of it, the plants (half of a greenhouse goes with him), and the old olives nobody can buy again. */
export const landPrice = v => { const c = v & 15; if (!c || c >= FALLOW) return 0; return worth(c) * L.paid + HA * CROPS[c].plant / 100 * (c === 6 ? .5 : 1) + (c === 4 ? OLD[ageOf(v)] ?? 0 : 0); };
/** Nothing in the first two years of the system, all of it six years later; three times where the fields are kept. */
export const landLaw = state => clamp01((state.totalDays - (state.country.since ?? 0) - GRACE) / FULL) * (state.country.land === 'tutelata' ? KEEP : 1);

/** What is worth living beside: every crop but the greenhouses, not the fallow. By the byte of world.farm. */
const GOOD = Uint8Array.from({ length: 256 }, (_, v) => { const c = v & 15; return c && c < FALLOW && c !== 6 ? 1 : 0; });
/** Beside the fields homes are worth more: up to six points within two tiles, by how many of the twenty-five tiles around are worked. Greenhouses are not looked at with love. Two running sums, so that a tile costs the same in a town and in a region. */
export function beside(sim, layer) {
  const w = sim.world, n = w.size, A = sim.area, { farm, bld, zone } = w, W = A.x1 - A.x0, sum = new Uint8Array(W), k = (sim.state.country.land === 'tutelata' ? 1.3 : 1) * L.value * .4 / 10;
  const add = (y, d) => { if (y < A.y0 || y >= A.y1) return; for (let x = 0, i = y * n + A.x0; x < W; x++, i++) if (farm[i]) sum[x] += d * GOOD[farm[i]]; }; add(A.y0, 1); add(A.y0 + 1, 1);
  for (let y = A.y0; y < A.y1; y++) { add(y + 2, 1); add(y - 3, -1); let r = sum[0] + (W > 1 ? sum[1] : 0); for (let x = 0, i = y * n + A.x0; x < W; x++, i++) { if (x + 2 < W) r += sum[x + 2]; if (x > 2) r -= sum[x - 3]; if (r && layer[i] && (bld[i] || zone[i])) layer[i] = Math.min(255, layer[i] + Math.floor(k * Math.min(10, r) + grain(w, x + A.x0, y))); } }
}

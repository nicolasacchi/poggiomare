// Drinking water: pumps, desalination, towers with real storage, pipes with a three-tile reach, seasons.
import { UNDER, WATER } from '../constants.js';
import { defOf, occupancy } from './shared.js';
import { clamp, clamp01, inTurns, wipe, copy, sameOver } from './util.js';
import { floodAll } from './power.js';

const REACH = 3;

export function pumpOutput(sim, b, d = defOf(b.type)) {
  const { world, state } = sim, n = sim.n;
  if ((!b.powered && d.power < 0) || b.abandoned) return 0;
  if (b.type === 'w_desal') return b.clogged > state.totalDays ? d.water * 0.3 : d.water * (b.legacy || 1);
  if (b.type === 'w_fog') return d.water * ({ fog: 1.6, rain: 1.2, storm: 1, snow: 0.8, cloudy: 1, wind: 0.55 }[state.weather.type] ?? 0.45) * (0.7 + 0.5 * state.weather.wetness);
  if (d.cat !== 'water') return d.water * (0.55 + 0.6 * state.weather.wetness); // cisterns and water wheels need no current
  let fresh = 0;
  for (let y = b.y - 1; y <= b.y + b.h; y++) for (let x = b.x - 1; x <= b.x + b.w; x++)
    if (world.inb(x, y) && world.water[y * n + x] === WATER.FRESH) fresh++;
  const above = Math.max(0, world.minH(b.x, b.y) - world.seaLevel);
  const table = clamp(1.05 - above * 0.05, 0.35, 1);              // the water table is harder to reach uphill
  const season = 0.55 + 0.7 * state.weather.wetness;              // wetness: rolling rainfall 0..1
  const dirty = 1 - 0.45 * clamp01(world.pollution[b.y * n + b.x] / 200) * (1 - (sim.treatment || 0));
  return d.water * (b.legacy || 1) * (table * season + Math.min(3, fresh) * 0.9 * (0.75 + 0.35 * state.weather.wetness)) * dirty;
}
/** What the season and the ordinances do to every tap in town. */
export const thirst = sim => (sim.state.weather.season === 'summer' ? 1.15 : 1) * Math.max(0.3, 1 + sim.fx.water);
export function waterNeed(sim, b, d, k = thirst(sim)) {
  if (d.water >= 0 || b.abandoned) return 0;
  const load = d.g ? (0.3 + 0.7 * occupancy(b, d)) * (0.6 + 0.2 * (b.level || 1)) * 0.2 : 1;
  return -d.water * load * k;
}

function samePipes(cond, under, own, n, A) { let same = true; for (let y = A.y0; y < A.y1; y++) for (let i = y * n + A.x0, to = y * n + A.x1; i < to; i++) { const c = under[i] & UNDER.PIPE || own[i] ? 1 : 0; if (cond[i] !== c) { cond[i] = c; same = false; } } return same; }
function widen(n, comp, q, k, to, tail, A) {
  for (; k < to; k++) {
    const i = q[k], x = i % n, y = (i / n) | 0, c = comp[i];
    for (let yy = Math.max(A.y0, y - 1); yy <= Math.min(A.y1 - 1, y + 1); yy++) for (let xx = Math.max(A.x0, x - 1); xx <= Math.min(A.x1 - 1, x + 1); xx++) { const j = yy * n + xx; if (!comp[j]) { comp[j] = c; q[tail++] = j; } }
  }
  return tail;
}
// The network that serves a building: the first of its tiles within reach of a pipe.
function mainOf(b, comp, n) { for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) { const c = comp[y * n + x]; if (c) return c; } return 0; }
function* sumThirst(sim, comp, dem) { let t = 0; const n = sim.n, k = thirst(sim); yield* inTurns(sim.world.buildings.values(), 400, b => { const d = defOf(b.type); if (d && d.water < 0) { const w = waterNeed(sim, b, d, k); dem[mainOf(b, comp, n)] += w; t += w; } }); return t; }
// Shortages hit a stable, spread-out subset of buildings (low pressure), not random flicker.
// `out` already tells which land is reached: what stands on it now speaks for its own tiles.
function* openTaps(sim, comp, ratio, out) {
  const { world, game, n } = sim, k = thirst(sim); let unserved = 0;
  yield* inTurns(world.buildings.values(), 400, b => {
    const d = defOf(b.type); if (!d) return;
    const c = mainOf(b, comp, n), ok = c > 0 && (ratio[c] >= 0.999 || (d.cat === 'service' ? ratio[c] > 0.15 : (((b.x - world.ox) * 73 + (b.y - world.oy) * 151) % 97 + 97) % 97 / 97 < ratio[c] - 0.02));
    if (!ok && d.water < 0) unserved += waterNeed(sim, b, d, k);
    if (!!b.watered !== ok) { b.watered = ok; game.changeBuilding(b, { watered: ok }); }
    const v = ok ? 1 : 0; for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) out[y * n + x] = v;
  });
  return unserved;
}
function markWet(comp, wet, out, from, to) { for (let i = from; i < to; i++) out[i] = wet[comp[i]]; }
// Pipes, pumps and towers that touch, plus the land they serve. Rebuilt only when one of them has changed.
function* waterGrid(sim, seeds) {
  const { under } = sim.world, n = sim.n, G = sim.mains, { comp, q, cond, from } = G, own = sim.mark, A = sim.area;
  wipe(own, n, A);                                                     // footprint tiles of pumps and towers conduct
  let same = G.ready && from.length === seeds.length / 3;
  for (let s = 0; s < seeds.length; s += 3) {
    if (from[s / 3] !== seeds[s]) { same = false; from[s / 3] = seeds[s]; }
    const b = seeds[s + 2]; if (b) for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) own[y * n + x] = 1;
  }
  from.length = seeds.length / 3;
  if ((yield* sameOver(sim.area, B => samePipes(cond, under, own, n, B))) && same) return;
  G.ready = false; wipe(comp, n, A); yield;
  let [nc, tail] = yield* floodAll(n, from, G);
  yield;
  // grow the served area three tiles around every wet tile, nearest network wins
  let first = 0, to = tail;
  for (let r = 1; r <= REACH; r++) {
    for (let k = first; k < to; k += 4000) { tail = widen(n, comp, q, k, Math.min(to, k + 4000), tail, A); yield; }
    first = to; to = tail;
  }
  G.nc = nc; G.ready = true;
}

// move = false: a mere refresh after an edit, during which no time passes and towers neither fill nor empty.
export function* waterTask(sim, move = true) {
  const { world, state } = sim, n = sim.n, G = sim.mains, comp = G.comp;
  const seeds = sim.pSeeds; seeds.length = 0;                      // [tile, flow, building] triples
  for (const b of world.buildings.values()) {
    const d = defOf(b.type);
    if (!d || !(d.water > 0 || d.storage)) continue;
    b.output = d.water > 0 ? pumpOutput(sim, b, d) : 0;
    seeds.push(b.y * n + b.x, b.output, b);
  }
  const imports = sim.dealFlow('water', 'buy');
  for (let s = 0; s < 4; s++) if (imports[s] > 0 && sim.linkTile.pipe[s] >= 0) seeds.push(sim.linkTile.pipe[s], imports[s], null);
  yield* waterGrid(sim, seeds);
  yield;
  const nc = G.nc, sup = sim.cA, dem = sim.cB, stored = sim.cD, room = sim.cE;
  sup.length = dem.length = stored.length = room.length = 0;
  for (let c = 0; c <= nc; c++) { sup.push(0); dem.push(0); stored.push(0); room.push(0); }
  let supply = 0;
  for (let s = 0; s < seeds.length; s += 3) {
    const c = comp[seeds[s]], b = seeds[s + 2], cap = b ? defOf(b.type).storage || 0 : 0;
    sup[c] += seeds[s + 1]; supply += seeds[s + 1];
    if (cap) { b.stored = clamp(b.stored || 0, 0, cap); stored[c] += b.stored; room[c] += cap - b.stored; }
  }
  const demand = yield* sumThirst(sim, comp, dem);
  yield;
  const exports = sim.dealFlow('water', 'sell');
  for (let s = 0; s < 4; s++) if (exports[s] > 0) {
    const t = sim.linkTile.pipe[s], c = t >= 0 ? comp[t] : 0, ok = c > 0 && sup[c] + stored[c] / sim.waterEvery >= exports[s] * 0.999;
    if (ok) sup[c] -= exports[s];
    sim.dealStatus('water', 'sell', s, ok);
  }
  // Towers: one storage unit covers one unit of demand for one month (30 days).
  const span = sim.waterEvery / 30, ratio = sim.cF, flow = sim.cG;
  ratio.length = flow.length = 0;
  for (let c = 0; c <= nc; c++) {
    if (!c) { ratio.push(0); flow.push(0); continue; }
    const net = (sup[c] - dem[c]) * span;
    if (net >= 0) { ratio.push(1); flow.push(room[c] > 0 ? Math.min(1, net / room[c]) : 0); }
    else { const use = Math.min(stored[c], -net); flow.push(stored[c] > 0 ? -use / stored[c] : 0); ratio.push(dem[c] > 0 ? clamp01((sup[c] + use / span) / dem[c]) : 1); }
  }
  let total = 0, cap = 0;
  for (let s = 2; s < seeds.length; s += 3) {
    const b = seeds[s], d = b && defOf(b.type);
    if (!d?.storage) continue;
    const f = flow[comp[b.y * n + b.x]] || 0;
    if (move) b.stored = f >= 0 ? b.stored + (d.storage - b.stored) * f : b.stored * (1 + f);
    total += b.stored; cap += d.storage;
  }
  yield;
  const wet = sim.cC, out = sim.mark; wet.length = 0; for (let c = 0; c <= nc; c++) wet.push(c && ratio[c] > 0 && (sup[c] > 0 || stored[c] > 0) ? 1 : 0);
  const A = sim.area; for (let y = A.y0; y < A.y1; y++) { markWet(comp, wet, out, y * n + A.x0, y * n + A.x1); if ((y & 63) === 63) yield; }
  const unserved = yield* openTaps(sim, comp, ratio, out);
  copy(world.watered, out, n, A); yield;
  const W = state.water;
  W.supply = supply; W.demand = demand; W.stored = total; W.storage = cap; W.unserved = unserved; W.shortage = demand > 0 ? unserved / demand : 0;
}

// Share of the city's sewage that is treated, 0..1.
export function treatmentLevel(sim) {
  let k = 0;
  for (const b of sim.world.buildings.values()) { const d = defOf(b.type), t = d.treat || (b.type === 'w_treat' ? d.capacity : 0); if (t && !b.abandoned && (b.powered || d.power >= 0)) k += t; }
  return clamp01(k / Math.max(4000, sim.state.population));
}

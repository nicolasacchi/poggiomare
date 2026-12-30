// Electricity: flood through wires, buildings and zoned land; brownouts when a grid is short; plant ageing.
import { NET } from '../constants.js';
import { defOf, isPlant, occupancy } from './shared.js';
import { clamp, clamp01, florins, inTurns, wipe, copy, sameOver } from './util.js';

const LIFE_WARN = 0.9;

export function plantOutput(sim, b, d = defOf(b.type)) {
  const { state, world } = sim, w = state.weather;
  let k = 1;
  if (d.life) { const a = sim.ageYears(b) / d.life; if (a > 0.75) k *= 1 - 0.35 * clamp01((a - 0.75) / 0.25); }
  switch (b.type) {
    case 'pp_wind': k *= clamp(0.25 + w.wind * 1.1, 0, 1.25) * (0.75 + 0.05 * Math.max(0, world.minH(b.x, b.y) - world.seaLevel)); break;
    case 'pp_solar': k *= { clear: 1, heat: 1.05, wind: 0.95, cloudy: 0.55, fog: 0.4, rain: 0.35, storm: 0.2, snow: 0.3 }[w.type] * { summer: 1.15, spring: 1, autumn: 0.8, winter: 0.62 }[w.season]; break;
    case 'pp_hydro': k *= 0.6 + 0.8 * w.wetness; break;
    case 'pp_tidal': k *= (0.9 + 0.1 * Math.sin(state.totalDays * 2 * Math.PI / 15)) * (b.clogged > state.totalDays ? 0.4 : 1); break;
    case 'pp_wave': k *= clamp(0.35 + w.wind * 1.5, 0.2, 1.7) * (b.clogged > state.totalDays ? 0.6 : 1); break;
    case 'g_incin': k *= clamp01(b.burn ?? 0); break;
  }
  return d.power * (b.legacy || 1) * Math.max(0, k) * (sim.modern?.output(b, w.wind) ?? 1);
}

/** What the season, the year and the ordinances do to every meter in town. */
export function powerClimate(sim, k = {}) {
  const { state } = sim, s = state.weather.season;
  // heating by night lights in the early years, air conditioning later on
  const climate = s === 'winter' ? 1.08 : s === 'summer' ? (state.year >= 1965 ? 1.12 : 0.96) : 1;
  const era = state.year < 1950 ? 0.6 + 0.4 * (state.year - 1900) / 50 : 1;
  const m = sim.modern; k.climate = climate; k.era = era; k.law = Math.max(0.3, 1 + sim.fx.power);
  k.R = m?.sectorLoad('R') ?? 1; k.C = m?.sectorLoad('C') ?? 1; k.I = m?.sectorLoad('I') ?? 1; k.S = m?.sectorLoad('S') ?? 1; return k;
}
const now = {};
export function powerNeed(sim, b, d, k = powerClimate(sim, now)) {
  if (d.power >= 0 || b.abandoned || b.shut) return 0;
  const load = d.g ? (0.35 + 0.65 * occupancy(b, d)) * (0.6 + 0.2 * (b.level || 1)) * 0.2 * k.era : 1;
  return -d.power * load * k.climate * k.law * (d.sector === 'R' ? k.R : d.sector === 'C' ? k.C : d.sector === 'I' ? k.I : d.timed ? sim.modern?.load(b) ?? 1 : k.S);
}

// Heavy loops live in plain functions: engines compile those while they run, generators only between calls.
function sameWires(cond, bld, zone, net, n, A) { let same = true; for (let y = A.y0; y < A.y1; y++) for (let i = y * n + A.x0, to = y * n + A.x1; i < to; i++) { const c = bld[i] || zone[i] || net[i] & NET.WIRE ? 1 : 0; if (cond[i] !== c) { cond[i] = c; same = false; } } return same; }
function* sumNeeds(sim, comp, cDemand) { const n = sim.n, k = powerClimate(sim); yield* inTurns(sim.world.buildings.values(), 400, b => { const d = defOf(b.type); if (d && d.power < 0) cDemand[comp[b.y * n + b.x]] += powerNeed(sim, b, d, k); }); }
function* switchLights(sim) {
  const { world, game, n } = sim, { powered } = world;
  yield* inTurns(world.buildings.values(), 400, b => { const p = powered[b.y * n + b.x] === 1 && !b.shut; if (!!b.powered !== p) { b.powered = p; game.changeBuilding(b, { powered: p }); } });
}
// A short network: essential services first, then whoever is closer to the plant.
function ration(sim, on, q, from, end, left) {
  const { world, n } = sim, { bld } = world, climate = powerClimate(sim); let served = 0, unserved = 0;
  for (let pass = 0; pass < 2; pass++) for (let k = from; k < end; k++) {
    const i = q[k], id = bld[i];
    if (!id) { if (pass && left > 0.01) on[i] = 1; continue; }
    const b = world.buildings.get(id);
    if (!b || b.y * n + b.x !== i) continue;
    const d = defOf(b.type), vital = d.cat === 'service' || d.cat === 'water';
    if ((pass === 0) !== vital) continue;
    const need = powerNeed(sim, b, d, climate);
    if (left >= need) { left -= need; served += need; for (let yy = b.y; yy < b.y + b.h; yy++) for (let xx = b.x; xx < b.x + b.w; xx++) on[yy * n + xx] = 1; } else unserved += need;
  }
  return [served, unserved];
}
function flood(n, cond, comp, q, nc, head, tail, max) {
  const N = n * n;
  while (head < tail && max-- > 0) {
    const i = q[head++], x = i % n;
    if (x > 0 && cond[i - 1] && !comp[i - 1]) { comp[i - 1] = nc; q[tail++] = i - 1; }
    if (x < n - 1 && cond[i + 1] && !comp[i + 1]) { comp[i + 1] = nc; q[tail++] = i + 1; }
    if (i >= n && cond[i - n] && !comp[i - n]) { comp[i - n] = nc; q[tail++] = i - n; }
    if (i < N - n && cond[i + n] && !comp[i + n]) { comp[i + n] = nc; q[tail++] = i + n; }
  }
  flood.head = head; return tail;
}
/** Labels everything joined to the seeds in cond; yields every few thousand tiles. Returns [components, tiles]. */
export function* floodAll(n, seeds, { cond, comp, q, start }) {
  let tail = 0, nc = 0; start.length = 0; start.push(0);
  for (const i0 of seeds) {
    if (comp[i0]) continue;
    comp[i0] = ++nc; start.push(tail); let head = tail; q[tail++] = i0;
    while (head < tail) { tail = flood(n, cond, comp, q, nc, head, tail, 6000); head = flood.head; if (head < tail) yield; }
  }
  start.push(tail); return [nc, tail];
}
// Which tiles hang together. The flood is repeated only when something that conducts, or a source, has changed:
// a plain comparison of the map costs a few microseconds, a full flood of a big city several milliseconds.
function* powerGrid(sim, seeds) {
  const { bld, zone, net } = sim.world, n = sim.n, G = sim.grid, { comp, cond, from } = G;
  let same = G.ready && from.length === seeds.length / 2;
  for (let s = 0; s < seeds.length; s += 2) if (from[s / 2] !== seeds[s]) { same = false; from[s / 2] = seeds[s]; }
  from.length = seeds.length / 2;
  if (!(yield* sameOver(sim.area, B => sameWires(cond, bld, zone, net, n, B))) || !same) { G.ready = false; } else return;
  wipe(comp, n, sim.area); yield;
  [G.nc] = yield* floodAll(n, from, G); G.ready = true;
}

export function* powerTask(sim) {
  const { world, state } = sim, n = sim.n, { powered } = world, G = sim.grid, { comp, q } = G;
  const seeds = sim.pSeeds; seeds.length = 0;
  const dark = state.totalDays < (state.blackoutUntil || 0);
  let capacity = 0;
  for (const b of world.buildings.values()) {
    const d = defOf(b.type);
    if (!d || !isPlant(d) || b.abandoned) continue;
    const out = dark ? 0 : plantOutput(sim, b, d);
    b.output = out; capacity += out;
    seeds.push(b.y * n + b.x, out);
  }
  yield;
  const imports = sim.dealFlow('power', 'buy');
  for (let s = 0; s < 4; s++) if (imports[s] > 0 && sim.linkTile.wire[s] >= 0 && !dark) { seeds.push(sim.linkTile.wire[s], imports[s]); capacity += imports[s]; }
  yield* powerGrid(sim, seeds);
  yield;
  const nc = G.nc, cSupply = sim.cA, cDemand = sim.cB; cSupply.length = cDemand.length = 0;
  for (let c = 0; c <= nc; c++) { cSupply.push(0); cDemand.push(0); }
  for (let s = 0; s < seeds.length; s += 2) cSupply[comp[seeds[s]]] += seeds[s + 1];
  yield* sumNeeds(sim, comp, cDemand);
  // contracted exports are served first; failing them is recorded as a breach
  const exports = sim.dealFlow('power', 'sell');
  for (let s = 0; s < 4; s++) if (exports[s] > 0) {
    const t = sim.linkTile.wire[s], c = t >= 0 ? comp[t] : 0;
    const ok = c > 0 && cSupply[c] >= exports[s] * 0.999;
    if (ok) cSupply[c] -= exports[s];
    sim.dealStatus('power', 'sell', s, ok);
  }
  yield;
  const on = sim.mark; wipe(on, n, sim.area);
  let served = 0, unserved = cDemand[0];
  for (let c = 1; c <= nc; c++) {
    const left = cSupply[c], live = left > 0, end = G.start[c + 1];
    if (cDemand[c] <= left || !live) { // plenty for everybody, or nothing at all
      if (live) { for (let k = G.start[c]; k < end; k++) on[q[k]] = 1; served += cDemand[c]; } else unserved += cDemand[c];
      continue;
    }
    const [yes, no] = ration(sim, on, q, G.start[c], end, left); served += yes; unserved += no;
    yield;
  }
  copy(powered, on, n, sim.area);
  yield;
  yield* switchLights(sim);
  const P = state.power, demand = served + unserved;
  P.capacity = capacity; P.supply = capacity; P.demand = demand; P.unserved = unserved;
  P.shortage = demand > 0 ? unserved / demand : 0;
}

// Monthly: wear, planned replacement, and what happens when nobody plans.
export function agePlants(sim) {
  const { state, game } = sim, load = state.power.capacity > 0 ? clamp01(state.power.demand / state.power.capacity) : 0;
  for (const b of [...sim.world.buildings.values()]) {
    const d = defOf(b.type);
    if (!d || !isPlant(d) || !d.life) continue;
    // running flat out wears machinery faster
    if (load > 0.95) b.wear = (b.wear || 0) + 1 / 24;
    const age = sim.ageYears(b), left = d.life - age;
    if (left <= d.life * (1 - LIFE_WARN) && !b.warned) {
      b.warned = true;
      sim.report('plantOld', { x: b.x, y: b.y, name: d.name, years: Math.max(1, Math.ceil(left)) }, 'bad');
    }
    if (left > 0) continue;
    if (state.settings.autoReplace !== false && (state.sandbox || state.funds >= d.cost)) {
      sim.charge('rebuild', d.cost);
      b.wear = 0; b.warned = false; b.built = state.year; b.builtDay = state.totalDays;
      game.changeBuilding(b, { built: b.built });
      sim.report('plantReplaced', { x: b.x, y: b.y, name: d.name, cost: florins(d.cost) }, 'neutral');
      continue;
    }
    if (sim.rng.chance(clamp(0.04 + (age - d.life) * 0.05, 0, 0.6))) explodePlant(sim, b, d);
  }
}
export function explodePlant(sim, b, d = defOf(b.type)) {
  const { game } = sim, x = b.x + (b.w >> 1), y = b.y + (b.h >> 1);
  sim.report('plantExplodes', { x, y, name: d.name }, 'bad');
  if (b.type === 'pp_nuclear') { game.triggerDisaster('meltdown', x, y); if (!sim.world.buildings.has(b.id)) return; }
  game.removeBuilding(b.id, { rubble: true });
  if (!/^pp_(solar|wind|wave|tidal|offshore)$/.test(b.type)) game.triggerDisaster('fire', x, y);
  sim.dirtyUtilities = true;
}

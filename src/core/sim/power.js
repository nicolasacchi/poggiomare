// Electricity: flood through wires, buildings and zoned land; brownouts when a grid is short; plant ageing.
import { NET } from '../constants.js';
import { defOf, isPlant, occupancy } from './shared.js';
import { clamp, clamp01, florins } from './util.js';

const LIFE_WARN = 0.9;

export function plantOutput(sim, b, d = defOf(b.type)) {
  const { state, world } = sim, w = state.weather;
  let k = 1;
  if (d.life) { const a = sim.ageYears(b) / d.life; if (a > 0.75) k *= 1 - 0.35 * clamp01((a - 0.75) / 0.25); }
  switch (b.type) {
    case 'pp_wind': k *= clamp(0.25 + w.wind * 1.1, 0, 1.25) * (0.75 + 0.05 * Math.max(0, world.minH(b.x, b.y) - world.seaLevel)); break;
    case 'pp_solar': k *= { clear: 1, heat: 1.05, wind: 0.95, cloudy: 0.55, fog: 0.4, rain: 0.35, storm: 0.2, snow: 0.3 }[w.type] * { summer: 1.15, spring: 1, autumn: 0.8, winter: 0.62 }[w.season]; break;
    case 'pp_hydro': k *= 0.6 + 0.8 * w.wetness; break;
    case 'pp_tidal': k *= 0.9 + 0.1 * Math.sin(state.totalDays * 2 * Math.PI / 15); break;
    case 'g_incin': k *= clamp01(b.burn ?? 0); break;
  }
  return d.power * Math.max(0, k);
}

export function powerNeed(sim, b, d) {
  if (d.power >= 0 || b.abandoned) return 0;
  const { state } = sim, s = state.weather.season;
  // heating by night lights in the early years, air conditioning later on
  const climate = s === 'winter' ? 1.08 : s === 'summer' ? (state.year >= 1965 ? 1.12 : 0.96) : 1;
  const era = state.year < 1950 ? 0.6 + 0.4 * (state.year - 1900) / 50 : 1;
  const load = d.g ? (0.35 + 0.65 * occupancy(b, d)) * (0.6 + 0.2 * (b.level || 1)) * 0.2 * era : 1;
  return -d.power * load * climate * Math.max(0.3, 1 + sim.fx.power);
}

export function* powerTask(sim) {
  const { world, state, game } = sim, n = sim.n, N = n * n, { bld, zone, net, powered } = world;
  const comp = sim.pComp, q = sim.queue;
  comp.fill(0); yield;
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
  const imports = sim.dealFlow('power', 'buy');
  for (let s = 0; s < 4; s++) if (imports[s] > 0 && sim.linkTile.wire[s] >= 0 && !dark) { seeds.push(sim.linkTile.wire[s], imports[s]); capacity += imports[s]; }
  yield;
  let tail = 0, nc = 0;
  const cSupply = sim.cA, cDemand = sim.cB, cStart = sim.cC;
  cSupply.length = cDemand.length = cStart.length = 0; cSupply.push(0); cDemand.push(0); cStart.push(0);
  for (let s = 0; s < seeds.length; s += 2) {
    const i0 = seeds[s];
    if (comp[i0]) { cSupply[comp[i0]] += seeds[s + 1]; continue; }
    nc++; cSupply.push(seeds[s + 1]); cDemand.push(0); cStart.push(tail);
    comp[i0] = nc; q[tail] = i0;
    let head = tail++, count = 0;
    while (head < tail) {
      const i = q[head++], x = i % n;
      const id = bld[i];
      if (id) { const b = world.buildings.get(id); if (b && b.y * n + b.x === i) cDemand[nc] += powerNeed(sim, b, defOf(b.type)); }
      if (x > 0 && !comp[i - 1] && (bld[i - 1] || zone[i - 1] || net[i - 1] & NET.WIRE)) { comp[i - 1] = nc; q[tail++] = i - 1; }
      if (x < n - 1 && !comp[i + 1] && (bld[i + 1] || zone[i + 1] || net[i + 1] & NET.WIRE)) { comp[i + 1] = nc; q[tail++] = i + 1; }
      if (i >= n && !comp[i - n] && (bld[i - n] || zone[i - n] || net[i - n] & NET.WIRE)) { comp[i - n] = nc; q[tail++] = i - n; }
      if (i < N - n && !comp[i + n] && (bld[i + n] || zone[i + n] || net[i + n] & NET.WIRE)) { comp[i + n] = nc; q[tail++] = i + n; }
      if ((++count & 4095) === 0) yield;
    }
  }
  cStart.push(tail);
  // contracted exports are served first; failing them is recorded as a breach
  const exports = sim.dealFlow('power', 'sell');
  for (let s = 0; s < 4; s++) if (exports[s] > 0) {
    const t = sim.linkTile.wire[s], c = t >= 0 ? comp[t] : 0;
    const ok = c > 0 && cSupply[c] >= exports[s] * 0.999;
    if (ok) cSupply[c] -= exports[s];
    sim.dealStatus('power', 'sell', s, ok);
  }
  yield;
  const on = sim.mark; on.fill(0);
  let served = 0, demand = 0, unserved = 0;
  for (let c = 1; c <= nc; c++) {
    let left = cSupply[c]; const short = cDemand[c] > left;
    for (let pass = short ? 0 : 1; pass < 2; pass++) for (let k = cStart[c]; k < cStart[c + 1]; k++) {
      const i = q[k], id = bld[i];
      if (!id) { if (pass) on[i] = left > 0.01 || !short ? (cSupply[c] > 0 ? 1 : 0) : 0; continue; }
      const b = world.buildings.get(id);
      if (!b || b.y * n + b.x !== i) continue;
      const d = defOf(b.type), vital = d.cat === 'service' || d.cat === 'water';
      if (short && (pass === 0) !== vital) continue;
      const need = powerNeed(sim, b, d);
      let ok = cSupply[c] > 0;
      if (short) { ok = left >= need && cSupply[c] > 0; if (ok) left -= need; }
      if (ok) served += need; else unserved += need;
      if (ok) for (let yy = b.y; yy < b.y + b.h; yy++) for (let xx = b.x; xx < b.x + b.w; xx++) on[yy * n + xx] = 1;
      if (!short) left -= need;
    }
    yield;
  }
  let changed = false;
  for (let i = 0; i < N; i++) if (powered[i] !== on[i]) { powered[i] = on[i]; changed = true; }
  yield;
  for (const b of world.buildings.values()) {
    const p = powered[b.y * n + b.x] === 1, d = defOf(b.type);
    if (!d) continue;
    if (!comp[b.y * n + b.x]) unserved += powerNeed(sim, b, d);
    if (!!b.powered !== p) { b.powered = p; game.changeBuilding(b, { powered: p }); }
  }
  demand = served + unserved;
  const P = state.power;
  P.capacity = capacity; P.supply = capacity; P.demand = demand; P.unserved = unserved;
  P.shortage = demand > 0 ? unserved / demand : 0;
  if (changed) sim.dirtyFields = true;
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
  const { game } = sim, x = b.x + (d.w >> 1), y = b.y + (d.h >> 1);
  sim.report('plantExplodes', { x, y, name: d.name }, 'bad');
  if (b.type === 'pp_nuclear') { game.triggerDisaster('meltdown', x, y); if (!sim.world.buildings.has(b.id)) return; }
  game.removeBuilding(b.id, { rubble: true });
  if (b.type !== 'pp_solar') game.triggerDisaster('fire', x, y);
  sim.dirtyUtilities = true;
}

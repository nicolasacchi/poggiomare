// Drinking water: pumps, desalination, towers with real storage, pipes with a three-tile reach, seasons.
import { UNDER, WATER } from '../constants.js';
import { defOf, occupancy } from './shared.js';
import { clamp, clamp01 } from './util.js';

const REACH = 3;

export function pumpOutput(sim, b, d = defOf(b.type)) {
  const { world, state } = sim, n = sim.n;
  if (!b.powered || b.abandoned) return 0;
  if (b.type === 'w_desal') return d.water;
  let fresh = 0;
  for (let y = b.y - 1; y <= b.y + d.h; y++) for (let x = b.x - 1; x <= b.x + d.w; x++)
    if (world.inb(x, y) && world.water[y * n + x] === WATER.FRESH) fresh++;
  const above = Math.max(0, world.minH(b.x, b.y) - world.seaLevel);
  const table = clamp(1.05 - above * 0.05, 0.35, 1);              // the water table is harder to reach uphill
  const season = 0.55 + 0.7 * state.weather.wetness;              // wetness: rolling rainfall 0..1
  const dirty = 1 - 0.45 * clamp01(world.pollution[b.y * n + b.x] / 200) * (1 - (sim.treatment || 0));
  return d.water * (table * season + Math.min(3, fresh) * 0.9 * (0.75 + 0.35 * state.weather.wetness)) * dirty;
}
export function waterNeed(sim, b, d) {
  if (d.water >= 0 || b.abandoned) return 0;
  const summer = sim.state.weather.season === 'summer' ? 1.15 : 1;
  const load = d.g ? (0.3 + 0.7 * occupancy(b, d)) * (0.6 + 0.2 * (b.level || 1)) * 0.2 : 1;
  return -d.water * load * summer * Math.max(0.3, 1 + sim.fx.water);
}

export function* waterTask(sim) {
  const { world, state, game } = sim, n = sim.n, N = n * n, { under, bld, watered } = world;
  const comp = sim.pComp, q = sim.queue, dist = sim.mark;
  comp.fill(0); dist.fill(0); yield;
  const seeds = sim.pSeeds; seeds.length = 0;
  const own = sim.wOwn; own.clear();                                // footprint tiles of pumps and towers conduct
  for (const b of world.buildings.values()) {
    const d = defOf(b.type);
    if (!d || d.cat !== 'water' || b.type === 'w_treat') continue;
    const out = d.water > 0 ? pumpOutput(sim, b, d) : 0;
    b.output = out;
    for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) own.add(y * n + x);
    seeds.push(b.y * n + b.x, out, b.id);
  }
  const imports = sim.dealFlow('water', 'buy');
  for (let s = 0; s < 4; s++) if (imports[s] > 0 && sim.linkTile.pipe[s] >= 0) seeds.push(sim.linkTile.pipe[s], imports[s], 0);
  yield;
  const sup = sim.cA, dem = sim.cB, start = sim.cC, stored = sim.cD, room = sim.cE;
  sup.length = dem.length = start.length = stored.length = room.length = 0;
  sup.push(0); dem.push(0); start.push(0); stored.push(0); room.push(0);
  let nc = 0, tail = 0, supply = 0;
  const wet = i => (under[i] & UNDER.PIPE) !== 0 || own.has(i);
  for (let s = 0; s < seeds.length; s += 3) {
    const i0 = seeds[s]; let c = comp[i0];
    if (!c) {
      c = ++nc; sup.push(0); dem.push(0); stored.push(0); room.push(0); start.push(tail);
      comp[i0] = c; q[tail] = i0;
      let head = tail++;
      while (head < tail) {
        const i = q[head++], x = i % n;
        if (x > 0 && !comp[i - 1] && wet(i - 1)) { comp[i - 1] = c; q[tail++] = i - 1; }
        if (x < n - 1 && !comp[i + 1] && wet(i + 1)) { comp[i + 1] = c; q[tail++] = i + 1; }
        if (i >= n && !comp[i - n] && wet(i - n)) { comp[i - n] = c; q[tail++] = i - n; }
        if (i < N - n && !comp[i + n] && wet(i + n)) { comp[i + n] = c; q[tail++] = i + n; }
      }
    }
    sup[c] += seeds[s + 1]; supply += seeds[s + 1];
    const b = seeds[s + 2] ? world.buildings.get(seeds[s + 2]) : null, cap = b ? defOf(b.type).storage || 0 : 0;
    if (cap) { b.stored = clamp(b.stored || 0, 0, cap); stored[c] += b.stored; room[c] += cap - b.stored; }
  }
  yield;
  // grow the served area three tiles around every wet tile, nearest network wins
  let from = 0, to = tail;
  for (let r = 1; r <= REACH; r++) {
    for (let k = from; k < to; k++) {
      const i = q[k], x = i % n, y = (i / n) | 0, c = comp[i];
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const xx = x + dx, yy = y + dy;
        if (xx < 0 || yy < 0 || xx >= n || yy >= n) continue;
        const j = yy * n + xx;
        if (!comp[j]) { comp[j] = c; q[tail++] = j; }
      }
      if ((k & 2047) === 2047) yield;
    }
    from = to; to = tail;
  }
  yield;
  let demand = 0, unserved = 0;
  const netOf = b => { for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) { const c = comp[y * n + x]; if (c) return c; } return 0; };
  for (const b of world.buildings.values()) { const d = defOf(b.type); if (!d) continue; const w = waterNeed(sim, b, d); if (w) { const c = netOf(b); dem[c] += w; demand += w; } }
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
  for (const b of world.buildings.values()) {
    const d = defOf(b.type);
    if (!d || !d.storage) continue;
    const f = flow[comp[b.y * n + b.x]] || 0;
    b.stored = f >= 0 ? b.stored + (d.storage - b.stored) * f : b.stored * (1 + f);
    total += b.stored; cap += d.storage;
  }
  yield;
  // Shortages hit a stable, spread-out subset of buildings (low pressure), not random flicker.
  const lim = sim.cA; for (let c = 0; c <= nc; c++) lim[c] = ratio[c];
  for (const b of world.buildings.values()) {
    const d = defOf(b.type); if (!d) continue;
    const c = netOf(b), need = waterNeed(sim, b, d), vital = d.cat === 'service';
    const h = ((b.x * 73 + b.y * 151) % 97) / 97;
    const ok = c > 0 && (ratio[c] >= 0.999 || (vital ? ratio[c] > 0.15 : h < ratio[c] - 0.02));
    if (!ok) unserved += need;
    dist[b.y * n + b.x] = ok ? 1 : 2;
    if (!!b.watered !== ok) { b.watered = ok; game.changeBuilding(b, { watered: ok }); }
  }
  yield;
  for (let i = 0; i < N; i++) {
    const id = bld[i]; let v = comp[i] && ratio[comp[i]] > 0 && (sup[comp[i]] > 0 || stored[comp[i]] > 0) ? 1 : 0;
    if (id) { const b = world.buildings.get(id); v = b && b.watered ? 1 : 0; }
    watered[i] = v;
  }
  const W = state.water;
  W.supply = supply; W.demand = demand; W.stored = total; W.storage = cap; W.unserved = unserved; W.shortage = demand > 0 ? unserved / demand : 0;
}

// Share of the city's sewage that is treated, 0..1.
export function treatmentLevel(sim) {
  let k = 0;
  for (const b of sim.world.buildings.values()) if (b.type === 'w_treat' && b.powered && !b.abandoned) k++;
  return clamp01(k * 9000 / Math.max(4000, sim.state.population));
}

import { wipe } from './util.js';
// Port and airport zones: facilities appear in useful clusters once a minimum area and access exist.
import { ZONE, WATER, NET } from '../constants.js';
import { defOf } from './shared.js';

export class SpecialZones {
  constructor(sim) { this.sim = sim; this.seen = new Uint8Array(sim.n * sim.n); this.clusters = []; }
  // Connected areas of the same special zone with their usefulness.
  scan() {
    const { sim, seen } = this, { world, n } = sim, N = n * n, q = sim.queue; wipe(seen, n, sim.area); this.clusters.length = 0;
    const A = sim.area; for (let y = A.y0; y < A.y1; y++) for (let s = y * n + A.x0, to = y * n + A.x1; s < to; s++) {
      const z = world.zone[s]; if (seen[s] || (z !== ZONE.PORT && z !== ZONE.AIRPORT)) continue;
      let head = 0, tail = 0; q[tail++] = s; seen[s] = 1;
      const tiles = []; let coast = 0, powered = 0, road = false, x0 = n, y0 = n, x1 = 0, y1 = 0;
      while (head < tail) {
        const i = q[head++], x = i % n, y = (i / n) | 0; tiles.push(i);
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        if (world.powered[i]) powered++;
        if (!road && sim.traffic.access[i] >= 0) road = true;
        for (let k = 0; k < 4; k++) {
          const xx = x + (k === 1) - (k === 3), yy = y + (k === 2) - (k === 0); if (xx < 0 || yy < 0 || xx >= n || yy >= n) continue;
          const j = yy * n + xx; if (world.water[j] === WATER.SEA) coast++;
          if (!seen[j] && world.zone[j] === z) { seen[j] = 1; q[tail++] = j; }
        }
      }
      const c = { zone: z, tiles, coast, powered: powered > tiles.length * 0.3, road, x0, y0, x1, y1 };
      c.min = z === ZONE.PORT ? 8 : 18;           /* the smallest areas the zoning tool accepts */ c.ok = this.problem(c) === null; this.clusters.push(c);
    }
    return this.clusters;
  }
  problem(c) {
    if (c.tiles.length < c.min) return 'small';
    if (c.zone === ZONE.PORT && c.coast < 3) return 'coast';
    if (c.zone === ZONE.AIRPORT && Math.max(c.x1 - c.x0, c.y1 - c.y0) < 5) return 'short';
    if (!c.road) return 'road';
    if (!c.powered) return 'power';
    return null;
  }
  // Working capacity of docks and runways: every link of the chain counts.
  power(sim) {
    const n = { z_runway: 0, z_terminal: 0, z_tower: 0, z_hangar: 0, z_pier: 0, z_crane: 0, z_cargo: 0 };
    for (const b of sim.world.buildings.values()) if (n[b.type] !== undefined && (b.powered || b.type === 'z_pier')) n[b.type]++;
    sim.airPower = n.z_tower && n.z_terminal ? Math.min(n.z_runway, n.z_terminal * 6 + n.z_hangar * 3) * (sim.state.year >= 1920 ? 1 : 0.4) : 0;
    sim.portPower = n.z_pier ? Math.min(n.z_pier * 4, n.z_crane * 4, 3 + n.z_cargo * 5) : 0;
    const s = sim.state; s.airport = { capacity: Math.round(sim.airPower), ...n }; s.port = { capacity: Math.round(sim.portPower) };
  }
  grow() {
    const { sim } = this, { world, rng, state } = sim;
    for (const c of this.scan()) {
      if (!c.ok) { const p = this.problem(c); if (c.tiles.length >= 4 && rng.chance(0.08)) sim.report(c.zone === ZONE.PORT ? 'portProblem' : 'airProblem', { x: c.x0, y: c.y0, why: { small: 'l\'area è troppo piccola', coast: 'serve un fronte sul mare', short: 'servono almeno sei caselle in linea', road: 'manca una strada', power: 'manca la corrente' }[p] }, 'bad'); continue; }
      const cnt = {}; let free = 0;
      for (const i of c.tiles) { const b = world.buildings.get(world.bld[i]); if (!b) free++; else cnt[b.type] = (cnt[b.type] || 0) + 1 / (b.w * b.h); }
      if (!free) continue;
      const g = t => Math.round(cnt[t] || 0), steps = 1 + (rng.next() < Math.max(0, c.zone === ZONE.PORT ? state.demand.I : state.demand.C) ? 1 : 0);
      for (let s = 0; s < steps; s++) {
        if (c.zone === ZONE.PORT) {
          const pier = g('z_pier'), crane = g('z_crane'), cargo = g('z_cargo');
          if (crane < pier && this.place(c, 'z_crane', i => this.near(i, 'z_pier'))) cnt.z_crane = crane + 1;
          else if (cargo * 2 < pier && this.place(c, 'z_cargo', null)) cnt.z_cargo = cargo + 1;
          else if (this.place(c, 'z_pier', i => this.onCoast(i))) cnt.z_pier = pier + 1;
          else if (this.place(c, 'z_cargo', null)) cnt.z_cargo = cargo + 1;
        } else {
          const run = g('z_runway'), ter = g('z_terminal'), tow = g('z_tower'), han = g('z_hangar');
          if (run < 6) { if (this.runway(c)) cnt.z_runway = run + 6; else sim.report('airProblem', { x: c.x0, y: c.y0, why: 'la pista vuole sei caselle libere e piane in linea' }, 'bad'); }
          else if (!tow) { if (this.place(c, 'z_tower', null)) cnt.z_tower = 1; }
          else if (ter < Math.ceil(run / 8)) { if (this.place(c, 'z_terminal', null)) cnt.z_terminal = ter + 1; }
          else if (han < ter * 2 && this.place(c, 'z_hangar', null)) cnt.z_hangar = han + 1;
          else if (run < c.tiles.length * 0.35 && this.runway(c)) cnt.z_runway = run + 6;
          else if (this.place(c, 'z_hangar', null)) cnt.z_hangar = han + 1;
        }
      }
    }
  }
  onCoast(i) { const { world, n } = this.sim, x = i % n; return (x > 0 && world.water[i - 1] === 1) || (x < n - 1 && world.water[i + 1] === 1) || (i >= n && world.water[i - n] === 1) || (i < n * n - n && world.water[i + n] === 1); }
  near(i, type) { const { world, n } = this.sim, x = i % n, y = (i / n) | 0; for (let k = 0; k < 4; k++) { const b = world.buildingAt(x + (k === 1) - (k === 3), y + (k === 2) - (k === 0)); if (b && b.type === type) return true; } return false; }
  fits(x, y, w, zone, flat) {
    const { world, n } = this.sim; if (x + w > n || y + w > n) return false; let lo = 99, hi = 0;
    for (let yy = y; yy < y + w; yy++) for (let xx = x; xx < x + w; xx++) {
      const i = yy * n + xx;
      if (world.zone[i] !== zone || world.bld[i] || world.water[i] || world.hazard[i] || world.net[i] & ~NET.WIRE) return false;
      lo = Math.min(lo, world.minH(xx, yy)); hi = Math.max(hi, world.maxH(xx, yy));
    }
    return hi - lo <= (flat ? 0 : 1);
  }
  place(c, type, test) {
    const { sim } = this, n = sim.n, d = defOf(type), off = sim.rng.int(c.tiles.length);
    for (let k = 0; k < c.tiles.length; k++) {
      const i = c.tiles[(k + off) % c.tiles.length], x = i % n, y = (i / n) | 0;
      if ((!test || test(i)) && this.fits(x, y, d.w, c.zone) && sim.game.addBuilding(type, x, y, { level: 1, variant: sim.rng.int(8), free: true })) return true;
    }
    return false;
  }
  // Six aligned tiles on level ground, continuing an existing strip when possible.
  runway(c) {
    const { sim } = this, { world, n, rng } = sim; let best = null, bs = -1;
    for (const i of c.tiles) for (let dir = 0; dir < 2; dir++) {
      const x = i % n, y = (i / n) | 0, dx = dir ? 0 : 1, dy = dir ? 1 : 0; let ok = true;
      for (let k = 0; k < 6 && ok; k++) ok = world.inb(x + dx * k, y + dy * k) && this.fits(x + dx * k, y + dy * k, 1, c.zone);
      if (!ok) continue;
      const a = world.buildingAt(x - dx, y - dy), z = world.buildingAt(x + dx * 6, y + dy * 6), edge = !world.inb(x - dy, y - dx) || world.zone[(y - dx) * n + x - dy] !== c.zone ? 1 : 0;
      const s = (a?.type === 'z_runway' && a.dir === dir ? 4 : 0) + (z?.type === 'z_runway' && z.dir === dir ? 4 : 0) + edge + rng.next() * 0.5;
      if (s > bs) { bs = s; best = [x, y, dx, dy, dir]; }
    }
    if (!best) return false;
    for (let k = 0; k < 6; k++) { const b = sim.game.addBuilding('z_runway', best[0] + best[2] * k, best[1] + best[3] * k, { level: 1, variant: best[4], free: true }); if (b) b.dir = best[4]; }
    return true;
  }
}

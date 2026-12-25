// Minimal stand-in for Game: a flat island world with direct editing helpers. Used by the sim unit tests only.
import { World } from '../src/core/world.js';
import { Emitter } from '../src/core/emitter.js';
import { RNG } from '../src/core/rng.js';
import { NET, UNDER } from '../src/core/constants.js';
import { defOf } from '../src/core/sim/shared.js';
import { Sim, createInitialState } from '../src/core/sim/index.js';

export class StubGame {
  constructor({ size = 64, year = 1950, difficulty = 'normal', seed = 7, funds, sandbox } = {}) {
    this.world = new World(size); this.em = new Emitter(); this.log = [];
    this.state = createInitialState({ seed, year, difficulty, size, funds, sandbox }); this.rng = new RNG(seed);
    this.triggered = []; this.sim = new Sim(this); this.sim.onNewGame();
  }
  on(e, f) { return this.em.on(e, f); }
  emit(e, p) { this.log.push([e, p]); if (this.log.length > 5000) this.log.shift(); this.em.emit(e, p); }
  events(e) { return this.log.filter(l => l[0] === e).map(l => l[1]); }
  addBuilding(type, x, y, { level = 1, variant = 0 } = {}) {
    const w = this.world, d = defOf(type), n = w.size;
    if (x < 0 || y < 0 || x + d.w > n || y + d.h > n) return null;
    for (let yy = y; yy < y + d.h; yy++) for (let xx = x; xx < x + d.w; xx++) if (w.bld[yy * n + xx]) return null;
    const b = { id: w.nextId++, type, x, y, w: d.w, h: d.h, level, variant, built: this.state.year, builtDay: this.state.totalDays, abandoned: false, powered: false, watered: false, people: 0 };
    w.buildings.set(b.id, b);
    for (let yy = y; yy < y + d.h; yy++) for (let xx = x; xx < x + d.w; xx++) w.bld[yy * n + xx] = b.id;
    this.emit('building', { op: 'add', b }); return b;
  }
  removeBuilding(id, { rubble } = {}) {
    const w = this.world, b = w.buildings.get(id); if (!b) return; w.buildings.delete(id);
    for (let yy = b.y; yy < b.y + b.h; yy++) for (let xx = b.x; xx < b.x + b.w; xx++) { w.bld[yy * w.size + xx] = 0; if (rubble) w.hazard[yy * w.size + xx] = 2; }
    this.emit('building', { op: 'remove', b });
  }
  changeBuilding(b, patch) { Object.assign(b, patch); this.emit('building', { op: 'change', b }); }
  triggerDisaster(type, x, y) { this.triggered.push({ type, x, y }); }
  // editing helpers
  line(bit, x0, y0, x1, y1) { const w = this.world, dx = Math.sign(x1 - x0), dy = Math.sign(y1 - y0); let x = x0, y = y0; for (;;) { w.net[y * w.size + x] |= bit; if (x === x1 && y === y1) break; x += dx; y += dy; } }
  road(...a) { this.line(NET.ROAD, ...a); }
  wire(...a) { this.line(NET.WIRE, ...a); }
  under(bit, x0, y0, x1, y1) { const w = this.world; for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++) for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) w.under[y * w.size + x] |= bit; }
  pipe(...a) { this.under(UNDER.PIPE, ...a); }
  zone(z, x0, y0, x1, y1) { const w = this.world; for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const i = y * w.size + x; if (!w.net[i] && !w.bld[i]) w.zone[i] = z; } }
  months(k) { this.sim.runDays(k * 30); }
}
// A small working town: a road grid with homes, shops, factories, power and water.
export function smallTown(opts) {
  const g = new StubGame(opts);
  for (let y = 10; y <= 40; y += 5) g.road(8, y, 44, y);
  for (const x of [8, 20, 32, 44]) g.road(x, 10, x, 40);
  for (const x of [14, 26, 38]) g.wire(x, 6, x, 42);          // wires hop the streets, blocks conduct
  g.addBuilding('pp_coal', 46, 4); g.wire(14, 6, 46, 6);
  g.zone(1, 9, 11, 31, 24); g.zone(3, 9, 26, 31, 29); g.zone(5, 33, 11, 43, 34); g.zone(2, 9, 31, 31, 39);
  g.pipe(8, 10, 44, 10); g.pipe(8, 10, 8, 40); for (let y = 15; y <= 40; y += 5) g.pipe(8, y, 44, y);
  for (let k = 0; k < 6; k++) g.addBuilding('w_pump', 9 + k * 2, 42); g.pipe(8, 41, 20, 41); g.wire(9, 43, 20, 43); g.wire(14, 41, 14, 43);
  g.road(44, 25, 63, 25);
  g.sim.recomputeUtilities();
  return g;
}

// Shared setup of the region tests: a region with cities, made only with the public operations.
import { applyOp, applySnap, cleanSnapshot, SIDES } from '../src/net/protocol.js';

export const ANNA = { id: 'u-anna', name: 'Anna' }, BRUNO = { id: 'u-bruno', name: 'Bruno' }, CARLA = { id: 'u-carla', name: 'Carla' }, T0 = 1.7e12;
export const all = v => Object.fromEntries(SIDES.map(k => [k, { road: v, rail: v, wire: v, pipe: v }]));
export const snapOf = (o = {}) => ({ year: 2000, month: 0, population: 8000, jobs: 4000, workforce: 4000, unemployment: 5, power: { supply: 500, demand: 200 }, water: { supply: 400, demand: 200 }, waste: { capacity: 300, produced: 100 }, links: all(true), crews: { fire: 2, police: 2, medic: 1 }, stay: { months: 12, earned: 1e6 }, ...o });
/** Keeps the last region and refuses surprises: do() must succeed, no() must fail with that code. */
export class Table {
  constructor() { this.now = T0; this.region = null; this.events = []; }
  put(r) { this.region = r.region; this.events = r.events; return r; }
  do(who, op, id) { const r = applyOp(this.region, op, who, this.now, id); if (!r.ok) throw new Error(`${op.t}: ${r.error}`); return this.put(r); }
  no(who, op) { const r = applyOp(this.region, op, who, this.now); if (r.ok || r.region !== this.region) throw new Error(`${op.t}: accettata`); return r.error; }
  snap(who, city, o) { const r = applySnap(this.region, city, snapOf(o), this.now); if (!r.ok) throw new Error(r.error); return this.put(r); }
  get kinds() { return this.events.map(e => e.kind); }
  sums() { return Object.fromEntries(Object.values(this.region.cities).map(c => [c.id, c.book.sum])); }
}
/** Anna at 0,0 (city-a1) and 0,1 (city-a2), Bruno at 1,0 (city-b1), Carla at 2,1 (city-c1, touching nobody). */
export function bay() {
  const t = new Table(); t.do(ANNA, { t: 'create', region: 'bay-1', name: 'Golfo di prova', w: 3, h: 2 });
  for (const [who, id, x, y] of [[ANNA, 'city-a1', 0, 0], [ANNA, 'city-a2', 0, 1], [BRUNO, 'city-b1', 1, 0], [CARLA, 'city-c1', 2, 1]]) { t.do(who, { t: 'join', x, y, city: { id, name: id.toUpperCase() } }); t.snap(who, id); }
  return t;
}
export { cleanSnapshot };

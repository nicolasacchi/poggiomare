// The contemporary town as one thing for the View: new Modern(view) when a town opens, update() every frame, dispose() at the end.
import { NET } from '../../core/constants.js';
import { Grid } from '../chunks.js';
import { TIERS_MODERN } from './tiers.js';
import { Details, PATCH } from './details.js';
import { Roofs } from './roofs.js';
import { Air } from './air.js';
import { createState, readState, stateKey } from './state.js';
import { dressStreet, dressHouse, dressModern, dressWater } from './place.js';
import { bindFields } from './overlay.js';
import { MODERN_MODELS } from './buildings.js';
import { pickVehicle } from './vehicles.js';
import { craftsOf, craftKey, dressTrade, vocationVehicle } from '../life/vocation-dress.js'; // J
export { MODERN_LEGENDS, bindFields, modernField } from './overlay.js';

const SLOW = new Set(['cyclist', 'cargobike', 'scooter', 'treruote', 'tractor', 'emicro', 'buggy', 'shuttle']), PACE = { cyclist: .5, cargobike: .5, buggy: .55, tractor: .5, treruote: .75, torpedo: .8, corriera: .85, shuttle: .8 };
const GROWN = /^[RCI][LH]_/;
const H = new Int32Array(1), mix = a => { const h = Math.imul(H[0] ^ a, 16777619); H[0] = h ^ h >>> 13; };
export class Modern {
  /** v: the View, with world, game, U, scene, net, buildings, movers already made. */
  constructor(v) {
    this.v = v; this.w = v.world; this.S = readState(v.game, createState()); this.details = new Details(v.U, v.scene, v.world.size); this.roofs = new Roofs(); this.air = new Air(v.world, v.movers, v.buildings.items); bindFields(v.world, v.game);
    this.grid = new Grid(v.world, PATCH); this.known = this.grid.known(); this.keys = new Float64Array(this.grid.nc ** 2).fill(NaN); this.next = 0; this.stamp = 0; this.wait = 0; this.tier = ''; this.tierOf = TIERS_MODERN.high; this.todo = this.known.length; this.ground = (x, z) => v.net.surfaceY(x, z); this.E = { w: v.world, S: this.S, q: 1, ground: this.ground, put: this.details.put, bus: false }; this.spot = { bus: false, works: false, farm: false }; this.car = { kind: 'car', tint: 0, L: .3, v: 1 }; this.setTier(v.tier || 'high'); this.look(); this.back = () => this.details.fresh(); v.canvas?.addEventListener('webglcontextrestored', this.back);
  }
  setTier(t) { if (t === this.tier) return; this.tier = t; const T = this.tierOf = TIERS_MODERN[t] || TIERS_MODERN.high; this.E.q = T.density; this.details.own.uReach.value = T.reach; this.details.near = T.near; this.keys.fill(NaN); this.all(); }
  /** Every known square has to be looked at, the nearest to the eye first. */
  all() { const s = this.details.nc, e = this.v.rig, X = (e?.tx ?? 0) / PATCH - .5, Y = (e?.tz ?? 0) / PATCH - .5, d = c => (c % s - X) ** 2 + ((c / s | 0) - Y) ** 2; this.known = this.grid.known().map(c => [d(c), c]).sort((a, b) => a[0] - b[0]).map(q => q[1]); this.next = 0; this.todo = this.known.length; }
  /** Squares out of the window (window.js) are emptied. */
  trim() { const d = this.details, w = this.w; for (const C of [...d.full]) if (C.cx < w.x0 || C.cx >= w.x1 || C.cz < w.y0 || C.cz >= w.y1) { const c = Math.floor(C.cz / PATCH) * d.nc + Math.floor(C.cx / PATCH); this.keys[c] = NaN; if (C.n) { d.begin(); d.end(c); } delete d.chunks[c]; d.full.splice(d.full.indexOf(C), 1); } }
  /** Reads the state of the town; a change that shows makes the squares be drawn again, a few per frame. */
  look() { readState(this.v.game, this.S); let bus = false; for (const b of this.w.buildings.values()) if (b.type === 't_bus' || b.type === 'm_ebus') { bus = true; break; } this.E.bus = bus; this.E.crafts = craftsOf(this.v.game); /* J */ this.stamp = stateKey(this.S) * 2 + (bus ? 1 : 0) + (this.E.crafts ? craftKey(this.E.crafts) * 64 : 0); }
  /** Everything the drawing of a square depends on. */
  key(c) {
    const v = this.v, w = this.w, n = w.size, d = this.details, x0 = c % d.nc * PATCH, y0 = (c / d.nc | 0) * PATCH, items = this.v.buildings.items; let any = false; H[0] = 7 + this.stamp;
    for (let y = Math.max(w.y0, y0 - 1); y < Math.min(w.y1, y0 + PATCH + 1); y++) for (let x = Math.max(w.x0, x0 - 1); x < Math.min(w.x1, x0 + PATCH + 1); x++) { const i = y * n + x, q = w.bld[i], e = w.net[i]; if (q || e) any = true; mix(q + 1); mix(e << 3 | (w.hazard[i] ? 4 : 0) | w.water[i]); if (e & NET.ROAD) mix(w.density[i] >> 5 | (this.S.fields?.charge ? this.S.fields.charge[i] >> 6 << 4 : 0)); if (q) { const it = items.get(q); if (it && it.b.x === x && it.b.y === y) mix(it.m ? (it.cut >= 900 ? 1 : 0) | it.level << 1 | (it.b.powered === false ? 32 : 0) | (it.b.abandoned ? 64 : 0) | (v.buildings.variantOf(it.b) & 7) << 7 | Math.round(it.rot * 4) << 11 | Math.round(it.y * 50) << 15 : 0); if (it?.b.trade) mix(it.b.trade); /* J */ } }
    return any ? H[0] : 0;
  }
  build(c) {
    const { details: d, w, E, v } = this, n = w.size, { x0, y0, x1, y1 } = this.grid.rect(c); d.begin();
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const i = y * n + x, q = w.bld[i]; if (q) { const it = v.buildings.items.get(q); if (!it || it.b.x !== x || it.b.y !== y || it.cut < 900 || it.b.abandoned) continue; const t = it.b.type; if (MODERN_MODELS[t]) dressModern(E, it); else if (GROWN.test(t)) { const f = this.roofs.get(it.key, t, it.b.level, v.buildings.variantOf(it.b), it.era); dressHouse(E, it, f); if (it.b.trade) dressTrade(E, it, f); /* J */ } } else if (w.net[i] & NET.ROAD) dressStreet(E, x, y); else if (w.water[i]) dressWater(E, x, y); }
    d.end(c);
  }
  /** Looks at one square, draws it again if it changed. */
  check(c) { const k = this.key(c); if (k === this.keys[c]) return false; const empty = Number.isNaN(this.keys[c]) && k === 0; this.keys[c] = k; if (empty && !this.details.chunks[c]?.n) return true; this.build(c); return true; }
  /** For the loading screen: draws every square, one per step. */
  *steps() { const n = this.known.length; for (let c = 0; c < n; c++) { this.check(this.known[c]); if (c % 4 === 3) yield c / n; } this.todo = 0; }
  /** Works for at most `ms`; squares are visited in turn, so nothing has to tell this class what changed. */
  pump(ms = 1.2) { const t = performance.now(), n = this.known.length; let k = 0; do { if (this.check(this.known[this.next])) this.v.shadowDirty = this.v.shadowDirty || this.details.shadows > 0; this.next = (this.next + 1) % n; if (this.todo > 0) this.todo--; } while (++k < (this.todo ? 40 : 4) && performance.now() - t < ms); }
  /** st: the state handed to Traffic (speed, year, night, rain, hide). */
  update(dt, rig, st) {
    if (st.year !== this.S.year || (this.wait -= dt) <= 0) { this.wait = 1.5; this.look(); } if (this.v.tier !== this.tier) this.setTier(this.v.tier); if (this.todo || this.v.hot > 0 || (this.turn = !this.turn)) this.pump(); /* every other frame when nobody is building */
    const o = this.details.own, k = st.speed ? dt * (1 + (st.speed - 1) * .35) : 0, T = this.tierOf; o.uMove.value = (o.uMove.value + k) % 7200; o.uSpin.value = (o.uSpin.value + dt) % 7200; o.uSignal.value = (this.v.traffic?.t ?? o.uSpin.value) * .22 % 2; o.uCrowd.value += (T.people * (st.night > .5 ? .35 : 1) * (st.rain > .5 ? .3 : 1) - o.uCrowd.value) * Math.min(1, dt * .8);
    this.details.eye(rig.cam); this.details.shadows = rig.dist < T.shadow ? T.shadow : 0; const D = this.details.mesh; D.visible = !st.hide; D.castShadow = this.details.shadows > 0; if (T.air) this.air.update(dt, k, this.S, st); else this.air.clear();
  }
  /** Chooses what a new car on tile i is; the answer is shared and overwritten by the next call. */
  vehicle(i, r = Math.random) { const w = this.w, n = w.size, z = w.zone, p = this.spot, near = a => z[a] === 5 || z[a] === 6; p.bus = this.E.bus; p.works = near(i + 1) || near(i - 1) || near(i + n) || near(i - n); p.farm = !w.density[i]; for (let b = -2; b < 3 && p.farm; b++) for (let a = -2; a < 3; a++) if (z[i + b * n + a] || w.bld[i + b * n + a]) { p.farm = false; break; } /* tractors keep to the open country */ const c = pickVehicle(this.S, p, r, this.car); if (this.E.crafts && w.density[i] && vocationVehicle(this.E.crafts, this.S.year, r, c)) { /* J */ if (!(w.net[i] & NET.HIGHWAY && SLOW.has(c.kind))) { c.v = PACE[c.kind] || 1; return c; } } if (w.net[i] & NET.HIGHWAY && SLOW.has(c.kind)) { c.kind = this.S.evShare > .5 ? 'ehatch' : this.S.year < 1968 ? 'berlina' : 'familiare'; c.L = .3; } c.v = PACE[c.kind] || 1; return c; }
  /** The ferry of the year. */
  get ferry() { return this.S.year >= 2030 || this.S.evShare > .5 ? 'eferry' : 'ferry'; }
  stats() { return { things: this.details.total, shown: this.details.shown, triangles: this.details.triangles, kinds: this.details.kindList.length, flying: this.air.fly.length }; }
  dispose() { this.v.canvas?.removeEventListener('webglcontextrestored', this.back); this.air.clear(); this.details.dispose(); }
}

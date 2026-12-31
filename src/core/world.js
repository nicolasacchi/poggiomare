import { SEA_LEVEL, MAX_HEIGHT, HEIGHT_SCALE } from './constants.js';
// Raw map state. Tile index i = y*size+x. Corner index c = y*(size+1)+x.
// INVARIANT: corners sharing a tile edge differ by at most 1 height step.
export const LAYERS = {
  water: Uint8Array, trees: Uint8Array, zone: Uint8Array, bld: Int32Array, net: Uint16Array, under: Uint8Array,
  hazard: Uint8Array, hazardT: Uint8Array, powered: Uint8Array, watered: Uint8Array,
  // 0..255 fields, written by the simulation, read by overlays/query/renderer
  traffic: Uint8Array, pollution: Uint8Array, value: Uint8Array, crime: Uint8Array, police: Uint8Array, fire: Uint8Array,
  fireRisk: Uint8Array, health: Uint8Array, education: Uint8Array, density: Uint8Array, growth: Uint8Array /*128=stable*/, transit: Uint8Array, waste: Uint8Array,
};
export class World {
  /** bare: nothing is written in the frame. Memory that nobody has written costs nothing, so a wide frame weighs as much as the land in it. */
  constructor(size, bare = false) {
    this.size = size; this.seaLevel = SEA_LEVEL;
    this.height = new Uint8Array((size + 1) * (size + 1));
    for (const k in LAYERS) this[k] = new LAYERS[k](size * size);
    if (!bare) { this.height.fill(SEA_LEVEL + 1); this.growth.fill(128); }
    this.buildings = new Map(); // id -> {id,type,x,y,w,h,level,variant,built,abandoned,powered,watered,people,...}
    this.nextId = 1;
    this.signs = []; // {x,y,text}
    // `size` is the side of the frame, the stride of every index. The known land is x0 <= x < x1, y0 <= y < y1 inside it: it only ever grows, and what is
    // outside is empty and never read. (ox, oy) is the tile that saves, players and programs call (0, 0): names never change, wherever the frame puts them.
    this.first = size; // side of the first land
    this.x0 = this.y0 = this.ox = this.oy = 0; this.x1 = this.y1 = size; this.grown = false; this.own = null; this.district = null; /* number of the district of each tile, once there is one (life/districts.js) */ this.farm = null; /* what is grown on each tile, while the city follows its country (life/country.js) */ this.worked = null; this.town = null; this.hull = null; /* nothing has ever been laid outside it; null: anywhere */
    this.hills = null; // strength of the hills of the country around, fitted once on the border of the first land when the first strip is laid
  }
  /** A frame of side F with an empty land of w x h, whose first tile is called (lx, ly), in the middle of it. */
  static framed(F, w, h = w, lx = 0, ly = 0, want = 0) { // want: sides (1 N, 2 E, 4 S, 8 W) that must find room for one strip more, when there is any
    const mid = (len, before, after) => { const m = ((F - len) >> 6) << 5; return want & before && !m && F - len >= 32 ? 32 : want & after && !(want & before) && F - len - m < 32 && m ? m - 32 : m; }; // multiples of 32: the districts of the traffic and the blocks of the renderer keep their grid
    const o = new World(F, true); o.x0 = mid(w, 8, 2); o.y0 = mid(h, 1, 4); o.x1 = o.x0 + w; o.y1 = o.y0 + h; o.ox = o.x0 - lx; o.oy = o.y0 - ly; return o.blank();
  }
  /** Puts in the known land what a tile holds before anybody has said anything about it. was: the land that has its own already. */
  blank(was = null) {
    const put = (a, e, v) => { const n = this.size + e; for (let y = this.y0; y < this.y1 + e; y++) { const at = y * n; if (!was || y < was.y0 || y >= was.y1 + e) a.fill(v, at + this.x0, at + this.x1 + e); else { a.fill(v, at + this.x0, at + was.x0); a.fill(v, at + was.x1 + e, at + this.x1 + e); } } };
    put(this.height, 1, SEA_LEVEL + 1); put(this.growth, 0, 128); return this;
  }
  get w() { return this.x1 - this.x0; } get h() { return this.y1 - this.y0; } get tiles() { return this.w * this.h; }
  /** A place of this frame has a name that never changes, and the other way round. Neither looks at the bounds. */
  toName(x, y) { return { x: x - this.ox, y: y - this.oy }; }
  toPlace(X, Y) { return { x: X + this.ox, y: Y + this.oy }; }
  /** The land as the outside knows it: names, last tile included. */
  namedBounds() { return { x0: this.x0 - this.ox, y0: this.y0 - this.oy, x1: this.x1 - 1 - this.ox, y1: this.y1 - 1 - this.oy }; }
  /** The k-th tile of the known land, row by row: the order every walk and every draw of the simulation goes by, whatever the frame. */
  nth(k) { const w = this.x1 - this.x0; return (this.y0 + ((k / w) | 0)) * this.size + this.x0 + k % w; }
  rank(i) { return (((i / this.size) | 0) - this.y0) * (this.x1 - this.x0) + i % this.size - this.x0; }
  edge(x, y) { return x === this.x0 || y === this.y0 || x === this.x1 - 1 || y === this.y1 - 1; }
  /** A carried way that somebody changed belongs to the town from now on. bit: 1 net, 2 pipe. */
  disown(i, bit = 1) { const o = this.own?.[i]; if (o & bit) this.own[i] = o & 3 & ~bit ? o & ~bit : 0; }
  /** The rectangle of the town takes in what has just been laid (cells of a journal). */
  cover(cells) {
    const n = this.size, own = this.own, h = this.hull; for (const [l, i, , v] of cells) {
      if (h && v && (l === 'zone' || l === 'bld' || l === 'net' || l === 'under')) { const x = i % n, y = (i / n) | 0; if (x < h.x0) h.x0 = x; if (y < h.y0) h.y0 = y; if (x >= h.x1) h.x1 = x + 1; if (y >= h.y1) h.y1 = y + 1; }
      if (!v || !(l === 'zone' || l === 'bld' || l === 'net' && !(own?.[i] & 1) || l === 'under' && !(own?.[i] & 2))) continue;
      const x = i % n, y = (i / n) | 0, t = (this.town ??= { x0: x, y0: y, x1: x + 1, y1: y + 1 });
      if (x < t.x0) t.x0 = x; if (y < t.y0) t.y0 = y; if (x >= t.x1) t.x1 = x + 1; if (y >= t.y1) t.y1 = y + 1;
    }
  }
  /** The smallest rectangle with everything that has been laid down, or null. */
  settled() { const it = this.settledSteps(); for (;;) { const r = it.next(); if (r.done) return r.value; } }
  *settledSteps() {
    const n = this.size, { own } = this, { x0, y0, x1, y1 } = this.hull || this; let left = 1 << 18, b = y0, d = y1 - 1; const words = a => new Uint32Array(a.buffer, a.byteOffset, a.byteLength >> 2), Z = words(this.zone), U = words(this.under), N = words(this.net), B = this.bld;
    const laid = i => this.bld[i] || this.zone[i] || this.net[i] && !(own?.[i] & 1) || this.under[i] && !(own?.[i] & 2), row = (y, a = x0, c = x1) => { // whether anything has been laid from column a to c: four empty tiles at a glance
      let i = y * n + a; const to = y * n + c; for (; i < to && i & 3; i++) if (laid(i)) return true;
      for (; i + 4 <= to; i += 4) { const k = i >> 2, h = i >> 1; if (Z[k] | U[k] | N[h] | N[h + 1] | B[i] | B[i + 1] | B[i + 2] | B[i + 3]) for (let j = i; j < i + 4; j++) if (laid(j)) return true; }
      for (; i < to; i++) if (laid(i)) return true; return false;
    };
    const rest = w => (left -= w) <= 0 && (left = 1 << 18); while (b < y1 && !row(b)) { b++; if (rest(x1 - x0)) yield; } if (b === y1) { this.hull = null; return this.town = null; } while (!row(d)) { d--; if (rest(x1 - x0)) yield; }
    let a = x1, c = x0 - 1; for (let y = b; y <= d; y++) { const at = y * n; if (a > x0 && row(y, x0, a)) for (let x = x0; x < a; x++) if (laid(at + x)) { a = x; break; } if (c < x1 - 1 && row(y, c + 1, x1)) for (let x = x1 - 1; x > c; x--) if (laid(at + x)) { c = x; break; } if (rest(a - x0 + x1 - c)) yield; } // only what lies outside the town is walked
    this.hull = { x0: a, y0: b, x1: c + 1, y1: d + 1 }; return this.town = { x0: a, y0: b, x1: c + 1, y1: d + 1 };
  }
  inb(x, y) { return x >= this.x0 && y >= this.y0 && x < this.x1 && y < this.y1; }
  idx(x, y) { return y * this.size + x; }
  corner(x, y) { return this.height[y * (this.size + 1) + x]; }
  corners(x, y) { return [this.corner(x, y), this.corner(x + 1, y), this.corner(x + 1, y + 1), this.corner(x, y + 1)]; } // NW NE SE SW
  minH(x, y) { return Math.min(...this.corners(x, y)); }
  maxH(x, y) { return Math.max(...this.corners(x, y)); }
  isFlat(x, y) { return this.minH(x, y) === this.maxH(x, y); }
  buildingAt(x, y) { return this.inb(x, y) ? this.buildings.get(this.bld[this.idx(x, y)]) || null : null; }
  // Bilinear ground elevation in world units; fx,fy are tile-space coordinates.
  elevation(fx, fy) {
    const x = Math.max(this.x0, Math.min(this.x1 - 1e-4, fx)), y = Math.max(this.y0, Math.min(this.y1 - 1e-4, fy));
    const ix = x | 0, iy = y | 0, u = x - ix, v = y - iy, [a, b, c, d] = this.corners(ix, iy);
    return ((a * (1 - u) + b * u) * (1 - v) + (d * (1 - u) + c * u) * v) * HEIGHT_SCALE;
  }
}
/** Every building carries the same fields in the same order, unknown ones undefined: engines read such records several times faster. Saves drop what is undefined. */
export const building = v => Object.assign({
  id: 0, type: '', x: 0, y: 0, w: 1, h: 1, level: 1, variant: 0, built: 0, builtDay: 0, abandoned: false, powered: false, watered: false, people: 0,
  sector: undefined, stress: undefined, why: undefined, score: undefined, commute: undefined, fill: undefined, freight: undefined, empty: undefined,
  output: undefined, stored: undefined, wear: undefined, warned: undefined, burn: undefined, clogged: undefined, legacy: undefined, homes: undefined, dir: undefined,
  decay: undefined, guard: undefined, restored: undefined, illegal: undefined, slope: undefined, shut: undefined, trade: undefined, // see BUILDING_LIFE in life/shapes.js
}, v);
// A field that goes becomes undefined, it is never deleted: one deleted field and the record is a slow table for the rest of its life, and slows the loops that read all the others.
// The one place where that would show is a save, which has always written the figures of a building lived in again after the others, in the order in which they came back.
const back = new WeakMap(); // building -> did `fill` come back before `freight`?
/** An empty building is lived in again: what was known of its work and of its journeys is forgotten. */
export function reopened(b) { b.fill = b.commute = b.freight = undefined; back.set(b, false); }
/** Its first `fill` is about to be written. */
export function firstFill(b) { if (b.freight === undefined && back.has(b)) back.set(b, true); }
/** The copy of a building for a save, with those figures at the end. */
export function lastFigures(b, copy) { const fill = back.get(b); if (fill !== undefined) for (const k of fill ? ['commute', 'fill', 'freight'] : ['commute', 'freight', 'fill']) if (k in copy) { const v = copy[k]; delete copy[k]; copy[k] = v; } return copy; }
export { MAX_HEIGHT, HEIGHT_SCALE };

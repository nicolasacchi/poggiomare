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
  constructor(size) {
    this.size = size; this.seaLevel = SEA_LEVEL;
    this.height = new Uint8Array((size + 1) * (size + 1)).fill(SEA_LEVEL + 1);
    for (const k in LAYERS) this[k] = new LAYERS[k](size * size);
    this.growth.fill(128);
    this.buildings = new Map(); // id -> {id,type,x,y,w,h,level,variant,built,abandoned,powered,watered,people,...}
    this.nextId = 1;
    this.signs = []; // {x,y,text}
    // `size` is the side of the frame, the stride of every index. The known land is x0 <= x < x1, y0 <= y < y1 inside it: it only ever grows, and what is
    // outside is empty and never read. (ox, oy) is the tile that saves, players and programs call (0, 0): names never change, wherever the frame puts them.
    this.first = size; // side of the first land
    this.x0 = this.y0 = this.ox = this.oy = 0; this.x1 = this.y1 = size; this.grown = false; this.own = null; this.worked = null; this.town = null;
    this.hills = null; // strength of the hills of the country around, fitted once on the border of the first land when the first strip is laid
  }
  /** A frame of side F with an empty land of w x h, whose first tile is called (lx, ly), in the middle of it. */
  static framed(F, w, h = w, lx = 0, ly = 0, want = 0) { // want: sides (1 N, 2 E, 4 S, 8 W) that must find room for one strip more, when there is any
    const mid = (len, before, after) => { const m = ((F - len) >> 6) << 5; return want & before && !m && F - len >= 32 ? 32 : want & after && !(want & before) && F - len - m < 32 && m ? m - 32 : m; }; // multiples of 32: the districts of the traffic and the blocks of the renderer keep their grid
    const o = new World(F); o.x0 = mid(w, 8, 2); o.y0 = mid(h, 1, 4); o.x1 = o.x0 + w; o.y1 = o.y0 + h; o.ox = o.x0 - lx; o.oy = o.y0 - ly; return o;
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
    const n = this.size, own = this.own; for (const [l, i, , v] of cells) {
      if (!v || !(l === 'zone' || l === 'bld' || l === 'net' && !(own?.[i] & 1) || l === 'under' && !(own?.[i] & 2))) continue;
      const x = i % n, y = (i / n) | 0, t = (this.town ??= { x0: x, y0: y, x1: x + 1, y1: y + 1 });
      if (x < t.x0) t.x0 = x; if (y < t.y0) t.y0 = y; if (x >= t.x1) t.x1 = x + 1; if (y >= t.y1) t.y1 = y + 1;
    }
  }
  /** The smallest rectangle with everything that has been laid down, or null. */
  settled() {
    const n = this.size, own = this.own; let a = n, b = n, c = -1, d = -1;
    for (let y = this.y0; y < this.y1; y++) for (let x = this.x0, i = y * n + x; x < this.x1; x++, i++) if (this.bld[i] || this.zone[i] || this.net[i] && !(own?.[i] & 1) || this.under[i] && !(own?.[i] & 2)) { if (x < a) a = x; if (x > c) c = x; if (y < b) b = y; d = y; }
    return this.town = c < 0 ? null : { x0: a, y0: b, x1: c + 1, y1: d + 1 };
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
}, v);
export { MAX_HEIGHT, HEIGHT_SCALE };

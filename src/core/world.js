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
  }
  inb(x, y) { return x >= 0 && y >= 0 && x < this.size && y < this.size; }
  idx(x, y) { return y * this.size + x; }
  corner(x, y) { return this.height[y * (this.size + 1) + x]; }
  corners(x, y) { return [this.corner(x, y), this.corner(x + 1, y), this.corner(x + 1, y + 1), this.corner(x, y + 1)]; } // NW NE SE SW
  minH(x, y) { return Math.min(...this.corners(x, y)); }
  maxH(x, y) { return Math.max(...this.corners(x, y)); }
  isFlat(x, y) { return this.minH(x, y) === this.maxH(x, y); }
  buildingAt(x, y) { return this.inb(x, y) ? this.buildings.get(this.bld[this.idx(x, y)]) || null : null; }
  // Bilinear ground elevation in world units; fx,fy are tile-space coordinates.
  elevation(fx, fy) {
    const n = this.size, x = Math.max(0, Math.min(n - 1e-4, fx)), y = Math.max(0, Math.min(n - 1e-4, fy));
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

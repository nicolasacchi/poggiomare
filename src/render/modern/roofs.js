// Finds where a finished building can carry something: level roofs, sunny tiled slopes and stretches of street front.
// It reads the shape itself, so it keeps working for every model, whoever drew it and however it changes.
import { buildModel, growMatch } from '../models.js';
import { M } from './shapes.js';
const CELL = .05;
/** { flat: [{x,y,z,s}], slope: [{x,y,z,nx,ny,nz}], front: [{x0,x1,z,low,top}] } in the frame of the building. */
export function readShape(geometry, w, h) {
  const p = geometry.attributes.position.array, nr = geometry.attributes.normal.array, col = geometry.attributes.aCol.array, idx = geometry.index.array, W = Math.round(w / CELL), H = Math.round(h / CELL), top = new Float32Array(W * H).fill(-9), nx = new Int8Array(W * H), ny = new Int8Array(W * H), nz = new Int8Array(W * H), mt = new Uint8Array(W * H), fronts = [];
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3, v = idx[t] * 4, up = nr[v + 1];
    if (up < 60) { if (nr[v + 2] > 122 && (col[v + 3] === M.FACADE || col[v + 3] === M.PLASTER)) { const lo = Math.min(p[a + 1], p[b + 1], p[c + 1]), hi = Math.max(p[a + 1], p[b + 1], p[c + 1]); const x0 = Math.min(p[a], p[b], p[c]), x1 = Math.max(p[a], p[b], p[c]); if (hi - lo > .15 && x1 - x0 > .2) fronts.push([x0, x1, p[a + 2], hi, lo]); } continue; }
    const X0 = Math.max(0, Math.floor((Math.min(p[a], p[b], p[c]) + w / 2) / CELL)), X1 = Math.min(W - 1, Math.ceil((Math.max(p[a], p[b], p[c]) + w / 2) / CELL)), Z0 = Math.max(0, Math.floor((Math.min(p[a + 2], p[b + 2], p[c + 2]) + h / 2) / CELL)), Z1 = Math.min(H - 1, Math.ceil((Math.max(p[a + 2], p[b + 2], p[c + 2]) + h / 2) / CELL));
    const d = (p[b] - p[a]) * (p[c + 2] - p[a + 2]) - (p[c] - p[a]) * (p[b + 2] - p[a + 2]); if (Math.abs(d) < 1e-9) continue;
    for (let j = Z0; j <= Z1; j++) for (let i = X0; i <= X1; i++) {
      const x = (i + .5) * CELL - w / 2 - p[a], z = (j + .5) * CELL - h / 2 - p[a + 2], u = (x * (p[c + 2] - p[a + 2]) - (p[c] - p[a]) * z) / d, q = ((p[b] - p[a]) * z - x * (p[b + 2] - p[a + 2])) / d; if (u < -.001 || q < -.001 || u + q > 1.001) continue;
      const y = p[a + 1] + u * (p[b + 1] - p[a + 1]) + q * (p[c + 1] - p[a + 1]), k = j * W + i; if (y > top[k]) { top[k] = y; nx[k] = nr[v]; ny[k] = up; nz[k] = nr[v + 2]; mt[k] = col[v + 3]; }
    }
  }
  const taken = new Uint8Array(W * H), out = { flat: [], slope: [], front: [] };
  // a window of r cells around (i, j) in one plane and free
  const plane = (i, j, rx, rz) => { const k = j * W + i, Y = top[k]; for (let b = -rz; b <= rz; b++) for (let a = -rx; a <= rx; a++) { const q = (j + b) * W + i + a; if (taken[q] || nx[q] !== nx[k] || nz[q] !== nz[k] || Math.abs(top[q] - (Y - (nx[k] * a + nz[k] * b) / ny[k] * CELL)) > .012) return false; } return true; }, take = (i, j, rx, rz) => { for (let b = -rz; b <= rz; b++) for (let a = -rx; a <= rx; a++) taken[(j + b) * W + i + a] = 1; };
  const sun = (i, j) => { const k = j * W + i; return ny[k] < 126 ? nz[k] : 0; };
  for (const [rx, rz, s] of [[4, 3, 1], [3, 2, .74], [2, 2, .56]]) for (let j = rz; j < H - rz; j++) for (let i = rx; i < W - rx; i++) { if (out.flat.length + out.slope.length > 9) break; const k = j * W + i; if (top[k] < .2 || mt[k] === M.SOLAR || mt[k] === M.GLASS || mt[k] === M.POOL || mt[k] === M.PAVE || !plane(i, j, rx, rz)) continue; const o = { x: (i + .5) * CELL - w / 2, y: top[k], z: (j + .5) * CELL - h / 2, s }; if (ny[k] > 125) { if (mt[k] === M.GRASS && top[k] < .3) continue; out.flat.push(o); } else if (ny[k] > 85 && sun(i, j) > -90) out.slope.push({ ...o, nx: nx[k] / 127, ny: ny[k] / 127, nz: nz[k] / 127 }); else continue; take(i, j, rx, rz); }
  out.flat.sort((a, b) => b.y - a.y || b.s - a.s);
  // walls that look at the street, the outermost first; a wall straight behind another one is not seen
  fronts.sort((a, b) => b[2] - a[2]); for (const [x0, x1, z, hi, lo] of fronts) { if (out.front.length > 9 || out.front.some(f => x0 < f.x1 - .02 && x1 > f.x0 + .02 && lo < f.top - .02 && hi > f.low + .02 && (f.z - z < .5 || f.z === z))) continue; out.front.push({ x0, x1, z, top: hi, low: lo }); }
  return out;
}
const NOTHING = { flat: [], slope: [], front: [] };
export class Roofs {
  constructor() { this.known = new Map(); }
  /** key = the model key used by the buildings, so that a shape is read once. */
  get(key, type, level, variant, era) {
    let s = this.known.get(key); if (s) return s; const g = growMatch(type); if (!g) return NOTHING; const size = +g[2], m = buildModel(type, level, variant, era, 1); s = readShape(m, size, size); m.dispose(); if (this.known.size > 600) this.known.clear(); this.known.set(key, s); return s;
  }
}

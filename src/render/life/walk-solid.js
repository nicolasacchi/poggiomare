// D - Scendere in strada: what stops a person on foot. The shapes that are drawn near the walker (houses, walls, benches, parked cars, trunks) are read triangle by triangle into a small map for each
// tile: the height of the ground under the feet, and where a body does not pass. So whatever a model looks like, nobody walks through it. Nothing here asks the graphics card or the page.
import { NET, WATER, HEIGHT_SCALE as HS } from '../../core/constants.js';
import { terraces } from '../grounds.js';

/** One tile is about twenty metres. Cells of a tile; height of the eye; half the width of a body; the highest step taken without thinking; the deepest; and what is over the head no longer matters. */
export const CELL = 32, EYE = .0825, BODY = .019, STEP = .034, DROP = .075, HEAD = .090, TALL = .062;
export const ROADBED = .0145, KERB = .0050, PAVE = ROADBED + KERB, HALF = .29;
const C2 = CELL * CELL, HARD = NET.TUNNEL, TOWN = NET.ROAD | NET.TRAM | NET.BIKE;
const DIRS = [[0, -1, 1], [1, 0, 2], [0, 1, 4], [-1, 0, 8]];

const pc = m => (m & 1) + (m >> 1 & 1) + (m >> 2 & 1) + (m >> 3 & 1), smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * .25; };
/** Distance of a point of a tile from the middle of its street: the same drawing as the shader of networks.js. px, py: 0..1; m: arms N1 E2 S4 W8. */
export function axisAt(px, py, m) {
  const x = px - .5, y = py - .5, n = pc(m); if (n === 2) { if (m === 5) return Math.abs(x); if (m === 10) return Math.abs(y); return Math.abs(Math.hypot(px - (m & 2 ? 1 : 0), py - (m & 4 ? 1 : 0)) - .5); }
  const r = Math.hypot(x, y); if (!n) return r * .8; let d = 9; const k = n > 2 ? .10 : .02;
  if (m & 1) d = y < 0 ? Math.abs(x) : r; if (m & 2) d = smin(d, x > 0 ? Math.abs(y) : r, k); if (m & 4) d = smin(d, y > 0 ? Math.abs(x) : r, k); if (m & 8) d = smin(d, x < 0 ? Math.abs(y) : r, k); return Math.max(d, 0);
}

/**
 * Reads triangles into a map of cells. g: { pos, idx, from, to } (idx null: every three points); m: null or { x, y, z, c, s, sx, sy, sz }, the place of the model: size, turn, then move; F: { x0, z0, w, h, y: Float32Array,
 * b: Uint8Array }, w and h in cells. First every surface that can be stepped on lifts the floor, from the lowest up; then whatever crosses the height of a body closes its cell. `only`: triangles to look at.
 */
export function readFloors(g, m, F, list) {
  const { pos, idx } = g, n = only(g), T = new Float64Array(9); for (let k = 0; k < n; k++) { const t = pick(g, k); tri(pos, idx, t, m, T); const ux = T[3] - T[0], uy = T[4] - T[1], uz = T[5] - T[2], vx = T[6] - T[0], vy = T[7] - T[1], vz = T[8] - T[2], nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz); if (l < 1e-12 || ny / l < .8) continue; if (outside(T, F)) continue; list.push(Array.from(T)); } return list;
}
const only = g => g.list ? g.list.length : ((g.to - g.from) / 3) | 0, pick = (g, k) => g.list ? g.list[k] : g.from + k * 3;
function tri(p, idx, t, m, T) {
  for (let k = 0; k < 3; k++) { const i = (idx ? idx[t + k] : t + k) * 3; let x = p[i], y = p[i + 1], z = p[i + 2]; if (m) { if (m.e) { const e = m.e, o = m.o; const X = e[o] * x + e[o + 4] * y + e[o + 8] * z + e[o + 12], Y = e[o + 1] * x + e[o + 5] * y + e[o + 9] * z + e[o + 13]; z = e[o + 2] * x + e[o + 6] * y + e[o + 10] * z + e[o + 14]; x = X; y = Y; } else { x *= m.sx; y *= m.sy; z *= m.sz; const X = x * m.c + z * m.s + m.x; z = -x * m.s + z * m.c + m.z; x = X; y += m.y; } } T[k * 3] = x; T[k * 3 + 1] = y; T[k * 3 + 2] = z; }
}
const outside = (T, F) => { const a = Math.min(T[0], T[3], T[6]), b = Math.max(T[0], T[3], T[6]), c = Math.min(T[2], T[5], T[8]), d = Math.max(T[2], T[5], T[8]); return b < F.x0 || a > F.x0 + F.w / CELL || d < F.z0 || c > F.z0 + F.h / CELL; };
/** Every cell a triangle passes over, with its height there: points on it, less than half a cell apart. */
function over(T, F, fn) {
  const L = Math.max(Math.hypot(T[3] - T[0], T[5] - T[2]), Math.hypot(T[6] - T[0], T[8] - T[2]), Math.hypot(T[6] - T[3], T[8] - T[5])), n = Math.max(1, Math.ceil(L * CELL * 2)); let last = -1;
  for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) { const u = i / n, v = j / n, w = 1 - u - v, x = T[0] * w + T[3] * u + T[6] * v, z = T[2] * w + T[5] * u + T[8] * v, a = Math.floor((x - F.x0) * CELL), b = Math.floor((z - F.z0) * CELL); if (a < 0 || b < 0 || a >= F.w || b >= F.h) continue; const c = b * F.w + a, y = T[1] * w + T[4] * u + T[7] * v; if (c === last && Math.abs(T[1] - T[4]) + Math.abs(T[1] - T[7]) < 1e-6) continue; last = c; fn(c, y); }
}
/** Lifts the floor by steps: list as readFloors gives it. */
export function lift(list, F, step = STEP) { list.sort((a, b) => Math.max(a[1], a[4], a[7]) - Math.max(b[1], b[4], b[7])); for (const T of list) over(T, F, (c, y) => { const d = y - F.y[c]; if (d > 0 && d <= step) F.y[c] = y; }); }
/** Closes the cells where a triangle is at the height of a body: 1, and 3 when it also stands before the eyes. The triangle is cut to that band first: a tower costs as much as a wall. */
export function* close(g, m, F, every = 500) {
  let lo = Infinity, hi = -Infinity; for (let k = 0; k < F.y.length; k++) { if (F.y[k] < lo) lo = F.y[k]; if (F.y[k] > hi) hi = F.y[k]; } lo += STEP; hi += HEAD; const T = new Float64Array(9), n = only(g);
  for (let k = 0; k < n; k++) {
    if (k % every === every - 1) yield; tri(g.pos, g.idx, pick(g, k), m, T); if (Math.min(T[1], T[4], T[7]) > hi || Math.max(T[1], T[4], T[7]) < lo || outside(T, F)) continue;
    let P = [[T[0], T[1], T[2]], [T[3], T[4], T[5]], [T[6], T[7], T[8]]]; for (const [s, e] of [[1, lo], [-1, hi]]) { const Q = []; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], da = (a[1] - e) * s, db = (b[1] - e) * s; if (da >= 0) Q.push(a); if (da * db < 0) { const t = da / (da - db); Q.push([a[0] + (b[0] - a[0]) * t, e, a[2] + (b[2] - a[2]) * t]); } } P = Q; if (P.length < 2) break; }
    for (let i = 1; i + 1 < P.length; i++) { const a = P[0], b = P[i], c = P[i + 1]; T[0] = a[0]; T[1] = a[1]; T[2] = a[2]; T[3] = b[0]; T[4] = b[1]; T[5] = b[2]; T[6] = c[0]; T[7] = c[1]; T[8] = c[2]; const top = Math.max(a[1], b[1], c[1]); over(T, F, (q, y) => { const d = y - F.y[q]; if (d > STEP && d < HEAD) F.b[q] |= top - F.y[q] > TALL ? 3 : 1; }); }
  }
}
/** Inside a closed wall there is nobody: what cannot be reached from the edge of the map of cells is closed too. */
export function hollow(F) {
  const { w, h, b, y } = F, seen = new Uint8Array(w * h), Q = []; const add = (c, from) => { if (!seen[c] && !b[c] && (from < 0 || Math.abs(y[c] - y[from]) <= DROP)) { seen[c] = 1; Q.push(c); } }; for (let i = 0; i < w; i++) { add(i, -1); add((h - 1) * w + i, -1); } for (let j = 0; j < h; j++) { add(j * w, -1); add(j * w + w - 1, -1); }
  for (let q = 0; q < Q.length; q++) { const c = Q[q], i = c % w; if (i) add(c - 1, c); if (i < w - 1) add(c + 1, c); if (c >= w) add(c - w, c); if (c < w * (h - 1)) add(c + w, c); } let open = 0; for (let c = 0; c < seen.length; c++) if (seen[c]) open++; else b[c] ||= 1; F.open = open / seen.length; return F;
}

/** Where the outer stairs of a lot above the street run (grounds.js draws them): { x0, z0, side, k, lo, Y, drop }, or null. */
export function stairOf(w, b) { for (const t of terraces(w, b)) if (t.road && t.drop > .18) return t; return null; }
/** Height of the stairs at a point, or null when it is not on them: along the wall from -.43 (the top) to .43. */
export function stairAt(t, x, z) {
  const along = t.side % 2 === 0, nx = [0, 1, 0, -1][t.side], nz = [-1, 0, 1, 0][t.side], e = along ? x - (t.x0 + t.x1) / 2 : z - (t.z0 + t.z1) / 2, o = along ? (z - t.z0) * nz : (x - t.x0) * nx; if (o < -.05 || o > .094 || e < -.47 || e > .45) return null;
  if (o < 0) return e < -.29 ? t.Y + .022 : null; return t.lo + .012 + (t.Y + .010 - t.lo) * Math.min(1, Math.max(0, (.43 - e) / .74));
}

/** The map of cells around the walker. view: anything with world, net, terrain, buildings, grounds, flora, modern as the View has them; what is missing is not there to bump into. */
export class Solid {
  constructor(view) { this.v = view; this.w = view.world; this.tiles = new Map(); this.lots = new Map(); this.bins = new WeakMap(); this.src = new WeakMap(); /* numbers by shape: what is being read must not go away */ this.again = new Map(); this.job = null; this.wanted = []; this.at = null; }
  // ---------------------------------------------------------------- the ground without anything on it
  base(px, pz) {
    const { w, v } = this, x = Math.floor(px), y = Math.floor(pz); if (!w.inb(x, y)) return 0; const i = y * w.size + x, n = w.net[i];
    if (n & ~NET.WIRE && !(n & HARD)) { const s = v.net.surfaceY(px, pz); return n & NET.ROAD && !(n & (NET.HIGHWAY | NET.RAMP)) ? s + (axisAt(px - x, pz - y, v.net.masks(x, y).road) > HALF ? PAVE : ROADBED) : s + ROADBED; } return v.terrain.ground(px, pz);
  }
  /** Can nobody stand on this tile at all? */
  wet(x, y, px, pz, h) { const w = this.w, i = y * w.size + x; if (w.net[i] & NET.BRIDGE) return false; if (w.water[i]) return h < this.v.terrain.waterY(x, y) + .006; return h < w.seaLevel * HS - .085 && this.v.terrain.shoreKind(x, y) === WATER.SEA; }
  // ---------------------------------------------------------------- triangles
  /** Which triangles of a merged mesh lie over which tile. */
  bin(g) { let B = this.bins.get(g); if (B) return B; const p = g.pos, idx = g.idx, n = idx.length; B = new Map(); for (let t = 0; t + 2 < n; t += 3) { let a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (let k = 0; k < 3; k++) { const i = idx[t + k] * 3; a = Math.min(a, p[i]); b = Math.max(b, p[i]); c = Math.min(c, p[i + 2]); d = Math.max(d, p[i + 2]); } for (let y = Math.floor(c); y <= Math.floor(d); y++) for (let x = Math.floor(a); x <= Math.floor(b); x++) { const k = y * 65536 + x, l = B.get(k); l ? l.push(t) : B.set(k, [t]); } } this.bins.set(g, B); return B; }
  /** The merged meshes over a tile, as the card has them. */
  sets(x, y) { const v = this.v, out = []; for (const [grid, sets] of [[v.net?.grid, [v.net?.fine, v.net?.props]], [v.grounds?.grid, v.grounds?.sets && [v.grounds.sets[0]]]]) if (grid) { const c = this.chunk(grid, x, y); for (const L of sets) { const m = L?.[c]; if (m?.userData.full) out.push([m.geometry, c, grid === v.net?.grid]); } } return out; }
  /** Those shapes with their numbers. The page lets go of the numbers of lots, bridges and street furniture once the card has them (upload.js): those are worked out again, by the same hand and only for the squares one walks in. */
  *merged(x, y) { const out = []; for (const g of yield* this.shapes(x, y)) { let o = this.src.get(g); if (!o) this.src.set(g, o = { pos: g.attributes.position.array, idx: g.index.array, col: g.attributes.aCol.array }); out.push(o); } return out; }
  *shapes(x, y) {
    const out = []; for (const [g, c, net] of this.sets(x, y)) {
      if (this.src.has(g) || g.index?.array && g.attributes.position?.array && g.attributes.aCol?.array) { out.push(g); continue; } const key = (net ? 'n' : 'g') + c; let o = this.again.get(key);
      if (!o || !o.of.includes(g.id)) { o = { of: [g.id], l: [] }; if (net) { const v = this.v.net, r = yield* v.chunkSteps(c); o.of = [v.fine, v.props].map(L => L[c]?.geometry.id); if (r) { r.road.dispose(); o.l = [r.fine, r.props]; } } else { const G = this.v.grounds, copy = Object.create(G); copy.put = (k, _, q) => { if (!k) o.l = q ? [q] : []; else q?.dispose(); }; const it = G.steps.call(copy, c); while (!it.next().done) yield; } this.again.delete(key); this.again.set(key, o); if (this.again.size > 10) this.again.delete(this.again.keys().next().value); }
      const q = o.l.length > 1 ? o.l[o.of.indexOf(g.id)] : o.l[0]; if (q?.index?.count) out.push(q); } return out;
  }
  chunk(g, x, y) { return Math.floor(y / g.side) * g.nc + Math.floor(x / g.side); }
  /** Instances of the small things of the streets that do not move. */
  *things(x, y) {
    const d = this.v.modern?.details; if (!d?.mesh?.geometry?.index) return; const M = d.mesh, D = M._matricesTexture.image.data, pos = M.geometry.attributes.position.array, idx = M.geometry.index.array;
    for (let cy = Math.floor((y - .3) / 8); cy <= Math.floor((y + 1.3) / 8); cy++) for (let cx = Math.floor((x - .3) / 8); cx <= Math.floor((x + 1.3) / 8); cx++) { const C = d.chunks[cy * d.nc + cx]; if (!C?.n) continue; for (let i = 0; i < C.n; i++) { const k = d.kindList[C.kind[i]]; if (k.moves && k.by !== 10) continue; const o = (C.pages[i / 16 | 0] * 16 + i % 16) * 16, X = D[o + 12], Z = D[o + 14]; if (X < x - .3 || X > x + 1.3 || Z < y - .3 || Z > y + 1.3) continue; const q = M._geometryInfo[(k.own || k.g)[1]]; if (q) yield [{ pos, idx, from: q.start, to: q.start + q.count }, { e: D, o }]; } }
  }
  *trunks(x, y) { const f = this.v.flora; if (!f?.chunks) return; const c = f.chunks[Math.floor(y / 16) * f.nc + Math.floor(x / 16)]; if (!c) return; for (let s = 0; s < c.d.length; s++) { if (s === 4) continue; const { m, n } = c.d[s]; for (let i = 0; i < n; i++) { const X = m[i * 16 + 12], Z = m[i * 16 + 14]; if (X >= x - .05 && X < x + 1.05 && Z >= y - .05 && Z < y + 1.05) yield [X, Z, s === 6 ? .055 : .014]; } } }
  // ---------------------------------------------------------------- one lot, one tile
  /** The cells of a whole building, worked out once for its shape and place. */
  *lot(it) {
    const { b } = it, F = { x0: b.x, z0: b.y, w: b.w * CELL, h: b.h * CELL, y: new Float32Array(b.w * b.h * C2), b: new Uint8Array(b.w * b.h * C2) }, M = this.v.buildings.mesh, gi = it.m.g[0] >= 0 ? it.m.g[0] : it.m.g[1] >= 0 ? it.m.g[1] : it.m.g[2], q = M._geometryInfo[gi], g = { pos: M.geometry.attributes.position.array, idx: M.geometry.index.array, from: q.start, to: q.start + q.count }, m = { x: it.cx, y: it.y, z: it.cz, c: Math.cos(it.rot), s: Math.sin(it.rot), sx: it.sc[0], sy: it.sc[1], sz: it.sc[2] };
    F.y.fill(it.y); let list = []; readFloors(g, m, F, list); yield; lift(list, F); yield; yield* close(g, m, F); const t = stairOf(this.w, b); if (t) for (let j = 0; j < F.h; j++) for (let i = 0; i < F.w; i++) { const h = stairAt(t, F.x0 + (i + .5) / CELL, F.z0 + (j + .5) / CELL); if (h !== null) { F.y[j * F.w + i] = h; F.b[j * F.w + i] = 0; } }
    // an edge of the lot over the sea or in it
    for (let j = 0; j < F.h; j++) for (let i = 0; i < F.w; i++) { const c = j * F.w + i; if (F.b[c]) continue; const x = b.x + (i / CELL | 0), y = b.y + (j / CELL | 0); if (this.w.water[y * this.w.size + x] && F.y[c] < it.y + .012) F.b[c] = 1; } yield; hollow(F); F.key = it.key; F.at = it.y; F.rot = it.rot; F.id = b.id; return F;
  }
  stamp(x, y) { const w = this.w; if (!w.inb(x, y)) return ''; const i = y * w.size + x, id = w.bld[i]; if (id) { const it = this.v.buildings.items.get(id); return it ? `b${id}|${it.key}|${it.y}|${it.rot}|${it.cut >= 900 ? 1 : 0}` : 'b?'; } let s = `${w.net[i]}|${w.water[i]}|${w.trees[i]}|${w.hazard[i]}|${w.corner(x, y)},${w.corner(x + 1, y)},${w.corner(x, y + 1)},${w.corner(x + 1, y + 1)}`; for (const [g] of this.sets(x, y)) s += '|' + g.id; const d = this.v.modern?.details; if (d) { const C = d.chunks[Math.floor(y / 8) * d.nc + Math.floor(x / 8)]; if (C) s += '|' + C.n + ',' + C.y.toFixed(2); } return s; }
  *tile(x, y) {
    const w = this.w, i = y * w.size + x, T = { x, y, y0: null, h: new Float32Array(C2), b: new Uint8Array(C2), stamp: this.stamp(x, y) }, id = w.bld[i];
    if (id) {
      const it = this.v.buildings.items.get(id); if (!it) { T.b.fill(1); return T; } let F = this.lots.get(id); if (!F || F.key !== it.key || F.at !== it.y || F.rot !== it.rot) { F = yield* this.lot(it); this.lots.set(id, F); }
      const ox = (x - it.b.x) * CELL, oz = (y - it.b.y) * CELL; for (let j = 0; j < CELL; j++) for (let k = 0; k < CELL; k++) { const c = (oz + j) * F.w + ox + k; T.h[j * CELL + k] = F.y[c]; T.b[j * CELL + k] = F.b[c]; }
    } else {
      const F = { x0: x, z0: y, w: CELL, h: CELL, y: T.h, b: T.b }; for (let j = 0; j < CELL; j++) for (let k = 0; k < CELL; k++) { const px = x + (k + .5) / CELL, pz = y + (j + .5) / CELL, h = T.h[j * CELL + k] = this.base(px, pz); if (this.wet(x, y, px, pz, h)) T.b[j * CELL + k] = 1; } yield;
      const list = [], G = []; for (const g of yield* this.merged(x, y)) { const l = this.bin(g).get(y * 65536 + x); if (l) G.push([{ pos: g.pos, idx: g.idx, list: l }, null]); yield; } for (const [g, m] of G) readFloors(g, m, F, list); lift(list, F, .016); yield; for (const [g, m] of G) { yield* close(g, m, F); yield; } let n = 0; for (const [g, m] of this.things(x, y)) { yield* close(g, m, F); if (++n % 3 === 0) yield; }
      for (const [X, Z, r] of this.trunks(x, y)) for (let j = Math.floor((Z - r - y) * CELL); j <= Math.floor((Z + r - y) * CELL); j++) for (let k = Math.floor((X - r - x) * CELL); k <= Math.floor((X + r - x) * CELL); k++) if (j >= 0 && k >= 0 && j < CELL && k < CELL) T.b[j * CELL + k] = 1;
      for (const [dx, dy] of DIRS) { const q = w.inb(x + dx, y + dy) && w.buildingAt(x + dx, y + dy), t = q && stairOf(w, q); if (!t) continue; for (let j = 0; j < CELL; j++) for (let k = 0; k < CELL; k++) { const h = stairAt(t, x + (k + .5) / CELL, y + (j + .5) / CELL); if (h !== null) { T.h[j * CELL + k] = h; T.b[j * CELL + k] = 0; } } }
    } return T;
  }
  // ---------------------------------------------------------------- asking
  key(x, y) { return y * 65536 + x; }
  /** The tile, worked out now if it was not known. */
  now(x, y) { const k = this.key(x, y); let T = this.tiles.get(k); if (T) return T; if (this.job?.k === k) { T = finish(this.job.it); this.job = null; } else T = finish(this.tile(x, y)); this.tiles.set(k, T); return T; }
  cell(px, pz) { const x = Math.floor(px), y = Math.floor(pz); if (!this.w.inb(x, y)) return null; const T = this.now(x, y), c = Math.min(CELL - 1, (pz - y) * CELL | 0) * CELL + Math.min(CELL - 1, (px - x) * CELL | 0); _c.y = T.h[c]; _c.b = T.b[c]; return _c; }
  /** Smooth height under the feet: on slopes the ground itself, on what was built the height of the cell. */
  floor(px, pz) { const c = this.cell(px, pz); if (!c) return 0; const h = c.y, x = Math.floor(px), y = Math.floor(pz); if (this.w.bld[y * this.w.size + x]) return h; const b = this.base(px, pz); return Math.abs(b - h) < .012 ? b : h; }
  /** Does a body fit here, coming from height `from`? */
  free(px, pz, from = null) {
    const c = this.cell(px, pz); if (!c || c.b) return false; const h = c.y; if (from !== null && (h - from > STEP + .004 || from - h > DROP)) return false; const w = this.w, m = .06; if (px < w.x0 + m || pz < w.y0 + m || px > w.x1 - m || pz > w.y1 - m) return false;
    for (let i = 0; i < 8; i++) { const q = this.cell(px + RING[i][0], pz + RING[i][1]); if (!q || q.b || q.y - h > STEP + .012) return false; } return true;
  }
  /** Moves p { x, z, y } by (dx, dz) in small steps; along a wall it slides. Returns how far it went. */
  move(p, dx, dz) {
    const L = Math.hypot(dx, dz), n = Math.ceil(L / .009); let went = 0; if (!n) return 0; const sx = dx / n, sz = dz / n, s = L / n; let here = this.floor(p.x, p.z);
    for (let k = 0; k < n; k++) { let ok = false; for (const [a, f] of SLIDE) { const c = Math.cos(a), q = Math.sin(a), X = p.x + (sx * c - sz * q) * f, Z = p.z + (sx * q + sz * c) * f; if (this.free(X, Z, here)) { p.x = X; p.z = Z; here = this.floor(X, Z); went += s * f; ok = true; break; } } if (!ok) break; } p.y = here; return went;
  }
  /** The nearest free place to (x, z), looking up to `reach` tiles away; good(x, y): is this tile fit to stand on? */
  nearest(px, pz, reach = 2, good = null) {
    if (!good || good(Math.floor(px), Math.floor(pz))) if (this.free(px, pz)) return { x: px, z: pz, y: this.floor(px, pz) }; for (let r = 1; r <= reach * 12; r++) { const d = r / 12, n = Math.min(96, 6 * r); for (let i = 0; i < n; i++) { const a = i / n * 6.28319 + r * .7, x = px + Math.cos(a) * d, z = pz + Math.sin(a) * d; if (!this.w.inb(Math.floor(x), Math.floor(z)) || good && !good(Math.floor(x), Math.floor(z))) continue; if (this.free(x, z) && this.roomy(x, z)) return { x, z, y: this.floor(x, z) }; } } return null;
  }
  /** Not a closed pocket: from here one can go at least a few steps some way. */
  roomy(x, z) { const h = this.floor(x, z), seen = new Set(['0,0']), Q = [[0, 0, h]]; for (let q = 0; q < Q.length && Q.length < 60; q++) for (const [dx, dz] of DIRS) { const i = Q[q][0] + dx, j = Q[q][1] + dz, k = i + ',' + j; if (seen.has(k)) continue; seen.add(k); const X = x + i * .04, Z = z + j * .04; if (this.free(X, Z, Q[q][2])) Q.push([i, j, this.floor(X, Z)]); } return Q.length >= 60; }
  // ---------------------------------------------------------------- walls before the eyes
  /** How far one sees from (x, z), with the feet at y, before a wall, a hedge or a shop window stands there. Posts and low things do not count. */
  sight(x, z, y, yaw, far = 1.4) { const s = Math.sin(yaw) * .02, c = Math.cos(yaw) * .02, n = Math.round(far / .02); for (let k = 1; k <= n; k++) { const q = this.cell(x + s * k, z + c * k); if (q && (q.b & 2 || q.y - y > TALL)) return k * .02; } return far; }
  /** The nearest wall within R: { d, x, z }, the way out of it as a unit vector; null when there is none. */
  wall(px, pz, y, R = .13) {
    const n = Math.ceil(R * CELL), X = Math.floor(px * CELL), Z = Math.floor(pz * CELL); let d = R, x = 0, z = 0, sx = 0, sz = 0; for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) { const q = this.cell((X + i + .5) / CELL, (Z + j + .5) / CELL); if (!q || !(q.b & 2 || q.y - y > TALL)) continue; const ax = px - Math.max((X + i) / CELL, Math.min((X + i + 1) / CELL, px)), az = pz - Math.max((Z + j) / CELL, Math.min((Z + j + 1) / CELL, pz)), l = Math.hypot(ax, az); if (l >= R || l < 1e-6) continue; const k = (1 - l / R) ** 2 / l; sx += ax * k; sz += az * k; if (l < d) { d = l; x = ax / l; z = az / l; } }
    if (d >= R) return null; const l = Math.hypot(sx, sz); return l > 1e-6 && (sx * x + sz * z) / l > .5 ? { d, x: sx / l, z: sz / l } : { d, x, z };
  }
  /** Can one go straight on from here for L, without sliding along anything? */
  straight(x, z, y, dx, dz, L = .17) { let here = y; for (let k = 1; k <= 12; k++) { const X = x + dx * L * k / 12, Z = z + dz * L * k / 12; if (!this.free(X, Z, here)) return false; here = this.floor(X, Z); } return true; }
  // ---------------------------------------------------------------- keeping up
  /** Works for at most `ms`: tiles around (x, z) are made ready, those that have changed are made again, those left behind are let go. */
  pump(x, z, ms = 1.5, r = 2) {
    const t0 = performance.now(), X = Math.floor(x), Y = Math.floor(z); if (!this.job) { this.turn = ((this.turn || 0) + 1) % ((r * 2 + 1) ** 2); for (let k = 0; k < ORDER.length; k++) { const [a, b] = ORDER[k]; if (Math.max(Math.abs(a), Math.abs(b)) > r || !this.w.inb(X + a, Y + b)) continue; const q = this.key(X + a, Y + b), T = this.tiles.get(q); if (!T || k === this.turn && T.stamp !== this.stamp(X + a, Y + b)) { this.job = { k: q, it: this.tile(X + a, Y + b) }; break; } } if (this.tiles.size > 220) for (const [q, T] of this.tiles) if (Math.abs(T.x - X) > 6 || Math.abs(T.y - Y) > 6) this.tiles.delete(q); if (this.lots.size > 60) for (const [id, F] of this.lots) if (Math.abs(F.x0 - X) > 12 || Math.abs(F.z0 - Y) > 12) this.lots.delete(id); }
    while (this.job && performance.now() - t0 < ms) { const s = this.job.it.next(); if (s.done) { this.tiles.set(this.job.k, s.value); this.job = null; return true; } } return false;
  }
  /** Something was built or knocked down: rectangles of tiles. */
  forget(x0, y0, x1, y1) { for (const [q, T] of this.tiles) if (T.x >= x0 - 1 && T.x <= x1 + 1 && T.y >= y0 - 1 && T.y <= y1 + 1) this.tiles.delete(q); }
  dispose() { this.tiles.clear(); this.again.clear(); this.lots.clear(); this.job = null; this.bins = new WeakMap(); }
}
const _c = { y: 0, b: 0 }, finish = it => { let s; do s = it.next(); while (!s.done); return s.value; }, RING = Array.from({ length: 8 }, (_, i) => [Math.cos(i * Math.PI / 4) * BODY, Math.sin(i * Math.PI / 4) * BODY]);
const SLIDE = [[0, 1], [.5, .85], [-.5, .85], [1, .54], [-1, .54], [1.4, .2], [-1.4, .2]], ORDER = []; for (let b = -4; b <= 4; b++) for (let a = -4; a <= 4; a++) ORDER.push([a, b]); ORDER.sort((p, q) => p[0] * p[0] + p[1] * p[1] - q[0] * q[0] - q[1] * q[1]);

const OPEN = NET.HIGHWAY | NET.TUNNEL | NET.RAMP | NET.RAIL;
/** Is this a street to walk in? */
export const street = (w, x, y) => { if (!w.inb(x, y)) return false; const v = w.net[y * w.size + x]; return !!(v & TOWN) && !(v & OPEN); };
/** Is this a beach or a quay: dry, open ground beside the sea? */
export const shore = (w, x, y) => { if (!w.inb(x, y)) return false; const i = y * w.size + x; if (w.water[i] || w.bld[i] || w.net[i] & ~NET.WIRE) return false; for (const [a, b] of DIRS) if (w.inb(x + a, y + b) && w.water[(y + b) * w.size + x + a] === WATER.SEA) return true; return false; };
/** Tiles where one can come down, the nearest first: { x, y, kind }. Streets before shores at the same distance. */
export function landings(w, x, y, reach = 12) { const out = []; for (let b = -reach; b <= reach; b++) for (let a = -reach; a <= reach; a++) { const d = Math.hypot(a, b); if (d > reach) continue; const kind = street(w, x + a, y + b) ? 'street' : shore(w, x + a, y + b) ? 'shore' : null; if (kind) out.push({ x: x + a, y: y + b, kind, d: d + (kind === 'shore' ? .6 : 0) }); } return out.sort((p, q) => p.d - q.d); }
/** Where on a street tile a person stands, and which way they look: on the pavement, along the street. */
export function stand(net, x, y) { const m = net.masks(x, y), a = m.road || m.tram || m.bike || 5, ns = a & 5, off = .37; return ns && !(a & 10) ? { x: x + .5 + off, z: y + .5, yaw: a & 1 ? Math.PI : 0 } : a & 10 && !ns ? { x: x + .5, z: y + .5 + off, yaw: a & 2 ? Math.PI / 2 : -Math.PI / 2 } : { x: x + .87, z: y + .87, yaw: a & 1 ? Math.PI : a & 8 ? -Math.PI / 2 : a & 4 ? 0 : Math.PI / 2 }; }

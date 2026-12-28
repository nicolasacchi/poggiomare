// What people make of the ground between the buildings: stone walls and steps where a lot stands above the street, gardens around public
// buildings, market stalls, washing hung across the lanes, boats at their moorings; parasols in summer and strings of lamps for the patron's feast.
import { Mesh, Group } from 'three';
import { NET, HAZ, ZONE, WATER, HEIGHT_SCALE as HS } from '../core/constants.js';
import { BUILDINGS } from '../core/catalog.js';
import { cityMaterial } from './materials.js';
import { Builder, M, blankGeometry, groundAt, shade } from './builder.js';
import { Grid } from './chunks.js';
import { lowered, quayY } from './basins.js';
import { P, tree, bench, umbrella, boat, lamp } from './kit.js';

export const PATCH = 24;
const h2 = (x, y, k) => { let h = Math.imul(x + 374761, 668265263) ^ Math.imul(y + 1274126, 2147483647) ^ Math.imul(k + 97, 1597334677); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
/** Chance of a place, by its name. */
const luck = (w, x, y, k) => h2(x - w.ox, y - w.oy, k);
const WAYS = NET.ROAD | NET.HIGHWAY | NET.RAIL | NET.TRAM | NET.BIKE | NET.RAMP, SIDES = [[0, -1], [1, 0], [0, 1], [-1, 0]];
const PUBLIC = new Set(['service', 'leisure', 'honour', 'great', 'water']), STONES = [0xd6c199, 0xcfb78c, 0xdcc9a6], BUNT = [0xd8517d, 0xefb93c, 0x3aa39b, 0xf7f3ea, 0xe58a3a], CLOTH = [0xf7f3ea, 0x8fc0c8, 0xf0c060, 0xf7f3ea, 0xd9775a, 0xb9cfa6];
export const KINDS = ['main', 'summer', 'feast'];

/** Height of the ground outside each stretch of a building's sides: [{side, k, x0, z0, x1, z1, lo, drop, road}] for the stretches that stand above it. */
export function terraces(w, b) {
  const n = w.size; let top = 0; for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) top = Math.max(top, w.maxH(x, y)); const Y = top * HS, out = [];
  for (let s = 0; s < 4; s++) for (let k = 0; k < (s % 2 ? b.h : b.w); k++) {
    const x0 = s === 1 ? b.x + b.w : s === 3 ? b.x : b.x + k, z0 = s === 2 ? b.y + b.h : s === 0 ? b.y : b.y + k, x1 = s % 2 ? x0 : x0 + 1, z1 = s % 2 ? z0 + 1 : z0, lo = Math.min(w.corner(x0, z0), w.corner(x1, z1)) * HS; if (Y - lo < .1) continue;
    const ox = s === 1 ? x0 : s === 3 ? x0 - 1 : x0, oz = s === 2 ? z0 : s === 0 ? z0 - 1 : z0, i = oz * n + ox, inside = w.inb(ox, oz); if (inside && w.bld[i]) { const q = w.buildingAt(ox, oz); let t = 0; if (q) for (let y = q.y; y < q.y + q.h; y++) for (let x = q.x; x < q.x + q.w; x++) t = Math.max(t, w.maxH(x, y)); if (t >= top) continue; }
    out.push({ side: s, k, x0, z0, x1, z1, lo, Y, drop: Y - lo, road: inside && !!(w.net[i] & (NET.ROAD | NET.TRAM)) && !(w.net[i] & (NET.BRIDGE | NET.TUNNEL)) });
  }
  return out;
}
const cat = b => BUILDINGS[b.type]?.cat || BUILDINGS[b.type]?.category || BUILDINGS[b.type]?.group || '', house = b => !!b && /^R[LH]_/.test(b.type) && !b.abandoned;

export class Grounds {
  constructor(world, U, scene, terrain) {
    this.world = world; this.terrain = terrain; this.grid = new Grid(world, PATCH); this.nc = this.grid.nc; this.eye = null; this.upload = null; this.mat = cityMaterial(U, 'LAND'); this.group = new Group(); this.group.name = 'grounds'; scene.add(this.group); this.sets = KINDS.map(() => []); this.show = { main: true, summer: false, feast: false }; this.far = 60; this.off = false; this.year = 2000;
    this.dirty = new Set(); this.keys = new Array(this.nc * this.nc).fill(NaN); this.mark(world.x0 + 3, world.y0 + 3, world.x1 - 4, world.y1 - 4);
  }
  put(j, c, g) {
    const full = !!g; let m = this.sets[j][c]; if (!m) { if (!full) return; m = this.sets[j][c] = new Mesh(blankGeometry(), this.mat); m.name = 'grounds_' + KINDS[j]; m.castShadow = KINDS[j] !== 'feast'; m.receiveShadow = true; m.renderOrder = -1; m.matrixAutoUpdate = m.visible = false; this.group.add(m); }
    m.geometry.dispose(); m.geometry = g || blankGeometry(); m.userData.full = full; if (full) this.upload?.add(m.geometry);
  }
  /** The card has lost everything: see terrain.js. */
  renew() { for (const L of this.sets) L.forEach(m => { m.geometry = blankGeometry(); m.userData.full = m.visible = false; }); this.keys.fill(NaN); this.job = null; for (const c of this.grid.known()) this.dirty.add(c); }
  /** Nothing built, zoned or dangerous here: ground that a town can plant. */
  free(x, y) { const w = this.world; if (!w.inb(x, y)) return false; const i = y * w.size + x; return !w.bld[i] && !w.water[i] && !w.zone[i] && !(w.net[i] & ~NET.WIRE) && !w.hazard[i] && !w.trees[i]; }
  /** Is the tile part of the grounds of a public building? */
  garden(x, y) { if (!this.free(x, y)) return false; const w = this.world; for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) if (w.inb(x + a, y + b) && Math.abs(a) + Math.abs(b) < 4) { const q = w.buildingAt(x + a, y + b); if (q && PUBLIC.has(cat(q))) return true; } return false; }
  // everything the drawing of a patch depends on, two tiles beyond its border included; what changes elsewhere in a town must not redraw it
  key(c) { const w = this.world, n = w.size, x0 = c % this.nc * PATCH, y0 = (c / this.nc | 0) * PATCH; let h = this.year < 2035 ? 7 : 11; for (let y = Math.max(w.y0, y0 - 3); y < Math.min(w.y1, y0 + PATCH + 3); y++) for (let x = Math.max(w.x0, x0 - 3); x < Math.min(w.x1, x0 + PATCH + 3); x++) { const i = y * n + x; h = Math.imul(h ^ (w.bld[i] + 1), 16777619); h = Math.imul(h ^ (w.net[i] << 8 | w.zone[i] << 4 | w.water[i] << 2 | (w.trees[i] ? 1 : 0) | (w.hazard[i] ? 2048 << 8 : 0)), 16777619); h ^= h >>> 13; } return h; }
  build(c) { const it = this.steps(c); while (!it.next().done); }
  *steps(c) {
    const w = this.world, n = w.size, { x0: X0, y0: Y0, x1: X1, y1: Y1 } = this.grid.rect(c), b = new Builder(0), su = new Builder(0), fe = new Builder(0);
    for (let y = Y0; y < Y1; y++) { if (y > Y0) yield; for (let x = X0; x < X1; x++) {
      const i = y * n + x, id = w.bld[i]; if (id) { const q = w.buildings.get(id); if (q && q.x === x && q.y === y) { if (!w.water[i]) this.walls(b, q); if (house(q)) this.washing(b, q); } continue; }
      if (w.water[i]) { this.mooring(b, x, y); continue; } if (w.hazard[i]) continue; const v = w.net[i];
      if (v & NET.ROAD && !(v & (NET.HIGHWAY | NET.BRIDGE | NET.TUNNEL | NET.RAMP | NET.RAIL))) { this.lane(b, fe, x, y); continue; } if (v & ~NET.WIRE) continue;
      if (w.isFlat(x, y) && this.garden(x, y) && this.terrain.shoreKind(x, y) !== WATER.FRESH) this.plant(b, x, y); /* the rounded bank of a pond takes part of the tile */ else if (this.terrain.shoreKind(x, y) === WATER.SEA && this.free(x, y)) this.beach(su, x, y);
    } }
    for (const [j, k] of [b, su, fe].entries()) { yield; this.put(j, c, k.i.length ? yield* k.geometrySteps((X, Y, Z) => Y - groundAt(w, X, Z)) : null); } this.stale = true;
  }
  /** The land behind a lot cut down to the sea: a wall that follows the ground, with a coping. */
  bank(b, q) {
    const w = this.world, y0 = quayY(w), col = STONES[luck(this.world, q.x, q.y, 3) * 3 | 0], th = .05;
    for (let s = 0; s < 4; s++) for (let k = 0; k < (s % 2 ? q.h : q.w); k++) {
      const [nx, nz] = SIDES[s], x0 = s === 1 ? q.x + q.w : q.x + (s === 3 ? 0 : k), z0 = s === 2 ? q.y + q.h : q.y + (s === 0 ? 0 : k), x1 = s % 2 ? x0 : x0 + 1, z1 = s % 2 ? z0 + 1 : z0, a = w.corner(x0, z0) * HS, c = w.corner(x1, z1) * HS; if (Math.max(a, c) < y0 + .03) continue;
      const m = b.far ? 1 : 4, X = t => x0 + (x1 - x0) * t, Z = t => z0 + (z1 - z0) * t; for (let i = 0; i < m; i++) { const t0 = i / m, t1 = (i + 1) / m, h0 = a + (c - a) * t0, h1 = a + (c - a) * t1, hm = Math.max(h0, h1); if (hm < y0 + .03) continue; const cx = X((t0 + t1) / 2) - nx * th / 2, cz = Z((t0 + t1) / 2) - nz * th / 2, L = 1 / m; b.box(cx, y0 - .5, cz, s % 2 ? th : L, hm + .5 - y0, s % 2 ? L : th, col, { mat: M.STONE }); b.box(cx, hm, cz, s % 2 ? th + .03 : L, .03, s % 2 ? L : th + .03, P.trim); }
      const e = luck(this.world, x0, z0, 5 + s); if (e < .6 && Math.min(a, c) > y0 + .2) b.blob(X(.2 + e) - nx * .07, Math.min(a, c) - .12, Z(.2 + e) - nz * .07, .08, .16, 7, e < .3 ? P.bloom : P.hedge, { mat: M.EVERGREEN, rings: 3 });
    }
  }
  walls(b, q) {
    if (lowered(this.world, q)) return this.bank(b, q);
    const T = terraces(this.world, q); if (!T.length) return; const col = STONES[luck(this.world, q.x, q.y, 3) * 3 | 0]; let stair = false;
    for (const t of T) {
      const [nx, nz] = SIDES[t.side], cx = (t.x0 + t.x1) / 2 - nx * .018, cz = (t.z0 + t.z1) / 2 - nz * .018, along = t.side % 2 === 0, y0 = t.lo - .12, H = t.Y + .02 - y0; const bar = (y, h, th, len, c, o) => b.box(cx, y, cz, along ? len : th, h, along ? th : len, c, o);
      bar(y0, H, .034, .985, col, { mat: M.STONE }); bar(t.Y + .012, .03, .062, 1, P.trim);
      if (t.drop > .18) for (const e of [-.36, 0, .36]) { const u = (t.x0 + t.x1) / 2 + (along ? e : nx * .006), v = (t.z0 + t.z1) / 2 + (along ? nz * .006 : e); b.box(u, y0, v, along ? .07 : .05, H * .84, along ? .05 : .07, shade(col, .9), { mat: M.STONE }); }
      if (t.road && !stair && t.drop > .18) { stair = true; const m = Math.max(4, Math.round(t.drop / .05)), L = .86 / m; for (let s = 0; s < m; s++) { const e = -.43 + L * (s + .5), g = t.lo - .04, hh = t.Y + .02 - g - (t.Y - t.lo) * (s + .5) / m; const ax = (t.x0 + t.x1) / 2 + (along ? e : nx * .035), az = (t.z0 + t.z1) / 2 + (along ? nz * .035 : e); b.box(ax, g, az, along ? L : .10, hh, along ? .10 : L, 0xe6d6b4, { mat: M.STONE, top: P.trim }); } }
      else if (luck(this.world, t.x0, t.z0, 7 + t.side) < .5) { const e = (luck(this.world, t.x0, t.z0, 11) - .5) * .7, u = cx + (along ? e : nx * .02), v = cz + (along ? nz * .02 : e); b.blob(u, t.Y - .07, v, .085, .13, 7, luck(this.world, t.x0, t.z0, 12) < .5 ? P.bloom : P.hedge, { mat: M.EVERGREEN, rings: 3 }); }
    }
  }
  // washing: on two poles between neighbouring gardens
  washing(b, q) {
    if (!q.type.startsWith('RL') || luck(this.world, q.x, q.y, 21) > .4) return; const w = this.world, r = w.inb(q.x + q.w, q.y) && w.buildingAt(q.x + q.w, q.y); if (!house(r) || r === q) return; const x = q.x + q.w, y = Math.max(w.maxH(q.x, q.y), w.maxH(r.x, r.y)) * HS + .02, z = q.y + .28; if (Math.abs(w.maxH(q.x, q.y) - w.maxH(r.x, r.y)) > 0) return;
    for (const s of [0, .46]) b.box(x, y, z + s, .012, .20, .012, P.woodD); this.line(b, [x, y + .19, z], [x, y + .19, z + .46], 4, luck(this.world, x, z, 22), .085);
  }
  // cloths on a slack line from a to b
  line(b, a, c, k, seed, size) {
    const at = t => [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t - Math.sin(t * Math.PI) * .035, a[2] + (c[2] - a[2]) * t], L = Math.hypot(c[0] - a[0], c[2] - a[2]), ux = (c[0] - a[0]) / L, uz = (c[2] - a[2]) / L; for (let i = 0; i < 4; i++) b.beam(at(i / 4), at((i + 1) / 4), .004, 0x5a5148);
    for (let i = 0; i < k; i++) { const m = at((i + .5) / k), s = size * (.8 + .4 * h2(i, k, seed * 999 | 0)), h = s * (1 + .5 * h2(i, 5, seed * 999 | 0)), A = [m[0] - ux * s * .45, m[1] - h, m[2] - uz * s * .45], B = [m[0] + ux * s * .45, m[1] - h, m[2] + uz * s * .45], C = [m[0] + ux * s * .45, m[1], m[2] + uz * s * .45], D = [m[0] - ux * s * .45, m[1], m[2] - uz * s * .45], col = CLOTH[(i + seed * 60 | 0) % CLOTH.length]; b.quad(A, B, C, D, col).quad(B, A, D, C, shade(col, .92)); }
  }
  // a street between two rows of houses: washing overhead, and the lamps and paper flags of the feast
  lane(b, fe, x, y) {
    const w = this.world, X0 = x - w.ox + 960, Y0 = y - w.oy + 960 /* names, kept above zero */, at = (a, c) => w.inb(a, c) ? w.buildingAt(a, c) : null, E = at(x + 1, y), W = at(x - 1, y), N = at(x, y - 1), S = at(x, y + 1), ew = E && W && !N && !S, ns = N && S && !E && !W; if (!ew && !ns) return; const p = ew ? W : N, q = ew ? E : S, g = w.elevation(x + .5, y + .5), X = x + .5, Z = y + .5, h = luck(this.world, x, y, 31), grown = o => /^[RC][LH]_/.test(o.type); if (!grown(p) || !grown(q)) return;
    if (house(p) && house(q) && p.type.startsWith('RH') && q.type.startsWith('RH') && this.year < 2035 && h < .34) this.line(b, ew ? [x - .06, g + .62, Z] : [X, g + .62, y - .06], ew ? [x + 1.06, g + .60, Z] : [X, g + .60, y + 1.06], 7, luck(this.world, x, y, 32), .11);
    if ((x + y) % 2) return; const hi = g + .56, a = ew ? [x + .04, Z] : [X, y + .04], c = ew ? [x + .96, Z] : [X, y + .96]; for (const e of [a, c]) fe.box(e[0], g, e[1], .018, .58, .018, P.trim); const k = 9, P0 = t => [a[0] + (c[0] - a[0]) * t, hi - Math.sin(t * Math.PI) * .10, a[1] + (c[1] - a[1]) * t];
    for (let i = 0; i < k; i++) { const A = P0(i / k), B = P0((i + 1) / k), m = P0((i + .5) / k), col = BUNT[(i + X0 + Y0) % BUNT.length]; fe.beam(A, B, .004, P.dark); fe.box(m[0], m[1] - .02, m[2], .036, .036, .036, col, { mat: M.LAMP }); const o = ew ? [.03, 0] : [0, .03], T = [A, B, [m[0], m[1] - .085, m[2]]]; if (i % 2 === 0) { fe.tri([m[0] - o[0], m[1] - .012, m[2] - o[1]], [m[0] + o[0], m[1] - .012, m[2] + o[1]], T[2], BUNT[(i + 2 + X0) % BUNT.length]).tri([m[0] + o[0], m[1] - .012, m[2] + o[1]], [m[0] - o[0], m[1] - .012, m[2] - o[1]], T[2], BUNT[(i + 2 + X0) % BUNT.length]); } }
    // a painted star of lamps over the middle of the street
    const m = P0(.5); for (let i = 0; i < 8; i++) { const t = i * Math.PI / 4, r = i % 2 ? .05 : .10, d = Math.cos(t) * r; fe.box(m[0] + (ew ? d : 0), m[1] + .09 + Math.sin(t) * r, m[2] + (ew ? 0 : d), .026, .026, .026, i % 2 ? 0xffe2a0 : BUNT[X0 % 3], { mat: M.LAMP }); }
  }
  plant(b, x, y) {
    const w = this.world, n = w.size, g = w.elevation(x + .5, y + .5), X = x + .5, Z = y + .5, way = (a, c) => w.inb(a, c) && (!!w.bld[c * n + a] || !!(w.net[c * n + a] & (NET.ROAD | NET.BIKE)) || this.world.isFlat(a, c) && this.garden(a, c)), op = SIDES.map(([a, c]) => way(x + a, y + c)), shop = SIDES.some(([a, c]) => { const q = w.inb(x + a, y + c) && w.buildingAt(x + a, y + c); return q && /^C[LH]_/.test(q.type); }), road = SIDES.findIndex(([a, c]) => w.inb(x + a, y + c) && w.net[(y + c) * n + x + a] & NET.ROAD);
    if (road >= 0 && luck(this.world, x, y, 41) < (shop ? .8 : .10)) return this.market(b, x, y, g, road);
    const path = 0xe4d0a4; if (op.some(Boolean)) { b.cyl(X, g - .02, Z, .15, .15, .032, 10, path, { top: path, topMat: M.PAVE }); SIDES.forEach(([a, c], i) => { if (op[i]) b.box(X + a * .30, g - .02, Z + c * .30, a ? .42 : .13, .031, c ? .42 : .13, path, { topMat: M.PAVE }); }); }
    const c = luck(this.world, x, y, 42); if (c < .22) { b.lathe(X, g, Z, [[.12, 0], [.12, .05], [.10, .05], [.09, .035]], 12, P.trim).disc(X, g + .036, Z, .095, 12, 0x4fb3bd, { mat: M.POOL }); b.lathe(X, g + .03, Z, [[.02, 0], [.016, .09], [.05, .11], [0, .12]], 8, P.trim); } else if (c < .42) b.lathe(X, g, Z, [[.10, 0], [.10, .045], [.085, .05], [0, .10]], 10, P.stone, { cols: [P.stone, P.stone, luck(this.world, x, y, 43) < .5 ? P.bloom : P.lavender] });
    [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([a, d], i) => {
      const r = luck(this.world, x, y, 50 + i), u = X + a * .30, v = Z + d * .30, s = .85 + .4 * luck(this.world, x, y, 60 + i);
      if (r < .52) { const k = luck(this.world, x, y, 70 + i) * 5 | 0; [() => tree.leaf(b, u, g, v, .46 * s), () => tree.cypress(b, u, g, v, .56 * s), () => tree.olive(b, u, g, v, .40 * s), () => tree.leaf(b, u, g, v, .40 * s, P.olive), () => tree.pine(b, u, g, v, .56 * s)][k](); if (r < .16) b.lathe(u, g, v, [[.075, 0], [.075, .02], [.05, .022]], 8, P.stone); }
      else if (r < .76) { const f = [P.bloom, P.lavender, P.yellow, 0xf2e6d8][luck(this.world, x, y, 80 + i) * 4 | 0]; b.box(u, g, v, .24, .035, .24, P.hedge, { mat: M.EVERGREEN, topMat: M.EVERGREEN }).box(u, g + .01, v, .17, .034, .17, f, { top: f, topMat: M.GRASS }); }
      else if (r < .90) { bench(b, X + a * .19, Z + d * .26, a > 0 ? -Math.PI / 2 : Math.PI / 2, g); tree.bush(b, u + a * .05, g, v + d * .06, .07); } else for (let k = 0; k < 3; k++) tree.bush(b, u + (k - 1) * .09, g, v + (k % 2) * .07, .055 + .02 * luck(this.world, x, y, 90 + k), [P.hedge, P.olive, P.leaf][k]);
    });
    if (this.year > 1880 && (x + y) % 2 === 0) lamp(b, X + .14, Z + .14, .28, g);
  }
  market(b, x, y, g, side) {
    const nx = x - this.world.ox + 960, ny = y - this.world.oy + 960, X = x + .5, Z = y + .5; b.box(X, g - .02, Z, .94, .03, .94, 0xdcc79c, { topMat: M.PAVE }); b.push(X, g + .01, Z, [Math.PI, Math.PI / 2, 0, -Math.PI / 2][side]);
    for (const [u, v, k] of [[-.27, .20, 0], [.05, .20, 1], [.33, .20, 2], [-.20, -.22, 3], [.16, -.22, 4]]) { const c = [P.red, P.teal, P.yellow, P.orange, P.blue][(k + nx + ny) % 5]; for (const a of [-.11, .11]) for (const d of [-.07, .07]) b.box(u + a, 0, v + d, .010, d > 0 ? .17 : .21, .010, P.wood); b.box(u, 0, v, .22, .07, .12, P.wood, { top: [0xe58a3a, 0x7f9f43, 0xd8452f, 0xf2cf3f][(k + nx) % 4] }); for (let i = 0; i < 4; i++) { const p = u - .13 + i * .065, col = i % 2 ? P.trim : c; b.quad([p, .165, v + .11], [p + .065, .165, v + .11], [p + .065, .225, v - .09], [p, .225, v - .09], col).quad([p + .065, .16, v + .11], [p, .16, v + .11], [p, .22, v - .09], [p + .065, .22, v - .09], shade(col, .8)); } }
    for (let i = 0; i < 4; i++) b.box(-.40 + i * .06, 0, -.40, .05, .045, .05, [P.wood, 0xd98f4a, P.wood, 0x9fb35a][i]); b.pop(); tree.palm(b, X + .40, g, Z - .40, .5);
  }
  near(x, y, r) { const w = this.world; for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) if (w.inb(x + a, y + b) && w.bld[(y + b) * w.size + x + a]) return true; return false; }
  beach(b, x, y) {
    if (luck(this.world, x, y, 101) > .72 || !this.near(x, y, 4)) return; const w = this.world, sea = w.seaLevel * HS; for (let i = 0; i < 4; i++) { const u = x + .24 + (i % 2) * .5 + .06 * luck(this.world, x, y, 102 + i), v = y + .24 + (i >> 1) * .5 + .06 * luck(this.world, x, y, 112 + i), g = this.terrain.ground(u, v); if (g < sea - .055 || g > sea + .16) continue; const c = i === 3 ? P.white : [P.red, P.yellow, P.teal, P.blue, P.orange][h2(x - w.ox >> 1, y - w.oy >> 1, 103) * 5 | 0]; umbrella(b, u, v, c, .13, g); for (const s of [-1, 1]) b.at(u + s * .075, g, v + .05, .25 * s, k => k.box(0, .018, 0, .055, .008, .15, P.trim).box(0, .024, -.068, .055, .035, .012, P.trim)); }
  }
  mooring(b, x, y) {
    const w = this.world, n = w.size, i = y * n + x; if (w.net[i] || w.bld[i] || luck(this.world, x, y, 121) > .36 || !this.near(x, y, 3)) return; const s = SIDES.findIndex(([a, c]) => w.inb(x + a, y + c) && !w.water[(y + c) * n + x + a]); if (s < 0 || w.maxH(x, y) - w.minH(x, y) > 1 && w.water[i] === WATER.FRESH || w.water[i] === WATER.FRESH && !w.isFlat(x, y)) return;
    const g = this.terrain.waterY(x, y), d = this.world.elevation(x + .5 + SIDES[s][0] * .55, y + .5 + SIDES[s][1] * .55); if (d - g > .34) return; /* a steep bank has no landing */ const rot = [0, -Math.PI / 2, Math.PI, Math.PI / 2][s]; b.push(x + .5, g, y + .5, rot);
    // the pier starts on the shore (local -z) and reaches out over the water
    b.box(0, .05, -.22, .13, .02, .86, P.wood); for (const [u, v] of [[-.06, .18], [.06, .18], [-.06, -.15], [.06, -.15]]) b.box(u, -.12, v, .02, .22, .02, P.woodD); const k = luck(this.world, x, y, 122); boat(b, -.22, .0, .02, Math.PI + .06, 1, [P.white, 0x3f7fa8, P.red][k * 3 | 0], k < .5); if (k < .8) boat(b, .23, .0, -.02, Math.PI - .05, .85, [P.teal, P.white, P.yellow][k * 7 % 3 | 0], k > .4); b.pop();
  }
  mark(x0, y0, x1, y1, force = false) { const m = 3, w = this.world, f = v => Math.max(0, Math.min(this.nc - 1, Math.floor(v / PATCH))); x0 = Math.max(x0, w.x0 + m); y0 = Math.max(y0, w.y0 + m); x1 = Math.min(x1, w.x1 - 1 - m); y1 = Math.min(y1, w.y1 - 1 - m); for (let cy = f(y0 - m); cy <= f(y1 + m); cy++) for (let cx = f(x0 - m); cx <= f(x1 + m); cx++) { const c = cy * this.nc + cx; this.dirty.add(c); if (force) this.keys[c] = NaN; } }
/** Works for about `ms` and goes on at the next call; returns true when a patch has been completed. A patch changed again meanwhile is redone. */
  flush(ms = 3) {
    const t = performance.now(); let done = false; do {
      if (!this.job) { const c = this.next(); if (c < 0) break; this.dirty.delete(c); const q = this.key(c); if (q === this.keys[c]) continue; this.keys[c] = q; this.job = this.steps(c); }
      if (this.job.next().done) { this.job = null; done = true; }
    } while (performance.now() - t < ms); return done;
  }
  /** What has gone out of the window (window.js) is let go, and drawn again when it comes back. */
  trim() { const known = new Set(this.grid.known()); this.job = null; for (const c of this.dirty) if (!known.has(c)) this.dirty.delete(c); for (const L of this.sets) for (const k in L) if (!known.has(+k)) { const m = L[k]; m.geometry.dispose(); this.group.remove(m); delete L[k]; this.keys[k] = NaN; } }
  /** The patch to look at next: the nearest to the eye. */
  next() { let b = -1, bd = Infinity; for (const c of this.dirty) { if (!this.eye) return c; const x = (c % this.nc + .5) * PATCH - this.eye.x, y = ((c / this.nc | 0) + .5) * PATCH - this.eye.z, d = x * x + y * y; if (d < bd) { bd = d; b = c; } } return b; }
  get busy() { return !!this.job || this.dirty.size > 0; }
  /** month 0..11, feast: is the patron's feast on? */
  frame(cam, month, feast, hide) { this.show.summer = month >= 5 && month <= 8; this.show.feast = !!feast; const e = cam.matrixWorld.elements; let ch = this.stale; this.stale = false; KINDS.forEach((k, j) => { this.sets[j].forEach(m => { let on = !hide && this.show[k] && !!m.userData.full; if (on) { const s = m.geometry.boundingSphere, d = -((s.center.x - e[12]) * e[8] + (s.center.y - e[13]) * e[9] + (s.center.z - e[14]) * e[10]) - s.radius; on = d < this.far * (m.visible ? 1.05 : 1); if (k !== 'feast') m.castShadow = d < this.far * .5; } if (m.visible !== on) { m.visible = on; ch = true; } }); }); return ch; }
  dispose() { for (const l of this.sets) l.forEach(m => m.geometry.dispose()); this.mat.dispose(); this.group.removeFromParent(); }
}

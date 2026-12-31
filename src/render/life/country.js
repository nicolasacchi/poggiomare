// I - Campagna e feste on the map (docs/VITA2.md, 6): olives, lemons, vines, greenhouses, flocks and farmhouses on the fields; the market, the lamps and the people of a feast; boats that go out at night with a lamp.
// The fields themselves are painted by the ground (country-ground.js). Here is only what stands up, and all of it is one thing to draw: a second copy of the mesh of the small things of the streets (modern/details.js), with the same program.
// Squares of 8 tiles exist only near the eye, so a land of eight thousand tiles costs what a small one does. create(view) gives { update, tiles, changed, trim, dispose }, or null.
import { NET, WATER, HEIGHT_SCALE as HS } from '../../core/constants.js';
import { h2 } from '../modern/state.js';
import { Details, PATCH } from '../modern/details.js';
import { PROPS } from '../modern/props.js';
import { TIERS_MODERN } from '../modern/tiers.js';
import { setMonth, turned } from './country-ground.js';
import { scene } from './country-feast.js';
import { COUNTRY_PROPS } from './country-props.js';
import { Glow } from './country-glow.js';
Object.assign(PROPS, COUNTRY_PROPS);

const HALF = Math.PI / 2, FAR = Math.max(...Object.values(COUNTRY_PROPS).map(p => p.far)), KEEP = 40, HURRY = 3;
/** What changes on the fields without anybody touching them: bales after the harvest, fruit on the lemons. */
export const signOf = s => (s.month >= 6 && s.month <= 8 ? s.year >= 1956 ? 2 : 1 : 0) | (s.month >= 10 || s.month <= 2 ? 4 : 0) | (s.country?.stays && s.year >= 1978 ? 8 : 0);

/** The things of the country: they follow the slope of their tile, and are drawn with the eye and in the round of the small things of the streets. */
class Things extends Details {
  constructor(view) { super(view.U, view.scene, view.world.size); this.lead = view.modern?.details; }
  draw(cam, geo, shadow) { const d = this.lead; if (d) { this.part = d.part; this.ex = d.ex; this.ey = d.ey; this.ez = d.ez; } super.draw(cam, geo, shadow); }
  /** What does not move may lean with the ground: q and r are how much it rises for a tile along x and along z. Trunks stay upright. */
  end(c) {
    super.end(c); const C = this.chunks[c]; if (!C) return; const D = this.mesh._matricesTexture.image.data;
    for (let i = 0; i < C.n; i++) { const { k, a } = this.buf[i]; if (k.by || !a[6] && !a[7]) continue; const o = (C.pages[i / 16 | 0] * 16 + i % 16) * 16; for (const j of [0, 4, 8]) D[o + j + 1] += a[6] * D[o + j] + a[7] * D[o + j + 2]; }
  }
}

/** What stands on one tile of field: put(name, turn of a quarter, size) for each thing. Pure: the same tile always looks the same. X, Y: names of the tile. */
export function dressField(v, X, Y, sign, put) {
  const crop = v & 15, old = v >> 4 & 7, r = h2(X, Y, 211), way = turned(X >> 2, Y >> 2) ? 1 : 0, q = r * 4 | 0;
  if (crop === 4) put(old >= 3 ? 'c_olivi_vecchi' : 'c_olivi' + (r * 8 & 1), q); else if (crop === 5) put(sign & 4 ? 'c_agrumi_frutto' : 'c_agrumi', q); else if (crop === 3) put('c_vigna', way);
  else if (crop === 6) { if ((way ? X : Y) & 3) put('c_serra', way + 1); } // the fourth tile is the path between the tunnels and the next ones
  else if (crop === 1) { if (sign & 3 && r < .42) put(sign & 2 ? 'c_balle' : 'c_covoni', q); }
  else if (crop === 7) { if (r < .13) put('c_pecore', q); else if (r > .93) put('c_mucche', q); }
}
/** Has this square of fields a farmhouse, and where? One in seven, never among greenhouses: { x, y } inside the square, or null. */
export const farmhouse = (X, Y) => (h2(X, Y, 223) < .15 ? { x: 1 + (h2(X, Y, 224) * 2 | 0), y: 1 + (h2(X, Y, 225) * 2 | 0) } : null);

/** Does the jobs of a set in their order and takes them away, until `ms` have gone: one at least each time. True when none is left. */
export function drain(set, ms, run, now = () => performance.now()) { const t = now(); for (const c of set) { set.delete(c); run(c); if (now() - t >= ms) break; } return !set.size; }

class Part {
  constructor(view) {
    this.v = view; this.w = view.world; this.things = new Things(view); this.glow = new Glow(view.U, view.scene); this.list = []; this.keys = new Map(); this.extra = new Map(); this.hurry = new Set(); this.next = this.todo = 0; this.at = null; this.sign = -1; this.tier = ''; this.wait = 0; this.stamp = ''; this.held = 0; this.feast = false;
    this.back = () => this.things.fresh(); view.canvas?.addEventListener('webglcontextrestored', this.back); this.look(0);
  }
  /** The scene of the month: made again when it changes, but never more often than every four seconds, so that a fast calendar does not flicker. */
  look(dt) {
    this.held -= dt; if ((this.wait -= dt) > 0) return; this.wait = .5; const s = this.v.game.state; if (!s.country) { if (this.stamp) this.show('', []); this.feast = false; return; }
    const it = scene(this.v); if (it.stamp === this.stamp || this.held > 0) return; this.held = 4; this.feast = it.big; this.show(it.stamp, it.make());
  }
  show(stamp, L) {
    this.stamp = stamp; for (const c of this.extra.keys()) this.hurry.add(c); this.extra.clear(); const nc = this.things.nc;
    for (const e of L) { const c = Math.floor(e[3] / PATCH) * nc + Math.floor(e[1] / PATCH); let q = this.extra.get(c); if (!q) this.extra.set(c, q = []); q.push(e); this.hurry.add(c); } for (const c of this.hurry) this.keys.delete(c); this.glow.set(L);
  }
  /** Which squares are near enough to be seen at all: worked out again when the eye has gone a few tiles. */
  near(cam) {
    const e = cam.matrixWorld.elements, w = this.w, reach = FAR * this.things.own.uReach.value, x = e[12], y = Math.max(0, e[13] - 2), z = e[14], r = y < reach ? Math.sqrt(reach * reach - y * y) + PATCH : 0, a = this.at; if (a && Math.abs(a.x - x) + Math.abs(a.z - z) < 6 && Math.abs(a.r - r) < 8 && a.reach === reach && a.w === w.x1 - w.x0) return; this.at = { x, z, r, reach, w: w.x1 - w.x0 };
    const T = this.things, nc = T.nc, L = [], f = v => Math.floor(v / PATCH); for (let j = Math.max(f(w.y0), f(z - r)); j <= Math.min(f(w.y1 - 1), f(z + r)); j++) for (let i = Math.max(f(w.x0), f(x - r)); i <= Math.min(f(w.x1 - 1), f(x + r)); i++) { const d = Math.hypot((i + .5) * PATCH - x, (j + .5) * PATCH - z); if (d < r) L.push([d, j * nc + i]); }
    this.list = L.sort((p, q) => p[0] - q[0]).map(q => q[1]); this.next = 0; this.todo = this.list.length; const far = reach + KEEP;
    for (const C of [...T.full]) if (Math.abs(C.cx - x) > far || Math.abs(C.cz - z) > far || C.cx < w.x0 - PATCH || C.cx > w.x1 + PATCH || C.cz < w.y0 - PATCH || C.cz > w.y1 + PATCH) this.empty(C);
  }
  empty(C) { const T = this.things, c = Math.floor(C.cz / PATCH) * T.nc + Math.floor(C.cx / PATCH); this.keys.delete(c); if (C.n) { T.begin(); T.end(c); } delete T.chunks[c]; T.full.splice(T.full.indexOf(C), 1); }
  /** Everything the drawing of a square depends on; 0: nothing stands there. */
  key(c) {
    const w = this.w, n = w.size, F = w.farm, nc = this.things.nc, X = c % nc * PATCH, Y = (c / nc | 0) * PATCH, e = this.extra.get(c); let h = 7, any = 0; if (F) for (let y = Math.max(w.y0, Y); y < Math.min(w.y1, Y + PATCH); y++) for (let x = Math.max(w.x0, X); x < Math.min(w.x1, X + PATCH); x++) {
      const i = y * n + x, v = F[i], k = v & 15; if (!k || k === 8) continue; any |= 1 << k; const j = y * (n + 1) + x; h = Math.imul(h ^ (i & 63) << 24 ^ v << 10 ^ (w.bld[i] || w.net[i] || w.zone[i] ? 512 : 0) ^ w.height[j] * 3 + w.height[j + 1] * 5 + w.height[j + n + 1] * 7 + w.height[j + n + 2], 16777619); h ^= h >>> 13;
    }
    if (!any && !e) return 0; if (any & 2) h ^= (this.sign & 3) << 3; if (any & 32) h ^= (this.sign & 4) << 5; h ^= (this.sign & 8) << 7; return h || 1;
  }
  build(c) {
    const T = this.things, w = this.w, n = w.size, F = w.farm, nc = T.nc, X0 = c % nc * PATCH, Y0 = (c / nc | 0) * PATCH, g = this.v.grounds, H = w.height; T.begin();
    if (F) for (let y = Math.max(w.y0, Y0); y < Math.min(w.y1, Y0 + PATCH); y++) for (let x = Math.max(w.x0, X0); x < Math.min(w.x1, X0 + PATCH); x++) {
      const i = y * n + x, v = F[i], crop = v & 15; if (!crop || crop === 8 || w.bld[i] || w.zone[i] || w.net[i] & ~NET.WIRE || g?.garden?.(x, y)) continue; const X = x - w.ox, Y = y - w.oy, sx = X >> 2, sy = Y >> 2, j = y * (n + 1) + x, a = H[j], b = H[j + 1], d = H[j + n + 1], e = H[j + n + 2], flat = a === b && a === d && a === e, gx = flat ? 0 : (b + e - a - d) / 2 * HS, gz = flat ? 0 : (d + e - a - b) / 2 * HS, py = flat ? a * HS : w.elevation(x + .5, y + .5) - .015;
      const home = crop !== 6 && flat && !w.net[i] && farmhouse(sx, sy), here = home && (X & 3) === home.x && (Y & 3) === home.y; if (here) { const t = (h2(sx, sy, 226) * 4 | 0) * HALF; T.put('c_podere', x + .5, py, y + .5, t, .95 + .25 * h2(sx, sy, 227)); if (this.sign & 8 && h2(sx, sy, 228) < .5) T.put('c_ospiti', x + .5 + Math.sin(t) * .36, py, y + .5 + Math.cos(t) * .36, t); continue; }
      dressField(v, X, Y, this.sign, (k, q, s = 1) => T.put(k, x + .5, py, y + .5, q * HALF, s, 0, gx, gz));
    }
    for (const e of this.extra.get(c) || []) T.put(...e); T.end(c);
  }
  check(c) { const k = this.key(c), was = this.keys.get(c); if (k === was) return false; this.keys.set(c, k); if (!k && !this.things.chunks[c]?.n) return false; this.build(c); this.v.gone = true; if (this.things.shadows) this.v.shadowDirty = true; return true; }
  /** What has just changed first, the squares near the eye before the others, for `HURRY` ms at most: a feast is laid out over a few pictures instead of holding one. Then the round of all the squares. */
  pump(ms) { const t = performance.now(), n = this.list.length; if (this.hurry.size && !drain(this.hurry, HURRY, c => this.check(c)) || !n) return; let k = 0; do { if (this.next >= n) this.next = 0; this.check(this.list[this.next++]); if (this.todo > 0) this.todo--; } while (++k < (this.todo ? 60 : 3) && performance.now() - t < ms); }
  /** Something is still to be laid out: the pictures go on, even with the calendar stopped. Not while the land is hidden: nothing is laid out then. */
  get busy() { return !this.hidden && this.hurry.size > 0; }
  tiles(rects) { const nc = this.things.nc; for (const r of Array.isArray(rects) ? rects : [rects]) { if ((r.x1 - r.x0) * (r.y1 - r.y0) > 4096) { this.todo = this.list.length; continue; } for (let y = r.y0 >> 3; y <= r.y1 >> 3; y++) for (let x = r.x0 >> 3; x <= r.x1 >> 3; x++) { const c = y * nc + x; if (this.keys.has(c)) this.hurry.add(c); } } }
  changed() { this.wait = this.held = 0; }
  trim() { this.at = null; }
  update(dt, rig, st) {
    const v = this.v, s = v.game.state, T = this.things, D = T.mesh; if (s.country && setMonth(s.month + ((s.day ?? 1) - 1) / 30)) v.gone = true; const Q = TIERS_MODERN[v.tier] || TIERS_MODERN.high, lead = v.modern?.details; if (v.tier !== this.tier) { this.tier = v.tier; T.own.uReach.value = Q.reach; T.near = Q.near; this.at = null; } T.lead = lead;
    const sign = signOf(s); if (sign !== this.sign) { this.sign = sign; this.todo = this.list.length; } this.look(dt); this.glow.update(st.hide); if (this.hidden = !!st.hide) { D.visible = false; return; } this.near(rig.cam); this.pump(this.todo ? 1.4 : .4); if (!lead) T.eye(rig.cam);
    const o = T.own; o.uMove.value = v.calm ? 0 : (o.uMove.value + (st.speed ? dt * (1 + (st.speed - 1) * .35) : 0)) % 7200; if (!v.calm) o.uSpin.value = (o.uSpin.value + dt) % 7200; o.uCrowd.value = Q.people * (st.rain > .5 ? .4 : 1); T.shadows = rig.dist < Q.shadow ? Q.shadow : 0; D.visible = T.full.length > 0; D.castShadow = T.shadows > 0;
  }
  stats() { return { squares: this.list.length, things: this.things.total, shown: this.things.shown, triangles: this.things.triangles, scene: this.stamp }; }
  dispose() { this.v.canvas?.removeEventListener('webglcontextrestored', this.back); this.things.dispose(); this.glow.dispose(); this.list = []; }
}
export function create(view) { return view.scene ? new Part(view) : null; }

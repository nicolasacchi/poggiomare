// C - Linee: the vehicles of the lines drawn by the player, their colours and stops (docs/VITA.md, 5). create(view) gives { update, tiles, changed, trim, dispose }, or null.
// On the streets the vehicles are moving parts like the others (Movers); on the data map, under the ground and while a line is drawn the lines are ribbons over the ground, side by side where they share a street.
import { Mesh, BufferGeometry, BufferAttribute, ShaderMaterial, Color, DoubleSide, DynamicDrawUsage } from 'three';
import { DIRS, NET } from '../../core/constants.js';
import { bandAt, wayOf } from '../../core/life/lines-ways.js';
import { runs } from '../../core/life/lines.js';
import { colorOf } from '../../core/life/lines-look.js';
import { follow } from '../../core/life/lines-seen.js';
import { MOVE } from '../models_move.js';
import { M } from '../builder.js';
import { live } from '../panes.js';
import { BACK, STAND, along, circuit, second, stretch } from './lines-run.js';

export const MOST = 160;                                     // vehicles drawn at once, the nearest
const POSTS = 260, CROWD = 90, LOOK = 0.4, NEAR = 105;       // stops and people waiting drawn at once; seconds between two choices of what is near; as far as the cars are drawn
const SIDE = { bus: 0.145, tram: 0.062, metro: 0 }, LONG = { bus: 0.5, tram: 0.96 }, COATS = [0xc4452f, 0x3f7fa8, 0xe3b64a, 0xf4efe4, 0x7d9a5c, 0x8d79b8, 0x3aa39b, 0xe9a0a0], T = { mat: M.TINT, topMat: M.TINT };
// The stop: a post with the sign of the line, a roof and a bench. Nose towards the street (+z).
MOVE.line_stop ??= b => { b.box(.085, 0, .02, .009, .235, .009, 0x3f544c).box(.085, .165, .02, .062, .062, .012, 0xfaf3e0).box(.085, .172, .0205, .048, .048, .014, 0xffffff, T); for (const x of [-.075, .045]) b.box(x, 0, -.018, .007, .148, .007, 0x3f544c); b.box(-.015, .148, 0, .16, .012, .062, 0xffffff, T).box(-.015, .03, -.02, .122, .1, .003, 0x9fc0c4).box(-.015, .032, -.006, .09, .007, .022, 0x8a6a48); };
MOVE.line_post ??= b => { b.box(.085, 0, .02, .009, .235, .009, 0x3f544c).box(.085, .165, .02, .062, .062, .012, 0xfaf3e0).box(.085, .172, .0205, .048, .048, .014, 0xffffff, T); }; // at a crossing, where there is no room for a roof
MOVE.line_plate ??= b => { b.box(.085, 0, .02, .062, .05, .012, 0xfaf3e0).box(.085, .005, .0205, .048, .04, .014, 0xffffff, T); };
const hexOf = c => parseInt(c.slice(1), 16);
const VERT = 'attribute vec2 aN; attribute vec4 aC; uniform float uW; varying vec4 vC; void main(){ vC=aC; vec3 p=position; p.xz+=aN*uW; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }', FRAG = 'varying vec4 vC; void main(){ gl_FragColor=vC;\n#include <colorspace_fragment>\n}';
/** Drawing of ribbons: every point is a place on the ground and a push sideways, which grows as the eye goes up so that a line is always seen. */
class Ribbons {
  constructor(view, order) { this.v = view; this.mat = new ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthTest: false, depthWrite: false, side: DoubleSide, uniforms: { uW: { value: 1 } } }); this.mesh = new Mesh(new BufferGeometry(), this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = order; this.mesh.visible = false; this.mesh.name = 'lines'; view.scene.add(live(this.mesh)); this.clear(); }
  clear() { this.p = []; this.n = []; this.c = []; this.x = []; }
  dot(x, y, r, c, ox = 0, oy = 0, turns = 14) { const k = this.p.length / 3, h = this.v.net.surfaceY(x, y) + .06; this.p.push(x, h, y); this.n.push(ox, oy); this.c.push(...c); for (let j = 0; j <= turns; j++) { const t = j / turns * 6.28319; this.p.push(x, h, y); this.n.push(ox + Math.cos(t) * r, oy + Math.sin(t) * r); this.c.push(...c); if (j) this.x.push(k, k + j, k + j + 1); } }
  /** L: [[x, y, ox, oy]], place and push of each corner; half: half the width. */
  strip(L, half, c) { for (let j = 1; j < L.length; j++) { const a = L[j - 1], b = L[j], dx = b[0] + b[2] * .001 - a[0] - a[2] * .001, dy = b[1] + b[3] * .001 - a[1] - a[3] * .001, l = Math.hypot(dx, dy) || 1, nx = -dy / l * half, ny = dx / l * half, k = this.p.length / 3; for (const [q, s] of [[a, 1], [a, -1], [b, -1], [b, 1]]) { this.p.push(q[0], this.v.net.surfaceY(q[0], q[1]) + .06, q[1]); this.n.push(q[2] + nx * s, q[3] + ny * s); this.c.push(...c); } this.x.push(k, k + 1, k + 2, k, k + 2, k + 3); if (j < L.length - 1) this.dot(b[0], b[1], half, c, b[2], b[3], 8); } }
  done() { const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(this.p), 3)); g.setAttribute('aN', new BufferAttribute(new Float32Array(this.n), 2)); g.setAttribute('aC', new BufferAttribute(new Float32Array(this.c), 4)); g.setIndex(new BufferAttribute(new Uint32Array(this.x), 1)); this.mesh.geometry.dispose(); this.mesh.geometry = g; this.mesh.visible = this.x.length > 0; this.clear(); }
  dispose() { this.mesh.geometry.dispose(); this.mat.dispose(); this.mesh.removeFromParent(); }
}
const _c = new Color(), rgba = (hex, a = 1, pale = 0) => { _c.set(hex); const m = v => v + (0.86 - v) * pale; return [m(_c.r), m(_c.g), m(_c.b), a]; }, PALE = rgba('#fbf5e6'), INK = rgba('#17324a');

export function create(view) { return view.world ? new Lines(view) : null; }
export class Lines {
  constructor(view) {
    this.v = view; this.T = Math.random() * 400; this.lines = []; this.cars = []; this.posts = []; this.lit = null; this.sketch = null; this.next = 0; this.dirty = true; this.key = ''; this.ribbons = null; this.extra = [];
    follow(view.world, view.game); if (view.game.world !== view.world) follow(view.game.world, view.game);
  }
  get state() { return this.v.game.state.lines; }
  // ---- what has changed
  changed() { this.dirty = true; }
  other() {}
  tiles(rects) { if (!this.state?.list.length && !this.sketch) return; this.dirty = true; }
  trim() { this.dirty = true; }
  get busy() { return false; }
  /** Which line to bring out over the town: null none, 'all', or the number of one. */
  show(lit) { if (lit === this.lit) return; this.lit = lit; this.key = ''; this.v.wake?.(1); }
  /** The line being drawn: { routes, color, broken: [[tile, tile]] }, or null. */
  draft(s) { this.sketch = s; this.key = ''; this.v.wake?.(1); }

  // ---- the lines as they are now
  scan() {
    this.dirty = false; this.key = ''; const g = this.v.game, w = g.world, list = this.state?.list || [], old = new Map(this.lines.map(q => [q.l.id, q])), has = { bus: false, tram: false, metro: false }; this.lines = [];
    for (const l of list) {
      has[l.mode] = true; const route = wayOf(w, l), was = old.get(l.id), tag = route ? `${l.loop ? 'o' : ''}${l.stops.map(q => q.y * w.size + q.x)}|${route.length}|${route.reduce((h, i) => (Math.imul(h, 31) + i) | 0, 7)}` : ''; let c = null;
      if (route) c = was?.tag === tag ? was.c : circuit(w.size, route, l.loop && l.stops.length > 2, new Set(l.stops.map(q => q.y * w.size + q.x)), l.mode, l.mode === 'metro' ? undefined : i => this.crossing(i)); this.lines.push({ l, route, c, tag, hex: colorOf(l), tint: hexOf(colorOf(l)), goes: !!c && runs(l), sides: null });
    }
    this.v.traffic.drawn = has; const keep = new Map(this.lines.map(q => [q.l.id, q])); this.cars = this.cars.filter(a => { const q = keep.get(a.q.l.id); if (q?.goes && q.tint === a.q.tint && q.c === a.q.c) { a.q = q; return true; } this.v.movers.put(a.id); return false; }); this.setPosts(); this.next = 0;
  }
  /** Three streets or more meet on this tile. */
  crossing(i) { const n = this.v.game.world.size; if (!this.v.world.inb(i % n, (i / n) | 0)) return false; const m = this.v.traffic.bits('road', i); return !!(m & 1) + !!(m & 2) + !!(m & 4) + !!(m & 8) > 2; }
  /** Every stop, on the side of the street where the vehicle stands. */
  setPosts() {
    const n = this.v.game.world.size, at = new Map(), out = []; for (const q of this.lines) {
      if (q.l.mode === 'metro' || !q.c) continue; const by = new Map(q.l.stops.map(s => [s.y * n + s.x, s])), seen = new Set();
      for (let k = 0; k < q.c.n; k++) if (q.c.kind[k] === STAND) { const i = q.c.i[k], d = q.c.d[k], key = i * 4 + d; if (seen.has(key)) continue; seen.add(key); let p = at.get(key); if (!p) { at.set(key, p = { i, d, tight: this.crossing(i), tints: [], wait: 0, ids: null }); out.push(p); } if (p.tints.length < 3 && !p.tints.includes(q.tint)) p.tints.push(q.tint); const f = by.get(q.c.of[k])?.f; if (f && q.goes) p.wait += f.left > 0 ? 4 : Math.min(3, Math.sqrt(f.on) / 8); }
    }
    this.dropPosts(); this.all = out;
  }
  dropPosts() { for (const p of this.posts) { p.ids?.forEach(i => this.v.movers.put(i)); p.ids = null; } this.posts = []; }
  dropAll() { for (const a of this.cars) this.v.movers.put(a.id); this.cars.length = 0; this.dropPosts(); this.extra.length = 0; }

  // ---- what is near enough to be drawn
  choose(rig, st, hide) {
    const w = this.v.world, n = w.size, r = hide ? Infinity : rig.dist * 0.95 + 8, r2 = r * r, band = bandAt(this.v.clock), have = new Map(); for (const a of this.cars) have.set(a.q.l.id * 64 + a.j, a); const found = [];
    for (const q of this.lines) {
      const V = q.goes ? q.l.fleet[band] || 0 : 0; q.V = V; if (!V || (!hide && q.l.mode === 'metro') || (hide && !this.seen(q))) continue; const c = q.c;
      for (let j = 0; j < V; j++) { const i = c.i[stretch(c, second(c, this.T, j, V))], X = i % n + .5 - rig.tx, Y = ((i / n) | 0) + .5 - rig.tz, d = X * X + Y * Y; if (d < r2) found.push([d, q, j]); }
    }
    if (found.length > MOST) { found.sort((a, b) => a[0] - b[0]); found.length = MOST; } const next = []; for (const [, q, j] of found) { const key = q.l.id * 64 + j; let a = have.get(key); if (a && a.hide === hide) have.delete(key); else a = { q, j, hide, id: hide ? -1 : this.v.movers.get(this.kind(q, j, st.year), q.tint), late: 0, go: 1, still: false, o: {}, i: 0, d: 0, t: 0, cur: 0, L: LONG[q.l.mode], lane: 0, hw: 0, line: q.l.id, kind: q.l.mode }; next.push(a); }
    for (const a of have.values()) if (a.id >= 0) this.v.movers.put(a.id); this.cars = next;
    // the stops and who waits there
    if (hide || rig.dist > 80 || !this.all?.length) { if (this.posts.length) this.dropPosts(); return; }
    const near = []; for (const p of this.all) { const X = p.i % n + .5 - rig.tx, Y = ((p.i / n) | 0) + .5 - rig.tz, d = X * X + Y * Y; if (d < r2) near.push([d, p]); } if (near.length > POSTS) { near.sort((a, b) => a[0] - b[0]); near.length = POSTS; }
    const crowd = rig.dist < 46 && st.night < .7, now = new Set(near.map(q => q[1])); let people = CROWD; this.posts = this.posts.filter(p => { if (now.has(p) && p.crowd === crowd) return true; p.ids?.forEach(i => this.v.movers.put(i)); p.ids = null; return false; }); for (const p of now) { if (!p.ids) { this.raise(p, crowd && people > 0); this.posts.push(p); } people -= p.ids.length; }
  }
  kind(q, j, year) { if (q.l.mode === 'tram') return 'tram'; const e = this.v.modern?.E?.S?.ebusShare || 0; return ((q.l.id * 37 + j * 61) % 100) / 100 < e ? 'ebus' : year < 1962 ? 'corriera' : 'bus'; }
  raise(p, crowd) {
    const mv = this.v.movers, n = this.v.world.size, D = DIRS[p.d], cx = p.i % n + .5, cy = ((p.i / n) | 0) + .5, side = p.tight ? .44 : .425, back = p.tight ? .40 : 0, x = cx - D[1] * side - D[0] * back, z = cy + D[0] * side - D[1] * back, y = this.v.net.surfaceY(x, z) + .012, yaw = Math.atan2(D[1], -D[0]); p.crowd = crowd; p.ids = [mv.get(p.tight ? 'line_post' : 'line_stop', p.tints[0])]; mv.set(p.ids[0], x, y, z, yaw);
    p.tints.slice(1).forEach((c, k) => { const id = mv.get('line_plate', c); p.ids.push(id); mv.set(id, x, y + .108 - k * .054, z, yaw); }); if (!crowd) return; const many = Math.min(6, Math.round(p.wait)); for (let k = 0; k < many; k++) { const id = mv.get('person', COATS[(p.i * 7 + k * 3) % 8]), s = -.13 + k * .055 - back, o = side - .045 + (k * 5 % 3) * .022, X = cx - D[1] * o + D[0] * s, Z = cy + D[0] * o + D[1] * s; p.ids.push(id); mv.set(id, X, this.v.net.surfaceY(X, Z) + .012, Z, yaw + (k % 3 - 1) * .5, 0, 0, 1.24); }
  }

  // ---- every picture
  update(dt, rig, st) {
    if (this.dirty) this.scan(); const list = this.lines, ribbons = this.want(); if (!list.length && !this.sketch) { if (this.ribbons) { this.ribbons.dispose(); this.beads.dispose(); this.ribbons = this.beads = null; this.key = ''; } if (this.v.traffic.extra) this.v.traffic.extra = null; return; }
    const spd = st.speed, k = spd ? dt * (1 + (spd - 1) * .35) : 0; this.T += k; const hide = !!st.hide, far = !hide && rig.dist >= NEAR; if (hide !== this.hid) { this.hid = hide; this.dropAll(); this.next = 0; }
    if ((this.next -= dt) <= 0) { this.next = LOOK; if (far || (hide && !ribbons)) { if (this.cars.length || this.posts.length) this.dropAll(); } else this.choose(rig, st, hide); }
    this.paint(rig, ribbons); const mv = this.v.movers, tr = this.v.traffic, lanes = tr.lanes, w = this.v.world, n = w.size; this.extra.length = 0;
    for (const a of this.cars) {
      const c = a.q.c; if (!c || a.j >= a.q.V) { if (a.id >= 0) mv.set(a.id, 0, -9, 0, 0, 0, 0, 0); continue; } const bus = !hide && a.q.l.mode === 'bus'; if (a.late > 0) { a.late = a.late > 7 ? Math.max(0, a.late - k * 1.5) : Math.max(0, a.late - k * .3 * a.go); }
      let s = second(c, this.T - a.late, a.j, a.q.V), g = stretch(c, s), t = along(c, g, s); const i = c.i[g], kind = c.kind[g];
      if (bus && k && kind !== STAND && lanes) { const held = a.late < 6 && this.held(a, lanes, i, c.d[g], c.e[g], t, n); a.go += ((held ? 0 : 1) - a.go) * Math.min(1, dt * 6); if (a.go < .98) { a.late += k * (1 - a.go); s = second(c, this.T - a.late, a.j, a.q.V); g = stretch(c, s); t = along(c, g, s); } }
      a.i = c.i[g]; a.d = c.d[g]; a.e = c.e[g]; a.t = t; a.still = c.kind[g] === STAND || a.go < .1; a.cur = a.still ? 0 : a.go; const o = this.spot(a, c, g, s); if (hide) continue; mv.set(a.id, o.x, o.y, o.z, o.yaw, o.p, 0, w.net[a.i] & NET.TUNNEL ? 0 : 1); if (bus && c.kind[g] !== BACK) this.extra.push(a);
    }
    tr.extra = this.extra; if (this.beads) this.thread(hide && ribbons);
  }
  /** A car just in front, on this tile or on the next. */
  held(a, lanes, i, d, e, t, n) {
    const here = lanes.get(i * 16 + d * 2); if (here) for (let k = here.length - 1; k >= 0; k--) { const q = here[k]; if (q !== a && !q.line && q.t > t + .02 && q.t - t < (q.L + a.L) / 2 + .03) return true; } if (t < .5) return false;
    const D = DIRS[e], l = lanes.get((i + D[1] * n + D[0]) * 16 + e * 2); if (!l) return false; const q = l[l.length - 1]; return !q.line && q.t + 1 - t < (q.L + a.L) / 2 + .03;
  }
  /** Place and direction, on the right side of the street; at the end a bus turns round, a tram moves over to the other track and changes its front. */
  spot(a, c, g, s) {
    const o = a.o, side = SIDE[a.q.l.mode], net = this.v.net, n = this.v.world.size; if (c.kind[g] !== BACK) return this.v.traffic.place(a, side, o);
    const u = Math.min(1, (s - c.t0[g]) / (c.t0[g + 1] - c.t0[g])), D = DIRS[a.d], cx = a.i % n + .5, cy = ((a.i / n) | 0) + .5, bus = a.q.l.mode === 'bus', q = u * Math.PI, f = Math.cos(q) * side, l = bus ? Math.sin(q) * side : 0; o.x = cx + D[0] * l - D[1] * f; o.z = cy + D[1] * l + D[0] * f; o.y = net.surfaceY(o.x, o.z) + .016; o.p = 0; o.yaw = Math.atan2(D[0], D[1]) + (bus ? q : Math.PI); return o;
  }

  // ---- ribbons
  seen(q) { const v = this.v; return v.underground ? q.l.mode === 'metro' : v.overlay === 'lines' || this.lit === 'all' || this.lit === q.l.id; }
  /** What has to be on show now, in a word; empty: nothing. */
  want() { const v = this.v; return this.lines.some(q => this.seen(q)) || this.sketch ? `${v.underground ? 'u' : v.overlay === 'lines' ? 'o' : ''}${this.lit ?? ''}${this.sketch ? 's' : ''}` : ''; }
  paint(rig, want) {
    if (!want) { if (this.ribbons) this.ribbons.mesh.visible = false; if (this.beads) this.beads.visible = false; this.key = ''; return; } this.ribbons ??= new Ribbons(this.v, 9); this.beads ??= this.beadMesh(); this.ribbons.mat.uniforms.uW.value = Math.max(.85, Math.min(4.5, rig.dist / 34)); if (this.key === want) return; this.key = want;
    const v = this.v, w = v.world, n = w.size, R = this.ribbons, one = typeof this.lit === 'number' ? this.lit : 0, L = this.lines.filter(q => q.route && this.seen(q)).sort((a, b) => (a.l.id === one) - (b.l.id === one)), edge = new Map(), key = (a, b) => (a < b ? a * 2 + (b - a === 1 ? 0 : 1) : b * 2 + (a - b === 1 ? 0 : 1));
    const byId = [...L].sort((a, b) => a.l.id - b.l.id), sketch = this.sketch; for (const q of byId) { const seen = new Set(); for (let k = 1; k < q.route.length; k++) { const e = key(q.route[k - 1], q.route[k]); if (seen.has(e)) continue; seen.add(e); const l = edge.get(e); l ? l.push(q) : edge.set(e, [q]); } }
    const W = .15, at = (q, a, b) => { const l = q.l && edge.get(key(a, b)); return l ? (l.indexOf(q) - (l.length - 1) / 2) * (W + .035) : 0; };
    const run = (q, route) => { const P = [], inside = i => w.inb(i % n, (i / n) | 0), out = []; for (let k = 0; k < route.length; k++) { const i = route[k], x = i % n + .5, y = ((i / n) | 0) + .5; if (!inside(i)) { if (P.length > 1) out.push([...P]); P.length = 0; continue; } const a = k ? route[k - 1] : -1, b = k < route.length - 1 ? route[k + 1] : -1, oa = a < 0 ? 0 : at(q, a, i), ob = b < 0 ? 0 : at(q, i, b), ha = a >= 0 && Math.abs(a - i) === 1, hb = b >= 0 && Math.abs(b - i) === 1; if (a < 0) P.push([x, y, hb ? 0 : ob, hb ? ob : 0]); else if (b < 0) P.push([x, y, ha ? 0 : oa, ha ? oa : 0]); else if (ha !== hb) P.push([x, y, ha ? ob : oa, ha ? oa : ob]); else if (oa !== ob) P.push([x, y, ha ? 0 : oa, ha ? oa : 0], [x, y, ha ? 0 : ob, ha ? ob : 0]); else if (!((k + (ha ? 0 : 1)) % 3) || v.net.axis[i] || (w.net[i] & NET.BRIDGE)) P.push([x, y, ha ? 0 : oa, ha ? oa : 0]); } if (P.length > 1) out.push(P); return out; };
    const faded = q => !!sketch || (one && q.l.id !== one); const ways = L.map(q => [q, run(q, q.route)]); for (const [q, P] of ways) if (!faded(q)) for (const p of P) R.strip(p, W / 2 + .035, [PALE[0], PALE[1], PALE[2], .95]);
    for (const [q, P] of ways) for (const p of P) R.strip(p, W / 2, faded(q) ? rgba(q.hex, .4, .35) : rgba(q.hex, 1, q.goes ? 0 : .5)); for (const [q] of ways) if (!faded(q)) for (const s of q.l.stops) if (w.inb(s.x, s.y)) { const many = Math.min(4, edge.get(key(q.route[0], q.route[1]))?.length || 1); R.dot(s.x + .5, s.y + .5, .13 + many * .012, INK); R.dot(s.x + .5, s.y + .5, .085 + many * .012, PALE); }
    if (sketch) { const q = {}, C = rgba(sketch.color); { const P = sketch.routes.flatMap(r => (r.length > 1 ? run(q, r) : [])); for (const p of P) R.strip(p, W * .72 + .05, INK); for (const p of P) R.strip(p, W * .72 + .018, PALE); for (const p of P) R.strip(p, W * .72, C); } for (const [a, b] of sketch.broken || []) { const x0 = a % n + .5, y0 = ((a / n) | 0) + .5, x1 = b % n + .5, y1 = ((b / n) | 0) + .5, m = Math.max(2, Math.round(Math.hypot(x1 - x0, y1 - y0) / .8)); for (let k = 0; k < m; k += 2) { const s = u => [x0 + (x1 - x0) * u / m, y0 + (y1 - y0) * u / m, 0, 0]; R.strip([s(k), s(Math.min(m, k + 1))], .06, rgba('#c01f2e')); } } }
    R.done();
  }
  beadMesh() { const g = new BufferGeometry(), N = MOST * 8, x = new Uint16Array(MOST * 12); for (let k = 0; k < MOST * 2; k++) x.set([k * 4, k * 4 + 1, k * 4 + 2, k * 4, k * 4 + 2, k * 4 + 3], k * 6); for (const [m, s] of [['position', 3], ['aN', 2], ['aC', 4]]) g.setAttribute(m, new BufferAttribute(new Float32Array(N * s), s).setUsage(DynamicDrawUsage)); g.setIndex(new BufferAttribute(x, 1)); g.setDrawRange(0, 0); const m = new Mesh(g, this.ribbons.mat); m.frustumCulled = false; m.renderOrder = 10; m.name = 'line_beads'; this.v.scene.add(live(m)); m.dispose = () => { g.dispose(); m.removeFromParent(); }; return m; }
  /** The vehicles as seen from above, on the ribbons. */
  thread(on) {
    const m = this.beads, g = m.geometry; m.visible = !!on && this.cars.length > 0; if (!m.visible) return; const p = g.attributes.position.array, q = g.attributes.aN.array, c = g.attributes.aC.array; let k = 0; const w = this.v.world, n = w.size;
    for (const a of this.cars) { if (!w.inb(a.i % n, (a.i / n) | 0) || !Number.isFinite(a.o.x)) continue; const s = Math.sin(a.o.yaw), z = Math.cos(a.o.yaw), h = this.v.net.surfaceY(a.o.x, a.o.z) + .07; _c.set(a.q.hex); for (const [l, b, pale] of [[.21, .105, 0], [.165, .06, 1]]) for (const [f, r] of [[1, 1], [1, -1], [-1, -1], [-1, 1]]) { p[k * 3] = a.o.x; p[k * 3 + 1] = h; p[k * 3 + 2] = a.o.z; q[k * 2] = s * l * f + z * b * r; q[k * 2 + 1] = z * l * f - s * b * r; const C = pale ? PALE : INK; c[k * 4] = C[0]; c[k * 4 + 1] = C[1]; c[k * 4 + 2] = C[2]; c[k * 4 + 3] = 1; k++; } }
    g.setDrawRange(0, k / 4 * 6); for (const t of ['position', 'aN', 'aC']) g.attributes[t].needsUpdate = true;
  }
  /** What somebody in the street may get on: as Traffic.rides(), with the number of the line. */
  rides(out = []) { out.length = 0; if (this.hid) return out; const w = this.v.world; for (const a of this.cars) if (a.id >= 0 && a.j < a.q.V && Number.isFinite(a.o.x) && !(w.net[a.i] & NET.TUNNEL)) out.push({ key: a, kind: a.q.l.mode, x: a.o.x, y: a.o.y, z: a.o.z, yaw: a.o.yaw, still: a.still, line: a.q.l.id }); return out; }
  dispose() { this.dropAll(); this.ribbons?.dispose(); this.beads?.dispose(); this.ribbons = this.beads = null; if (this.v.traffic) { this.v.traffic.drawn = null; this.v.traffic.extra = null; } }
}

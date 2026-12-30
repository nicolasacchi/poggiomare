// D - Scendere in strada: the eye of who walks or rides (docs/VITA.md, 8). guide(view, at) gives what View.setGuide wants: { look(dt, rig) }, which stands rig.cam and rig.cur where the eye is and returns how much it has
// moved; at: { x, y }, a place. src/ui/life/walk.js moves it. It changes nothing in the city: what it makes is near the eye and goes away with it.
import { Vector3, Mesh, InstancedBufferGeometry, InstancedBufferAttribute, BufferAttribute, ShaderMaterial, DoubleSide, Group } from 'three';
import { NET, WATER } from '../../core/constants.js';
import { live } from '../panes.js';
import { cityMaterial } from '../materials.js';
import { Builder, M } from '../builder.js';
import { TIERS } from '../quality.js';
import { Solid, EYE, landings, stand, shore } from './walk-solid.js';
import { Ground } from './walk-ground.js';
import { Dress } from './walk-dress.js';
import { Near } from './walk-near.js';
import { Patterns } from './walk-patterns.js';

/** Units a second: a tile is about twenty metres and the walk is four times as fast as a real one, or a street would take a minute. */
export const WALK = .075 * 4, RUN = 2.2, FOV = 62, NEARBY = 12;
const TURN = 1.9, UP = 1.15, DOWN = -1.05, D = 10;
/** What each quality draws near: tiles of ground, of relief, of leaves, of grass, of close people; how many leaves and tufts; pixels of the drawings; levels of detail of houses and trees. The fourth is for who has no strength left. */
export const LEVELS = {
  high: { ground: 9, relief: 5, leaves: 4.5, blades: 3.2, close: 7, nLeaves: 13000, nBlades: 7000, res: 512, lod: [12, 44], flora: [9, 34], rain: 1500, far: 105, top: 1.25 }, medium: { ground: 7, relief: 4, leaves: 3.4, blades: 2.6, close: 5, nLeaves: 7500, nBlades: 4200, res: 256, lod: [8, 34], flora: [6, 26], rain: 1000, far: 78, top: .8 },
  low: { ground: 5, relief: 2.6, leaves: 2.2, blades: 1.8, close: 3.5, nLeaves: 2600, nBlades: 1600, res: 256, lod: [5, 24], flora: [3, 18], rain: 500, far: 56, top: .5 }, least: { ground: 3.5, relief: 1.6, leaves: 0, blades: 0, close: 2.2, nLeaves: 0, nBlades: 0, res: 256, lod: [2.5, 14], flora: [0, 10], rain: 300, far: 40, top: .3 },
};
const ORDER = ['high', 'medium', 'low', 'least'];
/** Where one sits: height of the eye over the wheels, ahead of the middle, to the left; how near one must be to get on. */
export const SEATS = { car: { y: .0715, z: -.006, x: .017, near: .42 }, bus: { y: .122, z: .098, x: -.030, near: .60 }, tram: { y: .134, z: .322, x: -.028, near: .65 }, train: { y: .172, z: .150, x: -.034, near: 1.1 }, ferry: { y: .46, z: .10, x: 0, near: 2.6 } };

/** How far one sees along a way before something stands in front of the eyes. */
const clear = (solid, x, z, yaw) => { const s = Math.sin(yaw), c = Math.cos(yaw), y = solid.floor(x, z); for (let d = .04; d < .8; d += .04) for (const k of d < .3 ? [0, .055, -.055] : [0]) if (!solid.free(x + s * d + c * k, z + c * d - s * k, y)) return k && d < .1 ? 0 : d; return .8; };
/** How far a street or an open space goes on that way before a house closes it: tiles, up to `far`. */
const avenue = (w, x, z, yaw, far = 7) => { const s = Math.sin(yaw), c = Math.cos(yaw); for (let d = .5; d < far; d += .5) { const X = Math.floor(x + s * d), Y = Math.floor(z + c * d); if (!w.inb(X, Y) || w.bld[Y * w.size + X]) return d; } return far; };
const FAN = 16, SEE = 1.4;
/** How good a view opens to somebody who stands at p and looks one of these ways: { v, yaw }, v from 0 to about 1. What counts: nothing close ahead or beside the view, a long street, no wall at the elbow. */
export function outlook(solid, w, p, yaws) {
  const y = solid.floor(p.x, p.z), near = solid.wall(p.x, p.z, y, .16)?.d ?? .16; let best = null; for (const yaw of yaws) {
    const r = [0, 1, -1, 2, -2].map(k => solid.sight(p.x, p.z, y, yaw + k * Math.PI * 2 / FAN, SEE)), ahead = Math.min(r[0], ...[.05, -.05].map(o => solid.sight(p.x + Math.cos(yaw) * o, p.z - Math.sin(yaw) * o, y, yaw, SEE))); if (ahead < .3) { const v = ahead * .2; if (!best || v > best.v) best = { v, yaw }; continue; }
    const v = .30 * ahead / SEE + .20 * (Math.min(r[1], .8) + Math.min(r[2], .8)) / 1.6 + .10 * (Math.min(r[3], .5) + Math.min(r[4], .5)) + .20 * avenue(w, p.x, p.z, yaw) / 7 + .10 * near / .16 + .10 * clear(solid, p.x, p.z, yaw) / .8 - 6 * Math.max(0, .05 - near); if (!best || v > best.v + .02) best = { v, yaw };
  } return best;
}
/** A person that comes down must not open the eyes on a pole or on a shop window: a few steps along the pavement, the other side of the street or a look the other way are enough. */
function seen(solid, w, t, s0) {
  const cx = t.x + .5, cz = t.y + .5, s = Math.sin(s0.yaw), c = Math.cos(s0.yaw), off = (s0.x - cx) * c - (s0.z - cz) * s, turn = [s0.yaw, s0.yaw + Math.PI], cross = Math.abs((s0.x - cx) * s + (s0.z - cz) * c) > .2; if (cross) turn.push(s0.yaw + Math.PI / 2, s0.yaw - Math.PI / 2); let best = null;
  for (const o of cross ? [off] : [off, -off, off * .84, -off * .84]) for (const m of [0, .16, -.16, .32, -.32, .44, -.44]) { const x = cross ? s0.x + s * m : cx + c * o + s * m, z = cross ? s0.z + c * m : cz - s * o + c * m; if (Math.floor(x) !== t.x || Math.floor(z) !== t.y || !solid.free(x, z)) continue; const q = outlook(solid, w, { x, z }, turn), v = q.v - Math.abs(m) * .06 - (o === off ? 0 : .02); if ((!best || v > best.v) && solid.roomy(x, z)) best = { v, x, z, y: solid.floor(x, z), yaw: q.yaw }; if (best?.v > .9) return best; }
  return best;
}
/** The best place to stand inside a lot one can walk in, a park or a square. */
function within(solid, w, b, x, y) {
  const good = (a, c) => a >= b.x && a < b.x + b.w && c >= b.y && c < b.y + b.h, yaws = Array.from({ length: 8 }, (_, k) => k * Math.PI / 4), L = [[x + .5, y + .5], [b.x + .12, b.y + .12], [b.x + b.w - .12, b.y + .12], [b.x + .12, b.y + b.h - .12], [b.x + b.w - .12, b.y + b.h - .12], [b.x + b.w / 2, b.y + b.h - .12], [b.x + b.w / 2, b.y + .12], [b.x + .12, b.y + b.h / 2], [b.x + b.w - .12, b.y + b.h / 2]]; if (b.w * b.h < 5) { /* a garden is narrow: the few places furthest from its walls as well */ const G = []; for (let j = .12; j < b.h; j += .13) for (let i = .12; i < b.w; i += .13) if (solid.free(b.x + i, b.y + j)) G.push([b.x + i, b.y + j, solid.wall(b.x + i, b.y + j, solid.floor(b.x + i, b.y + j), .2)?.d ?? .2]); L.push(...G.sort((p, q) => q[2] - p[2]).slice(0, 5)); } let best = null;
  for (const [X, Z] of L) { const p = solid.nearest(X, Z, .5, good); if (!p) continue; const q = outlook(solid, w, p, yaws), v = q.v - .03 * Math.hypot(p.x - x - .5, p.z - y - .5); if (!best || v > best.v) best = { ...p, v, yaw: q.yaw }; } return best;
}
const HOMES = /^[RCI][LH]_/;
/** The nearest place to come down to: { x, z, y, yaw, kind } in map coordinates, or null when nothing is near enough. Before a house it is its street; a park or a square is entered. */
export function landing(view, solid, x, y, reach = NEARBY) {
  const w = view.world; if (!w.inb(x, y)) return null; const b = w.buildingAt(x, y); let lot = null, tries = 0, best = null, bd = 0; const done = (p, kind) => ({ x: p.x, z: p.z, y: p.y, yaw: wrap(p.yaw), kind });
  if (b && !w.water[y * w.size + x]) { const q = solid.now(x, y), F = solid.lots.get(b.id); if (q && F && F.open > .45) { lot = within(solid, w, b, x, y); if (lot && !HOMES.test(b.type) && lot.v > .35) return done(lot, 'square'); } }
  for (const t of landings(w, x, y, reach)) {
    if (tries++ > 14 || best && (t.d > bd + 1.6 || tries > 7)) break; if (t.kind !== 'street') { if (best) continue; const p = solid.nearest(t.x + .5, t.y + .5, 1, (a, c) => a === t.x && c === t.y); if (p) return done({ ...p, yaw: seaward(w, t.x, t.y) }, t.kind); continue; }
    const s = stand(view.net, t.x, t.y); let p = seen(solid, w, t, s); if (!p) { p = solid.nearest(s.x, s.z, 1, (a, c) => a === t.x && c === t.y); if (p) p = { ...p, yaw: s.yaw, v: 0 }; } if (!p) continue; if (!best) bd = t.d; p.v -= (t.d - bd) * .05; if (!best || p.v > best.v) best = p; if (best.v > .62) break;
  }
  if (lot && (!best || lot.v > best.v + .25 || bd > 3)) return done(lot, 'square'); return best && done(best, 'street');
}
const seaward = (w, x, y) => { for (const [a, b, r] of [[0, 1, 0], [1, 0, Math.PI / 2], [0, -1, Math.PI], [-1, 0, -Math.PI / 2]]) if (w.inb(x + a, y + b) && w.water[(y + b) * w.size + x + a] === WATER.SEA) return r; return 0; };
const wrap = a => { a %= Math.PI * 2; return a > Math.PI ? a - Math.PI * 2 : a < -Math.PI ? a + Math.PI * 2 : a; };

/** Drops and flakes around the eye: those of sky.js are made for a town seen from the air and would be ropes here. */
class Drops {
  constructor(view) {
    const N = 1500, g = new InstancedBufferGeometry(), a = new Float32Array(N * 4); for (let i = 0; i < a.length; i++) a[i] = Math.random(); g.setAttribute('position', new BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('aS', new InstancedBufferAttribute(a, 4)); g.instanceCount = 0; const U = view.U; this.u = { uC: { value: new Vector3() }, uSnowy: { value: 0 }, uA: { value: 0 } };
    this.mesh = live(new Mesh(g, new ShaderMaterial({ transparent: true, depthWrite: false, side: DoubleSide, uniforms: { uTime: U.uTime, uWind: U.uWind, uNight: U.uNight, uHorizon: U.uHorizon, ...this.u }, vertexShader: `attribute vec4 aS; uniform vec3 uC; uniform float uTime,uSnowy,uWind; varying float vA; varying vec2 vP; const float B=1.7, H=.9;
      void main(){ float v=mix(2.1+aS.w*.5,.075+aS.w*.05,uSnowy); float f=fract(aS.y-uTime*v/H); vec2 dr=vec2(uWind*.16,uWind*.07)*(1.-f)*mix(1.,2.4,uSnowy)+vec2(sin(uTime*1.1+aS.w*40.),cos(uTime*.9+aS.x*40.))*.018*uSnowy; vec3 p=vec3(0.); p.xz=uC.xz+(fract(aS.xz+(dr-uC.xz)/B)-.5)*B; p.y=uC.y+(f-.42)*H; vec4 mv=viewMatrix*vec4(p,1.); float far=-mv.z;
      vec3 up=normalize(mat3(viewMatrix)*vec3(-uWind*.10,1.,-uWind*.045)), rt=normalize(cross(up,vec3(0.,0.,1.))); float w=mix(.00042,.0019*(.6+aS.w*.8),uSnowy)*(1.+far*.55), l=mix(.052+.03*aS.w,.0038*(.6+aS.w*.8),uSnowy); if(uSnowy>.5){ up=vec3(0.,1.,0.); rt=vec3(1.,0.,0.); w=l*.5; } mv.xyz+=rt*position.x*w+up*(position.y-.5)*l; vA=smoothstep(.05,.14,far)*(1.-smoothstep(.62,.85,far))*smoothstep(0.,.05,f); vP=vec2(position.x,position.y*2.-1.); gl_Position=projectionMatrix*mv; }`,
      fragmentShader: 'uniform float uSnowy,uA,uNight; uniform vec3 uHorizon; varying float vA; varying vec2 vP; void main(){ float a=uSnowy>.5?.92*(1.-smoothstep(.35,1.,length(vP))):.30*(1.-vP.y*vP.y)*(1.-abs(vP.x)*.5); gl_FragColor=vec4(mix(mix(uHorizon,vec3(.86,.92,.98),.6),vec3(1.),uSnowy)*(1.-uNight*.55),a*vA*uA);\n#include <colorspace_fragment>\n}' }))); this.mesh.frustumCulled = false; this.mesh.renderOrder = 12; this.mesh.visible = false; this.mesh.matrixAutoUpdate = false; view.scene.add(this.mesh);
  }
  update(p, wx, max) { const pr = Math.max(wx.rain, wx.snow); this.mesh.visible = pr > .04; this.u.uC.value.copy(p); this.u.uSnowy.value = wx.snow > wx.rain ? 1 : 0; this.u.uA.value = Math.min(1, pr * 1.2); this.mesh.geometry.instanceCount = max * Math.min(1, .25 + pr) | 0; }
  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
/** What one sees of the vehicle from the seat: the body of the town's own model is drawn only from outside, so from within it is not there. Nose +z, y = 0 at the wheels. */
function cabin(kind, year) {
  const b = new Builder(0), dk = 0x2b2622, seat = 0x6b3f2a, S = SEATS[kind], G = 0x3a3f42, soft = (x, y, z, w, d, c = seat) => b.box(x, y, z, w, .010, d, c).box(x, y + .008, z - d / 2 + .004, w, .036, .007, c);
  if (kind === 'car' && year < 1922) { for (const s of [-1, 1]) b.beam([s * .040, .050, .040], [s * .040, .064, -.06], .0026, dk); b.box(0, .036, .044, .080, .016, .008, dk); soft(-.017, .034, 0, .030, .030); }
  else if (kind === 'car') { b.box(0, .036, .060, .084, .014, .016, 0x5a4a3e).box(0, .0495, .056, .084, .003, .026, 0x6f5f50).box(.017, .0520, .056, .022, .004, .012, 0x3b3530); for (const s of [-1, 1]) { b.beam([s * .041, .054, .060], [s * .034, .092, .014], .0022, dk).beam([s * .035, .092, .014], [s * .035, .092, -.045], .0018, dk).box(s * .0425, .030, 0, .004, .026, .100, 0x4a3b30); b.box(s * .017 - 0, .026, -.012, .030, .012, .034, seat); } b.box(0, .0915, -.014, .068, .0022, .060, 0xd8cfbd).box(0, .0900, .0165, .070, .0040, .004, dk); b.box(0, .0850, .0150, .012, .0036, .0016, 0x22282c); const n = 28, c = [.017, .0540, .0400]; for (let i = 0; i < n; i++) { const a = i / n * 6.2832, d = (i + 1) / n * 6.2832, q = t => [c[0] + Math.cos(t) * .0098, c[1] + Math.sin(t) * .0088, c[2] + Math.sin(t) * .0042]; b.beam(q(a - .03), q(d + .03), .00075, 0x3a3230, { n: 5 }); } b.beam(c, [c[0], c[1] - .010, c[2] + .014], .0012, 0x1a1c1e); for (const s of [-1, 1]) b.beam([c[0], c[1], c[2]], [c[0] + s * .0095, c[1] + .001, c[2]], .0007, 0x1a1c1e); }
  else if (kind === 'ferry') { for (const s of [-1, 1]) { b.beam([s * .092, .430, -.20], [s * .092, .430, .26], .0022, 0xfaf1de); for (let i = 0; i < 9; i++) b.beam([s * .092, .372, -.20 + i * .057], [s * .092, .430, -.20 + i * .057], .0013, 0xfaf1de); b.beam([s * .092, .402, -.20], [s * .092, .402, .26], .0011, 0xfaf1de); } b.beam([-.092, .430, .26], [.092, .430, .26], .0022, 0xfaf1de).beam([-.092, .402, .26], [.092, .402, .26], .0011, 0xfaf1de); b.box(0, .360, .02, .186, .012, .50, 0xb78a5a, { top: 0xc79a68 }); for (const z of [-.12, -.05]) for (const s of [-1, 1]) soft(s * .050, .384, z, .060, .030, 0x3f7fa8); for (let i = 1; i < 8; i++) b.box(0, .3722, -.20 + i * .058, .184, .0008, .0012, 0x8a6240); }
  else { const w = kind === 'train' ? .076 : .060, y0 = kind === 'train' ? .062 : .040, y1 = kind === 'train' ? .212 : kind === 'tram' ? .196 : .178, zf = kind === 'train' ? .276 : kind === 'tram' ? .446 : .214, zr = zf - .40, sill = kind === 'train' ? .134 : .096; b.box(0, y0 - .004, (zf + zr) / 2, w * 2, .004, .40, 0x4a4540).box(0, y1 - .004, (zf + zr) / 2, w * 2, .004, .40, 0xf0ebdd); for (const s of [-1, 1]) { b.box(s * w, y0, (zf + zr) / 2, .003, sill - y0 - .004, .40, 0xe4d6b8); for (let i = 0; i < 6; i++) b.box(s * w, sill - .004, zf - .02 - i * .072, .0032, y1 - sill, .0065, 0xe4d6b8); b.box(s * w, y1 - .022, (zf + zr) / 2, .003, .018, .40, 0xe4d6b8); b.beam([s * w * .62, y1 - .016, zf - .04], [s * w * .62, y1 - .016, zr], .0010, 0xe3b64a); for (let i = 0; i < 4; i++) { const z = zf - .10 - i * .072; soft(s * w * .62, y0 + .020, z, w * .56, .030, kind === 'train' ? 0x2f5d62 : 0x3f7fa8); if (Math.abs(z - .014 - S.z) > .03) b.beam([s * w * .30, y0, z - .014], [s * w * .30, y1 - .004, z - .014], .0011, 0xe3b64a); } } b.box(0, y0, zf - .012, w * 2, sill - y0 - .012, .020, G).box(0, sill - .013, zf - .020, w * 1.9, .003, .034, 0x2c3134).box(0, y1 - .020, zf, w * 2, .018, .004, 0xe4d6b8); b.box(0, sill - .010, zf - .030, .020, .007, .008, 0x2f3b3a); for (let i = 0; i < 5; i++) b.box(-.016 + i * .008, sill - .0095, zf - .012, .004, .003, .003, [0xff4030, 0xffc25a, 0x3fdc7c, 0xf2fbff, 0xffc25a][i], { mat: M.LAMP }); }
  return b.geometry();
}

export class Walker {
  constructor(view, at) {
    this.v = view; this.x = at.x; this.z = at.z; this.yaw = at.yaw || 0; this.pitch = 0; this.solid = at.solid || new Solid(view); this.y = this.solid.floor(this.x, this.z); this.eyeY = this.y + EYE; this.level = null; this.down = 0; this.tier = null; this.go = { x: 0, z: 0, run: false, turn: 0, tilt: 0 }; this.speed = 0; this.pace = 0; this.ride = null; this.calm = false; this.events = []; this.slow = 0; this.t = 0; this.list = []; this.still = 0; this.gone = false; this.sum = 0; this.n = 0; this.dirX = 0; this.dirZ = 0; this.arrive = 1;
    this.fov = 0; this.parts(); this.setLevel(); this.prime();
  }
  parts() { const v = this.v, L = LEVELS[v.tier] || LEVELS.medium; this.group = new Group(); this.group.name = 'walk'; v.scene.add(this.group); this.ground = new Ground(v, L.ground); this.dress = new Dress(v, this.solid, L, this.ground.mat); this.near = new Near(v, L.close); this.drops = new Drops(v); this.cabinMat = cityMaterial(v.U, 'INST');
    // what is fully in the haze is not drawn; at the lower levels the haze is nearer, so nothing jumps out of nowhere
    v.scene.onBeforeRender = () => { const f = v.scene.fog; if (f) { f.near = Math.min(f.near, this.L.far * .12); f.far = Math.min(f.far, this.L.far); } }; }
  /** What must be there in the first picture. */
  prime() { const X = Math.floor(this.x), Y = Math.floor(this.z); for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if (this.v.world.inb(X + a, Y + b)) this.solid.now(X + a, Y + b); this.ground.pump(this.x, this.z, 30); this.near.eye = { x: this.x, z: this.z }; this.dress.pump(this.x, this.z, 12); }
  get wanted() { return ORDER[Math.min(ORDER.length - 1, Math.max(0, ORDER.indexOf(this.v.tier)) + this.down)]; }
  /** The quality of the town sets how much is drawn near; whoever stays under 28 pictures a second goes down a step. */
  setLevel() { const v = this.v, k = this.wanted; if (k !== this.level) { this.level = k; const L = this.L = LEVELS[k]; this.ground.reach = L.ground; this.near.reach = L.close; this.dress.set(L); this.dress.shadow = k === 'high'; if (this.patterns && this.patterns.asked !== L.res) { this.patterns.dispose(); this.patterns = null; } if (k !== 'least') this.patterns ??= Object.assign(new Patterns(v, L.res), { asked: L.res }); else { this.patterns?.dispose(); this.patterns = null; } } v.buildings.setLod(...this.L.lod); v.flora.setLod(...this.L.flora); this.tier = v.tier; }
  measure(dt) {
    if (this.t < 4 || document.hidden) return; this.sum += dt; if (++this.n < 45) return; const f = this.n / this.sum; this.sum = this.n = 0; this.rate = f; const L = this.lost; if (L && ++L.n > 1) { this.lost = null; /* giving things up brought next to nothing: it is something else that holds the picture back, so they come back */ if (f < L.f * 1.12 && f < 27.5) { this.down = L.down; this.lock = this.t + 40; this.setLevel(); return; } }
    if (f < 27.5 && this.t > (this.lock || 0)) { if (++this.slow > 1 && this.down < 3 && this.wanted !== 'least') { this.lost = { f, n: 0, down: this.down }; this.down++; this.slow = 0; this.setLevel(); } } else this.slow = 0;
  }
  /** What is missing near the eye, a slice each picture and a turn each: a sixth of the picture's time, never less than the three thousandths a good frame can give. */
  make(dt) {
    const x = this.x, z = this.z, t0 = performance.now(), all = this.t < 2.5 ? 14 : Math.max(2.8, Math.min(11, dt * 1000 / 6)), left = () => all - (performance.now() - t0); this.solid.pump(x, z, Math.min(1.2, all * .3)); if (!this.ride && !this.solid.free(x, z)) this.settle(); if (this.v.job) return;
    const jobs = [q => this.ground.pump(x, z, q), q => this.near.pump(q), q => this.dress.pump(x, z, q), q => (this.t > .5 ? this.patterns?.pump(q) ?? true : true)], from = this.shift = ((this.shift || 0) + 1) % 4; for (let k = 0; k < 4 && left() > .4; k++) jobs[(from + k) % 4](Math.max(.4, k < 3 ? left() * .5 : left()));
  }
  // ---------------------------------------------------------------- moving
  turn(dx, dy) { this.yaw = wrap(this.yaw + dx); this.pitch = Math.max(DOWN, Math.min(UP, this.pitch + dy)); }
  /** Which way and how fast, in the frame of who walks: x to the right, z ahead, both -1..1. */
  set(go) { Object.assign(this.go, go); }
  step(dt) {
    const g = this.go; if (g.turn || g.tilt) this.turn(-g.turn * TURN * dt, g.tilt * TURN * .6 * dt); const l = Math.min(1, Math.hypot(g.x, g.z)); if (this.ride) return; const want = l * WALK * (g.run ? RUN : 1), k = 1 - Math.exp(-dt * (want > this.speed ? 9 : 14)); this.speed += (want - this.speed) * k; if (this.speed < .002 && !want) this.speed = 0; if (l > .01) { const s = Math.sin(this.yaw), c = Math.cos(this.yaw), f = Math.hypot(g.x, g.z); this.dirX = (s * g.z - c * g.x) / f; this.dirZ = (c * g.z + s * g.x) / f; }
    if (this.speed) {
      const p = { x: this.x, z: this.z, y: this.y }, d = this.speed * dt; let went = 0; const a = this.around; if (a && (a.t -= dt) > 0) { const c = Math.cos(a.a), q = Math.sin(a.a); went = this.solid.move(p, (this.dirX * c - this.dirZ * q) * d, (this.dirX * q + this.dirZ * c) * d); } else { this.around = null; const [ux, uz, k] = this.apart(p); went = k > .02 ? this.solid.move(p, ux * d * k, uz * d * k) : 0; if (went < d * k * .3) this.around = this.way(); this.lean(p, d); } this.x = p.x; this.z = p.z; this.y = p.y; this.walked = went / Math.max(dt, .001); const was = Math.floor(this.pace); this.pace += went / (g.run ? .047 : .036); if (Math.floor(this.pace) !== was) this.events.push({ type: 'step', on: this.under(), run: !!g.run }); if (went < this.speed * dt * .25) this.speed *= .8; } else this.walked = 0;
  }
  /** Nobody walks with the nose on a wall: towards one the step gets shorter and turns along it, and stops a step and a half away. Where one can pass straight on, a gate or a lane, nothing changes. Gives the way to go and how much of the step. */
  apart(p) {
    const n = this.solid.wall(p.x, p.z, p.y), dx = this.dirX, dz = this.dirZ, to = n ? -(dx * n.x + dz * n.z) : 0; if (to <= .05) return [dx, dz, 1]; let min = .036 + .044 * to * to; if (n.d >= min + .035 || this.solid.straight(p.x, p.z, p.y, dx, dz)) return [dx, dz, 1];
    const side = this.solid.sight(p.x, p.z, p.y, this.yaw + Math.PI / 2, .2) + this.solid.sight(p.x, p.z, p.y, this.yaw - Math.PI / 2, .2); if (side < .2) min = .026; const f = Math.max(0, Math.min(1, (n.d - min) / .035)), x = dx + n.x * to * (1 - f), z = dz + n.z * to * (1 - f), l = Math.hypot(x, z); return l < 1e-3 ? [dx, dz, 0] : [x / l, z / l, l];
  }
  /** Who walks along a wall drifts away from it a little, if there is room on the other side. */
  lean(p, d) { const n = this.solid.wall(p.x, p.z, p.y, .062); if (!n) return; const q = { ...p }, k = Math.min(.062 - n.d, d * .4); this.solid.move(q, n.x * k, n.z * k); if ((this.solid.wall(q.x, q.z, q.y, .062)?.d ?? .062) > n.d + k * .3) Object.assign(p, q); }
  /** Something thin straight ahead, a post, a flowerpot: which side to pass it on. Null in front of a wall. */
  way() { for (const k of [.10, .17]) for (const s of [1, -1]) { const a = s * 1.35, c = Math.cos(a), q = Math.sin(a), p = { x: this.x, z: this.z, y: this.y }, w = this.solid.move(p, (this.dirX * c - this.dirZ * q) * k, (this.dirX * q + this.dirZ * c) * k); if (w < k * .8) continue; const e = { ...p }, go = this.solid.move(e, this.dirX * .14, this.dirZ * .14); if (go > .12 && (e.x - p.x) * this.dirX + (e.z - p.z) * this.dirZ > .11) return { a, t: k / WALK * 1.15 }; } return null; }
  /** What is under the feet: sound and words follow it. */
  under() { const w = this.v.world, x = Math.floor(this.x), y = Math.floor(this.z); if (!w.inb(x, y)) return 'stone'; const i = y * w.size + x, U = this.v.U; if (U.uSnow.value > .5) return 'snow'; if (w.net[i] & NET.BRIDGE) return 'bridge'; if (w.net[i] & NET.RAIL) return 'gravel'; if (w.net[i] & (NET.ROAD | NET.TRAM | NET.HIGHWAY)) return U.uWet.value > .5 ? 'wet' : 'stone'; if (w.bld[i]) return this.solid.floor(this.x, this.z) > this.v.buildings.items.get(w.bld[i])?.y + .028 ? 'grass' : 'stone'; return shore(w, x, y) ? 'sand' : 'grass'; }
  /** Stands somewhere free if the place under the feet is no longer one. False: there is nowhere to stand. */
  settle(force = false) { if (this.ride) return true; const w = this.v.world, X = Math.floor(this.x), Y = Math.floor(this.z); if (!force && this.solid.free(this.x, this.z)) return true; let p = w.inb(X, Y) && this.solid.nearest(this.x, this.z, 2, (x, y) => !w.bld[y * w.size + x] || w.bld[y * w.size + x] === w.bld[Y * w.size + X]); if (!p) { const l = landing(this.v, this.solid, Math.max(w.x0, Math.min(w.x1 - 1, X)), Math.max(w.y0, Math.min(w.y1 - 1, Y)), 30); if (!l) { this.gone = true; return false; } p = l; } this.x = p.x; this.z = p.z; this.y = p.y; if (Math.abs(this.y + EYE - this.eyeY) > .2) this.eyeY = this.y + EYE; this.events.push({ type: 'moved' }); return true; }
  // ---------------------------------------------------------------- riding
  rides() { const v = this.v, L = v.traffic.rides(this.list), more = v.life?.part?.('lines')?.rides?.(); return more?.length ? L.concat(more) : L; }
  reachOf(r) { return SEATS[r.kind]?.near || .5; }
  /** The nearest vehicle one can get on from here, or null. A ferry is taken at its landing stage too. */
  offer() {
    if (this.ride) return null; let best = null, bd = 1e9; const R = this.rides(); let dock; for (const r of R) { if (r.kind === 'car' && r.key?.kind && /^(cyclist|scooter|cargobike|kickrider|treruote|tractor|bike|kick)$/.test(r.key.kind)) continue; let d = Math.hypot(r.x - this.x, r.z - this.z); if (r.kind === 'ferry' && d > 2.6) { dock ??= this.atDock(); if (dock) d = 1.5; } const k = d / this.reachOf(r); if (k < 1 && k + (r.kind === 'car' ? .8 : 0) < bd) { bd = k + (r.kind === 'car' ? .8 : 0); best = r; } } return best;
  }
  atDock() { const w = this.v.world, X = Math.floor(this.x), Y = Math.floor(this.z); for (let b = -3; b <= 3; b++) for (let a = -3; a <= 3; a++) if (w.inb(X + a, Y + b) && w.buildingAt(X + a, Y + b)?.type === 't_ferry') return true; return false; }
  board(r) { if (!r || this.ride) return false; const S = SEATS[r.kind] || SEATS.car; this.ride = { key: r.key, kind: r.kind, line: r.line, last: { ...r }, S, yaw: r.yaw, off: false, t: 0, wait: 0, from: [this.x, this.z] }; const g = cabin(r.kind, this.v.year), m = this.cab = new Mesh(g, this.cabinMat); m.matrixAutoUpdate = false; m.frustumCulled = false; m.receiveShadow = false; /* under its own roof all of it would be black */ this.group.add(m); this.yaw = r.yaw; this.pitch = r.kind === 'ferry' ? -.05 : 0; this.speed = 0; this.arrive = 0; this.events.push({ type: 'on', kind: r.kind }); return true; }
  /** Asks to get off: it happens at the next stop, or when the vehicle can stop. */
  leaveRide() { if (this.ride) this.ride.off = true; }
  /** On the pavement beside the vehicle. A boat puts one ashore. */
  alight(why = 'off') {
    const r = this.ride; if (!r) return; const L = r.last, w = this.v.world; let p = null; if (r.kind === 'ferry') { let best = null, bd = 1e9; for (const b of w.buildings.values()) if (b.type === 't_ferry') { const d = Math.hypot(b.x + b.w / 2 - L.x, b.y + b.h / 2 - L.z); if (d < bd) { bd = d; best = b; } } const c = best ? [best.x + (best.w >> 1), best.y + (best.h >> 1)] : [Math.floor(r.from[0]), Math.floor(r.from[1])]; p = landing(this.v, this.solid, ...c, 14); }
    else { const s = Math.sin(r.yaw), c = Math.cos(r.yaw); for (const o of [.23, .30, -.52, -.23, .5]) { const x = L.x - c * o, z = L.z + s * o; if (w.inb(Math.floor(x), Math.floor(z)) && this.solid.free(x, z) && this.solid.roomy(x, z)) { p = { x, z, y: this.solid.floor(x, z) }; break; } } p ??= landing(this.v, this.solid, Math.max(w.x0, Math.min(w.x1 - 1, Math.floor(L.x))), Math.max(w.y0, Math.min(w.y1 - 1, Math.floor(L.z))), 14); }
    this.unride(); if (!p) p = { x: r.from[0], z: r.from[1] }; this.x = p.x; this.z = p.z; this.y = this.solid.floor(p.x, p.z); this.eyeY = this.y + EYE; this.settle(); this.pitch = 0; this.arrive = 0; if (r.kind === 'ferry') this.yaw = this.open(); this.events.push({ type: 'off', kind: r.kind, why });
  }
  /** The way in which one can walk furthest from here. */
  open() { let best = this.yaw, far = -1; for (let k = 0; k < 12; k++) { const a = k * Math.PI / 6, p = { x: this.x, z: this.z, y: this.y }; this.solid.move(p, Math.sin(a) * 1.6, Math.cos(a) * 1.6); const d = (p.x - this.x) * Math.sin(a) + (p.z - this.z) * Math.cos(a); if (d > far + .01) { far = d; best = a; } } return wrap(best); }
  unride() { this.cab?.geometry.dispose(); this.cab?.removeFromParent(); this.cab = null; this.ride = null; this.near.hide = null; }
  follow(dt) {
    const r = this.ride, L = this.rides().find(q => q.key === r.key); r.t += dt; if (!L || Math.hypot(L.x - r.last.x, L.z - r.last.z) > 1.2) return this.alight('end'); if (r.key && typeof r.key === 'object') { if (r.kind === 'car' || r.kind === 'bus') { if ('life' in r.key) r.key.life = Math.max(r.key.life, 6); if (r.off && 'cur' in r.key) { r.wait += dt; if (r.wait > (r.kind === 'bus' ? 3 : .8) && !crossing(this.v, r.key)) { r.key.cur *= Math.exp(-dt * 6); if (r.key.cur < .03) return this.alight(); } } } else if ((r.kind === 'tram' || r.kind === 'train') && r.off && 'stop' in r.key) { r.wait += dt; if (r.wait > 4 && r.key.stop <= 0 && !this.v.traffic.hidden(r.key.i) && !(this.v.world.net[r.key.i] & NET.BRIDGE)) r.key.stop = 2; } }
    r.moved = Math.hypot(L.x - r.last.x, L.z - r.last.z) / Math.max(dt, .001); r.still = L.still; const dy = wrap(L.yaw - r.yaw); r.yaw = wrap(r.yaw + dy * (1 - Math.exp(-dt * 9))); this.yaw = wrap(this.yaw + dy * (1 - Math.exp(-dt * 9))); r.last = { ...L }; if (r.off && r.t > .4 && this.v.game?.state.speed === 0) return this.alight(); /* with the calendar stopped nothing would ever pull up */ if (r.kind === 'ferry') { r.wait += r.off ? dt : 0; if (r.off && r.wait > .4) return this.alight(); } else if (r.off && L.still && r.t > .4) return this.alight();
    const S = r.S, s = Math.sin(r.yaw), c = Math.cos(r.yaw); r.roll = r.kind === 'ferry' ? Math.sin(this.t * .9) * .012 : 0; this.x = L.x + c * S.x + s * S.z; this.z = L.z - s * S.x + c * S.z; const y = L.y + S.y; this.eyeY = this.arrive < .5 || Math.abs(y - this.eyeY) > .3 ? y : this.eyeY + (y - this.eyeY) * (1 - Math.exp(-dt * 14)); this.y = L.y; this.near.hide = { x: L.x, y: L.y, z: L.z, ids: r.key?.ids, fx: s, fz: c };
    const e = this.cab.matrix.elements, Y = this.eyeY - S.y; e[0] = c; e[1] = 0; e[2] = -s; e[4] = 0; e[5] = 1; e[6] = 0; e[8] = s; e[9] = 0; e[10] = c; e[12] = L.x; e[13] = Y; e[14] = L.z; this.cab.matrixWorldNeedsUpdate = true;
  }
  /** Who drives sees who stands in the road: cars wait, and after a while they say so. */
  yield_(dt) { if (this.ride) { this.block = 0; return; } let held = false; for (const c of this.v.traffic.cars) { const o = c.o; if (o?.x === undefined) continue; const dx = this.x - o.x, dz = this.z - o.z, d = dx * dx + dz * dz; if (d > .3) continue; const s = Math.sin(o.yaw), q = Math.cos(o.yaw), ahead = dx * s + dz * q, side = Math.abs(dx * q - dz * s), L = c.L * .5 + .02; if (ahead > 0 && ahead < L + .20 && side < .075) { c.cur *= ahead < L + .09 ? 0 : .7; held = true; } } this.block = held ? (this.block || 0) + dt : 0; if (this.block > 2.5) { this.block = -4; this.events.push({ type: 'horn' }); } }
  // ---------------------------------------------------------------- the picture
  look(dt, rig) {
    this.t += dt; this.still = 0; const v = this.v, px = this.x, pz = this.z, py = this.eyeY, cam = rig.cam; if (v.tier !== this.tier) { this.down = 0; this.setLevel(); } this.measure(dt); this.arrive = Math.min(1, this.arrive + dt * 2.2); this.step(dt); if (this.ride) this.follow(dt); if (!this.ride) { const to = this.y + EYE; this.eyeY += (to - this.eyeY) * (1 - Math.exp(-dt * 13)); } this.yield_(dt);
    this.make(dt); if ((this.beat = ((this.beat || 0) + 1) % 30) === 0) this.dress.check();
    const w = v.w || 1, h = v.h || 1, tall = h > w, fov = tall ? 72 : FOV, ty = this.eyeY, cp = Math.cos(this.pitch), s = Math.sin(this.yaw), c = Math.cos(this.yaw); cam.fov = fov; cam.near = .0115; cam.far = Math.min(this.L.far, v.scene.fog?.far || 105) + 1; cam.updateProjectionMatrix(); cam.position.set(this.x, ty, this.z); cam.up.set(0, 1, 0); cam.lookAt(this.x + s * cp, ty + Math.sin(this.pitch), this.z + c * cp); if (this.ride?.roll) cam.rotateZ(this.ride.roll); cam.updateMatrixWorld(true);
    const lead = 3.4; rig.cur.x = this.x + s * lead; rig.cur.z = this.z + c * lead; rig.cur.d = D; rig.cur.yaw = Math.PI + this.yaw; rig.cur.pitch = .3; rig.ty = this.y; this.near.eye = { x: this.x, z: this.z }; v.sky.density = 0; this.drops.update(cam.position, v.sky.wx, this.L.rain); return Math.hypot(this.x - px, this.z - pz, this.eyeY - py) + Math.abs(this.go.turn) * .01;
  }
  /** The land has other borders, or another frame: every number moves with it. */
  tiles(rects) { for (const r of rects) this.solid.forget(r.x0, r.y0, r.x1, r.y1); this.settle(); }
  /** What a finger or the middle of the picture points at: { kind: 'person', ... } | { kind: 'house', x, y } | null. (sx, sy): -1..1. */
  pick(sx, sy) {
    const cam = this.v.rig.cam, o = cam.position, d = _v.set(sx, sy, .5).unproject(cam).sub(o).normalize().clone(), w = this.v.world, who = this.nearest(o, d); let far = 40; const step = .02; for (let t = .03; t < far; t += t < 2 ? step : step * 3) { const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t; if (who && who.t <= t) return who; const a = Math.floor(x), b = Math.floor(z); if (!w.inb(a, b)) return who; const id = w.bld[b * w.size + a]; if (id) { const it = this.v.buildings.items.get(id); if (it && y < it.y + it.h && (y < it.y || inside(it, this.solid, x, y, z))) return who && who.t < t ? who : { kind: 'house', x: a, y: b, t }; } else if (y < this.v.net.surfaceY(x, z) - .02) return who; } return who;
  }
  nearest(o, d) {
    let best = null, bd = 1e9; const test = (x, y, z, r, h, data) => { const dx = x - o.x, dy = y + h * .5 - o.y, dz = z - o.z, t = dx * d.x + dy * d.y + dz * d.z; if (t < .02 || t > 8 || t > bd) return; const q = Math.hypot(dx - d.x * t, dz - d.z * t), e = Math.abs(dy - d.y * t); if (q < r + t * .012 && e < h * .6 + t * .012) { bd = t; best = { kind: 'person', t, ...data }; } }; const v = this.v, A = v.movers.mesh._matricesTexture.image.data; for (const p of v.traffic.peds) { const i = p.id * 16; test(A[i + 12], A[i + 13], A[i + 14], .022, .09, { x: p.x, y: p.y, who: p.id, side: sideOf(A[i + 12], A[i + 14]) }); }
    const D = v.modern?.details; if (D) { const E = D.mesh._matricesTexture.image.data, X = Math.floor(this.x / 8), Y = Math.floor(this.z / 8); for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const C = D.chunks[(Y + b) * D.nc + X + a]; if (!C?.n) continue; for (let i = 0; i < C.n; i++) { const k = D.kindList[C.kind[i]]; if (!/^(walker|walkerfar|couple|dogwalk|pram|jogger|sitter|cafe)$/.test(k.name)) continue; const q = (C.pages[i / 16 | 0] * 16 + i % 16) * 16, x = E[q + 12], y = E[q + 13], z = E[q + 14], m = k.moves ? stroll(D, x, z, [v.world.ox || 0, v.world.oy || 0], k, E, q) : [0, 0, 1]; if (!m) continue; test(x + m[0], y, z + m[1], k.name === 'cafe' ? .11 : .03, .09, { x: Math.floor(x), y: Math.floor(z), who: Math.floor(x * 53) * 31 + Math.floor(z * 53), side: sideOf(x, z), like: k.name }); } } } return best;
  }
  dispose() {
    this.unride(); const v = this.v; if (v.scene) delete v.scene.onBeforeRender; this.ground.dispose(); this.dress.dispose(); this.near.dispose(); this.patterns?.dispose(); this.drops.dispose(); this.cabinMat.dispose(); this.group.removeFromParent(); this.solid.dispose(); if (v.scene && v.sky?.sun) { v.sky.density = TIERS[v.tier].rain; v.applyTier(); if (v.rig) { v.rig.cam.up.set(0, 1, 0); } }
  }
}
const _v = new Vector3(), fract = x => x - Math.floor(x), crossing = (v, c) => { const m = v.traffic.bits('road', c.i); return (m & 1) + (m >> 1 & 1) + (m >> 2 & 1) + (m >> 3 & 1) > 2 || c.d !== c.e; };
/** On which side of the street somebody walks: the house whose person this is. */
const sideOf = (x, z) => { const u = fract(x) - .5, v = fract(z) - .5; return Math.abs(u) > Math.abs(v) ? [Math.sign(u) || 1, 0] : [0, Math.sign(v) || 1]; };
/** Where the shader has taken a stroller (modern/details.js, dPose), or null if he is not out. */
function stroll(D, x, z, org, k, E, q) { const U = D.own, a = fract((x - org[0]) * 17 * .1031), b = fract((z - org[1]) * 17 * .1031), c = a, s = a * (b + 33.33) + b * (c + 33.33) + c * (a + 33.33), h = fract((a + s + b + s) * (c + s)); if (h > U.uCrowd.value) return null; const L = k.by === 4 ? .43 : 1.4, v = k.by === 4 ? .085 + .04 * h : .13 + .05 * h, u = fract(U.uMove.value * v / (4 * L) + h * 7), w = u < .5 ? u * 4 - 1 : 3 - u * 4, l = Math.hypot(E[q + 8], E[q + 10]) || 1;  return [E[q + 8] / l * w * L, E[q + 10] / l * w * L]; }
function inside(it, solid, x, y, z) { const F = solid.lots.get(it.b.id); if (!F) return y < it.y + it.h * .8; const a = Math.floor((x - F.x0) * 32), b = Math.floor((z - F.z0) * 32); return a >= 0 && b >= 0 && a < F.w && b < F.h && (F.b[b * F.w + a] || y < F.y[b * F.w + a]); }

/** at: { x, y }, a place, or { x, z, yaw } in map coordinates when it is known where to stand. Null: there is no street, square or shore near. */
export function guide(view, at) {
  const w = view.world, solid = new Solid(view); let p; if (at.z !== undefined) { p = solid.free(at.x, at.z) ? { ...at } : null; if (!p) { const l = w.inb(Math.floor(at.x), Math.floor(at.z)) && landing(view, solid, Math.floor(at.x), Math.floor(at.z), NEARBY); p = l && { ...l, yaw: at.yaw ?? l.yaw }; } } else p = landing(view, solid, at.x + (w.ox || 0), at.y + (w.oy || 0)); if (!p) { solid.dispose(); return null; } return new Walker(view, { ...p, solid });
}

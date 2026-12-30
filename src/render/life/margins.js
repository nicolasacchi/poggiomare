// G, H - Casa e cura, Regole e controlli (docs/VITA2.md, 6). Works not open yet stand behind scaffolding with a crane that turns; a house without a licence is raw brick with iron rods on the roof, and
// on a slope it stands on legs; in the evening somebody goes in at the door of the hostel, by day prams stand near a nursery. Arrows over the map «Redditi». Nobody is ever drawn lying in a street, and
// what only an office may know (which shops pay) is on the map «Regole» alone, never in the picture of the town: pictures and film are for everybody.
import { Mesh, InstancedBufferGeometry, InstancedBufferAttribute, BufferAttribute, ShaderMaterial, CanvasTexture, SRGBColorSpace, DynamicDrawUsage } from 'three';
import { M, P } from '../kit.js';
import { MOVE } from '../models_move.js';
import { live } from '../panes.js';
import { town, courses } from './margins-tint.js';

const POLE = 0xa8894f, PLANK = 0xb98d57, NET = 0x7fa98f, BRICK = [0xb4694a, 0xa85d42, 0xbd7a58];
/** One bay of scaffolding, a tile wide and half a tile high, with its boards and, on every other one, the green net. */
const bay = (b, net) => { for (const x of [-.48, 0]) for (const z of [0, .07]) b.box(x, 0, z, .014, .5, .014, POLE); b.box(0, .235, .035, 1, .012, .08, PLANK).box(0, .33, .072, 1, .009, .009, POLE).box(0, .49, .035, 1, .012, .08, PLANK); b.beam([-.48, .02, .072], [0, .24, .072], .006, POLE).beam([0, .25, .072], [.48, .49, .072], .006, POLE); if (net) b.quad([-.47, .02, .076], [.47, .02, .076], [.47, .48, .076], [-.47, .48, .076], NET, { mat: M.RIBBED }); };
MOVE.gh_bay ??= b => bay(b, false); MOVE.gh_net ??= b => bay(b, true);
// The mast is one tile high and is stretched; the arm is another part, so that it can turn
MOVE.gh_mast ??= b => { for (const [x, z] of [[-.035, -.035], [.035, -.035], [-.035, .035], [.035, .035]]) b.box(x, 0, z, .012, 1, .012, 0xe3b64a); for (let k = 0; k < 6; k++) b.beam([-.035, k / 6, .035], [.035, (k + 1) / 6, .035], .005, 0xe3b64a).beam([.035, k / 6, -.035], [-.035, (k + 1) / 6, -.035], .005, 0xe3b64a); };
MOVE.gh_arm ??= b => { b.box(0, 0, 0, .1, .08, .1, 0xe3b64a).box(.05, .01, .07, .05, .07, .06, 0x86b9bd, { mat: M.GLASS }); b.beam([0, .08, -.42], [0, .08, 1.15], .012, 0xe3b64a).beam([0, .15, -.05], [0, .10, 1.1], .006, 0xe3b64a); for (let k = 0; k < 8; k++) b.beam([0, .08, k * .14], [0, .145 - k * .005, k * .14 + .07], .004, 0xe3b64a); b.box(0, .02, -.38, .09, .09, .12, 0x8f8a80); b.beam([0, .08, .82], [0, -.3, .82], .003, 0x3a3b40).box(0, -.36, .82, .12, .05, .07, 0xb4694a); b.box(0, .16, 0, .02, .02, .02, 0xff4030, { mat: M.BEACON }); };
for (let v = 0; v < 3; v++) MOVE[`gh_raw${v}`] ??= b => {
  const c = BRICK[v], w = .56 + v * .04, h = v === 1 ? .22 : .42, wall = { mat: M.RIBBED }; b.box(0, -.02, 0, .8, .04, .76, 0xb8a27c); b.box(0, .02, -.04, w, h, .48, c, wall); b.box(0, .02 + h, -.04, w + .07, .025, .56, 0xb3ada0); // a slab with nothing over it yet
  for (const x of [-w / 2 + .03, w / 2 - .03]) for (const z of [-.25, .17]) b.box(x, .045 + h, z, .035, .05, .035, 0xb3ada0).box(x, .09 + h, z, .007, .11, .007, 0x7a4a34).box(x + .014, .09 + h, z + .008, .006, .09, .006, 0x7a4a34);
  b.box(-w * .22, .02, .203, .12, .17, .01, 0x6b4a30).box(w * .24, .09, .203, .13, .11, .01, 0x3f4a50); if (h > .3) { b.box(-w * .2, .28, .203, .14, .1, .01, 0x3f4a50).box(w * .24, .28, .203, .13, .1, .01, 0x8f8578); b.box(0, .235, .22, w, .015, .07, 0xb3ada0); } b.box(-w * .22 + .1, .2, .215, .025, .03, .02, 0xffdf9c, { mat: M.LAMP });
  b.blob(.31, .01, .27, .07, .05, 6, 0xc9b184).box(-.32, .02, .28, .1, .05, .06, c, wall).box(-.31, .07, .28, .06, .03, .05, c, wall); b.beam([w / 2 + .06, .02, .1], [w / 2 + .02, .02 + h + .02, .04], .007, P.wood).beam([w / 2 + .06, .02, .18], [w / 2 + .02, .02 + h + .02, .12], .007, P.wood); b.cyl(v === 1 ? 0 : .12, .045 + h, -.14, .05, .05, .09, 8, 0x5e8fa8); // a ladder, a tank
};
MOVE.gh_leg ??= b => { for (const [x, z] of [[-.33, -.3], [.33, -.3], [-.33, .3], [.33, .3], [0, .3]]) b.box(x, -.62, z, .05, .62, .05, 0xb3ada0); };
MOVE.gh_pram ??= b => { b.box(0, .022, 0, .026, .016, .05, 0xffffff, { mat: M.TINT, topMat: M.TINT }).box(0, .036, .014, .028, .018, .022, 0xffffff, { mat: M.TINT, topMat: M.TINT }); b.beam([0, .034, -.024], [0, .05, -.045], .003, P.dark); for (const z of [-.018, .018]) b.box(0, 0, z, .03, .018, .016, P.dark); };
const COATS = [0x4a6f95, 0x8a5a3c, 0x7d9a5c, 0x9a4b3a, 0x6b6f86, 0xc99a5a], NEAR = 90, GONE = [.001, .001, .001];

export function create(view) { return view.world && view.movers ? new People(view) : null; }
export class People {
  constructor(view) { this.v = view; this.ids = []; this.arms = []; this.hidden = new Set(); this.rising = new Set(); this.day = -1; this.next = 0; this.dirty = true; this.scan = { shut: [], raw: [], hostel: [], nursery: [] }; this.sign = null; this.key = ''; town.game = view.game; }
  tiles() { this.dirty = true; } changed() { this.dirty = true; } other(of) { if (of === 'legality') this.dirty = true; } trim() { this.dirty = true; this.next = 0; }
  look() {
    const S = this.scan = { shut: [], raw: [], hostel: [], nursery: [] }, s = this.v.game.state; if (s?.legality === undefined && s?.margins === undefined) return; for (const it of this.v.buildings.items.values()) { const b = it.b; if (b.shut) S.shut.push(it); if (b.illegal) S.raw.push(it); else if (b.type === 's_hostel' && !b.shut) S.hostel.push(it); else if (b.type === 's_nursery' && !b.shut) S.nursery.push(it); }
  }
  /** The ordinary house gives way to the raw one, and comes back the day it is regular. */
  swap() {
    const B = this.v.buildings, now = new Set(this.scan.raw); for (const it of this.hidden) if (!now.has(it)) { this.hidden.delete(it); if (B.items.get(it.b.id) === it) { it.sc = B.fit(it.b, it.rot); B.place(it.id, it.cx, it.y, it.cz, it.rot, it.sc); } }
    for (const it of this.scan.raw) if (!this.hidden.has(it)) { it.sc = GONE; B.place(it.id, it.cx, it.y, it.cz, it.rot, it.sc); this.hidden.add(it); }
  }
  /** What is not open yet is drawn as a building site that rises, a step each month, until the day it opens. */
  rise() {
    const B = this.v.buildings, t = this.v.game.state.totalDays, now = new Set(this.scan.shut); for (const it of this.rising) if (!now.has(it)) { this.rising.delete(it); if (B.items.get(it.b.id) === it) B.growing.add(it); } // the last floors go up by themselves
    for (const it of this.scan.shut) { const { b } = it, from = b.builtDay ?? t, k = Math.max(0, Math.min(1, (t - from) / Math.max(1, b.shut - from))), cut = it.h * (.18 + .72 * k); if (Math.abs(it.cut - cut) > .004) { B.growing.delete(it); it.cut = cut; B.write(it); } this.rising.add(it); }
  }
  drop() { const mv = this.v.movers; for (const id of this.ids) mv.put(id); this.ids.length = this.arms.length = 0; }
  one(kind, x, y, z, yaw = 0, tint, sx = 1, sy = sx, sz = sx) { const mv = this.v.movers, id = mv.get(kind, tint); mv.set(id, x, y, z, yaw, 0, 0, sx, sy, sz); this.ids.push(id); return id; }
  lay(D, night) {
    this.drop(); const { rig } = this.v, r = Math.min(NEAR, D * 1.2 + 10), near = it => Math.abs(it.cx - rig.tx) < r && Math.abs(it.cz - rig.tz) < r;
    for (const it of this.scan.shut) {
      const { b } = it, h = Math.max(.5, it.h); if (Math.abs(it.cx - rig.tx) > r * 1.6 || Math.abs(it.cz - rig.tz) > r * 1.6) continue; const X = b.x + b.w - .16, Z = b.y + .16, top = h + .55; this.one('gh_mast', X, it.y, Z, 0, undefined, 1.2, top, 1.2); this.arms.push([this.one('gh_arm', X, it.y + top, Z, 0, undefined, 1.15), X, it.y + top, Z, (b.id * .618) % 1 * 6.28]);
      if (D > 46 || !near(it)) continue; const rows = Math.min(5, Math.max(1, Math.ceil((h - .1) / .5))), high = Math.min(1.25, h / (rows * .5)); for (let q = 0; q < rows; q++) { const y = it.y + .02 + q * .5 * high, k = i => ((i + q) % 2 ? 'gh_net' : 'gh_bay'); for (let i = 0; i < b.w; i++) { this.one(k(i), b.x + i + .5, y, b.y + b.h - .1, 0, undefined, 1, high, 1); this.one(k(i + 1), b.x + i + .5, y, b.y + .1, Math.PI, undefined, 1, high, 1); } for (let i = 0; i < b.h; i++) { this.one(k(i), b.x + b.w - .1, y, b.y + i + .5, Math.PI / 2, undefined, 1, high, 1); this.one(k(i + 1), b.x + .1, y, b.y + i + .5, -Math.PI / 2, undefined, 1, high, 1); } }
    }
    for (const it of this.scan.raw) { this.one(`gh_raw${it.b.id % 3}`, it.cx, it.y, it.cz, it.rot, undefined, 1); if (it.b.slope) this.one('gh_leg', it.cx, it.y, it.cz, it.rot, undefined, 1); }
    if (D > 34) return; const to = (it, x, z) => { const c = Math.cos(it.rot), s = Math.sin(it.rot); return [it.cx + x * c + z * s, it.cz - x * s + z * c]; }, m = this.v.game.state.margins; if (!m) return;
    if (night > .25 && m.beds > 0) for (const it of this.scan.hostel) if (near(it) && it.b.powered !== false) for (let k = 0, n = Math.min(6, 2 + (m.beds >> 4)); k < n; k++) { const [x, z] = to(it, -.1 + (k ? .1 + k * .085 : 0), k ? .4 + (k % 2) * .02 : .3); this.one('person', x, it.y + .025, z, it.rot + (k ? -Math.PI / 2 + .3 * (k % 2) : Math.PI), COATS[(it.b.id + k) % 6], 1.15); }
    if (night < .4) for (const it of this.scan.nursery) if (near(it) && it.b.powered !== false) for (let k = 0; k < 3; k++) { const [x, z] = to(it, -.6 + k * .27, .37); this.one('gh_pram', x, it.y + .03, z, it.rot + .5 * k, [P.teal, P.red, P.yellow][(it.b.id + k) % 3], 1.25); if (k < 2) { const [u, w] = to(it, -.66 + k * .27, .33); this.one('person', u, it.y + .03, w, it.rot + .5 * k, COATS[(it.b.id + k * 2) % 6], 1.15); } }
  }
  update(dt, rig, st) {
    if (town.game !== this.v.game) town.game = this.v.game; const D = rig.dist, night = st.night > .25 ? 1 : 0; if ((this.next -= dt) <= 0) {
      this.next = .45; if (this.dirty) { this.dirty = false; this.look(); this.swap(); this.key = ''; this.day = -1; } const t = this.v.game.state.totalDays; if ((this.scan.shut.length || this.rising.size) && t >> 2 !== this.day) { this.day = t >> 2; this.rise(); } const S = this.scan, key = st.hide ? 'none' : `${rig.tx >> 2}|${rig.tz >> 2}|${Math.round(Math.log2(Math.max(1, D)) * 3)}|${night}|${S.shut.length}|${S.raw.length}|${this.v.game.state.margins?.beds > 0}`;
      if (key !== this.key) { this.key = key; if (st.hide) this.drop(); else if (S.shut.length || S.raw.length || S.hostel.length || S.nursery.length || this.ids.length) this.lay(D, st.night); }
    }
    if (this.arms.length && st.speed && !this.v.still) for (const a of this.arms) { a[4] += dt * .16; this.v.movers.set(a[0], a[1], a[2], a[3], Math.sin(a[4]) * 1.7, 0, 0, 1.15); } this.arrows(D);
  }
  /** Over «Redditi»: an arrow up where it grows dear, down where it empties. */
  arrows(D) {
    const { v } = this, on = v.overlay === 'incomes'; if (!on) { if (this.sign) this.sign.mesh.visible = false; this.at = 0; return; } const s = this.sign ??= signs(v), now = performance.now(); s.mat.uniforms.uS.value = Math.max(1.6, Math.min(7, D * .055)); if (now < (this.at || 0)) return; this.at = now + 1500;
    const L = courses(v.world).slice(0, 64), A = s.a.array; L.forEach((q, k) => A.set([q.x, v.net.surfaceY(Math.min(v.world.x1 - 1, Math.max(v.world.x0, q.x)), Math.min(v.world.y1 - 1, Math.max(v.world.y0, q.y))) + 1.1, q.y, q.up ? 0 : 1], k * 4)); s.a.needsUpdate = true; s.mesh.geometry.instanceCount = L.length; s.mesh.visible = L.length > 0;
  }
  dispose() { this.drop(); this.hidden.clear(); this.rising.clear(); if (this.sign) { this.sign.mesh.geometry.dispose(); this.sign.mat.uniforms.t.value.dispose(); this.sign.mat.dispose(); this.sign.mesh.removeFromParent(); } if (town.game === this.v.game) town.game = null; }
}
function signs(view) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 128; const x = c.getContext('2d'); for (const k of [0, 1]) { x.save(); x.translate(64 + k * 128, 64); if (k) x.scale(1, -1); x.beginPath(); x.moveTo(0, -52); x.lineTo(44, -2); x.lineTo(18, -2); x.lineTo(18, 48); x.lineTo(-18, 48); x.lineTo(-18, -2); x.lineTo(-44, -2); x.closePath(); x.fillStyle = k ? '#4a5f6f' : '#a92f1f'; x.fill(); x.lineWidth = 9; x.lineJoin = 'round'; x.strokeStyle = '#fbf5e6'; x.stroke(); x.restore(); }
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; const g = new InstancedBufferGeometry(), a = new InstancedBufferAttribute(new Float32Array(256), 4); a.setUsage(DynamicDrawUsage); g.setAttribute('position', new BufferAttribute(new Float32Array([-.5, 0, 0, .5, 0, 0, .5, 1, 0, -.5, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('iA', a); g.instanceCount = 0;
  const mat = new ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, uniforms: { t: { value: t }, uS: { value: 1 } }, vertexShader: 'attribute vec4 iA; uniform float uS; varying vec2 v; void main(){ v=vec2((iA.w+position.x+.5)/2.,position.y); vec4 mv=viewMatrix*vec4(iA.xyz,1.); mv.xy+=position.xy*uS; gl_Position=projectionMatrix*mv; }', fragmentShader: 'uniform sampler2D t; varying vec2 v; void main(){ vec4 c=texture2D(t,v); if(c.a<.05) discard; gl_FragColor=c;\n#include <colorspace_fragment>\n}' }), mesh = new Mesh(g, mat); mesh.frustumCulled = false; mesh.renderOrder = 15; mesh.visible = false; view.scene.add(live(mesh)); return { mesh, mat, a };
}

// J - Vocazioni: the round signs over the firms while the map «Mestieri» is open (the colour is never alone), and the board at the entrance of a town that has earned a name.
import { Mesh, InstancedBufferGeometry, InstancedBufferAttribute, BufferAttribute, ShaderMaterial, CanvasTexture, SRGBColorSpace, DynamicDrawUsage, PlaneGeometry, BoxGeometry, MeshBasicMaterial, MeshLambertMaterial, Group } from 'three';
import { live } from '../panes.js';
import { VOCATION_GLYPHS } from '../../ui/life/vocation-icons.js';
import { TRADES, VOC, VOCATIONS, titleText } from '../../core/life/vocation-table.js';
import { NET, HEIGHT_SCALE as HS } from '../../core/constants.js';
import { neighborMask } from '../../core/networks.js';
const MOST = 400, N = VOC.length;
function drawing() {
  const c = document.createElement('canvas'); c.width = N * 128; c.height = 128; const g = c.getContext('2d');
  VOC.forEach((k, i) => { g.save(); g.translate(i * 128 + 64, 64); g.beginPath(); g.arc(0, 0, 54, 0, 7); g.fillStyle = VOCATIONS[k].color; g.fill(); g.lineWidth = 7; g.strokeStyle = '#fbf5e6'; g.stroke(); g.lineWidth = 3; g.strokeStyle = '#17324a'; g.beginPath(); g.arc(0, 0, 59, 0, 7); g.stroke(); g.scale(3.1, 3.1); g.translate(-12, -12); g.lineCap = g.lineJoin = 'round'; g.lineWidth = 1.9; g.strokeStyle = '#fff'; g.fillStyle = 'rgba(255,255,255,.35)'; for (const p of VOCATION_GLYPHS[`voc_${k}`]) if (p[0] === '~') g.fill(new Path2D(p.slice(1))); else g.stroke(new Path2D(p)); g.restore(); });
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; return t;
}
export class Signs {
  constructor(view) { this.v = view; this.next = 0; this.mesh = null; }
  make() {
    const g = new InstancedBufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array([-.5, 0, 0, .5, 0, 0, .5, 1, 0, -.5, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); this.a = new InstancedBufferAttribute(new Float32Array(MOST * 4), 4); this.a.setUsage(DynamicDrawUsage); g.setAttribute('iA', this.a); g.instanceCount = 0;
    this.mat = new ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, uniforms: { t: { value: drawing() }, uS: { value: 1 } }, vertexShader: `attribute vec4 iA; uniform float uS; varying vec2 v; void main(){ v=vec2((iA.w+position.x+.5)/${N}.,position.y); vec4 mv=viewMatrix*vec4(iA.xyz,1.); mv.xy+=vec2(position.x,position.y)*uS; gl_Position=projectionMatrix*mv; }`, fragmentShader: 'uniform sampler2D t; varying vec2 v; void main(){ vec4 c=texture2D(t,v); if(c.a<.05) discard; gl_FragColor=c;\n#include <colorspace_fragment>\n}' });
    this.mesh = new Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 15; this.v.scene.add(live(this.mesh));
  }
  /** One sign for each block and trade: seen from afar a street of workshops is one sign, not forty. */
  update(dt) {
    const { v } = this; if (v.overlay !== 'vocation') { if (this.mesh) this.mesh.visible = false; this.next = 0; return; } if (!this.mesh) this.make(); const D = v.rig.dist; this.mat.uniforms.uS.value = Math.max(.35, Math.min(2.2, D * .021));
    if ((this.next -= dt) > 0) return; this.next = .6; const L = [], r = D * 1.1 + 8, step = Math.max(1, Math.round(D / 11)), taken = new Set();
    for (const it of v.buildings.items.values()) { const t = TRADES[it.b.trade]; if (!t || it.b.abandoned) continue; const dx = it.cx - v.rig.tx, dz = it.cz - v.rig.tz; if (Math.abs(dx) > r || Math.abs(dz) > r) continue; const i = VOC.indexOf(t.k), c = (Math.floor(it.cz / step) * 65536 + Math.floor(it.cx / step)) * N + i; if (taken.has(c)) continue; taken.add(c); L.push([dx * dx + dz * dz, it, i]); }
    if (L.length > MOST) { L.sort((p, q) => p[0] - q[0]); L.length = MOST; } const A = this.a.array; L.forEach(([, it, i], k) => { A.set([it.cx, it.y + it.h * .38 + .12, it.cz, i], k * 4); }); this.a.needsUpdate = true; this.mesh.geometry.instanceCount = L.length; this.mesh.visible = L.length > 0;
  }
  dispose() { if (!this.mesh) return; this.mesh.geometry.dispose(); this.mat.uniforms.t.value.dispose(); this.mat.dispose(); this.mesh.removeFromParent(); }
}
/** The vocation whose title the city carries, the strongest if there are two: [k, text], or null. */
export function carried(state) { const v = state.vocation?.v; if (!v) return null; let best = null; for (const k of VOC) if (v[k]?.title !== undefined && (!best || v[k].level > v[best].level)) best = k; return best && [best, titleText(best, v[best].called)]; }
/** Where the board stands: beside a straight, level piece of road where the town begins, with nothing built on that side. { x, z, y, rot }, or null. Pure function of the land. */
export function entrance(w) {
  const n = w.size; let best = null, score = -1e9, X = 0, Y = 0, k = 0; for (const b of w.buildings.values()) { X += b.x; Y += b.y; k++; } if (!k) return null; X /= k; Y /= k;
  for (let y = w.y0 + 2; y < w.y1 - 2; y++) for (let x = w.x0 + 2; x < w.x1 - 2; x++) {
    const i = y * n + x, v = w.net[i]; if (!(v & NET.ROAD) || v & (NET.HIGHWAY | NET.BRIDGE | NET.TUNNEL | NET.RAIL) || w.minH(x, y) !== w.maxH(x, y)) continue; const m = neighborMask(w, x, y, NET.ROAD); if (m !== 5 && m !== 10) continue;
    const along = m === 5 ? [0, 1] : [1, 0], side = m === 5 ? [1, 0] : [0, 1]; for (const s of [-1, 1]) {
      const a = x + side[0] * s, c = y + side[1] * s, j = c * n + a; if (w.bld[j] || w.net[j] || w.water[j] || w.zone[j] || w.minH(a, c) !== w.maxH(a, c)) continue;
      // houses on one end of the road, fields on the other
      let up = 0, down = 0; for (let e = 1; e <= 5; e++) for (let f = -3; f <= 3; f++) for (const q of [-1, 1]) { const px = x + along[0] * e * q + side[0] * f, py = y + along[1] * e * q + side[1] * f; if (px < w.x0 || py < w.y0 || px >= w.x1 || py >= w.y1) continue; if (w.bld[py * n + px]) q > 0 ? down++ : up++; }
      const d = Math.hypot(x - X, y - Y), g = Math.min(12, Math.abs(up - down)) - Math.min(up, down) * 2 + d * .06; if (Math.max(up, down) < 4 || g <= score) continue; score = g; const q = up > down ? 1 : -1; // it looks at those who arrive
      best = { x: x + .5 + side[0] * s * .8, z: y + .5 + side[1] * s * .8, y: w.maxH(a, c) * HS, rot: Math.atan2(along[0] * q, along[1] * q), tile: j };
    }
  }
  return best;
}
/** «Benvenuti a ..., ...» in the colour of the trade, on two posts. */
export class Welcome {
  constructor(view) { this.v = view; this.key = ''; this.wait = 0; this.group = null; }
  write(name, title, color) {
    const c = document.createElement('canvas'); c.width = 512; c.height = 200; const g = c.getContext('2d'); g.fillStyle = '#fbf3df'; g.fillRect(0, 0, 512, 200); g.strokeStyle = color; g.lineWidth = 14; g.strokeRect(7, 7, 498, 186); g.fillStyle = color; g.fillRect(0, 122, 512, 78); g.textAlign = 'center'; g.textBaseline = 'middle';
    const fit = (t, y, px, col, bold) => { g.fillStyle = col; let s = px; do g.font = `${bold ? '700 ' : ''}${s}px Georgia, serif`; while (g.measureText(t).width > 470 && (s -= 2) > 14); g.fillText(t, 256, y); }; fit('Benvenuti a', 32, 28, '#4a4238'); fit(name, 82, 56, '#2b2620', true); fit(title, 162, 46, '#fff', true); const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = 4; return t;
  }
  clear() { if (!this.group) return; this.group.traverse(o => { o.geometry?.dispose(); o.material?.map?.dispose(); o.material?.dispose(); }); this.group.removeFromParent(); this.group = null; }
  update(dt, hide) {
    if (this.group) this.group.visible = !hide; if ((this.wait -= dt) > 0) return; this.wait = 4; const { game, world: w } = this.v, got = carried(game.state), key = got ? `${game.state.name}|${got[1]}` : ''; if (key === this.key && (!this.group || !w.bld[this.at.tile] && !w.net[this.at.tile] && w.inb(this.at.tile % w.size, this.at.tile / w.size | 0))) return;
    this.key = key; this.clear(); if (!got) return; const at = this.at = entrance(w); if (!at) { this.key = '?'; return; } const G = this.group = new Group(), wood = new MeshLambertMaterial({ color: 0x6b4a34 }), map = this.write(game.state.name, `«${got[1]}»`, VOCATIONS[got[0]].color);
    for (const s of [-.36, .36]) { const p = new Mesh(new BoxGeometry(.035, .5, .035), wood.clone()); p.position.set(s, .25, 0); G.add(p); } const back = new Mesh(new BoxGeometry(.86, .34, .02), wood); back.position.set(0, .42, 0); G.add(back); const face = new Mesh(new PlaneGeometry(.82, .32), new MeshBasicMaterial({ map })); face.position.set(0, .42, .0115); G.add(face);
    G.position.set(at.x, at.y, at.z); G.rotation.y = at.rot; G.name = 'welcome'; G.traverse(live); this.v.scene.add(G);
  }
  dispose() { this.clear(); }
}

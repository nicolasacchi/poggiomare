// Signs over the buildings while the map «Edifici storici» is open: a shield for protected, a crack for neglected, a spark for restored. The colour of the map is never alone.
import { Mesh, InstancedBufferGeometry, InstancedBufferAttribute, BufferAttribute, ShaderMaterial, CanvasTexture, SRGBColorSpace, DynamicDrawUsage } from 'three';
import { live } from '../panes.js';
import { lookFor } from './heritage-tint.js';
const MOST = 400;
function drawing() {
  const c = document.createElement('canvas'); c.width = 384; c.height = 128; const g = c.getContext('2d'), disc = (k, bg, fn) => { g.save(); g.translate(k * 128 + 64, 64); g.beginPath(); g.arc(0, 0, 54, 0, 7); g.fillStyle = bg; g.fill(); g.lineWidth = 8; g.strokeStyle = '#fbf5e6'; g.stroke(); g.lineWidth = 3; g.strokeStyle = '#17324a'; g.beginPath(); g.arc(0, 0, 59, 0, 7); g.stroke(); g.fillStyle = g.strokeStyle = '#fff'; g.lineWidth = 9; g.lineCap = g.lineJoin = 'round'; fn(); g.restore(); };
  disc(0, '#1d5f8f', () => { g.beginPath(); g.moveTo(0, -34); g.quadraticCurveTo(14, -24, 29, -24); g.quadraticCurveTo(30, 20, 0, 35); g.quadraticCurveTo(-30, 20, -29, -24); g.quadraticCurveTo(-14, -24, 0, -34); g.fill(); });
  disc(1, '#7d2f22', () => { g.beginPath(); g.moveTo(8, -36); g.lineTo(-10, -10); g.lineTo(10, 4); g.lineTo(-8, 36); g.moveTo(10, 4); g.lineTo(28, 16); g.stroke(); });
  disc(2, '#b98a10', () => { g.beginPath(); for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4, r = k % 2 ? 11 : 37; g.lineTo(Math.sin(a) * r, -Math.cos(a) * r); } g.closePath(); g.fill(); }); const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; return t;
}
export class Marks {
  constructor(view) { this.v = view; this.next = 0; this.mesh = null; }
  make() {
    const g = new InstancedBufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array([-.5, 0, 0, .5, 0, 0, .5, 1, 0, -.5, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); this.a = new InstancedBufferAttribute(new Float32Array(MOST * 4), 4); this.a.setUsage(DynamicDrawUsage); g.setAttribute('iA', this.a); g.instanceCount = 0;
    this.mat = new ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, uniforms: { t: { value: drawing() }, uS: { value: 1 } }, vertexShader: 'attribute vec4 iA; uniform float uS; varying vec2 v; void main(){ v=vec2((iA.w+position.x+.5)/3.,position.y); vec4 mv=viewMatrix*vec4(iA.xyz,1.); mv.xy+=vec2(position.x,position.y)*uS; gl_Position=projectionMatrix*mv; }', fragmentShader: 'uniform sampler2D t; varying vec2 v; void main(){ vec4 c=texture2D(t,v); if(c.a<.05) discard; gl_FragColor=c;\n#include <colorspace_fragment>\n}' });
    this.mesh = new Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 15; this.v.scene.add(live(this.mesh));
  }
  update(dt) {
    const { v } = this, on = v.overlay === 'heritage'; if (!on) { if (this.mesh) this.mesh.visible = false; this.next = 0; return; } if (!this.mesh) this.make(); const D = v.rig.dist; this.mat.uniforms.uS.value = Math.max(.35, Math.min(2.2, D * .021));
    if ((this.next -= dt) > 0) return; this.next = .6; const L = [], r = D * 1.1 + 8, step = Math.max(1, Math.round(D / 11)), taken = new Set(); /* from afar one shield speaks for a block */ for (const it of v.buildings.items.values()) { const b = it.b; if (b.decay === undefined && b.guard === undefined && !v.game.world.district) continue; const dx = it.cx - v.rig.tx, dz = it.cz - v.rig.tz; if (Math.abs(dx) > r || Math.abs(dz) > r) continue; const { k, g } = lookFor(v.game, b), i = k === 3 ? 1 : k === 4 ? 2 : g ? 0 : -1; if (i === 0) { const c = Math.floor(it.cz / step) * 65536 + Math.floor(it.cx / step); if (taken.has(c)) continue; taken.add(c); } if (i >= 0) L.push([dx * dx + dz * dz - (i === 1 ? 1e6 : 0), it, i]); }
    if (L.length > MOST) { L.sort((p, q) => p[0] - q[0]); L.length = MOST; } const A = this.a.array; L.forEach(([, it, i], k) => { A.set([it.cx, it.y + it.h * .38 + .12, it.cz, i], k * 4); }); this.a.needsUpdate = true; this.mesh.geometry.instanceCount = L.length; this.mesh.visible = L.length > 0;
  }
  dispose() { if (!this.mesh) return; this.mesh.geometry.dispose(); this.mat.uniforms.t.value.dispose(); this.mat.dispose(); this.mesh.removeFromParent(); }
}

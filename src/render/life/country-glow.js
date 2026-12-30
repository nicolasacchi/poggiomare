// I - The light of a feast after dark: a warm pool on the ground under the stalls and the lamps, and a soft ring round the lamps of the boats. One thing to draw, at night only, and only while something is lit.
import { InstancedBufferGeometry, BufferAttribute, InstancedBufferAttribute, ShaderMaterial, Mesh, AdditiveBlending } from 'three';
import { live } from '../panes.js';
/** Pools of light of each thing: [radius, strength, height of a ring of light, or 0]. */
const LIGHT = { c_banco0: [.50, .8], c_banco1: [.50, .8], c_banco2: [.50, .8], c_filo: [.72, .55], c_filone: [.80, .75], c_palco: [1, 1], c_polena: [.62, .9, .38], c_tenda: [.60, .5], c_lampara0: [1.15, .9, .13], c_lampara1: [1.15, .9, .13], c_lampara2: [1.15, .9, .13] };
export class Glow {
  constructor(U, scene) {
    this.mat = new ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, blending: AdditiveBlending, uniforms: { uNight: U.uNight },
      vertexShader: 'attribute vec4 iP; attribute float iS; varying vec2 v; varying float vK; uniform float uNight; void main(){ v=position.xy; vK=uNight*abs(iS); if(iS>0.){ gl_Position=projectionMatrix*viewMatrix*vec4(iP.x+v.x*iP.w,iP.y,iP.z+v.y*iP.w,1.); } else { vec4 m=viewMatrix*vec4(iP.xyz,1.); m.xy+=v*iP.w; m.z+=.05; gl_Position=projectionMatrix*m; } }',
      fragmentShader: 'varying vec2 v; varying float vK; void main(){ float r=length(v); if(r>1.) discard; float a=(1.-r)*(1.-r); gl_FragColor=vec4(vec3(1.,.60,.25)*a*(.35+.65*a)*vK*.62,1.); }' });
    this.mesh = new Mesh(new InstancedBufferGeometry(), this.mat); this.mesh.name = 'country_glow'; this.mesh.frustumCulled = false; this.mesh.renderOrder = 3; this.mesh.visible = false; this.U = U; this.n = 0; scene.add(live(this.mesh));
  }
  /** things: what the scene has put on the land, as Details.put takes it. */
  set(things) {
    const p = [], s = []; for (const [kind, x, y, z, yaw] of things) { const L = LIGHT[kind]; if (!L) continue; p.push(x, y + (kind.startsWith('c_filo') ? .055 : .012), z, L[0]); s.push(L[1]); if (L[2]) { const back = kind.startsWith('c_lampara') ? -.21 : 0; p.push(x + Math.sin(yaw) * back, y + L[2], z + Math.cos(yaw) * back, .26); s.push(-1.5); } }
    const g = new InstancedBufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 2, 1, 0, 3, 2, 0, 1, 2, 0, 2, 3]); g.setAttribute('iP', new InstancedBufferAttribute(new Float32Array(p), 4)); g.setAttribute('iS', new InstancedBufferAttribute(new Float32Array(s), 1)); g.instanceCount = this.n = s.length; this.mesh.geometry.dispose(); this.mesh.geometry = g;
  }
  update(hide) { this.mesh.visible = !hide && this.n > 0 && this.U.uNight.value > .05; }
  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mat.dispose(); }
}

// Two cheap sprite layers: halos around lit street lamps, and the patch under every vehicle and passer-by
// (a soft shadow by day at every quality, the beam of the headlights after dark).
import { MODERN_FOOT } from './modern/vehicles.js';
import { live } from './panes.js';
import { InstancedBufferGeometry, BufferAttribute, InstancedBufferAttribute, ShaderMaterial, Mesh, AdditiveBlending, CustomBlending, OneFactor, OneMinusSrcAlphaFactor, DynamicDrawUsage } from 'three';
const quad = () => { const g = new InstancedBufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = 0; return g; };
export class Halos {
  constructor(U, scene) {
    this.mat = new ShaderMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { uNight: U.uNight, tBake: U.tBake, uSize: U.uSize, uPx: { value: .01 }, uFogK: { value: 0 } },
      vertexShader: 'attribute vec3 iP; varying vec2 v; varying float vK; uniform float uNight,uSize,uPx,uFogK; uniform sampler2D tBake; void main(){ v=position.xy; vec4 mv=viewMatrix*vec4(iP,1.); float d=-mv.z; float lit=smoothstep(.1,.5,texture2D(tBake,iP.xz/uSize).g); float s=max(.13+.10*uFogK,d*uPx*1.6); vK=uNight*lit*mix(.55,.95,uFogK)*min(1.,.13/(d*uPx*1.6)*1.6); if(vK<.01) s=0.; mv.xy+=position.xy*s; mv.z+=.05; gl_Position=projectionMatrix*mv; }',
      fragmentShader: 'varying vec2 v; varying float vK; void main(){ float r=length(v); if(r>1.) discard; float a=pow(1.-r,2.6)*.8+pow(max(1.-r*3.2,0.),2.)*1.2; gl_FragColor=vec4(vec3(1.,.66,.32)*a*vK,1.); }' });
    this.mesh = new Mesh(quad(), this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 7; this.mesh.name = 'halos'; scene.add(live(this.mesh)); this.U = U;
  }
  sync(net) { if (!net.glowDirty) return; net.glowDirty = false; let n = 0; for (const l of net.lamps) n += l.length; const a = new Float32Array(n); let o = 0; for (const l of net.lamps) { a.set(l, o); o += l.length; } const g = quad(); g.setAttribute('iP', new InstancedBufferAttribute(a, 3)); g.instanceCount = n / 3; this.mesh.geometry.dispose(); this.mesh.geometry = g; }
  update(hide, fog, px) { this.mesh.visible = !hide && this.U.uNight.value > .05 && this.mesh.geometry.instanceCount > 0; this.mat.uniforms.uFogK.value = fog; this.mat.uniforms.uPx.value = px; }
  dispose() { this.mesh.geometry.dispose(); this.mat.dispose(); this.mesh.removeFromParent(); }
}
// half width, half length, headlight strength
const FOOT = { ...MODERN_FOOT, car: [.062, .125, 1], small: [.056, .098, 1], van: [.064, .145, 1], truck: [.07, .20, 1], buggy: [.055, .14, .25], bus: [.076, .24, 1], tram: [.08, .47, 1], loco: [.095, .30, 1.3], steam: [.095, .30, .8], coach: [.095, .29, 0], freight: [.09, .28, 0], person: [.022, .022, 0], protester: [.03, .03, 0], policecar: [.066, .13, 1], firetruck: [.075, .20, 1], medic: [.075, .16, 1], plane: [.3, .5, 0], prop: [.2, .35, 0], rubble: [.42, .42, 0], tent: [.14, .14, 0] };
export class Blobs {
  constructor(U, scene, max = 1500) {
    this.max = max; const g = quad(); this.a = new InstancedBufferAttribute(new Float32Array(max * 4), 4); this.d = new InstancedBufferAttribute(new Float32Array(max * 4), 4); for (const [k, v] of [['iA', this.a], ['iD', this.d]]) { v.setUsage(DynamicDrawUsage); g.setAttribute(k, v); }
    this.mat = new ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, premultipliedAlpha: true, uniforms: { uNight: U.uNight, uSun: U.uSun },
      vertexShader: 'attribute vec4 iA,iD; varying vec2 v; varying vec3 vS; uniform float uNight; uniform vec3 uSun; void main(){ float beam=iD.w*uNight; float w=iD.y*1.7+beam*.10, b=iD.z*1.45, f=iD.z*1.45+beam*.62; vec2 q=vec2(position.x*w,mix(-b,f,position.y*.5+.5)); v=q; vS=vec3(iD.y,iD.z,beam); float c=cos(iA.w),s=sin(iA.w); vec3 p=iA.xyz+vec3(q.x*c+q.y*s,.004,-q.x*s+q.y*c); p.xz-=uSun.xz*.035*(1.-uNight); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }',
      fragmentShader: 'varying vec2 v; varying vec3 vS; uniform float uNight; void main(){ vec2 e=vec2(abs(v.x)-vS.x*.75,abs(v.y)-vS.y*.85); float d=length(max(e,0.)); float a=.50*(1.-smoothstep(0.,vS.x*.9,d)); float z=v.y-vS.y; float w=vS.x*.75+max(z,0.)*.22; float beam=vS.z*smoothstep(-.01,.04,z)*(1.-smoothstep(.05,.60,z))*(1.-smoothstep(w*.4,w,abs(v.x))); gl_FragColor=vec4(vec3(1.,.86,.58)*beam*.42,a); }' });
    this.mesh = new Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 2; this.mesh.name = 'blobs'; scene.add(live(this.mesh));
  }
  // reads the poses straight from the movers' matrix texture
  update(movers, hide) {
    let n = 0; if (!hide) { const M = movers.mesh._matricesTexture.image.data, A = this.a.array, D = this.d.array; for (let id = 0; id < movers.kind.length && n < this.max; id++) { const f = FOOT[movers.kind[id]]; if (!f || !movers.on[id]) continue; const o = id * 16, s = Math.hypot(M[o + 8], M[o + 9], M[o + 10]); if (s < .05) continue; const up = movers.lift[id] || 0; if (up > .5) continue; const k = n * 4; A[k] = M[o + 12]; A[k + 1] = M[o + 13]; A[k + 2] = M[o + 14]; A[k + 3] = Math.atan2(M[o + 8], M[o + 10]); D[k + 1] = f[0] * s; D[k + 2] = f[1] * s; D[k + 3] = f[2]; n++; } }
    this.mesh.geometry.instanceCount = n; this.mesh.visible = n > 0; for (const a of [this.a, this.d]) { a.clearUpdateRanges(); if (n) a.addUpdateRange(0, n * 4); a.needsUpdate = n > 0; }
  }
  dispose() { this.mesh.geometry.dispose(); this.mat.dispose(); this.mesh.removeFromParent(); }
}

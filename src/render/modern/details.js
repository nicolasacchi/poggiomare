// One mesh for everything small in the streets, on the roofs and in the new buildings: one draw call for the colours, one for the shadows near the eye.
// Things are kept per square of 8 tiles; a square is drawn again only when something in it changes, and the camera walks over squares, not over things.
// All movement (fans, rotors, strollers, boats at anchor, lights) happens in the shader: a standing picture costs nothing per frame.
import { BatchedMesh, Matrix4, Sphere } from 'three';
import { cityMaterial } from '../materials.js';
import { Builder } from '../builder.js';
import { LIVE } from '../panes.js';
import { PROPS, MOVE_BY, propFar } from './props.js';
import { MODERN_MOVE } from './vehicles.js';
import { MOVE } from '../models_move.js';

export const PATCH = 8, PAGE = 16;
/** Sizes at which a page never crosses a row of the textures (three uploads pieces of single rows): 1024 times a square. */
export const room = n => { const j = Math.ceil(Math.sqrt(n / 1024)); return 1024 * j * j; };
const ANIM = /* glsl */`
uniform float uMove,uSpin,uCrowd,uSignal,uReach;
float dH(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
mat4 dRot(float a,int k){ float c=cos(a),s=sin(a); return k==0?mat4(c,0.,-s,0.,0.,1.,0.,0.,s,0.,c,0.,0.,0.,0.,1.):k==1?mat4(c,s,0.,0.,-s,c,0.,0.,0.,0.,1.,0.,0.,0.,0.,1.):mat4(1.,0.,0.,0.,0.,c,s,0.,0.,-s,c,0.,0.,0.,0.,1.); }
float dStep=0.;
mat4 dPose(mat4 m,vec4 k){
  int an=int(k.a*.001); vec3 o=m[3].xyz; float lim=(k.a-float(an)*1000.)*uReach, h=dH((o.xz-uOrg)*17.), s=1.-smoothstep(lim*.84,lim,distance(cameraPosition,o));
  if(an==1) m*=dRot(uSpin*k.r+k.g*6.283,0);
  else if(an==2) m*=dRot(uSpin*k.r+k.g*6.283,1);
  else if(an==3){ float t=uSpin*k.r+k.g*6.283; m[3].y+=sin(t*1.5)*.010; m*=dRot(sin(t*1.1)*.07,1)*dRot(sin(t*.9)*.05,2); }
  else if(an>=4&&an<=6){ // up and down a stretch of street, turning at the ends
    if(h>uCrowd) s=0.; float L=an==4?.43:1.40, v=an==6?.42:an==4?.085+.04*h:.13+.05*h, u=fract(uMove*v/(4.*L)+h*7.), w=u<.5?u*4.-1.:3.-u*4.; bool back=u>=.5; float e=1.-abs(w), turn=smoothstep(0.,.05/L,e);
    m*=mat4(1.,0.,0.,0.,0.,1.,0.,0.,0.,0.,1.,0.,0.,0.,w*L/length(m[2].xyz),1.); m*=dRot(back?3.1416-(u<.75?1.-turn:0.)*1.57+(u>=.75?1.-turn:0.)*1.57:(u<.25?-(1.-turn):(1.-turn))*1.57,0); dStep=uMove*v*70.+h*9.; if(an!=6) m[3].y+=abs(sin(dStep))*.0028; }
  else if(an==7) m*=dRot(sin(uSpin*k.r*.6+k.g*6.283)*k.b*(k.r>0.?1.:0.),0);
  else if(an==8){ float t=uSpin*k.r+k.g*6.283; if(k.r>0.) m[3].xyz+=vec3(cos(t)*k.b,sin(t*2.3)*k.b*.35,sin(t)*k.b); }
  else if(an==9) m*=mat4(1.,0.,0.,0.,0.,1.,0.,0.,0.,0.,1.,0.,(k.r>0.?sin(uSpin*k.r+k.g*6.283)*k.b:0.),0.,0.,1.);
  m[0]*=s; m[1]*=s; m[2]*=s; return m; }
`;
const POSE = /* glsl */`
#ifdef USE_BATCHING
  vec4 dK=getBatchingColor(getIndirectIndex(gl_DrawID)); vec3 dO=batchingMatrix[3].xyz; batchingMatrix=dPose(batchingMatrix,dK);
  if(id==14&&st>0&&st<200){ float on=dK.r>0.?step(.34,dH(vec2(float(st),floor(uSpin*(1.+mod(float(st),5.)*.6))))):0.; vC*=mix(.10,1.,on); }
  if(st>200&&st<204){ float f=mod(uSignal+(floor(dO.x-uOrg.x)*7.+floor(dO.z-uOrg.y)*13.)*.37,2.), g=fract(f); bool go=(f<1.)==(dK.r<.5); bool on=st==203?go&&g<.84:st==202?go&&g>=.84:!go; vC*=on?1.4:.10; if(!on) vMS.x=0.; }
#endif
`;
export function detailMaterial(U, own) {
  const m = cityMaterial(U, 'MOV'), base = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => {
    base(s, r); Object.assign(s.uniforms, own); s.vertexShader = s.vertexShader.replace('void main() {', ANIM + '\nvoid main() {').replace('#include <batching_vertex>', '#include <batching_vertex>\n' + POSE)
      .replace(/vec3 transformed\s*=\s*position;/, 'vec3 transformed=position; if(st>=210&&st<=211&&position.y<.03) transformed.z+=sin(dStep+(st==210?0.:3.1416))*.013*(1.-position.y/.036);');
  };
  m.customProgramCacheKey = () => 'cityDETAIL'; return m;
}
/** How far the shader may carry a thing from its place, for the culling. */
const ROAM = { [MOVE_BY.STROLL]: .5, [MOVE_BY.WALK]: 1.5, [MOVE_BY.RIDE]: 1.5, [MOVE_BY.HOVER]: .6, [MOVE_BY.SLIDE]: .6 };
const _m = new Matrix4(), _s = new Sphere(), _pl = new Float64Array(24);
function planes(e) { for (let k = 0; k < 6; k++) { const r = k >> 1, s = k & 1 ? 1 : -1, a = e[3] + s * e[r], b = e[7] + s * e[4 + r], c = e[11] + s * e[8 + r], d = e[15] + s * e[12 + r], l = Math.hypot(a, b, c); _pl[k * 4] = a / l; _pl[k * 4 + 1] = b / l; _pl[k * 4 + 2] = c / l; _pl[k * 4 + 3] = d / l; } }
const shape = (k, lod) => { const b = new Builder(lod); if (k.startsWith('v:')) (MODERN_MOVE[k.slice(2)] || MOVE[k.slice(2)])(b); else PROPS[k].make(b); return b.geometry(); };

export class Details {
  constructor(U, scene, size) {
    this.own = { uMove: { value: 0 }, uSpin: { value: 0 }, uCrowd: { value: 1 }, uSignal: { value: 0 }, uReach: { value: 1 } }; this.mat = detailMaterial(U, this.own);
    const M = this.mesh = new BatchedMesh(room(1), 24000, 40000, this.mat); M.sortObjects = false; M.perObjectFrustumCulled = false; M.frustumCulled = false; M.castShadow = false; M.receiveShadow = true; M.name = 'details'; M.renderOrder = -1; M._initColorsTexture(); M._multiDrawCount = 0; M._updateDrawParameters = (cam, geo) => this.draw(cam, geo, cam.isOrthographicCamera); M.layers.enable(LIVE); this.part = 0; /* 1: only what stands still, 2: only what moves, 0: both */ scene.add(M);
    this.kinds = new Map(); this.nc = Math.ceil(size / PATCH); this.chunks = []; this.full = []; // squares that hold, or held, something: by number, and in a row for the walk of the camera
    this.pages = []; this.used = 0; this.list = []; this.ex = this.ey = this.ez = 0; this.near = 20; this.shadows = 0; this.shown = this.triangles = 0; this.kindList = []; this.buf = []; this.prime(); this.fresh();
  }
  /** The first shape fixes the layout, so that the program compiled while loading is the one used later. */
  prime() { this.kind('bench'); }
  kind(name) {
    let k = this.kinds.get(name); if (k) return k; const M = this.mesh, P = PROPS[name], g = [0, 1].map(l => { const s = shape(name, l), nv = s.attributes.position.count, ni = s.index.count; if (M._geometryInitialized && (nv > M.unusedVertexCount || ni > M.unusedIndexCount)) M.setGeometrySize(Math.ceil(M.geometry.attributes.position.count * 1.6 + nv), Math.ceil(M.geometry.index.count * 1.6 + ni)); const id = M.addGeometry(s); s.dispose(); return id; });
    const by = P?.by ?? 0; M.getBoundingSphereAt(g[0], _s); const size = _s.center.length() + _s.radius; k = { id: this.kindList.length, name, g, far: propFar(name), by, moves: by > 0, params: !!by && !P.tint && by !== MOVE_BY.SIGNAL, shadow: !!P?.shadow || name.startsWith('v:'), size: size * 1.5 + (ROAM[by] || 0), code: by * 1000 + propFar(name) }; this.kindList.push(k); this.kinds.set(name, k); return k;
  }
  page() { if (this.pages.length) return this.pages.pop(); const M = this.mesh, p = this.used++; if ((p + 1) * PAGE > M.maxInstanceCount) { M.setInstanceCount(room(p * PAGE + PAGE)); M._multiDrawCount = 0; this.fresh(); } return p; }
  /** New textures must reach the card whole: with marked pieces three would send only those. */
  fresh() { for (const t of [this.mesh._matricesTexture, this.mesh._colorsTexture]) { t.clearUpdateRanges(); t.userData.whole = true; t.onUpdate = () => { t.userData.whole = false; }; t.needsUpdate = true; } }
  begin() { this.fill = 0; this.low = 1e9; this.high = -1e9; }
  /** Matrix = translation · yaw · pitch · roll · size, written when the square is closed. */
  put = (name, x, y, z, yaw = 0, size = 1, p = 0, q = 0, r = 0, pitch = 0, roll = 0) => { let o = this.buf[this.fill]; if (!o) this.buf[this.fill] = o = { k: null, a: new Float64Array(11) }; this.fill++; o.k = this.kind(name); const a = o.a; a[0] = x; a[1] = y; a[2] = z; a[3] = yaw; a[4] = size; a[5] = p; a[6] = q; a[7] = r; a[8] = pitch; a[9] = roll; if (y < this.low) this.low = y; if (y > this.high) this.high = y; };
  /** Closes square c: what was put since begin() replaces what stood there. */
  end(c) {
    let C = this.chunks[c]; if (!C) { if (!this.fill) return; C = this.chunks[c] = { cx: (c % this.nc + .5) * PATCH, cz: ((c / this.nc | 0) + .5) * PATCH, y: 0, r: PATCH * .72, n: 0, pages: [], kind: new Int16Array(0), d: 0 }; this.full.push(C); }
    const n = this.fill, B = this.buf, need = Math.ceil(n / PAGE); while (C.pages.length > need) this.pages.push(C.pages.pop()); while (C.pages.length < need) C.pages.push(this.page()); if (C.kind.length < n) C.kind = new Int16Array(Math.ceil(n * 1.3)); C.n = n; C.y = n ? (this.low + this.high) / 2 : 0; C.r = Math.hypot(PATCH * .72, n ? (this.high - this.low) / 2 + .5 : 0);
    // things worth drawing from far come first: the walk over a distant square can stop early
    for (let i = 1; i < n; i++) { const o = B[i]; let j = i - 1; while (j >= 0 && B[j].k.far < o.k.far) { B[j + 1] = B[j]; j--; } B[j + 1] = o; }
    const T = this.mesh._matricesTexture, K = this.mesh._colorsTexture, D = T.image.data, F = K.image.data;
    for (let i = 0; i < n; i++) {
      const { k, a } = B[i], id = C.pages[i / PAGE | 0] * PAGE + i % PAGE, o = id * 16, s = a[4], cy = Math.cos(a[3]), sy = Math.sin(a[3]), cx = Math.cos(a[8]), sx = Math.sin(a[8]), cz = Math.cos(a[9]), sz = Math.sin(a[9]); C.kind[i] = k.id;
      D[o] = (cy * cz + sy * sx * sz) * s; D[o + 1] = cx * sz * s; D[o + 2] = (-sy * cz + cy * sx * sz) * s; D[o + 3] = 0; D[o + 4] = (-cy * sz + sy * sx * cz) * s; D[o + 5] = cx * cz * s; D[o + 6] = (sy * sz + cy * sx * cz) * s; D[o + 7] = 0; D[o + 8] = sy * cx * s; D[o + 9] = -sx * s; D[o + 10] = cy * cx * s; D[o + 11] = 0; D[o + 12] = a[0]; D[o + 13] = a[1]; D[o + 14] = a[2]; D[o + 15] = 1;
      const q = id * 4; if (k.params || k.by === MOVE_BY.SIGNAL) { F[q] = a[5]; F[q + 1] = a[6]; F[q + 2] = a[7]; } else { const t = a[5]; F[q] = (t >> 16 & 255) / 255; F[q + 1] = (t >> 8 & 255) / 255; F[q + 2] = (t & 255) / 255; } F[q + 3] = k.code;
    }
    for (const p of C.pages) { if (!T.userData.whole) T.addUpdateRange(p * PAGE * 16, PAGE * 16); if (!K.userData.whole) K.addUpdateRange(p * PAGE * 4, PAGE * 4); } if (n) { T.needsUpdate = true; K.needsUpdate = true; }
  }
  /** Where the eye is: the distance at which things fade is measured from it, in the shadow pass too. */
  eye(cam) { const e = cam.matrixWorld.elements; this.ex = e[12]; this.ey = e[13]; this.ez = e[14]; }
  draw(cam, geometry, shadow) {
    const M = this.mesh; if (!geometry.index) { M._multiDrawCount = 0; return; } planes(_m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).elements); const P = _pl, V = this.list, reach = this.own.uReach.value, cut = shadow ? this.shadows : 1e9, part = shadow ? 0 : this.part; let m = 0; /* squares in V: the list itself is never emptied, that would throw its memory away in every frame */
    for (const C of this.full) { if (!C.n) continue; const dx = C.cx - this.ex, dy = C.y - this.ey, dz = C.cz - this.ez, d = Math.sqrt(dx * dx + dy * dy + dz * dz) - C.r; if (d > cut || d > this.kindList[C.kind[0]].far * reach) continue; let out = false; for (let k = 0; k < 24; k += 4) if (P[k] * C.cx + P[k + 1] * C.y + P[k + 2] * C.cz + P[k + 3] < -C.r - .5) { out = true; break; } if (out) continue; C.d = d; let i = m++; while (i > 0 && V[i - 1].d > d) { V[i] = V[i - 1]; i--; } V[i] = C; }
    const info = M._geometryInfo, bytes = geometry.index.array.BYTES_PER_ELEMENT, S = M._multiDrawStarts, N = M._multiDrawCounts, I = M._indirectTexture.image.data, kl = this.kindList; let n = 0, tris = 0;
    const D = M._matricesTexture.image.data, ex = this.ex, ey = this.ey, ez = this.ez, near = this.near * this.near;
    for (let c = 0; c < m; c++) {
      const C = V[c], K = C.kind; for (let i = 0; i < C.n; i++) {
        const k = kl[K[i]], far = k.far * reach; if (far < C.d) break; if (shadow && !k.shadow || part && (part === 2) !== k.moves) continue; const id = C.pages[i / PAGE | 0] * PAGE + i % PAGE, o = id * 16 + 12, x = D[o], y = D[o + 1], z = D[o + 2], dx = x - ex, dy = y - ey, dz = z - ez, d = dx * dx + dy * dy + dz * dz; if (d > far * far || d > cut * cut) continue;
        let out = false; for (let q = 0; q < 24; q += 4) if (P[q] * x + P[q + 1] * y + P[q + 2] * z + P[q + 3] < -k.size) { out = true; break; } if (out) continue;
        const g = info[k.g[d < near && !shadow ? 0 : 1]]; S[n] = g.start * bytes; N[n] = g.count; tris += g.count; I[n] = id; n++;
      }
    }
    M._indirectTexture.needsUpdate = true; M._multiDrawCount = n; M._visibilityChanged = false; if (!shadow) { this.shown = part === 2 ? this.shown + n : n; this.triangles = tris / 3 + (part === 2 ? this.triangles : 0); }
  }
  /** Things standing in the town, all squares together. */
  get total() { let t = 0; for (const c of this.full) t += c.n; return t; }
  dispose() { this.mesh.removeFromParent(); this.mesh.dispose(); this.mat.dispose(); this.kinds.clear(); }
}

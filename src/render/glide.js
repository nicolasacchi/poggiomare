// A camera on its way: the town that stands still is drawn a part per frame (houses in two goes, then trees and street furniture, then the ground, then streets and sky), for the place
// where the camera is about to be and a little wider than the screen. What is on show is the last picture that was finished, carried over pixel by pixel to where the camera really is: each pixel knows how deep it lies, so roofs and streets shift by their own
// measure. A picture is never more than a few frames old, so what a house hid when it was drawn is hardly ever missed. Cars, water and smoke are drawn as always, on top.
import { WebGLRenderTarget, DepthTexture, UnsignedIntType, NearestFilter, LinearFilter, SRGBColorSpace, RGBAFormat, UnsignedByteType, BufferGeometry, BufferAttribute, Mesh, ShaderMaterial, AlwaysDepth, NoBlending, PerspectiveCamera, Matrix4, Vector3 } from 'three';
import { LIVE } from './panes.js';

export const GLIDE = 4;
/** The parts of a picture, in the order they are drawn: what hides most comes first. Every part has a layer of its own, so that each thing is handed to the card once per picture. */
const PART = { buildings: 0, terrain: 3, sky_back: 4, sky_base: 4 }, FIRST = 8; export const PARTS = 5; // 0 and 1: the nearer houses, then the others
export const partOf = o => o.material?.transparent ? 4 : PART[o.name] ?? PART[o.parent?.name] ?? 2;
/** Gives every thing that stands still (layer 0) the layer of its part. */
export function sort(scene) { const one = o => { if (o.layers.mask & 1 && (o.isMesh || o.isPoints)) { const p = partOf(o); o.layers.enable(FIRST + p); if (!p) o.layers.enable(FIRST + 1); } for (const c of o.children) one(c); }; one(scene); }
const MOST = 1.45, SPOTS = [[-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]];
const _a = new Vector3(), _b = new Vector3(), _m = new Matrix4(), _n = new Matrix4(), _p = new Matrix4();

/** How far the edge of what `cam` sees lies from the middle of the picture drawn by `eye`: up to 1 it is on the picture. Looked up on the ground and at the height of the roofs near the edge. */
export function reach(eye, cam, low, high) {
  _m.multiplyMatrices(eye.projectionMatrix, eye.matrixWorldInverse); let far = 0; const o = cam.position;
  for (const [x, y] of SPOTS) { _a.set(x, y, .5).unproject(cam).sub(o).normalize(); for (const h of [low, high]) { const t = _a.y < -.02 ? Math.max(cam.near, (h - o.y) / _a.y) : cam.far; _b.copy(_a).multiplyScalar(Math.min(t, cam.far)).add(o).applyMatrix4(_m); far = Math.max(far, Math.abs(_b.x), Math.abs(_b.y)); } }
  return far;
}

/** How far a roof `tall` tiles high strays, in heights of the screen, when the picture of `eye` is laid over what `cam` sees with only the ground in place. The search in the shader bridges little; beyond that whole towers would be lost. */
export function stray(eye, cam, ground, tall) {
  _m.multiplyMatrices(eye.projectionMatrix, eye.matrixWorldInverse); let far = 0; const o = cam.position;
  for (const [x, y] of [[0, 0], [-.8, -.8], [.8, -.8], [.8, .6], [-.8, .6]]) { _a.set(x, y, .5).unproject(cam).sub(o).normalize(); if (_a.y > -.05) continue; const at = h => _b.copy(_a).multiplyScalar((h - o.y) / _a.y).add(o).applyMatrix4(_m), p = at(ground), u = p.x, v = p.y; at(Math.min(ground + tall, o.y - cam.near)); far = Math.max(far, Math.hypot((_b.x - u) * cam.aspect, _b.y - v) / 2); }
  return far;
}

/** The most it may be: less than a tower is wide, or the search steps over it, and never much on the screen. */
export const leash = rig => Math.min(.03, .7 / (2 * rig.dist * Math.tan(rig.cam.fov * Math.PI / 360)));

/** Which part of which picture is due. No three.js in here, so that it can be tested alone. */
export class Turn {
  constructor(k = PARTS) { this.k = k; this.drop(); }
  drop() { this.on = false; this.i = this.k; }
  /** One frame. go: may a carried picture be shown at all; moving: has the camera moved since the last frame; covers: does the picture on show still fill the screen?
   * Returns null (draw as always), 'hold' (show what there is), 'seed' (a whole picture at once), 'start' (first part of a new picture) or 'go' (one more part). */
  next(go, moving, covers) {
    if (!go) { this.drop(); return null; } if (!moving) { if (this.on && !covers) this.drop(); this.i = this.k; return this.on ? 'hold' : null; }
    if (!this.on || !covers) { this.on = true; this.i = this.k; return 'seed'; } if (this.i >= this.k) { this.i = 0; return 'start'; } return 'go';
  }
  /** A part is drawn; true when it was the last one. */
  done() { return ++this.i >= this.k; }
}

export class Glide {
  constructor(renderer, scene, U, sky) {
    this.r = renderer; this.scene = scene; this.U = U; this.sky = sky; this.turn = new Turn(); this.front = 0; this.w = this.h = 0; this.sets = null; this.eyes = [new PerspectiveCamera(), new PerspectiveCamera()]; this.test = new PerspectiveCamera(); this.time = 0; this.made = 0; this.works = true;
    const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    this.quad = new Mesh(g, new ShaderMaterial({ depthFunc: AlwaysDepth, blending: NoBlending, uniforms: { tC: { value: null }, tD: { value: null }, uM: { value: new Matrix4() }, uB: { value: new Matrix4() }, uG: { value: new Vector3() }, uJ: { value: [1, 0, 0, 1] }, uR: { value: [1, 1] }, uE: { value: .001 } },
      vertexShader: 'varying vec2 v; void main(){ v=position.xy; gl_Position=vec4(position.xy,0.,1.); }',
      // from the ground under the pixel (uG: its depth) to the place in the kept picture that lands here: three corrections with the depth found there
      fragmentShader: /* glsl */`varying vec2 v; uniform sampler2D tC; uniform highp sampler2D tD; uniform mat4 uM,uB; uniform vec3 uG; uniform vec4 uJ; uniform vec2 uR; uniform float uE;
      vec2 err(vec2 s,float d){ vec4 c=uM*vec4(s,d*2.-1.,1.); return v-c.xy/c.w; }
      float at(vec2 s){ return textureLod(tD,s*.5+.5,0.).r; }
      vec2 fix(vec2 e){ return vec2(uJ.x*e.x+uJ.z*e.y,uJ.y*e.x+uJ.w*e.y); }
      void main(){
        vec4 q=uB*vec4(v,dot(uG,vec3(v,1.)),1.); vec2 s=q.xy/q.w, s0=s, e, a; float d=0., d0=0.;
        for(int k=0;k<4;k++){ d0=d; d=at(s); e=err(s,d); a=abs(e)*uR; if(a.x+a.y<.3) break; if(k==3){ if(d<d0&&a.x+a.y>2.4) s=s0; break; } s0=s; s+=fix(e); } // at an edge that hid something else a moment ago the search goes to and fro: the farther place fills the gap
        vec2 t=(s*.5+.5)*uR-.5, f=fract(t); ivec2 i=ivec2(floor(t)), hi=ivec2(uR)-1; 
        float m=texelFetch(tD,clamp(i,ivec2(0),hi),0).r,b=texelFetch(tD,clamp(i+ivec2(1,0),ivec2(0),hi),0).r,c=texelFetch(tD,clamp(i+ivec2(0,1),ivec2(0),hi),0).r,g=texelFetch(tD,clamp(i+ivec2(1,1),ivec2(0),hi),0).r;
        float lo=min(min(m,b),min(c,g)), up=max(max(m,b),max(c,g)); d=up-lo<uE?mix(mix(m,b,f.x),mix(c,g,f.x),f.y):f.y<.5?(f.x<.5?m:b):(f.x<.5?c:g); // depth is straight on every flat face: in between it can be drawn exactly
        vec4 o=uM*vec4(s,d*2.-1.,1.); gl_FragDepth=clamp(o.z/o.w*.5+.5,0.,1.); gl_FragColor=vec4(textureLod(tC,s*.5+.5,0.).rgb,1.); }` }));
    this.quad.frustumCulled = false; this.quad.matrixAutoUpdate = false; this.quad.renderOrder = -1000; this.quad.layers.set(GLIDE); this.quad.name = 'glide'; scene.add(this.quad);
  }
  get on() { return this.turn.on; }
  drop() { this.turn.drop(); }
  free() { if (this.sets) for (const t of this.sets) { t.depthTexture.dispose(); t.dispose(); } this.sets = null; }
  make() {
    this.sets = [0, 1].map(() => { const t = new WebGLRenderTarget(this.w, this.h, { format: RGBAFormat, type: UnsignedByteType, minFilter: LinearFilter, magFilter: LinearFilter, generateMipmaps: false, depthTexture: new DepthTexture(this.w, this.h, UnsignedIntType) }); t.depthTexture.minFilter = t.depthTexture.magFilter = NearestFilter; t.texture.internalFormat = 'RGBA8'; t.texture.colorSpace = SRGBColorSpace; t.isXRRenderTarget = true; /* see panes.js */ return t; });
  }
  /** Puts the eye of the next picture where the camera will be in the middle of its time on show, from a to b ms from now, wide enough for the whole way there. */
  plan(rig, a, b) {
    const eye = this.eyes[this.front ^ 1], T = this.test, low = -1.7, high = rig.ty + Math.min(6, rig.dist * .12); rig.place(eye, rig.ahead((a + b) / 2, .9)); if (a <= 0 && stray(eye, rig.cam, rig.ty, 4) > leash(rig) / 2) rig.place(eye, rig.ahead(0)); /* in a wild swing this very frame counts most */ let m = 1; const see = c => { m = Math.max(m, reach(eye, c, low, high)); };
    if (a <= 0) see(rig.cam); for (const t of [a, b]) for (const g of [.7, 1.1]) { rig.place(T, rig.ahead(t, g)); see(T); }
    this.wide = Math.min(MOST, 1 + (m - 1) * 1.08 + .018); eye.fov = 2 * Math.atan(Math.tan(rig.cam.fov * Math.PI / 360) * this.wide) * 180 / Math.PI; eye.updateProjectionMatrix(); return eye;
  }
  /** Decides what this frame does. Returns null, 'hold', 'seed', 'start' or 'go'; with 'seed' and 'start' this.eye is the camera the town has to be laid out for. */
  begin(rig, { go, moving, ms }) {
    const k = this.turn.k;
    const c = this.r.domElement; if (c.width !== this.w || c.height !== this.h) { this.w = c.width; this.h = c.height; this.drop(); this.free(); }
    const low = -1.7, high = rig.ty + Math.min(6, rig.dist * .12), E = this.eyes[this.front], covers = this.on && reach(E, rig.cam, low, high) <= 1.006 && stray(E, rig.cam, rig.ty, 4) < leash(rig), s = this.state = this.turn.next(go && this.works, moving, covers), f = Math.min(60, Math.max(8, ms));
    if (s === 'seed') this.eye = this.plan(rig, 0, k * f); else if (s === 'start') this.eye = this.plan(rig, (k - 1) * f, (2 * k - 1) * f); return s;
  }
  /** This frame has enough to do with the shadows: the new picture begins with the next one. */
  wait() { this.turn.i = this.turn.k; this.state = 'hold'; }
  /** Draws one frame after begin(); the caller has laid the town out for this.eye when a picture begins. part: see Panes. */
  frame(cam, part) {
    if (!this.sets) this.make(); const s = this.state, i = this.turn.i; if (s === 'seed') { this.piece(-1, part); this.flip(); } else if (s === 'start' || s === 'go') { this.piece(i, part); if (this.turn.done()) this.flip(); }
    cam.layers.set(LIVE); this.join(cam); part(2); this.r.render(this.scene, cam); cam.layers.set(0); cam.layers.enable(LIVE); part(0);
  }
  /** The picture on show, as the ground of what `cam` is about to draw. */
  join(cam) { this.aim(cam); cam.layers.enable(GLIDE); }
  flip() { this.front ^= 1; this.made++; const t = this.sets[this.front], u = this.quad.material.uniforms; u.tC.value = t.texture; u.tD.value = t.depthTexture; }
  /** Part i of the picture for this.eye; -1: all of it. */
  piece(i, part) {
    const r = this.r, t = this.sets[this.front ^ 1], e = this.eye, T = this.U.uTime, now = T.value, B = this.sky?.back.material.uniforms, ip = B?.uIP.value, cw = B?.uCW.value; if (i < 1) { this.time = now; sort(this.scene); } T.value = this.time; if (B) { B.uIP.value = e.projectionMatrixInverse; B.uCW.value = e.matrixWorld; }
    e.layers.set(i < 0 ? 0 : FIRST + i); r.autoClear = i < 1; part(1, e, i); r.setRenderTarget(t);
    try { r.render(this.scene, e); } finally { r.setRenderTarget(null); r.autoClear = true; T.value = now; if (B) { B.uIP.value = ip; B.uCW.value = cw; } }
    if (this.checked) return; this.checked = true; const gl = r.getContext(); gl.bindFramebuffer(gl.FRAMEBUFFER, r.properties.get(t).__webglFramebuffer); this.works = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE; r.resetState();
  }
  /** How the picture on show gets from its eye to the camera. */
  aim(cam) {
    const e = this.eyes[this.front], u = this.quad.material.uniforms, V = _p.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); u.uM.value.multiplyMatrices(V, _n.multiplyMatrices(e.projectionMatrix, e.matrixWorldInverse).invert()); u.uB.value.copy(u.uM.value).invert();
    // the ground at the height the camera looks at, as depth over the screen: z = x·X + y·Y + z
    const i = _n.copy(V).invert().elements, y = this.ground, p = [0, 1, 2, 3].map(k => i[k * 4 + 1] - y * i[k * 4 + 3]); u.uG.value.set(-p[0] / p[2], -p[1] / p[2], -p[3] / p[2]);
    const B = u.uB.value.elements, G = u.uG.value, to = (X, Y) => { const Z = G.x * X + G.y * Y + G.z, w = B[3] * X + B[7] * Y + B[11] * Z + B[15]; return [(B[0] * X + B[4] * Y + B[8] * Z + B[12]) / w, (B[1] * X + B[5] * Y + B[9] * Z + B[13]) / w]; }, o = to(0, 0), a = to(.01, 0), b = to(0, .01);
    u.uJ.value = [(a[0] - o[0]) * 100, (a[1] - o[1]) * 100, (b[0] - o[0]) * 100, (b[1] - o[1]) * 100]; u.uR.value = [this.w, this.h]; u.uE.value = 8 * Math.abs(G.y) / this.h;
  }
  dispose() { this.free(); this.quad.geometry.dispose(); this.quad.material.dispose(); this.quad.removeFromParent(); }
}

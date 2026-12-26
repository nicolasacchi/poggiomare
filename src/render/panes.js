// While the camera stands still most of the picture does not change: ground, streets, houses and trees are kept as a picture (colour and depth) and only
// water, traffic, smoke and whatever else moves is drawn every frame on top of it. The kept picture is drawn again all the time, one horizontal strip
// per frame, behind the one on show: leaves sway, the sun walks and houses grow, but no frame has to pay for a whole town. A new picture does not jump into place, it fades in over the old one. For a moving camera see glide.js.
import { WebGLRenderTarget, DepthTexture, UnsignedIntType, NearestFilter, SRGBColorSpace, RGBAFormat, UnsignedByteType, BufferGeometry, BufferAttribute, Mesh, ShaderMaterial, AlwaysDepth, CustomBlending, AddEquation, SrcAlphaFactor, OneMinusSrcAlphaFactor, ZeroFactor, OneFactor } from 'three';

/** Layers: 0 stands still, LIVE moves, PANE is the kept picture itself. (1 is used while loading: not shown yet.) */
export const LIVE = 2, PANE = 3;
export const live = o => { o.layers.set(LIVE); return o; };
/** Heights of the strips of a picture, bottom first: whole pixels that add up. */
export function strips(h, k) { const out = []; for (let i = 0, y = 0; i < k; i++) { const e = Math.round(h * (i + 1) / k); out.push([y, e - y]); y = e; } return out; }

/** When may the kept picture be shown, and which strip is due? No three.js in here, so that it can be tested alone. */
export class Rota {
  constructor(k = 6) { this.set(k); }
  set(k) { this.k = k; this.drop(); }
  /** What is kept no longer tells the truth. */
  drop() { this.i = 0; this.on = false; this.next = this.soon = this.since = this.fade = 0; this.calm = 0; }
  get busy() { return this.i > 0; }
  /** Called once per frame. steady: nothing that the picture shows has jumped since the last frame. Returns the strip to draw now, or -1. */
  due(now, steady, eager) { if (!steady) { this.drop(); return -1; } if (++this.calm < 3 || this.i === 0 && this.on && now < (eager ? this.soon : this.next)) return -1; return this.i; }
  /** The strip is drawn; true when the whole set can go on show. gap: rest before the next round, in ms; at most 160 when something in the kept picture has changed. The old set stays whole until the new one has faded in. */
  done(now, gap) { if (++this.i < this.k) return false; this.i = 0; this.on = true; this.since = now; this.next = now + gap; this.soon = now + Math.min(gap, 160); this.fade = gap < 60 ? 0 : Math.min(gap, 160); return true; }
  /** How much of the new picture shows, 0 to 1. A new round draws over the old one, so by then the fading is over. */
  shows(now) { return this.fade && !this.i ? Math.min(1, (now - this.since) / this.fade) : 1; }
}

export class Panes {
  constructor(renderer, scene, U) {
    this.r = renderer; this.scene = scene; this.U = U; this.rota = new Rota(); this.w = this.h = 0; this.samples = 0; this.sets = [[], []]; this.front = 0; this.quads = [[], []]; this.old = false; this.made = 0; this.last = new Float64Array(20); this.time = 0; this.works = true; this.checked = false;
  }
  get on() { return this.rota.on; } get busy() { return this.rota.busy; }
  drop() { this.rota.drop(); }
  /** k strips; samples: smooth edges, which the kept picture can afford even where a moving one cannot. */
  setup(k, samples) { if (k === this.rota.k && samples === this.samples) return; this.samples = samples; this.rota.set(k); this.free(); }
  size() { const c = this.r.domElement; if (c.width !== this.w || c.height !== this.h) { this.w = c.width; this.h = c.height; this.rota.drop(); this.free(); } }
  free() { for (const s of this.sets) { for (const t of s) { t.depthTexture.dispose(); t.dispose(); } s.length = 0; } for (const l of this.quads) { for (const q of l) { q.removeFromParent(); q.geometry.dispose(); q.material.dispose(); } l.length = 0; } this.old = false; }
  make() {
    this.strips = strips(this.h, this.rota.k); for (const s of this.sets) for (const [, h] of this.strips) {
      const t = new WebGLRenderTarget(this.w, h, { samples: this.samples, format: RGBAFormat, type: UnsignedByteType, minFilter: NearestFilter, magFilter: NearestFilter, generateMipmaps: false, depthTexture: new DepthTexture(this.w, h, UnsignedIntType) });
      t.texture.internalFormat = 'RGBA8'; t.texture.colorSpace = SRGBColorSpace; t.isXRRenderTarget = true; /* the same programs as for the screen: tones and colours are finished in the material */ s.push(t);
    }
    this.sets.forEach((set, j) => this.strips.forEach(([y, h], i) => {
      const a = y / this.h * 2 - 1, b = (y + h) / this.h * 2 - 1, g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array([-1, a, 0, 1, a, 0, 1, b, 0, -1, b, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
      const q = new Mesh(g, new ShaderMaterial({ depthFunc: AlwaysDepth, blending: CustomBlending, blendEquation: AddEquation, blendSrc: SrcAlphaFactor, blendDst: OneMinusSrcAlphaFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor /* the canvas stays opaque */, uniforms: { tC: { value: set[i].texture }, tD: { value: set[i].depthTexture }, uY: { value: y }, uA: { value: 1 }, uNear: { value: 0 } }, vertexShader: 'void main(){ gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: 'uniform sampler2D tC; uniform highp sampler2D tD; uniform float uY,uA,uNear; void main(){ ivec2 p=ivec2(gl_FragCoord.xy-vec2(0.,uY)); gl_FragColor=vec4(texelFetch(tC,p,0).rgb,uA); float d=texelFetch(tD,p,0).r; if(uA<1.) d+=min(fwidth(d)+3e-7,.05*(1.-d)*(1.-d)/uNear); gl_FragDepth=d; }' /* A house that has just been finished is in the new picture and drawn as well until that one has faded in: at the very same depth, so the picture has to give way by a hair, or its roofs would show the lawn of the old one. */ }));
      q.frustumCulled = false; q.matrixAutoUpdate = false; q.layers.set(PANE); q.name = 'pane'; this.scene.add(q); this.quads[j][i] = q;
    }));
  }
  /** Has the eye moved since the last frame? */
  moved(cam) { const L = this.last, e = cam.matrixWorld.elements, p = cam.projectionMatrix.elements; let m = false; for (let i = 0; i < 16; i++) if (L[i] !== e[i]) { L[i] = e[i]; m = true; } for (const [i, k] of [[16, 0], [17, 5], [18, 10], [19, 14]]) if (L[i] !== p[k]) { L[i] = p[k]; m = true; } return m; }
  /** Draws the strip that is due, if one is. steady: see Rota; eye: has the camera moved; eager: something in the kept picture has changed; part: gets told which part of the town a pass is about. */
  round(cam, { steady, eye, eager, gap, part }) {
    const R = this.rota, now = performance.now(); this.size(); const k = R.due(now, this.works && steady && !eye, eager);
    if (k >= 0) { if (!this.sets[0].length) this.make(); this.strip(cam, k, part); const had = R.on; if (R.done(now, gap)) { this.front ^= 1; this.old = had; this.made++; } }
  }
  /** Is the picture on show still fading in? */
  get fading() { return this.on && this.rota.shows(performance.now()) < 1; }
  /** Draws the frame: what moves on top of what was kept, or all of it when nothing is. under: a carried picture (glide.js) that the first kept one fades in over. */
  show(cam, part, under) {
    const r = this.r; if (this.on) {
      const a = this.old || under ? this.rota.shows(performance.now()) : 1; this.quads.forEach((l, j) => { for (const q of l) { const f = j === this.front; q.visible = f || a < 1 && this.old; q.renderOrder = f ? -999 : -1000; q.material.uniforms.uA.value = f ? a : 1; q.material.uniforms.uNear.value = cam.near; } });
      cam.layers.set(LIVE); cam.layers.enable(PANE); if (under && !this.old && a < 1) under.join(cam); part(2);
    } else { cam.layers.set(0); cam.layers.enable(LIVE); part(0); }
    r.render(this.scene, cam); cam.layers.set(0); cam.layers.enable(LIVE); part(0);
  }
  strip(cam, k, part) {
    const r = this.r, [y, h] = this.strips[k], a = cam.aspect, t = this.sets[this.front ^ 1][k], T = this.U.uTime, now = T.value; if (k === 0) this.time = now; T.value = this.time; cam.layers.set(0); cam.setViewOffset(a * this.h, this.h, 0, this.h - y - h, a * this.h, h); cam.aspect = a; part(1); r.setRenderTarget(t);
    try { r.render(this.scene, cam); } finally { r.setRenderTarget(null); cam.clearViewOffset(); cam.aspect = a; cam.updateProjectionMatrix(); T.value = now; }
    if (!this.checked) { this.checked = true; const gl = r.getContext(), p = r.properties.get(t); gl.bindFramebuffer(gl.FRAMEBUFFER, p.__webglFramebuffer); this.works = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE; r.resetState(); if (!this.works) this.drop(); }
  }
  dispose() { this.free(); }
}

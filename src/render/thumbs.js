// Off-screen portraits of buildings for the interface.
import { Scene, PerspectiveCamera, DirectionalLight, HemisphereLight, Mesh, WebGLRenderTarget, HalfFloatType, DataUtils, Vector3, Color } from 'three';
import { createUniforms, cityMaterial } from './materials.js';
import { buildModel } from './models.js';
export class Thumbs {
  constructor(renderer) { this.r = renderer; this.cache = new Map(); }
  init() { const U = this.U = createUniforms(); U.uNight.value = 0; U.uCloudAmt.value = 0; U.uDry.value = .2; U.uWind.value = 0; U.uSun.value.set(.5, .75, .6).normalize(); this.scene = new Scene(); const s = new DirectionalLight(0xfff0d4, 3.3); s.position.set(4, 7, 6); this.scene.add(s, new HemisphereLight(0xcfe2f2, 0xb09470, 1.55)); this.mat = cityMaterial(U, 'PLAIN'); this.mesh = new Mesh(buildModel('p_garden', 1, 0, 2, 2), this.mat); this.scene.add(this.mesh); this.cam = new PerspectiveCamera(22, 1, .1, 200); }
  /** Prepares the shader of the portraits ahead of the first one. */
  warm() { if (!this.scene) this.init(); return this.r.compileAsync(this.scene, this.cam); }
  get(type, { size = 160, level = 3, variant = 1, era = 2, lod = 0 } = {}) {
    const key = [type, size, level, variant, era, lod].join(); if (this.cache.has(key)) return this.cache.get(key); if (!this.scene) this.init(); const r = this.r, g = buildModel(type, level, variant, era, lod, true), P = g.attributes.position; for (let i = 0; i < P.count; i++) if (P.getY(i) < -.12) P.setY(i, -.12); g.computeBoundingBox(); const bb = g.boundingBox; this.mesh.geometry = g; const c = bb.getCenter(new Vector3()); c.y = (bb.min.y + bb.max.y) / 2; const dx = bb.max.x - bb.min.x, dy = bb.max.y - bb.min.y, dz = bb.max.z - bb.min.z, el = .56, wd = (dx + dz) * .7071, ht = dy * Math.cos(el) + wd * Math.sin(el), R = Math.max(wd, ht) * .53 / Math.tan(11 * Math.PI / 180) + wd * .35; this.cam.position.set(c.x + Math.sin(.72) * Math.cos(el) * R, c.y + Math.sin(el) * R, c.z + Math.cos(.72) * Math.cos(el) * R); this.cam.lookAt(c);
    const rt = new WebGLRenderTarget(size, size, { type: HalfFloatType, samples: 4 }), old = r.getRenderTarget(), cc = r.getClearColor(new Color()), ca = r.getClearAlpha(), sh = r.shadowMap.enabled, au = r.shadowMap.autoUpdate; const px = new Uint16Array(size * size * 4);
    try { r.shadowMap.autoUpdate = false; r.setRenderTarget(rt); r.setClearColor(0, 0); r.clear(); r.render(this.scene, this.cam); r.readRenderTargetPixels(rt, 0, 0, size, size, px); } finally { r.setRenderTarget(old); r.setClearColor(cc, ca); r.shadowMap.enabled = sh; r.shadowMap.autoUpdate = au; rt.dispose(); this.mesh.geometry = g; }
    const cv = document.createElement('canvas'); cv.width = cv.height = size; const x = cv.getContext('2d'), im = x.createImageData(size, size), H = DataUtils.fromHalfFloat, tone = v => { v = Math.max(0, v); v = v < .76 ? v : 1 - .24 * Math.exp(-(v - .76) / .24); return 255 * (v <= .0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - .055); };
    for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) { const s = ((size - 1 - j) * size + i) * 4, d = (j * size + i) * 4, a = H(px[s + 3]); if (a <= 0) continue; for (let k = 0; k < 3; k++) im.data[d + k] = tone(H(px[s + k]) / a); im.data[d + 3] = Math.min(255, a * 255); } x.putImageData(im, 0, 0); g.dispose(); const u = cv.toDataURL('image/png'); this.cache.set(key, u); return u;
  }
  dispose() { this.cache.clear(); this.mat?.dispose(); this.U?.tNoise.value.dispose(); this.U?.tPat.value.dispose(); }
}

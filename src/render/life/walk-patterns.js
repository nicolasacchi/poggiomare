// D - Scendere in strada: puts the close drawings of walk-paint.js in the place of the usual ones while somebody walks, and takes them away again.
import { DataArrayTexture, RGBAFormat, UnsignedByteType, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping } from 'three';
import { rng } from '../builder.js';
import { LAYERS, paint } from './walk-paint.js';

const shades = () => { const r = rng(41); return Array.from({ length: 64 }, () => r()); };
let kept = null; // the last ones: coming down a second time costs nothing
export class Patterns {
  constructor(view, res) {
    this.v = view; this.res = res; this.was = this.tex = this.it = this.data = null; if (kept?.res === res) { this.data = kept.data; return; }
    try { const w = this.job = new Worker(new URL('./walk-painter.js', import.meta.url), { type: 'module' }); w.onmessage = e => { this.data = e.data; this.stop(); }; w.onerror = e => { e.preventDefault?.(); this.stop(); this.byHand(); }; w.postMessage({ res, T: shades() }); } catch { this.byHand(); }
  }
  byHand() { this.res = 256; const out = new Uint8Array(LAYERS * this.res * this.res * 4), T = shades(), it = paint(this.res, out, T); this.it = it; this.out = out; }
  stop() { this.job?.terminate(); this.job = null; }
  /** True when there is nothing more to do now. */
  pump(ms) { if (this.tex) return true; if (this.it) { const t0 = performance.now(); do if (this.it.next().done) { this.it = null; this.data = this.out; break; } while (performance.now() - t0 < ms); } if (this.data) this.show(); return !this.it; }
  show() { kept = { res: this.res, data: this.data }; const t = this.tex = new DataArrayTexture(this.data, this.res, this.res, LAYERS); t.format = RGBAFormat; t.type = UnsignedByteType; t.magFilter = LinearFilter; t.minFilter = LinearMipmapLinearFilter; t.wrapS = t.wrapT = RepeatWrapping; t.generateMipmaps = true; t.anisotropy = this.res > 256 ? 8 : 4; t.needsUpdate = true; this.was = this.v.U.tPat.value; this.v.U.tPat.value = t; }
  dispose() { this.stop(); if (this.was && this.v.U?.tPat.value === this.tex) this.v.U.tPat.value = this.was; this.tex?.dispose(); this.tex = this.data = this.it = this.out = null; }
}

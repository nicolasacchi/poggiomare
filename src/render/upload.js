// The graphics card keeps the shapes, the page does not have to keep them a second time. A finished shape is sent as soon as it is made, a few per frame,
// whether the camera looks there or not, and then its arrays are let go. When the card forgets everything, the shapes are made again from the world.
import { Scene, Mesh, MeshBasicMaterial, OrthographicCamera, WebGLRenderTarget } from 'three';
import { blankGeometry } from './builder.js';

/** Lets go of the arrays of a shape once the card has them. Its bounds must be known already. */
export function forget(g) { const f = function () { this.array = null; }; for (const k in g.attributes) g.attributes[k].onUpload(f); g.index?.onUpload(f); g.userData.sent = true; return g; }
const size = g => { let s = g.index?.array?.byteLength || 0; for (const k in g.attributes) s += g.attributes[k].array?.byteLength || 0; return s; };
const gone = e => { e.target.userData.gone = true; };
export class Upload {
  constructor(renderer) { this.r = renderer; this.list = []; this.scene = null; }
  add(g) { if (g?.index?.count && !g.userData.sent) { this.list.push(forget(g)); g.addEventListener('dispose', gone); } return g; }
  /** Draws one triangle of every new shape where nobody sees it: that is how three.js sends it. */
  run(max = 12, bytes = 1.5e6) {
    if (!this.list.length) return; const r = this.r; let k = 0, sum = 0; while (k < this.list.length && k < max && sum < bytes) sum += size(this.list[k++]); if (!this.scene) { this.scene = new Scene(); this.scene.matrixWorldAutoUpdate = false; this.mat = new MeshBasicMaterial({ colorWrite: false, depthTest: false, depthWrite: false }); this.cam = new OrthographicCamera(); this.rt = new WebGLRenderTarget(1, 1, { depthBuffer: false }); this.meshes = Array.from({ length: 12 }, () => { const m = new Mesh(blankGeometry(), this.mat); m.frustumCulled = false; m.matrixAutoUpdate = false; return m; }); this.blank = blankGeometry(); }
    const L = this.list.splice(0, k).filter(g => !g.userData.gone), ranges = L.map(g => g.drawRange.count); this.scene.children.length = 0; L.forEach((g, i) => { const m = this.meshes[i]; m.geometry = g; g.drawRange.count = 3; this.scene.add(m); });
    const old = r.getRenderTarget(), auto = r.autoClear; r.autoClear = false; r.setRenderTarget(this.rt); r.render(this.scene, this.cam); r.setRenderTarget(old); r.autoClear = auto; L.forEach((g, i) => { g.drawRange.count = ranges[i]; this.meshes[i].geometry = this.blank; });
  }
  /** The card is a new one: what was sent to the old one is not there to be thrown away. */
  lost() { this.list.length = 0; this.scene = null; }
  drop() { this.list.length = 0; }
  dispose() { this.drop(); if (!this.scene) return; this.mat.dispose(); this.rt.dispose(); this.blank.dispose(); this.scene = null; }
}

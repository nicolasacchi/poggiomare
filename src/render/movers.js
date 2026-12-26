// One BatchedMesh for everything that moves. Slots are pooled per kind.
import { BatchedMesh, Vector4, Color, Matrix4, Sphere } from 'three';
import { cityMaterial } from './materials.js';
import { live } from './panes.js';
import { MOVE, moveGeometry } from './models_move.js';
import { buildModel } from './models.js';

const _v = new Vector4(), _c = new Color(), _m = new Matrix4(), _s = new Sphere(), P = new Float64Array(24);
export class Movers {
  constructor(U, scene) { this.mat = cityMaterial(U, 'MOV'); this.mesh = new BatchedMesh(512, 30000, 50000, this.mat); this.mesh.sortObjects = false; this.mesh.frustumCulled = false; this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.name = 'movers'; this.mesh.renderOrder = -1; scene.add(live(this.mesh)); this.mesh._initColorsTexture(); this.mesh._initializeGeometry(moveGeometry('car')); this.geos = new Map(); this.free = new Map(); this.live = 0; this.kind = []; this.on = []; this.lift = []; this.size = []; this.shape = []; this.mesh._updateDrawParameters = (cam, geo) => this.draw(cam, geo); }
  /** Lists what the camera sees straight into the multi-draw buffers; the stock way makes a few hundred small objects in every frame. */
  draw(cam, geometry) {
    const M = this.mesh; if (!geometry.index) { M._multiDrawCount = 0; return; } const e = _m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).elements; for (let k = 0; k < 6; k++) { const r = k >> 1, s = k & 1 ? 1 : -1, a = e[3] + s * e[r], b = e[7] + s * e[4 + r], c = e[11] + s * e[8 + r], d = e[15] + s * e[12 + r], l = Math.hypot(a, b, c); P[k * 4] = a / l; P[k * 4 + 1] = b / l; P[k * 4 + 2] = c / l; P[k * 4 + 3] = d / l; }
    const A = M._matricesTexture.image.data, info = M._geometryInfo, bytes = geometry.index.array.BYTES_PER_ELEMENT, S = M._multiDrawStarts, C = M._multiDrawCounts, I = M._indirectTexture.image.data; let n = 0;
    for (let id = 0; id < this.on.length; id++) {
      if (!this.on[id]) continue; const o = id * 16, x = A[o + 12], y = A[o + 13], z = A[o + 14], big = Math.max(A[o] * A[o] + A[o + 1] * A[o + 1] + A[o + 2] * A[o + 2], A[o + 4] * A[o + 4] + A[o + 5] * A[o + 5] + A[o + 6] * A[o + 6], A[o + 8] * A[o + 8] + A[o + 9] * A[o + 9] + A[o + 10] * A[o + 10]); if (big < 1e-9) continue;
      const r = -this.size[id] * Math.sqrt(big); let out = false; for (let k = 0; k < 24; k += 4) if (P[k] * x + P[k + 1] * y + P[k + 2] * z + P[k + 3] < r) { out = true; break; } if (out) continue; const g = info[this.shape[id]]; S[n] = g.start * bytes; C[n] = g.count; I[n] = id; n++;
    }
    M._indirectTexture.needsUpdate = true; M._multiDrawCount = n; M._visibilityChanged = false;
  }
  geo(k) {
    let g = this.geos.get(k); if (g !== undefined) return g; const src = MOVE[k] ? moveGeometry(k) : buildModel(k.slice(4), 2, 1, 1, 1), M = this.mesh, nv = src.attributes.position.count, ni = src.index.count;
    if (M._geometryInitialized && (nv > M.unusedVertexCount || ni > M.unusedIndexCount)) M.setGeometrySize(M.geometry.attributes.position.count * 2 + nv, M.geometry.index.count * 2 + ni); g = M.addGeometry(src); src.dispose(); this.geos.set(k, g); return g;
  }
  get(k, tint = 0xffffff) {
    const f = this.free.get(k); let id; if (f && f.length) { id = f.pop(); this.mesh.setVisibleAt(id, true); } else { const g = this.geo(k), M = this.mesh; if (M.instanceCount >= M.maxInstanceCount) M.setInstanceCount(Math.ceil(M.maxInstanceCount * 1.8)); id = M.addInstance(g); this.kind[id] = k; this.shape[id] = g; M.getBoundingSphereAt(g, _s); this.size[id] = _s.center.length() + _s.radius; }
    this.live++; this.on[id] = 1; this.lift[id] = 0; this.tint(id, tint); return id;
  }
  tint(id, c) { _c.setHex(c, ''); this.mesh.setColorAt(id, _v.set((c >> 16 & 255) / 255, (c >> 8 & 255) / 255, (c & 255) / 255, 1)); }
  put(id) { if (id === undefined || id === null || id < 0) return; const k = this.kind[id]; let f = this.free.get(k); if (!f) this.free.set(k, f = []); if (!this.on[id]) return; this.on[id] = 0; f.push(id); this.mesh.setVisibleAt(id, false); this.live--; }
  set(id, x, y, z, yaw = 0, pitch = 0, roll = 0, sx = 1, sy = sx, sz = sx) {
    const t = this.mesh._matricesTexture, a = t.image.data, o = id * 16, cz = Math.cos(roll), s = Math.sin(roll), cx = Math.cos(pitch), n = -Math.sin(pitch), cy = Math.cos(yaw), q = Math.sin(yaw);
    let p = s * n; a[o] = (cz * cy + p * q) * sx; a[o + 1] = s * cx * sx; a[o + 2] = (-cz * q + p * cy) * sx; p = cz * n; a[o + 4] = (-s * cy + p * q) * sy; a[o + 5] = cz * cx * sy; a[o + 6] = (s * q + p * cy) * sy; a[o + 8] = cx * q * sz; a[o + 9] = -n * sz; a[o + 10] = cx * cy * sz; a[o + 12] = x; a[o + 13] = y; a[o + 14] = z; a[o + 15] = 1; t.needsUpdate = true;
  }
  // stretches a y-up model from A to B
  span(id, ax, ay, az, bx, by, bz, w = 1, L = 1) {
    const t = this.mesh._matricesTexture, a = t.image.data, o = id * 16; let y0 = bx - ax, y1 = by - ay, y2 = bz - az; const l = Math.hypot(y0, y1, y2) || 1, s = l / L; let x0 = y1, x1 = -y0, x2 = 0; const m = Math.hypot(x0, x1) || 1; x0 /= m; x1 /= m; y0 /= l; y1 /= l; y2 /= l; const z0 = x1 * y2 - x2 * y1, z1 = x2 * y0 - x0 * y2, z2 = x0 * y1 - x1 * y0;
    a[o] = x0 * w; a[o + 1] = x1 * w; a[o + 2] = x2 * w; a[o + 4] = y0 * s; a[o + 5] = y1 * s; a[o + 6] = y2 * s; a[o + 8] = z0 * w; a[o + 9] = z1 * w; a[o + 10] = z2 * w; a[o + 12] = ax; a[o + 13] = ay; a[o + 14] = az; a[o + 15] = 1; t.needsUpdate = true;
  }
  dispose() { this.mesh.removeFromParent(); this.mesh.dispose(); this.mat.dispose(); }
}

// D - Scendere in strada: whoever is near the walker is drawn from close up. People and vehicles of the town live in two shared meshes (movers.js, modern/details.js); while somebody walks, the shapes of walk-shapes.js
// are added to the same meshes and take the place of the simple ones for whatever is within a few tiles. So nothing is drawn twice, colours stay, and leaving puts everything back as it was.
import { MODERN_MOVE } from '../modern/vehicles.js';
import { MOVE } from '../models_move.js';
import { CLOSE, folk, persons, shape } from './walk-shapes.js';

/** Adds shapes to a BatchedMesh and takes them away again, leaving the room it had. */
class Guests {
  constructor(mesh) { this.M = mesh; const a = mesh.geometry.attributes.position; this.room = [a.count, mesh.geometry.index.count]; this.ids = []; }
  add(make) { const M = this.M, g = shape(make), nv = g.attributes.position.count, ni = g.index.count; if (nv > M.unusedVertexCount || ni > M.unusedIndexCount) M.setGeometrySize(Math.ceil(M.geometry.attributes.position.count + Math.max(nv, 60000)), Math.ceil(M.geometry.index.count + Math.max(ni, 110000))); const id = M.addGeometry(g); g.dispose(); this.ids.push(id); return id; }
  leave() { const M = this.M; for (const id of this.ids) M.deleteGeometry(id); this.ids = []; M.optimize(); const v = Math.max(this.room[0], M._nextVertexStart), i = Math.max(this.room[1], M._nextIndexStart); if (v < M.geometry.attributes.position.count || i < M.geometry.index.count) M.setGeometrySize(v, i); }
}
const LOAD = /^(bus|ebus|tram|loco|coach|steam|corriera)$/;
export class Near {
  constructor(view, reach) {
    this.v = view; this.reach = reach; this.eye = null; this.hide = null; /* the vehicle one rides in: { x, y, z } */ this.wet = false; this.shut = false; this.queue = []; this.kinds = new Map(); this.folk = null; this.made = 0;
    const m = view.movers, d = view.modern?.details; this.mov = new Guests(m.mesh); this.det = d && new Guests(d.mesh); this.wasM = m.mesh._updateDrawParameters; m.mesh._updateDrawParameters = (cam, geo) => { m.draw(cam, geo); if (cam.isOrthographicCamera || !geo.index) return; this.movers(m.mesh, geo); };
    if (d) { this.wasD = d.mesh._updateDrawParameters; d.mesh._updateDrawParameters = (cam, geo) => { d.draw(cam, geo, cam.isOrthographicCamera); if (cam.isOrthographicCamera || !geo.index) return; this.details(d, geo); }; }
  }
  // Which close shapes a kind has: made the first time one is near, one shape in a frame.
  ask(mesh, name) { const k = mesh + name; let s = this.kinds.get(k); if (s === undefined) { this.kinds.set(k, s = { ids: null }); this.queue.push([mesh, name, s]); } return s?.ids ? s : null; }
  makers(name) { const n = name.startsWith('v:') ? name.slice(2) : name; if (CLOSE[n]) return [CLOSE[n]]; const y = this.v.year; if (n === 'person' || n === 'protester') return persons(y, this.wet).flat(); this.folk ??= folk(y, this.wet); if (this.folk[n]) return this.folk[n]; if (n === 'cyclist') return this.folk.biker; if (n === 'kickrider') return this.folk.kicker; if (name.startsWith('v:') && (MODERN_MOVE[n] || MOVE[n])) return [MODERN_MOVE[n] || MOVE[n]]; return null; }
  /** Works for about `ms`. */
  pump(ms = 2) {
    const t0 = performance.now(); if (this.wet !== (this.v.sky.wx.rain > .3)) { this.wet = !this.wet; this.folk = null; for (const [k, s] of this.kinds) if (/person|walker|couple|dogwalk/.test(k) && s) { this.queue = this.queue.filter(q => q[2] !== s); this.queue.push([k[0], k.slice(1), s, true]); } }
    while (this.queue.length && performance.now() - t0 < ms) { const q = this.queue[0], [mesh, name, s, again] = q, G = mesh === 'm' ? this.mov : this.det; q.list ??= this.makers(name); if (!q.list) { this.kinds.set(mesh + name, null); this.queue.shift(); continue; } q.ids ??= []; q.ids.push(G.add(q.list[q.ids.length])); this.made++; if (q.ids.length === q.list.length) { if (again && s.ids) for (const id of s.ids) { G.M.deleteGeometry(id); G.ids.splice(G.ids.indexOf(id), 1); } s.ids = q.ids; this.queue.shift(); } } return !this.queue.length;
  }
  movers(M, geo) {
    const e = this.eye; if (!e) return; const m = this.v.movers, A = M._matricesTexture.image.data, info = M._geometryInfo, bytes = geo.index.array.BYTES_PER_ELEMENT, S = M._multiDrawStarts, C = M._multiDrawCounts, I = M._indirectTexture.image.data, R = this.reach * this.reach, n = M._multiDrawCount, h = this.hide;
    for (let k = 0; k < n; k++) {
      const id = I[k], o = id * 16 + 12, x = A[o], y = A[o + 1], z = A[o + 2], dx = x - e.x, dz = z - e.z, d = dx * dx + dz * dz, kind = m.kind[id]; if (d > R) continue; const person = kind === 'person';
      if (h?.ids?.includes(id) && dx * h.fx + dz * h.fz > .1 && dx * dx + dz * dz < 2.5) { C[k] = 0; continue; } // the rest of one's own train, when it has just turned back
      if (h && (x - h.x) ** 2 + (z - h.z) ** 2 < (LOAD.test(kind) ? .04 : .012) && Math.abs(y - h.y) < .2 || person && d < (this.wet ? .003 : .0011)) { C[k] = 0; continue; } const s = this.ask('m', kind); if (!s) continue; let g = s.ids[0]; if (person) { const p = (x + z) * 26 + id; g = s.ids[(id * 7 % 6) * 4 + (Math.floor(p) & 3)]; } else if (s.ids.length > 1) g = s.ids[id % s.ids.length]; const q = info[g]; if (!q?.active) continue; S[k] = q.start * bytes; C[k] = q.count;
    }
  }
  details(d, geo) {
    const e = this.eye; if (!e) return; const M = d.mesh, D = M._matricesTexture.image.data, info = M._geometryInfo, bytes = geo.index.array.BYTES_PER_ELEMENT, S = M._multiDrawStarts, C = M._multiDrawCounts, I = M._indirectTexture.image.data, n = M._multiDrawCount, R = this.reach * this.reach; this.byStart ??= new Map(); const B = this.byStart; B.clear(); for (const k of d.kindList) for (const g of k.g) B.set(info[g].start * bytes, k);
    for (let k = 0; k < n; k++) { const id = I[k], o = id * 16 + 12, x = D[o], z = D[o + 2], dx = x - e.x, dz = z - e.z, dd = dx * dx + dz * dz; if (dd > R) continue; const K = B.get(S[k]); if (!K) continue; const s = this.ask('d', K.name); if (!s) continue; const a = Math.abs(Math.imul(Math.floor(x * 53) * 31 + Math.floor(z * 53), 1597334677) >>> 8), q = info[s.ids[a % s.ids.length]]; if (!q?.active) continue; S[k] = q.start * bytes; C[k] = q.count; }
  }
  dispose() { this.v.movers.mesh._updateDrawParameters = this.wasM; if (this.det) this.v.modern.details.mesh._updateDrawParameters = this.wasD; if (this.v.scene) { this.mov.leave(); this.det?.leave(); } this.kinds.clear(); this.queue = []; }
}

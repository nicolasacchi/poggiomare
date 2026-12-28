// Where street lamps stand: shared by the lamp models, the light map and the glow sprites.
import { NET } from '../core/constants.js';
import { neighborMask } from '../core/networks.js';
const NONE = [];
// x,y = foot of the pole; hx,hy = head; r = reach of the pool; k = strength; h = height of the head
export function lampSpots(w, x, y) {
  const v = w.net[y * w.size + x]; if (v & (NET.TUNNEL | NET.RAMP) || !(v & (NET.ROAD | NET.HIGHWAY))) return NONE;
  if (v & NET.HIGHWAY) { if (v & NET.ROAD || (x - w.ox + y - w.oy + 1920) % 3 /* its name, kept above zero */) return NONE; const m = neighborMask(w, x, y, NET.HIGHWAY); if (m !== 5 && m !== 10) return NONE; const e = m === 5 ? [.22, 0] : [0, .22]; return [-1, 1].map(s => ({ x: .5, y: .5, hx: .5 + e[0] * s, hy: .5 + e[1] * s, r: 1.5, k: .72, h: .6, hw: true })); }
  const p = x + y & 3; if (p & 1) return NONE; // one every other tile, sides alternating, so the pools stay apart
  return [p ? { x: .89, y: .11, sx: -1, sy: 1, hx: .78, hy: .22, r: 1.5, k: .95, h: .45 } : { x: .11, y: .89, sx: 1, sy: -1, hx: .22, hy: .78, r: 1.5, k: .95, h: .45 }];
}
/** Is this tile part of the built-up area? There, wires hang on slim street poles instead of steel towers. */
export function inTown(w, x, y, r = 2) { const n = w.size; for (let b = Math.max(w.y0, y - r); b <= Math.min(w.y1 - 1, y + r); b++) for (let a = Math.max(w.x0, x - r); a <= Math.min(w.x1 - 1, x + r); a++) { const i = b * n + a; if (w.zone[i]) return true; const q = w.bld[i]; if (q && !/^(pp_|w_)/.test(w.buildings.get(q)?.type || 'pp_')) return true; } return false; }

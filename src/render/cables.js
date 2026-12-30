// The power lines brought out over the town while somebody works on them: real cables are thinner than a pixel at the usual height. Ribbons like those of the bus lines, amber where the current runs, red where it does not.
import { NET } from '../core/constants.js';
import { eachSet } from '../core/scan.js';
import { conducts } from '../core/networks.js';
import { Ribbons, rgba } from './life/lines.js';
const LIVE = rgba('#ffc93c'), DEAD = rgba('#e0452b'), EDGE = rgba('#2b2320', .85), HALF = .075;

/** Pure: the stretches of cable of the land, each once: [x, y, x1, y1, live], in places; a piece alone is a dot, with its end where it begins. Over a street it reaches for the houses it joins. */
export function stretches(w) {
  const n = w.size, out = [], wire = (x, y) => w.inb(x, y) && !!(w.net[y * n + x] & NET.WIRE);
  eachSet(w, w.net, (i, v) => {
    if (!(v & NET.WIRE)) return; const x = i % n, y = (i / n) | 0, on = w.powered[i] ? 1 : 0, east = wire(x + 1, y), south = wire(x, y + 1); if (east) out.push([x, y, x + 1, y, on]); if (south) out.push([x, y, x, y + 1, on]);
    if (v & NET.ROAD) for (const [dx, dy] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) if (w.inb(x + dx, y + dy) && !wire(x + dx, y + dy) && conducts(w, (y + dy) * n + x + dx)) out.push([x, y, x + dx / 2, y + dy / 2, on]);
    if (!east && !south && !wire(x - 1, y) && !wire(x, y - 1)) out.push([x, y, x, y, on]);
  });
  return out;
}
export class Cables {
  constructor(view) { this.v = view; this.on = false; this.dirty = true; this.wait = 0; this.key = ''; this.R = null; }
  show(v) { if (this.on === !!v) return; this.on = !!v; this.dirty = true; this.wait = 0; this.v.wake?.(1); }
  update(dt, rig, hide) {
    const on = this.on && !hide; if (this.R) this.R.mesh.visible = on && this.any; if (!on) return; if ((this.wait -= dt) <= 0) { this.wait = .4; this.build(); } /* the current comes and goes without a word */
    if (this.R) this.R.mat.uniforms.uW.value = Math.max(.8, Math.min(3.6, rig.dist / 38));
  }
  build() {
    const L = stretches(this.v.world); let h = L.length; for (const q of L) h = (Math.imul(h, 31) + q[0] * 4099 + q[1] * 8 + q[2] - q[0] + (q[4] << 1)) | 0; if (this.key === h) return; this.key = h; this.any = L.length > 0; if (!this.any) { if (this.R) this.R.mesh.visible = false; return; }
    const R = this.R ??= new Ribbons(this.v, 8); for (const [half, c] of [[HALF + .035, EDGE], [HALF, null]]) for (const [x, y, a, b, live] of L) { const col = c || (live ? LIVE : DEAD); if (x !== a || y !== b) R.strip([[x + .5, y + .5, 0, 0], [a + .5, b + .5, 0, 0]], half, col); R.dot(x + .5, y + .5, half, col, 0, 0, 8); R.dot(a + .5, b + .5, half, col, 0, 0, 8); }
    R.done();
  }
  dispose() { this.R?.dispose(); this.R = null; this.key = ''; }
}

// The known land follows the town. When something is laid near a side, the country beyond it is drawn in small slices and joins the map all at once.
// Nothing that exists moves: every tile keeps its index and its name. What the simulation sees changes only at midnight, so a game is the same at any frame rate.
import { Country, stripSteps, laySteps, borderOf, sameBorder, STEP } from './land.js';

export const NEAR = 20;              // a building or a zone this close to a side calls for more land
const clock = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

export class Horizon {
  constructor(game) { this.game = game; this.want = 0; this.job = null; this.ready = null; this.country = new Country(game.world, game.state); this.spent = []; this.look(); }
  get world() { return this.game.world; }
  /** After an edit: keeps the rectangle of the town and marks the sides that want more land. */
  built(j) {
    const w = this.world, n = w.size;
    const add = (i, own) => {
      const x = i % n, y = (i / n) | 0, t = (w.town ??= { x0: x, y0: y, x1: x + 1, y1: y + 1 });
      if (x < t.x0) t.x0 = x; if (y < t.y0) t.y0 = y; if (x >= t.x1) t.x1 = x + 1; if (y >= t.y1) t.y1 = y + 1; this.near(x, y, own);
    };
    for (const [l, i, , v] of j.cells) if (v && (l === 'net' || l === 'under')) add(i, 1); else if (v && (l === 'zone' || l === 'bld')) add(i, NEAR);
  }
  /** m: how close. A way calls only when it reaches the very border: there it opens its link first, then the land grows and takes it along. */
  near(x, y, m) { const w = this.world; if (y - w.y0 < m) this.want |= 1; if (w.x1 - 1 - x < m) this.want |= 2; if (w.y1 - 1 - y < m) this.want |= 4; if (x - w.x0 < m) this.want |= 8; }
  /** The whole town again: after loading and after growing (new land may still be too narrow; ways carried on by us do not call). */
  look() {
    const w = this.world, t = w.settled(); this.want = 0; if (!t) return;
    const { bld, zone, net, under, own, size: n } = w;
    for (let y = w.y0; y < w.y1; y++) for (let x = w.x0, i = y * n + x; x < w.x1; x++, i++) if (bld[i] || zone[i]) this.near(x, y, NEAR); else if (net[i] && !(own?.[i] & 1) || under[i] && !(own?.[i] & 2)) this.near(x, y, 1);
  }
  room(side) { const w = this.world; return [w.y0, w.size - w.x1, w.size - w.y1, w.x0][side] >= STEP; }
  next() { for (let s = 0; s < 4; s++) if (this.want >> s & 1 && this.room(s)) return s; return -1; }
  /** Draws for at most ms; called every frame, also while paused. */
  pump(ms) {
    if (this.ready) return true; if (!this.job) { const s = this.next(); if (s < 0) return true; this.job = stripSteps(this.world, this.country, s); }
    const t0 = clock(); do { const r = this.job.next(); if (r.done) { this.ready = r.value; this.job = null; return true; } } while (clock() - t0 < ms); return false;
  }
  /** Midnight: what has been asked for joins the map. One strip a day. */
  dawn() {
    if (!this.want || this.next() < 0) return null; const w = this.world; this.pump(1e9); let s = this.ready; this.ready = null; if (!s) return null;
    if (!sameBorder(s.border, borderOf(w, s.side))) { for (const it = stripSteps(w, this.country, s.side); ;) { const r = it.next(); if (r.done) { s = r.value; break; } } }
    const box = laySteps(w, s); this.look(); this.game.emit('land', box); return box;
  }
}

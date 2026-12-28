// The known land follows the town. When something is laid near a side, the country beyond it is drawn in small slices and, two weeks later, joins the map at midnight.
// Nothing that exists moves: every tile keeps its index and its name. The day of arrival is written in state.land and depends on nothing else, so a game is the same
// at any frame rate, on any machine and after any reload.
import { Country, stripSteps, laySteps, stillFits, STEP } from './land.js';
import { frameFor, WIDEST } from './frame.js';

export const NEAR = 20;              // a building or a zone this close to a side calls for more land
export const NOTICE = 15;            // days between the first request and the arrival
const HURRY = 5;                     // days left when the drawing gets more time
const clock = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

export class Horizon {
  /** max: the widest the land may become, in tiles. */
  constructor(game, { max = WIDEST } = {}) { this.game = game; this.max = max; this.halted = false; /* the host has no memory for more */ this.want = 0; this.job = null; this.ready = null; this.unsure = false; this.asked = 0; this.country = new Country(game.world, game.state); this.look(); }
  get world() { return this.game.world; }
  /** After a command, a building or an undo: marks the sides that want more land. What only removes asks for nothing. */
  built({ cells }) {
    const w = this.world, n = w.size; this.unsure = true;
    const add = (i, m) => this.near(i % n, (i / n) | 0, m);
    for (const [l, i, , v] of cells) if (v && (l === 'net' && !(w.own?.[i] & 1) || l === 'under' && !(w.own?.[i] & 2))) add(i, 1); else if (v && (l === 'zone' || l === 'bld')) add(i, NEAR);
    this.date();
  }
  /** m: how close. A way calls only when it reaches the very border: there it opens its link first, then the land grows and takes it along. */
  near(x, y, m) { const w = this.world; if (y - w.y0 < m) this.want |= 1; if (w.x1 - 1 - x < m) this.want |= 2; if (w.y1 - 1 - y < m) this.want |= 4; if (x - w.x0 < m) this.want |= 8; }
  /** The whole town again: after loading, after growing (new land may still be too narrow) and at every midnight while land is awaited. */
  look() {
    const w = this.world, t = w.settled(), { bld, zone, net, under, own, size: n } = w; this.want = 0;
    const row = (y, x0, x1) => { for (let x = x0, i = y * n + x; x < x1; x++, i++) if (bld[i] || zone[i]) this.near(x, y, NEAR); else if (net[i] && !(own?.[i] & 1) || under[i] && !(own?.[i] & 2)) this.near(x, y, 1); };
    if (t) for (let y = t.y0; y < t.y1; y++) if (y < w.y0 + NEAR || y >= w.y1 - NEAR) row(y, t.x0, t.x1); else { row(y, t.x0, Math.min(t.x1, w.x0 + NEAR)); row(y, Math.max(t.x0, w.x1 - NEAR), t.x1); }
    this.date();
  }
  /** Writes down when the land will come, or that none is awaited any more. */
  date() { const s = this.game.state; if (!this.wanted) delete s.land; else s.land ??= { due: s.totalDays + NOTICE }; }
  /** May the land still become wider on that side? */
  may(side) { const w = this.world; return !this.halted && (side % 2 ? w.w : w.h) + STEP <= this.max; }
  /** Is there room for it in this frame? */
  room(side) { const w = this.world; return [w.y0, w.size - w.x1, w.size - w.y1, w.x0][side] >= STEP; }
  /** The wanted sides that can be had. */
  get wanted() { let m = 0; for (let s = 0; s < 4; s++) if (this.want >> s & 1 && this.may(s)) m |= 1 << s; return m; }
  next() { const m = this.wanted; for (let s = 0; s < 4; s++) if (m >> s & 1 && this.room(s)) return s; return -1; }
  /** What the host and the reader must know: the frame is full, or the land ends here. */
  tell() {
    const g = this.game, { state: s, sim } = g, w = this.world, m = this.wanted; let full = false;
    for (let k = 0; k < 4; k++) if (m >> k & 1 && !this.room(k)) full = true;
    if (full && !this.asked) { this.asked = frameFor(w.w, w.h, this.max); g.emit('frame', { size: this.asked }); }
    for (let k = 0; k < 4; k++) if (this.want >> k & 1 && !this.may(k) && !((sim.flags.limit || 0) >> k & 1)) {
      sim.flags.limit = (sim.flags.limit || 0) | 1 << k; g.emit('limit', { side: k });
      g.news({ headline: 'Il catasto si ferma qui', body: `Oltre questo confine comincia la terra di ${s.neighbors[k].name}.` });
    }
  }
  /** Draws for at most ms; called every frame, also while paused. True when there is nothing left to draw. */
  pump(ms) {
    if (this.ready && this.unsure) { this.unsure = false; if (this.ready.side !== this.next() || !stillFits(this.world, this.country, this.ready)) this.ready = null; }
    if (this.ready) return true; if (!this.job) { const s = this.next(); if (s < 0) return true; this.job = stripSteps(this.world, this.country, s); }
    const t0 = clock(); do { const r = this.job.next(); if (r.done) { this.ready = r.value; this.job = null; this.unsure = true; return true; } } while (clock() - t0 < ms); return false;
  }
  /** Milliseconds a frame may spend on the drawing. */
  get pace() { const l = this.game.state.land; return l && l.due - this.game.state.totalDays < HURRY ? 5 : 2; }
  /** Midnight: what is due joins the map, one strip a day. A side marked by hand (see grow) has no date and comes at once. */
  dawn() {
    const s = this.game.state; if (!this.want && !s.land) return null;
    if (s.land) { this.look(); this.tell(); if (!s.land || s.totalDays < s.land.due) return null; } else this.tell();
    return this.lay();
  }
  /** While the clock stands still nobody waits: draws for at most ms, and the strip joins as soon as it is ready. */
  idle(ms = 2) {
    if (this.want) this.tell(); if (!this.pump(ms) || !this.ready) return null; this.look(); if (!this.wanted) { this.ready = null; return null; }
    this.game.sim.pause(); const box = this.lay(); this.game.sim.rearrange(); return box;
  }
  lay() {
    const side = this.next(); if (side < 0) return null; const w = this.world; let s = this.ready; this.ready = null;
    if (s?.side !== side || !stillFits(w, this.country, s)) { const it = this.job && !s ? this.job : stripSteps(w, this.country, side); s = run(it); if (s.side !== side || !stillFits(w, this.country, s)) s = run(stripSteps(w, this.country, side)); }
    this.job = null; const box = laySteps(w, s); this.look(); this.game.emit('land', box); return box;
  }
  /** Adds a strip on a side at once, whoever wants it: tests, benches, maps under construction. */
  grow(side) { delete this.game.state.land; this.want = 1 << side; this.game.sim.pause(); const box = this.lay(); this.game.sim.rearrange(); return box; }
}
const run = it => { for (;;) { const r = it.next(); if (r.done) return r.value; } };

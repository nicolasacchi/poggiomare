// Pieces of the picture that are drawn again one at a time, a little in every frame: ground, water, streets, woods.
// Nothing here walks the frame of the map: a piece exists only where some known land is.
/** Shares pieces of `side` tiles among the known land. */
export class Grid {
  constructor(world, side) { this.world = world; this.side = side; this.nc = Math.ceil(world.size / side); }
  /** Pieces that touch a rectangle (x1, y1 excluded), or all those with known land. */
  known(b = this.world) { const w = this.world, L = [], f = v => v / this.side | 0, x0 = Math.max(b.x0, w.x0), y0 = Math.max(b.y0, w.y0), x1 = Math.min(b.x1, w.x1), y1 = Math.min(b.y1, w.y1); if (x0 < x1 && y0 < y1) for (let y = f(y0); y <= f(y1 - 1); y++) for (let x = f(x0); x <= f(x1 - 1); x++) L.push(y * this.nc + x); return L; }
  /** Pieces that touch a rectangle, wherever the borders are now. */
  under(b) { const L = [], f = v => v / this.side | 0; for (let y = f(b.y0); y <= f(b.y1 - 1); y++) for (let x = f(b.x0); x <= f(b.x1 - 1); x++) L.push(y * this.nc + x); return L; }
  /** The known land of one piece. */
  rect(c) { const w = this.world, s = this.side, x = c % this.nc * s, y = (c / this.nc | 0) * s; return { x0: Math.max(w.x0, x), y0: Math.max(w.y0, y), x1: Math.min(w.x1, x + s), y1: Math.min(w.y1, y + s) }; }
}
/** Why a piece is drawn again: at once as it is ready, together with the rest of what a hand has just done, or together with the new land. */
export const NOW = 0, HAND = 1, LAND = 2;
export class Queue {
  /** make(c): a generator that returns the finished piece; put(c, piece): shows it. */
  constructor(grid, make, put) { this.grid = grid; this.make = make; this.put = put; this.dirty = new Set(); this.held = new Map(); this.wait = new Map(); this.work = null; this.at = -1; this.made = null; /* called with every finished piece, shown or not */ this.shown = 0; this.reach = Infinity; this.far = new Set(); this.eye = null; this.keep = null; this.drop = null; }
  add(c, why = NOW) { if (this.hides(c)) { this.park(c); return; } this.far.delete(c); this.dirty.add(c); const h = this.held.get(c); if (why && (h === undefined || h > why)) this.held.set(c, why); else if (!why && h === undefined) this.wait.delete(c); }
  /** How far a piece is from the eye, in tiles, on the longer side. */
  away(c, eye) { const { nc, side } = this.grid; return Math.max(Math.abs((c % nc + .5) * side - eye.x), Math.abs(((c / nc | 0) + .5) * side - eye.z)); }
  // A small device does not hold the whole of a wide land: empty country farther than `reach` tiles from the eye is let go, and made again when the eye goes there. keep(rect): pieces that always stay.
  hides(c, more = 0) { return this.reach < Infinity && !!this.eye && this.away(c, this.eye) > this.reach + more && !this.keep?.(this.grid.rect(c)); }
  park(c) { this.far.add(c); this.dirty.delete(c); this.held.delete(c); this.wait.get(c)?.drop?.(); this.wait.delete(c); if (this.at !== c) this.drop?.(c); }
  /** The eye has moved: what has come near is drawn, what is well out of the window goes. */
  look(eye) { this.eye = { x: eye.x, z: eye.z }; for (const c of [...this.far]) if (!this.hides(c)) this.add(c); for (const c of this.grid.known()) if (c !== this.at && !this.far.has(c) && this.hides(c, this.grid.side)) this.park(c); }
  /** The window of a very wide land has moved (window.js) from these borders: pieces that are out of it go. */
  trim(was) { const now = new Set(this.grid.known()); if (this.at >= 0 && !now.has(this.at)) this.finish(); for (const c of this.grid.under(was)) if (!now.has(c)) { this.park(c); this.far.delete(c); } }
  get busy() { return this.dirty.size > 0 || !!this.work; }
  /** What a hand has done comes first, then what is nearest to the eye. */
  pick(eye) {
    let b = -1, bd = Infinity; const { nc, side } = this.grid; if (!eye) return this.dirty.size ? this.dirty.values().next().value : -1;
    for (const c of this.dirty) { const x = (c % nc + .5) * side - eye.x, y = ((c / nc | 0) + .5) * side - eye.z, d = x * x + y * y + (this.held.get(c) === HAND ? 0 : 1e7); if (d < bd) { bd = d; b = c; } } return b;
  }
  /** One small step. False when there is nothing to do. */
  step(eye) {
    if (!this.work) { const c = this.pick(eye); if (c < 0) return false; this.dirty.delete(c); this.at = c; this.work = this.make(c); }
    const r = this.work.next(); if (r.done) { this.work = null; this.done(this.at, r.value); this.at = -1; } return true;
  }
  done(c, piece) { this.made?.(piece); if (this.held.has(c)) { this.wait.get(c)?.drop?.(); this.wait.set(c, piece); } else this.show(c, piece); }
  show(c, piece) { this.put(c, piece); this.shown++; }
  /** Is there something to draw for this reason? */
  wants(why) { for (const [c, h] of this.held) if (h === why && this.dirty.has(c)) return true; return false; }
  /** Is everything that had to be shown together finished? */
  ready(why) { if (this.at >= 0 && this.held.get(this.at) === why) return false; for (const [c, h] of this.held) if (h === why && this.dirty.has(c)) return false; return true; }
  release(why) { let k = 0; for (const [c, h] of this.held) if (h === why) { this.held.delete(c); if (this.wait.has(c)) { this.show(c, this.wait.get(c)); this.wait.delete(c); k++; } } return k; }
  build(c) { const it = this.make(c); let r = it.next(); while (!r.done) r = it.next(); this.dirty.delete(c); this.done(c, r.value); }
  finish() { while (this.work) this.step(null); }
  /** For the loading screen: what lies within `near` tiles of the eye, telling how far it is; the rest is drawn once the town is on show. */
  *steps(eye = null, near = Infinity) { this.finish(); const L = [...this.dirty].filter(c => !eye || this.away(c, eye) <= near); for (let k = 0; k < L.length; k++) { if (!this.dirty.delete(L[k])) continue; this.at = L[k]; this.work = this.make(this.at); while (this.work) { this.step(null); yield (k + .5) / L.length; } } }
}

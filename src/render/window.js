// A land wider than WHOLE is not drawn all at once: the view works on a window of it, around the eye. The window is the same world with nearer borders, so whoever
// draws finds places, layers and buildings as always and simply stops earlier; the tables of the tiles go round (a texel is the place modulo their side), so that
// moving the window writes only what comes in.
import { CHUNK } from './terrain.js';

export const WHOLE = 1024;            // up to here the picture holds the whole land, as it always did
const BIG = 1024, SMALL = 512, SPARE = 64; // side of the tables on a computer and on a small device; what the window leaves free in them
/** How the window moves: nothing as long as the eye is within `slack` of its middle. */
export const slackOf = W => W.reach >> 2;
/** The world as the view sees it: itself when it is small enough. at: { x, z } where the window opens. */
export function windowOn(world, small, at) {
  if (world.size <= WHOLE) return world; const side = small ? SMALL : BIG, W = Object.create(world); W.whole = world; W.table = side; W.reach = (side - SPARE) / 2;
  const inside = b => b.x >= W.x0 && b.x < W.x1 && b.y >= W.y0 && b.y < W.y1; W.holds = inside;
  W.buildings = { get: id => world.buildings.get(id), has: id => world.buildings.has(id), get size() { return world.buildings.size; }, * values() { for (const b of world.buildings.values()) if (inside(b)) yield b; } };
  return Object.assign(W, around(W, at));
}
/** The window for an eye, by whole pieces of ground and within the land. */
export function around(W, { x, z }) {
  const w = W.whole, r = W.reach, f = (v, lo, hi) => { const a = Math.round((Math.max(lo + r, Math.min(hi - r, v)) - r) / CHUNK) * CHUNK; return [Math.max(lo, a), Math.min(hi, a + 2 * r)]; }, [x0, x1] = f(x, w.x0, w.x1), [y0, y1] = f(z, w.y0, w.y1); return { x0, y0, x1, y1 };
}
/** What `b` has and `a` has not, in at most four rectangles without overlaps (last tiles excluded). */
export function beyond(a, b) {
  const y0 = Math.max(a.y0, b.y0), y1 = Math.min(a.y1, b.y1); if (y0 >= y1 || Math.max(a.x0, b.x0) >= Math.min(a.x1, b.x1)) return [{ ...b }];
  return [{ ...b, y1: y0 }, { ...b, y0: y1 }, { x0: b.x0, x1: a.x0, y0, y1 }, { x0: a.x1, x1: b.x1, y0, y1 }].filter(r => r.x0 < r.x1 && r.y0 < r.y1);
}

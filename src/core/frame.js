// Which square of memory a land is kept in. Few sizes, so that the land grows many times before the town has to move house.
export const FRAMES = [256, 384, 512, 768, 1024];
export const WIDEST = 1024;        // how far the land of a city grows, on a side: measured with scripts/land_wide.mjs, see docs/TERRA.md
const SPARE = 64; // tiles left free on every side when a frame is chosen

/** The smallest frame with room around a land of w x h, never beyond max; a land already wider than max is kept in the smallest that holds it. */
export function frameFor(w, h, max = WIDEST) {
  const big = Math.max(w, h), top = Math.max(max, (big + 31) & ~31);
  return FRAMES.find(f => f <= top && f >= big + 2 * SPARE) ?? top;
}

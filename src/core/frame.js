// Which square of memory a land is kept in. Few sizes, so that the land grows many times before the town has to move house.
export const FRAMES = [256, 384, 512, 768, 1024, 1536, 2048, 3072, 4096, 6144, 8192];
export const NARROWEST = 256, WIDEST = 1024, UTMOST = 8192; // how far the land of a city grows, on a side: the least and the most whoever starts the server may choose (--land), and what holds when nobody chooses; measured with scripts/land_wide.mjs, see docs/TERRA.md
const SPARE = 64; // tiles left free on every side when a frame is chosen
/** The limit somebody has asked for, in whole strips; null when it is not a side the game knows how to keep. */
export function landLimit(v) { const n = typeof v === 'number' ? v : /^\d{1,6}$/.test(String(v).trim()) ? Number(v) : NaN; return Number.isInteger(n) && n >= NARROWEST && n <= UTMOST ? n & ~31 : null; }

/** The smallest frame with room around a land of w x h, never beyond max; a land already wider than max is kept in the smallest that holds it. */
export function frameFor(w, h, max = WIDEST) {
  const big = Math.max(w, h), top = Math.max(max, (big + 31) & ~31);
  return FRAMES.find(f => f <= top && f >= big + 2 * SPARE) ?? top;
}

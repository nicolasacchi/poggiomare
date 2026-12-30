// What lives on the water stands at the water: the lots of harbours, sluices, tide pools and bathing beaches are cut into the bank down to sea level, however high the
// land behind them is, and walls hold the land up. Those with a basin (docks) are dug to the bed, so that the sea itself fills them, and their model is a frame of quays round a hole.
// Variant of a dock: 0 = portrait, with water of its own; 1 = in the city; 1 + BASIN_OPEN = in the city with its front on the sea.
import { HEIGHT_SCALE as HS } from '../core/constants.js';

export const BASIN_OPEN = 2, DEEPEST = 3;
const DOCK = /^(p_marina|v_scalo|pp_tidal|t_ferry|hw_vasche|gw_laguna_.+)$/, LOW = /^(p_beach|k_landing|pp_wave|hw_vivaio|gw_laguna)$/, known = new Map();
const kind = t => { let v = known.get(t); if (v === undefined) known.set(t, v = DOCK.test(t) ? 2 : LOW.test(t) ? 1 : 0); return v; };
export const isDock = t => kind(t) === 2;
/** 0 = an ordinary lot, 1 = cut down to sea level, 2 = and dug for the sea. Lots under water or on a cliff stay as they are. */
export function lowered(w, b) { const k = b ? kind(b.type) : 0; if (!k) return 0; let top = -1e9; for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) { if (w.water[y * w.size + x]) return 0; top = Math.max(top, w.maxH(x, y)); } const d = top - w.seaLevel; return d < 0 || d > DEEPEST ? 0 : k; }
/** Height of the lot of such a building. */
export const quayY = w => w.seaLevel * HS + .02;
/** Water in the model of a dock, measured from its lot. */
export const DOCK_WATER = -.11;

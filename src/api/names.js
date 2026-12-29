// Names outside, places inside (docs/TERRA.md, section 12). Whoever plays from a program calls a tile by its name, which never changes and may be negative; the world counts by
// places of its frame. A command is moved on its way in, its answer on its way out, and nobody in between has to think about it. In a city that never grew the two are the same.
const EAST = new Set(['x', 'x0', 'x1']), SOUTH = new Set(['y', 'y0', 'y1']), PAIRS = new Set(['points', 'blocked_first']);
/** Commands whose input names tiles. */
export const ON_TILES = new Set(['build', 'preview', 'batch', 'dispatch', 'trigger_disaster', 'tile', 'sites', 'map', 'buildings', 'who', 'note',
  'heritage', 'create_district', 'paint_district', 'preview_line', 'create_line', 'edit_line']); // of src/api/life: a command that names tiles must be here
/** Commands whose answer comes from the logbook or from the gulf: those are never places. */
const SPOKEN = /^(events|changes|advance|proposals|note|region.*)$/;
/** A copy of plain data with every tile moved by (dx, dy): x, x0, x1 with their y, and the lists of pairs. */
export function shifted(v, dx, dy) {
  if (!dx && !dy || v === null || typeof v !== 'object') return v; if (Array.isArray(v)) return v.map(q => shifted(q, dx, dy)); const o = {};
  for (const k in v) { const q = v[k]; o[k] = typeof q === 'number' ? (EAST.has(k) ? moved(q, dx) : SOUTH.has(k) ? moved(q, dy) : q) : PAIRS.has(k) && Array.isArray(q) ? q.map(p => (Array.isArray(p) ? [p[0] + dx, p[1] + dy, ...p.slice(2)] : shifted(p, dx, dy))) : shifted(q, dx, dy); } return o;
}
const moved = (v, by) => (Number.isInteger(v) ? v + by : Math.round((v + by) * 1e6) / 1e6); // sums of fractions leave crumbs
export const placeIn = (w, command, input) => (w && ON_TILES.has(command) ? shifted(input, w.ox, w.oy) : input);
export const nameOut = (w, command, data) => (w && !SPOKEN.test(command) ? shifted(data, -w.ox, -w.oy) : data);
/** A tile inside a sentence, or as part of an identifier that has to stay the same in every frame. */
export const called = (w, x, y) => `${x - w.ox},${y - w.oy}`;
export const tagOf = (w, i) => `${i % w.size - w.ox}_${((i / w.size) | 0) - w.oy}`;
/** The land in words, for whoever asked beyond it. */
export const boundsText = w => { const b = w.namedBounds(); return `La terra conosciuta va da x=${b.x0} a x=${b.x1} e da y=${b.y0} a y=${b.y1}: è in status.land.`; };

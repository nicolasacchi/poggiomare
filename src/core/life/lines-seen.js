// The data map of the lines, tile by tile: how many get on and off at each stop, and where the lines pass. The maps ask of a tile knowing only the world (src/api/life/maps.js, src/render/life/legends.js), so whoever owns a city says here which game a world belongs to.
import { wayOf } from './lines-ways.js';
const HOME = new WeakMap(), KEPT = new WeakMap();
/** This world is the one of this game. Called by the simulation when it lays the lines and by the page when it draws a town. */
export const follow = (w, game) => { HOME.set(w, game); };
/** What is found on a tile, by number: [sign in the text map, name, colour]. The colours grow darker as people grow: they are read also without telling hues apart. */
export const SEEN = [['.', 'Nessuna linea', '#d6ceba'], ['-', 'Passa una linea', '#c4b487'], ['0', 'Fermata deserta', '#f3dc8c'], ['1', 'Poca gente', '#dc9c4a'], ['2', 'Abbastanza gente', '#9a5a86'], ['3', 'Molta gente', '#3f2a68'], ['X', 'Qualcuno resta a terra', '#c01f2e']];
const rank = f => (f?.left > 0 ? 6 : (f?.on || 0) + (f?.off || 0) < 10 ? 2 : f.on + f.off < 150 ? 3 : f.on + f.off < 600 ? 4 : 5);
function work(w, list) {
  const n = w.size, out = new Map(), put = (i, v) => { if (v > (out.get(i) || 0)) out.set(i, v); }; for (const l of list) for (const i of wayOf(w, l) || []) put(i, 1);
  for (const l of list) for (const q of l.stops) { const v = rank(q.f); for (let y = q.y - 1; y <= q.y + 1; y++) for (let x = q.x - 1; x <= q.x + 1; x++) if (w.inb(x, y)) put(y * n + x, v); } return out;
}
/** The number of a tile in SEEN. */
export function seenAt(w, i) {
  const g = HOME.get(w), S = g?.state?.lines; if (!S?.list.length || (g.world !== w && w.whole !== g.world)) return 0; let k = KEPT.get(w); if (!k || k.list !== S.list || k.day !== g.state.totalDays || k.f !== S.list[0].f) KEPT.set(w, k = { list: S.list, day: g.state.totalDays, f: S.list[0].f, at: work(g.world, S.list) }); return k.at.get(i) || 0;
}

// E - La città che si consuma: what the two data maps show, tile by tile, for the page (src/render/life/legends.js) and as text (src/api/life/maps.js). Without three.js.
// Squares are shown as squares. `home.game` is the town on show, said by whoever draws it: a painter knows only the world.
import { cellOf, drainRoom } from './wear.js';
import { stepOf } from './wear-table.js';
export const home = { game: null };
/** [sign, name, colour], from the palest to the darkest: each is clearly darker than the one before, so they read also without telling hues apart. */
export const STEPS = [['.', 'Niente da curare', '#ded6c4'], ['0', 'In ottimo stato', '#d6ead0'], ['1', 'In buono stato', '#93c6a8'], ['2', 'Segni di usura', '#d39a3c'], ['3', 'In cattivo stato', '#a24e2b'], ['4', 'A pezzi', '#4d1f2b']];
export const DRAINS = [['.', 'Niente fogne', '#ded6c4'], ['o', 'Tiene anche i temporali più forti', '#bfe0e6'], ['l', 'Al limite', '#6d9ed0'], ['x', 'Si allaga', '#2b4a94'], ['X', 'Allagato da poco', '#1c1747']];
/** Worst condition among the kinds of the square of a tile: number in STEPS. */
export function wearAt(game, w, i) {
  const slot = game?.state.wear, x = i % w.size, y = (i / w.size) | 0; if (!slot?.cells || !w.net[i] && !w.under[i] && !w.bld[i]) return 0; const c = slot.cells[cellOf(game, x, y)]; if (!c) return 0; let low = 1001; for (const v of c) if (v >= 0 && v < low) low = v; return low > 1000 ? 0 : 1 + stepOf(low / 10);
}
/** Room left in the drains of the square of a tile: number in DRAINS. */
export function drainsAt(game, w, i) {
  const slot = game?.state.wear; if (!slot?.cells || !w.net[i] && !w.under[i] && !w.bld[i]) return 0; const k = cellOf(game, i % w.size, (i / w.size) | 0); return drainRoom(game).get(k) ?? 0;
}
const rgb = L => L.map(([, , c]) => [1, 3, 5].map(q => parseInt(c.slice(q, q + 2), 16))), A = rgb(STEPS), B = rgb(DRAINS);
const paint = (P, at) => (w, i, out) => { const g = home.game, k = g ? at(g, g.world.size === w.size ? g.world : w, i) : 0, c = P[k]; out[0] = c[0]; out[1] = c[1]; out[2] = c[2]; out[3] = k ? 232 : 90; };
export const paintWear = paint(A, wearAt), paintDrains = paint(B, drainsAt);

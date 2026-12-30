// E - La città che si consuma: what the two data maps show, tile by tile, for the page (src/render/life/legends.js) and as text (src/api/life/maps.js). Without three.js.
// Squares are shown as squares. `home.game` is the town on show, said by whoever draws it: a painter knows only the world.
import { cellOf, drainRoom } from './wear.js';
import { stepOf } from './wear-table.js';
export const home = { game: null };
/** [sign, name, colour], from the palest to the darkest: they read also without telling hues apart, and what is under 45 is hatched. */
export const STEPS = [['.', 'Niente da curare', '#ded6c4'], ['0', 'Come nuovo', '#cfe3c4'], ['1', 'In buono stato', '#8fc0a4'], ['2', 'Consumato', '#e0a94e'], ['3', 'Malandato', '#a4552f'], ['4', 'A pezzi', '#4d1f2b']];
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
const paint = (P, at, dark) => (w, i, out) => { const g = home.game, k = g ? at(g, g.world.size === w.size ? g.world : w, i) : 0, c = P[k], hatch = k >= dark && ((i % w.size) + ((i / w.size) | 0)) % 3 === 0 ? .62 : 1; out[0] = c[0] * hatch; out[1] = c[1] * hatch; out[2] = c[2] * hatch; out[3] = k ? 232 : 90; };
export const paintWear = paint(A, wearAt, 4), paintDrains = paint(B, drainsAt, 4);

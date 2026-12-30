// The map «Edifici storici» on the ground and on the small map (legends.js). The town is told by heritage.js; without three.js, because the page of the windows reads it too.
import { guarded, isOld, stateOf } from '../../core/life/heritage.js';
export const town = { game: null };
/** What a building is for this map, in the order of KEY: 0 recent, 1 old, 2 worn, 3 neglected, 4 restored, 5 protected. */
export const LOOKS = { new: 0, old: 1, worn: 2, neglected: 3, restored: 4 };
export const KEY = [['Meno di 40 anni', '#c9c0ac'], ['Antico', '#d9a066'], ['Segnato', '#a8703a'], ['Trascurato', '#6e2c22'], ['Restaurato', '#f0cf58'], ['Tutelato', '#2a6ea3']];
const RGB = KEY.map(([, c]) => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)));
export const lookFor = (game, b) => { const s = game.state, g = guarded(game, b), k = LOOKS[stateOf(s, b)]; return { k: k === 0 && isOld(s, b) ? 1 : k, g }; };
export function paint(w, i, out) {
  const id = w.bld[i], b = id && w.buildings.get(id), g = town.game; if (!b || !g) { out[0] = 222; out[1] = 214; out[2] = 196; out[3] = 80; return; } const { k, g: kept } = lookFor(g, b), c = RGB[kept && k !== 3 && k !== 4 ? 5 : k]; out[0] = c[0]; out[1] = c[1]; out[2] = c[2]; out[3] = k || kept ? 235 : 150;
}

// The map «Campi e colture» on the ground, on the small map and beside it (legends.js): eight colours and eight patterns, so that it can be read in grey and by a colour-blind eye. Without three.js, because the page of the windows reads it too.
import { inked } from '../../core/life/districts-palette.js';
/** By crop: name, colour, colour of the ink, pattern (districts-palette.js; -1 plain). Read at four tiles by four, the size of a field. */
export const TINTS = Object.freeze([null,
  ['Grano', '#e9bf3f', '#a5781a', 0], ['Orti', '#5e9c3a', '#d3e8a0', 2], ['Vigne', '#7b3b72', '#d99fce', 3], ['Ulivi', '#93a978', '#46573a', 4], ['Agrumi', '#ea8a35', '#8c3d10', 5], ['Serre', '#5b9dcc', '#ffffff', 6], ['Pascoli', '#c4dc97', '#6f9a45', 7], ['Incolto', '#cbb898', '#cbb898', -1],
]);
const rgb = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)), RGB = TINTS.map(q => q && [rgb(q[1]), rgb(q[2])]);
/** For a swatch of the key: colour with its pattern, as a background of the page. */
const swatch = ([, c, k, p]) => {
  const stripe = a => `repeating-linear-gradient(${a}deg, ${k} 0 2px, transparent 2px 5px)`, dots = `radial-gradient(circle at 50% 50%, ${k} 0 1.6px, transparent 2px) 0 0 / 6px 6px`;
  const ink = [stripe(45), stripe(-45), stripe(0), stripe(90), dots, `${stripe(0)}, ${stripe(90)}`, `${stripe(45)}, ${stripe(-45)}`, `repeating-linear-gradient(90deg, ${k} 0 3px, transparent 3px 6px) 0 50% / 100% 2px no-repeat`][p]; return ink ? `${ink}, ${c}` : c;
};
/** Name, colour, no sign, and the swatch with its pattern as a background: hud.js. */
export const KEY = TINTS.slice(1).map(q => [q[0], q[1], undefined, swatch(q)]);
export function paint(w, i, out) {
  const v = w.farm ? w.farm[i] & 15 : 0; if (!v || !RGB[v]) { const b = w.bld[i]; out[0] = b ? 176 : 222; out[1] = b ? 164 : 214; out[2] = b ? 148 : 196; out[3] = b ? 170 : 80; return; }
  const n = w.size, m = q => (q % 4 + 4) % 4, p = TINTS[v][3], c = RGB[v][p >= 0 && inked(p, (m(i % n - w.ox) + .5) / 4, (m(((i / n) | 0) - w.oy) + .5) / 4) ? 1 : 0]; out[0] = c[0]; out[1] = c[1]; out[2] = c[2]; out[3] = 235;
}

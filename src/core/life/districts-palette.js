// The thirty-two colours of the districts, each with a pattern of its own: colour alone never tells two of them apart (docs/VITA.md, 2.1). Used by the map, the labels, the windows and the texts for programs.
// Sixteen hues, first in a deep shade and then in a light one; two hues that look alike to a colour-blind eye never have the same.

/** 0 slanting, 1 slanting the other way, 2 level lines, 3 upright lines, 4 dots, 5 squares, 6 crossed, 7 short dashes. */
export const PATTERNS = ['righe oblique', 'righe oblique inverse', 'righe orizzontali', 'righe verticali', 'punti', 'quadretti', 'righe incrociate', 'trattini'];
const HUES = [
  ['corallo', '#c4473a', '#f09a8c'], ['mare', '#1f6fae', '#83bfec'], ['oliva', '#6d7a16', '#bcc760'], ['viola', '#7a4fb0', '#bfa1ea'], ['ruggine', '#a9581c', '#eba873'], ['turchese', '#0f7f86', '#6cced2'], ['rosa', '#b83a78', '#ee9cc4'], ['bosco', '#2f7d3f', '#8bd096'],
  ['ocra', '#94700b', '#e2be4e'], ['indaco', '#4a58b4', '#a3aef2'], ['prugna', '#8e3f8e', '#dc9ddb'], ['menta', '#12805f', '#78d3b0'], ['mattone', '#8f3b2c', '#d99a86'], ['ardesia', '#4b6272', '#a5bccb'], ['muschio', '#4f7a22', '#a3d06f'], ['cacao', '#74533a', '#c9a88c'],
];
const INK = [0, 1, 2, 3, 4, 5, 6, 7, 3, 2, 1, 4, 6, 0, 5, 7]; // hues that look alike are far apart here
/** [{ css, rgb: [r, g, b], name, pattern }], by the number a district keeps. */
export const COLOURS = Array.from({ length: 32 }, (_, k) => { const light = k >= 16, [name, deep, pale] = HUES[k % 16], css = light ? pale : deep; return Object.freeze({ css, rgb: [1, 3, 5].map(i => parseInt(css.slice(i, i + 2), 16)), name: light ? `${name} chiaro` : name, pattern: (INK[k % 16] + (light ? 4 : 0)) % 8 }); });

const lab = COLOURS.map(({ rgb }) => { const [r, g, b] = rgb.map(v => (v / 255) ** 2.2), l = Math.cbrt(.4122 * r + .5363 * g + .0515 * b), m = Math.cbrt(.2119 * r + .6807 * g + .1074 * b), s = Math.cbrt(.0883 * r + .2817 * g + .63 * b); return [.2105 * l + .7936 * m - .0041 * s, 1.978 * l - 2.4286 * m + .4506 * s, .0259 * l + .7828 * m - .8087 * s]; });
/** How different two of them are, 0 for the same. Same pattern counts as nearer. */
export const apart = (a, b) => (a === b ? 0 : Math.hypot(...lab[a].map((v, k) => (v - lab[b][k]) * (k ? 1 : .7))) * (COLOURS[a].pattern === COLOURS[b].pattern ? .5 : 1));
/** The colour for a new district: one nobody has while there are any, the farthest from those around it, then from all the others. */
export function chooseColour(near, used) {
  let best = 0, score = -1; for (let k = 0; k < COLOURS.length; k++) { const far = l => { let d = .4; for (const q of l) d = Math.min(d, apart(k, q)); return d; }, s = (used.has(k) ? 0 : 10) + far(near) * 3 + far(used); if (s > score + 1e-9) { score = s; best = k; } } return best;
}
/** Is the pattern of a colour inked at this point? u, v run 0..1 over a cell of the pattern. One rule for the ground, the small map and the swatches. */
export function inked(pattern, u, v) {
  const f = t => t - Math.floor(t);
  switch (pattern) { case 0: return f(u + v) < .3; case 1: return f(u - v + 1) < .3; case 2: return v < .3; case 3: return u < .3; case 4: return Math.hypot(u - .5, v - .5) < .3; case 5: return u < .22 || v < .22; case 6: return f(u + v) < .2 || f(u - v + 1) < .2; default: return v < .3 && u < .6; }
}

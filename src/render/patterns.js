// The small drawings that cover walls and roofs (windows, roof tiles, masonry, corrugated sheet, solar cells, paving), painted once into the
// layers of one texture. A pixel of a building then costs one look-up instead of a long calculation, and mip maps thin the drawing out from afar.
import { DataArrayTexture, RGBAFormat, UnsignedByteType, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping } from 'three';
import { rng } from './builder.js';

export const RES = 128, PLAIN = 0, FACADE = 1, CLOSED = 15, TILES = 16, STONE = 17, RIBBED = 18, SOLAR = 19, PAVE = 20, LAYERS = 21;
const cl = v => v < 0 ? 0 : v > 1 ? 1 : v, ss = (a, b, v) => { const t = cl((v - a) / (b - a)); return t * t * (3 - 2 * t); }, fr = v => v - Math.floor(v), E = .9 / RES;
const band = (v, a, b, e = E) => ss(a - e, a + e, v) * (1 - ss(b - e, b + e, v)), step = (a, v) => v >= a ? 1 : 0, under = (e, v) => 1 - ss(e - E, e + E, v);
/** Drawing of one window cell, (x, y) in 0..1 with y upwards: [glass, frame, painted part, darkening]. */
export const WINDOWS = [
  (x, y) => { const w = band(x, .32, .68) * band(y, .22, .78), a = band(x, .14, .86) * band(y, .21, .79) * (1 - w); return [w, band(x, .28, .72) * band(y, .15, .21), a, a * .35 * step(.5, fr(y * 14))]; }, // shutters open
  (x, y) => { const f = (hw, lo, r) => y < .55 ? band(x, .5 - hw, .5 + hw) * ss(lo - E, lo + E, y) : under(r, Math.hypot(x - .5, (y - .55) * .8)), w = f(.2, .16, .2), o = f(.26, .1, .26); return [w, o * (1 - w), 0, 0]; }, // arch
  (x, y) => { const w = band(y, .3, .8), f = under(.03, Math.min(x, 1 - x)) * w; return [w * (1 - f), f, band(y, .8, .92), 0]; }, // ribbon
  (x, y) => { const l = Math.max(under(.04, Math.min(x, 1 - x)), under(.06, Math.min(y, 1 - y))); return [1 - l, 0, l, 0]; }, // curtain wall
  (x, y) => { const g = band(x, .1, .9) * band(y, .08, .62), f = band(x, .47, .53) * g, a = band(y, .66, .9); return [g * (1 - f), f, a, a * .45 * step(.5, fr(x * 5))]; }, // shop front
  (x, y) => { const g = band(x, .12, .88) * band(y, .25, .85), l = Math.max(ss(.40, .46, Math.abs(fr(x * 4) - .5)), ss(.40, .46, Math.abs(fr(y * 4) - .5))); return [g * (1 - l), 0, g * l, 0]; }, // small panes
  (x, y) => { const w = band(x, .34, .66) * band(y, .35, .7); return [w, band(x, .28, .72) * band(y, .28, .77) * (1 - w), 0, 0]; },
  (x, y) => { let g = band(x, .24, .76) * band(y, .06, .8), f = band(x, .48, .52) * g; g *= 1 - f; const a = band(x, .08, .92) * Math.max(band(y, .36, .42), band(y, .02, .38) * step(.6, fr(x * 14))); return [g * (1 - a), f * (1 - a), a, 0]; }, // balcony
  (x, y) => { let g = 0, f = 0; for (const [a, b] of [[.5, .5]]) { const r = Math.hypot(x - a, (y - b) * 1.15); g = Math.max(g, under(.34, r)); f = Math.max(f, under(.42, r)); } return [g, f * (1 - g), 0, 0]; }, // round cells
  (x, y) => { const r = Math.hypot(x - .5, y - .5), g = under(.2, r); return [g, under(.28, r) * (1 - g), 0, 0]; }, // porthole
  (x, y) => { const m = y < .6 ? band(x, .18, .82) : under(.32, Math.hypot(x - .5, y - .6)); return [m > .5 && y < .5 && band(x, .32, .68) > .5 ? .5 : 0, 0, 0, m * .62]; }, // arcade
  (x, y) => { const m = band(x, .3, .7) * under(.72, y); return [0, band(x, .25, .75) * under(.78, y) * (1 - m), m, 0]; }, // door
  (x, y) => { const m = band(x, .1, .9) * under(.8, y); return [0, 0, m, m * .25 * step(.5, fr(y * 9))]; }, // roller gate
  (x, y) => { const g = band(x, .3, .7) * band(y, .35, .72), f = g * step(.55, fr(x * 10)); return [g * (1 - f), f, 0, 0]; }, // bars
];
/** Shades of the 8 x 8 cells of a material; the shader multiplies by 1.5 what is stored here. */
export const COVER = {
  [TILES]: (x, y, t) => { const r = Math.abs(fr(x) - .5) * 2; return (.78 + .3 * (1 - r * r)) * (.82 + .24 * fr(y)) * (.86 + .28 * t(Math.floor(x), Math.floor(y))); },
  [STONE]: (x, y, t) => { x += .5 * (Math.floor(y) & 1); const l = Math.max(ss(.42, .49, Math.abs(fr(x) - .5)), ss(.38, .46, Math.abs(fr(y) - .5))); return (.84 + .28 * t(Math.floor(x), Math.floor(y))) * (1 - .25 * l); },
  [RIBBED]: x => .8 + .3 * Math.abs(fr(x) - .5) * 2,
  [SOLAR]: (x, y) => Math.max(ss(.42, .47, Math.abs(fr(x) - .5)), ss(.42, .47, Math.abs(fr(y) - .5))) / 1.5,
  [PAVE]: (x, y, t) => { const l = Math.max(ss(.43, .48, Math.abs(fr(x) - .5)), ss(.43, .48, Math.abs(fr(y) - .5))); return (.9 + .16 * t(Math.floor(x), Math.floor(y))) * (1 - .16 * l); },
};
let data = null, full = false;
/** The pixels are worked out once and shared by every game and every renderer. */
export function patternData() { const it = patternSteps(); while (!it.next().done); return data; }
/** The same work a layer at a time, for the loading screen; the texture made meanwhile holds the array that is being filled. */
export function* patternSteps() {
  if (full) return; data ??= new Uint8Array(LAYERS * RES * RES * 4).fill(255); const put = (l, fn) => { for (let j = 0, o = l * RES * RES * 4; j < RES; j++) for (let i = 0; i < RES; i++, o += 4) { const v = fn((i + .5) / RES, (j + .5) / RES); for (let k = 0; k < 4; k++) data[o + k] = v[k] * 255 + .5 | 0; } };
  for (let i = 0; i < WINDOWS.length; i++) { put(FACADE + i, WINDOWS[i]); yield; } put(CLOSED, (x, y) => { const [w, f, a] = WINDOWS[0](x, y), c = Math.max(w, a); return [0, f, c, c * .35 * step(.5, fr(y * 14))]; });
  const r = rng(41), T = Array.from({ length: 64 }, () => r()), t = (x, y) => T[(y & 7) * 8 + (x & 7)]; for (const l in COVER) { yield; put(+l, (x, y) => { const v = cl(COVER[l](x * 8, y * 8, t) / 1.5); return [v, v, v, 1]; }); } full = true;
}
export function patternTexture(aniso = 4, lazy = false) { const t = new DataArrayTexture(data ??= new Uint8Array(LAYERS * RES * RES * 4).fill(255), RES, RES, LAYERS); if (!lazy) patternData(); t.format = RGBAFormat; t.type = UnsignedByteType; t.magFilter = LinearFilter; t.minFilter = LinearMipmapLinearFilter; t.wrapS = t.wrapT = RepeatWrapping; t.generateMipmaps = true; t.anisotropy = aniso; t.needsUpdate = true; return t; }

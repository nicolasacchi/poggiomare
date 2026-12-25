// 2D nautical-chart painter shared by title preview, minimap and data maps.
import { NET } from '../core/constants.js';
import { overlayColor, LEGENDS, ZONE_COLORS } from '../render/overlay.js';
const css = v => '#' + v.toString(16).padStart(6, '0');
export const ZONE_COL = ZONE_COLORS.map(css);
const cat = (...a) => ({ cat: a }), f = (lo, hi) => ({ field: true, lo, hi });
export const MAP_META = {
  zones: cat(...['Residenziale bassa', 'Residenziale alta', 'Commerciale bassa', 'Commerciale alta', 'Industriale leggera', 'Industriale pesante', 'Porto', 'Aeroporto'].map((n, i) => [n, ZONE_COL[i + 1]])),
  power: cat(['Alimentato', '#f2c448'], ['Edificio al buio', '#be3a2e'], ['Zona al buio', '#d6a08c'], ['Linea staccata', '#78645a']), water: cat(['Servito', '#4a96d0'], ['Edificio a secco', '#be3a2e'], ['Zona a secco', '#d6a08c'], ['Tubo vuoto', '#78645a']),
  traffic: f('Scorrevole', 'Bloccato'), pollution: f('Aria pulita', 'Malsana'), value: f('Economico', 'Pregiato'), crime: f('Sicuro', 'Pericoloso'), police: f('Scoperto', 'Presidiato'), fire: f('Scoperto', 'Presidiato'), fireRisk: f('Basso', 'Alto'), health: f('Assente', 'Ottima'), education: f('Assente', 'Ottima'),
  density: f('Rado', 'Affollato'), growth: f('Declino', 'Crescita'), transit: f('Lontano', 'Ben servito'), waste: f('Pulito', 'Sporco'),
};
export const rgb = hx => { const n = parseInt(hx.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
export function rampAt(ramp, t) { const x = Math.max(0, Math.min(0.9999, t)) * (ramp.length - 1), i = x | 0, k = x - i, a = rgb(ramp[i]), b = rgb(ramp[i + 1]); return [0, 1, 2].map(j => a[j] + (b[j] - a[j]) * k); }
// Colour-blind safe ramps: monotone lightness, blue-yellow axis only. Installed into the renderer's shared legend table.
const SAFE = ['#fdf3c4', '#e5c35e', '#a99a62', '#5b6b84', '#12305e'], SAFE_DIV = ['#a8520c', '#e8a860', '#ece4d2', '#7fb0cf', '#174f86'], base = Object.fromEntries(Object.entries(LEGENDS).map(([k, l]) => [k, l.ramp]));
export function setColourSafe(on) { for (const k in LEGENDS) LEGENDS[k].ramp = on ? t => rampAt(k === 'growth' ? SAFE_DIV : SAFE, t) : base[k]; }
let off;
/** Paint the whole world one pixel per tile, then scale. mode: overlay id. */
export function paintMap(canvas, w, { mode = 'none', contours = false, px = canvas.width } = {}) {
  off ||= document.createElement('canvas'); const n = w.size, big = contours ? (px > 700 ? 8 : 5) : 1, N = n * big; off.width = off.height = N;
  const c = off.getContext('2d'), img = c.createImageData(N, N), d = img.data, meta = MAP_META[mode], oc = [0, 0, 0, 0], muted = !!meta, S = n + 1, ht = w.height, sl = w.seaLevel;
  // chart mode: bilinear masks give soft coasts, rivers and wood edges instead of tile steps
  const soft = (a, X, Y, cap) => { const fx = X / big - 0.5, fy = Y / big - 0.5, x0 = Math.max(0, Math.floor(fx)), y0 = Math.max(0, Math.floor(fy)), x1 = Math.min(n - 1, x0 + 1), y1 = Math.min(n - 1, y0 + 1), u = Math.max(0, fx - x0), v = Math.max(0, fy - y0), g = (x, y) => Math.min(cap, a[y * n + x]) / cap; return (g(x0, y0) * (1 - u) + g(x1, y0) * u) * (1 - v) + (g(x0, y1) * (1 - u) + g(x1, y1) * u) * v; };
  for (let Y = 0; Y < N; Y++) for (let X = 0; X < N; X++) {
    const x = (X / big) | 0, y = (Y / big) | 0, i = y * n + x, u = (X % big) / big, v = (Y % big) / big, a = ht[y * S + x], b = ht[y * S + x + 1], e = ht[(y + 1) * S + x], g = ht[(y + 1) * S + x + 1];
    const z = (a * (1 - u) + b * u) * (1 - v) + (e * (1 - u) + g * u) * v; let col; const wet = contours ? soft(w.water, X, Y, 1) : w.water[i];
    if (wet > 0.5) { const dep = Math.max(0, sl - z); col = (w.water[i] || (contours ? 1 : 0)) !== 2 ? [168 - dep * 21, 203 - dep * 16, 214 - dep * 11] : [122, 178, 205]; }
    else {
      const k = Math.max(0, z - sl) / 14, sh = (a - g) * 9 + (a - b) * 4; col = muted ? [236 - k * 26 + sh, 229 - k * 30 + sh, 211 - k * 36 + sh] : [226 - k * 40 + sh, 220 - k * 62 + sh, 178 - k * 66 + sh];
      const tr = muted ? 0 : contours ? soft(w.trees, X, Y, 4) + ((X * 7 + Y * 13) % 5) * 0.02 : w.trees[i]; if (tr > (contours ? 0.3 : 0)) { const q = contours ? 0.42 + tr * 0.3 : Math.min(1, 0.45 + tr * 0.09); col = [col[0] + (108 - col[0]) * q, col[1] + (142 - col[1]) * q, col[2] + (94 - col[2]) * q]; }
      if (contours && Math.floor(z) !== Math.floor((a * (1 - u) + b * u) * (1 - Math.min(1, v + 0.25)) + (e * (1 - u) + g * u) * Math.min(1, v + 0.25))) col = col.map(q => q - 24);
    }
    if (contours && wet > 0.4 && wet <= 0.5) col = [88, 108, 118];
    const net = w.net[i], bld = w.bld[i];
    if (!meta) {
      if (w.zone[i]) { const q = rgb(ZONE_COL[w.zone[i]]), f = bld ? 0.95 : 0.55; col = [0, 1, 2].map(k => col[k] * (1 - f) + q[k] * f - (bld ? 22 : 0)); } else if (bld) col = [178, 84, 58];
      if (net & (NET.ROAD | NET.HIGHWAY | NET.RAMP)) col = net & NET.HIGHWAY ? [52, 52, 60] : [104, 100, 98]; else if (net & NET.RAIL) col = [92, 62, 48]; else if (net & NET.TRAM) col = [128, 92, 72];
      if (w.hazard[i]) col = [214, 52, 30];
    } else { overlayColor(w, mode, i, oc); const q = w.water[i] && !net && !bld ? 0.12 : oc[3] / 255 * 0.92; col = [0, 1, 2].map(j => col[j] * (1 - q) + oc[j] * q); if (net & 11 && mode !== 'traffic') col = col.map(v => v * 0.8); }
    const o = (Y * N + X) * 4; d[o] = col[0]; d[o + 1] = col[1]; d[o + 2] = col[2]; d[o + 3] = 255;
  }
  c.putImageData(img, 0, 0); const k = canvas.getContext('2d'); k.imageSmoothingEnabled = contours; k.drawImage(off, 0, 0, px, px);
}

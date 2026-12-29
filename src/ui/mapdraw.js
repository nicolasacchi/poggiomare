// 2D nautical-chart painter shared by title preview, minimap and data maps.
import { NET } from '../core/constants.js';
import { MODERN_MAPS } from './modern/glyphs.js';
import { overlayColor, LEGENDS, ZONE_COLORS } from '../render/overlay.js';
import { LIFE_META } from '../render/life/legends.js';
export const css = v => '#' + v.toString(16).padStart(6, '0');
export const ZONE_COL = ZONE_COLORS.map(css);
const ZONE_NAMES = ['Case basse', 'Case alte', 'Botteghe', 'Uffici e negozi', 'Officine', 'Fabbriche', 'Porto', 'Aeroporto'];
const UTILITY_NAMES = { power: ['Alimentato', 'Edificio al buio', 'Zona al buio', 'Linea staccata'], water: ['Servito', 'Edificio a secco', 'Zona a secco', 'Tubo vuoto'] };
/** The renderer's colours of the two networks, in the order of their names, and the ones told apart by lightness as well as by hue. */
export const PLAIN = { power: [0xf2c448, 0xbe3a2e, 0xd6a08c, 0x78645a], water: [0x4a96d0, 0xbe3a2e, 0xd6a08c, 0x78645a] };
export const SAFE_NET = { power: [0xf9d93c, 0x091467, 0x6fb1ca, 0xa04428], water: [0x4569dc, 0x2e0709, 0xcbde98, 0xa86c8b] };
export const SAFE_ZONES = [0, 0xf0a260, 0x921d00, 0x54a3fc, 0x0030c0, 0x9c92aa, 0x662d7a, 0x030417, 0xffffd7], PLAIN_ZONES = [...ZONE_COLORS];
const cat = (...a) => ({ cat: a }), f = (lo, hi) => ({ field: true, lo, hi });
export const MAP_META = {
  ...MODERN_MAPS, ...LIFE_META,
  zones: cat(...ZONE_NAMES.map((n, i) => [n, ZONE_COL[i + 1]])), power: cat(...UTILITY_NAMES.power.map((n, i) => [n, css(PLAIN.power[i])])), water: cat(...UTILITY_NAMES.water.map((n, i) => [n, css(PLAIN.water[i])])),
  traffic: f('Scorrevole', 'Bloccato'), pollution: f('Aria pulita', 'Malsana'), value: f('Economico', 'Pregiato'), crime: f('Sicuro', 'Pericoloso'), police: f('Scoperto', 'Presidiato'), fire: f('Scoperto', 'Presidiato'), fireRisk: f('Basso', 'Alto'), health: f('Assente', 'Ottima'), education: f('Assente', 'Ottima'),
  density: f('Rado', 'Affollato'), growth: f('Declino', 'Crescita'), transit: f('Lontano', 'Ben servito'), waste: f('Pulito', 'Sporco'),
};
export const rgb = hx => { const n = parseInt(hx.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
export function rampAt(ramp, t) { const x = Math.max(0, Math.min(0.9999, t)) * (ramp.length - 1), i = x | 0, k = x - i, a = rgb(ramp[i]), b = rgb(ramp[i + 1]); return [0, 1, 2].map(j => a[j] + (b[j] - a[j]) * k); }
// Colour-blind safe ramps: monotone lightness, blue-yellow axis only. Installed into the renderer's shared legend table.
const SAFE = ['#fdf3c4', '#e5c35e', '#a99a62', '#5b6b84', '#12305e'], SAFE_DIV = ['#a8520c', '#e8a860', '#ece4d2', '#7fb0cf', '#174f86'], base = Object.fromEntries(Object.entries(LEGENDS).map(([k, l]) => [k, l.ramp]));
export function setColourSafe(on) {
  for (const k in LEGENDS) LEGENDS[k].ramp = on ? t => rampAt(k === 'growth' ? SAFE_DIV : SAFE, t) : base[k];
  safe = on; (on ? SAFE_ZONES : PLAIN_ZONES).forEach((c, i) => { ZONE_COLORS[i] = c; ZONE_COL[i] = css(c); ZRGB[i] = rgb(ZONE_COL[i]); }); MAP_META.zones.cat.forEach((q, i) => { q[1] = ZONE_COL[i + 1]; }); for (const k of ['power', 'water']) MAP_META[k].cat.forEach((q, i) => { q[1] = css((on ? SAFE_NET : PLAIN)[k][i]); });
}
let safe = false; const SWAP = Object.fromEntries(['power', 'water'].map(k => [k, new Map(PLAIN[k].map((c, i) => [c, rgb(css(SAFE_NET[k][i]))]))]));
/** The renderer's colour of a tile, translated when safe colours are asked for. */
export function tint(mode, c) { const to = safe && SWAP[mode]?.get(c[0] << 16 | c[1] << 8 | c[2]); if (to) { c[0] = to[0]; c[1] = to[1]; c[2] = to[2]; } return c; }
/** The city's own data layer goes through the same translation: `maps` is the renderer's TileMaps, new with every town. */
export function tintLayer(maps) {
  if (!maps?.paint || maps.tinted) return; maps.tinted = true; const paint = maps.paint.bind(maps), c = [0, 0, 0];
  maps.paint = () => { paint(); if (!safe || !SWAP[maps.overlay]) return; const d = maps.over.image.data; for (let i = 0; i < d.length; i += 4) { c[0] = d[i]; c[1] = d[i + 1]; c[2] = d[i + 2]; tint(maps.overlay, c); d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; } maps.over.needsUpdate = true; };
}
const ZRGB = ZONE_COL.map(rgb), LAYER = typeof document === 'undefined' ? null : document.createElement('canvas'), oc = [0, 0, 0, 0]; let ctx, img;
const surface = (W, H) => { if (!img || img.width !== W || img.height !== H) { LAYER.width = W; LAYER.height = H; ctx = LAYER.getContext('2d'); img = ctx.createImageData(W, H); } return img.data; };
/** Pure: where the land lies on a square map: true proportions, in the middle. side: tiles across; dx, dy: empty tiles at the edges. */
export const mapFrame = w => { const side = Math.max(w.w, w.h); return { side, dx: (side - w.w) / 2, dy: (side - w.h) / 2 }; };
/** Pure: a place of the frame on the map, 0..1, and back. What falls outside the land is brought to its edge. */
export const tileToMap = (w, x, y) => { const f = mapFrame(w); return { u: (x - w.x0 + f.dx) / f.side, v: (y - w.y0 + f.dy) / f.side }; };
export const mapToTile = (w, u, v) => { const f = mapFrame(w); return { x: Math.max(w.x0, Math.min(w.x1, u * f.side - f.dx + w.x0)), y: Math.max(w.y0, Math.min(w.y1, v * f.side - f.dy + w.y0)) }; };
/** Paint the land of a world, then scale. mode: overlay id; contours: the slower drawn chart of the title and the preview. */
export function paintMap(canvas, w, { mode = 'none', contours = false, px = canvas.width } = {}) {
  const big = Math.max(w.w, w.h) > 1024; if (contours && !big) chart(w, px); else tiles(w, mode, big ? Math.ceil(Math.max(w.w, w.h) / 768) : 1);
  const k = canvas.getContext('2d'); k.imageSmoothingEnabled = contours || Math.max(w.w, w.h) > px; const f = mapFrame(w), z = px / f.side; if (f.dx || f.dy) k.clearRect(0, 0, px, px); k.drawImage(LAYER, 0, 0, LAYER.width, LAYER.height, f.dx * z, f.dy * z, w.w * z, w.h * z);
}
// one pixel per tile, plain numbers only: it runs while the game does. each: on a very wide land one pixel for so many tiles a side, and what is built in them shows
function tiles(w, mode, each = 1) {
  if (each > 1) return squares(w, mode, each);
  const d = surface(w.w, w.h); draw(w, mode, d, 1); ctx.putImageData(img, 0, 0);
}
function squares(w, mode, each) { const d = surface(Math.ceil(w.w / each), Math.ceil(w.h / each)); draw(w, mode, d, each); ctx.putImageData(img, 0, 0); }
function draw(w, mode, d, each) {
  const n = w.size, meta = MAP_META[mode], S = n + 1, ht = w.height, sl = w.seaLevel, { water, trees, net: nets, bld: blds, zone, hazard } = w;
  for (let Y = w.y0, o = 0; Y < w.y1; Y += each) for (let X = w.x0; X < w.x1; X += each, o += 4) {
    let x = X, y = Y; for (let k = 0; k < each && each > 1 && X + k < w.x1 && Y + k < w.y1; k++) { const j = (Y + k) * n + X + k; if (blds[j] || nets[j] || zone[j] || hazard[j]) { x = X + k; y = Y + k; break; } }
    const i = y * n + x, q = y * S + x, z = ht[q], net = nets[i], bld = blds[i], wet = water[i]; let r, g, b;
    if (wet) { if (wet === 2) { r = 122; g = 178; b = 205; } else { const dep = Math.max(0, sl - z); r = 168 - dep * 21; g = 203 - dep * 16; b = 214 - dep * 11; } }
    else {
      const k = Math.max(0, z - sl) / 14, sh = (z - ht[q + S + 1]) * 9 + (z - ht[q + 1]) * 4;
      if (meta) { r = 236 - k * 26 + sh; g = 229 - k * 30 + sh; b = 211 - k * 36 + sh; }
      else { r = 226 - k * 40 + sh; g = 220 - k * 62 + sh; b = 178 - k * 66 + sh; const t = trees[i]; if (t) { const f = Math.min(1, 0.45 + t * 0.09); r += (108 - r) * f; g += (142 - g) * f; b += (94 - b) * f; } }
    }
    if (!meta) {
      const zn = zone[i];
      if (zn) { const c = ZRGB[zn], f = bld ? 0.95 : 0.55, m = bld ? 22 : 0; r = r * (1 - f) + c[0] * f - m; g = g * (1 - f) + c[1] * f - m; b = b * (1 - f) + c[2] * f - m; } else if (bld) { r = 178; g = 84; b = 58; }
      if (net & NET.HIGHWAY) { r = g = 52; b = 60; } else if (net & (NET.ROAD | NET.RAMP)) { r = 104; g = 100; b = 98; } else if (net & NET.RAIL) { r = 92; g = 62; b = 48; } else if (net & NET.TRAM) { r = 128; g = 92; b = 72; }
      if (hazard[i]) { r = 214; g = 52; b = 30; }
    } else {
      overlayColor(w, mode, i, oc); if (safe) tint(mode, oc); const f = wet && !net && !bld ? 0.12 : oc[3] / 255 * 0.92; r = r * (1 - f) + oc[0] * f; g = g * (1 - f) + oc[1] * f; b = b * (1 - f) + oc[2] * f;
      if (net & (NET.ROAD | NET.HIGHWAY | NET.RAMP) && mode !== 'traffic') { r *= 0.8; g *= 0.8; b *= 0.8; }
    }
    d[o] = r; d[o + 1] = g; d[o + 2] = b; d[o + 3] = 255;
  }
}
/** Heights softened twice, so that the drawn relief has no tile steps. */
export function softHeights(h, S) {
  let a = Float32Array.from(h), b = new Float32Array(a.length);
  for (let r = 0; r < 2; r++) { for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { let s = 0, c = 0; for (let j = Math.max(0, y - 1); j <= Math.min(S - 1, y + 1); j++) for (let i = Math.max(0, x - 1); i <= Math.min(S - 1, x + 1); i++) { s += a[j * S + i]; c++; } b[y * S + x] = s / c; } [a, b] = [b, a]; }
  return a;
}
function chart(w, px) {
  const n = w.size, big = px > 700 ? 8 : 5, W = w.w * big, T = w.h * big, d = surface(W, T), S = n + 1, H = softHeights(w.height, S), sl = w.seaLevel, L = new Float32Array(S * S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const q = y * S + x; L[q] = ((H[q - (x > 0)] - H[q + (x < n)]) + (H[q - (y > 0) * S] - H[q + (y < n) * S])) * 13; }
  // bilinear masks give soft coasts, rivers and wood edges
  const soft = (a, X, Y, cap) => { const fx = X / big - 0.5, fy = Y / big - 0.5, x0 = Math.max(0, Math.floor(fx)), y0 = Math.max(0, Math.floor(fy)), x1 = Math.min(n - 1, x0 + 1), y1 = Math.min(n - 1, y0 + 1), u = Math.max(0, fx - x0), v = Math.max(0, fy - y0); return ((Math.min(cap, a[y0 * n + x0]) * (1 - u) + Math.min(cap, a[y0 * n + x1]) * u) * (1 - v) + (Math.min(cap, a[y1 * n + x0]) * (1 - u) + Math.min(cap, a[y1 * n + x1]) * u) * v) / cap; };
  const mix = (a, q, u, v) => (a[q] * (1 - u) + a[q + 1] * u) * (1 - v) + (a[q + S] * (1 - u) + a[q + S + 1] * u) * v; let up = new Int16Array(W), row = new Int16Array(W);
  for (let Y = 0, o = 0; Y < T; Y++) {
    const y = w.y0 + (Y / big | 0), v = Y % big / big; let left = 0;
    for (let X = 0; X < W; X++, o += 4) {
      const x = w.x0 + (X / big | 0), q = y * S + x, u = X % big / big, z = mix(H, q, u, v), wet = soft(w.water, X + w.x0 * big, Y + w.y0 * big, 1), lev = Math.floor((z - sl) / 2); let r, g, b;
      if (wet > 0.5) { if (w.water[y * n + x] === 2) { r = 122; g = 178; b = 205; } else { const dep = Math.max(0, sl - z); r = 168 - dep * 21; g = 203 - dep * 16; b = 214 - dep * 11; } }
      else if (wet > 0.4) { r = 88; g = 108; b = 118; }
      else {
        const k = Math.max(0, z - sl) / 14, sh = mix(L, q, u, v), t = soft(w.trees, X + w.x0 * big, Y + w.y0 * big, 4) + (X * 7 + Y * 13) % 5 * 0.02; r = 226 - k * 40 + sh; g = 220 - k * 62 + sh; b = 178 - k * 66 + sh;
        if (t > 0.3) { const f = 0.42 + t * 0.3; r += (108 - r) * f; g += (142 - g) * f; b += (94 - b) * f; }
        if (X && Y && (lev !== left || lev !== up[X])) { r -= 24; g -= 24; b -= 24; }
      }
      left = row[X] = lev; d[o] = r; d[o + 1] = g; d[o + 2] = b; d[o + 3] = 255;
    }
    [up, row] = [row, up];
  }
  ctx.putImageData(img, 0, 0);
}

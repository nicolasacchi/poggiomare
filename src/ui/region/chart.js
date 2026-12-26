// The drawn chart of the gulf: coast, shoals and relief painted once on a canvas, then lots, portraits of the towns and the ways between them as line drawings on top.
// Everything is worked out from the name of the region and from the figures of the towns: the same gulf looks the same on every screen.
import { s } from '../dom.js';
const mix = (a, b, t) => a + (b - a) * t, ease = t => t * t * (3 - 2 * t);
export function seedOf(text) { let v = 2166136261; for (const c of String(text)) v = Math.imul(v ^ c.codePointAt(0), 16777619); return v >>> 0; }
const grain = (x, y, k) => { let q = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(k, 2147483647 ^ 0x5bd1e995); q = Math.imul(q ^ (q >>> 13), 1274126177); return ((q ^ (q >>> 16)) >>> 0) / 4294967296; };
/** A small stream of numbers for the portraits. */
export const stream = seed => { let v = seed >>> 0 || 1; return () => { v = Math.imul(v ^ (v >>> 15), 2246822507) + 0x9e3779b9 | 0; const q = Math.imul(v ^ (v >>> 13), 3266489909); return ((q ^ (q >>> 16)) >>> 0) / 4294967296; }; };
function noise(x, y, k) { const x0 = Math.floor(x), y0 = Math.floor(y), u = ease(x - x0), v = ease(y - y0); return mix(mix(grain(x0, y0, k), grain(x0 + 1, y0, k), u), mix(grain(x0, y0 + 1, k), grain(x0 + 1, y0 + 1, k), u), v) - 0.5; }
/** Pure: height of the ground at a point measured in lots. Above zero it is land. Every lot has ground of its own; the bay opens to the south. */
export function ground(w, h, seed) {
  const k = seed % 9973, open = 0.32 + (seed % 37) / 100;
  return (x, y) => {
    const n = noise(x * 1.7 + 9, y * 1.7 + 4, k) * 0.62 + noise(x * 4.1, y * 4.1, k + 1) * 0.3 + noise(x * 9.3, y * 9.3, k + 2) * 0.13;
    const cx = Math.min(w - 1, Math.max(0, Math.floor(x))) + 0.5, cy = Math.min(h - 1, Math.max(0, Math.floor(y))) + 0.5, dx = Math.abs(x - cx), dy = Math.abs(y - cy), d = Math.pow(dx ** 3 + dy ** 3, 1 / 3);
    const coast = Math.max(0, 0.42 - y, 0.3 - x, 0.3 - (w - x)) * 1.5, bay = 0.95 * Math.exp(-(((x - w * open) / (w * 0.27)) ** 2) - ((y - h) / (h * 0.6)) ** 2);
    return Math.max((0.4 - d) * 1.55 + n * 0.42, 0.19 + coast - bay + n * 0.85);
  };
}
const cache = new Map();
/** Paints the chart of a region w x h lots on a canvas. Kept, so that opening the window again costs nothing. */
export function paintGulf(canvas, w, h, seed, cell = Math.min(150, Math.floor(720 / Math.max(w, h)))) {
  const key = `${w}x${h}:${seed}:${cell}`; canvas.width = w * cell; canvas.height = h * cell; const c = canvas.getContext('2d'); let img = cache.get(key);
  if (!img) {
    const W = w * cell, H = h * cell, f = ground(w, h, seed), z = new Float32Array((W + 1) * (H + 1)); img = c.createImageData(W, H); const d = img.data;
    for (let y = 0, i = 0; y <= H; y++) for (let x = 0; x <= W; x++, i++) z[i] = f(x / cell, y / cell);
    for (let y = 0, o = 0; y < H; y++) for (let x = 0; x < W; x++, o += 4) {
      const i = y * (W + 1) + x, v = z[i], e = z[i + 1], b = z[i + W + 1], cross = l => (v > l) !== (e > l) || (v > l) !== (b > l); let r, g, l;
      if (v <= 0) { const q = Math.min(1, -v / 0.5); r = 174 - q * 44; g = 207 - q * 34; l = 216 - q * 22; if (cross(-0.05) || cross(-0.13)) { r -= 22; g -= 17; l -= 12; } }
      else { const q = Math.min(1, v / 0.75), sh = Math.max(-16, Math.min(16, ((v - e) + (v - b)) * 460)), wood = noise(x / cell * 6 + 3, y / cell * 6, 77) + noise(x / cell * 23, y / cell * 23, 78) * 0.5; r = 230 - q * 26 + sh; g = 222 - q * 38 + sh; l = 184 - q * 40 + sh; if (v > 0.07 && wood > 0.17) { const t = Math.min(0.5, (wood - 0.17) * 3.4); r = mix(r, 120, t); g = mix(g, 150, t); l = mix(l, 98, t); } if (cross(0.16) || cross(0.32) || cross(0.48)) { r -= 20; g -= 20; l -= 18; } }
      if (cross(0)) { r = 52; g = 76; l = 92; } d[o] = r; d[o + 1] = g; d[o + 2] = l; d[o + 3] = 255;
    }
    if (cache.size > 3) cache.delete(cache.keys().next().value); cache.set(key, img);
  }
  c.putImageData(img, 0, 0);
}

const INK = '#17324a', WALL = ['#fbf0d9', '#f1d3a8', '#eab98f', '#f7e6c4', '#e6c9b4'], ROOF = ['#b4472a', '#c4623d', '#9d3c25'], GLASS = ['#9fbdc9', '#86a9b9', '#b7ccd1'];
/** Pure: how big a town looks. 0 is a place just staked out. */
export const tierOf = p => (!(p > 0) ? 0 : p < 800 ? 1 : p < 4000 ? 2 : p < 15000 ? 3 : p < 60000 ? 4 : 5);
/** Pure: what stands in the portrait of a town, back row first: [{kind, x, w, h, wall, roof}]. The same town keeps its houses while it grows. */
export function skyline({ id = '', population = 0, year = 1950, renewable = 0, jobs = 0 } = {}) {
  const t = tierOf(population), rnd = stream(seedOf(id)), many = [0, 4, 6, 9, 12, 14][t], out = []; if (!t) return out;
  for (let k = 0; k < many; k++) {
    const a = rnd(), b = rnd(), e = rnd(), back = k % 2 === 1 && t > 1, spread = [0, 15, 21, 27, 31, 34][t], x = (k === 0 ? 0 : (k % 2 ? 1 : -1) * Math.ceil(k / 2) / Math.ceil(many / 2) * spread) + (a - 0.5) * 4, near = 1 - Math.abs(x) / 44;
    const tall = t >= 3 && year >= 1955 && b < (t - 2) * 0.24 && near > 0.35, kind = k === 2 ? 'bell' : tall ? 'tower' : t >= 2 && b > 0.86 ? 'works' : t >= 3 && b > 0.35 ? 'block' : 'house';
    out.push({ kind, back, x, w: kind === 'bell' ? 5 : kind === 'tower' ? 7 : kind === 'works' ? 12 : 8.5 + e * 3, h: ({ house: 6 + e * 3, bell: 17 + t * 2, block: 11 + e * 4 + t, works: 7, tower: 17 + t * 4 * (0.6 + e * 0.6) })[kind] * (near * 0.3 + 0.7), wall: Math.floor(a * 5), roof: Math.floor(b * 3) });
  }
  if (renewable > 0.35) for (let k = 0; k < 2; k++) out.unshift({ kind: 'mill', back: true, x: k ? 36 : -37, w: 2, h: 22, wall: 0, roof: 0 });
  return out.sort((p, q) => q.back - p.back);
}
const box = (x, y, w, h, fill) => s('rect', { x: x - w / 2, y: y - h, width: w, height: h, fill, stroke: INK, 'stroke-width': 0.8 });
const panes = (x, y, w, h, lit) => { const g = []; for (let r = 0; r < Math.floor((h - 3) / 4); r++) for (let c = 0; c < Math.max(2, Math.floor(w / 3)); c++) g.push(`M${(x - w / 2 + 1.5 + c * 2.8).toFixed(1)} ${(y - h + 2.5 + r * 4).toFixed(1)}h1.4v1.8h-1.4z`); return s('path', { d: g.join(''), fill: lit ? '#ffd35c' : '#5d7684' }); };
/** The town as a small drawing centred on 0,0 (about 90 wide, 60 tall). lit: somebody is governing it now. */
export function portrait(city, { lit = false } = {}) {
  const g = s('g', { class: 'gf-town' + (city?.over ? ' is-over' : '') }), all = skyline(city || {}), t = tierOf(city?.population);
  g.append(s('ellipse', { cx: 0, cy: 7, rx: [15, 22, 28, 34, 38, 41][t], ry: [5, 7, 8, 9, 10, 10][t], fill: '#efe3bd', stroke: INK, 'stroke-width': 0.6, 'stroke-dasharray': '2 1.6' }));
  if (!t) { g.append(s('path', { d: 'M-9 7L-4 -5L1 7Z', fill: '#f4e2c4', stroke: INK, 'stroke-width': 0.9 }), s('path', { d: 'M-4 -5L-1.600 7', stroke: INK, 'stroke-width': 0.6, fill: 'none' }), s('path', { d: 'M8 8V-8', stroke: INK, 'stroke-width': 1 }), s('path', { d: 'M8 -8L16 -5.500L8 -3Z', fill: '#b4472a', stroke: INK, 'stroke-width': 0.6 })); }
  for (const b of all) {
    const y = b.back ? 3 : 9, x = b.x, wall = WALL[b.wall], roof = ROOF[b.roof];
    if (b.kind === 'house') g.append(box(x, y, b.w, b.h, wall), s('path', { d: `M${x - b.w / 2 - 1} ${y - b.h}L${x} ${y - b.h - 4.500}L${x + b.w / 2 + 1} ${y - b.h}Z`, fill: roof, stroke: INK, 'stroke-width': 0.8, 'stroke-linejoin': 'round' }), panes(x, y, b.w, b.h, lit));
    else if (b.kind === 'block') g.append(box(x, y, b.w, b.h, wall), box(x, y - b.h + 0.5, b.w + 1.6, 2, roof), panes(x, y - 1, b.w, b.h - 1, lit));
    else if (b.kind === 'bell') g.append(box(x, y, b.w, b.h, wall), s('path', { d: `M${x - b.w / 2 - 0.8} ${y - b.h}L${x} ${y - b.h - 7}L${x + b.w / 2 + 0.8} ${y - b.h}Z`, fill: roof, stroke: INK, 'stroke-width': 0.8 }), s('path', { d: `M${x - 1.2} ${y - b.h + 2.4}h2.400v3h-2.400z`, fill: lit ? '#ffd35c' : INK }));
    else if (b.kind === 'tower') g.append(box(x, y, b.w, b.h, GLASS[b.roof]), panes(x, y, b.w, b.h, lit));
    else if (b.kind === 'works') g.append(box(x, y, b.w, b.h, '#cdbba0'), s('path', { d: `M${x - 6} ${y - b.h}l4 -4v4l4 -4v4l4 -4v4z`, fill: '#8d9aa0', stroke: INK, 'stroke-width': 0.8 }), box(x + 4, y - b.h - 1, 2.2, 8, roof));
    else g.append(s('path', { d: `M${x} ${y}V${y - b.h}`, stroke: INK, 'stroke-width': 1 }), s('path', { class: 'gf-sail', d: `M${x} ${y - b.h}l0 -9M${x} ${y - b.h}l7.800 4.500M${x} ${y - b.h}l-7.800 4.500`, stroke: '#fff', 'stroke-width': 1.7, 'stroke-linecap': 'round' }));
  }
  if (lit) { const top = Math.min(-10, ...all.map(b => (b.back ? 3 : 9) - b.h)) - 9; g.append(s('path', { d: `M0 ${top + 12}V${top}`, stroke: INK, 'stroke-width': 1 }), s('path', { class: 'gf-flag', d: `M0 ${top}l9 2.500l-9 2.500z`, fill: '#1b7358', stroke: INK, 'stroke-width': 0.6 })); }
  return g;
}
/** The portrait alone, for a sheet or a list. */
export const portraitCard = (city, { lit, size = 96 } = {}) => s('svg', { viewBox: '-46 -42 92 62', width: size, height: size * 62 / 92, class: 'gf-card', 'aria-hidden': 'true' }, portrait(city, { lit }));

const WAYS = ['road', 'rail', 'wire', 'pipe'];
/** Ways between towns. ways: [{x, y, side:'E'|'S', links:{road:'both'|'here'|'there'|null,…}}], x and y of the lot to the west or north. Half a way ends at the border with an open ring. */
export function drawWays(ways) {
  const g = s('g', { class: 'gf-ways' });
  for (const { x, y, side, links } of ways) {
    const on = WAYS.filter(k => links[k]), across = side === 'E';
    on.forEach((k, i) => {
      const off = (i - (on.length - 1) / 2) * 9 + 10, a = across ? [x * 100 + 50, y * 100 + 50 + off] : [x * 100 + 50 + off, y * 100 + 50], b = across ? [a[0] + 100, a[1]] : [a[0], a[1] + 100], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], state = links[k], line = (p, q, cls) => s('path', { d: `M${p[0]} ${p[1]}L${q[0]} ${q[1]}`, class: cls });
      const solid = state === 'both' ? [a, b] : state === 'here' ? [a, m] : [b, m]; g.append(line(...solid, `way-bed w-${k}`), line(...solid, `way w-${k}`));
      if (state !== 'both') g.append(line(m, state === 'here' ? b : a, 'way-missing'), s('circle', { cx: m[0], cy: m[1], r: 4.2, class: 'way-end' }));
    });
  }
  return g;
}

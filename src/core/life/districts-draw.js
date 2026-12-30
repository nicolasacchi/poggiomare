// The drawing of districts (docs/VITA.md, 2.2): which tiles a stroke or a rectangle takes, the number and the colour of a new district. Pure functions of the city: the page uses them for the cursor, the commands for the deed.
import { chooseColour } from './districts-palette.js';
import { MOST_DISTRICTS, LAST_DISTRICT } from './shapes.js';

/** Tiles of { x0, y0, x1, y1 } or { points, radius }, only those of the known land, the sea too, in the order of their number. points: [x, y] or { x, y }. */
export function tilesOf(w, i) {
  const n = w.size;
  if (!i.points?.length) {
    if (i.x0 === undefined) return []; const x1 = i.x1 ?? i.x0, y1 = i.y1 ?? i.y0, a = Math.max(w.x0, Math.min(i.x0, x1)), b = Math.min(w.x1 - 1, Math.max(i.x0, x1)), c = Math.max(w.y0, Math.min(i.y0, y1)), d = Math.min(w.y1 - 1, Math.max(i.y0, y1)), out = []; for (let y = c; y <= d; y++) for (let x = a; x <= b; x++) out.push(y * n + x); return out;
  }
  const set = new Set(), r = Math.max(0, Math.min(8, i.radius | 0)), P = i.points.map(p => (Array.isArray(p) ? { x: p[0], y: p[1] } : p)), disc = (cx, cy) => { for (let y = cy - r; y <= cy + r; y++) for (let x = cx - r; x <= cx + r; x++) if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r + r * .6 && w.inb(x, y)) set.add(y * n + x); };
  P.forEach((p, k) => { const o = P[Math.max(0, k - 1)], len = Math.max(Math.abs(p.x - o.x), Math.abs(p.y - o.y)); if (!len) disc(p.x, p.y); else for (let q = 1; q <= len; q++) disc(Math.round(o.x + (p.x - o.x) * q / len), Math.round(o.y + (p.y - o.y) * q / len)); });
  return [...set].sort((a, b) => a - b);
}
/** The number of the next district, and what `next` becomes: each is given once until 255, then the lowest that nobody has. */
export function takeNumber(slot) {
  const taken = new Set(slot.list.map(d => d.id)); let id = slot.next; if (id < LAST_DISTRICT) slot.next++; if (id >= LAST_DISTRICT || taken.has(id)) { id = 1; while (taken.has(id)) id++; } return id;
}
/** Numbers of the districts that touch these tiles, or that lose them. */
export function around(w, tiles) {
  const out = new Set(), d = w.district, n = w.size; if (!d) return out; const mine = new Set(tiles);
  for (const i of tiles) { if (d[i]) out.add(d[i]); const x = i % n, y = (i / n) | 0; for (const [a, b] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) if (w.inb(a, b)) { const j = b * n + a; if (!mine.has(j) && d[j]) out.add(d[j]); } } return out;
}
export const colourFor = (w, slot, tiles) => { const near = around(w, tiles); return chooseColour(new Set(slot.list.filter(d => near.has(d.id)).map(d => d.color)), new Set(slot.list.map(d => d.color))); };
/** Names are told apart as people do: capitals, accents and spaces do not count. */
export const nameKey = t => t.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim();
export const FULL = `Hai già ${MOST_DISTRICTS} quartieri: uniscine due`;

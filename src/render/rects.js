// Which parts of the map changed since the last picture, as a short list of rectangles. One rectangle round everything would take in
// the whole town as soon as two houses change at its two ends, and the light map, the gardens and the streets would all be looked over again.
const area = r => (r.x1 - r.x0 + 1) * (r.y1 - r.y0 + 1);
export const union = (a, b) => ({ x0: Math.min(a.x0, b.x0), y0: Math.min(a.y0, b.y0), x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1) });
export const MOST = 24, NEAR = 30; // rectangles kept, and tiles too many that joining two of them may take in
/** Adds r to the list (null starts one) and returns it. */
export function addRect(list, r) {
  list ??= []; let q = { x0: r.x0, y0: r.y0, x1: r.x1, y1: r.y1 }, cost = 0, at = 0;
  for (let i = 0; i < list.length;) { const u = union(list[i], q); if (area(u) <= area(list[i]) + area(q) + NEAR) { q = u; list.splice(i, 1); i = 0; } else i++; }
  if (list.length >= MOST) { cost = Infinity; list.forEach((l, i) => { const c = area(union(l, q)) - area(l); if (c < cost) { cost = c; at = i; } }); list[at] = union(list[at], q); } else list.push(q);
  return list;
}

// B - Elezioni: the parts of the city that vote. The districts, when the city has been divided; otherwise the centre and what lies around it, by the points of the compass (docs/VITA.md, 4.2).
import { figures } from './areas.js';
import { defOf } from '../sim/shared.js';

/** Numbers of the areas nobody has drawn: from here up, never taken for a district. Centre first, then the wind rose from north, clockwise. */
export const OWN = 1000, SIDE = 16, LEAST = 20, WINDS = ['Nord', 'Nord-est', 'Est', 'Sud-est', 'Sud', 'Sud-ovest', 'Ovest', 'Nord-ovest'];
const HEART = 0.3, SMALL = 0.07, MOST = 8, FEW = 3, K = 0.41421356; // calibrated: docs/VITA.md 4.9
/** Which of the eight winds: by slopes, so that every machine draws the same line. */
export function windOf(dx, dy) { const ax = Math.abs(dx), ay = Math.abs(dy); return ay <= ax * K ? (dx > 0 ? 2 : 6) : ax <= ay * K ? (dy > 0 ? 4 : 0) : dx > 0 ? (dy > 0 ? 3 : 1) : dy > 0 ? 5 : 7; }

/** Homes gathered by square: Map key -> { x, y (places, weighted), people }. */
function squares(sim, side) {
  const { world: w } = sim, by = new Map(); for (const b of w.buildings.values()) { const p = b.people || 0; if (!(p > 0)) continue; const d = defOf(b.type); if (!d || !(d.sector === 'R' || d.housing)) continue; const key = Math.floor((b.x - w.ox) / side) + Math.floor((b.y - w.oy) / side) * 65536; let q = by.get(key); if (!q) by.set(key, q = { key, people: 0, x: 0, y: 0 }); q.people += p; q.x += b.x * p; q.y += b.y * p; }
  return by;
}
/** The city divided by itself: { of: Map square -> number, side }. */
function rose(sim) {
  let side = SIDE, by = squares(sim, side); if (by.size < 9) by = squares(sim, side = SIDE / 2); const l = [...by.values()].sort((a, b) => a.key - b.key), all = l.reduce((t, q) => t + q.people, 0), of = new Map(); if (!all) return { of, side };
  const cx = l.reduce((t, q) => t + q.x, 0) / all, cy = l.reduce((t, q) => t + q.y, 0) / all, far = l.map(q => { const dx = q.x / q.people - cx, dy = q.y / q.people - cy; return { q, dx, dy, d: dx * dx + dy * dy }; }).sort((a, b) => a.d - b.d || a.q.key - b.q.key), group = new Map([[0, { people: 0, keys: [] }]]); let heart = 0;
  for (const { q, dx, dy } of far) { const n = heart < all * HEART || (dx === 0 && dy === 0) ? 0 : 1 + windOf(dx, dy); if (!n) heart += q.people; let g = group.get(n); if (!g) group.set(n, g = { people: 0, keys: [] }); g.people += q.people; g.keys.push(q.key); }
  for (;;) { // a wind with too few people goes with the nearest one
    const w = [...group].filter(([n]) => n).sort((a, b) => a[1].people - b[1].people || a[0] - b[0]), [n, g] = w[0] || []; if (!w.length || group.size <= MOST && (g.people >= all * SMALL || group.size <= FEW)) break;
    const gap = m => { const d = Math.abs(m - n); return Math.min(d, 8 - d); }, near = w.slice(1).sort((a, b) => gap(a[0]) - gap(b[0]) || b[1].people - a[1].people || a[0] - b[0])[0], to = near && gap(near[0]) <= 2 ? near[1] : group.get(0); to.people += g.people; to.keys.push(...g.keys); group.delete(n);
  }
  for (const [n, g] of group) for (const key of g.keys) of.set(key, OWN + n); return { of, side };
}
const ownName = id => (id === OWN ? 'Centro' : WINDS[id - OWN - 1]);

/**
 * A generator. Its value: { list: [{ id, name, people, mood, why, x, y }], at(x, y) } - the areas that vote today, in the order of their number, and which of them a place belongs to (its number, or null when nobody lives there).
 * x, y: a place in the middle of its people.
 */
export function* areasOf(sim) {
  const { world: w, state } = sim, n = w.size, d = w.district, known = state.districts?.list || [];
  if (known.length > 1 && d) {
    const f = yield* figures(sim, b => d[b.y * n + b.x]), all = [...f.values()].reduce((t, q) => t + q.people, 0), good = [...f].filter(([id, q]) => q.people >= LEAST && (id ? known.some(k => k.id === id) : q.people >= all * 0.05));
    if (good.filter(([id]) => id).length > 1) { const ids = new Set(good.map(([id]) => id)), c = yield* centres(sim, b => { const id = d[b.y * n + b.x]; return ids.has(id) ? id : -1; }); return { list: good.map(([id, q]) => ({ id, name: id ? known.find(k => k.id === id).name : 'Fuori dai quartieri', people: q.people, mood: q.mood, why: q.why, ...c.get(id) })), at: (x, y) => { const id = d[y * n + x]; return ids.has(id) ? id : ids.has(0) ? 0 : null; } }; }
  }
  const { of, side } = rose(sim); yield; if (!of.size) return { list: [], at: () => null }; const key = (x, y) => Math.floor((x - w.ox) / side) + Math.floor((y - w.oy) / side) * 65536, area = b => of.get(key(b.x, b.y)) ?? -1, f = yield* figures(sim, area), c = yield* centres(sim, area), list = [...f].filter(([, q]) => q.people > 0).map(([id, q]) => ({ id, name: ownName(id), people: q.people, mood: q.mood, why: q.why, ...c.get(id) }));
  return { list, at: (x, y) => { const id = of.get(key(x, y)); if (id !== undefined && list.some(a => a.id === id)) return id; let best = null, bd = 1e18; for (const a of list) { const v = (a.x - x) ** 2 + (a.y - y) ** 2; if (v < bd) { bd = v; best = a.id; } } return best; } };
}
function* centres(sim, area) {
  const by = new Map(); let k = 0; for (const b of sim.world.buildings.values()) { if ((++k % 500) === 0) yield; const p = b.people || 0; if (!(p > 0)) continue; const d = defOf(b.type); if (!d || !(d.sector === 'R' || d.housing)) continue; const a = area(b); if (a < 0) continue; let q = by.get(a); if (!q) by.set(a, q = { p: 0, x: 0, y: 0 }); q.p += p; q.x += b.x * p; q.y += b.y * p; }
  return new Map([...by].map(([a, q]) => [a, { x: Math.round(q.x / q.p), y: Math.round(q.y / q.p) }]));
}

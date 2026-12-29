// A first division of the town (docs/VITA.md, 2.2): centres on the densest streets, grown along the streets and stopped by water, rails and highways. The same town gives the same districts: no draw of the simulation is
// spent, the names come from a generator of their own. Only tiles that belong to nobody are given; the answer is a plan, whoever calls writes it.
import { NET, ZONE_SECTOR } from '../constants.js';
import { RNG } from '../rng.js';
import { nameKey } from './districts-draw.js';

const APART = 12, STREET = 1, OPEN = 3, CROSS = 12, LEAST = 60, REACH = 4, WALLS = NET.RAIL | NET.HIGHWAY | NET.RAMP;
const NAMES = {
  heart: ['Il Centro', 'Città Vecchia', 'Piazza Grande', 'Borgo Antico'],
  sea: ['La Marina', 'Molo Vecchio', 'Riva Lunga', 'Le Reti', 'La Lanterna', 'Scogliera', 'Cala Bianca', 'Le Barche', 'Approdo', 'Lungomare', 'Punta Secca', 'I Pescatori', 'La Darsena', 'Acqua Chiara'],
  hill: ['Poggio Alto', 'Belvedere', 'Le Terrazze', 'Costa dei Fichi', 'La Rupe', 'Colle Ventoso', 'I Gradoni', 'Monteverde', 'La Vigna', 'Serra Lunga', 'Il Crinale', 'Bellavista'],
  craft: ['Le Fornaci', 'I Cordai', 'Le Concerie', 'Il Maglio', 'La Segheria', 'I Tintori', 'La Ferriera', 'Il Saponificio', 'I Carpentieri', 'La Filanda', 'Le Officine', 'La Cartiera'],
  plain: ['Le Logge', 'I Platani', 'Il Mercato', 'La Fonte', 'Gli Orti', 'Le Magnolie', 'Porta Nuova', 'Il Frantoio', 'La Cisterna', 'Le Acacie', 'Campo Largo', 'Due Ponti', 'La Torretta', 'I Tigli', 'Il Pozzo', 'Borgo Nuovo', 'La Corte', 'I Portici', 'Il Mulino', 'Le Fontanelle', 'Sant’Orsola', 'San Bastiano', 'Il Convento', 'I Melograni'],
};

/** [{ name, tiles: [i], box: { x0, y0, x1, y1 } }], at most `count`, the densest first. taken: names already in use. */
export function suggest(game, count, taken = []) {
  const w = game.world, n = w.size, A = game.sim.area ?? w, W = A.x1 - A.x0, H = A.y1 - A.y0, N = W * H, at = k => (A.y0 + ((k / W) | 0)) * n + A.x0 + k % W;
  // --- the town: what is within a few steps of a street or a building, and belongs to nobody
  const town = new Uint8Array(N), dense = new Float32Array(N); let area = 0;
  { const row = new Uint8Array(N); for (let k = 0; k < N; k++) { const i = at(k); if (w.net[i] & NET.ROAD || w.bld[i]) row[k] = 1; } spread(row, town, W, H, REACH); for (let k = 0; k < N; k++) { const i = at(k); if (!town[k]) continue; if (w.district?.[i] || w.water[i] && !row[k]) town[k] = 0; else area++; } }
  if (area < LEAST) return [];
  // --- density of the streets, with who lives and works along them
  for (let k = 0; k < N; k++) { const i = at(k); if (w.net[i] & NET.ROAD) dense[k] += 1; } for (const b of w.buildings.values()) { const x = b.x - A.x0, y = b.y - A.y0; if (x >= 0 && y >= 0 && x < W && y < H) dense[y * W + x] += Math.min(4, (b.people || 0) / 60); }
  box(dense, W, H, 5);
  const want = Math.max(1, Math.min(count, Math.floor(area / LEAST))), gap = Math.max(APART, Math.sqrt(area / want) * .8), order = []; for (let k = 0; k < N; k++) if (town[k] && w.net[at(k)] & NET.ROAD) order.push(k); order.sort((a, b) => dense[b] - dense[a] || a - b);
  const seeds = []; for (let g = gap; seeds.length < want && g >= APART; g *= .8) for (const k of order) { if (seeds.length >= want) break; const x = k % W, y = (k / W) | 0; if (seeds.every(q => Math.hypot(q % W - x, ((q / W) | 0) - y) >= g)) seeds.push(k); }
  if (!seeds.length) return [];
  // --- everybody grows together, the cheapest step first (a ring of buckets, as costs are small)
  const own = new Uint8Array(N), cost = new Int32Array(N).fill(1 << 28), ring = Array.from({ length: CROSS + 1 }, () => []); seeds.forEach((k, q) => { own[k] = q + 1; cost[k] = 0; ring[0].push(k); });
  for (let c = 0, idle = 0; idle <= CROSS; c++) {
    const L = ring[c % (CROSS + 1)]; if (!L.length) { idle++; continue; } idle = 0;
    for (let q = 0; q < L.length; q++) { const k = L[q]; if (cost[k] !== c) continue; const x = k % W, y = (k / W) | 0; for (const [a, b] of [[x + 1, y], [x, y + 1], [x - 1, y], [x, y - 1]]) { if (a < 0 || b < 0 || a >= W || b >= H) continue; const j = b * W + a, i = at(j); if (!town[j]) continue; const wall = w.water[i] || w.net[i] & WALLS && !(w.net[i] & NET.ROAD), t = c + (wall ? CROSS : w.net[i] & NET.ROAD ? STREET : OPEN); if (t < cost[j]) { cost[j] = t; own[j] = own[k]; ring[t % (CROSS + 1)].push(j); } } }
    L.length = 0;
  }
  // --- straighter edges: a tile goes with most of those around it
  for (let pass = 0; pass < 3; pass++) { const was = own.slice(), C = new Uint8Array(33); for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const k = y * W + x; if (!was[k]) continue; C.fill(0); let best = was[k]; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const o = was[k + dy * W + dx]; if (o) C[o]++; } for (let q = 1; q <= seeds.length; q++) if (C[q] > C[best]) best = q; if (C[best] >= 5) own[k] = best; } }
  join(own, town, W, H);
  // --- in words
  const parts = seeds.map(() => []); for (let k = 0; k < N; k++) if (own[k]) parts[own[k] - 1].push(at(k)); const rng = new RNG(`${game.state.seed}:quartieri`), used = new Set(taken.map(nameKey)), lists = Object.fromEntries(Object.entries(NAMES).map(([k, l]) => [k, rng.shuffle(l.slice())])); let first = true; const out = [];
  for (const tiles of parts) {
    if (tiles.length < LEAST) continue; const what = first ? 'heart' : kindOf(w, tiles); first = false; let name; for (const key of [what, 'plain', 'sea', 'hill', 'craft']) { while (lists[key].length && !name) { const q = lists[key].pop(); if (!used.has(nameKey(q))) name = q; } if (name) break; } for (let q = 2; !name; q++) if (!used.has(nameKey(`Borgo Nuovo ${q}`))) name = `Borgo Nuovo ${q}`; used.add(nameKey(name));
    let x0 = n, y0 = n, x1 = 0, y1 = 0; for (const i of tiles) { const x = i % n, y = (i / n) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } out.push({ name, tiles, box: { x0, y0, x1, y1 } });
  }
  return out;
}
/** What a part of the town is like: on the sea, high up, of workshops, or none of these. */
function kindOf(w, tiles) {
  const n = w.size; let sea = 0, high = 0, craft = 0, lots = 0; for (const i of tiles) { const x = i % n, y = (i / n) | 0; for (const [a, b] of [[4, 0], [-4, 0], [0, 4], [0, -4]]) if (w.inb(x + a, y + b) && w.water[(y + b) * n + x + a] === 1) { sea++; break; } high += w.minH(x, y) - w.seaLevel; const s = ZONE_SECTOR[w.zone[i]]; if (s) { lots++; if (s === 'I') craft++; } }
  return craft > lots * .45 ? 'craft' : sea > tiles.length * .12 ? 'sea' : high / tiles.length > 5 ? 'hill' : 'plain';
}
/** Every tile within r steps of a marked one. */
function spread(from, to, W, H, r) { const t = new Uint8Array(from.length); for (let y = 0; y < H; y++) { let near = -99; for (let x = 0; x < W; x++) { if (from[y * W + x]) near = x; if (x - near <= r) t[y * W + x] = 1; } near = 1e9; for (let x = W - 1; x >= 0; x--) { if (from[y * W + x]) near = x; if (near - x <= r) t[y * W + x] = 1; } } for (let x = 0; x < W; x++) { let near = -99; for (let y = 0; y < H; y++) { if (t[y * W + x]) near = y; if (y - near <= r) to[y * W + x] = 1; } near = 1e9; for (let y = H - 1; y >= 0; y--) { if (t[y * W + x]) near = y; if (near - y <= r) to[y * W + x] = 1; } } }
/** Sums over a square of side 2r+1. */
function box(a, W, H, r) { const t = new Float32Array(a.length); for (let y = 0; y < H; y++) { let s = 0; for (let x = 0; x < Math.min(r, W); x++) s += a[y * W + x]; for (let x = 0; x < W; x++) { if (x + r < W) s += a[y * W + x + r]; t[y * W + x] = s; if (x - r >= 0) s -= a[y * W + x - r]; } } for (let x = 0; x < W; x++) { let s = 0; for (let y = 0; y < Math.min(r, H); y++) s += t[y * W + x]; for (let y = 0; y < H; y++) { if (y + r < H) s += t[(y + r) * W + x]; a[y * W + x] = s; if (y - r >= 0) s -= t[(y - r) * W + x]; } } }
/** Pieces of a part that are cut off or too small go to the neighbour they touch most; those that touch nobody stay out when they are small. */
function join(own, town, W, H) {
  for (let pass = 0; pass < 4; pass++) {
    const seen = new Uint8Array(own.length), biggest = {}, pieces = [];
    for (let s = 0; s < own.length; s++) { if (!own[s] || seen[s]) continue; const L = [s], me = own[s], edge = {}; seen[s] = 1; for (let q = 0; q < L.length; q++) { const k = L[q], x = k % W, y = (k / W) | 0; for (const [a, b] of [[x + 1, y], [x, y + 1], [x - 1, y], [x, y - 1]]) { if (a < 0 || b < 0 || a >= W || b >= H) continue; const j = b * W + a; if (own[j] === me) { if (!seen[j]) { seen[j] = 1; L.push(j); } } else if (own[j]) edge[own[j]] = (edge[own[j]] || 0) + 1; } } pieces.push({ me, L, edge }); if (!biggest[me] || L.length > biggest[me]) biggest[me] = L.length; }
    let moved = false; for (const { me, L, edge } of pieces.sort((a, b) => a.L.length - b.L.length)) { if (L.length >= LEAST) continue; const to = +Object.keys(edge).sort((a, b) => edge[b] - edge[a] || a - b)[0] || 0; if (!to && L.length === biggest[me]) continue; for (const k of L) own[k] = to; moved = true; }
    if (!moved) break;
  }
}

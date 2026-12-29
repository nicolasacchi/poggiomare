// The map of the lines as it hangs at a stop: only horizontals, verticals and diagonals, stops at even distances, lines side by side where they share a street, and no name over anything else (docs/VITA.md, 5.7).
// Pure functions of the ground and of the lines: the same city always gives the same map. mapOf() answers in points; the window only paints it (src/ui/life/lines-paint.js).
import { hubsOf } from './lines-names.js';
import { colorOf, inkOn, signsOf } from './lines-look.js';
import { wayOf } from './lines-ways.js';

const DIR = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]], EIGHTH = Math.PI / 4;
const turnBy = (a, b) => { const d = Math.abs(a - b) % 8; return d > 4 ? 8 - d : d; };              // eighths of a turn between two directions, whole or not
const angle = (dx, dy) => Math.atan2(dy, dx) / EIGHTH;                                                // in eighths
const square = (dx, dy) => dx === 0 || dy === 0 || Math.abs(dx) === Math.abs(dy);
export const WIDTH = { bus: 6, tram: 7.5, metro: 10 };

// ------------------------------------------------------------------------------------------------ what is joined to what
/** nodes: the places; runs: for each line the places it goes through, in order, and at which it stops; edges: pairs of places with the lines between them. */
export function graphOf(w, list) {
  const hubs = hubsOf(w, list), of = new Map(), at = new Map(); hubs.forEach((h, k) => { for (const { l, q } of h.at) { of.set(`${l.id}:${q.id}`, k); at.set(`${l.mode}:${q.y * w.size + q.x}`, k); } });
  const runs = [], edges = [], known = new Map();
  for (const l of list) {
    if (l.stops.length < 2) continue; const mine = l.stops.map(q => of.get(`${l.id}:${q.id}`)), own = new Set(mine), way = wayOf(w, l); let seq = [];
    if (way) { let k = 0; const round = l.loop ? [...mine, mine[0]] : mine, tiles = l.stops.map(q => q.y * w.size + q.x); if (l.loop) tiles.push(tiles[0]);
      for (const i of way) { if (k < round.length && i === tiles[k]) { seq.push(round[k]); k++; continue; } const h = at.get(`${l.mode}:${i}`); if (h !== undefined && !own.has(h) && !seq.includes(h)) seq.push(h); } if (k < round.length) seq = round; // it passes in front of other stops without stopping
    } else seq = l.loop ? [...mine, mine[0]] : mine;
    seq = seq.filter((h, k) => !k || h !== seq[k - 1]); const run = { l, seq, stops: own, edges: [] };
    for (let k = 1; k < seq.length; k++) { const a = Math.min(seq[k - 1], seq[k]), b = Math.max(seq[k - 1], seq[k]), key = a * 4096 + b; let e = known.get(key); if (e === undefined) { known.set(key, e = edges.length); edges.push({ a, b, lines: [] }); } if (!edges[e].lines.includes(l.id)) edges[e].lines.push(l.id); run.edges.push(e); } runs.push(run);
  } return { nodes: hubs, runs, edges };
}

// ------------------------------------------------------------------------------------------------ where each place goes
const cross = (ax, ay, bx, by, cx, cy, dx, dy) => { const o = (px, py, qx, qy, rx, ry) => Math.sign((qx - px) * (ry - py) - (qy - py) * (rx - px)); return o(ax, ay, bx, by, cx, cy) * o(ax, ay, bx, by, dx, dy) < 0 && o(cx, cy, dx, dy, ax, ay) * o(cx, cy, dx, dy, bx, by) < 0; };
const onIt = (px, py, ax, ay, bx, by) => { const vx = bx - ax, vy = by - ay, t = Math.max(0, Math.min(1, ((px - ax) * vx + (py - ay) * vy) / (vx * vx + vy * vy || 1))); return Math.hypot(px - ax - t * vx, py - ay - t * vy); };
const STEP = 3; // squares between two stops, when nothing asks for more
/** Places on a square grid: [[x, y]]. From the real ones, straightened a little at a time, then moved by one square as long as the whole gets better. */
export function layout({ nodes, runs, edges }) {
  const n = nodes.length, geo = nodes.map(h => [h.x, h.y]), long = edges.map(e => Math.hypot(geo[e.a][0] - geo[e.b][0], geo[e.a][1] - geo[e.b][1]) || 1).sort((a, b) => a - b), unit = STEP / (long[long.length >> 1] || 1), P = geo.map(([x, y]) => [x * unit, y * unit]), HOME = P.map(p => [...p]);
  const inc = nodes.map(() => []); edges.forEach((e, k) => { inc[e.a].push(k); inc[e.b].push(k); e.real = angle(geo[e.b][0] - geo[e.a][0], geo[e.b][1] - geo[e.a][1]); });
  const through = nodes.map(() => []); for (const r of runs) for (let k = 1; k < r.seq.length - 1; k++) { const a = r.seq[k - 1], b = r.seq[k], c = r.seq[k + 1]; if (a !== c && !through[b].some(t => (t[0] === a && t[1] === c) || (t[0] === c && t[1] === a))) through[b].push([a, c]); } for (const r of runs) if (r.l.loop && r.seq.length > 3) { const a = r.seq.at(-2), b = r.seq[0], c = r.seq[1]; if (a !== c) through[b].push([a, c]); }
  // first by small pulls: every stretch towards the nearest eighth of a turn and towards the same length
  const turns = n > 400 ? 60 : 160; for (let k = 0; k < turns; k++) {
    const gain = 0.22 * (1 - k / turns * 0.5); for (const e of edges) { const a = P[e.a], b = P[e.b], dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1e-6, t = Math.round(angle(dx, dy)) * EIGHTH, want = STEP + (len > STEP * 2 ? (len - STEP) * 0.35 : 0), mx = (Math.cos(t) * want - dx) * gain, my = (Math.sin(t) * want - dy) * gain; a[0] -= mx; a[1] -= my; b[0] += mx; b[1] += my; }
    for (let i = 0; i < n; i++) { P[i][0] += (HOME[i][0] - P[i][0]) * 0.02; P[i][1] += (HOME[i][1] - P[i][1]) * 0.02; }
    if (n <= 400) for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { const dx = P[j][0] - P[i][0], dy = P[j][1] - P[i][1], d = Math.hypot(dx, dy); if (d < 1.6) { const s = (1.6 - d) * 0.2, ux = d > 1e-6 ? dx / d : 1, uy = d > 1e-6 ? dy / d : 0; P[i][0] -= ux * s; P[i][1] -= uy * s; P[j][0] += ux * s; P[j][1] += uy * s; } }
  }
  // then on the grid, no two in the same square
  const used = new Map(), G = P.map(([x, y], i) => { const X = Math.round(x), Y = Math.round(y); for (let r = 0; ; r++) { let best = null, bd = 1e9; for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) { if (Math.max(Math.abs(a), Math.abs(b)) !== r || used.has(`${X + a},${Y + b}`)) continue; const d = (X + a - x) ** 2 + (Y + b - y) ** 2; if (d < bd) { bd = d; best = [X + a, Y + b]; } } if (best) { used.set(`${best[0]},${best[1]}`, i); return best; } } });
  const price = (i, x, y, most = 1e9) => {
    let s = 0; const at = k => (k === i ? [x, y] : G[k]);
    for (const k of inc[i]) {
      if (s > most) return s; const e = edges[k], a = at(e.a), b = at(e.b), dx = b[0] - a[0], dy = b[1] - a[1], v = angle(dx, dy), len = Math.max(Math.abs(dx), Math.abs(dy)), off = turnBy(v, e.real); if (!square(dx, dy)) s += 5 + 6 * Math.abs(v - Math.round(v)); s += Math.abs(len - STEP) * 0.7 + (len < 2 ? 3 : 0); if (off > 1.4) s += (off - 1.4) * 9;
      const x0 = Math.min(a[0], b[0]) - 0.9, x1 = Math.max(a[0], b[0]) + 0.9, y0 = Math.min(a[1], b[1]) - 0.9, y1 = Math.max(a[1], b[1]) + 0.9; // what is far cannot touch it
      for (let q = 0; q < edges.length; q++) { if (q === k) continue; const f = edges[q]; if (f.a === e.a || f.a === e.b || f.b === e.a || f.b === e.b) { const o = f.a === e.a || f.a === e.b ? f.b : f.a, m = f.a === e.a || f.b === e.a ? e.a : e.b; if (m !== i && o !== i) { const z = m === e.a ? e.b : e.a, c = at(m), p = at(o), u = at(z); if (turnBy(angle(p[0] - c[0], p[1] - c[1]), angle(u[0] - c[0], u[1] - c[1])) < 0.6) s += 12; } continue; } const c = G[f.a], d = G[f.b]; if ((c[0] < x0 && d[0] < x0) || (c[0] > x1 && d[0] > x1) || (c[1] < y0 && d[1] < y0) || (c[1] > y1 && d[1] > y1)) continue; if (cross(a[0], a[1], b[0], b[1], c[0], c[1], d[0], d[1])) s += 7; if (onIt(c[0], c[1], a[0], a[1], b[0], b[1]) < 0.9) s += 12; if (onIt(d[0], d[1], a[0], a[1], b[0], b[1]) < 0.9) s += 12; if (onIt(x, y, c[0], c[1], d[0], d[1]) < 0.9) s += 12; }
    }
    const L = inc[i]; for (let p = 0; p < L.length; p++) for (let q = p + 1; q < L.length; q++) { const A = edges[L[p]], B = edges[L[q]], a = G[A.a === i ? A.b : A.a], b = G[B.a === i ? B.b : B.a]; if (turnBy(angle(a[0] - x, a[1] - y), angle(b[0] - x, b[1] - y)) < 0.6) s += 14; }
    const bend = m => { for (const [a, c] of through[m]) { const p = at(a), q = at(m), r = at(c), t = turnBy(angle(q[0] - p[0], q[1] - p[1]), angle(r[0] - q[0], r[1] - q[1])); s += t < 0.01 ? 0 : t <= 1.01 ? 1.6 * t : t <= 2.01 ? 4 : 9; } }; bend(i); for (const k of inc[i]) bend(edges[k].a === i ? edges[k].b : edges[k].a);
    return s + 0.05 * Math.hypot(x - HOME[i][0] - shift[0], y - HOME[i][1] - shift[1]);
  };
  const mean = k => G.reduce((s, p, i) => s + p[k] - HOME[i][k], 0) / Math.max(1, n), shift = [mean(0), mean(1)], work = n * edges.length, passes = work < 6000 ? 14 : work < 40000 ? 6 : work < 200000 ? 2 : 1;
  for (let k = 0; k < passes; k++) {
    let moved = 0; const r = k < 3 && work < 40000 ? 2 : 1; for (let i = 0; i < n; i++) { const [X, Y] = G[i]; let best = price(i, X, Y) - 1e-6, to = null; for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) { if ((!a && !b) || used.has(`${X + a},${Y + b}`)) continue; const v = price(i, X + a, Y + b, best); if (v < best) { best = v; to = [X + a, Y + b]; } } if (to) { used.delete(`${X},${Y}`); used.set(`${to[0]},${to[1]}`, i); G[i] = to; moved++; } }
    // a whole side moves together: what one stop alone cannot straighten
    if (work < 40000) for (const e of edges) { const g = [e.a, e.b], was = g.map(i => G[i]), key = p => `${p[0]},${p[1]}`, now = g.reduce((s, i) => s + price(i, ...G[i]), 0); let best = now - 1e-6, to = null; for (const p of was) used.delete(key(p)); for (const [a, b] of DIR) { const next = was.map(p => [p[0] + a, p[1] + b]); if (next.some(p => used.has(key(p)))) continue; g.forEach((i, q) => { G[i] = next[q]; }); const v = g.reduce((s, i) => s + price(i, ...G[i]), 0); if (v < best) { best = v; to = next; } } g.forEach((i, q) => { G[i] = to ? to[q] : was[q]; used.set(key(G[i]), i); }); if (to) moved++; }
    if (!moved) break;
  }
  return tight(G, edges);
}
/** Empty rows and columns that nothing slanting crosses are taken out, but two. */
function tight(G, edges) {
  for (const c of [0, 1]) { const on = new Set(G.map(p => p[c])), lo = Math.min(...on), hi = Math.max(...on); let empty = 0; const cut = []; for (let v = lo; v <= hi; v++) { if (on.has(v)) { empty = 0; continue; } if (++empty > 2 && !edges.some(e => { const a = G[e.a], b = G[e.b]; return Math.min(a[c], b[c]) < v && Math.max(a[c], b[c]) > v && a[1 - c] !== b[1 - c]; })) cut.push(v); } for (const p of G) p[c] -= lo + cut.filter(v => v < p[c]).length; } return G;
}

// ------------------------------------------------------------------------------------------------ the lines side by side
/** Left to right, going from a to b, in which order the lines of each stretch run: as in the stretch before, so that they do not cross at every stop. */
function order({ runs, edges }) {
  const next = edges.map(() => []); for (const r of runs) for (let k = 1; k < r.edges.length; k++) { const e = r.edges[k - 1], f = r.edges[k]; if (e !== f) { next[e].push([f, r.seq[k]]); next[f].push([e, r.seq[k]]); } }
  const done = new Set(), sorted = edges.map((e, k) => k).sort((a, b) => edges[b].lines.length - edges[a].lines.length || a - b);
  for (const s of sorted) { if (done.has(s)) continue; done.add(s); edges[s].order = [...edges[s].lines].sort((a, b) => a - b); const Q = [s]; while (Q.length) { const e = Q.shift(), E = edges[e]; for (const [f, m] of next[e]) { if (done.has(f)) continue; done.add(f); const F = edges[f], same = (E.b === m) === (F.a === m), from = same ? E.order : [...E.order].reverse(), both = from.filter(l => F.lines.includes(l)), rest = F.lines.filter(l => !both.includes(l)).sort((a, b) => a - b); F.order = [...both, ...rest]; Q.push(f); } } }
}
/** The corner points of a stretch: straight, or with one bend where the grid did not allow it. */
function bends(G, e, prev, next) {
  const a = G[e.a], b = G[e.b], dx = b[0] - a[0], dy = b[1] - a[1]; if (square(dx, dy)) return [a, b]; const m = Math.min(Math.abs(dx), Math.abs(dy)), sx = Math.sign(dx), sy = Math.sign(dy), first = [a[0] + sx * m, a[1] + sy * m], last = [b[0] - sx * m, b[1] - sy * m];
  const cost = p => { let s = 0; for (const [q, o] of [...prev.map(q => [q, a]), ...next.map(q => [q, b])]) { const u = o === a ? angle(p[0] - a[0], p[1] - a[1]) : angle(p[0] - b[0], p[1] - b[1]); s += 4 - turnBy(u, angle(q[0] - o[0], q[1] - o[1])); } return s; }; return cost(first) <= cost(last) ? [a, first, b] : [a, last, b];
}
const meet = (p, d, q, e) => { const k = d[0] * e[1] - d[1] * e[0]; if (Math.abs(k) < 1e-6) return null; const t = ((q[0] - p[0]) * e[1] - (q[1] - p[1]) * e[0]) / k; return [p[0] + d[0] * t, p[1] + d[1] * t]; };
/** Each line as points, moved to its side of the common stretch, and where it passes at each place. */
function strands(g, G, U, gap) {
  const { runs, edges, nodes } = g, beside = nodes.map(() => []); edges.forEach(e => { beside[e.a].push(e.b); beside[e.b].push(e.a); }); for (const e of edges) e.pts = bends(G, e, beside[e.a].filter(q => q !== e.b).map(q => G[q]), beside[e.b].filter(q => q !== e.a).map(q => G[q])).map(p => [p[0] * U, p[1] * U]);
  const wide = new Map(runs.map(r => [r.l.id, WIDTH[r.l.mode]]));
  for (const r of runs) {
    const S = []; r.at = [];
    r.edges.forEach((k, j) => { const e = edges[k], ahead = e.a === r.seq[j], pts = ahead ? e.pts : [...e.pts].reverse(); let total = -gap; for (const id of e.order) total += wide.get(id) + gap; let x = -total / 2; for (const id of e.order) { if (id === r.l.id) { x += wide.get(id) / 2; break; } x += wide.get(id) + gap; } const off = ahead ? x : -x; for (let q = 1; q < pts.length; q++) { const a = pts[q - 1], b = pts[q], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, d = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], o = [-d[1] * off, d[0] * off]; S.push({ a: [a[0] + o[0], a[1] + o[1]], b: [b[0] + o[0], b[1] + o[1]], d, edge: j, start: q === 1 }); } });
    const out = [], round = r.l.loop && r.seq.length > 3, join = (p, q) => { const m = Math.abs(p.d[0] * q.d[1] - p.d[1] * q.d[0]) > 0.1 ? meet(p.a, p.d, q.a, q.d) : null; return m && Math.hypot(m[0] - p.b[0], m[1] - p.b[1]) < U ? [m] : Math.hypot(p.b[0] - q.a[0], p.b[1] - q.a[1]) < 0.01 ? [q.a] : [p.b, q.a]; };
    const first = round ? join(S.at(-1), S[0]) : [S[0].a]; r.at.push(first.at(-1)); out.push(first.at(-1)); for (let k = 1; k < S.length; k++) { const j = join(S[k - 1], S[k]); out.push(...j); if (S[k].start) r.at.push(j.length > 1 ? [(j[0][0] + j[1][0]) / 2, (j[0][1] + j[1][1]) / 2] : j[0]); } const end = round ? first[0] : S.at(-1).b; out.push(end); r.at.push(end); r.pts = out; r.round = round;
  }
}

// ------------------------------------------------------------------------------------------------ names and signs, where nothing else is
const hit = (a, b, m = 0) => a.x < b.x + b.w + m && b.x < a.x + a.w + m && a.y < b.y + b.h + m && b.y < a.y + a.h + m;
/** Does the stretch p-q pass within m points of the rectangle? */
function crossed(r, p, q, m) { const x0 = r.x - m, y0 = r.y - m, x1 = r.x + r.w + m, y1 = r.y + r.h + m; let t0 = 0, t1 = 1; for (const [o, d, lo, hi] of [[p[0], q[0] - p[0], x0, x1], [p[1], q[1] - p[1], y0, y1]]) { if (Math.abs(d) < 1e-9) { if (o <= lo || o >= hi) return false; continue; } let a = (lo - o) / d, b = (hi - o) / d; if (a > b) [a, b] = [b, a]; t0 = Math.max(t0, a); t1 = Math.min(t1, b); if (t0 >= t1) return false; } return true; }
/** In one row, or in the two that are most alike. */
function rows(t) { const w = t.split(' '); if (w.length < 2) return [[t]]; let best = null, bd = 1e9; for (let k = 1; k < w.length; k++) { const a = w.slice(0, k).join(' '), b = w.slice(k).join(' '), d = Math.max(a.length, b.length); if (d < bd) { bd = d; best = [a, b]; } } return t.length > 16 ? [best, [t]] : [[t], best]; }
export const FONT = 13, HIGH = 15;
/** Rough width of a word in the letters of the map: the window can give the exact one. */
const guess = t => t.length * FONT * 0.56;
function write(g, G, U, measure) {
  const { nodes, runs } = g, segs = [], taken = [], signs = [], spots = nodes.map(() => []), only = nodes.map(() => new Set());
  for (const r of runs) { const m = WIDTH[r.l.mode] / 2; for (let k = 1; k < r.pts.length; k++) segs.push([r.pts[k - 1], r.pts[k], m]); r.seq.forEach((h, k) => { if (r.stops.has(h)) { spots[h].push(r.at[k]); only[h].add(r.l.id); } }); }
  const hubs = nodes.map((h, i) => { const L = spots[i]; if (!L.length) return null; let a = L[0], b = L[0], far = 0; for (const p of L) for (const q of L) { const d = Math.hypot(p[0] - q[0], p[1] - q[1]); if (d > far) { far = d; a = p; b = q; } } const many = only[i].size > 1, r = many ? 7.5 : 5.5; return { i, x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, a, b, r, many, name: h.name, lines: [...only[i]], box: { x: Math.min(a[0], b[0]) - r, y: Math.min(a[1], b[1]) - r, w: Math.abs(a[0] - b[0]) + 2 * r, h: Math.abs(a[1] - b[1]) + 2 * r } }; }).filter(Boolean);
  for (const h of hubs) taken.push(h.box); const clear = (b, m) => !taken.some(t => hit(b, t, 2)) && !segs.some(([p, q, z]) => crossed(b, p, q, z + m));
  const ends = new Map(); for (const r of runs) for (const h of r.round ? [r.seq[0]] : [r.seq[0], r.seq.at(-1)]) ends.set(h, (ends.get(h) || 0) + 1); let left = 0; const key = [];
  /** Every place where a name could stand, the best first. */
  const spotsOf = h => { const out = [], b = h.box; rows(h.name).forEach((T, kind) => { const w = Math.max(...T.map(measure)), H = T.length * HIGH; for (const far of [0, 9, 18]) for (const [k, [dx, dy]] of [[0, [1, 0]], [1, [-1, 0]], [2, [1, -1]], [3, [1, 1]], [4, [-1, -1]], [5, [-1, 1]], [6, [0, -1]], [7, [0, 1]]]) { const side = dx ? (dy ? 2 : 5) + far : 0, x = dx > 0 ? b.x + b.w + side : dx < 0 ? b.x - side - w : b.x + b.w / 2 - w / 2, y = dy < 0 ? b.y - (dx ? 0 : 4) - H - far + (dx ? 4 : 0) : dy > 0 ? b.y + b.h + (dx ? -4 : 4) + far : b.y + b.h / 2 - H / 2; out.push({ x, y, w, h: H, rows: T, anchor: dx > 0 ? 'start' : dx < 0 ? 'end' : 'middle', v: k * 0.3 + kind * 1.2 + far * 0.4 }); } }); return out.filter(s => !segs.some(([p, q, z]) => crossed(s, p, q, z + 2))).sort((a, c) => a.v - c.v); };
  const free = (b, but) => !taken.some(t => t !== but && hit(b, t, 2)), set = (h, s) => { taken.push(s); h.label = s; }, swap = (old, s) => { taken[taken.indexOf(old)] = s; };
  const name = h => {
    const S = spotsOf(h), s = S.find(q => free(q)); if (s) return set(h, s);
    for (const q of S) { const T = taken.filter(t => hit(q, t, 2)); if (T.length !== 1) continue; const o = hubs.find(g => g.label === T[0]); if (!o) continue; const old = T[0]; swap(old, q); const other = spotsOf(o).find(z => free(z)); if (other) { o.label = other; h.label = q; taken.push(other); return; } swap(q, old); } // the name in the way moves over
    left++; key.push(h);
  };
  const turn = [...hubs].sort((a, b) => b.lines.length - a.lines.length || b.name.length - a.name.length || a.i - b.i), busy = h => (ends.get(h.i) || 0) > 1; turn.filter(busy).forEach(name); // where many lines end the name comes before their signs
  // the sign of a line at both ends, in the direction it would go on; that of a circle beside its first stop
  for (const r of runs) {
    const wide = Math.max(22, r.sign.length * 9 + 10), ends = r.round ? [[r.at[0], r.pts[1], hubs.find(h => h.i === r.seq[0])]] : [[r.pts[0], r.pts[1], hubs.find(h => h.i === r.seq[0])], [r.pts.at(-1), r.pts.at(-2), hubs.find(h => h.i === r.seq.at(-1))]];
    for (const [p, q, h] of ends) { const back = Math.round(angle(p[0] - q[0], p[1] - q[1]) + 8) % 8; let put = null; for (const far of [0, 14, 27, 40]) { for (const t of [0, 1, 7, 2, 6, 3, 5, 4]) { const d = DIR[(back + t) % 8], b = h?.box || { x: p[0] - 6, y: p[1] - 6, w: 12, h: 12 }, x = b.x + b.w / 2 + d[0] * (b.w / 2 + wide / 2 + 5 + far) - wide / 2, y = b.y + b.h / 2 + d[1] * (b.h / 2 + 16 + far) - 11, box = { x, y, w: wide, h: 22 }; if (!clear(box, 1.5)) continue; put = box; break; } if (put) break; } if (!put) continue; taken.push(put); signs.push({ ...put, id: r.l.id, text: r.sign, color: r.color, ink: r.ink }); }
  }
  turn.filter(h => !busy(h)).forEach(name);
  key.sort((a, b) => a.i - b.i).forEach((h, k) => { h.number = k + 1; h.r = Math.max(h.r, 9.5); }); return { hubs, signs, left, key: key.map(h => [h.number, h.name]) };
}
const f1 = v => Math.round(v * 10) / 10;
/** Rounded corners: the curve starts r points before the corner. */
function path(P, round, r = 14) { const L = P.filter((p, k) => !k || Math.hypot(p[0] - P[k - 1][0], p[1] - P[k - 1][1]) > 0.05); if (L.length < 2) return ''; let d = `M${f1(L[0][0])} ${f1(L[0][1])}`; for (let k = 1; k < L.length - 1; k++) { const a = L[k - 1], b = L[k], c = L[k + 1], u = Math.hypot(b[0] - a[0], b[1] - a[1]), v = Math.hypot(c[0] - b[0], c[1] - b[1]), q = Math.min(r, u / 2, v / 2); d += `L${f1(b[0] - (b[0] - a[0]) / u * q)} ${f1(b[1] - (b[1] - a[1]) / u * q)}Q${f1(b[0])} ${f1(b[1])} ${f1(b[0] + (c[0] - b[0]) / v * q)} ${f1(b[1] + (c[1] - b[1]) / v * q)}`; } return `${d}L${f1(L.at(-1)[0])} ${f1(L.at(-1)[1])}${round ? 'Z' : ''}`; }
/**
 * The whole map: { w, h, lines: [{ id, d, width, color, ink, sign, name, mode, dim }], hubs: [{ x, y, a, b, r, many, name, lines, label?: { x, y, w, h, rows, anchor }, number? }], signs, key: [[number, name]] }, or null without lines.
 * key: names for which there was no room even on the largest sheet; a number is in their place. measure: width of a word in points.
 */
export function mapOf(w, list, measure = guess) {
  const all = list.filter(l => l.stops.length > 1); if (!all.length) return null; const g = graphOf(w, all), signs = signsOf(list), G = layout(g); for (const r of g.runs) { r.sign = signs.get(r.l.id); r.color = colorOf(r.l); r.ink = inkOn(r.color); } order(g);
  let out = null; for (const U of [32, 36, 41, 47, 54, 62]) { strands(g, G, U, 1.5); const t = write(g, G, U, measure); if (!out || t.left < out.left) out = { ...t, pts: g.runs.map(r => ({ r, d: path(r.pts, r.round), box: r.pts })) }; if (!t.left) break; }
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; const see = (x, y, w = 0, h = 0) => { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x + w); y1 = Math.max(y1, y + h); }; for (const p of out.pts) for (const q of p.box) see(q[0] - 6, q[1] - 6, 12, 12); for (const h of out.hubs) { see(h.box.x, h.box.y, h.box.w, h.box.h); if (h.label) see(h.label.x, h.label.y, h.label.w, h.label.h); } for (const s of out.signs) see(s.x, s.y, s.w, s.h);
  return { x: x0 - 16, y: y0 - 16, w: x1 - x0 + 32, h: y1 - y0 + 32, lines: out.pts.map(({ r, d }) => ({ id: r.l.id, d, width: WIDTH[r.l.mode], color: r.color, ink: r.ink, sign: r.sign, name: r.l.name, mode: r.l.mode, dim: !!r.l.still || r.l.f?.why === 'broken', points: r.pts })), hubs: out.hubs, signs: out.signs, key: out.key };
}

// The way of a line on what is built: where a stop can stand, the cheapest way through the stops, and whether a way still holds (docs/VITA.md, 5.2). Pure functions of the world: the server, the page and the drawing use the same ones.
import { NET, UNDER, DIRS } from '../constants.js';
import { spanAt } from '../networks.js';

/** [c] Units a tile on board of a line: the speed of its timetable, stops included. The usual service stops wherever somebody asks, or at every station, and goes slower: 11, 7 and 3 (traffic.js). */
export const PACE = { bus: 7, tram: 4, metro: 2 };
export const SPEED = { bus: 2.2, tram: 2.6, metro: 4.5 }, HALT = 0.4;                       // tiles a minute; minutes at each stop
export const ROOM = { bus: 60, tram: 130, metro: 420 }, PRICE = { bus: 14, tram: 26, metro: 70 }; // people in a vehicle; florins a year for one at the peak
export const BANDS = { peak: 1, day: 0.45, night: 0.25 };                                    // what a vehicle costs in each band, in parts of the peak
export const MODE_WORD = { bus: 'autobus', tram: 'tram', metro: 'metropolitana' };
const MOST_LOOKED = 60000, SPAN = NET.BRIDGE | NET.TUNNEL;

/** The station a tile belongs to, or null. */
export function stationAt(w, i) { const b = w.bld[i] ? w.buildings.get(w.bld[i]) : null; return b && (b.type === 't_metro' || b.type === 't_junction') ? b : null; }
/** Can a vehicle of this mode stand on tile i? The same ground the traffic uses; fires and floods, which pass, are not looked at here. */
export const open = (w, mode, i) => (mode === 'metro' ? w.under[i] & UNDER.METRO : w.net[i] & (mode === 'tram' ? NET.TRAM : NET.ROAD)) !== 0;
/** Bridges and tunnels are crossed only along their axis: 1 east-west, 2 north-south, 0 any. Under the ground there is none. */
function axisOf(w, mode, i) { if (mode === 'metro' || !(w.net[i] & SPAN)) return 0; const s = spanAt(w, i % w.size, (i / w.size) | 0); return s ? (s.axis ? 2 : 1) : 0; }
const joins = (w, mode, i, j) => { const no = Math.abs(i - j) === 1 ? 2 : 1; return axisOf(w, mode, i) !== no && axisOf(w, mode, j) !== no; };

/** The tile on which a stop asked for at (x, y) really stands: { i } or { error }. For the metro any tile of a station means the station. */
export function stopAt(w, mode, x, y) {
  if (!w.inb(x, y)) return { error: 'Fuori dalla mappa' }; const i = y * w.size + x;
  if (mode === 'metro') { const b = stationAt(w, i); if (!b) return { error: 'La metropolitana ferma solo dove c’è una stazione o un interscambio' }; for (let Y = b.y; Y < b.y + b.h; Y++) for (let X = b.x; X < b.x + b.w; X++) if (w.under[Y * w.size + X] & UNDER.METRO) return { i: Y * w.size + X }; return { error: 'Questa stazione non è sopra una galleria della metropolitana' }; }
  if (!open(w, mode, i)) return { error: mode === 'tram' ? 'La fermata del tram va sui binari del tram' : w.net[i] & NET.HIGHWAY ? 'Sulla superstrada l’autobus non si ferma' : 'La fermata dell’autobus va su una strada' };
  if (w.net[i] & SPAN) return { error: 'Su un ponte o in galleria non si può scendere' }; return { i };
}
/** The nearest tile to (x, y) where a stop can stand, within r tiles: a finger is wider than a street. Not one of `taken`. */
export function snap(w, mode, x, y, r = 3, taken) {
  let best = null, bd = 1e9; for (let Y = y - r; Y <= y + r; Y++) for (let X = x - r; X <= x + r; X++) { const d = (X - x) ** 2 + (Y - y) ** 2; if (d >= bd || d > r * r + 1 || !w.inb(X, Y)) continue; const q = stopAt(w, mode, X, Y); if (q.error || taken?.has(q.i)) continue; bd = d; best = { x: q.i % w.size, y: (q.i / w.size) | 0, i: q.i }; }
  return best;
}

// The queue of the search: smallest first, and among equals who came first, so that the same ground always gives the same way.
class Queue {
  constructor() { this.a = []; this.n = 0; }
  less(p, q) { return p.f < q.f || (p.f === q.f && p.o < q.o); }
  put(f, k, g) { const { a } = this, e = { f, k, g, o: this.n++ }; let i = a.length; a.push(e); while (i > 0) { const p = (i - 1) >> 1; if (!this.less(e, a[p])) break; a[i] = a[p]; i = p; } a[i] = e; }
  take() { const { a } = this, top = a[0], e = a.pop(); if (a.length) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= a.length) break; if (c + 1 < a.length && this.less(a[c + 1], a[c])) c++; if (!this.less(a[c], e)) break; a[i] = a[c]; i = c; } a[i] = e; } return top; }
}
const T = 4096; // one tile weighs more than any number of turns: turns only choose between ways of the same length
/** From tile a, looking towards d0 (-1: anywhere), to tile b: tiles after a, or null; also when they would be more than `most`: the first of the queue never promises a longer way than the true one. */
function leg(w, mode, a, b, d0, look, most) {
  const n = w.size, bx = b % n, by = (b / n) | 0, far = i => (Math.abs(i % n - bx) + Math.abs(((i / n) | 0) - by)) * T, best = new Map(), from = new Map(), Q = new Queue(), step = [-n, 1, n, -1], axis = new Map(), ax = i => { let v = axis.get(i); if (v === undefined) axis.set(i, v = axisOf(w, mode, i)); return v; };
  Q.put(far(a), a * 4 + (d0 < 0 ? 0 : d0), 0); best.set(a * 4 + (d0 < 0 ? 0 : d0), 0); let first = true;
  while (Q.a.length) {
    const { f, k, g } = Q.take(); if (f >= (most + 1) * T) return null; if (best.get(k) !== g) continue; const i = Math.floor(k / 4), dir = k % 4; if (look.left-- <= 0) return null;
    if (i === b) { const out = []; let q = k; while (Math.floor(q / 4) !== a || from.has(q)) { out.push(Math.floor(q / 4)); q = from.get(q); if (q === undefined) break; } return { tiles: out.reverse(), dir }; }
    const x = i % n, y = (i / n) | 0, here = ax(i);
    for (let d = 0; d < 4; d++) {
      const X = x + DIRS[d][0], Y = y + DIRS[d][1]; if (!w.inb(X, Y) || (!first && d === (dir + 2) % 4)) continue; // it turns round only at a stop
      const j = i + step[d]; if (!open(w, mode, j)) continue; const no = d % 2 ? 2 : 1; if (here === no || ax(j) === no) continue;
      const G = g + T + (d !== dir && !(first && d0 < 0) ? 1 : 0), K = j * 4 + d, old = best.get(K); if (old !== undefined && old <= G) continue; best.set(K, G); from.set(K, k); Q.put(G + far(j), K, G);
    }
    first = false;
  }
  return null;
}
/** The way through these tiles, in order: { route } or { from, to }, the places in the list of the two stops that cannot be joined. most: steps at most, for who would throw a longer way away: on a wide land the search for it costs more than all the rest. */
export function way(w, mode, at, loop, most = Infinity) {
  const route = [at[0]], look = { left: MOST_LOOKED * 4 }, all = loop && at.length > 2 ? [...at, at[0]] : at; let dir = -1;
  for (let k = 1; k < all.length; k++) { look.left = Math.min(look.left, MOST_LOOKED * 4); const r = leg(w, mode, all[k - 1], all[k], dir, look, most - route.length + 1); if (!r) return { from: k - 1, to: k % at.length }; for (const i of r.tiles) route.push(i); dir = r.dir; } return { route };
}
export const tilesOf = (w, stops) => stops.map(q => q.y * w.size + q.x);
/** Does the way of a line still hold, tile by tile, through its stops in order? */
export function holds(w, l) {
  const r = l.route, n = w.size, s = l.stops; if (!r || r.length < 2 || s.length < 2) return false; let k = 0; const end = l.loop && s.length > 2 ? s[0] : s.at(-1), last = end.y * n + end.x;
  if (r[r.length - 1] !== last) return false;
  for (let p = 0; p < r.length; p++) {
    const i = r[p]; if (!open(w, l.mode, i)) return false; if (p) { const d = Math.abs(i - r[p - 1]); if ((d !== 1 && d !== n) || (d === 1 && ((i / n) | 0) !== ((r[p - 1] / n) | 0)) || (w.net[i] | w.net[r[p - 1]]) & SPAN && !joins(w, l.mode, r[p - 1], i)) return false; } else if (i !== s[0].y * n + s[0].x) return false;
    if (k < s.length && i === s[k].y * n + s[k].x) k++;
  }
  if (k < s.length) return false; if (l.mode === 'metro') for (const q of s) if (!stationAt(w, q.y * n + q.x)) return false; return true;
}
/** The way a line runs today: its own while it holds, otherwise a way round found on what is left, or null when there is none. Nothing is written in the line, so that putting a street back puts the line back, and every step can still be undone. */
export function wayOf(w, l) { if (holds(w, l)) return l.route; if (l.stops.length < 2 || l.stops.some(q => stopAt(w, l.mode, q.x, q.y).i !== q.y * w.size + q.x)) return null; return way(w, l.mode, tilesOf(w, l.stops), l.loop).route ?? null; }

// ------------------------------------------------------------------------------------------------ the timetable
/** Minutes of a whole turn: there and back, or once round. */
export const turnOf = (mode, tiles, stops, loop) => (loop ? 1 : 2) * (tiles / SPEED[mode] + HALT * stops);
export const waitOf = (turn, vehicles) => (vehicles > 0 ? turn / (2 * vehicles) : 1e4);
/** Vehicles for a wait under eight minutes, and fewer when there are fewer people about. */
export function fleetFor(turn) { const peak = Math.max(1, Math.min(60, Math.ceil(turn / 15))); return { peak, day: Math.max(1, Math.ceil(peak * 0.6)), night: Math.round(peak * 0.25) }; }
/** Florins a year with the transport paid in full. */
export const costOf = (mode, fleet) => Object.entries(BANDS).reduce((s, [k, part]) => s + PRICE[mode] * part * (fleet?.[k] || 0), 0);
export const bandAt = hour => ((hour >= 7 && hour < 9) || (hour >= 17 && hour < 19) ? 'peak' : hour >= 22 || hour < 5 ? 'night' : 'day');

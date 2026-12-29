// A line as it would be with these stops and these details: the one place where create, edit and preview agree, and the page asks the same before it sends anything (docs/VITA.md, 5.5).
import { cleanLabel } from './words.js';
import { LINE_MODES, MOST_LINES, MOST_ROUTE, MOST_STOPS } from './shapes.js';
import { costOf, fleetFor, stopAt, turnOf, waitOf, way, wayOf } from './lines-ways.js';
import { freshColor, freshName } from './lines-look.js';
import { ALL_TILES } from './lines.js';

/** Stops as asked -> stops as they stand: { stops: [{ x, y, id, name? }], at: tiles } or { error, stop }, the place in the list of the wrong one. Those that stay where they were keep number, name and figures. */
export function halt(w, mode, asked, old = []) {
  const by = new Map(old.map(q => [`${q.x},${q.y}`, q])), seen = new Set(), stops = [], at = []; let next = old.reduce((a, q) => Math.max(a, q.id), 0) + 1; if (asked.length > MOST_STOPS) return { error: `Una linea ha al massimo ${MOST_STOPS} fermate` };
  for (let k = 0; k < asked.length; k++) {
    const q = stopAt(w, mode, asked[k].x, asked[k].y); if (q.error) return { error: q.error, stop: k }; if (seen.has(q.i)) return { error: 'Due fermate sono nello stesso posto', stop: k }; seen.add(q.i); at.push(q.i);
    const x = q.i % w.size, y = (q.i / w.size) | 0, was = by.get(`${x},${y}`), name = asked[k].name === undefined ? was?.name : cleanLabel(asked[k].name, 40) || undefined, s = { x, y, id: was?.id ?? next++ }; if (name) s.name = name; if (was?.f) s.f = was.f; stops.push(s);
  } return { stops, at };
}
/**
 * input: { mode, stops, name, color, loop, still, fleet, fare }; old: the line it changes, if any.
 * { line, route, turn, wait, yearly, price } or { error, stop?, from?, to? }. price: half a year of the vehicles that were not there; yearly: with the transport paid in full.
 */
export function draft(game, input, old = null) {
  const w = game.world, list = game.state.lines?.list || [], mode = old?.mode ?? input.mode; if (!LINE_MODES.includes(mode)) return { error: 'Questo mezzo non ha linee' }; if (!old && list.length >= MOST_LINES) return { error: `Ci sono già ${MOST_LINES} linee: togline una` };
  const loop = !!(input.loop ?? old?.loop), asked = input.stops, l = old ? { ...old } : { id: 0, mode }; let route;
  if (asked) { const h = halt(w, mode, asked, old?.stops); if (h.error) return h; if (h.stops.length < 2) return { error: 'Servono almeno due fermate' }; l.stops = h.stops; } if (l.stops.length < 3 && loop) return { error: 'Una linea circolare vuole almeno tre fermate' };
  if (asked || loop !== !!old?.loop) { const r = way(w, mode, l.stops.map(q => q.y * w.size + q.x), loop); if (!r.route) return { error: 'Queste due fermate non si possono unire', from: r.from, to: r.to }; route = r.route; if (route.length > MOST_ROUTE) return { error: 'Il percorso è troppo lungo' }; if (list.reduce((s, q) => s + (q === old ? 0 : q.route?.length || 0), route.length) > ALL_TILES) return { error: 'Tutte insieme, le linee sono troppo lunghe: accorciane una' }; l.route = route; } else route = wayOf(w, l) ?? l.route ?? [];
  if (loop) l.loop = true; else delete l.loop; if (input.still !== undefined) { if (input.still) l.still = true; else delete l.still; }
  if (input.name !== undefined) { const t = cleanLabel(input.name, 40); if (!t) return { error: 'Il nome della linea è vuoto' }; l.name = t; } l.name ??= freshName(list); l.color = input.color ?? l.color ?? freshColor(list);
  const turn = turnOf(mode, Math.max(0, route.length - 1), l.stops.length, loop); l.fleet = { ...(l.fleet ?? fleetFor(turn)), ...input.fleet }; for (const k of ['peak', 'day', 'night']) l.fleet[k] ??= 0;
  const fare = input.fare ?? l.fare ?? 1; if (fare === 1) delete l.fare; else l.fare = Math.round(fare * 100) / 100;
  const yearly = costOf(mode, l.fleet), before = old ? costOf(mode, old.fleet) : 0; return { line: l, route, turn, wait: waitOf(turn, l.fleet.peak), yearly, more: yearly - before, price: Math.round(Math.max(0, yearly - before) / 2) };
}
/** Puts a line drawn by draft() among the others. s: the slot, day: of the month, so that its first month is not judged as a whole one. */
export function join(s, line, day) { line.id = s.seq; s.seq++; s.list.push(line); (s.run ??= {})[`${line.id}:0`] = day; }
const GAP = 6; // tiles between two stops on the way
/** The stops with others put in between, where two are far apart: about every six tiles on the street, at every station for the metro. { stops: [{ x, y, name? }], added }. */
export function fill(w, mode, stops, loop) {
  const n = w.size, at = stops.map(q => q.y * n + q.x), taken = new Set(at), out = []; let added = 0, room = MOST_STOPS - stops.length; const round = loop && at.length > 2, all = round ? [...at, at[0]] : at;
  for (let k = 0; k < all.length - 1; k++) {
    out.push(stops[k]); const r = way(w, mode, [all[k], all[k + 1]], false).route, m = r ? r.length - 1 : 0; if (!r || room <= 0) continue; const put = p => { const q = stopAt(w, mode, r[p] % n, (r[p] / n) | 0); if (q.error || taken.has(q.i) || room <= 0) return false; taken.add(q.i); room--; added++; out.push({ x: q.i % n, y: (q.i / n) | 0 }); return true; };
    if (mode === 'metro') { for (let p = 1; p < m; p++) put(p); continue; } const parts = Math.max(1, Math.round(m / GAP)); for (let j = 1; j < parts; j++) { const p = Math.round(j * m / parts); for (const d of [0, 1, -1, 2, -2]) if (p + d > 0 && p + d < m && put(p + d)) break; }
  } if (!round) out.push(stops.at(-1)); return { stops: out, added };
}
/** Where a stop put on the way goes in the list: between the two it lies between, or -1 if the way does not pass there. */
export function between(w, line, route, i) { const n = w.size, at = line.stops.map(q => q.y * n + q.x); if (at.includes(i)) return -1; let k = 0; for (const t of route) { if (k < at.length && t === at[k]) k++; if (t === i && k > 0) return k; } return -1; }

// G and H (docs/vita/G-margini.md 3, H-legalita.md 3.4). The town by squares of sixteen tiles, read once a month in one walk over the buildings for both systems: who earns what, where the rent is
// too much, how many homes are the Comune's, which lots are empty, how well shops do and whether a policeman passes by. Nothing is written on a building and nothing here is ever about who somebody is.
import { defOf } from '../sim/shared.js';
import { eraEq } from '../sim/population.js';
import { clamp, clamp01 } from '../sim/util.js';
import { rentFor, tightness } from '../modern/society.js';
import { KINDS } from './desk-kinds.js';
import { blow } from './times.js';
import * as desk from './desk.js';

export const SIDE = 16;
/** A square is known by its name: that of its first tile, divided by the side. The land may grow on any side and the name stays. */
export const keyOf = (w, x, y) => `${Math.floor((x - w.ox) / SIDE)}_${Math.floor((y - w.oy) / SIDE)}`;
/** Its first tile as a place of the frame; it may lie outside the town. */
export const cornerOf = (w, key) => { const [a, b] = key.split('_').map(Number); return { x: a * SIDE + w.ox, y: b * SIDE + w.oy }; };
/** The middle of a square, brought inside the town. */
export const middleOf = (w, key) => { const { x, y } = cornerOf(w, key); return { x: clamp(x + SIDE / 2, w.x0, w.x1 - 1), y: clamp(y + SIDE / 2, w.y0, w.y1 - 1) }; };
/** The buildings whose corner is in a square, by number. */
export function inSquare(w, key) { const out = [], { x, y } = cornerOf(w, key); for (let j = Math.max(w.y0, y); j < Math.min(w.y1, y + SIDE); j++) for (let i = Math.max(w.x0, x); i < Math.min(w.x1, x + SIDE); i++) { const id = w.bld[j * w.size + i], b = id && w.buildings.get(id); if (b && b.x === i && b.y === j) out.push(b); } return out.sort((a, b) => a.id - b.id); }

/** What a home earns against the middle one: low, high. The middle is 1. */
export const LOW = .55, HIGH = 2;
/** A public building that works, 0..1: nothing before it opens, a third without current. */
export const works = b => { const d = defOf(b.type); return b.shut || b.abandoned ? 0 : d.power < 0 && !b.powered ? .3 : 1; };
/** Florins a year for a home of two and a half people, as the city of today earns them. */
export const incomeOf = state => state.modern?.mem?.income ?? (state.modern?.housing?.burden > 0 ? state.modern.housing.rent / state.modern.housing.burden : 2.7);

/** What the shares and the rents of every home depend on, besides the home: read from the state alone, so the page works it out like the server. V: mean value of the ground under the homes; market: a covered market is open. */
export function terms(state, V, market = false) {
  const u = state.unemployment / 100, low0 = .3 + .9 * Math.max(0, u - .04) - .25 * (clamp(state.eq / Math.max(30, eraEq(state.year)), .75, 1.35) - 1), own = Math.min(.3, state.margins?.sum?.share ?? 0);
  return { V, low0, income: incomeOf(state), tight: state.modern?.housing ? tightness({ state, st: state.modern }) * (1 - .5 * own) : 1, reach: market ? 1.04 : 1 };
}
/** Of the people of a home on ground of this value: [part with little, part with plenty]. The others are in the middle. */
export function split(T, value, level = 1) { const z = (value - T.V) / 60 + .12 * (level - 3); return [clamp(T.low0 - .16 * z, .06, .72), clamp(.16 + .14 * z, .02, .7)]; }
/** Part of what a home with little earns that goes in rent there; pact: with an agreement on the rents of the square. */
export const load = (T, value, pact = false) => rentFor(value, T.tight) * (pact ? .8 : 1) * .62 / (LOW * T.income * T.reach);
/** Of the homes with little, how many cannot make it with that rent, 0..1. */
export const tooMuch = l => clamp01((l - .33) / .22);

const PUBLIC = new Set(['s_nursery', 's_elders', 's_daycentre', 's_hostel', 's_desk', 's_cemetery', 'c_hall', 'c_law', 'c_market', 'c_meeting']);
/**
 * One walk. V and pacts as they are now; gives { by: Map(name -> square), open: { type: working }, count: { type: buildings }, people, homes, own, strained, illegal: [building], lodges: [building] }.
 * A square: { key, people, value, low, high, strained, own, shops, shopValue, police, lots, empty, market }; value and shopValue are means weighted by who is there.
 */
export function* walk(world, state, { V, day = state.totalDays } = {}) {
  const w = world, n = w.size, by = new Map(), open = {}, count = {}, illegal = [], lodges = [], S = { by, open, count, people: 0, homes: 0, own: 0, strained: 0, illegal, lodges }, homes = []; let k = 0, sum = 0;
  const at = b => { const key = keyOf(w, b.x, b.y); let a = by.get(key); if (!a) by.set(key, a = { key, people: 0, value: 0, low: 0, high: 0, strained: 0, own: 0, shops: 0, shopValue: 0, police: 0, lots: 0, empty: 0, market: 0 }); return a; };
  for (const b of w.buildings.values()) {
    if ((++k % 500) === 0) yield; const d = defOf(b.type); if (!d) continue; if (PUBLIC.has(b.type)) { open[b.type] = (open[b.type] || 0) + works(b); count[b.type] = (count[b.type] || 0) + 1; if (b.type === 'c_market' && works(b) === 1) at(b).market = 1; continue; }
    if (!d.g && !d.housing) continue; const i = b.y * n + b.x, a = at(b), p = b.people || 0; if (b.illegal) illegal.push(b); if (d.g) { a.lots++; if (b.abandoned) { a.empty++; continue; } }
    if (d.social) lodges.push(b); if (d.sector === 'R' || d.housing) { if (p > 0) { homes.push(b, d, a, w.value[i]); S.people += p; sum += p * w.value[i]; } } else if (d.sector === 'C' && p > 0) { a.shops += p; a.shopValue += w.value[i] * p; a.police += w.police[i] * p; }
  }
  yield; const T = S.terms = terms(state, V ?? (S.people ? sum / S.people : 60), open.c_market >= 1), pact = state.margins?.pact || {};
  for (let q = 0; q < homes.length; q += 4) {
    if ((q % 2000) === 1996) yield; const b = homes[q], d = homes[q + 1], a = homes[q + 2], v = homes[q + 3], p = b.people; a.people += p; a.value += v * p;
    if (d.social && state.margins) { S.own += p; a.own += p; a.low += p; continue; } // whoever has a municipal home pays what he can
    const [low, high] = split(T, v, d.g ? b.level || 1 : 3), hard = p * low * tooMuch(load(T, v, pact[a.key] > day)); a.low += p * low; a.high += p * high; a.strained += hard; S.strained += hard; S.homes += p / 2.4;
  }
  for (const a of by.values()) { if (a.people) a.value /= a.people; if (a.shops) { a.shopValue /= a.shops; a.police /= a.shops; } } return S;
}

const kept = new WeakMap(); // of the month in progress: the second of the two systems reads what the first has walked
export function* survey(sim) { const t = sim.state.totalDays, old = kept.get(sim); if (old && old.day === t && old.world === sim.world) return old.S; const S = yield* walk(sim.world, sim.state); kept.set(sim, { day: t, world: sim.world, S }); return S; }
/** For the page: the squares as they are now, worked out at most once for a day of the calendar. */
const seen = new WeakMap();
export function fresh(world, state) { const it = walk(world, state); let r; do r = it.next(); while (!r.done); return r.value; }
export function now(world, state) { const old = seen.get(world); if (old && old.day === state.totalDays && old.state === state) return old.S; const S = fresh(world, state); seen.set(world, { day: state.totalDays, state, S }); return S; }
/** In the order of their names, so that nothing depends on which building was looked at first. */
export const inOrder = S => [...S.by.values()].sort((a, b) => (a.key < b.key ? -1 : 1));

/** Of the questions a system would ask this month, the one that has waited longest for its rest; none while another of the same system is on the desk or a blow of F is on. list: what desk.put takes. */
export function askOne(sim, of, list) {
  const d = sim.state.desk; if (!list.length || !d || blow(sim) || desk.since(sim, of) === 0) return false; const day = sim.state.totalDays, due = m => (day - (d.rest?.[m.kind]?.day ?? -36000)) / Math.max(1, KINDS[m.kind].rest * 360);
  list.sort((a, b) => due(b) - due(a) || (a.kind < b.kind ? -1 : 1)); for (const m of list) if (desk.put(sim, m)) return true; return false;
}

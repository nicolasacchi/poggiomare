// "Vita": districts, old town, lines, politics, challenge, film (docs/VITA.md); the six systems and the desk of the second group (docs/VITA2.md). The common ground: which slots exist, how a change is made and taken back, how tiles are renamed, and the
// points at which the simulation asks the features. The features themselves are in the files beside this one. A city that has no slot goes through here without a number changing (rule R1).
import * as districts from './districts.js';
import * as heritage from './heritage.js';
import * as lines from './lines.js';
import * as times from './times.js';
import * as wear from './wear.js';
import * as margins from './margins.js';
import * as legality from './legality.js';
import * as country from './country.js';
import * as vocation from './vocation.js';
import * as desk from './desk.js';
import * as politics from './politics.js';
import * as challenge from './challenge.js';
import * as film from './film.js';
import { SHAPES, SLOTS, SYSTEMS, BUILDING_LIFE } from './shapes.js';
import { LIFE_LINES, LIFE_ISSUES, LIFE_LIMIT, ROW_SLOT, LEAST_TAX, POLL_CAP } from './tables.js';
import { clean, move, decided, restored, ordered } from './shape.js';
import { NET } from '../constants.js';

export { SHAPES, SLOTS, SYSTEMS, BUILDING_LIFE, LIFE_LINES, LIFE_ISSUES, LIFE_LIMIT, clean };
/** Plain copies, made at the first look and not while the files are loading: a feature may import any file of the simulation, which in turn comes here. A hook that a feature does not have is simply undefined, also in a test that puts another file in its place. */
export const FEATURES = {}; for (const [id, file] of Object.entries({ districts: () => districts, heritage: () => heritage, lines: () => lines, times: () => times, wear: () => wear, margins: () => margins, legality: () => legality, country: () => country, vocation: () => vocation, desk: () => desk, politics: () => politics, challenge: () => challenge, film: () => film })) { let copy; Object.defineProperty(FEATURES, id, { enumerable: true, get: () => (copy ??= Object.freeze({ ...file() })) }); } Object.freeze(FEATURES); // functions: in the built page a file that imports this one is written after it, and its name would still be empty here
/** Is this feature offered? */
export const ready = id => !!FEATURES[id]?.ready;
/** The rule of a command of these features ({ dept, areas?, tiles? }), or null. */
export function ruleOf(name) { for (const id in FEATURES) { const c = FEATURES[id].commands; if (c && Object.hasOwn(c, name)) return c[name]; } return null; }

const live = state => { let out = null; for (const k of SLOTS) if (state[k] !== undefined) (out ??= []).push(FEATURES[k]); return out; };
/** The systems of the second group that are on, in the order of the month; null in a city that has none: then nothing at all is looked at. */
const six = state => { if (state.desk === undefined) return null; const out = []; for (const k of SYSTEMS) if (state[k] !== undefined) out.push(FEATURES[k]); return out; };
const same = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b);

// ------------------------------------------------------------------------------------------------ save, frames
/** Moves the tiles named by one slot, in place. */
export function moveSlot(key, v, dx, dy, index) { return move(v, SHAPES[key], dx, dy, index); }
/** All the slots of a state: used by the save in both directions. */
export function moveLife(state, dx, dy, index) { for (const k of SLOTS) if (state[k] && typeof state[k] === 'object') moveSlot(k, state[k], dx, dy, index); }
/** The slots of the copy of a state that goes into a save, written in the order of their shapes. */
export function writtenLife(state) { for (const k of SLOTS) if (state[k] !== undefined) state[k] = ordered(state[k], SHAPES[k]); return state; }
/** The slots of a save that cannot be trusted, brought to their shape or taken away; numbers of tiles without a district go back to none. Called once buildings and state are in place. */
export function* cleanLife(world, state) {
  for (const k of SLOTS) if (state[k] !== undefined) { const v = clean(state[k], SHAPES[k], world); if (v === undefined) delete state[k]; else state[k] = v; yield; } // all of them first: a check may read the slot of another
  for (const k of SLOTS) if (state[k] !== undefined) { const v = FEATURES[k].check(state[k], { world, state }); if (v === undefined || v === null) delete state[k]; else state[k] = v; yield; }
  // a desk is there when one of the six is, and only then; what they write on tiles and buildings goes with them
  if (!SYSTEMS.some(k => state[k] !== undefined)) delete state.desk; else state.desk ??= { next: 1, since: Object.fromEntries(SYSTEMS.filter(k => state[k] !== undefined).map(k => [k, state.totalDays])) };
  if (!state.legality || !state.vocation) { let k = 0; for (const b of world.buildings.values()) { if (!state.legality) b.illegal = b.slope = b.shut = undefined; if (!state.vocation) b.trade = undefined; if ((++k % 5000) === 0) yield; } }
  if (!state.country) world.farm = null; else if (!world.farm) world.farm = new Uint8Array(world.size ** 2); else { const f = world.farm, n = world.size; for (let y = world.y0; y < world.y1; y++) { for (let i = y * n + world.x0, to = y * n + world.x1; i < to; i++) if (f[i]) f[i] = covered(world, i) ? 0 : tilled(f[i]); if ((y & 255) === 255) yield; } }
  const d = world.district; if (d && !state.districts) world.district = null; else if (d) { const known = new Uint8Array(256); for (const q of state.districts.list) known[q.id] = 1; const n = world.size; for (let y = world.y0; y < world.y1; y++) { for (let i = y * n + world.x0, to = y * n + world.x1; i < to; i++) if (d[i] && !known[d[i]]) d[i] = 0; if ((y & 255) === 255) yield; } }
}
/** The layer world.farm: bits 0-3 crop (1..8), bits 4-6 class of age (0..5), 0 = not worked. A number that says nothing is 0. */
const tilled = v => ((v & 15) === 0 || (v & 15) > 8 || v >> 4 > 5 ? 0 : v);
/** May this tile be worked? Nothing on it but, at most, a wire. Whatever a person builds or paints there clears the field in the same command (applyDraft), and an undo gives it back. */
export const farmable = (w, i) => !w.bld[i] && !w.zone[i] && !w.water[i] && !w.trees[i] && !w.hazard[i] && !(w.net[i] & ~NET.WIRE);
/** Is there something laid on this tile? Only then does opening a save clear its field, as laying it would have done. Fire, rubble and the trees that grow on it come by themselves, and the city that goes on keeps the number under them until I's month: so must the one opened again. */
const covered = (w, i) => !!(w.bld[i] || w.zone[i] || w.water[i] || w.net[i] & ~NET.WIRE);
/** Takes from the buildings the fields of the systems that are off, as opening the save would do. */
export function bareBuildings(game) { const S = game.state, off = [...(S.legality ? [] : ['illegal', 'slope', 'shut']), ...(S.vocation ? [] : ['trade'])]; for (const b of game.world.buildings.values()) { let patch = null; for (const k of off) if (b[k] !== undefined) { b[k] = undefined; (patch ??= {})[k] = undefined; } if (patch) game.emit('building', { op: 'change', b, patch }); } }
/** The fields appear and go with their system. */
export function laid(game, on) { const w = game.world; if (!!w.farm === on) return; w.farm = on ? new Uint8Array(w.size ** 2) : null; game.emit('tiles', { x0: w.x0, y0: w.y0, x1: w.x1 - 1, y1: w.y1 - 1 }); }
/** The fields of a building that belong to "vita": dropped when they make no sense. */
export function cleanBuilding(b) { for (const k in BUILDING_LIFE) if (k in b && clean(b[k], BUILDING_LIFE[k]) === undefined) delete b[k]; }

// ------------------------------------------------------------------------------------------------ one change, and back
/**
 * The only way a command of these features changes the city. fn(slot, edit) works on a copy of the slot (made by `blank` when there is none) and may
 *   edit.district(i, v)          write the number of a district on a tile
 *   edit.building(b, patch)      change fields of BUILDING_LIFE of a building; undefined takes one away
 *   return a text                the reason, in Italian, why it cannot be done: nothing has changed and nothing is paid
 * Returns { ok: true, cost } or { ok: false, error }. The step can be undone like a building, by who made it, while nobody has touched the same records.
 * undo: false for what has no way back (a promise, a vote).
 */
export function change(game, id, fn, { blank, cost = 0, undo = true } = {}) {
  const S = game.state, w = game.world, shape = SHAPES[id]; if (!shape) throw new Error('no such slot'); if (S.over) return { ok: false, error: 'La partita è finita' };
  if (cost > 0 && !S.sandbox && !S.editor && cost > S.funds) return { ok: false, error: 'Fondi insufficienti' };
  const had = S[id], slot = had === undefined ? (SYSTEMS.includes(id) || id === 'desk' ? undefined : blank?.()) /* the six begin with their switch, never with a command */ : structuredClone(had); if (slot === undefined) return { ok: false, error: 'In questa città non è ancora in uso' };
  const cells = new Map(), marks = [], edit = { district(i, v) { cells.set(i, v); }, building(b, patch) { for (const k in patch) { if (!Object.hasOwn(BUILDING_LIFE, k)) throw new Error('field of another'); marks.push([b.id, k, b[k], patch[k]]); } } };
  const why = fn(slot, edit); if (typeof why === 'string') return { ok: false, error: why };
  const now = clean(slot, shape, w); if (now === undefined || lost(decided(slot, shape), now)) throw new Error(`the change of ${id} does not fit its shape`); if (id === 'districts') { const known = new Set(now.list.map(q => q.id)); for (const v of cells.values()) if (v && !known.has(v)) throw new Error('tiles of a district that is not there'); }
  S[id] = now; const step = { id, first: had === undefined, was: decided(had ?? blank(), shape), after: decided(now, shape), cells: paint(game, cells), marks: marks.filter(([bid, k, , v]) => mark(game, bid, k, v)) };
  const paid = game.charge(cost); if (undo) game.keepStep({ life: step, cost: paid }); changed(game, id); return { ok: true, cost: paid };
}
/** Has cleaning taken away something the command wrote? Then who wrote it has forgotten a limit: better a mistake that is seen than a record that is paid for and gone. */
const lost = (a, b) => (Array.isArray(a) ? !Array.isArray(b) || a.length !== b.length || a.some((q, k) => lost(q, b[k])) : a !== null && typeof a === 'object' ? !b || typeof b !== 'object' || Object.keys(a).some(k => a[k] !== undefined && lost(a[k], b[k])) : b === undefined);
function paint(game, cells) {
  const w = game.world, n = w.size, out = []; if (!cells.size) return out; const d = w.district ??= new Uint8Array(n * n); let x0 = n, y0 = n, x1 = -1, y1 = -1;
  for (const [i, v] of cells) { const old = d[i]; if (old === v) continue; d[i] = v; out.push([i, old, v]); const x = i % n, y = (i / n) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (out.length) game.emit('tiles', { x0, y0, x1, y1 }); return out;
}
function mark(game, id, k, v) { const b = game.world.buildings.get(id); if (!b || b[k] === v) return false; b[k] = v; game.emit('building', { op: 'change', b, patch: { [k]: v } }); return true; }
/** Whoever depends on it works it out again: streets, budget, windows. id: a slot, or a list of slots of the second group, so that the accounts are made once. */
export function changed(game, id) { const { sim } = game, l = [id].flat(); if (l.some(k => (k === 'wear' || k === 'times') && game.state[k])) { sim.traffic.stale(); sim.traffic.feel(); game.touchUtilities(); /* the streets are searched again at once: in a large city their turn is one day in two */ } if (l.some(k => k === 'desk' || SYSTEMS.includes(k))) { sim.policyChanged(); for (const of of l) game.emit('life', { of }); return; } if (id === 'lines') { sim.traffic.stale(); game.touchUtilities(); } if (id === 'districts') sim.traffic.feel(); sim.refreshBudget(); game.emit('life', { of: id }); }

const CLASH = Symbol('clash');
/** From `now`, which has gone on, the step that led from `was` to `after` is taken away; records nobody has touched since come back as they were. */
function takeBack(now, was, after, s) {
  if (same(was, after)) return now; if (same(now, after)) return was; if (now === undefined || was === undefined || after === undefined) throw CLASH;
  if (s.t === 'rec') { const o = {}; for (const g of [s.need, s.may]) for (const k in g) { const q = takeBack(now[k], was[k], after[k], g[k]); if (q !== undefined) o[k] = q; } return o; }
  if (s.t === 'list' && s.key) {
    const at = l => new Map(l.map(q => [q[s.key], q])), N = at(now), W = at(was), A = at(after), out = []; for (const id of new Set([...N.keys(), ...W.keys()])) { const q = takeBack(N.get(id), W.get(id), A.get(id), s.of); if (q !== undefined) out.push(q); }
    if (out.length > s.most) throw CLASH; return out.sort((a, b) => (a[s.key] < b[s.key] ? -1 : 1));
  }
  throw CLASH;
}
/** Takes back a step of change(); false when something it touched has changed since. */
export function revertLife(game, { id, first, was, after, cells, marks }) {
  const S = game.state, w = game.world, shape = SHAPES[id], full = S[id], now = full === undefined ? undefined : decided(full, shape); let back;
  try { back = takeBack(now, was, after, shape); } catch (e) { if (e === CLASH) return false; throw e; }
  for (const [i, , v] of cells) if ((w.district?.[i] ?? 0) !== v) return false; for (const [bid, k, , v] of marks) { const b = w.buildings.get(bid); if (!b || b[k] !== v) return false; }
  const alive = id === 'districts' ? new Set(back?.list.map(q => q.id)) : null, home = v => (v && !alive.has(v) ? 0 : v); // a district deleted meanwhile takes no tile back
  if (first && same(back, was)) back = undefined; /* the city is again one that has never used it */ else back = clean(restored(back, full, shape), shape, w); if (back === undefined) delete S[id]; else S[id] = back;
  paint(game, new Map(cells.map(([i, old]) => [i, alive ? home(old) : old]))); for (const [bid, k, old] of marks) mark(game, bid, k, old); changed(game, id); return true;
}
/** The same step in another frame. tile(i) throws for a tile that is not there. */
export function moveStep({ id, first, was, after, cells, marks }, dx, dy, tile) { const m = v => moveSlot(id, structuredClone(v), dx, dy, tile); return { id, first, was: m(was), after: m(after), cells: cells.map(([i, a, b]) => [tile(i), a, b]), marks: marks.map(q => q.slice()) }; }

// ------------------------------------------------------------------------------------------------ the questions of the simulation
// Each asks only the features whose slot exists. With none the answer is the neutral one, and nothing is drawn, written or summed.
const ask = (sim, name, f) => { const l = live(sim.state); if (l) for (const F of l) if (F[name]) f(F[name]); };
/** Points to add to the rate of the city for this building. */
export const taxPoints = (game, b, key) => (game.state.districts === undefined ? 0 : districts.taxPoints(game, b, key));
export function maxLevel(sim, b, i) { const s = sim.state; let top = 5; if (s.districts !== undefined) top = Math.min(top, districts.maxLevel(sim.game, b, i)); if (s.heritage !== undefined) top = Math.min(top, heritage.maxLevel(sim.game, b, i)); return top; }
export const sproutRate = (sim, sector, i) => (sim.state.districts === undefined ? 1 : districts.sproutRate(sim.game, sector, i));
/** A protected building is neither replaced nor cleared away, neither by growth nor by the pickaxe. Works on the page too. */
export const kept = (game, b) => (game.state.heritage !== undefined || game.state.districts !== undefined) && heritage.guarded(game, b);
const most = new WeakMap(); // one array for each simulation, only when two of them expect something
/** The traffic a driver expects, in place of world.traffic, or null: on each street the most that any of them says. */
export function felt(sim) {
  let out = null, mine = false; ask(sim, 'felt', f => {
    const a = f(sim); if (!a) return; if (!out) { out = a; return; } const { n, area: A } = sim;
    if (!mine) { let m = most.get(sim); if (!m || m.length !== n * n) most.set(sim, m = new Uint8Array(n * n)); for (let y = A.y0; y < A.y1; y++) m.set(out.subarray(y * n + A.x0, y * n + A.x1), y * n + A.x0); out = m; mine = true; }
    for (let y = A.y0; y < A.y1; y++) for (let i = y * n + A.x0, to = y * n + A.x1; i < to; i++) if (a[i] > out[i]) out[i] = a[i];
  }); return out;
}
// the six go through `effects` and its ceilings, never through these two
export function pull(sim, q) { const l = live(sim.state), mine = l && six(sim.state); if (l) for (const F of l) if (F.pull && !mine?.includes(F)) F.pull(sim, q); }
export function visitors(sim, v) { const l = live(sim.state), mine = l && six(sim.state); if (l) for (const F of l) if (F.visitors && !mine?.includes(F)) v = F.visitors(sim, v); return v; }
export function field(sim, name) { ask(sim, 'field', f => f(sim, name)); }
/** The same with a breath after each system: on wide land each of them goes over the whole of it. */
export function* fieldTurns(sim, name) { for (const k of SLOTS) if (sim.state[k] !== undefined && FEATURES[k].field) { FEATURES[k].field(sim, name); yield; } }
/** A line of LIFE_LINES exists in the accounts only while its slot does. */
export function book(sim, income, expense) {
  const { state } = sim, B = state.budget; for (const [side, rows] of [['income', income], ['expense', expense]]) for (const k in LIFE_LINES[side]) if (state[ROW_SLOT[k] ?? k] !== undefined) rows[k] = 0; else if (k in rows) { delete rows[k]; if (!(k in B.ytd[side])) delete B.current[side][k]; }
  ask(sim, 'book', f => f(sim, income, expense));
  const l = six(state); if (!l) return; const t = { R: 1, C: 1, I: 1 }; for (const F of l) F.taxes?.(sim, t); for (const k in t) if (t[k] !== 1) income[`tax${k}`] *= Math.max(LEAST_TAX, t[k]);
}
/** The reasons of the six are summed and pressed together: each keeps its share, the sum never goes over what the difficulty allows. */
export function worries(sim, w) {
  const l = live(sim.state), mine = six(sim.state); if (l) for (const F of l) if (F.worries && !mine?.includes(F)) F.worries(sim, w); if (!mine) return;
  const q = {}; for (const F of mine) F.worries?.(sim, q); let sum = 0; for (const k in q) sum += q[k] = Math.max(0, q[k] || 0); if (!sum) return; const cap = POLL_CAP[sim.state.difficulty] ?? POLL_CAP.normal, share = cap * (1 - Math.exp(-sum / cap)) / sum; for (const k in q) w[k] = (w[k] || 0) + q[k] * share;
}
export function ways(T, sim) { ask(sim, 'ways', f => f(T, sim)); }
export function rode(T, sim, end, people) { if (sim.state.lines !== undefined) lines.rode(T, sim, end, people); }
export function* month(sim, when) { const l = live(sim.state); if (l) for (const F of l) if (F.month) yield* F.month(sim, when); }
export function* verdict(sim, when) { const l = live(sim.state); if (l) for (const F of l) if (F.verdict) yield* F.verdict(sim, when); }
/** Why this command cannot be given in this city now, in Italian, or null: what a vote has bound, what a challenge forbids. The API layer asks before every command, the page to grey out a control. */
export function barred(game, command, input) { const l = game?.state && live(game.state); if (l) for (const F of l) { const why = F.barred?.(game, command, input); if (why) return why; } return null; }

// ------------------------------------------------------------------------------------------------ what only the six are asked (docs/VITA2.md, 3)
/** Adds to fx what the six give, held by LIFE_LIMIT. Called whenever fx is written again, many times a month: each hook only adds to the empty record it gets, and reads slots and constants. */
export function effects(sim, fx) { const l = six(sim.state); if (!l) return; const add = {}; for (const k in LIFE_LIMIT) add[k] = 0; Object.seal(add); /* an effect without a ceiling is an error, not a way round */ for (const F of l) F.effects?.(sim, add); for (const k in LIFE_LIMIT) { const [a, b] = LIFE_LIMIT[k], v = add[k]; if (v) fx[k] += v < a ? a : v > b ? b : v; } }
export function factors(sim) { const l = six(sim.state); if (l) for (const F of l) F.factors?.(sim); }
export function people(sim) { const l = six(sim.state); if (l) for (const F of l) F.people?.(sim); }
/** The dead of the month beyond those of age: [{ n, weights: twenty numbers }], or null. */
export function losses(sim) { let out = null; const l = six(sim.state); if (l) for (const F of l) { const q = F.losses?.(sim); if (q?.n > 0) (out ??= []).push(q); } return out; }
export function market(sim, sector, d) { const l = six(sim.state); if (l) for (const F of l) if (F.market) d = F.market(sim, sector, d); return d; }
/** After the weather of the day. A hook that has changed something `effects` reads answers true. */
export function rain(sim) { const l = six(sim.state); let moved = false; if (l) for (const F of l) if (F.rain?.(sim)) moved = true; return moved; }
/** true: no great disaster of the game today. */
export const quiet = sim => !!six(sim.state)?.some(F => F.quiet?.(sim));
export function crowd(T, sim) { const l = six(sim.state); if (l) for (const F of l) F.crowd?.(T, sim); }
/** What it costs to take tiles away from who uses them: { cost, note } or null. */
export function takes(game, tiles) { const l = six(game.state); let out = null; if (l && tiles.length) for (const F of l) { const q = F.takes?.(game, tiles); if (q) out = out ? { cost: out.cost + (q.cost || 0), note: [out.note, q.note].filter(Boolean).join(' ') } : { cost: q.cost || 0, note: q.note }; } return out; }
export function price(game, plan, input) { const l = six(game.state); let k = 1; if (l) for (const F of l) if (F.price) k *= F.price(game, plan, input); return k; }
export function built(sim, b, how) { const l = six(sim.state); if (l) for (const F of l) F.built?.(sim, b, how); }
export function gone(game, b) { const l = six(game.state); if (l) for (const F of l) F.gone?.(game, b); }
/** The rest of the desk: last step of the day, and after the poll. */
export function day(sim) { if (sim.state.desk !== undefined) desk.daily(sim); }
export function polled(sim) { if (sim.state.desk !== undefined) desk.polled(sim); }
export const running = state => state.desk !== undefined;
/** One sentence from each system for who comes back after some time away. */
export function summary(game, since) { const l = six(game.state); return l ? l.map(F => F.summary?.(game, since)).filter(Boolean) : []; }

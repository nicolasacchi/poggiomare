// "Vita": districts, old town, lines, politics, challenge, film (docs/VITA.md). The common ground: which slots exist, how a change is made and taken back, how tiles are renamed, and the
// points at which the simulation asks the features. The features themselves are in the files beside this one. A city that has no slot goes through here without a number changing (rule R1).
import * as districts from './districts.js';
import * as heritage from './heritage.js';
import * as lines from './lines.js';
import * as politics from './politics.js';
import * as challenge from './challenge.js';
import * as film from './film.js';
import { SHAPES, SLOTS, BUILDING_LIFE } from './shapes.js';
import { clean, move, decided, restored } from './shape.js';

export { SHAPES, SLOTS, BUILDING_LIFE, clean };
/** Plain copies, made at the first look and not while the files are loading: a feature may import any file of the simulation, which in turn comes here. A hook that a feature does not have is simply undefined, also in a test that puts another file in its place. */
export const FEATURES = {}; for (const [id, file] of Object.entries({ districts, heritage, lines, politics, challenge, film })) { let copy; Object.defineProperty(FEATURES, id, { enumerable: true, get: () => (copy ??= Object.freeze({ ...file })) }); } Object.freeze(FEATURES);
/** Is this feature offered? */
export const ready = id => !!FEATURES[id]?.ready;
/** Rows of the budget that appear only in a city that has the slot: they are not in BUDGET_LINES, or every city would get them. */
export const LIFE_LINES = { income: {}, expense: { districts: 'Regole dei quartieri', heritage: 'Restauri e tutele', lines: 'Linee del trasporto' } };
/** Reasons of the poll that only these features give (approval.js adds the words to its own). */
export const LIFE_ISSUES = { heritage: 'Case antiche trascurate', lines: 'Mezzi affollati', promises: 'Promesse non mantenute', rules: 'Regole dei quartieri' };
/** The rule of a command of these features ({ dept, areas?, tiles? }), or null. */
export function ruleOf(name) { for (const id in FEATURES) { const c = FEATURES[id].commands; if (c && Object.hasOwn(c, name)) return c[name]; } return null; }

const live = state => { let out = null; for (const k of SLOTS) if (state[k] !== undefined) (out ??= []).push(FEATURES[k]); return out; };
const same = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b);

// ------------------------------------------------------------------------------------------------ save, frames
/** Moves the tiles named by one slot, in place. */
export function moveSlot(key, v, dx, dy, index) { return move(v, SHAPES[key], dx, dy, index); }
/** All the slots of a state: used by the save in both directions. */
export function moveLife(state, dx, dy, index) { for (const k of SLOTS) if (state[k] && typeof state[k] === 'object') moveSlot(k, state[k], dx, dy, index); }
/** The slots of a save that cannot be trusted, brought to their shape or taken away; numbers of tiles without a district go back to none. Called once buildings and state are in place. */
export function* cleanLife(world, state) {
  for (const k of SLOTS) {
    if (state[k] === undefined) continue; let v = clean(state[k], SHAPES[k], world); if (v !== undefined) v = FEATURES[k].check(v, { world, state }); if (v === undefined || v === null) delete state[k]; else state[k] = v; yield;
  }
  const d = world.district; if (d && !state.districts) world.district = null; else if (d) { const known = new Uint8Array(256); for (const q of state.districts.list) known[q.id] = 1; const n = world.size; for (let y = world.y0; y < world.y1; y++) { for (let i = y * n + world.x0, to = y * n + world.x1; i < to; i++) if (d[i] && !known[d[i]]) d[i] = 0; if ((y & 255) === 255) yield; } }
}
/** The fields of a building that belong to the old town: dropped when they make no sense. */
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
  const had = S[id], slot = had === undefined ? blank?.() : structuredClone(had); if (slot === undefined) return { ok: false, error: 'In questa città non è ancora in uso' };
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
/** Whoever depends on it works it out again: streets, budget, windows. */
function changed(game, id) { const { sim } = game; if (id === 'lines') { sim.traffic.stale(); game.touchUtilities(); } if (id === 'districts') sim.traffic.feel(); sim.refreshBudget(); game.emit('life', { of: id }); }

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
export const felt = sim => (sim.state.districts === undefined ? null : districts.felt(sim));
export function pull(sim, q) { ask(sim, 'pull', f => f(sim, q)); }
export function visitors(sim, v) { ask(sim, 'visitors', f => { v = f(sim, v); }); return v; }
export function field(sim, name) { ask(sim, 'field', f => f(sim, name)); }
/** A line of LIFE_LINES exists in the accounts only while its slot does. */
export function book(sim, income, expense) {
  const { state } = sim; for (const k in LIFE_LINES.expense) if (state[k] !== undefined) expense[k] = 0; else if (k in expense) { delete expense[k]; if (!(k in state.budget.ytd.expense)) delete state.budget.current.expense[k]; }
  ask(sim, 'book', f => f(sim, income, expense));
}
export function worries(sim, w) { ask(sim, 'worries', f => f(sim, w)); }
export function ways(T, sim) { if (sim.state.lines !== undefined) lines.ways(T, sim); }
export function rode(T, sim, end, people) { if (sim.state.lines !== undefined) lines.rode(T, sim, end, people); }
export function* month(sim, when) { const l = live(sim.state); if (l) for (const F of l) if (F.month) yield* F.month(sim, when); }
export function* verdict(sim, when) { const l = live(sim.state); if (l) for (const F of l) if (F.verdict) yield* F.verdict(sim, when); }
/** Why this command cannot be given in this city now, in Italian, or null: what a vote has bound, what a challenge forbids. The API layer asks before every command, the page to grey out a control. */
export function barred(game, command, input) { const l = game?.state && live(game.state); if (l) for (const F of l) { const why = F.barred?.(game, command, input); if (why) return why; } return null; }

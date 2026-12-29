// A - Centro storico (docs/VITA.md, 3). Each building carries its own `decay`, `guard` and `restored` (BUILDING_LIFE in shapes.js), the city the slot state.heritage.
import { buildingDef } from '../catalog.js';
import { defOf } from '../sim/shared.js';
import { clamp, clamp01 } from '../sim/util.js';
import { TEMPLATES } from '../newspaper.js';
import { byId, grain } from './districts.js';

export const ready = false;
export const commands = {
  heritage: { dept: 'all' },
  protect_building: { dept: 'piano', tiles: (game, i) => footprint(game, i.building) }, restore_building: { dept: 'piano', tiles: (game, i) => footprint(game, i.building) }, set_heritage_fund: { dept: 'sindaco' },
};
/** The numbers of docs/VITA.md marked [c], measured there. */
export const H = Object.freeze({
  old: 40, wear: 0.19, need: 1.6, care: 1.5, neglected: 60, sound: 10, loss: 1 / 60, look: 3600, share: 0.3, near: 3, top: 3, charmSquare: 12, charmFull: 400, charmMost: 0.25, value: 8, valueNear: 4, blight: 4, crime: 3, restore: 0.55, memory: 180,
});
/** Public buildings that grow old with the town. The others are machines, or were a gift: nobody keeps them for their age. */
export const CIVIC = new Set(['s_library', 's_museum', 's_school', 's_college', 's_hospital', 's_fire', 's_police', 's_prison', 't_rail', 't_ferry', 'w_tower', 'p_plaza', 'p_garden', 'p_arena', 'p_beach', 'p_marina']);

/** The tiles of a building, or null when there is none. */
export function footprint(game, id) { const w = game.world, b = w.buildings.get(id); if (!b) return null; const l = []; for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) l.push(y * w.size + x); return l; }
/** Calendar year in which a building was put up: the day is in every save since the first one. */
export const yearOf = (state, b) => state.startYear + Math.floor((b.builtDay ?? 0) / 360);
export const ageOf = (state, b) => Math.max(0, (state.totalDays - (b.builtDay ?? 0)) / 360);
/** Does this kind of building grow old: what has grown by itself and the civic ones above. */
export const lasts = b => !!defOf(b.type)?.g || CIVIC.has(b.type);
/** Old enough for the old town. */
export const isOld = (state, b) => state.totalDays - (b.builtDay ?? 0) >= H.old * 360 && lasts(b);
/** Is it protected, by itself or because its district is an old town? There, what is old enough, or has been: `decay` and `restored` are written only on those. */
export const guarded = (game, b) => !!b.guard || !!game.world.district && !!byId(game.state, game.world.district[b.y * game.world.size + b.x])?.rules?.historic && (b.decay !== undefined || b.restored !== undefined || isOld(game.state, b));
/** 0.6 at forty years, 1.4 from a hundred and twenty. */
export const ageK = years => 0.6 + 0.8 * clamp01((years - 40) / 80);
/** What is really paid of the needed care, 0..1.5: a commissioner cuts it by half. */
const fundOf = state => state.heritage?.fund ?? (state.districts?.list.some(d => d.rules?.historic) ? 100 : 0); // an old town that has just been declared: its fund opens, full, with the new month
export const paidOf = state => fundOf(state) / 100 * (state.commissioner ? 0.5 : 1);
/** Florins a year for the care of one old building with the fund at 100: whole for a protected one, a part for the others, whose owners do the rest. */
export const careOf = (game, b) => (4 + 0.9 * b.w * b.h * ageK(ageOf(game.state, b))) * (guarded(game, b) ? 1 : H.share);
export const upkeepOf = (game, b) => careOf(game, b) * paidOf(game.state);
/** What it would cost to build that surface today. */
export const worthOf = b => { const d = defOf(b.type); return d?.g ? 60 * b.w * b.h * (0.6 + 0.4 * (b.level || 1)) * (d.grow[1] === 'H' ? 1.8 : 1) : d?.cost || 0; };
export const restoreCost = b => Math.max(1, Math.round(H.restore * worthOf(b) * (0.3 + (b.decay || 0) / 100)));
/** Decay added in a year. use: see useOf. Above what is needed the walls slowly get better, less where the house is in trouble. */
export function yearlyDecay(state, b, value) { const years = ageOf(state, b), k = H.need - H.care * paidOf(state), use = useOf(b, value); return 12 * H.wear * ageK(years) * (k > 0 ? k * use : k / use); }
const useOf = (b, value) => (b.abandoned ? 2 : (defOf(b.type)?.g && (b.powered === false || b.watered === false) ? 1.3 : 1) * (value > 153 ? 0.8 : 1)); // 153: 60 of 100
/** In words and in marks for the renderer: 'new', 'old', 'worn', 'neglected', 'restored'. */
export function stateOf(state, b) { if ((b.decay || 0) >= H.neglected) return 'neglected'; if (b.restored !== undefined && state.totalDays - b.restored < H.look && !(b.decay >= 25)) return 'restored'; if (b.decay === undefined && !isOld(state, b)) return 'new'; return b.decay >= 25 ? 'worn' : 'old'; }
export const STATES = { new: 'recente', old: 'antico', worn: 'segnato', neglected: 'trascurato', restored: 'restaurato' };
export const nameOf = b => buildingDef(b.type)?.name || 'Edificio';

/** Weight in the poll of protection taken away: it fades in six months. */
export const liftedWeight = (state, l) => { const age = l ? state.totalDays - l.day : H.memory; return age < 0 || age >= H.memory ? 0 : Math.min(0.3, 0.06 + 0.02 * l.n) * (1 - age / H.memory); };
/** The record after another n have lost it. */
export const lift = (state, was, n) => (n > 0 ? { day: state.totalDays, n: Math.min(1e6, n + (was && state.totalDays - was.day < H.memory ? was.n : 0)) } : was);

// ---- hooks (1.7)
export function check(slot) { return slot; }
const LOST = [['Non ha retto: {name}', 'Anni di infiltrazioni e nessuna mano sui muri. Nella notte è venuto giù tutto, per fortuna senza feriti.'], ['Un pezzo di {city} in meno', '{name}: i vicini lo dicevano da tempo. Restano le macerie e una fotografia in municipio.']];

export function* month(sim) {
  const { state, world: w, game, n } = sim; if (!TEMPLATES.heritageLost) TEMPLATES.heritageLost = LOST; let k = 0, old = 0, guard = 0, fresh = 0, bad = 0, cost = 0; const gone = [], squares = new Map(), limit = state.totalDays - H.old * 360;
  for (const b of w.buildings.values()) {
    if ((++k % 500) === 0) yield; if (b.decay === undefined) { if (b.guard === undefined && (b.builtDay ?? 0) > limit || !lasts(b)) continue; if (b.decay === undefined && (b.builtDay ?? 0) <= limit) wear(game, b, 0); }
    if (b.decay !== undefined && b.id % 12 === state.month) { const v = clamp(b.decay + yearlyDecay(state, b, w.value[b.y * n + b.x]), 0, 100); if (v !== b.decay) wear(game, b, Math.round(v * 100) / 100); if (b.decay >= 100 && sim.rng.chance(1 - (1 - H.loss) ** 12)) { gone.push(b.id); continue; } }
    const g = guarded(game, b), look = stateOf(state, b); old++; if (look === 'restored') fresh++; if (look === 'neglected') bad++; cost += upkeepOf(game, b);
    if (g) { guard++; if (look !== 'neglected') { const q = ((b.y - w.oy) >> 4) * 4096 + ((b.x - w.ox) >> 4); squares.set(q, (squares.get(q) || 0) + ageK(ageOf(state, b)) * (look === 'restored' ? 1.5 : 1) * (CIVIC.has(b.type) ? 2 : 1)); } }
  }
  yield; let lost = 0; for (const id of gone) { const b = w.buildings.get(id); if (!b) continue; game.removeBuilding(id, { rubble: true }); sim.report('heritageLost', { name: nameOf(b), x: b.x, y: b.y }, 'bad'); lost++; }
  let charm = 0; for (const v of squares.values()) charm += H.charmSquare * (1 - Math.exp(-v / H.charmSquare)); const s = state.heritage; if (s) s.f = { old, guarded: guard, restored: fresh, neglected: bad, lost: Math.min(1e9, (s.f?.lost || 0) + lost), charm: Math.min(1e6, Math.round(charm * 100) / 100), cost: clamp(Math.round(cost), 0, 1e12) };
}
/** Written on the building; told only when it can be seen. */
function wear(game, b, v) { const mark = q => (q === undefined ? -1 : q >= H.neglected ? 3 : q >= 45 ? 2 : q >= 25 ? 1 : 0), was = mark(b.decay); b.decay = v; if (mark(v) !== was) game.emit('building', { op: 'change', b, patch: { decay: v } }); }

/** Around a protected building, and in the whole of an old town, nothing rises over the third level. The protected one does not change at all. */
export function maxLevel(game, b, i) {
  if (guarded(game, b)) return b.level || 1; if (!(b.level >= H.top)) return 5; const w = game.world, n = w.size; if (w.district && byId(game.state, w.district[i])?.rules?.historic) return b.level; let last = 0;
  for (let y = Math.max(w.y0, b.y - H.near), y1 = Math.min(w.y1, b.y + b.h + H.near); y < y1; y++) for (let x = Math.max(w.x0, b.x - H.near), x1 = Math.min(w.x1, b.x + b.w + H.near); x < x1; x++) { const id = w.bld[y * n + x]; if (id && id !== last && id !== b.id) { last = id; const o = w.buildings.get(id); if (o && guarded(game, o)) return b.level; } } return 5;
}
export const tourismOf = state => Math.min(H.charmMost, (state.heritage?.f?.charm || 0) / H.charmFull);
export function visitors(sim, v) { return v * (1 + tourismOf(sim.state)); }
const spare = new WeakMap(); // one array for each simulation, always left at nothing
/** Protected and well kept: the place is worth more for a few steps around. Neglected: less, and less safe. */
export function field(sim, name) {
  if (name !== 'value' && name !== 'crime') return; const { world: w, state, game, n, area: A } = sim, layer = w[name], L = []; let sum = spare.get(sim); if (!sum || sum.length !== n * n) spare.set(sim, sum = new Float32Array(n * n));
  for (const b of w.buildings.values()) { if (b.decay === undefined && b.guard === undefined) { if (!w.district || !guarded(game, b)) continue; } const bad = b.decay >= H.neglected; if (bad) L.push(b, name === 'value' ? -H.blight : H.crime, 2); else if (name === 'value' && guarded(game, b)) L.push(b, H.value, H.valueNear); }
  const each = f => { for (let k = 0; k < L.length; k += 3) { const b = L[k], e = L[k + 1], r = L[k + 2]; for (let y = Math.max(A.y0, b.y - r), y1 = Math.min(A.y1, b.y + b.h + r); y < y1; y++) for (let x = Math.max(A.x0, b.x - r), x1 = Math.min(A.x1, b.x + b.w + r); x < x1; x++) { const d = Math.max(b.x - x, x - b.x - b.w + 1, b.y - y, y - b.y - b.h + 1, 0); f(y * n + x, e * (1 - d / (r + 1)), x, y); } } };
  if (!L.length) return; each((i, e) => { const v = sum[i]; sum[i] = e > 0 && name === 'value' ? (v < 0 ? v + e : Math.max(v, e)) : name === 'value' ? Math.max(-3 * H.blight, v + e) : Math.min(3 * H.crime, v + e); }); // charm does not add up, neglect does, to a point
  each((i, _, x, y) => { const e = sum[i]; if (!e) return; sum[i] = 0; if (layer[i]) layer[i] = clamp(Math.floor(layer[i] + e * 0.4 + grain(w, x, y)), 0, 255); });
}
/** Yearly amounts of the budget: the care of the old buildings, as far as the fund goes. */
export function book(sim, income, expense) { let t = 0; if (sim.state.heritage.fund > 0) for (const b of sim.world.buildings.values()) if (b.decay !== undefined || b.guard !== undefined) t += upkeepOf(sim.game, b); expense.heritage = t; }
/** Reasons people give at the poll of the month: w[reason] += weight, reasons of LIFE_ISSUES. */
export function worries(sim, w) { const { f, lifted } = sim.state.heritage, bad = f?.neglected ? 0.25 * clamp01(f.neglected / Math.max(8, (f.old || 0) * 0.4)) : 0, v = bad + liftedWeight(sim.state, lifted); if (v > 0) w.heritage = (w.heritage || 0) + v; }

// H - Legalità (docs/vita/H-legalita.md). Tenders, houses without a licence, shops under blackmail, trust. State in state.legality; `illegal`, `slope`, `shut` on the buildings.
// What is dark (works, known, grip, shield, traces, rng) is in the save and nowhere else: no text, event, question or figure of this file tells it. What an office may read is told by
// src/api/life/legality.js, which knows who asks. The words name who does wrong by what he does, never by where he is from.
//   works[].wait   while the building is gone: the day it went (an undo may give it back); while it stands: the day somebody said «aspetta»
import { NET, WATER, ZONE } from '../constants.js';
import { defOf, capacityOf } from '../sim/shared.js';
import { SimRng, hashSeed, clamp, clamp01, florins, fmt, toWhen } from '../sim/util.js';
import { deptOfBuilding } from '../council/departments.js';
import * as desk from './desk.js';
import * as wear from './wear.js';
import { deptOf as rowOf } from '../sim/economy.js';
import { blow } from './times.js';
import { strain } from './margins.js';
import { officeOf, dateOf, whenText } from './politics.js';
import { survey, inOrder, keyOf, works as working, askOne } from './squares.js';

export const ready = true;
export const commands = {
  legality: { dept: 'all' }, set_legality: { dept: 'sindaco' },
};
/** All the numbers of the system. */
export const H = Object.freeze({
  controls: Object.freeze({ leggeri: Object.freeze({ cost: 2, c: .2 }), normali: Object.freeze({ cost: 7, c: .45 }), fitti: Object.freeze({ cost: 14, c: .7 }) }), safe: Object.freeze({ cost: 2, k: .1 }), books: Object.freeze({ cost: 1, k: .05 }), boost: .1, base: .75, hall: .15, law: .1, // florins a year for 1000 people
  big: 700, town: 3000, open: 24, wait: Object.freeze([20, 30, 30, 150]), late: Object.freeze([60, 180]), sound: 8,
  // times the price; times the wait; how often late and how often bad, less with controls; how bad
  tender: Object.freeze({ ribasso: Object.freeze({ price: .9, wait: 1.3, late: [.45, .3], bad: [.5, .4], flaw: [20, 70] }), equa: Object.freeze({ price: 1, wait: 1, late: [.1, .07], bad: [.1, .07], flaw: [15, 45] }), rapida: Object.freeze({ price: 1.18, wait: 0, late: [0, 0], bad: [.18, .1], flaw: [15, 50] }) }),
  found: [.012, .02], breaks: .004, more: 1.4, keep: .0004, mend: 30, asked: 1000, sue: .35, sueWin: [.25, .35, .2],
  houses: Object.freeze({ from: 1200, rate: .9, after: 3600, times: 1.6, looks: 400, each: 80, sea: 2, people: 7, step: 10, down: 30, up: 20, kept: 160 }), slide: .0002,
  shops: 40, grip: .035, hot: 50, leak: .25, demand: .05, crime: .22, shield: 6 * 360, cool: [.4, .65], stir: 8,
  favour: .06, gain: [.03, .06], recent: 360, trace: [.004, .012], fades: 3600, forgets: 7200, vote: 180, fine: 2, anger: -12, trust: 1080, hallSaves: .05,
  // attention gives something back: with real controls more people pay what they owe, and the town believes a little more in who governs. Measured from what the default gives alone
  even: .34, span: .5, paid: .03, thanks: .016,
});
export const TENDERS = Object.keys(H.tender);
const ratio = (v, k = 1e4) => Math.round(v * k) / k, day = sim => sim.state.totalDays, rngOf = (state, L) => new SimRng(L.rng ?? hashSeed(state.seed + ':regole')), slot = sim => sim.state.legality;

/** The slot of a city in which the system is switched on. Works built before are not looked at. */
export function begin(game, { later = false } = {}) { return { controls: 'normali', tender: 'equa', safe: false, books: false }; }
/** The ground under a house without a licence becomes a zone of low homes, so that it stays a home; what was not open opens. */
export function end(game) { const w = game.world; for (const b of [...w.buildings.values()]) { if (b.illegal) zoned(game, b); if (b.shut) opens(game, b); } }
export function leaving(game) {
  let houses = 0, shut = 0; for (const b of game.world.buildings.values()) { if (b.illegal) houses++; if (b.shut) shut++; } const l = []; if (houses) l.push(houses === 1 ? 'La casa senza licenza diventa una casa come le altre.' : `Le ${fmt(houses)} case senza licenza diventano case come le altre.`);
  if (shut) l.push(shut === 1 ? 'L’edificio che aspettava di aprire apre subito.' : `I ${fmt(shut)} edifici che aspettavano di aprire aprono subito.`); l.push('Si torna a costruire senza gara, al prezzo di listino.'); return l;
}
function zoned(game, b) { const w = game.world; for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) w.zone[y * w.size + x] = ZONE.R_LOW; game.emit('tiles', { x0: b.x, y0: b.y, x1: b.x + b.w - 1, y1: b.y + b.h - 1 }); }
const opens = (game, b) => { game.changeBuilding(b, { shut: undefined }); delete b.shut; game.touchUtilities(); };

// ------------------------------------------------------------------------------------------------ how much is looked at
/** How the offices are set now: the least, and nothing more, while the city saves. */
export const setting = sim => { const L = slot(sim); return desk.lean(sim) ? { controls: 'leggeri', safe: false, books: false } : L; };
export const yearly = (q, population) => (H.controls[q.controls].cost + (q.safe ? H.safe.cost : 0) + (q.books ? H.books.cost : 0)) * population / 1000;
/** 0..1: how likely it is that what is wrong is seen. */
export const look = (q, { hall = 0, law = 0, boost = false } = {}) => clamp01(H.controls[q.controls].c * (H.base + H.hall * Math.min(1, hall) + H.law * Math.min(1, law)) + (q.safe ? H.safe.k : 0) + (q.books ? H.books.k : 0) + (boost ? H.boost : 0));
const keen = L => clamp01(((L.sum?.k ?? H.even) - H.even) / H.span);
/** Who governs today, by the number or the name that the vote has written. */
export const mayorOf = state => { const o = officeOf(state); return String(o ? o.id ?? o.name : state.mayor ?? '').slice(0, 80); };

// ------------------------------------------------------------------------------------------------ works
/** Is this given by tender? A building of the catalogue from 700 florins, in a town of 3,000. Not what is a gift or grows by phases, nor what rises again where there is rubble: there nobody waits for a tender. */
export const byTender = (state, def) => state.legality !== undefined && !!def && !def.grown && !['grow', 'honour', 'great'].includes(def.cat) && !def.honour && def.cost >= H.big && state.population >= H.town && !state.sandbox;
/** May it open later than it is built? Only what serves people and runs on current: nobody is left in the dark, thirsty or among rubbish by a form. */
export const waits = def => ['service', 'leisure', 'transport'].includes(def.cat) && def.power < 0;
export const waitOf = (def, how) => { const [a, b, lo, hi] = H.wait; return waits(def) ? Math.round(clamp(a + def.cost / b, lo, hi) * H.tender[how].wait) : 0; };
const RISK = [[.12, 'basso'], [.25, 'medio'], [2, 'alto']], word = p => RISK.find(q => p < q[0])[1];
/** The three ways to give a work, as a person may weigh them: times the price, the day it opens (0: at once), the risk in a word. The odds are those of the controls everybody can see, never of a work. */
export function offers(state, def) { const k = state.legality?.sum?.k ?? H.even; return TENDERS.map(how => { const T = H.tender[how], n = waitOf(def, how); return { how, factor: T.price, days: n, opens: n ? state.totalDays + n : 0, late: ratio(Math.max(0, T.late[0] - T.late[1] * k), 100), risk: word(T.bad[0] - T.bad[1] * k) }; }); }
const rubble = plan => { const l = plan.draft?.cells.hazard; if (!l) return false; for (const v of l.values()) if (!v) return true; return false; };
/** Times the price of what a plan builds. input: the command as it came, with `tender` when somebody has chosen one. */
export function price(game, plan, input) { const b = plan.draft?.added[0]; if (!b || !byTender(game.state, defOf(b.type))) return 1; if (rubble(plan)) { rubbled.add(b); return 1; } return H.tender[howOf(game.state, input)].price; }
const rubbled = new WeakSet(); // the buildings of a plan that rise again where something fell: price() reads the plan, built() sees only the building
const howOf = (state, input) => (Object.hasOwn(H.tender, input?.tender ?? '') ? input.tender : state.legality.tender);

/** A building was placed by a command. how: { command } or { back: true }, when an undo has put it back. */
export function built(sim, b, how) {
  const { state, game } = sim, L = slot(sim), t = day(sim), list = L.open ?? [], d = defOf(b.type); if (how.back) { const q = L.works?.find(same(b)); if (q) delete q.wait; if (b.shut) L.open = sorted([...list.filter(o => o.id !== b.id), { id: b.id, at: { x: b.x, y: b.y }, until: b.shut }]).slice(0, H.open); return; }
  if (!byTender(state, d) || rubbled.has(b)) return; const given = howOf(state, how.command), tied = L.traces?.find(q => q.bound); if (tied) delete tied.bound; // the firm that has paid gets this one: at the price that was read, with its own way of working
  const n = list.length < H.open ? waitOf(d, given) : 0; if (n) { game.changeBuilding(b, { shut: t + n }); L.open = sorted([...list.filter(o => o.id !== b.id), { id: b.id, at: { x: b.x, y: b.y }, until: t + n }]); }
  const works = (L.works ?? []).filter(q => q.id !== b.id); works.push({ id: b.id, type: b.type, born: b.builtDay ?? t, at: { x: b.x, y: b.y }, day: t, how: tied ? 'ribasso' : given, cost: Math.round(d.cost * H.tender[given].price) }); L.works = room(sorted(works));
}
const sorted = l => l.sort((a, b) => a.id - b.id), same = b => q => q.id === b.id && q.type === b.type && q.born === (b.builtDay ?? q.born);
/** No more than a hundred and twenty works are followed: the first to go are the oldest of those that are sound or mended, then the oldest. */
function room(l) { while (l.length > 120) { const old = (a, q) => (!a || q.day < a.day ? q : a), out = l.filter(q => q.fixed || q.flaw < H.sound).reduce(old, null) ?? l.reduce(old, null); l.splice(l.indexOf(out), 1); } return l; }
export function gone(game, b) { const L = game.state.legality, q = L.works?.find(same(b)); if (q) q.wait = game.state.totalDays; if (L.open?.some(o => o.id === b.id)) L.open = L.open.filter(o => o.id !== b.id); if (L.known?.some(o => o.id === b.id)) L.known = L.known.filter(o => o.id !== b.id); }
/** What it takes to put right a work done badly. */
export const repair = q => Math.max(1, Math.round(q.cost * (.15 + (q.flaw || 0) / 120)));
const flawed = q => q.flaw >= H.sound && !q.fixed, nameOf = b => defOf(b.type)?.name || 'Edificio';
/** With E on, a work done badly is wear of its square, and E asks for the money: here nothing more is paid. */
const worn = state => state.wear !== undefined;
const tilesOf = (w, b) => { const l = []; for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) l.push(y * w.size + x); return l; };

/** Every day, after the weather: what was to open today opens. */
export function rain(sim) {
  const { state, game, world: w } = sim, L = slot(sim), t = day(sim); if (!L.open?.length) return false; const now = L.open.filter(o => o.until <= t); if (!now.length) return false; L.open = L.open.filter(o => o.until > t);
  for (const o of now) { const b = w.buildings.get(o.id); if (!b?.shut) continue; opens(game, b); desk.news(sim, o.late ? 'legalityLateOpen' : 'legalityOpen', { name: nameOf(b), x: b.x, y: b.y }, 'good'); } sim.dirtyUtilities = true; game.emit('life', { of: 'legality' }); return true;
}

// ------------------------------------------------------------------------------------------------ hooks (docs/VITA2.md, 3)
export function check(L, { world, state }) {
  const t = state.totalDays, at = id => world.buildings.get(id); if (L.works) L.works = L.works.filter(q => at(q.id) || q.wait !== undefined && t - q.wait <= 35); /* whether it is still the same building is looked at by the month */ if (L.known) L.known = L.known.filter(q => at(q.id));
  const open = []; for (const b of world.buildings.values()) if (b.shut) { if (b.shut <= t || b.shut > t + 800 || open.length >= H.open) { delete b.shut; continue; } open.push({ id: b.id, at: { x: b.x, y: b.y }, until: b.shut, ...(L.open?.find(o => o.id === b.id)?.late ? { late: true } : {}) }); } if (open.length || L.open) L.open = open;
  for (const k in L.shield || {}) if (L.shield[k] > t + H.shield) delete L.shield[k]; if (L.boost > t + 1080) delete L.boost; if (L.amnesty > t) delete L.amnesty; if (L.traces) L.traces = L.traces.filter(q => q.day <= t); if (L.trust && (L.trust.from > t || L.trust.until <= L.trust.from)) delete L.trust; return L;
}
export function effects(sim, fx) { const L = slot(sim); fx.demandC -= H.demand * (L.sum?.grip || 0); fx.approval += H.thanks * keen(L); }
/** What the shops give to who blackmails them is not declared; where somebody looks, more people declare. */
export function taxes(sim, t) { const L = slot(sim), more = 1 + H.paid * keen(L); t.R *= more; t.I *= more; t.C *= more * (1 - H.leak * (L.sum?.grip || 0)); }
/** What a firm gives in secret in a year. A twelfth goes among the taxes of the shops when each month is closed (economy.js) and in no forecast: a jump in the accounts, which everybody reads, would tell the choice. */
export const quietly = state => { let v = 0; for (const q of state.legality?.traces ?? []) if (state.totalDays - q.day < 360) v += q.gain; return v; };
/** The street of a shop that pays is a little less safe. */
export function field(sim, name) {
  const L = slot(sim); if (name !== 'crime' || !L.grip) return; const { world: w, n } = sim; for (const b of w.buildings.values()) { if (b.abandoned || !(b.people > 0) || defOf(b.type)?.sector !== 'C') continue; const g = L.grip[keyOf(w, b.x, b.y)]; if (!g) continue;
    for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) { const i = y * n + x; w.crime[i] = clamp(Math.round(w.crime[i] + .6 * H.crime * g * (1 - w.police[i] / 320)), 0, 255); } }
}
/** The controls, and what a bad work that has been found costs more each year until it is mended. Of those nobody has found, the accounts know nothing. */
export function book(sim, income, expense) {
  const { state } = sim, L = slot(sim); expense.legality = yearly(setting(sim), state.population);
  // what a bad work costs more every year is in the row of its own department, among the upkeep: here it would tell everybody that there is one
  if (L.works && !worn(state)) for (const q of L.works) { const row = q.known !== undefined && flawed(q) && rowOf(defOf(q.type)); if (row && row in expense) expense[row] += H.keep * q.flaw * q.cost; }
  if (state.margins === undefined) { let hall = 0; for (const b of sim.world.buildings.values()) if (b.type === 'c_hall') hall = Math.max(hall, working(b)); expense.admin *= 1 - H.hallSaves * hall; }
}
/** What is left of a scandal, 0..1: it fades in three years. */
export const doubt = state => { const q = state.legality?.trust, t = state.totalDays; return !q || t >= q.until ? 0 : q.big * clamp01((q.until - t) / Math.max(1, q.until - q.from)); };
export function worries(sim, w) { const g = slot(sim).sum?.grip || 0, v = .35 * clamp01((g - .15) / .5), u = .35 * doubt(sim.state); if (v > 0) w.blackmail = v; if (u > 0) w.trust = u; }

export function* month(sim) {
  const { state, world: w, game } = sim, L = slot(sim), S = yield* survey(sim), t = day(sim), n = k => S.open[k] || 0, rng = rngOf(state, L), Q = setting(sim), pop = Math.max(1, S.people), law = Math.min(1, n('c_law')), k = look(Q, { hall: n('c_hall'), law, boost: L.boost > t }), save = () => { L.rng = rng.s; };
  // --- works, by number
  const still = []; let flaw = null;
  for (const q of L.works ?? []) {
    const b = w.buildings.get(q.id), there = !!b && same(b)(q); if (!there) { if (q.wait !== undefined && t - q.wait <= 35) still.push(q); continue; } still.push(q); const T = H.tender[q.how];
    if (q.flaw === undefined) {
      const late = rng.next() < T.late[0] - T.late[1] * k, more = H.late[0] + rng.int(H.late[1]), bad = rng.next() < T.bad[0] - T.bad[1] * k, how = T.flaw[0] + rng.int(T.flaw[1] - T.flaw[0]), fine = rng.int(H.sound); q.flaw = bad ? how : fine;
      if (late && b.shut) { q.late = more; game.changeBuilding(b, { shut: b.shut + more }); L.open = (L.open ?? []).map(o => (o.id === q.id ? { ...o, until: b.shut, late: true } : o)); desk.news(sim, 'legalityLate', { name: nameOf(b), when: whenText(state, b.shut), x: b.x, y: b.y }, 'bad'); }
      if (bad && worn(state)) wear.shoddy(sim, tilesOf(w, b), Math.min(30, q.flaw / 2)); continue;
    }
    if (!flawed(q)) continue; const seen = rng.next() < H.found[0] + H.found[1] * k, falls = rng.next() < H.breaks * q.flaw / 40; if (falls) { broke(sim, L, q, b); continue; }
    if (seen && q.known === undefined) { q.known = t; L.known = sorted([...(L.known ?? []).filter(o => o.id !== q.id), { id: q.id, at: { x: b.x, y: b.y }, dept: deptOfBuilding(b.type), price: repair(q), day: t }]).slice(-24); }
    if (q.known !== undefined && q.cost >= H.asked && !(q.wait !== undefined && t - q.wait < 4 * 360) && (!flaw || q.known < flaw.known)) flaw = q;
  }
  L.works = still; if (L.known) L.known = L.known.filter(o => still.some(q => q.id === o.id && flawed(q))); save(); yield;
  // --- houses without a licence
  const h = H.houses, want = clamp01((state.demand.R - .25) / .5) * (.6 + .8 * clamp01(4 * (state.margins ? strain(sim) : .3))), most = Math.floor(Math.max(0, Math.min(h.each, pop / 300, Math.min(h.kept, pop / 150) - (L.kept || 0)))), list = S.illegal;
  const rate = pop < h.from ? 0 : Math.min(4, h.rate * want * (1 - k) ** 1.3 * Math.sqrt(pop / 10000) * (L.amnesty !== undefined && t - L.amnesty < h.after ? h.times : 1)); let tries = Math.floor(rate + rng.next()), came = 0;
  while (tries-- > 0 && list.length < most) { const i = site(sim, rng); if (i < 0) break; const x = i % sim.n, y = (i / sim.n) | 0, b = game.addBuilding('RL_1', x, y, { illegal: 1, level: 1, free: true, ...(w.maxH(x, y) > w.minH(x, y) ? { slope: 1 } : {}) }); if (!b) break; b.people = 4; b.stress = 0; list.push(b); came++; }
  const slopes = list.filter(b => b.slope); if (rng.next() < H.slide * slopes.length * (.5 + (state.weather?.wetness ?? 0)) && !state.disasters.length && state.settings?.disasters !== false && !blow(sim)) { const b = slopes[rng.int(slopes.length)]; if (game.triggerDisaster('landslide', b.x, b.y)?.ok) desk.news(sim, 'legalitySlide', { x: b.x, y: b.y }, 'bad'); }
  save(); yield;
  // --- who asks the shops for money
  const grip = {}, was = L.grip ?? {}, shield = L.shield; let people = 0, sum = 0, hot = 0; for (const key in shield ?? {}) if (shield[key] <= t) delete shield[key];
  for (const a of inOrder(S)) { if (a.shops < H.shops) continue; const weak = clamp01((130 - a.shopValue) / 90), alone = 1 - clamp01(a.police / 150), aim = 100 * clamp01((pop - 2500) / 5000) * clamp01(.18 + .55 * weak + .45 * alone + .3 * clamp01((state.unemployment - 6) / 15) - .6 * k - .2 * a.market - (shield?.[a.key] > t ? .25 : 0)), g = ratio((was[a.key] ?? 0) + (aim - (was[a.key] ?? 0)) * H.grip, 100); people += a.shops; sum += a.shops * g; if (g >= .5 && Object.keys(grip).length < 512) grip[a.key] = g; if (g > hot) hot = g; }
  L.grip = grip; const mean = people ? sum / people / 100 : 0;
  // --- what was taken in secret comes out, sooner before a vote
  const vote = state.politics?.on ? state.politics.next - t : 1e9, traces = [];
  for (const q of L.traces ?? []) { if (t - q.day > H.forgets) continue; if (rng.next() < (H.trace[0] + H.trace[1] * k) * (t - q.day > H.fades ? .5 : 1) * (vote >= 0 && vote <= H.vote ? 3 : 1)) out(sim, L, q, Q.safe); else traces.push(q); } L.traces = traces;
  // --- a firm offers something for the next work
  const offer = pop > H.town && still.some(q => t - q.day < H.recent) && rng.next() < H.favour * (1 - .6 * k), gain = Math.round(Math.max(500, sim.lastIncome || 0) * (H.gain[0] + (H.gain[1] - H.gain[0]) * rng.next())); save();
  const houses = list.length, taken = Math.max(0, state.budget.current.income.taxC || 0); L.sum = { k: ratio(k), grip: ratio(mean), leak: ratio(taken / Math.max(.1, 1 - H.leak * mean) * H.leak * mean, 1), houses, slopes: slopes.length, waiting: L.open?.length || 0 }; if (came) game.emit('life', { of: 'legality' });
  const asks = []; if (offer) asks.push({ kind: 'favour', data: { gain } }); if (houses - (L.seen || 0) >= h.step) asks.push({ kind: 'houses', data: { houses, slopes: slopes.length } }); if (hot > H.hot) asks.push({ kind: 'blackmail' });
  if (flaw) asks.push({ kind: 'flaw', at: flaw.at, data: { id: flaw.id, price: repair(flaw) } }); askOne(sim, 'legality', asks);
}
/** It gives way: mended at once, for more than it would have cost, and shut for a month when it can wait. */
function broke(sim, L, q, b) {
  const cost = Math.round(repair(q) * H.more), d = defOf(b.type), t = day(sim); sim.charge('legality', cost); q.fixed = true; delete q.known; if (L.known) L.known = L.known.filter(o => o.id !== q.id);
  if (waits(d) && !b.shut && (L.open?.length ?? 0) < H.open) { sim.game.changeBuilding(b, { shut: t + H.mend }); L.open = sorted([...(L.open ?? []), { id: b.id, at: { x: b.x, y: b.y }, until: t + H.mend }]); sim.game.touchUtilities(); } desk.news(sim, 'legalityBroke', { name: nameOf(b), cost: florins(cost), x: b.x, y: b.y }, 'bad');
}
/** A favour comes out. Whoever governs today pays the fine; if it was another, half of all: «la giunta di allora», and no name. */
function out(sim, L, q, safe) {
  const { state } = sim, mine = q.by === mayorOf(state), t = day(sim), big = mine ? 1 : .5, fine = Math.round(q.gain * H.fine * big); sim.charge('penalties', fine); desk.thank(sim, H.anger * big); L.trust = { from: t, until: t + H.trust, big: Math.max(big, ratio(doubt(state))) }; desk.news(sim, mine ? 'legalityTrace' : 'legalityOldTrace', { fine: florins(fine), how: safe ? 'Una segnalazione protetta: chi ha parlato non lo saprà nessuno.' : 'Tutto è partito da una fattura dimenticata in un cassetto.' }, 'bad');
}
/** A free tile near a street, on a slope of one step or by the sea. The tiles are counted along the town, so another frame gives the same. */
function site(sim, rng) {
  const w = sim.world, n = w.size, A = sim.area; for (let q = 0; q < H.houses.looks; q++) {
    const i = sim.nth(rng.int(sim.lots)), x = i % n, y = (i / n) | 0; if (w.zone[i] || w.bld[i] || w.water[i] || w.net[i] || w.hazard[i] || sim.traffic.door(i) < 0) continue; const rise = w.maxH(x, y) - w.minH(x, y); if (rise === 1) return i; if (rise > 1) continue;
    for (let r = -H.houses.sea; r <= H.houses.sea; r++) if (x + r >= A.x0 && x + r < A.x1 && w.water[i + r] === WATER.SEA || y + r >= A.y0 && y + r < A.y1 && w.water[i + r * n] === WATER.SEA) return i;
  } return -1;
}

// ------------------------------------------------------------------------------------------------ questions
const illegal = w => { const l = []; for (const b of w.buildings.values()) if (b.illegal) l.push(b); return l; }, income = game => Math.max(500, Object.values(game.state.budget.current.income).reduce((a, b) => a + b, 0));
const work = (sim, m) => slot(sim).works?.find(q => q.id === m.data.id && flawed(q));
/** The square where the grip is strongest now. It is never told by the card, which everybody reads: whoever may know looks at the map. */
const hottest = L => { let k = null; for (const q in L.grip || {}) if (L.grip[q] > H.hot && (!k || L.grip[q] > L.grip[k])) k = q; return k; };
export const kinds = {
  flaw: {
    needs: ['at', 'id', 'price'], dept: (game, m) => deptOfBuilding(game.world.buildings.get(m.data.id)?.type || ''), valid: (sim, m) => { const b = sim.world.buildings.get(m.data.id); return !!b && !defOf(b.type).g && (slot(sim).works === undefined || !!work(sim, m)); },
    card: (game, m) => { const b = game.world.buildings.get(m.data.id), p = m.data.price; return {
      title: `${nameOf(b)}: un lavoro fatto male`, text: 'I controlli hanno trovato travi più sottili e cemento più povero di quelli pagati. Per ora regge, ma ogni anno costa di più e un giorno può cedere.', def: 'wait',
      choices: [{ id: 'fix', label: 'Ripara ora', price: p, then: 'Torna come doveva essere dal primo giorno.' }, { id: 'sue', label: 'Chiedi i danni alla ditta', price: Math.max(1, Math.round(p * H.sue)), then: 'Se il giudice dà ragione alla città ripara la ditta. Se no, si è speso per niente e la storia si perde.' }, { id: 'wait', label: 'Aspetta', then: 'Si continua a pagare di più, e se cede costa quasi la metà in più.' }],
    }; },
    answer: (sim, m, c) => { const L = slot(sim), q = work(sim, m); if (!q) return; if (c === 'wait') { q.wait = day(sim); return; } const forget = () => { L.known = (L.known ?? []).filter(o => o.id !== q.id); }; if (c === 'fix') { q.fixed = true; forget(); desk.thank(sim, 1); return; }
      const rng = rngOf(sim.state, L), law = [...sim.world.buildings.values()].some(b => b.type === 'c_law' && working(b) === 1), won = rng.next() < H.sueWin[0] + H.sueWin[1] * (L.sum?.k ?? H.even) + (law ? H.sueWin[2] : 0); L.rng = rng.s; if (won) q.fixed = true; else delete q.known; forget(); desk.news(sim, won ? 'legalityWon' : 'legalityLost', { name: nameOf(sim.world.buildings.get(q.id)), x: q.at.x, y: q.at.y }, won ? 'good' : 'neutral'); },
  },
  houses: {
    needs: ['houses'], valid: sim => { for (const b of sim.world.buildings.values()) if (b.illegal) return true; return false; },
    card: game => { const l = illegal(game.world), n = l.length, s = l.filter(b => b.slope).length; return {
      title: 'Case senza licenza', text: `${n === 1 ? 'Una casa è venuta su' : `${fmt(n)} case sono venute su`} di notte, un muro per volta, dove le case costano meno di un affitto.${s ? ` ${s === 1 ? 'Una sta' : `${fmt(s)} stanno`} su un pendio che può franare.` : ''} Dentro ci vive gente vera, e non paga tasse.`, def: 'leave',
      choices: [{ id: 'down', label: 'Demolisci', price: n * H.houses.down, then: 'Prima si offre una casa comunale, poi arrivano le ruspe. Il terreno torna libero, qualcuno resta senza casa.' }, { id: 'allow', label: 'Regolarizza', then: `Entrano ${florins(n * H.houses.up)} di multe e da domani pagano le tasse. Per dieci anni altri ci proveranno.` }, { id: 'leave', label: 'Lascia stare', then: 'Restano dove sono: niente tasse, e quando piove forte si guarda il pendio.' }],
    }; },
    answer: (sim, m, c) => {
      const { game, state } = sim, L = slot(sim), l = illegal(sim.world); if (c === 'leave') { L.seen = l.length; return; } L.seen = 0;
      if (c === 'allow') { for (const b of l) { zoned(game, b); game.changeBuilding(b, { illegal: undefined, slope: undefined }); delete b.illegal; delete b.slope; } L.kept = Math.min(400, (L.kept || 0) + l.length); L.amnesty = day(sim); sim.earn('grants', l.length * H.houses.up); desk.news(sim, 'legalityAmnesty', { n: l.length }, 'neutral'); if (L.sum) L.sum = { ...L.sum, houses: 0, slopes: 0 }; return; }
      let out = 0; for (const b of l) { out += b.people || 0; game.removeBuilding(b.id, { rubble: false }); } if (state.margins) { for (const b of sim.world.buildings.values()) { if (!out) break; if (!defOf(b.type)?.social || b.shut || !b.powered) continue; const take = Math.min(out, Math.max(0, capacityOf(b) - (b.people || 0))); b.people = (b.people || 0) + take; out -= take; } state.margins.street = ratio(Math.min(state.population * .025, (state.margins.street || 0) + out * .05), 100); }
      desk.thank(sim, -3); if (L.sum) L.sum = { ...L.sum, houses: 0, slopes: 0 };
    },
  },
  blackmail: {
    valid: sim => slot(sim).grip === undefined || !!hottest(slot(sim)),
    card: game => { const inc = income(game); return {
      title: 'Botteghe sotto ricatto', text: 'In alcune vie qualcuno passa ogni mese a chiedere soldi ai negozianti, e quasi tutti pagano per stare tranquilli. Un panettiere si è deciso a raccontarlo.', def: 'no',
      choices: [{ id: 'shield', label: 'Sostieni chi denuncia', price: Math.round(60 + inc * .015), then: 'Avvocati, una porta nuova e la fila davanti al suo banco. Dove si parla insieme, per sei anni chi ricatta fatica a tornare.' }, { id: 'patrol', label: 'Più pattuglie', price: Math.round(30 + inc * .004), then: 'Per un po’ girano al largo. Poi, piano, tornano.' }, { id: 'no', label: 'Non ora', then: 'Il panettiere riabbassa la voce, e in quelle vie si paga ancora.' }],
    }; },
    answer: (sim, m, c) => { const L = slot(sim), k = hottest(L); if (!k) return; if (c === 'no') { L.grip[k] = Math.min(100, L.grip[k] + H.stir); return; } L.grip[k] = ratio(L.grip[k] * H.cool[c === 'shield' ? 0 : 1], 100); if (c === 'patrol') { desk.thank(sim, .5); return; }
      const s = L.shield ??= {}; if (Object.keys(s).length >= 8) delete s[Object.keys(s).reduce((a, q) => (s[q] < s[a] ? q : a))]; s[k] = day(sim) + H.shield; L.boost = Math.max(L.boost || 0, day(sim) + 720); desk.thank(sim, 2); desk.news(sim, 'legalityTogether', {}, 'good'); },
  },
  favour: {
    needs: ['gain'], valid: sim => sim.state.population >= H.town * .8,
    card: (game, m) => ({
      title: 'Una lettera riservata', text: `Una ditta di costruzioni offre ${florins(m.data.gain)} alla cassa della città e vorrebbe il prossimo cantiere. Se accetti può venire fuori, anche fra anni: multa doppia e tre anni di sfiducia.`, def: 'no',
      choices: [{ id: 'yes', label: 'Accetta', then: `${florins(m.data.gain)} in dodici mesi, confusi tra le tasse delle botteghe. Il prossimo lavoro grande sarà loro, fatto a modo loro.` }, { id: 'no', label: 'Rifiuta', then: 'La lettera torna indietro senza risposta.' }, { id: 'tell', label: 'Rifiuta e denuncia', then: 'La denuncia è pubblica: per tre anni chi controlla i cantieri ha gli occhi più aperti.' }],
    }),
    answer: (sim, m, c) => { const L = slot(sim), t = day(sim); if (c === 'yes') { L.traces = [...(L.traces ?? []), { day: t, gain: m.data.gain, by: mayorOf(sim.state), bound: true }].slice(-24); return; } if (c === 'no') { desk.thank(sim, .5); return; } L.boost = Math.max(L.boost || 0, t + 1080); desk.thank(sim, 1); desk.news(sim, 'legalityTold', {}, 'good'); },
  },
};
/** The largest thing that has happened, in one sentence, for who comes back; or null. What is dark is not said. */
export function summary(game, since) {
  const s = game.state, L = s.legality, q = L?.trust; if (!L) return null; if (q && q.from >= since) return 'È venuto fuori un favore: la città ha pagato una multa e si fida meno del comune.'; const late = L.open?.filter(o => o.late).length || 0, n = L.sum?.houses || 0;
  if (late) return late === 1 ? 'Un cantiere è in ritardo.' : `${late} cantieri sono in ritardo.`; if (n >= 10) return `${fmt(n)} case senza licenza${L.sum.slopes ? `, ${fmt(L.sum.slopes)} su un pendio` : ''}.`; return null;
}
/** «a marzo», «a marzo 1962» when it is not this year or the next months. */
export const opening = (state, until) => { const d = dateOf(state, until), near = until - state.totalDays < 300; return `${toWhen(whenText(state, until).split(' ')[0])}${near ? '' : ` ${d.year}`}`; };

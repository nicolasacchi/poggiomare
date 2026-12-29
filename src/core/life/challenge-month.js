// B - Sfida del mese: what each month asks, and the town it starts from (docs/VITA.md, 6.1). A month is worked out from its own name alone, so it is the same on every machine; nothing here reads a clock.
import { RNG } from '../rng.js';
import { buildTown } from '../planner.js';
import { buildingDef } from '../catalog.js';
import { clamp01 } from '../sim/util.js';

/** Goes up whenever the same month would give another map, goal or score: results of different versions are never compared. 1 was that of the contract, which no city has played. */
export const VERSION = 2;
const FIRST = 2025, LAST = 2099, MONTH = /^(\d{4})-(0[1-9]|1[0-2])$/;
const NAMES = ['Borgo Salmastro', 'Pietralunga a Mare', 'Montelento', 'Cala Turchina', 'Roccabianca', 'Portovecchio dei Fichi', 'Valdastra', 'Torre Mirtillo', 'San Lupo in Riva', 'Colle Finocchio', 'Marina Storta', 'Fontescura', 'Castel Origano', 'Punta Nespola', 'Terralisa', 'Borgo Cisterna'];
const pay = (amount, rate, year, years = 20) => { const i = rate / 100; return { amount, rate, year, remaining: amount, years, payment: Math.round(amount * i / (1 - (1 + i) ** -years)) }; };
const inland = r => ({ coast: 'none', river: r.int(1, 2) }), shore = r => ({ coast: r.pick(['N', 'E', 'S', 'W']), river: r.int(0, 1) });

/**
 * One kind of trouble. year, size, land(r): where it may happen. goal: { metric, op, from, values }: from is where the way begins, the same for all, and is fixed here: a city that made itself worse on purpose would gain nothing.
 * need: how many people must live there for the goal to count whole, otherwise in proportion: a town that has been emptied has clean air, no crime and no merit.
 * years: how long it may take. town: for buildTown. funds, after(game, r): what else is wrong. how: options with which scripts/mayor.mjs looks after it, for scripts/challenge_months.mjs.
 */
export const PROBLEMS = {
  debts: { title: 'Il conto lo paga chi resta', year: [1955, 1985], size: ['medium'], land: r => (r.chance(0.5) ? inland(r) : shore(r)), years: [9, 12], goal: { metric: 'debt', op: '<=', from: 16000, values: [0] }, need: [9000, 11000], hard: 0, funds: 12000,
    town: r => ({ blocks: 5, plant: 'pp_gas', plants: 2, crowd: 0.6, services: ['s_police', 's_fire', 's_hospital', 's_school', 'p_arena'] }), after: (g, r) => { const y = g.state.year; g.state.loans = [pay(10000, 7, y), pay(6000, 8.5, y)]; },
    text: 'Chi c’era prima ha firmato due prestiti per un’arena sempre vuota. Le rate mangiano le tasse e la cassa dura poco. Togli i debiti senza togliere i medici.' },
  smoke: { title: 'Panni grigi al sole', year: [1935, 1975], size: ['medium'], land: shore, years: [9, 13], goal: { metric: 'smoke', op: '<=', from: 50, values: [8, 10, 12] }, need: [15000, 18000], funds: 26000,
    town: r => ({ blocks: 5, plant: 'pp_coal', plants: 2, mixed: true, dense: 0.5, share: 0.8, crowd: 0.6, services: ['s_police', 's_fire', 's_clinic', 's_school'] }), how: { green: true, noCoal: true, buffer: 2 },
    text: 'Le fabbriche stanno in mezzo alle case e il carbone fa il resto: chi stende i panni bianchi li ritira grigi. Fai respirare chi abita qui, senza mandarlo via.' },
  island: { title: 'L’ultima nave del carbone', year: [1995, 2030], size: ['medium'], land: () => ({ coast: 'island', river: 1 }), years: [8, 12], goal: { metric: 'cleanPower', op: '>=', from: 0, values: [200, 240, 280] }, need: [7000, 9000], funds: 24000,
    town: r => ({ blocks: 4, plant: 'pp_oil', plants: 4, crowd: 0.55, services: ['s_police', 's_fire', 's_clinic', 's_school'] }), how: { clean: true },
    text: 'L’isola vive di una centrale che beve gasolio, e la nave che lo porta va in pensione. Serve corrente che arrivi da sola: vento, sole, acqua.' },
  alone: { title: 'In fondo alla strada, niente', year: [1948, 1995], size: ['medium'], land: shore, years: [9, 13], goal: { metric: 'tourism', op: '>=', from: 0, values: [450, 550, 650] }, need: [6000, 8000], funds: 20000,
    town: r => ({ blocks: 4, plant: 'pp_oil', plants: 3, crowd: 0.5, services: ['s_clinic', 's_school', 'p_plaza'] }), how: { tourist: true, green: true },
    text: 'Nessuna strada esce dal comune e nessun treno ci entra: i vicini sanno che il paese esiste perché di notte fa luce. Fai in modo che qualcuno venga a vederlo.' },
  age: { title: 'Bulloni del nonno', year: [1960, 2000], size: ['medium'], land: r => (r.chance(0.5) ? inland(r) : shore(r)), years: [9, 13], goal: { metric: 'population', op: '>=', from: 2500, values: [22000, 25000, 28000] }, funds: 17000,
    town: r => ({ blocks: 5, plant: 'pp_oil', plants: 5, crowd: 0.55, dense: 0.3, services: ['s_fire', 's_clinic', 's_school'] }), after: g => { for (const b of g.world.buildings.values()) { const d = buildingDef(b.type); if (d?.life && /^pp_/.test(b.type)) b.wear = Math.round(d.life * 0.88); } },
    text: 'Le centrali hanno l’età di chi le ha costruite, e nessuno trova più i pezzi. Fra due o tre anni si fermano. Cambiale in tempo e fai crescere la città lo stesso.' },
  crime: { title: 'Chiudete bene la porta', year: [1950, 1995], size: ['medium'], land: r => (r.chance(0.6) ? inland(r) : shore(r)), years: [8, 11], goal: { metric: 'crime', op: '<=', from: 26, values: [11, 13, 15] }, need: [14000, 17000], funds: 15000,
    town: r => ({ blocks: 5, plant: 'pp_gas', plants: 2, crowd: 0.35, dense: 0.6, services: ['s_fire', 's_clinic'] }), how: { green: true },
    text: 'Il commissariato più vicino è a due valli da qui, e si vede: le botteghe abbassano la serranda alle cinque. Riporta la gente per strada la sera.' },
  school: { title: 'Una firma con la croce', year: [1903, 1928], size: ['medium', 'small'], land: r => (r.chance(0.5) ? inland(r) : shore(r)), years: [10, 14], goal: { metric: 'eq', op: '>=', from: 42, values: [51, 53, 55] }, need: [8000, 11000], funds: 15000,
    town: r => ({ blocks: 4, plant: 'pp_coal', crowd: 0.6, services: ['s_clinic'] }),
    text: 'Metà del paese firma con una croce, e l’altra metà gli legge le lettere. Non c’è una scuola. Con i maestri ci vogliono anni: conviene cominciare subito.' },
  work: { title: 'La fabbrica ha chiuso', year: [1970, 2005], size: ['medium'], land: r => (r.chance(0.5) ? inland(r) : shore(r)), years: [8, 11], goal: { metric: 'unemployment', op: '<=', from: 50, values: [6, 7, 8] }, need: [14000, 17000], funds: 17000,
    town: r => ({ blocks: 5, plant: 'pp_gas', plants: 2, crowd: 0.35, dense: 0.4, services: ['s_police', 's_fire', 's_clinic', 's_school'] }), after: g => { const l = [...g.world.buildings.values()].filter(b => /^I/.test(b.type)); for (const b of l) g.removeBuilding(b.id, { rubble: true }); },
    text: 'Una lettera di quattro righe e i cancelli sono chiusi: resta il piazzale con le macerie. Una persona su due la mattina non sa dove andare. Trovale un posto.' },
  flood: { title: 'Dopo la piena', year: [1925, 1975], size: ['medium', 'small'], land: shore, years: [8, 11], goal: { metric: 'sheltered', op: '>=', from: 0, values: [65, 70, 75] }, need: [8000, 10000], hard: 0, funds: 15000,
    town: r => ({ blocks: 4, plant: 'pp_oil', plants: 3, crowd: 0.6, wounds: 42 }),
    text: 'L’acqua si è ripresa mezzo paese in una notte, e pompieri e medici sono arrivati dal capoluogo il giorno dopo. Ricostruisci, e fai che la prossima volta siano già qui.' },
  sea: { title: 'Il mare ha un colore strano', year: [1965, 2010], size: ['medium'], land: shore, years: [8, 11], goal: { metric: 'sea', op: '>=', from: 60, values: [82, 84, 86] }, need: [15000, 18000], funds: 22000,
    town: r => ({ blocks: 5, plant: 'pp_coal', plants: 2, mixed: true, crowd: 0.7, dense: 0.5, share: 0.8, services: ['s_police', 's_fire', 's_clinic', 's_school'], seaside: true }), how: { green: true, noCoal: true },
    text: 'Gli scarichi finiscono dove i bambini fanno il bagno. I pescatori tirano su reti che nessuno vuole lavare. Restituisci il golfo a chi ci vive, pesci compresi.' },
  empty: { title: 'Un fiume e quattro soldi', year: [1900, 1950], size: ['medium', 'small'], land: inland, years: [9, 12], hard: 1, goal: { metric: 'population', op: '>=', from: 0, values: [7000, 8000, 9000], wide: 1.5 },
    text: 'Qui non c’è niente: un fiume, un prato e il primo carro che si ferma. La regione ha già detto che di soldi non ne manda altri. Fai venire voglia di restare.' },
};
const KINDS = Object.keys(PROBLEMS), known = new Map();
/** In every run of as many months as there are kinds, each comes once; the last of a run is never the first of the next. */
function kindOf(index) {
  const n = KINDS.length, turn = k => { const r = new RNG(`sfida/${VERSION}/giro/${k}`), l = [...KINDS]; for (let i = n - 1; i > 0; i--) { const j = r.int(i + 1); [l[i], l[j]] = [l[j], l[i]]; } return l; }, block = Math.floor(index / n), l = turn(block); if (block > 0 && l[0] === turn(block - 1)[n - 1]) [l[0], l[1]] = [l[1], l[0]]; return l[index % n];
}
/** 'YYYY-MM' -> { month, version, options (of Game.create), problem, goal, from, term, title, text, how }, or null for a month that does not exist. The same on every machine. */
export function challengeOf(month) {
  const m = typeof month === 'string' && MONTH.exec(month); if (!m || +m[1] < FIRST || +m[1] > LAST) return null; if (known.has(month)) return known.get(month);
  const index = (+m[1] - FIRST) * 12 + +m[2] - 1, problem = kindOf(index), P = PROBLEMS[problem], r = new RNG(`sfida/${VERSION}/${month}`), { from, values, wide = 1, ...goal } = P.goal;
  const size = r.pick(P.size), options = Object.freeze({ seed: `sfida-${VERSION}-${month}`, size, year: r.int(...P.year), difficulty: r.chance(P.hard ?? 0.15) ? 'hard' : 'normal', name: r.pick(NAMES), terrain: Object.freeze({ hills: Math.round(r.range(0.25, 0.5) * 100) / 100, water: Math.round(r.range(0.35, 0.5) * 100) / 100, trees: Math.round(r.range(0.3, 0.7) * 100) / 100, ...P.land(r) }) });
  const def = Object.freeze({ month, version: VERSION, options, problem, goal: Object.freeze({ ...goal, value: r.pick(values) * (size === 'small' ? 1 : wide) }), from, need: P.need ? Math.round(r.int(...P.need) / 500) * 500 * (size === 'small' ? 0.8 : 1) : 0, term: r.int(...P.years) * 360, title: P.title, text: P.text }); if (known.size > 200) known.clear(); known.set(month, def); return def;
}
/** Builds the town of the month: every stone passes from the ordinary rules, as a gift. Called once, at the founding. */
export function setupChallenge(game, def) {
  const P = PROBLEMS[def.problem], s = game.state, r = new RNG(`sfida/${def.version}/${def.month}/paese`); if (P.town) { const free = s.sandbox; s.sandbox = true; buildTown(game, P.town(r)); s.sandbox = free; }
  P.after?.(game, r); if (P.funds) s.funds = P.funds;
}
/** How much of the way has been made, 0..1. */
export const wayOf = (value, { from, goal }) => clamp01((value - from) / ((goal.value - from) || 1)) + 0; // no minus zero: a save would lose its sign

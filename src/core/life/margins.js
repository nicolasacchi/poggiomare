// G - Le persone ai margini (docs/vita/G-margini.md). Homes, people without one, children and the old, burials, incomes by square. State in state.margins.
// One choice of the mayor, how much to help; the rest runs by itself, and what changes things for good are buildings. The cause that is told is always rent, work or a service that is missing: no
// formula and no sentence here ties people without a home, tenants or the old to crime, dirt or fear, and nothing of theirs is ever written on a single building.
//   asked (closed, a dictionary of whole numbers) holds what the shape has no field for: wider, enlargements of the cemeteries; accord, until when the neighbours take our dead; gym, until when the
//   gyms are open this year; news, the last day the paper wrote about us; homes, the greatest number of families housed that the paper has told
import { defOf, capacityOf } from '../sim/shared.js';
import { clamp, clamp01, curve, florins, fmt } from '../sim/util.js';
import { buildingDef } from '../catalog.js';
import * as desk from './desk.js';
import { season } from './times.js';
import { kept } from './index.js';
import { survey, inOrder, keyOf, middleOf, inSquare, works, incomeOf, askOne } from './squares.js';

export const ready = true;
export const commands = {
  margins: { dept: 'all' }, set_margins: { dept: 'servizi' },
};
/** All the numbers of the system. */
export const G = Object.freeze({
  aid: Object.freeze({ minimo: Object.freeze({ cost: 3, stop: 0, out: .03 }), normale: Object.freeze({ cost: 10, stop: .35, out: .045 }), largo: Object.freeze({ cost: 22, stop: .65, out: .07 }) }), // florins a year for 1000 people; evictions stopped; people who find a home again in a month
  court: .15, evict: .006, layoff: .0003, onStreet: .3, drift: .00008, most: .025, few: 300, helped: 150, helpedOut: .05, beds: 80, gym: .8, gymFlat: 40, gymEach: .6,
  fill: .12, half: .5, waiting: .3, slow: 48, dear: .12, dearPeople: 400, dearHard: .3, lots: 12, empty: .12, fall: -.15, fallValue: 110, fallPeople: 200,
  closedFrom: .35, closedOver: .4, closedSchool: .12, closedValue: 6, mixedTo: .25, mixedSchool: .008,
  nursery: 3600, elders: 12000, day: 4000, meeting: 6000, work: .035, workOld: .012, health: .010, nights: .02,
  places: 10325, wider: 3097, away: .12, need: [[1960, 0], [1980, .05], [2005, .15], [2025, .4], [2060, .65]], ashes: .83, old: 5 * 360,
  rent: .2, pact: .06, pactYears: 5, taxes: .35, hall: .05,
  // attention gives something back: families come where there is a place for the children, and a town that looks after its own is glad of it
  thanks: .024, come: .014,
});
const era = y => curve([[1900, .3], [1960, .6], [1990, 1]], y), ratio = (v, k = 1e4) => Math.round(v * k) / k, day = sim => sim.state.totalDays;

/** The slot of a city in which the system is switched on. In a town already lived in somebody is without a home from the first day. */
export function begin(game, { later = false } = {}) { return { aid: 'normale', turn: 30, winter: false, ...(later && game.state.population > 0 ? { street: Math.round(game.state.population * .06) / 100 } : {}) }; }
export function end(game) {}
export function leaving(game) {
  const m = game.state.margins, own = tenants(game.world).people, l = []; if (m?.street >= 1) l.push(`${fmt(m.street)} persone senza casa escono dai conti: nessuno le segue più.`);
  if (own) l.push(`Le case comunali restano, con ${fmt(own)} persone: da domani pagano le tasse come le altre e si riempiono da sole.`); if (Object.keys(m?.pact || {}).length) l.push('I patti sugli affitti finiscono.'); return l;
}

// ------------------------------------------------------------------------------------------------ what the others may ask, neutral without the slot
/** Part of the people whose rent is too heavy for what they earn, 0..1. H builds without a licence with it; without G it counts .3 by itself. */
export const strain = sim => sim.state.margins?.sum?.strain ?? 0;
/** The help that is really given: the least while the city saves. */
export const aidOf = sim => (desk.lean(sim) ? 'minimo' : sim.state.margins.aid);
export const aidCost = (aid, population) => G.aid[aid].cost * population / 1000;
/** Are the gyms open for the cold nights? November to February, every year if so decided, or this one. */
export const gyms = state => { const m = state.margins; return !!m && (state.month >= 10 || state.month < 2) && (m.winter && !state.desk?.thrift?.on || m.asked?.gym > state.totalDays); };
/** People who sleep outside, for a thousand. */
export const perThousand = state => (state.margins?.sum?.out || 0) / Math.max(1, state.population) * 1000;
/** How a square is doing against its own past: over 0 the ground is worth more than it was. */
export const trendOf = (m, a) => { const was = m.was?.[a.key]; return was === undefined ? 0 : a.value / Math.max(20, was) - 1; };
/** Grows dear, empties, or neither. */
export function courseOf(m, a) { const v = trendOf(m, a); return v > G.dear && a.people > G.dearPeople && a.strained > G.dearHard * a.low ? 'dear' : a.lots > G.lots && a.empty / a.lots >= G.empty || v < G.fall && a.value < G.fallValue && a.people > G.fallPeople ? 'emptying' : null; }
/** Of the people of a square, the part in municipal homes; how far that square closes on itself, 0..1. */
export const ownShare = a => (a.people ? a.own / a.people : 0), closed = m => clamp01((m - G.closedFrom) / G.closedOver);
/** Places of the cemeteries, and years they last at the pace of today (99: they are never short). */
export const placesOf = (m, cemeteries) => cemeteries * G.places + Math.min(m.asked?.wider || 0, 2 * cemeteries) * G.wider;
export const burials = state => state.deaths * (1 - curve(G.need, state.year) * G.ashes);
/** Municipal homes: how many live there and how many could. pact: also the people of the squares with an agreement on the rents. */
export function tenants(w, pact = null, today = 0) {
  let people = 0, places = 0, homes = 0, covered = 0, hall = 0; const keys = pact && Object.keys(pact).some(k => pact[k] > today) ? pact : null;
  for (const b of w.buildings.values()) { const d = defOf(b.type); if (!d) continue; if (d.social) { homes++; people += b.people || 0; places += d.housing; } else if (b.type === 'c_hall') hall = Math.max(hall, works(b)); if (keys && b.people > 0 && (d.sector === 'R' || d.housing) && keys[keyOf(w, b.x, b.y)] > today) covered += b.people; }
  return { people, places, homes, covered, hall };
}

// ------------------------------------------------------------------------------------------------ hooks (docs/VITA2.md, 3)
export function check(m, { state }) {
  const t = state.totalDays; for (const k in m.pact || {}) if (m.pact[k] > t + G.pactYears * 360) delete m.pact[k]; const a = m.asked; if (a) { if (a.news > t) delete a.news; if (a.accord > t + 3600) delete a.accord; if (a.gym > t + 180) delete a.gym; }
  if (m.street > state.population * G.most) m.street = Math.round(state.population * G.most * 100) / 100; return m;
}
export function effects(sim, fx) {
  const m = sim.state.margins, s = m.sum; if (!s) return; const good = ((s.nursery || 0) + (s.elders || 0)) / 2;
  fx.health += G.health * (s.elders || 0) - G.nights * clamp01(perThousand(sim.state) / 15); fx.education += G.mixedSchool * (s.mixed || 0) * clamp01((s.share || 0) / .04); fx.approval += G.thanks * good; fx.demandR += G.come * (s.nursery || 0);
}
/** Nurseries and homes for the old let people work. Called before the workforce is counted. */
export function people(sim) { const s = sim.state.margins.sum; if (s) sim.workShare *= 1 + G.work * (s.nursery || 0) * era(sim.state.year) + G.workOld * (s.elders || 0) * clamp01((sim.state.modern?.elderly || 0) / .06); }
/** Where nearly all the homes are the Comune's the schools do worse and the ground is worth a little less: services have to come from outside. The tenants of a mixed quarter cost nothing of this. */
export function field(sim, name) {
  if (name !== 'education' && name !== 'value' || !(slot(sim).sum?.own > 0)) return; const { world: w, n, area: A } = sim, own = new Map(); for (const b of w.buildings.values()) if (b.people > 0 && defOf(b.type)?.social) { const k = keyOf(w, b.x, b.y); own.set(k, (own.get(k) || 0) + b.people); } if (!own.size) return;
  const all = new Map(); for (const b of w.buildings.values()) { if (!(b.people > 0) || !sim.isHome(b)) continue; const k = keyOf(w, b.x, b.y); if (own.has(k)) all.set(k, (all.get(k) || 0) + b.people); }
  for (const [k, p] of own) { const v = closed(p / Math.max(1, all.get(k) || 0)); if (!v) continue; const [a, b] = k.split('_').map(Number), x0 = Math.max(A.x0, a * 16 + w.ox), x1 = Math.min(A.x1, a * 16 + 16 + w.ox), y0 = Math.max(A.y0, b * 16 + w.oy), y1 = Math.min(A.y1, b * 16 + 16 + w.oy);
    for (let y = y0; y < y1; y++) for (let i = y * n + x0, to = y * n + x1; i < to; i++) if (name === 'education') sim.f4[i] *= 1 - G.closedSchool * v; else if (w.value[i]) w.value[i] = clamp(Math.round(w.value[i] - .4 * G.closedValue * v), 0, 255); }
}
export function book(sim, income, expense) {
  const { state, world } = sim, m = state.margins, q = tenants(world, m.pact, state.totalDays), out = Math.max(0, (m.street || 0) - (m.beds || 0));
  expense.margins = aidCost(aidOf(sim), state.population) + q.covered * G.pact + (m.away && !(m.asked?.accord > state.totalDays) ? burials(state) * G.away : 0) + (m.winter && !desk.lean(sim) && out > 0 ? G.gymFlat + G.gymEach * out : 0);
  income.rents = q.people * G.rent * .55 * incomeOf(state) / 2.4; expense.admin *= 1 - G.hall * q.hall;
}
export function worries(sim, w) { const { state } = sim, m = state.margins, v = .5 * clamp01((perThousand(state) - 1) / 7); if (v > 0) w.margins = v; if (mourned(state)) w.cemetery = .08; }
/** The town has nowhere to bury its dead, and says so: over 3,000 people, five years after the system came, and not while the neighbours have agreed. */
export const mourned = state => { const m = state.margins; return !!m.away && state.population > 3000 && state.totalDays - (state.desk?.since?.margins ?? 0) >= G.old && !(m.asked?.accord > state.totalDays); };

export function* month(sim, { newYear }) {
  const { state, world: w } = sim, m = state.margins, S = yield* survey(sim), t = day(sim), pop = Math.max(1, S.people), aid = G.aid[aidOf(sim)], n = k => S.open[k] || 0;
  // --- the dead
  const dead = m.dead ??= [], cemeteries = S.count.s_cemetery || 0, places = placesOf(m, cemeteries), need = burials(state) / 12; const part = newYear ? 0 : (m.tombs || 0) - Math.round(m.tombs || 0); /* of a burial: `now` is a whole number */ if (newYear) { dead.push(m.now || 0); while (dead.length > 30) dead.shift(); m.now = 0; }
  const before = dead.slice(-(m.turn - 1)).reduce((a, b) => a + b, 0), here = before + (m.now || 0) + part; m.away = S.people >= G.few && here + need > places; const taken = m.away ? here : here + need; m.now = Math.max(0, Math.round(taken - before)); m.tombs = ratio(Math.max(0, taken), 1000);
  const left = !places ? 0 : places >= need * 12 * m.turn ? 99 : clamp(Math.round((places - m.tombs) / Math.max(.1, need * 12)), 0, 99);
  // --- children and the old
  const nursery = clamp01(G.nursery * n('s_nursery') * Math.min(1.1, sim.eff.school) / pop), elders = clamp01((G.elders * n('s_elders') + G.day * n('s_daycentre')) * Math.min(1.1, sim.eff.health) / pop + .3 * clamp01(G.meeting * n('c_meeting') / pop));
  // --- out of their home: rents over what little is earned, work that is lost
  const stop = 1 - (1 - aid.stop) * (1 - G.court * Math.min(1, n('c_law'))), worse = Math.max(0, state.unemployment - (m.jobless ?? state.unemployment)), hard = season(sim) === 'down' ? 1.5 : 1; m.jobless = ratio(clamp(state.unemployment, 0, 100), 100);
  const lost = S.people < G.few ? 0 : (S.strained * G.evict + worse * G.layoff * S.terms.low0 * S.people) * (1 - stop) * hard, year = m.year ??= []; year.push(ratio(lost, 100)); while (year.length > 12) year.shift();
  const helped = clamp01(G.helped * n('s_desk') / Math.max(1, m.street || 0)); let street = S.people < G.few ? 0 : clamp((m.street || 0) + lost * G.onStreet + S.people * G.drift - (m.street || 0) * (aid.out + G.helpedOut * helped), 0, S.people * G.most);
  yield;
  // --- the homes of the Comune: half of those that are given go to who has none, the others to the families that wait
  let waiting = Math.round(G.waiting * S.strained + street), free = 0, own = 0;
  for (const b of S.lodges) {
    const room = capacityOf(b); let p = b.people || 0; if (b.shut) { b.people = 0; continue; } if (!b.powered) p -= Math.ceil(p * .03); // nobody stays long in the dark
    else if (p < room && waiting > 0) { const give = Math.min(room - p, Math.ceil(room * G.fill), waiting), poor = Math.min(Math.floor(street), Math.ceil(give * G.half)); street -= poor; waiting -= give; p += give; const a = S.by.get(keyOf(w, b.x, b.y)); a.people += give; a.own += give; }
    b.people = p; own += p; free += Math.max(0, room - p);
  }
  m.street = ratio(street, 100); m.beds = Math.floor(Math.min(m.street, G.beds * n('s_hostel') * Math.min(1.1, sim.eff.health))); const outside = Math.max(0, m.street - m.beds), out = ratio(gyms(state) ? outside * (1 - G.gym) : outside, 100);
  // --- quarters
  const was = m.was ??= {}, pact = m.pact ??= {}; let mixed = 0, rising = null, falling = null; for (const k in pact) if (pact[k] <= t) delete pact[k]; const squares = inOrder(S), alive = squares.filter(a => a.people > 0);
  if (alive.length > 2048) { alive.sort((a, b) => b.people - a.people || (a.key < b.key ? -1 : 1)); alive.length = 2048; alive.sort((a, b) => (a.key < b.key ? -1 : 1)); } const next = {};
  for (const a of alive) { const old = was[a.key] ?? a.value; next[a.key] = ratio(old + (a.value - old) / G.slow, 100); if (ownShare(a) <= G.mixedTo) mixed += a.own; const c = courseOf(m, a); if (c === 'dear' && !(pact[a.key] > t) && (!rising || trendOf(m, a) > trendOf(m, rising))) rising = a; if (c === 'emptying' && a.empty > 0 && (!falling || a.empty > falling.empty)) falling = a; }
  m.was = next; const share = own / Math.max(1, S.people);
  m.sum = { out, strain: ratio(clamp01(S.strained / pop)), own, share: ratio(clamp01(share)), mixed: ratio(own ? clamp01(mixed / own) : 0), nursery: ratio(nursery), elders: ratio(elders), left, homes: { free, asked: waiting }, ...(rising ? { rising: rising.key } : {}), ...(falling ? { falling: falling.key } : {}) };
  yield;
  // --- one question at a time, the one that has waited longest
  const asks = [], evicted = year.reduce((a, b) => a + b, 0), homes = evicted / 2.4;
  if (evicted > 30 && homes / Math.max(1, S.homes) > .003) asks.push({ kind: 'evictions', data: { homes: Math.round(homes) } });
  if (rising) asks.push({ kind: 'dear', at: middleOf(w, rising.key), data: { people: rising.people, over: Math.round(trendOf({ was }, rising) * 100) } });
  if (falling && falling.empty >= 3) asks.push({ kind: 'emptying', at: middleOf(w, falling.key), data: { empty: falling.empty, lots: falling.lots } });
  if (cemeteries && left < 4 && S.people > G.few) asks.push({ kind: 'cemetery', data: { left, need: Math.round(need * 12) } }); if (state.month === 10 && out > 40 && !m.winter) asks.push({ kind: 'winter', data: { out: Math.round(out) } }); askOne(sim, 'margins', asks);
  paper(sim, rising, own);
}
/** At most twice a year, and never two at once. */
function paper(sim, rising, own) {
  const m = sim.state.margins, a = m.asked ??= {}, t = day(sim), quiet = t - (a.news ?? -1e6) < 180, families = Math.floor(own / 2.4 / 100) * 100;
  if (families > (a.homes || 0)) { a.homes = families; if (!quiet) { a.news = t; desk.news(sim, 'marginsHomes', { n: families }, 'good'); return; } } if (quiet || !rising) return; if (t - (a.news ?? -1e6) < 720) return; a.news = t; desk.news(sim, 'marginsDear', { ...middleOf(sim.world, rising.key) }, 'neutral');
}
/** The market has its day in the paper. */
export function built(sim, b, how) { if (b.type === 'c_market' && how.command) desk.news(sim, 'marginsMarket', { x: b.x, y: b.y }, 'good'); }

// ------------------------------------------------------------------------------------------------ questions
const many = (n, one, more) => (n === 1 ? one : `${fmt(n)} ${more}`), hollow = (game, at) => inSquare(game.world, keyOf(game.world, at.x, at.y)).filter(b => b.abandoned && defOf(b.type)?.g), squareOf = (game, m) => keyOf(game.world, m.at.x, m.at.y);
export const graves = w => { let n = 0; for (const b of w.buildings.values()) if (b.type === 's_cemetery') n++; return n; };
const slot = sim => sim.state.margins;
export const kinds = {
  evictions: {
    needs: ['homes'], card: (game, m) => { const n = m.data.homes; return {
      title: 'Gli sfratti di quest’anno', text: `${many(n, 'Una famiglia ha', 'famiglie hanno')} perso la casa in dodici mesi: l’affitto è cresciuto più della paga. I proprietari aspettano gli arretrati.`, def: 'leave',
      choices: [{ id: 'pay', label: 'Paga gli arretrati', price: Math.max(1, Math.round(n * 1.2)), then: 'Tre su dieci di chi è senza casa ne ritrovano una subito. La città è contenta.' }, { id: 'plan', label: 'Piano a rate', price: Math.max(1, Math.round(n * .4)), then: 'Il Comune garantisce, le famiglie pagano poco per volta: qualcuna in meno per strada.' }, { id: 'leave', label: 'Lascia ai proprietari', then: 'Chi esce cerca da solo. Qualcuno in città ci resta male.' }],
    }; },
    answer: (sim, m, c) => { const s = slot(sim); if (c === 'leave') { desk.thank(sim, -2); return; } s.street = ratio((s.street || 0) * (c === 'pay' ? .7 : .85), 100); s.beds = Math.min(s.beds || 0, Math.floor(s.street)); if (s.sum) s.sum.out = ratio(Math.min(s.sum.out || 0, s.street - s.beds), 100); desk.thank(sim, c === 'pay' ? 2 : 1); },
  },
  dear: {
    needs: ['at', 'people'], valid: (sim, m) => !(slot(sim).pact?.[squareOf(sim.game, m)] > day(sim)),
    card: (game, m) => { const cost = Math.round(m.data.people * G.pact); return {
      title: 'Un quartiere sempre più caro', text: `In queste vie il terreno vale ${m.data.over > 0 ? `il ${m.data.over}% ` : 'molto '}più di qualche anno fa e gli affitti corrono. Molte famiglie spendono più della metà di quello che hanno. Abitano qui ${fmt(m.data.people)} persone.`, def: 'leave',
      choices: [{ id: 'pact', label: 'Patto sugli affitti', price: cost, yearly: cost, then: 'Per cinque anni qui gli affitti scendono di un quinto e il Comune mette la differenza.' }, { id: 'leave', label: 'Lascia fare', then: 'Il valore sale ancora e le tasse con lui; chi non ce la fa cambia quartiere.' }],
    }; },
    answer: (sim, m, c) => { const s = slot(sim); if (c !== 'pact') { desk.thank(sim, -1); return; } const p = s.pact ??= {}, k = squareOf(sim.game, m); if (Object.keys(p).length >= 8) return 'Ci sono già otto quartieri con un patto sugli affitti: bisogna aspettare che ne finisca uno.'; p[k] = day(sim) + G.pactYears * 360; desk.thank(sim, 1.5); },
  },
  emptying: {
    needs: ['at', 'empty'], valid: (sim, m) => hollow(sim.game, m.at).length >= 2,
    card: (game, m) => { const n = hollow(game, m.at).length, some = Math.ceil(n / 2); return {
      title: 'Un quartiere che si svuota', text: `${fmt(n)} edifici su ${fmt(m.data.lots || n)} hanno le porte chiuse. Chi è rimasto passa davanti a finestre buie.`, def: 'leave',
      choices: [{ id: 'mend', label: 'Ripara e riapri', price: 200 + 40 * n, then: 'Tetti, porte e un custode: gli edifici vuoti tornano in uso, un piano più bassi. Se manca quello che li ha chiusi, si svuotano ancora.' }, { id: 'green', label: 'Fai verde', price: 60 + 6 * n, yearly: some * (buildingDef('p_garden')?.upkeep || 0), then: `${many(some, 'Un edificio vuoto lascia', 'edifici vuoti lasciano')} il posto a un giardinetto.` }, { id: 'leave', label: 'Lascia fare', then: 'Il quartiere si arrangia, e un po’ se ne accorge.' }],
    }; },
    answer: (sim, m, c) => {
      const { game, traffic } = sim, l = hollow(game, m.at); if (c === 'leave') { desk.thank(sim, -1); return; } desk.thank(sim, 2);
      if (c === 'mend') { for (const b of l) { b.stress = 0; b.empty = 0; b.people = 0; for (const k of ['fill', 'commute', 'freight']) delete b[k]; game.changeBuilding(b, { abandoned: false, level: kept(game, b) ? b.level : Math.max(1, (b.level || 1) - 1) }); b.people = Math.round(capacityOf(b) * .4); if (defOf(b.type).sector !== 'R') traffic.opened?.(b.y * sim.n + b.x, capacityOf(b)); } return; }
      let left = Math.ceil(l.length / 2); for (const b of l) { if (!left) break; if (kept(game, b)) continue; const { x, y } = b; game.removeBuilding(b.id, { rubble: false }); if (game.addBuilding('p_garden', x, y, { free: true })) left--; }
    },
  },
  cemetery: {
    needs: ['left', 'need'], valid: (sim, m) => graves(sim.world) > 0,
    card: (game, m) => { const s = game.state.margins, n = graves(game.world), room = (s.asked?.wider || 0) < 2 * n, short = s.turn > 15, away = Math.max(40, Math.round(m.data.need * G.away * 10)); return {
      title: 'Al camposanto manca posto', text: `${m.data.left > 0 ? `Al ritmo di oggi restano ${many(m.data.left, 'un anno', 'anni')}` : 'I posti sono finiti'}. Ogni anno servono ${fmt(m.data.need)} posti, e ciascuno resta occupato ${s.turn} anni.`, def: short ? 'shorter' : 'leave',
      choices: [{ id: 'shorter', label: 'Tieni i posti cinque anni in meno', allowed: short, why: 'Quindici anni sono il minimo.', then: `I posti tornano liberi dopo ${Math.max(15, s.turn - 5)} anni. Alle famiglie dispiace.` }, { id: 'wider', label: 'Allarga il camposanto', price: 110, allowed: room, why: 'È già stato allargato due volte: serve un altro camposanto.', then: `${fmt(G.wider)} posti in più dietro il muro nuovo.` }, { id: 'away', label: 'Accordo coi vicini', price: away, then: 'Per dieci anni chi non trova posto qui riposa nei paesi vicini, e la corriera la paga il Comune.' }, ...(short ? [] : [{ id: 'leave', label: 'Lascia così', then: 'Chi non trova posto va nei paesi vicini, e ognuno si arrangia per il viaggio.' }])],
    }; },
    answer: (sim, m, c) => { const s = slot(sim), a = s.asked ??= {}; if (c === 'shorter') { s.turn = Math.max(15, s.turn - 5); desk.thank(sim, -1.5); } else if (c === 'wider') { a.wider = (a.wider || 0) + 1; desk.thank(sim, .5); } else if (c === 'away') a.accord = day(sim) + 3600; else desk.thank(sim, -1.5); if (c !== 'leave') s.away = false; },
  },
  winter: {
    needs: ['out'], valid: (sim, m) => !slot(sim).winter && (sim.state.month >= 10 || sim.state.month < 2),
    card: (game, m) => { const cost = Math.round(G.gymFlat + G.gymEach * m.data.out); return {
      title: 'Le notti fredde', text: `${fmt(m.data.out)} persone dormono fuori e arriva l’inverno. Le palestre delle scuole hanno il riscaldamento e la sera sono vuote.`, def: 'no',
      choices: [{ id: 'always', label: 'Apri le palestre ogni inverno', price: cost, yearly: cost, then: 'Da novembre a febbraio otto su dieci dormono al caldo, ogni anno che serve. Non te lo chiederanno più.' }, { id: 'once', label: 'Solo quest’anno', price: cost, then: 'Le palestre restano aperte fino a febbraio.' }, { id: 'no', label: 'Non quest’anno', then: 'Ognuno cerca un posto da sé.' }],
    }; },
    answer: (sim, m, c) => { const s = slot(sim); if (c === 'no') { desk.thank(sim, -1.5); return; } if (c === 'always') s.winter = true; else (s.asked ??= {}).gym = day(sim) + 120; if (s.sum) s.sum.out = ratio((s.sum.out || 0) * (1 - G.gym), 100); desk.thank(sim, 1.5); },
  },
};
/** The largest thing that has happened, in one sentence, for who comes back; or null. */
export function summary(game, since) {
  const s = game.state, m = s.margins, q = m?.sum; if (!q || s.population < G.few) return null; const v = perThousand(s); if (mourned(s)) return 'Il camposanto non ha più posto: chi muore riposa nei paesi vicini.';
  if (v > 2) return `${fmt(m.street)} persone sono senza casa, ${fmt(q.out)} dormono fuori.`; if (q.rising) return 'In un quartiere gli affitti corrono: molte famiglie spendono più della metà di quello che hanno.'; if (q.falling) return 'Un quartiere si svuota: le case chiuse sono sempre di più.'; return null;
}

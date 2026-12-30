// F - I tempi che cambiano: every constant and every formula that needs only the slot and a few figures (docs/vita/F-tempi.md). Pure, so that the simulation, the commands and the page say the same.
import { clamp, clamp01, curve } from '../sim/util.js';

/** Months [least, most] of each season and where business goes in it. */
export const PHASE = Object.freeze({ up: [14, 30, .25], boom: [22, 46, 1], slow: [6, 12, -.1], down: [9, 22, -1] }), NEXT = Object.freeze({ up: 'boom', boom: 'slow', slow: 'down', down: 'up' });
export const PHASE_NAME = Object.freeze({ up: 'Ripresa', boom: 'Espansione', slow: 'Rallentamento', down: 'Recessione' });
/** gap: how far apart things come; deep: how hard a recession bites. */
export const HARD = Object.freeze({ easy: { gap: 1.6, deep: .7 }, normal: { gap: 1, deep: 1 }, hard: { gap: .7, deep: 1.2 } });
/** How much each trade feels the season. */
export const SENSE = Object.freeze({ conserve: .3, telai: .8, fornaci: 1.2, fonderie: 1.3, saponi: .4, cantieri: 1.3, officine: 1.1, strumenti: 1, alghe: .6 });
export const T = Object.freeze({
  pull: .16, felt: 1200, lean: .35, relief: .2,                          // how fast business follows its season; people from whom a recession is felt; what the two answers spare
  jobs: 60, share: .1, small: 150, notice: 180, shutRest: 7, back: 1.1,  // a large employer: workers, share of the industry at most, days of notice, years between two, demand at which it thinks again
  blowFrom: 600, blowYears: 5, blowGap: [5, 11], blowRest: 720, quiet: 180, // the great blows: people, years before the first, years between two, days at least, days without another disaster
  guestsFrom: 800, guests: [8, 16], part: [.012, .04], stay: 540, beds: 250, // arrivals: people, years between two, part of the city that comes, days they look for a home, beds of a neighbourhood house
  rise: 1.6, fallOff: 1.2, bare: 50, hall: 30, shelters: 20, drill: 3,    // preparation: points a month, ceiling without buildings and what they add
  snowFloor: 170, bed: .0035,
});
export const shockOf = year => curve([[1900, .5], [1965, .8], [1974, 1.7], [1984, 1], [2000, .5], [2150, .5]], year);
/** r: how many one ill person infects; days ill; bed: part that needs one; die: part that dies with a bed; vaccine: year it exists, strength, months after the first case. */
export const ILLS = Object.freeze({
  pozzi: { name: 'Febbre dei pozzi', r: 1.7, days: 10, bed: .06, die: .006, from: 1900, to: 1960, w: 1.4 }, bambini: { name: 'Febbre dei bambini', r: 1.9, days: 12, bed: .03, die: .002, from: 1900, to: 1968, w: 1, vaccine: [1956, .9, 1] },
  influenza: { name: 'Grande influenza', r: 1.75, days: 6, bed: .012, die: .0012, from: 1900, to: 9999, w: 1, vaccine: [1948, .5, 3] }, nuovo: { name: 'Virus sconosciuto', r: 2.2, days: 9, bed: .03, die: .003, from: 1955, to: 9999, w: 1, vaccine: [1998, .8, 11] },
});
/** act: part of the meetings that do not happen; jab: part of the people vaccinated in a day; price: florins a head a month while it lasts. */
export const MEASURE = Object.freeze({ chiudi: { act: .34, jab: .009, price: .012, name: 'Chiudere scuole, teatri e mercati' }, proteggi: { act: .12, jab: .004, price: 0, name: 'Informare e proteggere' }, niente: { act: 0, jab: .0015, price: 0, name: 'Lasciar fare' } });
export const CLOSED_MOST = 6;
export const RATION = Object.freeze({ razionamento: { water: .20, mood: .045, shops: .01 }, invito: { water: .10, mood: .03, shops: 0 }, niente: { water: 0, mood: .02, shops: 0 } });
export const PLOUGH = Object.freeze({ tutto: { days: .5, shops: 1, name: 'Spazzare tutto' }, scuole: { days: 1, shops: 1, name: 'Prima ospedali e scuole' }, botteghe: { days: 1, shops: .4, name: 'Prima botteghe e fabbriche' } });
export const BLOW_NAME = Object.freeze({ epidemic: 'Epidemia', drought: 'Siccità', snow: 'Grande nevicata', woods: 'Boschi in pericolo', bridge: 'Ponte caduto' });

export const pos = slot => Math.max(0, slot.level || 0);
/** The bite of a bad season, after what the city does against it. */
export const neg = (slot, shops = false) => Math.max(0, -(slot.level || 0)) * (1 - (slot.prop === 'works' ? T.lean : slot.prop === 'relief' && shops ? T.relief : 0));
/** Snow days with the preparation there is. */
export const snowDays = (cm, prep, act) => Math.max(1, Math.round(cm / 12 * (1.3 - .9 * clamp01((prep || 0) / 100)) * (PLOUGH[act]?.days ?? 1)));
/** The slider in a year, florins. */
export const guardPrice = (ready, people) => 1.2 * ready / 100 * (12 + .006 * people);
/** What an illness finds in the city: { N, beds, crowd, winter, water, prep, know, old }. */
export function ground(sim, slot) {
  const s = sim.state, A = s.averages, sh = s.transport?.shares || {}, N = Math.max(1, s.population); let old = 0; for (let a = 12; a < 20; a++) old += s.ages[a] || 0; const prep = clamp01((slot.prep || 0) / 100);
  return { N, year: s.year, prep, know: clamp01(((s.eq || 0) - 40) / 80), old: clamp01(old / N), beds: (sim.services?.healthCap || 0) * T.bed * (1 + .25 * prep), crowd: clamp(.82 + .55 * (A.density || 0) / 255 + .25 * ((sh.bus || 0) + (sh.tram || 0) + (sh.metro || 0) + (sh.rail || 0)), .8, 1.25), season: s.weather.season === 'winter' ? 1.12 : s.weather.season === 'summer' ? .88 : 1, treated: clamp01(sim.treatment || 0) };
}
/** Thirty days of an illness. q: { S, I, V } parts of the city, changed in place; gives { dead, full } as parts of the city and of who needs a bed. */
export function sickMonth(ill, q, G, act, m) {
  const D = ILLS[ill] || ILLS.influenza, M = MEASURE[act] || MEASURE.niente, hold = act === 'chiudi' && !(q.I > .004 && (q.closed || 0) < CLOSED_MOST) ? MEASURE.proteggi.act : M.act, clean = ill === 'pozzi' ? 1.25 - .5 * G.treated : 1, jab = D.vaccine && G.year >= D.vaccine[0] && m > D.vaccine[2] - 3 * G.prep; let dead = 0, full = 0; if (hold >= .3) q.closed = (q.closed || 0) + 1;
  for (let d = 0; d < 30; d++) {
    if (jab) { const k = Math.min(q.S, M.jab * D.vaccine[1]); q.S -= k; q.V += k; } const R = D.r * G.crowd * G.season * clean * (1 - hold) * (1 - .10 * G.prep - .06 * G.know), more = Math.min(q.S, q.I * R / D.days * q.S), done = q.I / D.days; q.S -= more; q.I = Math.max(0, q.I + more - done);
    const need = q.I * G.N * D.bed * (.6 + 2 * G.old), out = need > G.beds ? 1 - G.beds / need : 0; full = Math.max(full, out); dead += done * D.die * (.4 + 4 * G.old) * (1 + 1.6 * out); q.peak = Math.max(q.peak || 0, q.I);
  }
  return { dead, full };
}
export const sickOver = (q, m) => m > 30 || m > 2 && q.I < Math.max(.0006, (q.peak || 0) * .08);
/** How it would go with each measure from here on: { months, peak, dead } in people. What the card shows. */
export function outlook(slot, G, act) { const b = slot.blow, q = { S: b.S || 0, I: b.I || 0, V: b.V || 0, peak: b.peak || 0, closed: b.len || 0 }; let m = b.m || 0, dead = 0; while (!sickOver(q, m) && m < 40) { m++; dead += sickMonth(b.ill, q, G, act, m).dead; } return { months: Math.max(1, m - (b.m || 0)), peak: Math.round(q.peak * G.N), dead: Math.round(dead * G.N) }; }
/** 0 an ordinary year .. 1 the worst month of the worst drought. */
export const dry = slot => { const b = slot?.blow; return b?.kind === 'drought' && b.m > 0 ? Math.sin(Math.PI * clamp01((b.m - .5) / Math.max(1, b.len || 6))) : 0; };

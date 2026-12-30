// I - The life of the town (docs/vita/I-campagna.md, 6): the calendar of feasts, the team, the great events. Figures of the slot only; `places` looks at the buildings.
import { NET, DIFFICULTY } from '../constants.js';
import { clamp, clamp01 } from '../sim/util.js';
import { hash2 } from '../rng.js';
import { lean, thank } from './desk.js';
import { season, blow } from './times.js';

/** Numbers marked [c] in the document, measured there and again on this code. */
export const T = Object.freeze({ feasts: 150, team: 900, event: 3000, miss: .014, please: .17, novelty: .3, goodwill: 1.6, visitor: .21, grant: .22, price: .30, parts: 24, answer: 90, prep: 720, held: 30, wait: 180, glow: .05 });
// ------------------------------------------------------------------------------------------------ what stands where
/** The buildings that this side of the city looks at. at: where people gather: the fairground, else the arena, else the first square, else the oldest shops. */
export function places(world) {
  const p = { fair: 0, arena: 0, pitch: 0, press: 0, landing: 0, pavilion: 0, marina: 0, square: 0, at: null }; let spot = null, rank = 9; const best = (b, r) => { if (r < rank || r === rank && b.id < spot.id) { spot = b; rank = r; } };
  for (const b of world.buildings.values()) switch (b.type) {
    case 'k_fair': p.fair++; best(b, 0); break; case 'p_arena': if (b.powered) { p.arena++; best(b, 1); } break; case 'p_plaza': p.square++; best(b, 2); break; case 'k_pitch': p.pitch++; break; case 'k_press': p.press++; break; case 'k_landing': p.landing++; break;
    case 'k_pavilion': p.pavilion++; break; case 'p_marina': p.marina++; break; case 't_ferry': p.marina += .5; break; case 'z_pier': p.marina += .25; break; default: if (rank >= 3 && b.type.charCodeAt(0) === 67 && !b.abandoned) best(b, 3); // C: shops
  }
  if (spot) p.at = { x: spot.x, y: spot.y, w: spot.w, h: spot.h, id: spot.id, type: spot.type }; return p;
}

// ------------------------------------------------------------------------------------------------ the calendar
/** What happens in each month, and how much of it there is. The feast of the town falls between June and September, by the seed. */
export const CALENDAR = Object.freeze([
  null, null, { id: 'semi', name: 'Mercato delle sementi', small: .15 }, { id: 'semi', name: 'Mercato delle sementi', small: .15 }, { id: 'concerti', name: 'Concerti in piazza', small: .20 }, { id: 'concerti', name: 'Concerti in piazza', small: .35 }, { id: 'concerti', name: 'Concerti in piazza', small: .45 }, { id: 'concerti', name: 'Concerti in piazza', small: .45 },
  { id: 'vendemmia', name: 'Vendemmia in piazza', small: .30 }, { id: 'vendemmia', name: 'Vendemmia in piazza', small: .35 }, { id: 'olio', name: 'Olio nuovo', small: .10 }, { id: 'luci', name: 'Luci d’inverno', small: .35 },
]);
export const FEAST = Object.freeze({ id: 'polena', name: 'Festa della Polena' });
/** What makes this town itself, 0..11: the month of its feast and the name of its team. Kept in the slot, because a visitor is not told the seed. */
export const signFrom = seed => (Math.abs(Math.trunc(seed)) || 0) % 4 + 4 * ((hash2(Math.trunc(seed) | 0, 3, 71) * 3) | 0);
export const patron = state => 5 + (state.country?.sign ?? signFrom(state.seed)) % 4;
/** What is on in the square in a month: { id, name, big } or null. A town without a hundred and fifty people has nobody to make a feast; without a florin there is none. */
export function dateOf(state, month = state.month) { const c = state.country; if (!c || state.population < T.feasts || !fundOf(state, 'feasts')) return null; if (month === patron(state)) return { ...FEAST, big: true }; const q = CALENDAR[month]; return q ? { id: q.id, name: q.name, big: false } : null; }
/** What a fund really gives: a city that is saving spends no more than its cheapest setting. */
export const fundOf = (state, k) => { const v = state.country[k]; return state.desk?.thrift?.on ? Math.min(v, k === 'feasts' ? 60 : 20) : v; };
/** How rich the year of feasts is: 1 is what everybody takes for granted. More money always gives something more, and always less. */
export const lifeOf = state => (fundOf(state, 'feasts') / 100) ** .6 * (state.country.novelty ?? 1);
const twice = state => (state.ordinances.festa_lampare ? .6 : 1); // that ordinance has its own row, its own mood and its own visitors
/** Points of approval (hundredths) from the feasts: below the usual they are missed, above it people are pleased, and it shows. */
export const moodOf = state => { if (state.population < T.feasts) return 0; const k = lifeOf(state) - 1; return (k < 0 ? T.miss : T.please) * k * twice(state); };
export function drawOf(state) { if (state.population < T.feasts) return 0; const m = state.month, small = CALENDAR[m]?.small || 0, big = m === patron(state) ? 1 : 0; return (.02 + .10 * big + .04 * small) * lifeOf(state) * twice(state); }
export const feastsCost = (state, percent = fundOf(state, 'feasts')) => (state.population < T.feasts ? 0 : (12 + .009 * state.population) * percent / 100);
/** The month of the feasts. */
export function feasts(sim, c, state, market) {
  const k = fundOf(state, 'feasts') / 100; const was = c.novelty ?? 1; c.novelty = Math.round(clamp01(was + (1 - T.novelty * clamp01(k - 1) - was) / 24) * 1e5) / 1e5; if (state.population < T.feasts) { c.crowd = 0; return; }
  const big = state.month === patron(state), small = (CALENDAR[state.month]?.small || 0) * (market ? 1.2 : 1), kk = lifeOf(state); c.crowd = Math.round((big ? .55 : .18 * small) * state.population * kk + (big ? .4 * state.tourism * Math.min(1, kk) : 0)); if (big) thank(sim, T.goodwill * (kk - 1) * twice(state));
}

// ------------------------------------------------------------------------------------------------ the team
export const LEAGUES = Object.freeze([null, 'Girone dei Moli', 'Serie del Golfo', 'Lega delle Coste']);
export const BASE = [0, 38, 54, 68];
const ROUNDS = [2, 1, 2, 2, 1, 0, 0, 0, 2, 2, 1, 1], WAGE = [0, 1, 1.5, 2.2], GATE = [0, .5, 1, 1.6], FANS = [0, .03, .05, .08], GAMES = 14, HOME = 7;
const AFAR = [[], ['Calabruna', 'Fosso Lungo', 'Pontile Vecchio'], ['Roccavela', 'Sassomarino', 'Montebrezza', 'Acquarella', 'Vallesorda'], ['Portolume', 'Altacosta', 'Isola Mirtana', 'Castelbrina', 'Marescura', 'Torre Zagara', 'Duescogli']]; // towns that are on no map
/** The name of the team, by the seed: it is of the whole town, and says no sport. */
export const teamName = state => [`Lampara di ${state.name}`, `Vogatori di ${state.name}`, `Polisportiva ${state.name}`][(state.country?.sign ?? signFrom(state.seed)) >> 2];
/** Seven rivals for a league: neighbours of the gulf in the lower ones, then farther and farther towns. */
export function rivals(state, div) { const near = (state.neighbors || []).map(n => n.name), l = div === 1 ? [...near, ...AFAR[1]] : div === 2 ? [...near.slice(0, 2), ...AFAR[2]] : AFAR[3]; return [...l, ...AFAR[3], ...AFAR[2]].filter((n, k, a) => a.indexOf(n) === k).slice(0, 7); }
const ground = p => (p.arena ? 1 : p.pitch ? .55 : .15);
/** How good the team is: where it plays, what it is given, how large and how glad its town is, how the young are taught. */
export const strengthOf = (sim, p) => { const s = sim.state; return clamp(24 + 15 * ground(p) + 16 * (fundOf(s, 'team') / 100) ** .7 + 7 * Math.log10(Math.max(T.team, s.population) / T.team) + 5 * clamp((s.approval - 60) / 25, -1, 1) + 4 * clamp01(sim.services?.schoolRatio || 0), 0, 150); };
export const fansOf = (state, p) => Math.min(p.arena ? 9000 : p.pitch ? 1500 : 300, state.population * FANS[state.country.league?.div ?? 1]);
export const teamCost = (state, percent = fundOf(state, 'team')) => (state.population < T.team ? 0 : (18 + .0035 * state.population) * WAGE[state.country.league?.div ?? 1] * percent / 100);
/** Tickets of a season at home, florins a year. */
export const ticketsOf = (state, p) => (state.population < T.team || !state.country.league ? 0 : HOME * fansOf(state, p) * .012 * GATE[state.country.league.div]);
/** Is there a match at home this month? */
export const playing = state => !!state.country.league && ROUNDS[state.month] > 0;
/** The month of the team. Every pair of the round is played; the first of the list is ours. Returns 'up', 'down', 'title' or null. */
export function league(sim, c, state, p, dice) {
  if (state.population < T.team) return null; const m = state.month; let g = c.league; const s = strengthOf(sim, p);
  if (!g || m === 8) { const div = g?.div ?? 1; g = c.league = { div, played: 0, table: Array.from({ length: 8 }, (_, i) => ({ p: 0, s: i ? clamp(BASE[div] + dice.range(-9, 9), 0, 150) : s })), ...(g?.rank ? { rank: g.rank } : {}), ups: g?.ups || 0, downs: g?.downs || 0, titles: g?.titles || 0 }; }
  g.table[0].s = s; let mood = 0;
  for (let r = 0; r < ROUNDS[m] && g.played < GAMES; r++, g.played++) {
    const turn = [0, 1, 2, 3, 4, 5, 6, 7]; for (let j = 7; j > 0; j--) { const z = dice.int(j + 1); [turn[j], turn[z]] = [turn[z], turn[j]]; }
    for (let j = 0; j < 8; j += 2) { const a = g.table[turn[j]], b = g.table[turn[j + 1]], win = .76 / (1 + Math.exp(-(a.s - b.s + 3) / 8)), q = dice.next(), x = q < win ? 3 : q < win + .24 ? 1 : 0; a.p = Math.min(42, a.p + x); b.p = Math.min(42, b.p + (x === 3 ? 0 : x === 1 ? 1 : 3)); if (x !== 1 && (!turn[j] || !turn[j + 1])) mood += (turn[j] ? x === 0 : x === 3) ? .06 : -.05; }
  }
  if (g.played) g.rank = rankOf(g); if (mood) thank(sim, mood); if (m !== 4 || g.played < GAMES) return null;
  if (g.rank === 1) { if (g.div < 3) { g.div++; g.ups++; thank(sim, 2.5); return 'up'; } g.titles++; thank(sim, 3.5); return 'title'; } if (g.rank === 8 && g.div > 1) { g.div--; g.downs++; thank(sim, -1.5); return 'down'; } return null;
}
const rankOf = g => 1 + g.table.slice(1).filter(q => q.p > g.table[0].p || q.p === g.table[0].p && q.s > g.table[0].s).length;
/** The table to be read, best first: [{ name, points, ours }]. */
export function standings(state) { const g = state.country.league; if (!g || g.table.length !== 8) return []; const away = rivals(state, g.div); return g.table.map((q, k) => ({ name: k ? away[k - 1] : teamName(state), points: q.p, ours: !k, s: q.s })).sort((a, b) => b.points - a.points || b.s - a.s).map(({ s, ...q }) => q); }
/** Without its own months the summer has no matches: the season that comes begins in September. */
export const resting = state => ROUNDS[state.month] === 0;

// ------------------------------------------------------------------------------------------------ great events
/** Each kind: name, size, and what makes the city ready for it: [weight, measure, what is missing when it is low]. */
export const EVENTS = Object.freeze({
  regata: { name: 'Regata delle sette boe', size: 1, needs: [[.6, 'sea', 'il mare non è pulito'], [.4, 'marina', 'mancano porticcioli']] },
  mestieri: { name: 'Esposizione dei mestieri', size: 1.1, needs: [[.6, 'work', 'le officine sono poche'], [.4, 'hall', 'manca un’arena o un padiglione']] },
  giochi: { name: 'Giochi delle coste', size: 1.5, needs: [[.7, 'field', 'manca un’arena'], [.3, 'transit', 'i mezzi pubblici arrivano a pochi']] },
  musica: { name: 'Settimana delle voci', size: .8, needs: [[.5, 'fair', 'manca un prato delle feste'], [.5, 'life', 'il fondo delle feste è basso']] },
  gusto: { name: 'Tavola del golfo', size: .7, needs: [[.6, 'table', 'dalla campagna arriva poco'], [.4, 'fair', 'manca un prato delle feste']] },
  luce: { name: 'Mostra della luce', size: .9, needs: [[.6, 'culture', 'biblioteche e musei sono pochi'], [.4, 'value', 'le case valgono poco']] },
});
export const KIND_LIST = Object.freeze(Object.keys(EVENTS));
export const eventName = kind => (Object.hasOwn(EVENTS, kind) ? EVENTS[kind].name : 'Grande evento');
/** Everything a jury looks at, 0..1. */
function measures(sim, p) {
  const s = sim.state, c = s.country, hall = p.pavilion ? .2 : 0; return {
    sea: clamp01(s.averages.sea || 0), marina: clamp01(p.marina / 2), arena: p.arena ? 1 : 0, field: p.arena ? 1 : p.pitch ? .4 : 0, hall: clamp01((p.arena ? 1 : 0) + hall * 2.5), transit: clamp01((s.averages.transit || 0) / 120), work: clamp01((s.jobs.I || 0) / 6000),
    fair: p.fair ? 1 : p.square ? .45 : 0, life: clamp01(fundOf(s, 'feasts') / 100), table: clamp01(Math.sqrt(c.mean?.table || 0) * 1.6), culture: clamp01((sim.cultureReach || 0) + hall), value: clamp01((s.averages.value || 0) / 150),
  };
}
/** How ready the city is for a kind of event, 0..1, and what is missing in words. */
export function readyFor(sim, kind, p = places(sim.world)) { const E = Object.hasOwn(EVENTS, kind) ? EVENTS[kind] : null; if (!E || !sim.state.country) return { ready: 0, missing: [] }; const M = measures(sim, p); return { ready: clamp01(E.needs.reduce((a, [k, m]) => a + k * M[m], 0)), missing: E.needs.filter(([, m]) => M[m] < .5).map(q => q[2]) }; }
export const visitorsOf = (population, kind, big) => Math.round((700 + 3.2 * population ** .82) * EVENTS[kind].size * (big ? 1.5 : 1));
export const chanceOf = (state, ready, big) => clamp((.12 + .75 * ready + (big ? .08 : 0)) * DIFFICULTY[state.difficulty].deals, .08, .9);
/** What the event has asked this year, while it is being prepared: a part each month, none in the months it waits. */
export const eventCost = state => { const E = state.country.event; return E?.phase === 'prep' && !((E.until ?? -1) >= state.totalDays) ? E.cost * 12 / T.parts : 0; };
/** Which events make sense here: a race needs a sea, a table needs fields. */
export const possible = (tiles, sea) => KIND_LIST.filter(k => (k === 'regata' ? sea >= 200 : k === 'gusto' ? tiles >= 100 : true));
/** The month of a great event. Returns { news, ... } or null. */
export function great(sim, c, state, p, dice) {
  const E = c.event, day = state.totalDays; if (!E) return null; const spot = p.at ? { x: p.at.x, y: p.at.y } : undefined;
  if (E.phase === 'bid') {
    if (day < (E.answer ?? 0)) return null; const { ready, missing } = readyFor(sim, E.kind, p), won = dice.chance(chanceOf(state, ready, E.big)); E.ready = r3(ready); if (!won) { delete c.event; c.last.event = day - T.prep; return { news: 'lost', kind: E.kind, missing }; } // the next bid comes sooner after a no
    Object.assign(E, { phase: 'prep', answer: day, start: day + T.prep, done: 0 }); thank(sim, 1.5); return { news: 'won', kind: E.kind };
  }
  if (E.phase === 'prep') {
    if (blow(sim) && E.start - E.answer < T.prep + T.wait) { E.start += 30; E.until = day + 30; return null; } delete E.until; E.done = Math.min(1, r4(E.done + (state.funds < 0 && !state.sandbox ? .5 : 1) / T.parts)); if (day < E.start) return null; // with an empty till the works go on by half
    const { ready } = readyFor(sim, E.kind, p); E.ready = r3(ready); E.good = r3(clamp(.35 + .45 * E.done + .2 * ready + dice.range(-.12, .12), .2, 1.1)); E.phase = 'on'; E.until = day + T.held; if (spot) E.at = spot;
    const came = Math.round(E.visitors * E.good); c.crowd = Math.max(c.crowd || 0, Math.round(came * .25)); state.tourism = Math.round(state.tourism + came * .10); sim.earn('tourism', came * T.visitor); sim.earn('grants', E.cost * T.grant); E.visitors = came;
    thank(sim, E.good > .7 ? 4 * E.good : -2.5); if (E.good > .7) c.glow = clamp(T.glow * E.good * (E.big ? 1.4 : 1), 0, .1); return { news: E.good > .7 ? 'held' : 'poor', kind: E.kind, came, gain: came * T.visitor + E.cost * T.grant, spot };
  }
  if (E.phase === 'on' && day >= (E.until ?? 0)) { E.phase = 'after'; E.until = day + 360; } // the question of what stays; after a year the grass has answered
  else if (E.phase === 'after' && day >= (E.until ?? 0)) { delete c.event; c.last.event = day; } return null;
}
const r3 = v => Math.round(v * 1000) / 1000, r4 = v => Math.round(v * 1e6) / 1e6;
/** A new bid. */
export const bid = (state, kind, big, ready, visitors) => ({ kind, big, phase: 'bid', answer: state.totalDays + T.answer, ready: r3(ready), visitors, cost: Math.round(visitors * T.price) });
/** May the city be asked for one now? */
export const mayBid = sim => { const s = sim.state, c = s.country; return !c.event && s.population > T.event && s.totalDays - (c.last?.event ?? -1e6) > 1440 && (s.sandbox || s.funds > 0) && !lean(sim) && season(sim) !== 'down'; };

/** People in the streets around the place, on the day the traffic is counted: a tenth of a feast comes on wheels, three days of thirty; a quarter of a great event, every day. */
export function crowdOn(Tr, sim) {
  const c = sim.state.country, w = sim.world, n = w.size; if (!c.crowd) return; const p = places(w).at; if (!p) return; const cars = c.crowd * (c.event?.phase === 'on' ? .25 : .01) * (1 - .5 * clamp01((sim.state.averages.transit || 0) / 160)), L = [];
  for (let y = Math.max(w.y0, p.y - 7); y < Math.min(w.y1, p.y + 8); y++) for (let x = Math.max(w.x0, p.x - 7); x < Math.min(w.x1, p.x + 8); x++) if (w.net[y * n + x] & NET.ROAD) L.push(y * n + x); for (const i of L) Tr.flow[i] += cars * 12 / Math.max(8, L.length);
}

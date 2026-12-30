// I - What the window, the commands and the problems say of the country and of the feasts: one place, so that a person and a program read the same figures, and both read what the simulation does. It only reads.
import { fmt, florins } from '../sim/util.js';
import { blow } from './times.js';
import { gives, lostShare, readiness, gift } from './country.js';
import * as land from './country-land.js';
import * as town from './country-town.js';

export const MONTHS = Object.freeze(['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre']);
const r = (v, k = 1) => Math.round((v || 0) * k) / k;
/** A day of the calendar from a number of days, as { month, year, text }. */
export function dayOf(s, day) { const d = s.year * 360 + s.month * 30 + s.day - 1 + day - s.totalDays, month = Math.floor(d / 30) % 12, year = Math.floor(d / 360); return { month, year, text: `${MONTHS[month]} ${year}` }; }
/** Words for a harvest: parts of a full crop, 0.1 to 1.15. */
export const harvestWord = y => (y < .35 ? 'quasi perso' : y < .55 ? 'magro' : y < .78 ? 'così così' : y < .98 ? 'buono' : 'abbondante');
/** The city as it would be with other settings, for figures only. */
export const supposed = (s, change) => ({ ...s, country: { ...s.country, ...change } });
/** Rows of what comes back, in the units of who reads: { of, part, value }. Points of approval, visitors in percent and so on. */
const WHAT = [['approval', 'gradimento', 100, 'punti'], ['tourism', 'visitatori', 100, '%'], ['health', 'salute', 100, 'punti'], ['demandC', 'richiesta di negozi', 100, 'punti'], ['demandR', 'gente nuova', 100, 'punti']];
const FROM = { table: 'La tavola', pride: 'La campagna curata', feasts: 'Le feste', sight: 'Il paesaggio', rooms: 'Le stanze nei poderi', team: 'La squadra', event: 'Il ricordo del grande evento', law: 'I campi tutelati' };
/** { approval: { unit, total, parts: [{ id, from, value }] }, ... }: only what is not zero. */
export function returns(state) {
  const g = gives(state), out = {}; for (const [k, name, x, unit] of WHAT) { const parts = Object.entries(g[k] || {}).map(([id, v]) => ({ id, from: FROM[id], value: r(v * x, 10) })).filter(q => q.value); if (parts.length) out[k] = { name, unit, total: r(Object.values(g[k]).reduce((a, v) => a + v, 0) * x, 10), parts }; } return out;
}
/** Part of what the city asks of its mains that the fields would add in the thirstiest month of a dry summer, with this setting. */
export function hoseAt(s, water) { const c = s.country, base = (s.water.demand || 0) / (1 + Math.min(.25, (c.mean?.water || 0) / 1000)); if (!(base > 0) || !c.crops) return 0; let top = 0; for (let m = 0; m < 12; m++) top = Math.max(top, land.thirst(c.crops, m, .33, [0, .6, 1][water] ?? 0)); return Math.min(.25, top / base); }

export function landView(game) {
  const { state: s, sim } = game, c = s.country; if (!c) return null; const m = c.mean || {}, T = land.tableOf(s), k = land.landLaw(s), S = c.sea, lost = (c.lost || []).reduce((a, b) => a + b, 0), cover = land.coverOf(s, blow(sim)), tiles = m.tiles || 0;
  return {
    fields: tiles, idle: m.idle || 0, hectares: r(tiles * land.HA), families: r((m.product || 0) / 10), product: r(m.product), vigour: r(c.vigour ?? .6, 100), old: m.old || 0, sight: r(m.sight, 100), since: c.since ?? 0,
    table: { all: T.all, parts: Object.keys(land.BASKET).map(id => ({ id, name: land.FOODS[id], share: T[id], weight: land.BASKET[id] })) },
    crops: (c.crops || []).map((q, j) => { const C = land.CROPS[j + 1]; return { crop: j + 1, id: C.id, name: C.name, tiles: q.n, last: r(q.y, 100), word: harvestWord(q.y), sow: C.sow, harvest: C.harvest, grows: C.grows, sick: c.blight?.crop === j + 1, thirsty: C.grows.includes(s.month) && C.thirst > 0 && land.wetOf(j + 1, s.weather.wetness, cover).all < .35, price: r(land.landPrice(j + 1 | 2 << 4) * k, 10) }; }),
    sea: S ? { stock: S.stock, boats: r(S.boats), tonnes: r(land.fishOf(s)), rest: S.rest > s.totalDays ? dayOf(s, S.rest) : null, quota: !!S.quota } : null,
    dry: m.dry || 0, watered: cover, held: land.heldBack(s, blow(sim)), water_now: (m.water || 0) / 1000, water_dry: [0, 1, 2].map(q => hoseAt(s, q)), rooms: r(m.stays), blight: c.blight ? { crop: c.blight.crop, name: land.CROPS[c.blight.crop]?.name, until: dayOf(s, c.blight.until), part: c.blight.k } : null,
    lost, gone: lostShare(c), law: k, keep: r(tiles * land.L.keep), set: { land: c.land, water: c.water, stays: c.stays },
  };
}

/** What a fund at this level costs, and what it gives: at once, and in two years, when people have got used to it. The slider shows it before it is let go. */
export function feastsAt(state, percent) {
  const t = { ...supposed(state, { feasts: percent }), desk: undefined }, now = gives(t), later = gives(supposed(t, { novelty: 1 - town.T.novelty * Math.min(1, Math.max(0, percent / 100 - 1)) })); return { cost: r(town.feastsCost(t, percent)), approval: r(now.approval.feasts * 100, 10), later: r(later.approval.feasts * 100, 10), visitors: r(now.tourism.feasts * 100, 10) };
}
export function teamAt(game, percent) { const s = supposed(game.state, { team: percent }), t = { ...s, desk: undefined }, p = town.places(game.world); return { cost: r(town.teamCost(t, percent)), strength: r(town.strengthOf({ state: t, services: game.sim.services }, p)), tickets: r(town.ticketsOf(t, p)) }; }

export function townView(game) {
  const { state: s, sim } = game, c = s.country; if (!c) return null; const p = town.places(game.world), dates = [], g = c.league, E = c.event;
  for (let k = 0; k < 12; k++) { const month = (s.month + k) % 12, q = town.dateOf(s, month); if (q) dates.push({ month, year: s.year + (s.month + k >= 12 ? 1 : 0), now: k === 0, id: q.id, name: q.name, big: q.big }); }
  return {
    place: p.at, grounds: { fair: p.fair, arena: p.arena, pitch: p.pitch, press: p.press, landing: p.landing, pavilion: p.pavilion }, dates, feasts_from: town.T.feasts, team_from: town.T.team, event_from: town.T.event, crowd: c.crowd || 0, novelty: c.novelty ?? 1, saving: !!s.desk?.thrift?.on,
    feasts: { percent: c.feasts, real: town.fundOf(s, 'feasts'), ...feastsAt(s, c.feasts) }, team_fund: { percent: c.team, real: town.fundOf(s, 'team'), ...teamAt(game, c.team) },
    team: g ? { name: town.teamName(s), division: g.div, league: town.LEAGUES[g.div], rank: g.rank ?? null, played: g.played, fans: r(town.fansOf(s, p)), strength: r(town.strengthOf(sim, p)), resting: town.resting(s), ups: g.ups || 0, downs: g.downs || 0, titles: g.titles || 0, table: town.standings(s) } : null,
    event: E ? { kind: E.kind, name: town.eventName(E.kind), phase: E.phase, big: !!E.big, visitors: r(E.visitors), cost: r(E.cost), done: r(E.done, 100), ready: r(town.readyFor(sim, E.kind, p).ready, 100), missing: town.readyFor(sim, E.kind, p).missing, when: dayOf(s, E.phase === 'bid' ? E.answer : E.phase === 'prep' ? E.start : E.until), waiting: E.phase === 'prep' && (E.until ?? -1) >= s.totalDays, yearly: r(town.eventCost(s)) } : null,
    ready: town.possible(c.mean?.tiles || 0, c.sea ? 200 : 0).map(kind => { const q = town.readyFor(sim, kind, p); return { kind, name: town.eventName(kind), ready: r(q.ready, 100), missing: q.missing, chance: r(town.chanceOf(s, q.ready, false), 100) }; }), gift: gift(game), glow: c.glow || 0,
  };
}
/** What grows on a tile, for the command that looks at it; undefined where nothing does. */
export function fieldAt({ world: w, state: s }, x, y) {
  const v = s.country && w.farm ? w.farm[y * w.size + x] : 0, c = land.cropOf(v); if (!c) return undefined; const C = land.CROPS[c], q = s.country.crops?.[c - 1]; return { crop: C?.id ?? 'incolto', name: land.cropName(c), ...(C ? { harvest_month: MONTHS[C.harvest], ...(q ? { last_harvest_percent: r(q.y * 100) } : {}) } : {}), cost_to_build_here: r(land.landPrice(v) * land.landLaw(s), 10) };
}
/** One line for the status of the city, land and town. */
export function countryBrief(s) { const c = s.country; if (!c) return {}; const m = c.mean || {}, g = c.league, E = c.event; return { country: { fields: m.tiles || 0, idle: m.idle || 0, table_percent: r((m.table || 0) * 100), water_percent: r((m.water || 0) / 10, 10), stock_percent: c.sea ? r(c.sea.stock * 100) : null, land: c.land }, civic: { feasts: c.feasts, team: g ? { league: town.LEAGUES[g.div], rank: g.rank ?? null } : null, event: E ? { name: town.eventName(E.kind), phase: E.phase } : null } }; }

/** What goes wrong in the country, worst first: [{ id, severity 0..10, title, cause, fix }]. Read by problems, by the council and by «Perché non cresce?», so that they agree. fix: { set } for set_country, or { map: true }. */
export function troubles(game) {
  const { state: s } = game, c = s.country, out = []; if (!c?.crops) return out; const v = landView(game), thirsty = v.crops.filter(q => q.tiles > 15 && q.thirsty).map(q => q.name.toLowerCase());
  if (v.fields > 40 && v.dry > .25) out.push({ id: 'dry_fields', severity: 3 + v.dry * 3, title: 'I campi hanno sete', cause: `${s.water.shortage > .02 ? 'L’acqua non basta nemmeno alle case, e ai campi non ne arriva' : c.water < 2 ? 'Piove poco e l’acqua che ricevono non basta' : 'Piove poco'}${thirsty.length ? `: ${thirsty.join(', ')}` : ''}. Senz’acqua il raccolto si dimezza.`, fix: s.water.shortage > .02 ? null : c.water < 2 ? { water: c.water + 1 } : null });
  if (v.blight) out.push({ id: 'blight', severity: 4, title: `${v.blight.name}: una malattia`, cause: `Il raccolto è ${v.blight.part < .5 ? 'meno della metà' : `${Math.round(v.blight.part * 100)} parti su cento`} fino a ${v.blight.until.text}.`, fix: null });
  if (v.sea && v.sea.stock < .42 && v.sea.boats > 3 && !v.sea.rest) out.push({ id: 'empty_nets', severity: 4 + (.42 - v.sea.stock) * 6, title: 'Le reti tornano leggere', cause: `Nel golfo c’è pesce al ${Math.round(v.sea.stock * 100)}% di quello che può portare: ${fmt(v.sea.boats)} barche, ${s.averages.sea < .6 ? 'e il mare è sporco' : 'e si pesca più di quanto ne nasce'}.`, fix: null, sea: true });
  if (v.gone > .3 && v.lost > 40) out.push({ id: 'farmland_lost', severity: 2.5 + v.gone * 3, title: 'I campi spariscono', cause: `In cinque anni ${fmt(v.lost)} caselle coltivate sono diventate altro; ne restano ${fmt(v.fields)}, il ${Math.round((1 - v.gone) * 100)}% di quante erano al massimo.`, fix: c.land === 'aperta' ? { land: 'tutelata' } : null });
  if (s.population >= town.T.feasts && town.fundOf(s, 'feasts') < 60) out.push({ id: 'no_feasts', severity: 3 + (60 - town.fundOf(s, 'feasts')) / 20, title: 'Le feste mancano alla gente', cause: `Il fondo delle feste è al ${town.fundOf(s, 'feasts')}%: il gradimento ne perde ${String(Math.abs(feastsAt(s, town.fundOf(s, 'feasts')).approval)).replace('.', ',')} punti.`, fix: s.desk?.thrift?.on ? null : { feasts: 100 } });
  return out.sort((a, b) => b.severity - a.severity);
}
const nice = v => String(v).replace('.', ',');
/** What the council says: the worst trouble, else what careful hands have brought, so that attention is seen to pay. */
export function countryTips(game, say, { conti, terra }) {
  const { state: s } = game, bad = troubles(game)[0], see = { panel: 'country' }; if (bad) { say(terra, Math.min(8, bad.severity), 'bad', `${bad.title}. ${bad.cause}`, bad.sea || bad.id === 'farmland_lost' ? { overlay: 'crops' } : see); return; }
  const c = s.country, m = c.mean; if (!m?.tiles || s.population < 400) return; const all = returns(s).approval?.total || 0, E = c.event;
  if (E?.phase === 'prep') say(terra, 4, 'neutral', `«${town.eventName(E.kind)}» si avvicina: fatto il ${Math.round(E.done * 100)}%.${town.readyFor(game.sim, E.kind).missing.length ? ` Ma ${town.readyFor(game.sim, E.kind).missing[0]}.` : ''}`, see);
  if (all >= 2) say(terra, 2, 'good', `Campagna e feste portano ${nice(all)} punti di gradimento: la cura si vede.`, see); const cost = town.feastsCost(s) + town.teamCost(s), net = (game.sim.lastIncome || 0) - (game.sim.lastExpense || 0);
  if (net < 0 && cost > (game.sim.lastIncome || 0) * .03) say(conti, 4, 'neutral', `Feste e squadra costano ${florins(Math.round(cost))} l’anno, e siamo in perdita.`, see);
}
export { readiness };

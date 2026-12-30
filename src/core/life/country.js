// I - Campagna e vita cittadina (docs/vita/I-campagna.md). Fields on real land (world.farm), boats, food for the table (country-land.js); feasts, the team, great events (country-town.js). State in state.country.
// Here: the slot, the hooks (docs/VITA2.md, 3), the five questions. Hooks read the slot and constants of the month, so that a street built today changes nothing of it before the month is out.
import { DIFFICULTY } from '../constants.js';
import { clamp, clamp01, SimRng, hashSeed, florins, fmt } from '../sim/util.js';
import { put, since, thank, news, lean } from './desk.js';
import { blow } from './times.js';
import * as land from './country-land.js';
import * as town from './country-town.js';

export const ready = true;
export const commands = {
  country: { dept: 'all' }, set_country: { dept: (game, i) => Object.keys(FIELD_DEPT).filter(k => i[k] !== undefined).map(k => FIELD_DEPT[k]) },
};
/** The slot of a city in which the system is switched on: at the founding, when the town is already lived in, or later. Only what a person decides is needed, the rest comes with the first day. */
export function begin(game, { later = false } = {}) { return { land: 'aperta', water: 1, stays: true, feasts: 100, team: 60, since: game.state.totalDays, sign: town.signFrom(game.state.seed) }; }
/** What switching off leaves behind and has to be put right, before the slot goes. */
export function end(game) {}
/** What goes when it is switched off, in Italian, one sentence each: for who is about to do it. */
export const leaving = game => {
  const c = game.state.country, l = [], tiles = c?.mean?.tiles || 0; if (tiles) l.push(`I campi intorno alla città tornano prato: ${fmt(tiles)} caselle.`); if (c?.league) l.push(`${town.teamName(game.state)} si scioglie, con i suoi campionati.`);
  if (c?.event) l.push(`${town.eventName(c.event.kind)}: non si fa più, e quello che è stato speso non torna.`); return l;
};
/** Who decides each field of set_country; a command that changes several needs all of them. */
export const FIELD_DEPT = { land: 'piano', water: 'acqua', stays: 'verde', feasts: 'verde', team: 'verde' };

// ---- what the others may ask, neutral without the slot
/** Part of the table that the country of the city fills, 0..1. */
export const table = sim => sim.state.country?.mean?.table ?? 0;
/** How ready the city is for a great event of this kind, 0..1. */
export const readiness = (sim, kind) => (sim.state.country ? town.readyFor(sim, kind).ready : 0);

// ---- what comes back from the land and from the feasts, each by itself: the window shows these very numbers
/** Points of approval, visitors and so on, as parts: { name: number } in the units of sim.fx. */
export function gives(state) {
  const c = state.country, m = c.mean || {}, taste = Math.sqrt(m.table || 0), kk = town.lifeOf(state), many = state.population >= town.T.feasts;
  return under({
    approval: { table: land.L.taste * taste, pride: prideOf(c), feasts: town.moodOf(state) }, health: { table: land.L.health * taste }, demandC: { table: land.L.shops * taste }, demandR: { law: c.land === 'tutelata' ? -.012 : 0 }, water: { hose: Math.min(.25, (m.water || 0) / 1000) },
    tourism: { sight: land.L.sight * (m.sight || 0), rooms: land.L.rooms * (m.stays || 0) / ((m.stays || 0) + 15), feasts: many && kk > 0 ? town.drawOf(state) : 0, team: town.playing(state) ? [0, 0, .01, .025][c.league.div] : 0, event: c.glow || 0 },
  });
}
const TOP = { approval: .035, tourism: .40 };
/** No more than this, whatever is done: what is given in excess is taken from every good part alike, so that the parts that are told are the ones that count. */
function under(g) { for (const k in TOP) { let v = 0, up = 0; for (const q in g[k]) { v += g[k][q]; up += Math.max(0, g[k][q]); } if (v > TOP[k]) for (const q in g[k]) if (g[k][q] > 0) g[k][q] *= 1 - (v - TOP[k]) / up; } return g; }
/** A country that is doing better than the usual is something to be proud of, one that is left to itself weighs: this is what careful hands bring back at the poll. */
export const prideOf = c => (c.mean?.tiles > 40 ? clamp(land.L.pride * ((c.vigour ?? .6) - land.L.usual), -.010, .014) * clamp01(c.mean.tiles / 200) : 0);

// ---- hooks
/** After a save has been opened: lists of the wrong length say nothing. */
export function check(slot) {
  if (slot.crops && slot.crops.length !== 7) delete slot.crops; if (slot.crops?.some(q => q.y === undefined || q.wet === undefined || q.k === undefined)) { const fresh = land.newCrops(); slot.crops = slot.crops.map((q, j) => ({ ...fresh[j], ...q })); } /* a file from outside: without a harvest the sums are not numbers */ if (slot.league && slot.league.table.length !== 8) delete slot.league; const E = slot.event; if (E && (!Object.hasOwn(town.EVENTS, E.kind) || !(E.visitors >= 0) || !(E.cost >= 0) || E.phase === 'prep' && !(E.start >= 0 && E.done >= 0) || !(E.phase === 'prep' ? E.answer >= 0 : (E.phase === 'bid' ? E.answer : E.until) >= 0))) delete slot.event;
  return slot;
}
export function effects(sim, fx) { const g = gives(sim.state); for (const k in g) { let v = 0; for (const q in g[k]) v += g[k][q]; fx[k] += v; } }
export function market(sim, sector, d) { const c = sim.state.country; return sector !== 'conserve' || !(c.mean?.tiles > 40) ? d : d * (1 + Math.min(.12, land.L.trade * Math.sqrt(c.mean.table || 0) + (town.places(sim.world).press ? land.L.press : 0))); }
/** The last thing before the traffic of the month is written: people who come for a feast or an event. */
export function crowd(T, sim) { town.crowdOn(T, sim); }
/** What it costs to take these tiles away from the fields: { cost, note } or null. tiles: numbers, only those that are taken now. */
export function takes(game, tiles) {
  const { farm } = game.world, k = land.landLaw(game.state); let cost = 0, n = 0, old = 0; for (const i of tiles) { const v = farm[i], p = land.landPrice(v); if (!p) continue; n++; cost += p; if ((v & 15) === 4 && v >> 4 >= 4) old++; } if (!n) return null; cost = Math.round(cost * k);
  return { cost, note: cost ? `Campi: ${n} ${n === 1 ? 'casella' : 'caselle'}, ${florins(cost)} ai contadini${old ? `, con ${old === 1 ? 'un ulivo antico' : 'gli ulivi antichi'}` : ''}` : `Qui si coltiva: ${n} ${n === 1 ? 'campo' : 'campi'} in meno` };
}
/** The land is worked from the first day: nobody waits a month to see the fields. */
export function rain(sim) { const c = sim.state.country; if (c.crops || !sim.world.farm) return false; const it = land.survey(sim, true); let q = it.next(); while (!q.done) q = it.next(); count(sim, sim.state.country, q.value, null); return true; }
export function field(sim, name) { if (name === 'value' && sim.world.farm && sim.state.country.mean?.tiles) land.beside(sim, sim.world.value); }
export function book(sim, income, expense) {
  const { state } = sim, c = state.country, p = town.places(sim.world); income.country = Math.round((c.mean?.product || 0) * state.taxes.I / 100 * land.L.tax); income.civic = Math.round(town.ticketsOf(state, p));
  expense.civic = Math.round(town.feastsCost(state) + town.teamCost(state) + town.eventCost(state)); expense.country = c.land === 'tutelata' ? Math.round((c.mean?.tiles || 0) * land.L.keep) : 0;
}
export function worries(sim, w) {
  const { state } = sim, c = state.country, gone = lostShare(c), feasts = town.fundOf(state, 'feasts');
  if (gone > .3 && state.totalDays - (c.since ?? 0) > 1800) w.campagna = clamp01((gone - .3) / .6) * .12 * (c.land === 'tutelata' ? .4 : 1); if (feasts < 60 && state.population >= town.T.feasts) w.feste = (60 - feasts) / 60 * .10; if (c.crowd > 0) w.folla = Math.min(.12, c.crowd / Math.max(1500, state.population) * .06);
}
/** Part of the most fields there have ever been that is not there any more. */
export const lostShare = c => (c.peak > 60 ? clamp01(1 - (c.mean?.tiles || 0) / c.peak) : 0);

// ---- the month
const r3 = v => Math.round(v * 1000) / 1000, YEAR = 360;
/** The generator of the slot: the chance of the city (sim.rng) is never touched. */
const dice = state => new SimRng(state.country.rng ?? hashSeed(`${state.seed}:campagna`));
/** After the look at the map: harvests, sea, table, how the country is doing. dice null: the first day, when nothing has grown yet. */
function count(sim, c, seen, d) {
  const { state } = sim, p = town.places(sim.world), was = c.crops ? c.crops.reduce((a, q) => a + q.n, 0) : null, cover = land.coverOf(state, blow(sim)); c.crops ??= land.newCrops(); c.vigour ??= .6; c.lost ??= []; c.last ??= {}; let cut = [];
  if (d) cut = land.grow(c, state, seen.by, seen.dirt, cover, d); else c.crops.forEach((q, j) => { q.n = seen.by[j + 1]; });
  if (c.blight && state.totalDays >= c.blight.until) delete c.blight; if (was !== null && d) { c.lost.push(Math.max(0, Math.round(was - seen.met - seen.wild))); while (c.lost.length > 60) c.lost.shift(); } c.peak = r3(Math.max((c.peak || 0) * .9985, seen.tiles));
  if (d) land.fish(c, state, seen.sea, 6 * p.marina + 12 * p.landing); else if (seen.sea >= 45) c.sea = { stock: .8, boats: 4 }; if (c.sea) { c.sea.stock = r3(c.sea.stock); c.sea.boats = r3(c.sea.boats); }
  const ask = land.thirst(c.crops, state.month, state.weather.wetness, cover), base = (state.water.demand || 0) / (1 + (sim.fx.water || 0)), T = land.tableOf(state), sight = land.sightOf(c.crops, seen.dirt);
  c.mean = { tiles: seen.tiles, idle: seen.by[land.FALLOW], table: r3(T.all), product: Math.round(land.productOf(state, p.press) * 10) / 10, water: base > 0 ? Math.round(Math.min(.25, ask / base) * 1000) : 0 /* thousandths of what the city asks */, dry: r3(land.parched(c.crops, state.month, state.weather.wetness, cover)), stays: c.stays ? Math.round(land.roomsOf(seen.tiles, state.year, sight) * 10) / 10 : 0, sight: r3(sight), old: seen.old };
  if (d) c.vigour = clamp01(Math.round((c.vigour + (land.goalOf(c, Math.sqrt(T.all), seen.dirt) - c.vigour) / 30) * 1e4) / 1e4); if (c.glow) { c.glow = Math.round(c.glow * .985 * 1e5) / 1e5; if (c.glow < .002) delete c.glow; } return { cut, p };
}
export function* month(sim, { newYear }) {
  if (!sim.world.farm) return; const seen = yield* land.survey(sim, !sim.state.country.crops); const { state } = sim, c = state.country; if (!c) return; // read again: a command may have come between two turns
  const d = dice(state), { cut, p } = count(sim, c, seen, d); town.feasts(sim, c, state, market2(state)); const team = town.league(sim, c, state, p, d), big = town.great(sim, c, state, p, d);
  tell(sim, c, { cut, team, big, p }); ask(sim, c, { d, p, seen }); c.rng = d.s;
}
/** A covered market of G makes the small dates a little richer; without G nothing is missing. */
const market2 = state => state.margins !== undefined && !!state.margins?.sum?.market;

// ---- what the paper says: one thing of this system a month at most
const part = v => String(Math.round(v * 100) / 100).replace('.', ',');
function remember(c, state, kind, value, at) { const l = c.past ??= []; l.push({ year: state.year, kind, ...(value === undefined ? {} : { value: Math.round(clamp(value, -1e9, 1e9)) }), day: state.totalDays, ...(at ? { at: { x: at.x, y: at.y } } : {}) }); while (l.length > 60) l.shift(); }
function tell(sim, c, { cut, team, big, p }) {
  const { state } = sim, day = state.totalDays, say = (type, data, tone) => { c.last.news = day; news(sim, type, { city: state.name, ...data }, tone); }, at = p.at ? { x: p.at.x, y: p.at.y } : undefined; let told = false; const once = (...a) => { if (!told) say(...a); told = true; };
  if (big) {
    const event = town.eventName(big.kind), why = big.missing?.length ? `${list(big.missing).replace(/^./, q => q.toUpperCase())}.` : 'È andata bene ad altri, per poco.';
    if (big.news === 'lost') once('eventLost', { event, why }, 'neutral'); else if (big.news === 'won') once('eventWon', { event, ...at }, 'good');
    else { remember(c, state, 'event_' + big.kind, big.came, big.spot); once(big.news === 'held' ? 'eventHeld' : 'eventPoor', { event, came: fmt(big.came), gain: florins(big.gain), ...at }, big.news === 'held' ? 'good' : 'bad'); }
  }
  if (team) { const name = town.teamName(state), of = town.LEAGUES[c.league.div]; remember(c, state, team === 'title' ? 'title' : team === 'up' ? 'team_up' : 'team_down', c.league.div); once(team === 'title' ? 'teamTitle' : team === 'up' ? 'teamUp' : 'teamDown', { team: name, league: of }, team === 'down' ? 'bad' : 'good'); }
  for (const { crop, y } of cut.slice().sort((a, b) => a.y - b.y)) { if (c.crops[crop - 1].n < 30) continue; const poor = y < .5, sick = c.blight?.crop === crop; if (!poor && y < 1.1 || sick && c.past?.some(q => q.kind === 'poor' && day - q.day < 5 * YEAR) || day - (c.last.harvest ?? -1e6) < (poor ? 2 : 4) * YEAR) continue; c.last.harvest = day; remember(c, state, poor ? 'poor' : 'rich', crop * 1000 + Math.round(y * 100)); once(poor ? 'countryPoor' : 'countryRich', { crop: land.CROPS[crop].name, part: poor ? `${Math.round(y * 100)} parti su cento` : part(y), why: sick ? 'Le piante sono malate.' : c.mean.dry > .2 || state.weather.wetness < .4 ? 'Ha piovuto poco, e l’acqua non è arrivata.' : 'Colpa del fumo e di una stagione storta.' }, poor ? 'bad' : 'good'); }
  if (state.month === town.patron(state) && c.crowd > 100 && day - (c.last.feast ?? -1e6) > 5 * YEAR && !told) { c.last.feast = day; once('feastBig', { feast: town.FEAST.name, crowd: fmt(c.crowd), ...at }, 'good'); }
}
const list = l => (l.length < 2 ? l[0] : `${l.slice(0, -1).join(', ')} e ${l.at(-1)}`);

// ---- the questions (desk-kinds.js): at least 240 days between two of ours, none while a great blow of F is on
const QUIET = 240, TREES = [4, 3, 5], money = v => Math.max(20, Math.round(v / 10) * 10);
function ask(sim, c, { d, p, seen }) {
  const { state } = sim, day = state.totalDays, hit = d.chance(.008 * DIFFICULTY[state.difficulty].disaster), luck = d.chance(.05), pick = d.next(); if (since(sim, 'country') < QUIET || blow(sim)) return; // the dice are thrown whether or not the city may be asked
  if (c.event?.phase === 'after' && put(sim, { kind: 'legacy', data: { kind: town.KIND_LIST.indexOf(c.event.kind), cost: Math.round(c.event.cost) } })) return;
  const tree = TREES.find(k => c.crops[k - 1].n > 60); if (tree && hit && !c.blight && put(sim, { kind: 'blight', data: { crop: tree, n: c.crops[tree - 1].n } })) return;
  if (c.sea && c.sea.stock < .42 && c.sea.boats > 3 && !c.sea.quota && !(c.sea.rest > day) && put(sim, { kind: 'nets', data: { boats: Math.round(c.sea.boats), stock: Math.round(c.sea.stock * 100) } })) return;
  const lost = c.lost.reduce((a, b) => a + b, 0); if (c.land === 'aperta' && day - (c.since ?? 0) > 1800 && c.mean.tiles > 120 && lostShare(c) > .25 && lost > 30 && put(sim, { kind: 'fields_law', data: { lost, tiles: c.mean.tiles } })) return;
  if (!luck || !town.mayBid(sim)) return; const l = town.possible(seen.tiles, seen.sea), kind = l[Math.min(l.length - 1, (pick * l.length) | 0)], inc = Math.max(500, sim.lastIncome || 0); put(sim, { kind: 'bid', data: { kind: town.KIND_LIST.indexOf(kind), pop: state.population, price: money(inc * .008), large: money(inc * .016) } });
}
const kindAt = m => town.KIND_LIST[m.data.kind];
export const kinds = {
  fields_law: {
    needs: ['lost', 'tiles'], valid: sim => sim.state.country.land === 'aperta',
    card: (game, m) => ({
      title: 'La terra dei campi', text: `In cinque anni ${fmt(m.data.lost)} caselle di campi sono diventate strade e case. Ne restano ${fmt(m.data.tiles)}. I contadini chiedono se si continua così.`, def: 'costruire', choices: [
        { id: 'tutela', label: 'Tutela i campi', yearly: Math.round(m.data.tiles * land.L.keep), then: 'Costruire sui campi costa tre volte tanto, le case vicine valgono di più, la campagna sta meglio. Arriva un po’ meno gente nuova.' },
        { id: 'costruire', label: 'Lascia costruire', then: 'Resta tutto com’è. Chi vive di terra non sarà contento.' }],
    }), answer: (sim, m, choice) => { if (choice === 'tutela') { sim.state.country.land = 'tutelata'; thank(sim, 2); remember(sim.state.country, sim.state, 'law', m.data.tiles); } else thank(sim, -1); },
  },
  nets: {
    needs: ['boats', 'stock'], valid: sim => !!sim.state.country.sea && !sim.state.country.sea.quota,
    card: (game, m) => ({
      title: 'Il mare che si svuota', text: `Le reti tornano leggere: ${fmt(m.data.boats)} barche, e pesce al ${m.data.stock}% di quello che il golfo può portare.`, def: 'niente', choices: [
        { id: 'fermo', label: 'Fermo lungo', price: money(m.data.boats * 9), then: 'Per diciotto mesi si pesca un quarto. Poi il mare torna a riempirsi.' }, { id: 'quote', label: 'Quote per sempre', price: money(m.data.boats * 3), then: 'Un quinto di pesce in meno ogni anno, ma il mare regge.' }, { id: 'niente', label: 'Niente', then: 'Meno pesce, e un po’ alla volta meno barche.' }],
    }), answer: (sim, m, choice) => { const S = sim.state.country.sea; if (choice === 'fermo') S.rest = sim.state.totalDays + 540; if (choice === 'quote') S.quota = true; if (choice !== 'niente') { thank(sim, .5); remember(sim.state.country, sim.state, choice === 'fermo' ? 'sea_rest' : 'sea_quota', m.data.boats); } },
  },
  blight: {
    needs: ['crop', 'n'], valid: (sim, m) => TREES.includes(m.data.crop) && !sim.state.country.blight && (sim.state.country.crops?.[m.data.crop - 1]?.n || 0) > 0,
    card: (game, m) => ({
      title: `${land.CROPS[m.data.crop].name}: foglie gialle`, text: `Una malattia gira fra ${{ 3: 'le vigne', 4: 'gli ulivi', 5: 'gli agrumi' }[m.data.crop]}: ${fmt(m.data.n)} caselle. Da sola passa, ma ci mette cinque anni.`, def: 'aspetta', choices: [
        { id: 'taglia', label: 'Taglia e ripianta', price: money(m.data.n * .25), then: 'Per due anni il raccolto è di quattro quinti, poi torna intero.' }, { id: 'cura', label: 'Cura pianta per pianta', price: money(m.data.n * .6), then: 'Un anno solo, e si perde un decimo del raccolto.' }, { id: 'aspetta', label: 'Aspetta che passi', then: 'Raccolto dimezzato per cinque anni.' }],
    }), answer: (sim, m, choice, { byDefault }) => { const c = sim.state.country, [k, days] = { taglia: [.8, 720], cura: [.9, 360], aspetta: [.45, 1800] }[choice]; c.blight = { crop: m.data.crop, k, until: sim.state.totalDays + days }; remember(c, sim.state, byDefault ? 'blight_left' : 'blight', m.data.crop); if (choice === 'cura') thank(sim, .5); },
  },
  bid: {
    needs: ['kind', 'pop', 'price', 'large'], valid: (sim, m) => !!kindAt(m) && !sim.state.country.event && sim.state.population > 1000,
    card: (game, m) => {
      const kind = kindAt(m), { ready: k, missing } = town.readyFor(game.sim, kind), s = game.state, of = big => { const v = town.visitorsOf(m.data.pop, kind, big), cost = Math.round(v * town.T.price); return { v, cost, p: Math.round(town.chanceOf(s, k, big) * 100) }; }, a = of(false), b = of(true);
      return {
        title: `Ci candidiamo per «${town.eventName(kind)}»?`, text: `Si tiene fra due anni. La città è pronta al ${Math.round(k * 100)}%${missing.length ? `: ${list(missing)}` : ''}. Chi ospita bene ne esce quasi in pari, e se ne parla per anni; chi ospita male ci rimette.`, def: 'no', choices: [
          { id: 'sobria', label: 'Candidatura sobria', price: m.data.price, yearly: Math.round(a.cost / 2), then: `Probabilità ${a.p}%. Se tocca a noi: ${florins(a.cost)} in due anni, fino a ${fmt(a.v)} visitatori.` }, { id: 'grande', label: 'In grande', price: m.data.large, yearly: Math.round(b.cost / 2), then: `Probabilità ${b.p}%. Se tocca a noi: ${florins(b.cost)} in due anni, fino a ${fmt(b.v)} visitatori.` }, { id: 'no', label: 'No, grazie', then: 'Se ne riparla fra qualche anno.' }],
      };
    }, answer: (sim, m, choice) => { if (choice === 'no') return { rest: 4 }; const kind = kindAt(m), big = choice === 'grande'; sim.state.country.event = town.bid(sim.state, kind, big, town.readyFor(sim, kind).ready, town.visitorsOf(m.data.pop, kind, big)); },
  },
  legacy: {
    needs: ['kind', 'cost'], valid: sim => sim.state.country.event?.phase === 'after',
    card: (game, m) => { const sale = Math.round(m.data.cost * .15); return {
      title: 'Dopo la festa', text: `«${town.eventName(kindAt(m))}» è finita. Restano tende, pedane e una struttura di vetro che piace a tutti.`, def: 'smonta', choices: [
        { id: 'tieni', label: 'Tieni un padiglione', then: 'Entro due anni si può costruire gratis un Padiglione del golfo, che poi costa 40 fiorini l’anno.' }, { id: 'vendi', label: 'Vendi le strutture', then: `Entrano ${florins(sale)}. A qualcuno dispiacerà.` }, { id: 'smonta', label: 'Smonta tutto', then: 'Torna tutto com’era.' }],
    }; }, answer: (sim, m, choice) => { const { state } = sim, c = state.country; if (choice === 'tieni') { c.last.gift = state.totalDays + 720; thank(sim, 1); } if (choice === 'vendi') { sim.earn('grants', Math.round(m.data.cost * .15)); thank(sim, -1.5); } delete c.event; c.last.event = state.totalDays; },
  },
};
/** A pavilion that has been promised is built for nothing, once: after it, or after two years, it has its price. */
export const gift = game => { const s = game.state, until = s.country?.last?.gift; if (!(until >= s.totalDays)) return false; for (const b of game.world.buildings.values()) if (b.type === 'k_pavilion' && (b.builtDay ?? 0) >= until - 720) return false; return true; };
export const price = (game, plan, input) => (input?.tool === 'b_k_pavilion' && gift(game) ? 0 : 1);

/** The largest thing that has happened since that day, in one Italian sentence, for who comes back; or null. */
export function summary(game, from) {
  const { state } = game, c = state.country, l = (c.past || []).filter(q => (q.day ?? 0) >= from), last = k => l.findLast(q => k.test(q.kind)), e = last(/^event_/); if (e) return `Tenuta «${town.eventName(e.kind.slice(6))}»: ${fmt(e.value || 0)} visitatori.`;
  const t = last(/^title$/); if (t) return `${town.teamName(state)} ha vinto la ${town.LEAGUES[3]}.`; const s = last(/^sea_|^law$/); if (s) return s.kind === 'law' ? 'I campi intorno alla città ora sono tutelati.' : 'Il mare ora ha le sue regole, e si riempie piano.'; const b = last(/^blight/); if (b) return `${land.CROPS[b.value]?.name ?? 'Alberi'} malati: ${b.kind === 'blight_left' ? 'nessuna risposta, raccolto dimezzato per cinque anni' : 'la cura è cominciata'}.`;
  const u = last(/^team_/); if (u) return `${town.teamName(state)} ${u.kind === 'team_up' ? 'è salita' : 'è scesa'}: ora gioca nella categoria «${town.LEAGUES[u.value] ?? town.LEAGUES[1]}».`; const months = Math.min(c.lost?.length || 0, Math.max(0, Math.round((state.totalDays - from) / 30))), gone = months ? c.lost.slice(-months).reduce((a, q) => a + q, 0) : 0; if (gone >= 20) return `Costruite ${fmt(gone)} caselle dove c’erano campi.`;
  const h = last(/^(poor|rich)$/); if (h) return `${land.CROPS[Math.floor(h.value / 1000)]?.name ?? 'Raccolto'}: ${h.kind === 'poor' ? 'un’annata magra' : 'un’annata da ricordare'}.`; return null;
}
export { land, town, lean };

// The rules of a gulf: several cities, each with its own mayor and its own calendar, on the same map. They run inside the server (server/gulf.mjs); the page only reads.
// Pure and deterministic: no DOM, no Node, no clock, no chance. Who asks, when, and what a city is like are told by the server, never by a message.
//
//   applyOp(region, op, who, now, opId?)  -> { ok, region, events, error, made?, repeated? }   the whole rule book; region is never changed in place
//   applySnap(region, city, snap, now)    same answer: the photograph the server has taken of a city (contracts advance here)
//   readUpTo(region, city, n)             same answer: a save of the city that knows the ledger up to line n is on the disk
//   setOwner(region, city, who)           same answer: the city has passed to another mayor
//   viewFor(region, whoId)                -> what a mayor may see. ALWAYS send this, never the region itself (it holds account ids and private ledgers). Shares its parts with the region: only to be read
//   entriesOf(regionOrView, city)         -> the ledger entries of a city, oldest first, summary line included; pastOf(region, city): the city that has left, or null
//   cleanOp / cleanSnapshot / cleanEntry / cleanText / cleanWho / cleanRegion
//
// who = { id, name, as?, city? }: decided by the server; as: the name shown under a message, when a member or a program writes for the city; city: he acts for this one only, not for the others he may have. now = milliseconds, from the server. Errors are codes, ERRORS has the Italian words.
//
// OPERATIONS (field `t`; `city`, `from` = one of my cities)
//   create   { region, name, w, h }            region = id chosen by the SERVER (see regionIdFor), applied on null
//   join     { x, y, city: { id, name, brought? } }   brought: the city was not born on this server. Cities of a scenario or without money limits are refused: { scenario: true } or { sandbox: true }
//   leave    { city } · free { city }: gives back a lot nobody has used for 60 days · rename { name } and close {}: only who made the gulf
//   offer    { from, to, kind: power|water|waste, dir: sell|buy, amount, price (florins a year), months }
//   accept / decline / withdraw / cancel { contract }
//   gift     { from, to, amount, note } · aid { from, to, kind: fire|police|medic }
//   work_start { from, kind } · work_give { from, work, amount } · say { text }
//
// REGION { v, id, name, w, h, owner, made, rev, seq, lots: [{x,y,city|null}], cities: { id: CITY }, past, contracts: [CONTRACT], works: [WORK], chat: [{id,by,name,text,at}], recent, closed, ended }
// CITY { id, name, owner, mayor, x, y, joined, seen, snap, snapAt, marks: { years: population }, brought, book, entry, stay: { months, earned } }
//   entry: the sum of its ledger when it took the lot; stay: months of its own calendar lived here since, and what its monthly accounts have left it. Private, like the ledger.
// CONTRACT { id, kind, seller, buyer, by, amount, price, months, status: 'offer'|'active', made, start, done, broken, failing: [city] }
//   for waste the seller is who takes the rubbish and is paid for it, as in the game. start/done/broken = { city: months }, each in its own calendar.
// WORK { id, kind, cost, paid, by, given: { city: florins }, names: { city: name }, made, finished }
//
// MONEY. The funds of a city live in its own save, so a transfer is a line in the ledger (`book`) of each city: n grows by one, `sum` is the running
// total. A save remembers the n and the sum it has reached: what it owes or is owed is always `sum` minus the sum it knows. This is why a line can be
// read twice, late, or by a save older than the line, and still count exactly once; and why old lines can be forgotten, keeping only their total.
// Nobody can vouch for the money a city arrives with: it may be a copy, or have been founded a minute ago. So what leaves a city towards the others is never more than what it has
// earned or received here (`givable`), and nothing in the first months. A penalty is always paid whole; what goes beyond that reaches nobody and is added to `closed`.
// The file of the gulf is written before any city hears of a line, so a city never knows more than the file. At any moment: sums of all books + money in the works + `closed` = 0.

export const PROTOCOL_VERSION = 2, REGION_VERSION = 1; // 1: the cities lived in the browsers
const DAY = 864e5;
export const LIMITS = {
  size: [2, 6], name: 40, note: 120, chat: 280, chatKept: 80, citiesEach: 4, openOffers: 12, contracts: 16,
  gift: 50000, give: 50000, months: [12, 240], amount: 5000, offerDays: 14, idleDays: 60, ledger: 60, past: 48, opsEach: 200, mayors: 64, aidEvery: 10 * 60000, aidFresh: 30 * 60000,
};
export const SIDES = ['N', 'E', 'S', 'W'], GOODS = ['power', 'water', 'waste'], CREWS = ['fire', 'police', 'medic'];
/** least amount of a contract, highest yearly price of a unit (a quarter more than the invented neighbours ask), links that carry it. */
export const TRADE = {
  power: { min: 10, top: 6.5, links: ['wire'] }, water: { min: 20, top: 4.5, links: ['pipe'] }, waste: { min: 20, top: 5.5, links: ['road', 'rail'] },
};
/** months a city lives in a gulf before it can give; free: what it may give without having earned it (only tests raise it). */
export const NEWCOMER = { months: 6, free: 0 };
const NEED_FLOOR = 60;   // even a village may buy this much
export const BREACH_MONTHS = 3, BREACH = { seller: 0.75, buyer: 0.15 }; // months of failure before a contract falls, share of the yearly price owed to the other side

/**
 * Works of the whole gulf, paid by whoever wants to. Phases are priced like the great works of a city (phaseCost in src/core/model.js: open ground far from
 * the streets, building by boat; tests/net-protocol.test.js checks every sum). A finished work gives `fx` to every city of the region:
 * each is worth less than the ordinance it resembles, so that no city needs it and all are glad of it.
 */
export const WORKS = {
  fari: { name: 'La catena dei fari', desc: 'Una luce su ogni capo, accesa a turno. Le barche rientrano anche di notte e chi guarda dal molo resta un\'ora in più.', effect: 'Turismo e officine: un poco di più in tutte le città.', fx: { tourism: 0.04, demandI: 0.015 },
    phases: [{ name: 'Le case dei guardiani', tiles: 6, cover: .3, floors: 2, finish: 'civico', kit: 400, cost: 2150 }, { name: 'Lanterne e specchi', tiles: 6, kit: 2600, cost: 5250 }] },
  vena: { name: 'La vena comune', desc: 'Un condotto dalle sorgenti alte passa dietro tutti i paesi. Chi perde acqua per strada ne perde meno.', effect: 'Le città chiedono il 7% d\'acqua in meno.', fx: { water: -0.07 },
    phases: [{ name: 'La presa in quota', tiles: 8, cover: .3, floors: 1, finish: 'opera', kit: 1200, cost: 3850 }, { name: 'Il condotto', tiles: 30, kit: 1800, cost: 8300 }, { name: 'Le vasche di testa', tiles: 10, cover: .3, floors: 1, finish: 'civico', kit: 1400, cost: 4400 }] },
  sponda: { name: 'Il bosco di sponda', desc: 'Lecci, tamerici e canne fra una città e l\'altra, dove nessuno voleva costruire e tutti buttavano qualcosa.', effect: 'Aria e mare più puliti ovunque.', fx: { pollution: -0.05, sea: 0.05 },
    phases: [{ name: 'Terra e muretti', tiles: 28, kit: 200, cost: 5350 }, { name: 'Diecimila piantine', tiles: 28, kit: 900, cost: 6500 }] },
  postale: { name: 'Il postale del golfo', desc: 'Due battelli fanno il giro dei moli ogni giorno: lettere, casse di limoni e gente che va a trovare la zia.', effect: 'Trasporti pubblici e botteghe lavorano un poco meglio.', fx: { transit: 0.05, demandC: 0.015 },
    phases: [{ name: 'I pontili', tiles: 12, cover: .15, floors: 1, finish: 'capanno', kit: 700, cost: 3350 }, { name: 'I due battelli', tiles: 2, kit: 4200, cost: 7100 }] },
  bianca: { name: 'La barca bianca', desc: 'Un ambulatorio che galleggia: attracca una settimana per paese, con il dentista a bordo e il caffè per chi ha paura.', effect: 'Si vive un poco più a lungo in tutto il golfo.', fx: { health: 0.03 },
    phases: [{ name: 'Lo scafo', tiles: 3, kit: 4600, cost: 7900 }, { name: 'Le corsie e gli strumenti', tiles: 3, cover: .5, floors: 2, finish: 'civico', kit: 2400, cost: 4750 }] },
  mestieri: { name: 'La scuola dei mestieri', desc: 'Aule sul promontorio per chi vuole imparare a saldare, a potare o a leggere una carta nautica. Si dorme lì e si torna il sabato.', effect: 'Istruzione migliore in tutte le città.', fx: { education: 0.035 },
    phases: [{ name: 'Le aule', tiles: 14, cover: .3, floors: 2, finish: 'civico', kit: 300, cost: 4000 }, { name: 'I laboratori', tiles: 10, cover: .4, floors: 1, finish: 'capanno', kit: 3200, cost: 7100 }, { name: 'Le camere', tiles: 10, cover: .3, floors: 3, finish: 'corrente', kit: 400, cost: 3200 }] },
};
export const workCost = kind => WORKS[kind].phases.reduce((t, p) => t + p.cost, 0);
/** { done, of, name (phase in progress, or null), paid, cost } of a work. */
export function workPhase(work) {
  const P = WORKS[work.kind].phases; let left = work.paid, done = 0;
  while (done < P.length && left >= P[done].cost) left -= P[done++].cost;
  return { done, of: P.length, name: P[done]?.name ?? null, paid: P[done] ? left : 0, cost: P[done]?.cost ?? 0 };
}

export const ERRORS = {
  bad_op: 'Richiesta non valida.', bad_who: 'Non è chiaro chi sei: entra di nuovo.', bad_region: 'Questo golfo non esiste.', ended: 'Questo golfo è stato chiuso.', bad_name: 'Serve un nome.', bad_size: 'Un golfo va da 2 a 6 lotti per lato.',
  not_yours: 'Solo il sindaco di quella città può farlo.', not_founder: 'Può farlo solo chi ha aperto il golfo.', no_city: 'Quella città non è in questo golfo.', no_lot: 'Quel lotto non esiste.', lot_taken: 'Il lotto è già occupato.',
  already_in: 'Questa città è già nel golfo.', id_taken: 'Questa città risulta di un altro sindaco.', too_many_cities: 'Hai già quattro città in questo golfo.', scenario: 'Le città degli scenari restano fuori dal golfo.', sandbox: 'Una città senza limiti di spesa non può entrare nel golfo.',
  same_city: 'Servono due città diverse.', not_near: 'I contratti si fanno solo con le città confinanti.', no_link: 'Il collegamento deve arrivare al confine da tutte e due le parti.', no_snap: 'Di una delle due città mancano ancora i dati: arrivano quando si apre.',
  bad_amount: 'La quantità non va bene.', bad_price: 'Il prezzo è fuori misura.', bad_months: 'La durata va da uno a vent\'anni.', no_surplus: 'Chi vende non ne ha abbastanza da cedere.', no_need: 'Chi compra non ne ha bisogno di così tanta.', have_deal: 'Fra queste due città c\'è già un contratto di questo tipo.',
  too_many: 'Troppe proposte aperte: aspetta una risposta o ritirane una.', no_contract: 'Contratto inesistente.', not_offer: 'La proposta è già stata accettata.', not_active: 'Il contratto non è ancora in vigore.', own_offer: 'Tocca all\'altra città rispondere.',
  no_emergency: 'In quella città non c\'è un\'emergenza in corso.', no_crew: 'Non hai squadre da mandare.', aid_sent: 'Una squadra è già in viaggio.', no_work: 'Opera sconosciuta.', work_there: 'Quest\'opera è già stata avviata.', work_done: 'Quest\'opera è già finita.',
  too_new: `Una città può dare denaro dopo ${NEWCOMER.months} mesi nel golfo.`, not_earned: 'Una città può dare solo quello che ha guadagnato da quando è nel golfo.',
  bad_text: 'Il messaggio è vuoto.', not_idle: 'Il lotto si libera solo dopo sessanta giorni di silenzio.', not_member: 'Serve una città nel golfo.',
};
export const errorText = code => (typeof code === 'string' && Object.hasOwn(ERRORS, code) ? ERRORS[code] : 'Qualcosa non ha funzionato.');
/** Every kind of event, with its fields besides `kind`. Goods are called `goods`, because `kind` is taken. */
export const EVENTS = {
  region_created: [], region_renamed: ['name'], region_closed: [], city_joined: ['city', 'name', 'mayor', 'x', 'y'], city_left: ['city', 'name', 'freed'], city_renamed: ['city', 'name'],
  offer_made: ['contract', 'from', 'to', 'goods'], offer_declined: ['contract', 'from', 'to', 'goods'], offer_withdrawn: ['contract', 'from', 'to', 'goods'], contract_started: ['contract', 'seller', 'buyer', 'goods'],
  contract_failing: ['contract', 'city', 'seller', 'buyer', 'goods'], contract_restored: ['contract', 'city', 'seller', 'buyer', 'goods'], contract_ended: ['contract', 'seller', 'buyer', 'goods', 'reason', 'by', 'fee', 'got'], // reason: term | cancel | breach | left | closed; got: the part of the fee that reaches the other city
  gift: ['from', 'to', 'amount'], aid: ['from', 'to', 'crew'], emergency: ['city', 'disaster'], work_started: ['work', 'work_kind', 'city'], work_given: ['work', 'work_kind', 'city', 'amount'], work_phase: ['work', 'work_kind', 'phase'], work_done: ['work', 'work_kind'], said: ['id', 'name'],
};

// ------------------------------------------------------------------------------------------------ cleaning
const obj = v => (v && typeof v === 'object' && !Array.isArray(v) ? v : null);
const own = (o, k) => (o && typeof k === 'string' && Object.hasOwn(o, k) ? o[k] : undefined);
const int = (v, a, b) => (Number.isInteger(v) && v >= a && v <= b ? v : null);
const fig = (v, a, b, step = 1) => { const n = typeof v === 'number' && Number.isFinite(v) ? Math.max(a, Math.min(b, v)) : Math.max(a, Math.min(b, 0)); return Math.round(n / step) * step || 0; };
const tenth = (v, a, b) => Math.round(fig(v, a, b, 0.1) * 10) / 10 || 0;
/** One line of plain text: no control, invisible or direction-changing characters. It must still be shown as text, never as HTML. */
export function cleanText(t, max = LIMITS.name) { return typeof t === 'string' ? [...t.slice(0, max * 8).replace(/[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]/gu, ' ').replace(/\s+/g, ' ').trim()].slice(0, max).join('').trim() : ''; }
/** Ids of gulfs, cities, operations: letters, digits, dashes and underscores, but never the name of a property every object has. */
export const cleanId = v => (typeof v === 'string' && /^[A-Za-z0-9_-]{4,64}$/.test(v) && !(v in Object.prototype) ? v : null);
/** Ids of ledgers: gulf, city and a number. */
export const isBook = v => typeof v === 'string' && /^[A-Za-z0-9_:-]{6,160}$/.test(v);
const shortId = v => (typeof v === 'string' && /^[a-z]\d{1,12}$/.test(v) ? v : null);
export function cleanWho(who) { const w = typeof who === 'string' ? { id: who } : obj(who), id = w && cleanText(w.id, 80); return id ? { id, name: cleanText(w.name, LIMITS.name) || 'Sindaco', ...(cleanText(w.as, LIMITS.name) ? { as: cleanText(w.as, LIMITS.name) } : {}), ...(cleanId(w.city) ? { city: w.city } : {}) } : null; }
/** Same mayor and same operation, same id: a repeated `create` finds the region it made the first time. */
export function regionIdFor(whoId, opId) {
  let a = 2166136261, b = 5381; for (const c of `${whoId}\n${opId}`) { const k = c.codePointAt(0); a = Math.imul(a ^ k, 16777619); b = Math.imul(b, 33) ^ k; }
  return `g1-${(a >>> 0).toString(36)}${(b >>> 0).toString(36)}`;
}

/** The photograph of a city, made of the known fields only, with finite and rounded figures: the one just taken and the one read from the disk. */
export function cleanSnapshot(raw) {
  const s = obj(raw); if (!s || int(s.year, 1800, 9999) === null || int(s.month, 0, 11) === null) return null;
  const pair = (k, a, b) => { const o = obj(s[k]) || {}; return { [a]: fig(o[a], 0, 1e7), [b]: fig(o[b], 0, 1e7) }; };
  const links = {}; for (const d of SIDES) { const L = obj(obj(s.links)?.[d]) || {}; links[d] = { road: L.road === true, rail: L.rail === true, wire: L.wire === true, pipe: L.pipe === true }; }
  const crews = {}; for (const k of CREWS) crews[k] = fig(obj(s.crews)?.[k], 0, 500);
  const q = obj(s.craft), craft = q && typeof q.v === 'string' && /^[a-z]{4,9}$/.test(q.v) && int(q.level, 1, 4) !== null ? { v: q.v, level: q.level, ...(typeof q.title === 'string' && cleanText(q.title) ? { title: cleanText(q.title) } : {}) } : null; // vita J: vocation
  return {
    name: cleanText(s.name), mayor: cleanText(s.mayor), year: s.year, month: s.month, age: fig(s.age, 0, 1e5), population: fig(s.population, 0, 1e8), approval: tenth(s.approval, 0, 100),
    jobs: fig(s.jobs, 0, 1e8), workforce: fig(s.workforce, 0, 1e8), unemployment: tenth(s.unemployment, 0, 100), power: pair('power', 'supply', 'demand'), water: pair('water', 'supply', 'demand'), waste: pair('waste', 'capacity', 'produced'),
    links, tourism: fig(s.tourism, 0, 1e8), smoke: fig(s.smoke, 0, 255), evShare: tenth(s.evShare, 0, 100), renewable: tenth(s.renewable, 0, 100), crews, emergency: typeof s.emergency === 'string' && /^[a-z]{2,16}$/.test(s.emergency) ? s.emergency : null,
    failing: Array.isArray(s.failing) ? [...new Set(s.failing.slice(0, 32).filter(shortId))] : [], over: s.over === true, ...(craft ? { craft } : {}),
  };
}
const cleanStay = raw => { const q = obj(raw); return { months: fig(q?.months, 0, 1e5), earned: fig(q?.earned, -ROUND, ROUND) }; };
const ENTRY_KINDS = ['gift', 'penalty', 'work', 'aid', 'total'], ROUND = 1e12;
/** A line of a ledger, or null. `book` says which ledger, `n` and `sum` where it stands; `other`/`name` is the city on the other side. */
export function cleanEntry(raw) {
  const e = obj(raw); if (!e || !isBook(e.book) || !cleanId(e.city)) return null;
  if (int(e.n, 1, ROUND) === null || int(e.amount, -ROUND, ROUND) === null || int(e.sum, -ROUND, ROUND) === null || !ENTRY_KINDS.includes(e.kind)) return null;
  const o = { id: `${e.book}#${e.n}`, book: e.book, city: e.city, n: e.n, amount: e.amount || 0, sum: e.sum || 0, kind: e.kind, at: fig(e.at, 0, 9e15) };
  if (cleanId(e.other)) o.other = e.other; if (cleanText(e.name)) o.name = cleanText(e.name); if (cleanText(e.note, LIMITS.note)) o.note = cleanText(e.note, LIMITS.note);
  if (own(WORKS, e.work)) o.work = e.work; if (GOODS.includes(e.goods)) o.goods = e.goods; if (CREWS.includes(e.crew)) o.crew = e.crew; if (e.side === 'in' || e.side === 'out') o.side = e.side;
  return o;
}
const SHAPES = { // fields each operation is made of; a field that comes back null makes it invalid
  create: { region: cleanId, name: v => cleanText(v), w: v => int(v, 1, 99), h: v => int(v, 1, 99) },
  join: { x: v => int(v, 0, 99), y: v => int(v, 0, 99), city: v => (obj(v) && cleanId(v.id) ? { id: v.id, name: cleanText(v.name), ...(v.scenario ? { scenario: true } : {}), ...(v.sandbox ? { sandbox: true } : {}), ...(v.brought ? { brought: true } : {}) } : null) },
  leave: { city: cleanId }, free: { city: cleanId }, rename: { name: v => cleanText(v) }, close: {},
  offer: { from: cleanId, to: cleanId, kind: v => (GOODS.includes(v) ? v : null), dir: v => (v === 'sell' || v === 'buy' ? v : null), amount: v => (Number.isFinite(v) ? v : null), price: v => (Number.isFinite(v) ? v : null), months: v => (v === undefined ? 120 : Number.isFinite(v) ? v : null) },
  accept: { contract: shortId }, decline: { contract: shortId }, withdraw: { contract: shortId }, cancel: { contract: shortId },
  gift: { from: cleanId, to: cleanId, amount: v => (Number.isFinite(v) ? v : null), note: v => cleanText(v, LIMITS.note) }, aid: { from: cleanId, to: cleanId, kind: v => (CREWS.includes(v) ? v : null) },
  work_start: { from: cleanId, kind: v => (own(WORKS, v) ? v : null) }, work_give: { from: cleanId, work: shortId, amount: v => (Number.isFinite(v) ? v : null) }, say: { text: v => cleanText(v, LIMITS.chat) },
};
export const OPS = Object.keys(SHAPES);
export function cleanOp(raw) {
  const o = obj(raw), S = o && own(SHAPES, o.t); if (!S) return null;
  const r = { t: o.t }; for (const k in S) { const v = S[k](o[k]); if (v === null) return null; if (v !== undefined) r[k] = v; }
  return r;
}
// ------------------------------------------------------------------------------------------------ reading a region (or a view of it)
export const cityOf = (region, id) => own(region?.cities, id) || null;
export const lotAt = (region, x, y) => region.lots.find(l => l.x === x && l.y === y) || null;
/** The four cities around one: [N, E, S, W], null where the neighbour is still the invented one. */
export function neighboursOf(region, id) { const c = cityOf(region, id); return [[0, -1], [1, 0], [0, 1], [-1, 0]].map(([dx, dy]) => { const l = c && lotAt(region, c.x + dx, c.y + dy); return l?.city ? cityOf(region, l.city) : null; }); }
/** The side of a that touches b ('N'...), or null. */
export function sideOf(region, a, b) { const k = b ? neighboursOf(region, a).findIndex(c => c?.id === b) : -1; return k < 0 ? null : SIDES[k]; }
const reaches = (city, side, kind) => !!city?.snap && TRADE[kind].links.some(l => city.snap.links[side][l]);
/** Has each of the two arrived at the border with something that carries these goods? { a, b, ok }. Rubbish needs the same way on both sides. */
export function linkState(region, a, b, kind) {
  const s = sideOf(region, a, b), A = cityOf(region, a), B = cityOf(region, b); if (!s) return { a: false, b: false, ok: false };
  const t = SIDES[(SIDES.indexOf(s) + 2) % 4], one = reaches(A, s, kind), two = reaches(B, t, kind);
  return { a: one, b: two, ok: one && two && TRADE[kind].links.some(l => A.snap.links[s][l] && B.snap.links[t][l]) };
}
const active = (region, city, kind, role) => region.contracts.reduce((t, c) => t + (c.status === 'active' && c.kind === kind && c[role] === city ? c.amount : 0), 0);
/** What a city can still promise, and what it can still buy: figures of its last photograph minus the contracts already in force. */
export function spareOf(region, id, kind) { const s = cityOf(region, id)?.snap; return s ? Math.max(0, Math.floor((kind === 'waste' ? s.waste.capacity - s.waste.produced : s[kind].supply - s[kind].demand) - active(region, id, kind, 'seller'))) : 0; }
export function needOf(region, id, kind) { const s = cityOf(region, id)?.snap; return s ? Math.max(0, Math.floor(Math.max(NEED_FLOOR, 1.2 * (kind === 'waste' ? s.waste.produced : s[kind].demand)) - active(region, id, kind, 'buyer'))) : 0; }
/** Months a side of the contract still has to go, in its own calendar. */
export const monthsLeft = (c, city) => Math.max(0, c.months - (own(c.done, city) || 0));
/** What the side that walks away owes to the other: as with the invented neighbours, up to a whole year. */
export const cancelFee = (c, city) => Math.round(c.price * Math.min(1, monthsLeft(c, city) / 60));
/** Is the contract being honoured? { ok, fault: null | 'link' | city id of the seller }. */
export function delivery(region, c) { return !linkState(region, c.seller, c.buyer, c.kind).ok ? { ok: false, fault: 'link' } : c.failing.length ? { ok: false, fault: c.failing[0] } : { ok: true, fault: null }; }
/** A city that has left: { id, name, owner, book }. It may still have lines to read, if the server fell before its save was on the disk. */
export const pastOf = (region, id) => region.past.find(p => p.id === id) || null;
/** Lines of the ledger of a city still kept, oldest first. When older ones were dropped, the first line is their total. Empty for the cities of others. */
export function entriesOf(region, id) {
  const b = (cityOf(region, id) || (region.past && pastOf(region, id)))?.book; if (!b) return [];
  return [...(b.base.n ? [{ id: `${b.id}#${b.base.n}`, book: b.id, city: id, n: b.base.n, amount: b.base.sum, sum: b.base.sum, kind: 'total', at: 0 }] : []), ...b.entries];
}
/** What a city may give to the others now: { max, wait }; wait: months still to live here before it can. Earned here, plus what the others have sent it, minus what it has already given. */
export function givable(region, id) { const c = cityOf(region, id); if (!c) return { max: 0, wait: 0 }; const wait = Math.max(0, NEWCOMER.months - c.stay.months); return { max: wait ? 0 : Math.max(0, NEWCOMER.free + c.stay.earned + c.book.sum - c.entry), wait }; }
/** Effects of the finished works on every city. */
export function regionFx(region) { const fx = {}; for (const w of region.works) if (w.finished) for (const k in WORKS[w.kind].fx) fx[k] = (fx[k] || 0) + WORKS[w.kind].fx[k]; return fx; }
/** Cities compared at the same age, never by who has played more: [{ years, rows: [{ city, name, population, brought? }] }], youngest age first. brought: it was not born on this server, so nobody can vouch for it. */
export function standings(region) {
  const by = new Map(); for (const c of Object.values(region.cities)) for (const k in c.marks) { if (!by.has(+k)) by.set(+k, []); by.get(+k).push({ city: c.id, name: c.name, population: c.marks[k], ...(c.brought ? { brought: true } : {}) }); }
  return [...by].sort((a, b) => a[0] - b[0]).map(([years, rows]) => ({ years, rows: rows.sort((a, b) => b.population - a.population || (a.city < b.city ? -1 : 1)) }));
}
/** The sum that must always be zero. */
export function ledgerBalance(region) { let t = region.closed; for (const c of [...Object.values(region.cities), ...region.past]) t += c.book.sum; for (const w of region.works) t += w.paid; return t; }
/** What a mayor may read: other people's account ids, ledgers and the memory of the server stay out. `mine` marks what is theirs. */
export function viewFor(region, whoId) {
  const { recent, past, closed, ...r } = region, me = v => (v === whoId ? v : null); r.mine = region.owner === whoId; r.owner = me(region.owner); r.cities = {};
  for (const c of Object.values(region.cities)) { const mine = c.owner === whoId; const { stay, entry, ...seen } = c; r.cities[c.id] = { ...seen, mine, owner: me(c.owner), book: mine ? c.book : null, ...(mine ? { give: givable(region, c.id) } : {}) }; }
  r.chat = region.chat.map(m => ({ ...m, mine: m.by === whoId, by: me(m.by) })); return r;
}

// ------------------------------------------------------------------------------------------------ changing it
const freshBook = (region, city) => ({ id: `${region.id}:${city}:${++region.seq}`, n: 0, sum: 0, acked: 0, base: { n: 0, sum: 0 }, entries: [] });
function write(region, city, amount, kind, at, more) {
  const c = region.cities[city], b = c.book; b.n++; b.sum += amount;
  b.entries.push(cleanEntry({ book: b.id, city, n: b.n, amount, sum: b.sum, kind, at, ...more }));
  while (b.entries.length > LIMITS.ledger) { const e = b.entries.shift(); b.base = { n: e.n, sum: e.sum }; }
}
/** Money leaves one city and reaches the other: two lines or none. */
function transfer(region, from, to, amount, kind, at, more = {}) {
  write(region, from, -amount, kind, at, { ...more, other: to, name: region.cities[to].name, side: 'out' }); write(region, to, amount, kind, at, { ...more, other: from, name: region.cities[from].name, side: 'in' });
}
/** A penalty: whole for who pays it, but the other city receives only what the first could have given. */
function fine(region, from, to, fee, at, goods) {
  const got = Math.min(fee, givable(region, from).max); if (!fee) return 0;
  write(region, from, -fee, 'penalty', at, { goods, other: to, name: region.cities[to].name, side: 'out' }); if (got) write(region, to, got, 'penalty', at, { goods, other: from, name: region.cities[from].name, side: 'in' }); region.closed += fee - got; return got;
}
/** May this city send away this sum? */
const generous = (region, id, amount) => { const { max, wait } = givable(region, id); return wait ? 'too_new' : amount > max ? 'not_earned' : null; };
const monthOf = s => s.year * 12 + s.month;
const parties = c => ({ contract: c.id, seller: c.seller, buyer: c.buyer, goods: c.kind });
const offerParties = c => ({ contract: c.id, from: c.by, to: c.by === c.seller ? c.buyer : c.seller, goods: c.kind });
const drop = (region, c) => { region.contracts.splice(region.contracts.indexOf(c), 1); };
function judge(region, c) { // may this contract start now?
  if (region.contracts.some(q => q !== c && q.status === 'active' && q.kind === c.kind && [c.seller, c.buyer].includes(q.seller) && [c.seller, c.buyer].includes(q.buyer))) return 'have_deal';
  if (!sideOf(region, c.seller, c.buyer)) return 'not_near'; if (!region.cities[c.seller].snap || !region.cities[c.buyer].snap) return 'no_snap';
  if (!linkState(region, c.seller, c.buyer, c.kind).ok) return 'no_link';
  return c.amount > spareOf(region, c.seller, c.kind) ? 'no_surplus' : c.amount > needOf(region, c.buyer, c.kind) ? 'no_need' : null;
}
function start(region, c, events) {
  c.status = 'active'; for (const k of [c.seller, c.buyer]) { c.start[k] = monthOf(region.cities[k].snap); c.done[k] = 0; c.broken[k] = 0; } events.push({ kind: 'contract_started', ...parties(c) });
}
function remove(region, id, freed, events, reason = 'left') {
  const c = region.cities[id];
  for (const q of [...region.contracts]) if (q.seller === id || q.buyer === id) { drop(region, q); events.push(q.status === 'active' ? { kind: 'contract_ended', ...parties(q), reason, by: id, fee: 0, got: 0 } : { kind: 'offer_withdrawn', ...offerParties(q) }); }
  lotAt(region, c.x, c.y).city = null; delete region.cities[id];
  // The ledger stays: the city may come back, or its save may not have read everything yet. The first to be forgotten are those that have.
  region.past.push({ id, name: c.name, owner: c.owner, book: c.book }); while (region.past.length > LIMITS.past) region.closed += region.past.splice(Math.max(0, region.past.findIndex(p => p.book.acked >= p.book.n)), 1)[0].book.sum;
  events.push({ kind: 'city_left', city: id, name: c.name, freed });
}
const citiesOf = (region, who) => Object.values(region.cities).filter(c => c.owner === who.id);
const member = (region, who) => citiesOf(region, who).length > 0;

const APPLY = { // (region already copied, op, who, now, events) -> error code, or null / { made }
  join(r, o, who, now, ev) {
    if (o.city.scenario) return 'scenario'; if (o.city.sandbox) return 'sandbox'; if (!o.city.name) return 'bad_name'; if (cityOf(r, o.city.id)) return 'already_in';
    const lot = lotAt(r, o.x, o.y), old = r.past.findIndex(p => p.id === o.city.id); if (!lot) return 'no_lot'; if (lot.city) return 'lot_taken';
    if (old >= 0 && r.past[old].owner !== who.id) return 'id_taken'; if (citiesOf(r, who).length >= LIMITS.citiesEach) return 'too_many_cities';
    const book = old >= 0 ? r.past.splice(old, 1)[0].book : freshBook(r, o.city.id);
    lot.city = o.city.id; r.cities[o.city.id] = { id: o.city.id, name: o.city.name, owner: who.id, mayor: who.name, x: o.x, y: o.y, joined: now, seen: now, snap: null, snapAt: 0, marks: {}, brought: !!o.city.brought, book, entry: book.sum, stay: { months: 0, earned: 0 } };
    ev.push({ kind: 'city_joined', city: o.city.id, name: o.city.name, mayor: who.name, x: o.x, y: o.y }); return { made: o.city.id };
  },
  leave(r, o, who, now, ev) { const e = mine(r, o.city, who); if (e) return e; remove(r, o.city, false, ev); return null; },
  free(r, o, who, now, ev) { if (r.owner !== who.id) return 'not_founder'; const c = cityOf(r, o.city); if (!c) return 'no_city'; if (now - c.seen < LIMITS.idleDays * DAY) return 'not_idle'; remove(r, o.city, true, ev); return null; },
  rename(r, o, who, now, ev) { if (!o.name) return 'bad_name'; if (r.owner !== who.id) return 'not_founder'; r.name = o.name; ev.push({ kind: 'region_renamed', name: o.name }); return null; },
  /** The end of the gulf: whoever has paid for a work that was never finished gets the money back, then every city goes home. */
  close(r, o, who, now, ev) {
    if (r.owner !== who.id) return 'not_founder'; for (const w of r.works) if (!w.finished) for (const id in w.given) { const c = r.cities[id], given = w.given[id]; if (!c || !given) continue; write(r, id, given, 'work', now, { work: w.kind, side: 'in' }); w.paid -= given; w.given[id] = 0; }
    for (const id of Object.keys(r.cities)) remove(r, id, false, ev, 'closed'); r.ended = Math.max(1, now); ev.push({ kind: 'region_closed' }); return null;
  },
  offer(r, o, who, now, ev) {
    const e = mine(r, o.from, who); if (e) return e; const to = cityOf(r, o.to); if (!to) return 'no_city'; if (o.from === o.to) return 'same_city';
    const T = TRADE[o.kind]; if (int(o.amount, T.min, LIMITS.amount) === null) return 'bad_amount'; if (int(o.price, 0, Math.floor(o.amount * T.top)) === null) return 'bad_price'; if (int(o.months, ...LIMITS.months) === null) return 'bad_months';
    if (r.contracts.filter(c => c.status === 'offer' && c.by === o.from).length >= LIMITS.openOffers || r.contracts.filter(c => c.seller === o.from || c.buyer === o.from).length >= LIMITS.openOffers + LIMITS.contracts) return 'too_many';
    const c = { id: `c${++r.seq}`, kind: o.kind, seller: o.dir === 'sell' ? o.from : o.to, buyer: o.dir === 'sell' ? o.to : o.from, by: o.from, amount: o.amount, price: o.price, months: o.months, status: 'offer', made: now, start: {}, done: {}, broken: {}, failing: [] };
    const no = judge(r, c); if (no) return no; r.contracts.push(c);
    if (to.owner === who.id) start(r, c, ev); else ev.push({ kind: 'offer_made', ...offerParties(c) }); // nobody has to answer their own letters
    return { made: c.id };
  },
  accept(r, o, who, now, ev) { const [c, e] = open(r, o, who, false); if (e) return e; const no = judge(r, c); if (no) return no; start(r, c, ev); return null; },
  decline(r, o, who, now, ev) { const [c, e] = open(r, o, who, false); if (e) return e; drop(r, c); ev.push({ kind: 'offer_declined', ...offerParties(c) }); return null; },
  withdraw(r, o, who, now, ev) { const [c, e] = open(r, o, who, true); if (e) return e; drop(r, c); ev.push({ kind: 'offer_withdrawn', ...offerParties(c) }); return null; },
  cancel(r, o, who, now, ev) {
    const c = r.contracts.find(q => q.id === o.contract); if (!c) return 'no_contract'; const me = [c.by, c.seller, c.buyer].find(k => !mine(r, k, who)); if (!me) return 'not_yours'; if (c.status !== 'active') return 'not_active';
    const fee = cancelFee(c, me); drop(r, c); const got = fine(r, me, me === c.seller ? c.buyer : c.seller, fee, now, c.kind); ev.push({ kind: 'contract_ended', ...parties(c), reason: 'cancel', by: me, fee, got }); return null;
  },
  gift(r, o, who, now, ev) {
    const e = mine(r, o.from, who); if (e) return e; if (!cityOf(r, o.to)) return 'no_city'; if (o.from === o.to) return 'same_city'; if (int(o.amount, 1, LIMITS.gift) === null) return 'bad_amount'; const no = generous(r, o.from, o.amount); if (no) return no;
    transfer(r, o.from, o.to, o.amount, 'gift', now, { note: o.note }); ev.push({ kind: 'gift', from: o.from, to: o.to, amount: o.amount }); return null;
  },
  aid(r, o, who, now, ev) {
    const e = mine(r, o.from, who); if (e) return e; const to = cityOf(r, o.to), from = r.cities[o.from]; if (!to) return 'no_city'; if (o.from === o.to) return 'same_city';
    if (!to.snap?.emergency || now - to.snapAt > LIMITS.aidFresh) return 'no_emergency'; if (!(from.snap?.crews[o.kind] > 0)) return 'no_crew';
    if (from.book.entries.some(q => q.kind === 'aid' && q.side === 'out' && q.crew === o.kind && now - q.at < LIMITS.aidEvery)) return 'aid_sent';
    transfer(r, o.from, o.to, 0, 'aid', now, { crew: o.kind }); ev.push({ kind: 'aid', from: o.from, to: o.to, crew: o.kind }); return null;
  },
  work_start(r, o, who, now, ev) {
    const e = mine(r, o.from, who); if (e) return e; if (r.works.some(w => w.kind === o.kind)) return 'work_there';
    const w = { id: `w${++r.seq}`, kind: o.kind, cost: workCost(o.kind), paid: 0, by: o.from, given: {}, names: {}, made: now, finished: 0 }; r.works.push(w); ev.push({ kind: 'work_started', work: w.id, work_kind: w.kind, city: o.from }); return { made: w.id };
  },
  work_give(r, o, who, now, ev) {
    const e = mine(r, o.from, who); if (e) return e; const w = r.works.find(q => q.id === o.work); if (!w) return 'no_work'; if (w.finished) return 'work_done'; if (int(o.amount, 1, LIMITS.give) === null) return 'bad_amount';
    const before = workPhase(w).done, amount = Math.min(o.amount, w.cost - w.paid), no = generous(r, o.from, amount); if (no) return no; // never more than what is missing
    write(r, o.from, -amount, 'work', now, { work: w.kind, side: 'out' }); w.paid += amount; w.given[o.from] = (w.given[o.from] || 0) + amount; w.names[o.from] = r.cities[o.from].name;
    ev.push({ kind: 'work_given', work: w.id, work_kind: w.kind, city: o.from, amount }); const after = workPhase(w).done;
    if (w.paid >= w.cost) { w.finished = Math.max(1, now); ev.push({ kind: 'work_done', work: w.id, work_kind: w.kind }); } else if (after > before) ev.push({ kind: 'work_phase', work: w.id, work_kind: w.kind, phase: after });
    return null;
  },
  say(r, o, who, now, ev) {
    if (!member(r, who) && r.owner !== who.id) return 'not_member'; if (!o.text) return 'bad_text'; const id = `m${++r.seq}`;
    r.chat.push({ id, by: who.id, name: who.as || who.name, text: o.text, at: now }); if (r.chat.length > LIMITS.chatKept) r.chat.splice(0, r.chat.length - LIMITS.chatKept); ev.push({ kind: 'said', id, name: who.as || who.name }); return { made: id };
  },
};
const mine = (r, id, who) => { const c = cityOf(r, id); return !c ? 'no_city' : c.owner !== who.id || (who.city && who.city !== id) ? 'not_yours' : null; };
/** An offer still waiting, seen by who made it (sender) or by who must answer. */
function open(r, o, who, sender) {
  const c = r.contracts.find(q => q.id === o.contract); if (!c) return [null, 'no_contract']; if (c.status !== 'offer') return [null, 'not_offer'];
  const to = c.by === c.seller ? c.buyer : c.seller, e = mine(r, sender ? c.by : to, who); return [c, e === 'not_yours' && !sender && !mine(r, c.by, who) ? 'own_offer' : e];
}
const fail = (region, error) => ({ ok: false, region, events: [], error });
const usable = r => !!obj(r) && r.v === REGION_VERSION && !!obj(r.cities) && Array.isArray(r.lots) && Array.isArray(r.contracts) && Array.isArray(r.works) && Array.isArray(r.chat) && Array.isArray(r.past) && Array.isArray(r.recent);
const instant = v => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(9e15, Math.round(v))) : null);

/** The rule book. With opId, an operation that already succeeded is answered again ({ ok, repeated: true }) and not carried out twice. */
export function applyOp(region, op, who, now, opId) {
  const o = cleanOp(op), me = cleanWho(who), t = instant(now), key = opId === undefined || opId === null ? null : cleanId(opId);
  if (!me) return fail(region, 'bad_who'); if (!o || t === null || (opId !== undefined && opId !== null && !key)) return fail(region, 'bad_op');
  if (o.t === 'create') {
    if (region) return fail(region, 'bad_op'); if (!o.name) return fail(region, 'bad_name'); const [a, b] = LIMITS.size; if (int(o.w, a, b) === null || int(o.h, a, b) === null) return fail(region, 'bad_size');
    const lots = []; for (let y = 0; y < o.h; y++) for (let x = 0; x < o.w; x++) lots.push({ x, y, city: null });
    return { ok: true, region: { v: REGION_VERSION, id: o.region, name: o.name, w: o.w, h: o.h, owner: me.id, made: t, rev: 1, seq: 0, lots, cities: {}, past: [], contracts: [], works: [], chat: [], recent: key ? [{ who: me.id, ids: [key] }] : [], closed: 0, ended: 0 }, events: [{ kind: 'region_created' }], error: null, made: o.region };
  }
  if (!usable(region)) return fail(region, 'bad_region'); if (region.ended) return fail(region, 'ended');
  if (key && region.recent.find(q => q.who === me.id)?.ids.includes(key)) return { ok: true, region, events: [], error: null, repeated: true };
  const r = structuredClone(region), events = [];
  for (const c of [...r.contracts]) if (c.status === 'offer' && t - c.made > LIMITS.offerDays * DAY) { drop(r, c); events.push({ kind: 'offer_withdrawn', ...offerParties(c) }); }
  const done = APPLY[o.t](r, o, me, t, events); if (typeof done === 'string') return fail(region, done);
  for (const c of citiesOf(r, me)) { c.seen = Math.max(c.seen, t); c.mayor = me.name; }
  if (key) { // kept per mayor, so that a busy one never makes the others forget; the latest to act are at the end
    const at = r.recent.findIndex(q => q.who === me.id), row = at < 0 ? { who: me.id, ids: [] } : r.recent.splice(at, 1)[0]; row.ids.push(key); if (row.ids.length > LIMITS.opsEach) row.ids.shift(); r.recent.push(row); if (r.recent.length > LIMITS.mayors) r.recent.shift();
  }
  r.rev++; return { ok: true, region: r, events, error: null, ...(done?.made ? { made: done.made } : {}) };
}

/**
 * A new photograph of a city. Contracts live in the calendars of the cities: each side counts its own months, the furthest it has ever been (months played again after
 * a crash add nothing), and the contract ends when both have served it; until then the one who is ahead goes on, free to leave without a fee.
 * A side that fails in three photographs of three different months pays the other and the contract falls.
 */
export function applySnap(region, city, snap, now) {
  const s = cleanSnapshot(snap), t = instant(now); if (!s || t === null) return fail(region, 'bad_op'); if (!usable(region)) return fail(region, 'bad_region'); if (!cityOf(region, city)) return fail(region, 'no_city');
  const r = structuredClone(region), c = r.cities[city], old = c.snap, events = []; if (s.name && s.name !== c.name) { c.name = s.name; events.push({ kind: 'city_renamed', city, name: c.name }); } s.name = c.name; s.mayor = c.mayor; c.snap = s; c.snapAt = t; c.stay = cleanStay(snap.stay); c.seen = Math.max(c.seen, t);
  const years = Math.floor(s.age / 120) * 10; if (years >= 10 && years <= 400 && !Object.hasOwn(c.marks, years)) c.marks[years] = s.population;
  if (s.emergency && !old?.emergency) events.push({ kind: 'emergency', city, disaster: s.emergency });
  for (const q of [...r.contracts]) {
    if (q.status !== 'active' || (q.seller !== city && q.buyer !== city)) continue; const role = q.seller === city ? 'seller' : 'buyer', other = role === 'seller' ? q.buyer : q.seller, at = monthOf(s);
    q.done[city] = Math.max(q.done[city], Math.min(q.months, at - q.start[city])); // a save older than the signature counts zero, never less
    const links = linkState(r, city, other, q.kind), bad = !links.a || s.failing.includes(q.id), was = q.failing.includes(city);
    if (bad && !was) { q.failing.push(city); events.push({ kind: 'contract_failing', ...parties(q), city }); } else if (!bad && was) { q.failing.splice(q.failing.indexOf(city), 1); events.push({ kind: 'contract_restored', ...parties(q), city }); }
    if (!bad) q.broken[city] = 0; else if (!old || at > monthOf(old) || !was) q.broken[city]++;
    if (q.broken[city] >= BREACH_MONTHS) { const fee = Math.round(q.price * BREACH[role]); drop(r, q); const got = fine(r, city, other, fee, t, q.kind); events.push({ kind: 'contract_ended', ...parties(q), reason: 'breach', by: city, fee, got }); }
    else if (q.done[q.seller] >= q.months && q.done[q.buyer] >= q.months) { drop(r, q); events.push({ kind: 'contract_ended', ...parties(q), reason: 'term', by: null, fee: 0, got: 0 }); }
  }
  r.rev++; return { ok: true, region: r, events, error: null };
}
/** A save of the city that knows its ledger up to line n is safe. Nothing is erased (see MONEY above): `book.acked` says whom the ledger can forget without harm. */
export function readUpTo(region, city, n) {
  const at = q => cityOf(q, city) || pastOf(q, city), b = usable(region) && at(region)?.book; if (!b) return fail(region, 'no_city'); if (!Number.isInteger(n) || n <= b.acked) return { ok: true, region, events: [], error: null };
  const r = structuredClone(region); at(r).book.acked = Math.min(n, b.n); return { ok: true, region: r, events: [], error: null };
}
/** The city belongs to somebody else from now on, with its lot, its contracts and its ledger. */
export function setOwner(region, city, who) {
  const me = cleanWho(who); if (!me || !usable(region) || !(cityOf(region, city) || pastOf(region, city))) return fail(region, 'no_city');
  const r = structuredClone(region), c = cityOf(r, city); if (c) { c.owner = me.id; c.mayor = me.name; if (c.snap) c.snap.mayor = me.name; r.rev++; } else pastOf(r, city).owner = me.id; return { ok: true, region: r, events: [], error: null };
}

/** A region read from the disk, rebuilt field by field; null when it cannot be trusted. What cleanRegion returns, applyOp can use. */
export function cleanRegion(raw) {
  const s = obj(raw), [a, b] = LIMITS.size; if (!s || s.v !== REGION_VERSION || !cleanId(s.id) || int(s.w, a, b) === null || int(s.h, a, b) === null || !obj(s.cities)) return null;
  const list = v => (Array.isArray(v) ? v.filter(obj) : []), owner = cleanText(s.owner, 80); if (!owner) return null;
  const whole = v => int(v, -ROUND, ROUND) ?? 0, months = (o, ids) => Object.fromEntries(ids.filter(k => Number.isInteger(own(obj(o), k))).map(k => [k, o[k]]));
  const bookOf = (q, id) => {
    const o = obj(q); if (!o || !isBook(o.id)) return null; let entries = list(o.entries).map(e => cleanEntry({ ...e, book: o.id, city: id })).filter(Boolean).slice(-LIMITS.ledger);
    const n = Math.max(0, whole(o.n)), sum = whole(o.sum), base = { n: Math.max(0, whole(o.base?.n)), sum: whole(o.base?.sum) }; let k = base.n, t = base.sum;
    for (const e of entries) if (e.n !== ++k || (t += e.amount) !== e.sum) { entries = []; break; } // a torn page: the totals are what counts
    if (!entries.length ? n !== base.n || sum !== base.sum : k !== n || t !== sum) return { id: o.id, n, sum, acked: 0, base: { n, sum }, entries: [] };
    return { id: o.id, n, sum, acked: Math.min(n, Math.max(0, whole(o.acked))), base, entries };
  };
  const r = { v: REGION_VERSION, id: s.id, name: cleanText(s.name) || 'Il golfo', w: s.w, h: s.h, owner, made: instant(s.made) ?? 0, rev: Math.max(1, whole(s.rev)), seq: Math.max(0, whole(s.seq)), lots: [], cities: {}, past: [], contracts: [], works: [], chat: [], recent: [], closed: whole(s.closed), ended: instant(s.ended) ?? 0 };
  for (let y = 0; y < r.h; y++) for (let x = 0; x < r.w; x++) r.lots.push({ x, y, city: null });
  for (const [id, q] of Object.entries(s.cities)) {
    const c = obj(q), lot = c && lotAt(r, c.x, c.y), who = c && cleanText(c.owner, 80), book = c && bookOf(c.book, id); if (!c || !cleanId(id) || !lot || lot.city || !who || !book) return null; lot.city = id;
    const marks = {}; for (const k in obj(c.marks) || {}) if (/^\d{2,3}$/.test(k) && Number.isFinite(c.marks[k])) marks[k] = fig(c.marks[k], 0, 1e8);
    const snap = cleanSnapshot(c.snap); r.cities[id] = { id, name: cleanText(c.name) || 'Senza nome', owner: who, mayor: cleanText(c.mayor) || 'Sindaco', x: c.x, y: c.y, joined: instant(c.joined) ?? 0, seen: instant(c.seen) ?? 0, snap, snapAt: snap ? instant(c.snapAt) ?? 0 : 0, marks, brought: c.brought === true, book, entry: Number.isInteger(c.entry) ? whole(c.entry) : book.sum, stay: cleanStay(c.stay) };
  }
  for (const p of list(s.past)) { const id = cleanId(p.id), book = id && bookOf(p.book, id), who = cleanText(p.owner, 80); if (id && book && who && !cityOf(r, id)) r.past.push({ id, name: cleanText(p.name), owner: who, book }); }
  for (const q of list(s.contracts)) {
    const ids = [q.seller, q.buyer]; if (!shortId(q.id) || !own(TRADE, q.kind) || !cityOf(r, q.seller) || !cityOf(r, q.buyer) || q.seller === q.buyer || !ids.includes(q.by) || int(q.amount, 1, LIMITS.amount) === null || int(q.price, 0, 1e6) === null || int(q.months, ...LIMITS.months) === null || !['offer', 'active'].includes(q.status)) continue;
    const c = { id: q.id, kind: q.kind, seller: q.seller, buyer: q.buyer, by: q.by, amount: q.amount, price: q.price, months: q.months, status: q.status, made: instant(q.made) ?? 0, start: months(q.start, ids), done: months(q.done, ids), broken: months(q.broken, ids), failing: Array.isArray(q.failing) ? [...new Set(q.failing.filter(k => ids.includes(k)))] : [] };
    if (c.status === 'active' && ids.some(k => c.start[k] === undefined || c.done[k] === undefined || c.broken[k] === undefined)) continue; r.contracts.push(c);
  }
  for (const w of list(s.works)) {
    if (!shortId(w.id) || !own(WORKS, w.kind) || r.works.some(q => q.kind === w.kind)) continue; const cost = int(w.cost, 1, 1e7) ?? workCost(w.kind), given = {}, names = {};
    for (const k in obj(w.given) || {}) if (cleanId(k) && int(w.given[k], 0, ROUND) !== null) { given[k] = w.given[k]; names[k] = cleanText(own(obj(w.names), k)) || 'Senza nome'; }
    const paid = Math.max(0, Math.min(cost, whole(w.paid))); r.works.push({ id: w.id, kind: w.kind, cost, paid, by: cleanId(w.by) || 'none-0', given, names, made: instant(w.made) ?? 0, finished: paid >= cost ? Math.max(1, instant(w.finished) ?? 1) : 0 });
  }
  for (const m of list(s.chat).slice(-LIMITS.chatKept)) { const by = cleanText(m.by, 80), text = cleanText(m.text, LIMITS.chat); if (shortId(m.id) && by && text) r.chat.push({ id: m.id, by, name: cleanText(m.name) || 'Sindaco', text, at: instant(m.at) ?? 0 }); }
  for (const q of list(s.recent).slice(-LIMITS.mayors)) { const who = cleanText(q.who, 80); if (who && Array.isArray(q.ids)) r.recent.push({ who, ids: q.ids.filter(cleanId).slice(-LIMITS.opsEach) }); }
  return r;
}

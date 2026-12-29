// The language spoken between a page and the city that lives on the server (docs/COMUNE.md, section 2.9): names, limits, and the cleaning of every message in both
// directions. Pure data and pure functions: no Node, no DOM, no game. Server and page both read messages only through fromPage() and fromServer().
//
// Every message is one JSON object in one text frame, and `t` says what it is. Coordinates are NAMES (docs/TERRA.md): the tile (0, 0) is the north-west corner of the
// first land for ever, so they may be negative. The number of a tile in a layer counts by rows of the land of the current epoch: k = (Y - land.y0) * land.w + (X - land.x0).
//
// FROM THE PAGE
//   hello  { v, city, tab, epoch?, since? }  first message, within LIMITS.helloWithin. tab: random, one for each loading of the page. epoch and since: what the page already has.
//                                            The server answers with `same` when it can go on from there, otherwise with `city`; before that answer the page sends nothing else.
//   cmd    { n, name, input, why?, propose? }   n grows by one inside a tab. The server keeps the last LIMITS.results results by tab and n: one that comes again is answered, not executed.
//   ask    { n, q, ... }                     tile { x, y }   diagnosis { x, y } or nothing for the whole town   quote { side, kind, dir }   person { id }   council honours works digest { }
//                                            place { x, y } (tile, describe, who is there, reasons)   today { }   quotes { } (see src/api/facts.js)
//                                            propose: true = when this belongs to others, ask them instead of being refused (see THE COUNCIL below).
//   seen   { rev }                           every LIMITS.seenEvery while the page is visible     away {}   the page has been hidden
//   clock  { speed } or { pause }            speed 0..3; pause true or false
//   watch  { layers }                        the whole list of data maps open now, each time it changes and after every hello; the server sends each map once whole, then its changes
//   look   { x, y }                          where the eye is, never saved
//
// FROM THE SERVER
//   city   { rev, epoch, land, grows, most, sea, layers, buildings, state, signs, you, people }   the whole picture. layers: { name: [count, value, count, value, ...] }; height has (w+1)*(h+1) corners.
//                                            On a land of more than WIDE tiles a layer is a text instead, the one of the saves (src/core/pack.js). most: how wide this server lets the land become.
//   same   { rev, epoch, you }               the answer to a hello that can be continued: the frames after `since` follow, `rev` is where the city is now
//   f      { rev, day, L?, a?, c?, r?, S?, signs?, e? }   what has changed since rev - 1
//            L { layer: changes }            [gap, count, value * count, ...]; a negative count means that one value follows and fills that many tiles
//            r [id]   a [record]   c [[id, field, value, ...]]   buildings gone, come, changed, in this order; record: the values of BUILDING_FIELDS; field: a position in it
//            S { key: change }               [value] replaces, [drop, tail, 1] is a list that moved on, 0 removes, { key: change } goes inside
//            e [[name, payload]]             what happened, only for the ear and the notices: names in MEMBER_EVENTS or VISITOR_EVENTS
//   land   { rev, epoch, land, grows, ...f } a frame in which the land has grown: first the rectangle, then the rest, which already counts by the new one. The rest of the land is empty until told.
//   m      { layer, d, whole? }              a data map: whole = [count, value, ...] from the first tile; otherwise changes as in L
//   done   { n, ok, data | error, rev?, undo?, pending? }   rev: the frame that shows the work; undo: how many own steps can still be undone; pending: it became a proposal. error { code, message, hint?, wait? }
//   answer { n, ok, data | error }
//   people { seats, here, clock, members?, books?, agents?, back? }   seats { department: { id, name, free? } }: who holds it; free: nobody was given it, so it is the mayor's
//            here [{ id, name, x?, y? }]    clock { speed, running, why, pauses: [{ id, name }], alone? }: any seat may pause, only the mayor sets the speed
//            members [{ id, name, mayor? }] books { department: { spent, yearly, ceiling?, left? } }: florins of this month, what it has added to the yearly bill, the ceiling of the mayor if there is one
//            members also carry office (true: who governs after a vote and is not the owner) and areas { ids, spent, ceiling? }, the districts entrusted to them; agents carry areas [district]: docs/VITA.md, 1.6
//            agents [{ id, name, by: { id, name }, depts, mode, spent, ceiling?, until }]   programs with a key: `depts` is what the key can do now. Visitors receive none of these four
//            back: once, to who comes back: { days, since, funds, population, by, events, stopped, text }
//   props  { list, gone?, over?, whole? }    proposals new or changed; ids of those that are over; over [{ id, state, by, to, text, who?, error? }]: how each of these ended; whole: the list is all there is
//   log    { list, whole? }                  lines of the register, oldest first: { seq, kind, date, text, by?, who?, agent?, dept?, yes?, cost?, why?, x?, y?, tone? }
//            by: name of who did it; who: his id; agent: true for a program; dept: the department that paid; yes: name of who agreed, when it had been proposed; kind 'council': seats and proposals
//   load   { pace }                          1: the calendar keeps its pace; less when the server is loaded
// `you` is { id, name, visitor?, mayor?, office?, areas?, seats: [department], undo? }. When seats change no new `you` comes: they are read from `people`.
//
// THE COUNCIL (docs/COMUNE.md 2.5 to 2.8). The table of the departments is src/core/council/departments.js; the page may read it to fold the drawers of the others, the server decides.
//   A proposal: { id, rev, by: { id, name, agent? }, from, to, needs, given, command, input, cost, yearly, text, why?, state: 'waiting', day, note? }
//     from: department of who asks; to: the one asked, which also pays; needs: every department that has to agree; given: those that already have; input: as in `cmd`, in names, to draw it on the map;
//     text: what it does, in Italian; why: words of who asks; day: total days of the calendar when it was made; note: why it came back to wait, after a yes that could not be carried out as it was.
//     How it ends (`over`): done, rejected, failed (error: the reason of the game), expired (60 days), withdrawn.
//   Commands of `cmd` that exist only here:
//     answer_proposal   { id, yes, rev? }    from who holds a department in `needs`. rev: the one on the screen; when it has changed since, nothing is done and the error is `changed`.
//                                            data { proposal, state }: done, rejected, or waiting when somebody else has to agree too. Error `changed`: price or meaning are no longer the same and it waits again.
//     withdraw_proposal { id }               from who made it
//     departments       { }                  who holds what, ceilings and spending; the same as `people`, for programs
//   A command that becomes a proposal answers { ok: true, pending: true, data: { proposal, status: 'waiting', to, needs, cost, yearly_cost?, asks, message } }.
//     It happens with propose: true, and by itself when the work is ours but takes away something of others.
//   Refusals: error { code, message, hint?, wait?, who?, may_propose? }. who [{ dept, name, id, person }]: who can help. Codes:
//     not_yours   it belongs to another department; may_propose: true = the same command with propose: true asks them
//     limit       over the ceiling of the month (of the department or of the key)      changed   see answer_proposal      not_allowed   only the mayor, a visitor, no department yet, a key that may not
//     busy        too fast, or too many proposals waiting (12 each, 40 in all)          refused   the reason of the game: nothing happened and nothing was paid
//
// OVER HTTP, all POST region/city/<id>/<action> with JSON, answers in JSON; an error is { error: { code, text, wait? } }.
//   seats    { seats: { department: person id or null } }   mayor. Only the departments named change; null gives them back to the mayor. Answers { seats: { department: id }, suggestion: { department: id } }
//            { }                                            the same answer, changes nothing. suggestion: who could hold what, with the people there are
//   ceiling  { ceilings: { department: florins or null } }  whoever governs now (the mayor, or who won the last vote). A month; null takes the ceiling away. Answers { ceilings }
//   keys     { }                                            any seat: his own keys; the mayor: all. Answers { keys: [{ id, name, by, byName, depts, mode, ceiling?, at, until }] }
//            { create: { name?, depts?, mode?, ceiling?, days? } }   depts: among those he holds, all when missing; mode: 'guarda', 'propone' (default), 'agisce' (needs a ceiling, florins a month); days: 1 to 180, 30 when missing.
//                                                           Answers { key, ...the same fields }: `key` is shown now and never again. At most three for each person
//            create also takes areas: [district] (among those he may entrust; depts may then be empty) and model: the name of the model, as its owner declares it (docs/VITA.md, 1.6 and 6)
//            { revoke: id }                                 «Fermala subito»: who made it, or the mayor. Answers { keys }
//   areas    { areas: { person: { ids: [district], ceiling? } or null } }   the owner. Districts entrusted to a member. Answers { areas }. Unknown while districts are not ready
//   film     { on }                                        the owner. Off throws the film away. Answers { on }
//   GET region/city/<id>/film                               who may look at the city: the bytes of server/film.mjs, 404 `empty` when there are none
//   GET region/challenge?month=YYYY-MM                      who is in: { month, version, list }, without a month that of now
//   GET region/cities                                       each city of ours also carries `seats` { department: id }, `ceilings` and, for the mayor, members [{ id, name, seats }]
//
// A line follows one of two streams, each with its own rev: members, or visitors, who receive only what PUBLIC_STATE, PUBLIC_BUILDING and VISITOR_EVENTS name.
// The page drops a line that skips a rev and asks for the whole picture.

import { SHAPES, SLOTS } from '../core/life/shapes.js';
import { open, reserved, told } from '../core/life/shape.js';

/** Tiles beyond which layers travel as text and the server looks at the land a part at a time. */
export const WIDE = 1024 * 1024;
export const CITY_PROTOCOL = 1, SUBPROTOCOL = 'poggiomare.city.v1';

export const LIMITS = Object.freeze({
  frameEvery: 250, afterCommand: 20, liveEvery: 2000,        // ms between frames; after a command; between looks at power, water, traffic and all buildings
  ring: 120, results: 200,                                   // frames and results kept
  helloWithin: 10000, seenEvery: 1000, presentFor: 3000, lookEvery: 1000,
  waiting: 256 * 1024, stuckFor: 30000,                      // bytes a slow line may leave waiting before frames stop; ms before it is closed
  fromPage: 64 * 1024,                                       // bytes of a message of the page, once opened
  commandsPerSecond: 20, commandsBurst: 60,
  linesPerPerson: 4, lines: 300,
  stroke: 60000, terrainStroke: 20000, rectangle: 16384, level: 2304, batch: 200, batchTurn: 4,
  why: 240, name: 40, coordMin: -8192, coordMax: 8447, landSide: 8192, // the widest land any server may choose, see src/core/frame.js
});

export const CLOSE = Object.freeze({ RESTART: 1001, MISUSE: 1008, SLOW: 1013, RENEW: 4001, LINES: 4002, RELOAD: 4003, GONE: 4004 });

// ------------------------------------------------------------------------------------------------ what a city is made of
/** In every frame, as soon as it changes. `bld` is never sent: it follows from the buildings. `own` exists only once the land has grown, `district` once somebody has drawn a district, `farm` while the city follows its country. */
export const MAP_LAYERS = Object.freeze(['height', 'water', 'trees', 'zone', 'net', 'under', 'hazard', 'own', 'district', 'farm']);
/** Layers that a city may not have: absent is the same as nothing on every tile. */
export const MAY_LACK = new Set(['own', 'district', 'farm']);
/** Always sent too, every LIMITS.liveEvery: the renderer needs them with no map open. */
export const LIVE_LAYERS = Object.freeze(['powered', 'watered', 'traffic', 'density', 'pollution', 'hazardT']);
/** Only to who has that map open (`watch`). The last five live in the modern layer of the simulation. */
export const DATA_LAYERS = Object.freeze(['value', 'crime', 'police', 'fire', 'fireRisk', 'health', 'education', 'growth', 'transit', 'waste', 'charge', 'fibre', 'mobile', 'heat', 'rent']);
export const MODERN_LAYERS = Object.freeze(['charge', 'fibre', 'mobile', 'heat', 'rent']);

/** The record of a building, in this order. The rest of a building stays on the server: who inspects one asks for it. */
export const BUILDING_FIELDS = Object.freeze(['id', 'type', 'x', 'y', 'w', 'h', 'level', 'variant', 'built', 'builtDay', 'abandoned', 'powered', 'watered', 'people', 'sector', 'homes', 'site', 'fill', 'progress', 'output', 'dir', 'pick', 'pace', 'legacy', 'decay', 'guard', 'restored', 'illegal', 'slope', 'shut', 'trade']);
/** What a visitor sees of it; the others arrive as null. */
export const PUBLIC_BUILDING = Object.freeze(['id', 'type', 'x', 'y', 'w', 'h', 'level', 'variant', 'built', 'builtDay', 'abandoned', 'powered', 'watered', 'people', 'sector', 'homes', 'dir', 'pick', 'legacy', 'decay', 'guard', 'restored', 'illegal', 'slope', 'shut', 'trade']);
/** Known, and deliberately not sent to anybody. */
export const KEPT_BUILDING = Object.freeze(['stress', 'why', 'score', 'commute', 'freight', 'empty', 'stored', 'wear', 'warned', 'burn', 'clogged', 'asked', 'spent']);

/** Keys of the state that no page receives: the point of view belongs to a person, the other is an old mark of the browser store. */
export const KEPT_STATE = Object.freeze(['camera', 'cityId']);
/**
 * What a visitor receives of the state. true: with all that is inside; { }: only the keys named here; [ ]: the same for every record of a list.
 * It is a list of what is allowed: a key that appears here nowhere is not sent. RESERVED_STATE is not used to build the stream: together the two must name every key,
 * so that the test of the visitors fails on a new one until somebody has decided about it.
 */
export const PUBLIC_STATE = Object.freeze({
  name: true, mayor: true, size: true, startYear: true, year: true, month: true, day: true, totalDays: true, speed: true, difficulty: true, sandbox: true, editor: true, terrain: true, land: true, era: true, over: true,
  population: true, approval: true, unemployment: true, eq: true, lifeExpectancy: true, tourism: true, ages: true, ordinances: true,
  weather: true, disasters: true, units: true, siroccoUntil: true, blackoutUntil: true, averages: true, achievements: true,
  neighbors: [{ name: true, side: true, population: true, links: { road: true, rail: true, wire: true, pipe: true, trade: true } }],
  history: { population: true, approval: true, unemployment: true, eq: true, health: true, tourism: true, pollution: true, traffic: true },
  modern: { version: true, evShare: true, ebusShare: true, chargeCover: true, fibreCover: true, mobileCover: true, remote: true, autoShare: true, parcels: true, roofSolar: true, heatPumps: true, heatwave: true, heatMean: true, digital: { outage: true } },
  ...Object.fromEntries(SLOTS.map(k => [k, open(SHAPES[k])]).filter(([, t]) => t !== undefined)), // docs/VITA.md: everything but what the shapes call closed
});
export const RESERVED_STATE = Object.freeze({
  seed: true, funds: true, taxes: true, funding: true, loans: true, creditRating: true, loanLimit: true, loanRate: true, budget: true, commissioner: true, monthsInRed: true, cityValue: true, strikes: true, settings: true,
  demand: true, caps: true, workforce: true, employed: true, jobs: true, jobsFilled: true, poll: true, births: true, deaths: true, migration: true, industries: true, power: true, water: true, waste: true, transport: true,
  offers: true, pledges: true, news: true, newsSeq: true, edition: true, unlocked: true, ahead: true, honours: true, spill: true, scenario: true, airport: true, port: true, disasterSeq: true, region: true, camera: true, cityId: true,
  neighbors: [{ deals: true, links: { own: true } }],
  history: { funds: true, income: true, expense: true, demandR: true, demandC: true, demandI: true, jobsC: true, jobsI: true, crime: true, value: true, power: true, powerDemand: true, water: true, waste: true, transit: true, cityValue: true },
  modern: { grid: true, carbon: true, housing: true, warmed: true, online: true, firms: true, elderly: true, care: true, network: true, smart: true, fumes: true, noise: true, cars: true, fx: true, reasons: true, books: true, history: true, mem: true, digital: { load: true, capacity: true, used: true, away: true, attackRisk: true, faultRisk: true, cause: true, lost: true } },
  ...Object.fromEntries(SLOTS.map(k => [k, reserved(SHAPES[k])]).filter(([, t]) => t !== undefined)),
});

/** Slots of which even a member receives only a part: what their shapes call dark (chance to come, secrets of the city) goes to nobody. The desk loses the text of the questions that are for one office only, see `veiled`. */
export const MEMBER_STATE = Object.freeze(Object.fromEntries(SLOTS.map(k => [k, told(SHAPES[k])]).filter(([, t]) => t !== true)));

/** Events of the game that travel. The others are worked out by the page from what changes: day month year funds speed weather news edition tiles terrain building signs fields disaster dispatch land. */
export const MEMBER_EVENTS = Object.freeze(['toast', 'unlock', 'achievement', 'honour', 'work', 'offer', 'modern', 'link', 'scenario', 'gameover', 'region', 'life', 'matter']);
export const VISITOR_EVENTS = Object.freeze(['achievement', 'life']);

export const ASKS = Object.freeze(['tile', 'council', 'quote', 'person', 'diagnosis', 'honours', 'works', 'digest', 'place', 'today', 'quotes', 'matters']);
export const PAGE_MESSAGES = Object.freeze(['hello', 'cmd', 'ask', 'seen', 'away', 'clock', 'watch', 'look']);
export const SERVER_MESSAGES = Object.freeze(['city', 'same', 'f', 'land', 'm', 'done', 'answer', 'people', 'props', 'log', 'load']);

/** Answers the page gives itself, in the same shape as those of the server. */
export const LOCAL_ERRORS = Object.freeze({
  offline: { code: 'offline', message: 'Linea caduta: il calendario aspetta. Riprovo.' },
  unsure: { code: 'unsure', message: 'Gli ultimi lavori potrebbero non essere arrivati.' },
  closed: { code: 'closed', message: 'La città è stata chiusa.' },
  too_big: { code: 'too_big', message: 'Il lavoro è troppo lungo: dividilo in più parti.' },
});

// ------------------------------------------------------------------------------------------------ cleaning
const own = (o, k) => Object.hasOwn(o, k), obj = v => (v !== null && typeof v === 'object' && !Array.isArray(v) ? v : null), int = (v, a, b) => (Number.isInteger(v) && v >= a && v <= b ? v : null), count = v => int(v, 0, Number.MAX_SAFE_INTEGER);
const text = (v, max) => (typeof v === 'string' && v.length > 0 && v.length <= max ? v : null), coord = v => int(v, LIMITS.coordMin, LIMITS.coordMax);
export const cleanId = v => (typeof v === 'string' && /^[A-Za-z0-9_-]{4,64}$/.test(v) ? v : null);
export const cleanEpoch = v => (typeof v === 'string' && /^[A-Za-z0-9_-]{8,64}$/.test(v) ? v : null);
/** What people write, on one line: no control or direction characters, no lone halves of a pair, at most `max` characters. */
export function cleanLine(v, max = LIMITS.why) { return typeof v === 'string' ? [...v.slice(0, max * 8).replace(/[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]/gu, ' ').replace(/\s+/g, ' ').trim()].slice(0, max).join('').trim() : ''; }
const FORBIDDEN = new Set(['__proto__', 'constructor', 'prototype']);
/** Plain JSON, not too deep and without names that could poison an object. */
export function isPlain(v, depth = 8) {
  if (v === null || typeof v === 'string' || typeof v === 'boolean') return true; if (typeof v === 'number') return Number.isFinite(v); if (typeof v !== 'object' || depth <= 0) return false;
  if (Array.isArray(v)) return v.every(q => isPlain(q, depth - 1)); return Object.keys(v).every(k => !FORBIDDEN.has(k) && isPlain(v[k], depth - 1));
}
const no = why => ({ ok: false, why }), yes = m => ({ ok: true, m });
function unwrap(raw, max) {
  if (typeof raw === 'string') { if (raw.length > max) return no('troppo lungo'); try { raw = JSON.parse(raw); } catch { return no('illeggibile'); } }
  const m = obj(raw); return m && typeof m.t === 'string' ? yes(m) : no('senza nome');
}
/** Only these fields, no others. */
const only = (m, ...keys) => { for (const k in m) if (k !== 't' && !keys.includes(k)) return false; return true; };

const FROM_PAGE = {
  hello(m) {
    if (!only(m, 'v', 'city', 'tab', 'epoch', 'since')) return null; const v = int(m.v, 0, 1e6), city = cleanId(m.city), tab = cleanId(m.tab); if (v === null || !city || !tab || tab.length < 8) return null;
    if (m.epoch === undefined && m.since === undefined) return { v, city, tab }; const epoch = cleanEpoch(m.epoch), since = count(m.since); return epoch && since !== null ? { v, city, tab, epoch, since } : null;
  },
  cmd(m) {
    if (!only(m, 'n', 'name', 'input', 'why', 'propose') || m.propose !== undefined && m.propose !== true) return null; const n = int(m.n, 1, 1e9); if (n === null || typeof m.name !== 'string' || !/^[a-z][a-z_]{0,39}$/.test(m.name) || !obj(m.input) || !isPlain(m.input)) return null;
    if (m.why !== undefined && typeof m.why !== 'string') return null; const why = cleanLine(m.why); return { n, name: m.name, input: m.input, ...(why ? { why } : {}), ...(m.propose ? { propose: true } : {}) };
  },
  ask(m) {
    const n = int(m.n, 1, 1e9); if (n === null || !ASKS.includes(m.q)) return null; const at = () => { const x = coord(m.x), y = coord(m.y); return x === null || y === null ? null : { n, q: m.q, x, y }; };
    if (m.q === 'tile' || m.q === 'place') return only(m, 'n', 'q', 'x', 'y') ? at() : null;
    if (m.q === 'diagnosis') return !only(m, 'n', 'q', 'x', 'y') ? null : m.x === undefined && m.y === undefined ? { n, q: m.q } : at();
    if (m.q === 'quote') { const side = int(m.side, 0, 3); return only(m, 'n', 'q', 'side', 'kind', 'dir') && side !== null && ['power', 'water', 'waste'].includes(m.kind) && ['buy', 'sell'].includes(m.dir) ? { n, q: m.q, side, kind: m.kind, dir: m.dir } : null; }
    if (m.q === 'person') { const id = typeof m.id === 'number' ? count(m.id) : text(m.id, 80); return only(m, 'n', 'q', 'id') && id !== null ? { n, q: m.q, id } : null; }
    return only(m, 'n', 'q') ? { n, q: m.q } : null;
  },
  seen(m) { const rev = count(m.rev); return only(m, 'rev') && rev !== null ? { rev } : null; },
  away(m) { return only(m) ? {} : null; },
  clock(m) { if (!only(m, 'speed', 'pause') || own(m, 'speed') === own(m, 'pause')) return null; if (own(m, 'pause')) return typeof m.pause === 'boolean' ? { pause: m.pause } : null; const speed = int(m.speed, 0, 3); return speed === null ? null : { speed }; },
  watch(m) { return only(m, 'layers') && Array.isArray(m.layers) && m.layers.length <= DATA_LAYERS.length && m.layers.every(k => DATA_LAYERS.includes(k)) ? { layers: [...new Set(m.layers)] } : null; },
  look(m) { const x = coord(m.x), y = coord(m.y); return only(m, 'x', 'y') && x !== null && y !== null ? { x, y } : null; },
};
/** A message of a page: { ok: true, m } with a fresh, checked copy, or { ok: false, why }. Whatever is not exactly as agreed is refused, unknown fields too: close the line with CLOSE.MISUSE. */
export function fromPage(raw) {
  const o = unwrap(raw, LIMITS.fromPage); if (!o.ok) return o; const f = own(FROM_PAGE, o.m.t) ? FROM_PAGE[o.m.t] : null; if (!f) return no('messaggio sconosciuto');
  const m = f(o.m); return m ? yes({ t: o.m.t, ...m }) : no(`messaggio non valido: ${o.m.t}`);
}

/** The rectangle of the land, in names, or null. */
export function cleanLand(v) {
  const l = obj(v), a = LIMITS.landSide; if (!l) return null; const w = int(l.w, 8, a), h = int(l.h, 8, a), x0 = int(l.x0, -a, 0), y0 = int(l.y0, -a, 0); return w && h && x0 !== null && y0 !== null && x0 + w > 0 && y0 + h > 0 ? { x0, y0, w, h } : null;
}
const numbers = v => Array.isArray(v), maybe = (v, ok) => v === undefined || ok(v), many = (o, ok) => !!obj(o) && Object.values(o).every(ok);
const isFrame = m => count(m.rev) !== null && count(m.day) !== null && maybe(m.L, l => many(l, numbers)) && maybe(m.a, Array.isArray) && maybe(m.c, Array.isArray) && maybe(m.r, Array.isArray) && maybe(m.S, s => !!obj(s)) && maybe(m.signs, Array.isArray) && maybe(m.e, l => Array.isArray(l) && l.every(q => Array.isArray(q) && typeof q[0] === 'string'));
const isAnswer = m => int(m.n, 1, 1e9) !== null && typeof m.ok === 'boolean' && (m.ok || typeof obj(m.error)?.message === 'string'), isYou = v => !!obj(v) && maybe(v.seats, Array.isArray);
const FROM_SERVER = {
  city: m => count(m.rev) !== null && !!cleanEpoch(m.epoch) && !!cleanLand(m.land) && int(m.sea, 0, 12) !== null && many(m.layers, v => numbers(v) || typeof v === 'string') && maybe(m.most, v => int(v, 256, LIMITS.landSide) !== null) && Array.isArray(m.buildings) && !!obj(m.state) && Array.isArray(m.signs) && maybe(m.you, isYou) && maybe(m.people, p => !!obj(p)),
  same: m => count(m.rev) !== null && !!cleanEpoch(m.epoch) && maybe(m.you, isYou),
  f: isFrame, land: m => isFrame(m) && !!cleanEpoch(m.epoch) && !!cleanLand(m.land),
  m: m => DATA_LAYERS.includes(m.layer) && (Array.isArray(m.d) || m.whole === true && typeof m.d === 'string'),
  done: isAnswer, answer: isAnswer, people: () => true, props: m => Array.isArray(m.list) && maybe(m.gone, Array.isArray) && maybe(m.over, Array.isArray), log: m => Array.isArray(m.list), load: m => Number.isFinite(m.pace),
};
/** A message of the server: { ok: true, m }, or { ok: false, why, unknown? }. unknown: a newer server says something this page does not know; it can be ignored. The inside of layers and records is checked by who applies them. */
export function fromServer(raw) {
  const o = unwrap(raw, Infinity); if (!o.ok) return o; if (!own(FROM_SERVER, o.m.t)) return { ...no('messaggio sconosciuto'), unknown: true };
  return FROM_SERVER[o.m.t](o.m) ? o : no(`messaggio non valido: ${o.m.t}`);
}

/** The small messages of the server, in the agreed shape. The large ones are made by CityStream (city-stream.js). result: what a command of the API layer returns, { ok, data } or { ok, error }. */
export const say = Object.freeze({
  same: (rev, epoch, you) => ({ t: 'same', rev, epoch, ...(you ? { you } : {}) }),
  done: (n, result, rev, undo) => ({ t: 'done', n, ...outcome(result), ...(rev === undefined ? {} : { rev }), ...(undo === undefined ? {} : { undo }) }),
  answer: (n, result) => ({ t: 'answer', n, ...outcome(result) }),
  people: (seats, here, clock, more) => ({ t: 'people', seats, here, clock, ...more }),
  props: (list, { gone, over, whole } = {}) => ({ t: 'props', list, ...(gone?.length ? { gone } : {}), ...(over?.length ? { over } : {}), ...(whole ? { whole: true } : {}) }),
  log: (list, whole) => ({ t: 'log', list, ...(whole ? { whole: true } : {}) }),
  load: pace => ({ t: 'load', pace }),
});
function outcome(r) {
  if (r?.ok) return { ok: true, ...(r.pending ? { pending: true } : {}), data: r.data ?? null }; const e = obj(r?.error) || {};
  return { ok: false, error: { code: typeof e.code === 'string' ? e.code : 'internal', message: typeof e.message === 'string' ? e.message : typeof r?.error === 'string' ? r.error : 'Qualcosa non ha funzionato.', ...(e.hint ? { hint: e.hint } : {}), ...(Number.isFinite(e.wait) ? { wait: e.wait } : {}), ...(Array.isArray(e.who) ? { who: e.who } : {}), ...(e.may_propose ? { may_propose: true } : {}) } };
}

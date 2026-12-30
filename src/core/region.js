// Where the simulation meets the region: real cities in the place of the invented neighbours. Pure and deterministic, like the rest of the core.
// Everything lives in state.region, which exists only in a city that has joined one; every hook of the simulation asks for it first and does nothing without it.
//
//   followRegion(game, city, view, pasts)  the one call of the server: view = what viewFor() of src/net/protocol.js gives, or null when the city lives in no gulf;
//                                   pasts = [{ id, entries }] of the gulfs it has left, whose last lines this save may not have read. Call it after every load and for every new view
//   attachRegion(game, view, city)  puts this game in the region as `city` (its id there)
//   applyRegionView(game, view)     the same for a game that is already in: neighbours, contracts, works, ledger
//   takeEntries(game, entries)      writes ledger lines in the books of the city, each once; returns the ids of the new ones
//   detachRegion(game)              back to the invented neighbours
//   snapshotOf(game)                the photograph of the city the others see; lastRead(game): how far these books have read
//   joinError(game)                 error code when this game cannot join a region, or null
//
// state.region = { v, id, city, sides: [N,E,S,W] of null or SIDE, works: [finished], aid: [{ crew, by, until }], books: { ledger id: { n, sum } }, stay: { since, months, earned }, gone? }
// stay: when it took its lot, the months closed since then and what they have left in the till, loans, works and gifts apart: the gulf lets it give no more than that. A new entry starts from zero.
// SIDE = { city, name, mayor, population, links: { road, rail, wire, pipe } of theirs towards us, free (jobs), idle (people), tourism, smoke, was: { name, population } of the invented one }
// After leaving, `gone` and `books` stay: a city that comes back, or that a crash has brought back to an older save, must know how far it had read, or the ledger would pay it twice.
import { neighboursOf, entriesOf, monthsLeft, cityOf, cleanText, cleanId, cleanEntry, isBook, SIDES, TRADE, WORKS, GOODS, CREWS, regionFx } from '../net/protocol.js';
import { florins } from './sim/util.js';
import { VOC, titleText } from './life/vocation-table.js'; // vita J: vocation

const LINKS = ['road', 'rail', 'wire', 'pipe'], AID_DAYS = 20, BOOKS = 64; // more than the gulfs a server can hold: a forgotten mark would be paid again
const CLEAN = /^pp_(hydro|wind|solar|tidal|geo|wave|deep)$/;
const obj = v => (v && typeof v === 'object' && !Array.isArray(v) ? v : null), whole = (v, a, b) => (Number.isFinite(v) ? Math.max(a, Math.min(b, Math.round(v))) : Math.max(a, 0));
const live = state => (state.region && !state.region.gone ? state.region : null);

// ------------------------------------------------------------------------------------------------ hooks of the simulation
/** The real city on a side (0 north, 1 east, 2 south, 3 west), or null. */
export const realSide = (state, s) => live(state)?.sides[s] || null;
/**
 * Jobs a commuter may find across that border. An invented town always has some. A real one gives half of those it leaves empty and the ordinary come and go of its
 * people; the farms and hamlets that were there before it count for half of what they did, so that nobody loses every commuter on the day a friend moves in.
 */
export function outletOf(state, s, cap) { const far = realSide(state, s); return Math.min(far ? Math.max(far.free * 0.5 + far.population * 0.015, far.was.population * 0.025) : state.neighbors[s].population * 0.05, cap); }
/** People without a job in the linked real cities who would come to work here: a quarter of them, two thousand at most. */
export function handsAcross(state) {
  let t = 0; if (live(state)) for (let s = 0; s < 4; s++) { const far = realSide(state, s), L = state.neighbors[s].links.trade; if (far && (L?.road || L?.rail)) t += Math.min(far.idle * 0.25, 2000); } return t;
}
/** Both cities must have arrived at the border. Called at the end of findLinks: links.own keeps what is ours alone, links.trade/wire/pipe become what works. */
export function meetLinks(sim) {
  const { state, linkTile } = sim;
  for (let s = 0; s < 4; s++) {
    const nb = state.neighbors[s], L = nb.links, far = realSide(state, s); if (!far) { if (L.own) delete L.own; continue; }
    L.own = { road: L.trade.road, rail: L.trade.rail, wire: !!L.wire, pipe: !!L.pipe };
    for (const k of ['road', 'rail']) if (!far.links[k]) { L.trade[k] = false; linkTile[k][s] = -1; }
    L.wire = L.own.wire && far.links.wire; L.pipe = L.own.pipe && far.links.pipe;
    for (const d of nb.deals) if (d.region) settleDeal(d, L);
  }
}
/** The way out our own city has for a contract with the old, invented neighbour: the province keeps those going until they end. */
export const wayOf = (L, kind) => { const o = L.own; return kind === 'waste' ? (o ? o.road || o.rail : L.trade.road || L.trade.rail) : (o || L)[kind === 'power' ? 'wire' : 'pipe']; };
const working = (L, kind) => (kind === 'waste' ? L.trade.road || L.trade.rail : kind === 'power' ? L.wire : L.pipe);
/** cut: nothing passes, for a missing link or for a failure of the other side; it is not our doing and nobody pays. */
function settleDeal(d, L) { const cut = !!d.theirs || !working(L, d.kind); if (cut) d.ok = false; else if (d.cut || d.dir === 'buy') d.ok = true; d.cut = cut; }
/** Effects of the region on this city, in the terms of FX_KEYS. Neighbours count very little: a busy resort next door brings 1.5% more visitors, a sooty one 1% more smoke. */
export function addRegionFx(state, out) {
  const r = live(state); if (!r) return; const fx = regionFx({ works: r.works.map(kind => ({ kind, finished: 1 })) }); for (const k in fx) out[k] = (out[k] || 0) + fx[k];
  for (let s = 0; s < 4; s++) { const far = r.sides[s]; if (!far) continue; const L = state.neighbors[s].links.trade; out.pollution += Math.min(0.01, far.smoke / 100 * 0.01); if (L?.road || L?.rail) out.tourism += Math.min(0.015, far.tourism / 4000 * 0.015); }
}
/** Crews lent by others (+) or away to help (-). */
export function crewsAway(state, crew) { const r = live(state); let t = 0; if (r) for (const a of r.aid) if (a.crew === crew && a.until > state.totalDays) t += a.by; return t; }

/** A month has been closed with this result. */
export function monthHere(state, net) { const r = live(state); if (r?.stay) { r.stay.months++; r.stay.earned = Math.round((r.stay.earned + net) * 100) / 100; } }

// ------------------------------------------------------------------------------------------------ following the region
export function joinError(game) { const s = game.state; return s.scenario || s.challenge ? 'scenario' : s.sandbox ? 'sandbox' : s.editor || s.over ? 'bad_op' : null; }
const news = (game, type, data, tone) => game.sim.report(type, data, tone);

export function attachRegion(game, view, city) {
  const no = joinError(game); if (no) return { ok: false, error: no }; const c = cityOf(view, city); if (!c) return { ok: false, error: 'no_city' };
  const s = game.state, old = s.region; if (live(s) && (old.id !== view.id || old.city !== city)) detachRegion(game);
  if (!live(s)) s.region = { v: 1, id: view.id, city, sides: [null, null, null, null], works: view.works.filter(w => w.finished).map(w => w.kind), aid: [], books: s.region?.books || {} };
  return applyRegionView(game, view);
}
/** Returns { ok, changed, ids }: ids are the ledger lines that were new. When the region no longer knows this city, the game goes back to its invented neighbours. */
export function applyRegionView(game, view) {
  const s = game.state, r = live(s); if (!r) return { ok: false, error: 'no_city', changed: false, ids: [] }; if (!obj(view) || view.id !== r.id) return { ok: false, error: 'bad_region', changed: false, ids: [] };
  const me = cityOf(view, r.city); if (!me) { detachRegion(game); return { ok: false, error: 'no_city', changed: true, ids: [] }; }
  if (r.stay?.since !== me.joined) r.stay = { since: me.joined, months: 0, earned: 0 }; const before = shape(s), around = neighboursOf(view, r.city);
  around.forEach((c, i) => { seat(game, r, i, c); });
  s.neighbors.forEach((nb, i) => deals(game, view, r, nb, around[i]));
  for (const w of view.works) if (w.finished && !r.works.includes(w.kind)) { r.works.push(w.kind); news(game, 'regionWork', { name: WORKS[w.kind].name, what: WORKS[w.kind].effect }, 'good'); game.toast?.(`Opera comune finita: ${WORKS[w.kind].name}.`, 'good'); }
  r.works = r.works.filter(k => view.works.some(w => w.kind === k && w.finished));
  game.sim.findLinks(); // settles the contracts too
  const changed = shape(s) !== before; if (changed) refresh(game);
  const ids = takeEntries(game, entriesOf(view, r.city)); if (changed || ids.length) game.emit('region', { changed, ids: ids.length }); return { ok: true, changed, ids };
}
/** What the server knows of this city and its gulf, brought into the game. True when something that must be saved has changed. */
export function followRegion(game, city, view, pasts = []) {
  const s = game.state, inside = live(s); let moved = false; if (view && !cityOf(view, city)) view = null;
  for (const past of pasts) if (unread(s, past.entries)) { // the save is older than the farewell: what was given or received in between is written first
    if (live(s)?.id !== past.id || s.region.city !== city) { if (live(s)) detachRegion(game); s.region = { v: 1, id: past.id, city, sides: [null, null, null, null], works: [], aid: [], books: s.region?.books || {} }; }
    moved = takeEntries(game, past.entries).length > 0; detachRegion(game);
  }
  if (view) { const r = attachRegion(game, view, city); return moved || !inside || r.changed || r.ids?.length > 0; }
  if (live(s)) { detachRegion(game); game.toast?.('La città non è più nel golfo: tornano i vicini di prima.', 'neutral'); moved = true; } return moved || !!inside;
}
/** What the networks depend on: the rest of a view changes nothing before the next month. */
const shape = s => JSON.stringify([s.region?.gone, s.region?.works, (s.region?.sides || []).map(q => q && [q.city, q.links]), s.neighbors.map(nb => nb.deals.map(d => [d.region, d.kind, d.dir, d.amount, d.cut]))]);
const refresh = game => { game.sim.dirtyUtilities = true; game.touchUtilities?.(); };

function seat(game, r, i, c) {
  const nb = game.state.neighbors[i], old = r.sides[i];
  if (!c) { if (old) { nb.name = old.was.name; nb.population = old.was.population; for (const d of nb.deals) delete d.town; r.sides[i] = null; forget(game, i); news(game, 'regionFar', { town: old.name, back: nb.name }, 'neutral'); } return; }
  const p = c.snap, links = p?.links[SIDES[(i + 2) % 4]], hired = p ? p.workforce * (1 - p.unemployment / 100) : 0;
  r.sides[i] = {
    city: c.id, name: c.name, mayor: c.mayor, population: p?.population ?? 0, links: Object.fromEntries(LINKS.map(k => [k, !!links?.[k]])), free: p ? Math.max(0, Math.round(p.jobs - hired)) : 0, idle: p ? Math.max(0, Math.round(p.workforce - hired)) : 0,
    tourism: p?.tourism ?? 0, smoke: p?.smoke ?? 0, was: old ? old.was : { name: nb.name, population: nb.population },
  };
  nb.name = c.name; nb.population = p?.population ?? 0;
  for (const d of nb.deals) if (!d.region) d.town = r.sides[i].was.name; // still with the old neighbour, until they end
  if (old?.city !== c.id) { forget(game, i); news(game, 'regionNear', { town: c.name, who: c.mayor }, 'good'); }
}
/** The links with whoever sits there now are news again, when they open. */
function forget(game, i) { if (game.linked?.[i]) for (const k of LINKS) game.linked[i][k] = false; }

function deals(game, view, r, nb, far) {
  const now = far ? view.contracts.filter(c => c.status === 'active' && ((c.seller === r.city && c.buyer === far.id) || (c.buyer === r.city && c.seller === far.id))) : [], town = d => d.town || nb.name;
  for (let i = nb.deals.length - 1; i >= 0; i--) { const d = nb.deals[i]; if (d.region && !now.some(c => c.id === d.region)) { nb.deals.splice(i, 1); news(game, 'regionDealEnd', { town: town(d), kind: d.kind }, 'neutral'); } }
  for (const c of now) {
    let d = nb.deals.find(q => q.region === c.id); const dir = c.seller === r.city ? 'sell' : 'buy';
    if (!d) { nb.deals.push(d = { kind: c.kind, dir, amount: c.amount, price: c.price, months: 0, ok: true, broken: 0, region: c.id, town: far.name, theirs: false, cut: false }); news(game, 'regionDeal', { town: far.name, kind: c.kind, months: c.months }, 'good'); }
    Object.assign(d, { kind: c.kind, dir, amount: c.amount, price: c.price, town: far.name, months: monthsLeft(c, r.city) }); const was = d.theirs; d.theirs = c.failing.includes(far.id);
    if (d.theirs && !was) news(game, 'regionLate', { town: far.name, kind: c.kind }, 'bad');
  }
}

export function detachRegion(game) {
  const s = game.state, r = live(s); if (!r) return { ok: false }; vacate(s); s.region = { v: 1, id: r.id, city: r.city, sides: [null, null, null, null], works: [], aid: [], books: r.books, gone: true };
  for (let i = 0; i < 4; i++) forget(game, i); refresh(game); game.emit('region', { changed: true, ids: 0 }); return { ok: true };
}
function vacate(s) { s.neighbors.forEach((nb, i) => { const old = s.region?.sides?.[i]; if (old?.was) { nb.name = old.was.name; nb.population = old.was.population; } nb.deals = nb.deals.filter(d => !d.region); for (const d of nb.deals) delete d.town; delete nb.links.own; }); }

// ------------------------------------------------------------------------------------------------ the ledger
/** Lines of this city only, in order, each ledger apart. */
function pages(state, entries) {
  const r = live(state), by = new Map(); if (!r || !Array.isArray(entries)) return by;
  for (const raw of entries) { const e = cleanEntry(raw); if (!e || e.city !== r.city || !e.book.startsWith(`${r.id}:`)) continue; if (!by.has(e.book)) by.set(e.book, []); by.get(e.book).push(e); }
  for (const list of by.values()) list.sort((a, b) => a.n - b.n); return by;
}
const mark = (state, book) => (Object.hasOwn(state.region.books, book) ? state.region.books[book] : { n: 0, sum: 0 });
const unread = (state, entries) => entries.some(e => e.n > (state.region?.books && Object.hasOwn(state.region.books, e.book) ? state.region.books[e.book].n : 0));
/** How far these books have read, { gulf: line }, so that the server knows it once the save that holds them is on the disk. */
export const lastRead = game => Object.fromEntries(Object.entries(game.state.region?.books || {}).map(([k, q]) => [k.slice(0, k.indexOf(':')), q.n]));
/**
 * The money of a line is its running total minus the total this save already knows, so a line seen twice is worth nothing, a gap is filled, and an old save collects
 * exactly what it had not collected yet. The mark and the funds are in the same save, so they can never disagree.
 */
export function takeEntries(game, entries) {
  const s = game.state, done = [];
  for (const [book, list] of pages(s, entries)) for (const e of list) {
    const at = mark(s, book); if (e.n <= at.n) continue; done.push(e.id);
    const money = e.sum - at.sum; delete s.region.books[book]; s.region.books[book] = { n: e.n, sum: e.sum }; const names = Object.keys(s.region.books); if (names.length > BOOKS) delete s.region.books[names[0]];
    enter(game, e, money);
  }
  return done;
}
function enter(game, e, money) {
  const s = game.state, town = e.name || 'il golfo', plain = money === e.amount && e.kind !== 'total';
  if (money > 0) game.sim.earn(plain && e.kind === 'penalty' ? 'deals' : 'grants', money); else if (money < 0) game.sim.charge(!plain ? 'admin' : { penalty: 'penalties', work: 'works' }[e.kind] || 'admin', -money);
  s.funds = Math.round(s.funds * 100) / 100;
  if (!plain) { if (money) game.toast?.(`Conguaglio con il golfo: ${florins(money)}.`, money > 0 ? 'good' : 'neutral'); return; }
  if (e.kind === 'gift' && e.side === 'in') { news(game, 'regionGift', { town, amount: florins(money), note: e.note ? `Sul biglietto: «${e.note}».` : 'Nessun biglietto.' }, 'good'); game.toast?.(`${town} ci manda ${florins(money)}.`, 'good'); }
  else if (e.kind === 'penalty') game.toast?.(e.side === 'in' ? `${town} paga una penale di ${florins(money)}.` : `Penale a ${town}: ${florins(-money)}.`, e.side === 'in' ? 'good' : 'bad');
  else if (e.kind === 'aid' && e.crew) lend(game, e, town);
}
/** A crew that arrives when the danger is over goes back at once: an old save must not collect a brigade from every line of the ledger. */
function lend(game, e, town) {
  const s = game.state, r = s.region, here = e.side === 'in'; r.aid = r.aid.filter(a => a.until > s.totalDays).slice(-11); if (here ? !s.disasters.length || r.aid.filter(a => a.crew === e.crew && a.by > 0).length > 2 : r.aid.some(a => a.crew === e.crew && a.by < 0)) return;
  r.aid.push({ crew: e.crew, by: here ? 1 : -1, until: s.totalDays + AID_DAYS }); if (here) { news(game, 'regionAid', { town, crew: { fire: 'pompieri', police: 'agenti', medic: 'medici' }[e.crew] }, 'good'); game.toast?.(`Arriva una squadra da ${town}.`, 'good'); }
}

// ------------------------------------------------------------------------------------------------ the photograph the others see
/** What the city is known for: { v, level, title? }, or null. */
function craftOf(s) { const v = s.vocation?.v; if (!v) return null; const k = VOC.filter(q => v[q]?.level).sort((a, b) => (v[b].title !== undefined) - (v[a].title !== undefined) || v[b].level - v[a].level || v[b].power - v[a].power)[0]; return k ? { v: k, level: v[k].level, ...(v[k].title !== undefined ? { title: titleText(k, v[k].called) } : {}) } : null; }
export function snapshotOf(game) {
  const s = game.state, sold = kind => s.neighbors.reduce((t, nb) => t + nb.deals.reduce((a, d) => a + (d.kind === kind && d.dir === 'sell' && !d.region ? d.amount : 0), 0), 0); // promised to the invented neighbours: not ours to give
  const links = {}, failing = []; let clean = 0, all = 0; const R = Math.round;
  s.neighbors.forEach((nb, i) => {
    const L = nb.links, o = L.own || L; links[SIDES[i]] = { road: !!L.road, rail: !!L.rail, wire: !!o.wire, pipe: !!o.pipe };
    for (const d of nb.deals) if (d.region && (!wayOf(L, d.kind) || (d.dir === 'sell' && !d.cut && !d.ok))) failing.push(d.region);
  });
  for (const b of game.world.buildings.values()) if (b.type.startsWith('pp_') && b.output > 0) { all += b.output; if (CLEAN.test(b.type)) clean += b.output; }
  const cap = k => Math.max(0, R(game.disasters?.capacity(k) || 0));
  const craft = craftOf(s); return {
    name: s.name, mayor: s.mayor, year: s.year, month: s.month, age: Math.floor(s.totalDays / 30), population: R(s.population), approval: R(s.approval), funds: null,
    jobs: R((s.jobs.C || 0) + (s.jobs.I || 0) + (s.jobs.S || 0)), workforce: R(s.workforce || 0), unemployment: R(s.unemployment * 10) / 10,
    power: { supply: R(Math.max(0, s.power.supply - sold('power'))), demand: R(s.power.demand) }, water: { supply: R(Math.max(0, s.water.supply - sold('water'))), demand: R(s.water.demand) }, waste: { capacity: R(Math.max(0, s.waste.capacity - sold('waste'))), produced: R(s.waste.produced) },
    links, tourism: R(s.tourism), smoke: R(s.averages.pollution || 0), evShare: R((s.modern?.evShare || 0) * 1000) / 10, renewable: all > 0 ? R(clean / all * 1000) / 10 : 0,
    crews: Object.fromEntries(CREWS.map(k => [k, cap(k)])), emergency: s.disasters[0]?.type ?? null, failing, over: !!s.over, ...(craft ? { craft } : {}),
    stay: { months: live(s)?.stay?.months ?? 0, earned: Math.floor(live(s)?.stay?.earned ?? 0) }, // for the gulf alone: src/net/protocol.js keeps it from the others
  };
}

// ------------------------------------------------------------------------------------------------ saves
/** state.region of a save, cleaned in place; removed when it makes no sense. Must run before the neighbours are checked. True when the names of the neighbours can be kept. */
export function cleanRegionState(s) {
  const raw = s.region; if (raw === undefined) return !s.neighbors.some(nb => obj(nb) && nb.links?.own);
  const r = obj(raw); if (!r || !cleanId(r.id) || !cleanId(r.city) || !Array.isArray(r.sides) || s.scenario || s.challenge) { delete s.region; return false; }
  const books = {}; for (const [k, q] of Object.entries(obj(r.books) || {}).slice(-BOOKS)) if (isBook(k) && obj(q) && Number.isSafeInteger(q.n) && q.n >= 0 && Number.isSafeInteger(q.sum)) books[k] = { n: q.n, sum: q.sum };
  const out = { v: 1, id: r.id, city: r.city, sides: [null, null, null, null], works: [], aid: [], books };
  if (r.gone) { s.region = { ...out, gone: true }; return true; }
  const stay = obj(r.stay); if (stay && Number.isSafeInteger(stay.since) && Number.isSafeInteger(stay.months) && stay.months >= 0 && Number.isFinite(stay.earned)) out.stay = { since: stay.since, months: stay.months, earned: stay.earned };
  for (let i = 0; i < 4; i++) {
    const q = obj(r.sides[i]), was = obj(q?.was); if (!q) continue; if (!cleanId(q.city) || !was || !cleanText(was.name)) { s.region = { ...out, gone: true }; return false; }
    out.sides[i] = { city: q.city, name: cleanText(q.name) || 'Senza nome', mayor: cleanText(q.mayor) || 'Sindaco', population: whole(q.population, 0, 1e9), links: Object.fromEntries(LINKS.map(k => [k, obj(q.links)?.[k] === true])), free: whole(q.free, 0, 1e8), idle: whole(q.idle, 0, 1e8), tourism: whole(q.tourism, 0, 1e8), smoke: whole(q.smoke, 0, 255), was: { name: cleanText(was.name), population: whole(was.population, 0, 1e9) } };
  }
  out.works = Array.isArray(r.works) ? [...new Set(r.works.filter(k => typeof k === 'string' && Object.hasOwn(WORKS, k)))] : [];
  out.aid = (Array.isArray(r.aid) ? r.aid : []).filter(a => obj(a) && CREWS.includes(a.crew) && (a.by === 1 || a.by === -1) && Number.isInteger(a.until) && a.until >= 0 && a.until <= s.totalDays + AID_DAYS).slice(-12).map(({ crew, by, until }) => ({ crew, by, until }));
  s.region = out; return true;
}
/** A contract of the list of a neighbour, after the usual checks: those of the region need a region and a real city on that side. */
export function cleanDeal(state, side, d) {
  if (d.region === undefined) { delete d.theirs; delete d.cut; if ('town' in d && !(realSide(state, side) && (d.town = cleanText(d.town)))) delete d.town; return true; }
  if (!realSide(state, side) || typeof d.region !== 'string' || !/^c\d{1,12}$/.test(d.region) || !GOODS.includes(d.kind) || !(d.price >= 0 && d.price <= d.amount * TRADE[d.kind].top + 1)) return false;
  d.theirs = d.theirs === true; d.cut = d.cut === true; d.ok = d.ok === true; d.months = whole(d.months, 0, 240); d.town = cleanText(d.town) || state.neighbors[side].name; return true;
}

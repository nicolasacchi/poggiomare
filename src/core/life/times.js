// F - I tempi che cambiano (docs/vita/F-tempi.md). Seasons of the economy, dear years, great blows and how ready the city is for them. State in state.times.
// What every hook may do and when it is called: docs/VITA2.md, 3. The constants and the pure formulas are in times-table.js.
// Chance: only its own generator, kept in the slot. The dice of the city are never touched, so with this system on the weather and the disasters of the seed stay those.
// `next`, `nextGuests` and `rng` are dark: they never leave the server, and nothing here tells them.
import { INDUSTRY_SECTORS } from '../constants.js';
import { SECTOR_NAMES } from '../sim/state.js';
import { defOf, capacityOf } from '../sim/shared.js';
import { SimRng, hashSeed, clamp, clamp01, curve, fmt } from '../sim/util.js';
import { hash2 } from '../rng.js';
import * as desk from './desk.js';
import * as wear from './wear.js';
import { nearBy } from './wear.js';
import { onDrought } from './country-land.js';
import { T, PHASE, NEXT, PHASE_NAME, HARD, SENSE, ILLS, MEASURE, RATION, PLOUGH, BLOW_NAME, shockOf, pos, neg, snowDays, guardPrice, ground, sickMonth, sickOver, outlook, dry } from './times-table.js';

export const ready = true;
export const commands = {
  times: { dept: 'all' }, set_protection: { dept: 'servizi' },
};
const YEAR = 360, MONTH = 30, gapOf = state => (HARD[state.difficulty] || HARD.normal).gap;
/** The slot of a city in which the system is switched on: at the founding, when the town is already lived in, or later. */
export function begin(game, { later = false } = {}) {
  const s = game.state, t = s.totalDays, dice = new SimRng(hashSeed(`${s.seed}:tempi${later ? t : ''}`)), slot = { ready: 40, phase: 'up', until: t + 3 * YEAR, level: 0, deep: .7, dear: 0, prep: 0, next: t + Math.round((later ? 3 : T.blowYears) * YEAR + dice.next() * YEAR), nextGuests: t + Math.round(YEAR * dice.range(6, 10)), lastShut: t }; slot.rng = dice.s; return slot;
}
/** What switching off leaves behind and has to be put right, before the slot goes. */
export function end(game) { const b = game.state.times?.blow; if (b?.kind === 'snow') game.touchUtilities(); }
/** What goes when it is switched off, in Italian, one sentence each: for who is about to do it. */
export function leaving(game) { const s = game.state.times, l = ['Gli affari tornano sempre uguali, e la preparazione raccolta dalla protezione civile si perde.']; if (s?.blow) l.push(`L’emergenza in corso (${BLOW_NAME[s.blow.kind]?.toLowerCase() || 'in corso'}) finisce subito.`); if (s?.guests) l.push(`Le ${fmt(s.guests.left)} persone che aspettano una casa proseguono altrove.`); return l; }

// ------------------------------------------------------------------------------------------------ what the others may ask, neutral without the slot. They read slots and constants, nothing else
/** 'up' recovery, 'boom', 'slow' slowdown, 'down' recession. */
export const season = sim => sim.state.times?.phase ?? 'up';
/** 0 an ordinary year .. 1 the worst drought: wells, fields, woods. */
export const dryness = sim => (sim.state.times ? dry(sim.state.times) : 0);
/** The blow of now { kind, from, ... } or null. */
export const blow = sim => sim.state.times?.blow ?? null;
/** How hard the season is on a trade, 0..1: 'R' work in general, 'C' shops, or one of the industries. */
export const strain = (sim, trade) => { const s = sim.state.times; return s ? clamp01(neg(s, trade === 'C') * (trade === 'R' ? .7 : trade === 'C' ? .8 : (SENSE[trade] ?? 1) / 1.3)) : 0; };

// ------------------------------------------------------------------------------------------------ small things
const past = (slot, kind, day, figure, at) => { slot.past = [...(slot.past || []).slice(-39), { kind, day, ...(figure === undefined ? {} : { figure: Math.round(figure) }), ...(at ? { at: { x: at.x, y: at.y } } : {}) }]; };
/** Is it hurting now, or only announced? */
const struck = (state, b = state.times?.blow) => !!b && (b.kind === 'snow' || b.kind === 'drought' || b.kind === 'epidemic' ? b.m > 0 : state.totalDays >= b.from);
/** Homes that could take somebody in: [building, free places]. */
export function freeHomes(world) { const out = []; let n = 0; for (const b of world.buildings.values()) { const d = defOf(b.type); if (d?.sector !== 'R' || b.abandoned) continue; const q = Math.floor(capacityOf(b, d) - (b.people || 0)); if (q >= 1) { out.push([b, q]); n += q; } } return { list: out, n }; }
/** How ready the city can get, and why: { most, hall, homes, reach }. */
export function ceiling(game) {
  const { world: w, state } = game; let halls = 0; const near = []; for (const b of w.buildings.values()) if (!b.abandoned && b.powered !== false) { if (b.type === 'f_hall') halls++; else if (b.type === 'f_shelter') near.push(b); } let inside = 0; const r = defOf('f_shelter')?.radius || 12;
  if (near.length) for (const b of w.buildings.values()) if (b.people > 0 && defOf(b.type)?.sector === 'R' && near.some(q => (q.x + .5 - b.x) ** 2 + (q.y + .5 - b.y) ** 2 <= r * r)) inside += b.people; const reach = clamp01(inside / Math.max(1, state.population)); return { most: Math.min(100, Math.round(T.bare + T.hall * (halls ? 1 + .5 * Math.min(1, halls - 1) : 0) + T.shelters * Math.min(1, reach / .6))), halls, homes: near.length, reach };
}
const goal = (sim, slot, most) => (desk.lean(sim) ? 0 : Math.min(slot.ready, most));

// ------------------------------------------------------------------------------------------------ the month
export function* month(sim) {
  const { state, game } = sim, slot = state.times, t = state.totalDays, dice = new SimRng(slot.rng ?? hashSeed(`${state.seed}:tempi:${t}`)), H = HARD[state.difficulty] || HARD.normal; slot.lastShut ??= t; slot.next ??= t + 3 * YEAR; slot.nextGuests ??= t + 3 * YEAR; slot.until ??= t + YEAR; slot.phase ??= 'up';
  // --- civil protection: it grows slowly and fades slowly
  const { most } = ceiling(game), to = goal(sim, slot, most); yield; slot.prep = clamp((slot.prep || 0) + clamp(to - (slot.prep || 0), -T.fallOff, T.rise), 0, 100); if (state.month === 3 && slot.ready >= 30 && !desk.lean(sim)) slot.prep = Math.min(Math.max(most, slot.prep), slot.prep + T.drill);
  slot.prep = Math.round(slot.prep * 100) / 100;
  // --- the season of business
  if (t >= slot.until) turnPhase(sim, slot, dice, H); const aim = slot.phase === 'down' ? -(state.population < T.felt ? .15 : slot.deep ?? .7) : PHASE[slot.phase][2]; slot.level = clamp(Math.round(((slot.level || 0) + (aim - (slot.level || 0)) * T.pull) * 1e4) / 1e4, -1.25, 1);
  const p = pos(slot), q = neg(slot); slot.dear = clamp(Math.round(((slot.dear || 0) * .955 + .0022 * p * shockOf(state.year) - .0011 * q + (dice.next() - .5) * .0012) * 1e5) / 1e5, 0, .09); if (slot.phase !== 'down') delete slot.prop;
  yield; employer(sim, slot, dice, H); yield; arrivals(sim, slot, dice, H); if (slot.retrain && t >= slot.retrain.until) delete slot.retrain;
  if (slot.blow) blowMonth(sim, slot, dice); else if (t >= slot.next && mayStrike(sim)) strike(sim, slot, dice, H); slot.rng = dice.s; game.emit('life', { of: 'times' });
}
function turnPhase(sim, slot, dice, H) {
  const { state } = sim, t = state.totalDays, was = slot.phase, [a, b] = PHASE[slot.phase = NEXT[was]]; slot.until = t + MONTH * (a + dice.int(b - a + 1)); const big = state.population >= T.felt;
  if (slot.phase === 'down') { const top = Math.max(...INDUSTRY_SECTORS.map(k => state.industries[k]?.size || 0)) / Math.max(1, state.jobs.I); slot.deep = Math.round(100 * clamp((.45 + .55 * dice.next()) * H.deep * (.85 + .4 * clamp01(top)), .3, 1.25)) / 100; }
  if (!big) return; past(slot, slot.phase, t); const first = INDUSTRY_SECTORS.filter(k => state.industries[k]?.size > 0).sort((x, y) => SENSE[y] * state.industries[y].size - SENSE[x] * state.industries[x].size)[0];
  desk.news(sim, { up: 'timesUp', boom: 'timesBoom', slow: 'timesSlow', down: 'timesDown' }[slot.phase], { who: first ? SECTOR_NAMES[first].toLowerCase() : 'le botteghe' }, slot.phase === 'down' || slot.phase === 'slow' ? 'bad' : 'good'); if (slot.phase === 'down') desk.put(sim, { kind: 'lean' });
}
// ---- a large employer
function employer(sim, slot, dice, H) {
  const { state, world: w, game } = sim, t = state.totalDays, S = slot.shut;
  if (S) {
    const b = w.buildings.get(S.id); if (!b || b.abandoned || !(b.people > 0)) { delete slot.shut; slot.lastShut = t; return; } const at = { x: b.x, y: b.y }, data = { name: defOf(b.type).name, place: nearBy(w, b.x, b.y), ...at };
    if (S.choice === 'aiuta' || (state.industries[b.sector]?.demand ?? 1) > T.back && S.choice !== 'corsi') { delete slot.shut; slot.lastShut = t; if (S.choice !== 'aiuta') desk.news(sim, 'timesStays', data, 'good'); return; }
    if (t < S.day) return; const n = Math.round(b.people); delete slot.shut; slot.lastShut = t; if (S.choice === 'corsi') slot.retrain = { until: t + 540, n }; b.people = 0; b.empty = 0; game.changeBuilding(b, { abandoned: true }); desk.thank(sim, S.choice === 'corsi' ? -2 : -5); past(slot, 'closing', t, n, at); desk.news(sim, 'timesClosed', { ...data, n: fmt(n) }, 'bad'); return;
  }
  if (state.population < 1500 || t - slot.lastShut < T.shutRest * YEAR * H.gap) return; const chance = dice.next(); if (!desk.free(sim)) return; let best = null, v = 0;
  for (const b of w.buildings.values()) { const d = defOf(b.type); if (d?.sector !== 'I' || b.abandoned || !(b.people >= T.jobs) || b.people > Math.max(T.small, T.share * (state.jobs.I || 0))) continue; const k = b.people * (1.5 - (state.industries[b.sector]?.demand ?? 1)); if (k > v) { v = k; best = b; } }
  if (!best || chance >= (slot.level < -.2 ? .07 : 0) + ((state.industries[best.sector]?.demand ?? 1) < .6 ? .02 : 0)) return; const n = Math.round(best.people);
  slot.shut = { id: best.id, day: t + T.notice }; if (!desk.put(sim, { kind: 'closing', at: { x: best.x, y: best.y }, data: { id: best.id, n } })) { delete slot.shut; return; } desk.news(sim, 'timesClosing', { name: defOf(best.type).name, place: nearBy(w, best.x, best.y), n: fmt(n), x: best.x, y: best.y }, 'bad');
}
// ---- who comes from outside
function arrivals(sim, slot, dice, H) {
  const { state, world: w } = sim, t = state.totalDays, G = slot.guests;
  if (G) {
    const { list, n } = freeHomes(w), go = Math.min(G.left, Math.ceil(n * .1), Math.max(1, Math.ceil(G.came * (G.choice === 'apri' ? .2 : .16)))); let left = Math.min(go, n);
    if (left > 0) { const turn = list.sort((a, b) => hash2(a[0].id, t) - hash2(b[0].id, t) || a[0].id - b[0].id); for (let round = 0; left > 0 && round < 4; round++) for (const q of turn) { if (left <= 0) break; const k = Math.min(q[1], left, Math.max(1, Math.ceil(go / turn.length))); if (k <= 0) continue; q[0].people = (q[0].people || 0) + k; q[1] -= k; left -= k; } G.left -= Math.min(go, n) - left; }
    if (G.left <= 0 || t >= G.until) { const housed = G.came - Math.max(0, G.left); past(slot, 'arrivals', t, housed); desk.news(sim, 'timesArrived', { n: fmt(housed), came: fmt(G.came), left: fmt(G.left) }, housed >= G.came * .6 ? 'good' : 'neutral'); if (G.choice === 'apri' && housed >= G.came * .8) desk.thank(sim, 4); else if (housed >= G.came * .8) desk.thank(sim, 1.5); delete slot.guests; } return;
  }
  if (t < slot.nextGuests || slot.blow || state.population < T.guestsFrom || !desk.free(sim)) return; const n = Math.round(clamp(state.population * dice.range(...T.part), 40, 2500)); if (!desk.put(sim, { kind: 'arrivals', data: { n, why: dice.int(4) } })) return; slot.nextGuests = t + Math.round(YEAR * dice.range(...T.guests) * H.gap);
}
// ---- the great blows
function mayStrike(sim) { const { state } = sim; return state.population >= T.blowFrom && state.settings?.disasters !== false && !state.disasters.length && !state.commissioner && desk.calm(sim) && !(state.times.last > state.totalDays - T.quiet); }
/** Woods near homes: a tile with twenty-five of wood around it and somebody within twelve. The one with most homes near. */
function driestWood(sim) {
  const { world: w, n, area: A } = sim, wood = new Map(); let all = 0, trees = 0; for (let y = A.y0; y < A.y1; y++) for (let x = A.x0; x < A.x1; x++) { all++; if (!w.trees[y * n + x] || w.water[y * n + x]) continue; trees++; const k = `${(x - w.ox) >> 3}_${(y - w.oy) >> 3}`, q = wood.get(k); if (q) { q.n++; if (w.trees[y * n + x] > w.trees[q.i]) q.i = y * n + x; } else wood.set(k, { n: 1, i: y * n + x, h: 0 }); }
  if (trees < all * .05) return null; for (const b of w.buildings.values()) if (b.people > 0 && defOf(b.type)?.sector === 'R') { const X = (b.x - w.ox) >> 3, Y = (b.y - w.oy) >> 3; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const q = wood.get(`${X + i}_${Y + j}`); if (q) q.h += b.people; } }
  let best = null; for (const q of wood.values()) if (q.n >= 25 && q.h > 0 && (!best || q.h > best.h || q.h === best.h && q.i < best.i)) best = q; return best && { x: best.i % n, y: (best.i / n) | 0, edge: Math.round(best.n * 1.6) };
}
function strike(sim, slot, dice, H) {
  const { state } = sim, t = state.totalDays, A = state.averages, M = state.month, S = state.weather.season, wood = S === 'summer' ? driestWood(sim) : null, prep = slot.prep / 100, bag = { epidemic: 1.2 - .5 * clamp01(A.health / 120) + .4 * clamp01((A.density || 0) / 120), drought: S === 'spring' ? 1.1 * curve([[1900, .6], [2000, .9], [2060, 1.6]], state.year) : 0, snow: M === 11 || M < 2 ? .8 * curve([[1900, 1.2], [2000, .8], [2060, .35]], state.year) : 0, woods: wood ? 1.3 : 0 };
  if (slot.prev && bag[slot.prev]) bag[slot.prev] *= .25; let r = dice.next() * (bag.epidemic + bag.drought + bag.snow + bag.woods), kind = 'epidemic'; for (const k of Object.keys(bag)) if ((r -= bag[k]) <= 0 && bag[k] > 0) { kind = k; break; }
  const warn = Math.round({ epidemic: 20, drought: 60, snow: 3, woods: 15 }[kind] * (1 + clamp01((prep - .3) / .5))), b = slot.blow = { kind, from: t + warn, m: 0 }; slot.prev = kind; slot.next = t + Math.round(YEAR * dice.range(...T.blowGap) * H.gap);
  if (kind === 'epidemic') {
    const dirty = clamp01((state.water.shortage || 0) * 2 + (1 - clamp01(sim.treatment || 0)) * .5), L = Object.entries(ILLS).filter(([, v]) => state.year >= v.from && state.year <= v.to).map(([id, v]) => [id, v.w * (id === 'pozzi' ? dirty : id === 'nuovo' ? clamp01((state.year - 1955) / 60) : 1) * (t - (slot.immune?.[id] ?? -1e6) < 10 * YEAR ? .15 : 1)]); let k = dice.next() * L.reduce((a, q) => a + q[1], 0); b.ill = L[0][0]; for (const [id, v] of L) if ((k -= v) <= 0) { b.ill = id; break; }
    Object.assign(b, { S: 1 - dice.range(.03, .2), I: .0006, V: 0, dead: 0, peak: 0, len: 0, cm: 0 }); desk.news(sim, 'timesRumour', { ill: ILLS[b.ill].name }, 'bad');
  } else if (kind === 'drought') { b.len = 5 + dice.int(6); desk.news(sim, 'timesDry', {}, 'bad'); }
  else if (kind === 'snow') { b.cm = 25 + dice.int(66); b.len = snowDays(b.cm, slot.prep); desk.put(sim, { kind: 'snow', data: { cost: snowPrice(b.cm, state.population) } }); desk.news(sim, 'timesSnow', { days: warn }, 'bad'); }
  else { b.at = { x: wood.x, y: wood.y }; b.len = wood.edge; b.cm = Math.round(dice.next() * 1000); desk.put(sim, { kind: 'woods', at: { ...b.at }, data: { cost: Math.max(20, Math.round(wood.edge * .6)) } }); desk.news(sim, 'timesWoods', { place: nearBy(sim.world, wood.x, wood.y), ...b.at }, 'bad'); }
}
const snowPrice = (cm, people) => Math.max(1, Math.round(cm * (2 + people * .0005) * 1.2));
/** The end of a blow. A city that was ready is thanked for it: this is where preparation pays back, besides what did not happen. */
function over(sim, slot, figure, news, data = {}, tone = 'neutral') {
  const { state } = sim, t = state.totalDays, b = slot.blow; delete slot.blow; slot.last = t; slot.next = Math.max(slot.next || 0, t + T.blowRest); past(slot, b.kind, t, figure, b.at); const calm = clamp01((slot.prep - 40) / 45), given = calm ? desk.thank(sim, 6 * calm) : 0; if (news) desk.news(sim, news, { ...data, ready: slot.prep >= 55 ? 'La protezione civile era pronta, e si è visto.' : slot.prep < 20 ? 'La protezione civile è arrivata tardi.' : 'La protezione civile ha fatto quello che poteva.' }, given ? 'good' : tone);
}
function blowMonth(sim, slot, dice) {
  const { state } = sim, t = state.totalDays, b = slot.blow; if (t < b.from) return;
  if (b.kind === 'epidemic') { if (b.act === undefined && b.I > .002) desk.put(sim, { kind: 'epidemic' }); if (sickOver(b, b.m)) { slot.immune = { ...slot.immune, [b.ill]: t }; over(sim, slot, b.dead, 'timesIllOver', { ill: ILLS[b.ill]?.name || 'L’epidemia', months: b.m, dead: b.dead ? `${fmt(b.dead)} ${b.dead === 1 ? 'persona non ce l’ha fatta' : 'persone non ce l’hanno fatta'}.` : 'Nessuno ha perso la vita.' }); } }
  else if (b.kind === 'drought') { b.m++; b.peak = Math.max(b.peak || 0, Math.round(100 * (state.water.shortage || 0))); if (b.m > b.len) over(sim, slot, b.peak, 'timesDryOver', { months: b.len, how: b.peak > 3 ? `Nei giorni peggiori mancava il ${b.peak}% dell’acqua.` : 'La riserva ha retto: nessuno è rimasto a secco.' }); else if (b.m === 1 && thirst(sim) > .03) desk.put(sim, { kind: 'drought' }); }
  else if (b.kind === 'woods') { if (b.m > 0 && !state.disasters.length) over(sim, slot, 1, null); }
  else if (b.kind === 'bridge') { if (t > b.from + 60) over(sim, slot, undefined, null); }
  else if (b.kind !== 'snow' || t > b.from + 60) { delete slot.blow; slot.last = t; }
}
/** Part of the water that would be missing at the worst of a drought. */
const thirst = sim => { const w = sim.state.water, need = (w.demand || 0) * 1.16, give = (w.supply || 0) * .82 + (w.stored || 0) / 120; return need > 0 ? clamp01(1 - give / need) : 0; };
/** The month of an illness, done where people are counted: who dies is taken from the ages and from the homes, and told, to the unit. */
export function losses(sim) {
  const { state } = sim, slot = state.times, b = slot.blow; if (b?.kind !== 'epidemic' || state.totalDays < b.from || !(state.population > 0)) return null; const G = ground(sim, slot), q = { S: b.S ?? .9, I: b.I ?? .0006, V: b.V ?? 0, peak: b.peak ?? 0, closed: b.len ?? 0 }; b.m = (b.m || 0) + 1; const r = sickMonth(b.ill, q, G, b.act ?? 'niente', b.m);
  b.S = q.S; b.I = q.I; b.V = q.V; b.peak = q.peak; b.len = q.closed; b.cm = Math.max(b.cm || 0, Math.round(100 * r.full)); const n = Math.floor(r.dead * G.N + new SimRng(hashSeed(`${state.seed}:${b.ill}:${state.totalDays}`)).next()); if (b.m === 1) desk.news(sim, 'timesIll', { ill: ILLS[b.ill]?.name || 'Una febbre' }, 'bad'); if (!(n > 0)) return null; b.dead = (b.dead || 0) + n;
  return { n, weights: Array.from({ length: 20 }, (_, a) => (b.ill === 'bambini' && a < 3 ? 1 : 0) + .04 + (a < 1 ? .1 : 0) + (a >= 10 ? .12 * (a - 9) : 0)) };
}

// ------------------------------------------------------------------------------------------------ the day
/** After the weather of the day. true when something `effects` reads has changed. */
export function rain(sim) {
  const { state } = sim, slot = state.times, b = slot.blow, t = state.totalDays, sky = state.weather; if (!b) return false;
  if (b.kind === 'drought' && t >= b.from) { const x = clamp01((t - b.from) / (MONTH * Math.max(1, b.len))); sky.wetness = Math.min(sky.wetness, .48 - .34 * Math.sin(Math.PI * x)); return false; }
  if (b.kind === 'snow') {
    if (t < b.from) return false; const days = snowDays(b.cm, slot.prep, b.act); if (t < b.from + days) { if (sky.type !== 'snow') { sky.type = 'snow'; sky.label = 'Neve'; sky.rain = .4; } sky.temp = Math.min(sky.temp, -1); }
    if (!b.m) { b.m = 1; sim.traffic.feel(); return true; } if (t >= b.from + days) { const plain = snowDays(b.cm, 0, b.act); over(sim, slot, days, 'timesSnowOver', { cm: b.cm, days: days === 1 ? 'un giorno' : `${days} giorni`, spared: plain > days ? ` Senza preparazione sarebbero stati ${plain}.` : '' }); sim.traffic.feel(); return true; } return false;
  }
  if (b.kind === 'woods' && !b.m && t >= b.from) {
    b.m = 1; const odds = { fasce: .25, divieto: .5 }[b.act] ?? .9, on = (b.cm ?? 0) / 1000 < odds * (1 - .3 * slot.prep / 100), w = sim.world, i = b.at ? b.at.y * w.size + b.at.x : -1; if (on && i >= 0 && w.trees[i] && !w.hazard[i] && !state.disasters.length && sim.game.disasters.trigger('fire', b.at.x, b.at.y).ok) return true;
    over(sim, slot, 0, 'timesWoodsSpared', { how: { fasce: 'Le fasce pulite e i volontari hanno tenuto lontano il fuoco.', divieto: 'Il divieto ha funzionato: nessuno ha acceso niente.' }[b.act] || 'Questa volta è andata bene.' }); return true;
  }
  return false;
}
/** No great disaster of the game beside a blow, nor in the six months after; and of the others six in ten, so that with these the city does not have more trouble than before. */
export function quiet(sim) { const { state } = sim, s = state.times, t = state.totalDays; return !!s.blow || s.last !== undefined && t - s.last < T.quiet || new SimRng(hashSeed(`${state.seed}:quiete:${t}`)).next() > .6; }
/** E: a bridge has fallen. It counts as a great blow, and asks what to do of the way that is lost. data: what wear.js needs to lay it again. */
export function bridgeFell(sim, at, data) { const s = sim.state.times, t = sim.state.totalDays; if (!s) return; if (!s.blow) { s.blow = { kind: 'bridge', from: t, m: 1, at: { x: at.x, y: at.y } }; s.prev = 'bridge'; } s.last = t; s.next = Math.max(s.next || 0, t + T.blowRest); past(s, 'bridge', t, data.cost, at); desk.put(sim, { kind: 'bridge_down', at: { x: at.x, y: at.y }, data }); }

// ------------------------------------------------------------------------------------------------ the questions
const WHENCE = ['Una valle dell’interno si svuota', 'Ha chiuso una miniera lontana', 'Una piena ha preso un paese', 'Un raccolto perduto ha svuotato tre villaggi'], live = sim => sim.state.times?.blow, many = (n, one, more) => (n === 1 ? `1 ${one}` : `${fmt(n)} ${more}`);
export const kinds = {
  lean: {
    valid: sim => sim.state.times?.phase === 'down' && !sim.state.times.prop,
    card(game) { const s = game.state, slot = s.times, year = Math.max(1, Math.round((game.sim.lastIncome || 0) * .03)); return { title: 'Tempi magri', text: `Gli affari vanno male${slot.deep > .85 ? ', e questa volta si sente' : ''}. Di solito passa in un anno o due: intanto si perde lavoro e i negozi incassano meno.`, def: 'duro', choices: [
      { id: 'duro', label: 'Tieni duro', price: 0, then: 'Non costa nulla. La crisi fa il suo corso.' }, { id: 'cantieri', label: 'Cantieri pubblici', price: 0, yearly: year, then: 'Chi resta senza posto lavora per il comune: la crisi morde un terzo in meno, e i lavori alle strade finiscono prima. Si paga finché dura.' },
      { id: 'sconto', label: 'Sconto alle botteghe', price: 0, yearly: Math.max(1, Math.round((game.sim.proj?.income?.taxC || 0) * .1)), then: 'Le botteghe pagano un decimo di tasse in meno e chiudono meno. Le fabbriche non se ne accorgono.' }] }; },
    answer(sim, m, c) { const s = sim.state.times; if (c === 'cantieri') s.prop = 'works'; else if (c === 'sconto') s.prop = 'relief'; },
  },
  closing: {
    needs: ['at', 'id', 'n'], valid: (sim, m) => { const S = sim.state.times?.shut, b = sim.world.buildings.get(m.data.id); return !!S && S.id === m.data.id && S.choice === undefined && !!b && !b.abandoned; },
    card(game, m) { const b = game.world.buildings.get(m.data.id), n = Math.round(b.people || m.data.n), days = Math.max(1, Math.round((game.state.times.shut.day - game.state.totalDays) / 30)); return { title: `Una fabbrica vuole chiudere in ${nearBy(game.world, b.x, b.y)}`, text: `${defOf(b.type).name}: ${many(n, 'posto', 'posti')} di lavoro. Senza un accordo chiude fra ${days === 1 ? 'un mese' : `${days} mesi`}.`, def: 'lascia', choices: [
      { id: 'lascia', label: 'Lasciala andare', price: 0, then: 'Chiude. Restano un edificio vuoto e un po’ di malumore: prima o poi qualcuno lo riapre.' }, { id: 'corsi', label: 'Corsi per chi resta senza posto', price: Math.max(1, Math.round(n * .7)), then: 'Chiude, ma per diciotto mesi botteghe e fabbriche assumono più volentieri.' },
      { id: 'aiuta', label: 'Aiutala a restare', price: Math.max(1, Math.round(n * 1.6)), then: `Resta. Per almeno ${Math.round(T.shutRest * gapOf(game.state))} anni nessun’altra grande fabbrica se ne va.` }] }; },
    answer(sim, m, c) { const S = sim.state.times.shut; if (S) S.choice = c; if (c === 'aiuta') { desk.thank(sim, 3); sim.state.times.lastShut = sim.state.totalDays; delete sim.state.times.shut; } },
  },
  arrivals: {
    needs: ['n', 'why'], valid: sim => !!sim.state.times && !sim.state.times.guests,
    card(game, m) { const n = m.data.n, free = freeHomes(game.world).n, more = Math.round(n * 1.25), few = Math.max(1, Math.round(n / 2)); return { title: `${fmt(n)} persone cercano una città`, text: `${WHENCE[m.data.why] || WHENCE[0]}. Chi arriva cerca casa e lavoro. In città ${free === 1 ? 'c’è 1 posto libero' : `ci sono ${fmt(free)} posti liberi`} in casa${free < n / 3 ? ': pochi, senza case nuove' : ''}.`, def: 'accogli', choices: [
      { id: 'accogli', label: 'Accogli chi arriva', price: 0, then: `Arrivano in ${fmt(n)}. Trovano casa un poco alla volta dove c’è posto; chi non la trova in diciotto mesi prosegue.` }, { id: 'apri', label: 'Apri le porte e prepara i posti', price: Math.max(1, Math.round(more * .8)), then: `Arrivano in ${fmt(more)}, sistemati più in fretta. Se quasi tutti trovano casa la città ne è fiera.` },
      { id: 'pochi', label: 'Solo chi ha già un posto', price: 0, then: `Arrivano in ${fmt(few)}. A qualcuno in città dispiace.` }] }; },
    answer(sim, m, c) { const s = sim.state.times, n = Math.max(1, Math.round(m.data.n * (c === 'apri' ? 1.25 : c === 'pochi' ? .5 : 1))); s.guests = { came: n, left: n, until: sim.state.totalDays + T.stay, choice: c }; if (c === 'pochi') desk.thank(sim, -2); desk.news(sim, 'timesArrive', { n: fmt(n) }, 'neutral'); },
  },
  epidemic: {
    valid: sim => { const b = live(sim); return b?.kind === 'epidemic' && b.m > 0 && b.act === undefined; },
    card(game) {
      const s = game.state, slot = s.times, b = slot.blow, G = ground(game.sim, slot), of = act => outlook(slot, G, act), a = of('chiudi'), p = of('proteggi'), n = of('niente'), say = q => `Fino a ${fmt(q.peak)} malati insieme, circa ${q.months === 1 ? 'un mese' : `${q.months} mesi`}${q.dead ? `, ${many(q.dead, 'vittima', 'vittime')}` : ''}.`;
      return { title: `${ILLS[b.ill]?.name || 'Epidemia'}: ${fmt(b.I * G.N)} malati`, text: `In ospedale e negli ambulatori ci sono ${fmt(G.beds)} letti. Le stime sono dei medici: possono sbagliare. La scelta si può cambiare una volta al mese, da «Protezione civile».`, def: 'proteggi', choices: [
        { id: 'proteggi', label: 'Informa e proteggi i più deboli', price: 0, then: `${say(p)} La gente esce meno: le botteghe vendono un poco meno.` }, { id: 'chiudi', label: 'Chiudi scuole, teatri e mercati', price: 0, yearly: Math.round(G.N * MEASURE.chiudi.price * 12), then: `${say(a)} Botteghe e turismo ne soffrono; al massimo sei mesi.` }, { id: 'niente', label: 'Lascia fare', price: 0, then: `${say(n)} Nessuno cambia abitudini${n.months < p.months ? ', e finisce prima' : ''}.` }] };
    },
    answer(sim, m, c) { const b = live(sim); if (b) { b.act = c; b.shut = sim.state.totalDays; } },
  },
  drought: {
    valid: sim => { const b = live(sim); return b?.kind === 'drought' && b.act === undefined; },
    card(game) { const s = game.state, field = onDrought(s), miss = Math.round(100 * thirst(game.sim)), tanks = [...game.world.buildings.values()].some(b => b.type === 'w_tower'); return { title: 'Non piove da mesi', text: `Se continua, nei giorni peggiori mancherà circa il ${miss}% dell’acqua. ${s.wear?.sum?.leak > .12 ? `Intanto i tubi ne perdono il ${Math.round(100 * s.wear.sum.leak)}%.` : tanks ? 'La vera difesa sono altre pompe e un dissalatore.' : 'Una torre dell’acqua farebbe da riserva.'}`, def: 'invito', choices: [
      { id: 'invito', label: 'Invita a risparmiare', price: 0, then: `Si consuma un decimo in meno. Qualcuno brontola.${field.invito}` }, { id: 'razionamento', label: 'Raziona l’acqua', price: 0, then: `Si consuma un quinto in meno, a ore fisse. Il malumore si sente, anche nelle botteghe.${field.razionamento}` }, { id: 'niente', label: 'Non fare niente', price: 0, then: `Si beve finché ce n’è.${field.niente}` }] }; },
    answer(sim, m, c) { const b = live(sim); if (b) b.act = c; },
  },
  snow: {
    needs: ['cost'], valid: sim => { const b = live(sim); return b?.kind === 'snow' && b.act === undefined; },
    card(game, m) { const b = game.state.times.blow, p = game.state.times.prep, d = a => { const n = snowDays(b.cm, p, a); return n === 1 ? 'un giorno' : `${n} giorni`; }; return { title: `Neve: ${b.cm} centimetri in arrivo`, text: `Con la preparazione di oggi le strade resteranno lente per ${d('scuole')}.`, def: 'scuole', choices: [
      { id: 'scuole', label: 'Prima ospedali e scuole', price: 0, then: `Strade lente per ${d('scuole')}. Le cure non si fermano.` }, { id: 'botteghe', label: 'Prima botteghe e fabbriche', price: 0, then: `Strade lente per ${d('botteghe')}. Si lavora quasi come sempre, ma per i malati è dura.` }, { id: 'tutto', label: 'Spazza tutto, giorno e notte', price: m.data.cost, then: `Bastano ${d('tutto')}.` }] }; },
    answer(sim, m, c) { const b = live(sim); if (b) b.act = c; },
  },
  woods: {
    needs: ['at', 'cost'], valid: sim => { const b = live(sim); return b?.kind === 'woods' && b.act === undefined && !b.m; },
    card(game, m) { return { title: `Boschi secchi vicino a ${nearBy(game.world, m.at.x, m.at.y)}`.replace('a zona', 'alla zona'), text: 'Caldo, vento e foglie secche a due passi dalle case. Basta una scintilla.', def: 'divieto', choices: [
      { id: 'divieto', label: 'Vieta i fuochi', price: 0, then: 'Una volta su due il fuoco non parte.' }, { id: 'fasce', label: 'Pulisci i margini, chiama i volontari', price: m.data.cost, then: 'Tre volte su quattro il fuoco non parte.' }, { id: 'niente', label: 'Non fare niente', price: 0, then: 'Il fuoco parte quasi di sicuro.' }] }; },
    answer(sim, m, c) { const b = live(sim); if (b) b.act = c; },
  },
  bridge_down: {
    needs: ['at', 'cost', 'len', 'axis', 'bits'], valid: (sim, m) => sim.state.wear !== undefined && wear.canRelay(sim.world, m),
    card(game, m) { const c = m.data.cost; return { title: `È crollato il ponte di ${nearBy(game.world, m.at.x, m.at.y)}`, text: 'I soccorsi hanno finito. Adesso manca una strada: chi passava di lì gira intorno, se può.', def: 'niente', choices: [
      { id: 'niente', label: 'Lascia così', price: 0, then: 'Il ponte non c’è più. Si può sempre costruirne un altro, più avanti.' }, { id: 'provvisorio', label: 'Un ponte provvisorio', price: Math.max(1, Math.round(c / 4)), then: 'Si passa uno alla volta, senza autobus né tram. Un giorno andrà rifatto.' }, { id: 'rifai', label: 'Rifallo', price: Math.max(1, c), then: 'Torna com’era, nuovo. Per sei mesi c’è il cantiere.' }] }; },
    answer(sim, m, c) { if (c !== 'niente') return wear.relay(sim, m, c) ? undefined : 'Lì adesso c’è altro: il ponte non si può rifare.'; },
  },
};

// ------------------------------------------------------------------------------------------------ for windows, commands and programs
/** The largest thing that has happened since that day, in one Italian sentence, for who comes back; or null. */
export function summary(game, since) {
  const s = game.state.times; if (!s) return null; if (s.blow && struck(game.state)) return `${BLOW_NAME[s.blow.kind] || 'Emergenza'} in corso.`; const l = (s.past || []).filter(p => p.day >= since), of = k => l.findLast(p => p.kind === k), e = of('epidemic'), g = of('arrivals'), d = of('drought'), w = of('snow'), c = of('closing');
  if (e) return `È passata un’epidemia: ${e.figure ? many(e.figure, 'vittima', 'vittime') : 'nessuna vittima'}.`; if (d) return 'È passata una lunga siccità.'; if (w) return 'È passata una grande nevicata.'; if (c) return `Ha chiuso una fabbrica: ${many(c.figure || 0, 'posto', 'posti')} in meno.`; if (g) return `Sono arrivate persone da fuori: ${fmt(g.figure || 0)} hanno trovato casa.`;
  return of('down') ? (s.phase === 'down' ? 'È cominciata una recessione.' : 'È passata una recessione.') : of('boom') ? 'Gli affari hanno preso a correre.' : null;
}
/** Months the season of now has been going, as far as it is known. */
export function monthsOf(state) { const s = state.times, p = (s.past || []).findLast(q => q.kind === s.phase); return p ? Math.max(0, Math.round((state.totalDays - p.day) / MONTH)) : null; }
/** Everything that may be told, in one record. */
export function report(game) {
  const s = game.state, slot = s.times, b = slot.blow, on = struck(s), N = s.population, H = ceiling(game);
  return {
    phase: slot.phase || 'up', name: PHASE_NAME[slot.phase || 'up'], months: monthsOf(s), level: slot.level || 0, felt: N >= T.felt, prices: Math.round(1000 * (slot.dear || 0)) / 10, prop: slot.prop, lean: !!s.desk?.thrift?.on, ready: slot.ready, prep: Math.round(slot.prep || 0), ceiling: H, cost: slot.ready === undefined ? undefined : Math.round(guardPrice(s.desk?.thrift?.on ? 0 : slot.ready, N)),
    blow: b ? { kind: b.kind, name: b.kind === 'epidemic' ? ILLS[b.ill]?.name || BLOW_NAME.epidemic : BLOW_NAME[b.kind] || 'Emergenza', announced: !on, days: on ? undefined : Math.max(0, b.from - s.totalDays), months: b.m, act: b.act, at: b.at, cm: b.kind === 'snow' ? b.cm : undefined, ill: b.kind === 'epidemic' ? Math.round((b.I || 0) * N) : undefined, beds: b.kind === 'epidemic' && game.sim?.services ? Math.round(ground(game.sim, slot).beds) : undefined, dead: b.kind === 'epidemic' ? b.dead || 0 : undefined, change: b.kind === 'epidemic' && b.act !== undefined ? Math.max(0, MONTH - (s.totalDays - (b.shut ?? 0))) : undefined } : null,
    closing: slot.shut ? { id: slot.shut.id, days: Math.max(0, slot.shut.day - s.totalDays), choice: slot.shut.choice } : null, guests: slot.guests || null, past: slot.past || [],
  };
}

// ------------------------------------------------------------------------------------------------ hooks (docs/VITA2.md, 3)
/** Called for a save. What no longer agrees with the town is dropped by the month, not here: the first look at a city must not change it. */
export function check(slot) { return slot; }
export function effects(sim, fx) {
  const s = sim.state.times, p = pos(s), q = neg(s), shops = neg(s, true), k = clamp01((s.prep || 0) / 100), b = s.blow; fx.demandR += .02 * p - .035 * q; fx.demandC += .035 * p - .05 * shops; fx.demandI += .045 * p - .07 * q; fx.tourism += .06 * p - .12 * q; fx.loans += 25 * (s.dear || 0);
  fx.quake -= .25 * k; fx.fire -= .20 * k; fx.surge += .25 * k; fx.slide += .25 * k; if (k > .5) fx.approval += .02 * clamp01((k - .5) / .35); if (s.retrain) { fx.demandC += .008; fx.demandI += .015; } if (s.guests) fx.demandR += .03 * clamp01(s.guests.left / Math.max(1, s.guests.came));
  if (!b || !b.m) return; if (b.kind === 'epidemic') { const I = b.I || 0, shut = b.act === 'chiudi' && I > .004 && (b.len || 0) < 7 ? 1 : 0, home = (b.act === 'proteggi' || b.act === 'chiudi' && !shut) && I > .004 ? 1 : 0; fx.demandC -= .05 * shut + .015 * home + .6 * I; fx.demandI -= .3 * I; fx.tourism -= .5 * shut + .1 * home + 2 * I; fx.health -= .12 * clamp01(25 * I); fx.approval -= .05 * clamp01(30 * I) + .02 * shut; }
  else if (b.kind === 'drought') { const R = RATION[b.act] || RATION.niente, d = dry(s); fx.water += .16 * d - R.water - (b.act && b.act !== 'niente' ? .06 * k : 0); fx.approval -= R.mood * (d > 0 ? 1 : 0); fx.demandC -= R.shops; }
  else if (b.kind === 'snow') { fx.demandC -= .03 * (PLOUGH[b.act]?.shops ?? 1); if (b.act === 'botteghe') fx.health -= .02; }
}
export function factors(sim) { const s = sim.state.times, b = s.blow, I = b?.kind === 'epidemic' && b.m > 0 ? b.I || 0 : 0; sim.automation *= (1 - .15 * neg(s)) * (1 - .9 * I); }
export function market(sim, sector, d) { const s = sim.state.times; return d * (1 + (SENSE[sector] ?? 1) * (.10 * pos(s) - .22 * neg(s))); }
const deep = new WeakMap();
/** Under snow every street is slow: it reads the slot and world.traffic. */
export function felt(sim) { const b = sim.state.times.blow; if (b?.kind !== 'snow' || !b.m) return null; const { world: w, n, area: A } = sim; let out = deep.get(sim); if (!out || out.length !== n * n) deep.set(sim, out = new Uint8Array(n * n)); for (let y = A.y0; y < A.y1; y++) for (let i = y * n + A.x0, to = y * n + A.x1; i < to; i++) out[i] = Math.max(T.snowFloor, w.traffic[i]); return out; }
export function gone(game, b) { const s = game.state.times; if (s?.shut?.id === b.id) delete s.shut; }
/** t.R *= ..., t.C *= ...: takings of homes and shops in a bad season. Reads the slot only: it also runs on a rehearsal of the accounts. Factories already follow the demand of their trade. */
export function taxes(sim, t) { const s = sim.state.times, k = 1 + .03 * pos(s) - .07 * neg(s); t.R *= k; t.C *= k * (s.prop === 'relief' ? .9 : 1); }
const RUN = ['police', 'fire', 'health', 'school', 'college', 'culture', 'transport', 'parks', 'energy', 'water', 'waste'];
/** What the year of now costs, florins: { dear, guard, works, ill, guests, total }. run: what the departments and the networks cost. */
export function costs(sim, run) {
  const { state } = sim, s = state.times, N = state.population, b = s.blow, I = b?.kind === 'epidemic' && b.m > 0 ? b.I || 0 : 0, q = { dear: run * (s.dear || 0), guard: guardPrice(desk.lean(sim) ? 0 : s.ready ?? 0, N), works: s.prop === 'works' ? .03 * (sim.lastIncome || 0) : 0, ill: 12 * N * (.2 * I + (b?.act === 'chiudi' && I > .004 ? MEASURE.chiudi.price : 0)), guests: s.guests ? 12 * .16 * s.guests.left * (s.guests.choice === 'pochi' ? .6 : 1) : 0 }; q.total = q.dear + q.guard + q.works + q.ill + q.guests; return q;
}
export const runOf = expense => RUN.reduce((a, k) => a + (expense[k] || 0), 0);
export function book(sim, income, expense) { expense.times += costs(sim, runOf(expense)).total; }
export function worries(sim, w) {
  const { state } = sim, s = state.times, b = s.blow; let v = .08 * clamp01(neg(s)); if (b?.m > 0) v += b.kind === 'epidemic' ? .08 * clamp01(30 * (b.I || 0)) + (b.cm > 10 && b.I > .004 ? .03 : 0) : b.kind === 'drought' ? .02 : 0; if (s.guests) { let beds = 0; for (const q of sim.world.buildings.values()) if (q.type === 'f_shelter' && !q.abandoned) beds += T.beds; v += .05 * clamp01((s.guests.left - beds) / Math.max(1, state.population) * 40); } if (v > 0) w.times = Math.min(.12, v);
}
export { outlook, ground, snowDays, guardPrice, PHASE_NAME, BLOW_NAME, MEASURE, ILLS, SENSE };

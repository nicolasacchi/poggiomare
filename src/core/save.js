// Compact, versioned, validated saves. Layers are run-length encoded and stored as base64; everything else is plain JSON.
import { World, LAYERS, building, lastFigures } from './world.js';
import { SIZES, MAX_HEIGHT, DIFFICULTY, NET, UNDER, WATER, INDUSTRY_SECTORS, NEUTRAL_TAX, MAX_TAX } from './constants.js';
import { buildingDef, fitsLot, BUILDINGS } from './catalog.js';
import { RNG } from './rng.js';
import { slopesValid } from './terrain.js';
import { cleanText, MAX_SIGNS, MAX_TREES, SITE_WATER } from './commands.js';
import { migrate } from './migrate.js';
import { PACES } from './great.js';
import { QUALITY, LEVELS } from './honours.js';
import { createInitialState } from './sim/index.js';
import { METRICS } from './scenarios.js';
import { cleanRegionState, cleanDeal } from './region.js';
import { frameFor, WIDEST, UTMOST } from './frame.js';
import { packSteps, unpackSteps, moveSteps } from './pack.js';
import { moveLife, cleanLife, writtenLife, cleanBuilding } from './life/index.js';

export const SAVE_FORMAT = 'poggiomare', SAVE_VERSION = 3; // 3: land that has grown. A town on its first land is still written as 2, byte for byte.
const STORED = Object.keys(LAYERS).filter(k => k !== 'bld'); // bld is rebuilt from the buildings
export class SaveError extends Error { constructor(m) { super('Salvataggio non valido: ' + m); this.name = 'SaveError'; } }
const bad = m => { throw new SaveError(m); };

export function encodeArray(a) { // varint pairs (run length, value)
  const out = [], put = v => { while (v > 127) { out.push((v & 127) | 128); v >>>= 7; } out.push(v); };
  for (let i = 0; i < a.length;) { let j = i + 1; while (j < a.length && a[j] === a[i]) j++; put(j - i); put(a[i]); i = j; }
  let s = '';
  for (let i = 0; i < out.length; i += 8192) s += String.fromCharCode(...out.slice(i, i + 8192));
  return btoa(s);
}
export function decodeArray(text, target, max, what = 'mappa') {
  if (typeof text !== 'string' || text.length > target.length * 12 + 64) bad(`dati ${what} mancanti`);
  let s; try { s = atob(text); } catch { bad(`dati ${what} illeggibili`); }
  let p = 0, i = 0;
  const take = () => { let v = 0, k = 0, b; do { if (p >= s.length || k > 28) bad(`dati ${what} troncati`); b = s.charCodeAt(p++); v += (b & 127) * 2 ** k; k += 7; } while (b & 128); return v; };
  while (p < s.length) {
    const run = take(), v = take();
    if (!run || i + run > target.length || v > max) bad(`dati ${what} fuori misura`);
    target.fill(v, i, i + run); i += run;
  }
  if (i !== target.length) bad(`dati ${what} incompleti`);
  return target;
}

const FORBIDDEN = new Set(['__proto__', 'constructor', 'prototype']);
/** Deep copy that keeps only plain JSON data and drops anything that could poison objects. */
const DATA = 600000; // values in a part of a save, on a first land; a wide land may have more
const dataOf = tiles => ({ n: 0, max: DATA + 4 * Math.max(0, tiles - 16384) });
export function plain(v, depth = 0, budget = { n: 0 }) {
  if (++budget.n > (budget.max ?? DATA)) bad('troppi dati');
  if (v === null || typeof v === 'boolean') return v;
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
  if (typeof v === 'string') return v.length > 20000 ? v.slice(0, 20000) : v;
  if (typeof v !== 'object' || depth > 24) return undefined;
  if (Array.isArray(v)) return Array.from(v, q => { const r = plain(q, depth + 1, budget); return r === undefined ? null : r; });
  const o = {};
  for (const k of Object.keys(v)) if (!FORBIDDEN.has(k)) { const r = plain(v[k], depth + 1, budget); if (r !== undefined) o[k] = r; }
  return o;
}
const kind = v => (v === null ? 'null' : Array.isArray(v) ? 'array' : typeof v);
/** Makes sure every field of the template exists in obj with a compatible type. Extra fields are kept. */
function conform(obj, template) {
  for (const k in template) {
    const t = template[k], v = obj[k];
    if (v === undefined || (typeof v === 'number' && Math.abs(v) > 1e15)) obj[k] = plain(t);
    else if (t !== null && kind(v) !== kind(t)) { if (!(k === 'seed')) obj[k] = plain(t); } else if (kind(t) === 'object' && v) conform(v, t);
    else if (kind(t) === 'array' && t.length && typeof t[0] === 'number') { if (v.length !== t.length || v.some(q => typeof q !== 'number')) obj[k] = t.slice(); }
  }
  return obj;
}

/** Removes holes from lists of records, in place. */
/** The same in slices: long lists a thousand entries at a time. */
function* plainSteps(v, depth = 0, budget = { n: 0 }) {
  if (!v || typeof v !== 'object' || depth > 4) return plain(v, depth, budget); if (++budget.n > (budget.max ?? DATA)) bad('troppi dati');
  if (Array.isArray(v)) { const out = []; for (let k = 0; k < v.length; k++) { const r = plain(v[k], depth + 1, budget); out.push(r === undefined ? null : r); if (k % 8000 === 7999) yield; } return out; }
  const o = {}; for (const k of Object.keys(v)) if (!FORBIDDEN.has(k)) { const r = yield* plainSteps(v[k], depth + 1, budget); if (r !== undefined) o[k] = r; } return o;
}
function compact(v) {
  if (Array.isArray(v)) { if (v.some(q => q && typeof q === 'object')) { const keep = v.filter(q => q && typeof q === 'object'); v.length = 0; for (const q of keep) v.push(compact(q)); } } else if (v && typeof v === 'object') for (const k in v) compact(v[k]);
  return v;
}
const num = (o, ...ks) => ks.every(k => Number.isFinite(o[k]) && Math.abs(o[k]) < 1e12), str = (o, ...ks) => ks.every(k => typeof o[k] === 'string');
const within = (o, k, a, b, d) => { o[k] = Number.isFinite(o[k]) ? Math.max(a, Math.min(b, o[k])) : d; };
/** Lists and figures that conform() cannot judge from a template: entries of the wrong shape are dropped, figures brought back to range. */
function tidy(s, fresh) {
  const keep = (k, ok, max = 1000) => { s[k] = s[k].filter(q => q && typeof q === 'object' && !Array.isArray(q) && ok(q)).slice(-max); };
  const at = q => (q.x === undefined || q.x === null) || num(q, 'x', 'y');
  keep('loans', l => num(l, 'amount', 'rate', 'remaining', 'payment') && l.remaining >= 0 && l.payment >= 0, 40);
  keep('offers', o => (num(o, 'id', 'expires') && str(o, 'kind', 'title', 'text') && o.data && typeof o.data === 'object' && at(o)), 12);
  keep('pledges', q => num(q, 'due') && (q.kind === 'build' ? num(q, 'x', 'y', 'r') && str(q, 'type') && !!buildingDef(q.type)?.w : num(q, 'trees', 'gain', 'left')), 40);
  keep('news', q => str(q, 'headline') && (q.body === undefined || str(q, 'body')) && q.date && num(q.date, 'year', 'month', 'day') && at(q), 200);
  for (const k of ['achievements', 'unlocked']) s[k] = s[k].filter(q => typeof q === 'string' || (q && typeof q === 'object' && typeof q.id === 'string')).slice(0, 500);
  const known = cleanRegionState(s);
  s.neighbors = fresh.neighbors.map((f, i) => {
    const q = s.neighbors[i], r = q && typeof q === 'object' && !Array.isArray(q) ? conform(q, f) : plain(f);
    r.side = f.side; r.name = (known && cleanText(r.name, 40)) || f.name; if (!s.region?.sides[i]) delete r.links.own; within(r, 'population', 0, 1e9, f.population);
    r.deals = r.deals.filter(d => d && typeof d === 'object' && ['power', 'water', 'waste'].includes(d.kind) && ['buy', 'sell'].includes(d.dir) && num(d, 'amount', 'price', 'months') && d.amount >= 0 && cleanDeal(s, i, d)).slice(0, 12);
    return r;
  });
  for (const k in s.history) s.history[k] = Array.isArray(s.history[k]) ? s.history[k].map(v => (Number.isFinite(v) ? v : 0)).slice(-1200) : [];
  for (const k in s.strikes) if (!(k in fresh.funding) || !(s.strikes[k] > 0)) delete s.strikes[k];
  for (const g of ['current', 'last', 'ytd']) for (const h of ['income', 'expense']) for (const k in s.budget[g][h]) if (!Number.isFinite(s.budget[g][h][k])) delete s.budget[g][h][k];
  for (const k of ['R', 'C', 'I']) { within(s.taxes, k, 0, MAX_TAX, NEUTRAL_TAX); within(s.demand, k, -1, 1, 0); }
  for (const k in fresh.taxes.industries) { within(s.taxes.industries, k, 0, MAX_TAX, NEUTRAL_TAX); within(s.industries[k], 'size', 0, 1e9, 0); within(s.industries[k], 'demand', 0, 5, 1); within(s.industries[k], 'tax', 0, MAX_TAX, NEUTRAL_TAX); }
  for (const k in fresh.funding) within(s.funding, k, 0, 120, 100);
  within(s, 'funds', -1e12, 1e12, fresh.funds); within(s, 'population', 0, 1e9, 0); within(s, 'approval', 0, 100, 50); within(s, 'unemployment', 0, 100, 0); within(s, 'eq', 0, 200, 60); within(s, 'tourism', 0, 1e9, 0);
  s.ages = s.ages.map(v => Math.max(0, Math.min(1e9, v)));
  within(s.weather, 'wind', 0, 1, 0.3); within(s.weather, 'rain', 0, 1, 0); within(s.weather, 'wetness', 0, 1, 0.5); within(s.weather, 'temp', -40, 60, 15);
  s.ahead = s.ahead.filter(q => typeof q === 'string').slice(0, 20); within(s, 'spill', 0, 60, 0); within(s, 'siroccoUntil', 0, 4e6, 0);
  const h = s.honours, honour = q => typeof q === 'string' && !!BUILDINGS[q]?.honour; within(h, 'merits', 0, 100, 0); within(h, 'seq', 0, 1e6, 0);
  for (const g of ['held', 'level']) for (const k in h[g]) if (!Object.hasOwn(QUALITY, k) || !(Number.isInteger(h[g][k]) && h[g][k] >= 0 && h[g][k] <= (g === 'level' ? LEVELS.length : 1e4))) delete h[g][k];
  h.proposals = h.proposals.filter(p => p && typeof p === 'object' && num(p, 'id', 'level', 'day') && Object.hasOwn(QUALITY, p.quality) && Array.isArray(p.options) && p.options.length && p.options.every(honour)).slice(-36); h.chosen = h.chosen.filter(q => q && honour(q.work)).slice(-40);
  if (h.scar && !(typeof h.scar === 'object' && num(h.scar, 'pop', 'day', 'rubble'))) h.scar = null; if (h.lastScar !== null && !Number.isFinite(h.lastScar)) h.lastScar = null; if (h.lastPraise !== null && !Number.isFinite(h.lastPraise)) h.lastPraise = null;
  s.unlocked = s.unlocked.filter(q => typeof q === 'string' && (honour(q) || BUILDINGS[q]?.merits));
  const c = s.scenario;
  if (c && !(typeof c === 'object' && str(c, 'id', 'name', 'status') && num(c, 'month') && c.deadline && num(c.deadline, 'year', 'month') && Array.isArray(c.goals) && c.goals.length && c.goals.every(g => g && Object.hasOwn(METRICS, g.metric) && num(g, 'value')))) s.scenario = null;
  return s;
}

/** What the 8x8 districts remember is mostly the same number: beyond the usual width it is written as runs, [count, value, ...] inside { runs, n }. */
const DISTRICTS = [['cj', 0], ['cl', 0], ['work', 1], ['trip', .65], ['ship', .5]], holder = (t, k) => (k === 'cj' || k === 'cl' ? t : t.mem);
const rolled = l => { if (!Array.isArray(l)) return l; const runs = []; for (let i = 0; i < l.length;) { let j = i + 1; while (j < l.length && l[j] === l[i]) j++; runs.push(j - i, l[i]); i = j; } return { n: l.length, runs }; };
function unrolled(q, most) {
  if (q === null || q === undefined || Array.isArray(q)) return q; const { n, runs } = q; if (!Number.isInteger(n) || n < 0 || n > most || !Array.isArray(runs) || runs.length % 2) bad('dati della simulazione');
  const l = new Array(n); let i = 0; for (let k = 0; k < runs.length; k += 2) { const c = runs[k], v = runs[k + 1]; if (!Number.isInteger(c) || c < 1 || i + c > n || !Number.isFinite(v)) bad('dati della simulazione'); l.fill(v, i, i += c); } if (i !== n) bad('dati della simulazione'); return l;
}
/**
 * The only place that knows everything in a save which names a tile. d: shift of the coordinates; index(i): new number of a tile.
 * parts: [columns, first column, first row] of the traffic districts before and after.
 */
function* rename(o, dx, dy, index, parts) {
  const s = o.state, step = (v, by) => { v += by; return Number.isInteger(v) ? v : Math.round(v * 1e6) / 1e6; }, move = q => { if (q && typeof q === 'object' && Number.isFinite(q.x) && Number.isFinite(q.y)) { q.x = step(q.x, dx); q.y = step(q.y, dy); } return q; }, all = l => { if (Array.isArray(l)) l.forEach(move); };
  all(o.world.buildings); all(o.world.signs); all(s.news); all(s.offers); all(s.pledges); if (s.offers) for (const q of s.offers) move(q?.data); if (s.scenario) move(s.scenario.spot); move(s.camera);
  for (const k in s.units || {}) all(s.units[k]);
  for (const d of s.disasters || []) { move(d); for (const [a, b] of [['tx', 'ty'], ['sx', 'sy']]) if (Number.isFinite(d[a]) && Number.isFinite(d[b])) { d[a] = step(d[a], dx); d[b] = step(d[b], dy); } for (const k of ['flows', 'path']) if (Array.isArray(d[k])) d[k] = d[k].map(index); if (Array.isArray(d.trail)) d.trail = d.trail.map(q => (Array.isArray(q) ? [step(q[0], dx), step(q[1], dy)] : q)); }
  move(s.modern?.mem?.survey?.dataAt); all(s.edition?.articles); all(s.edition?.briefs); all(o.sim?.paper?.pool); for (const q of o.sim?.paper?.pool || []) move(q?.data);
  moveLife(s, dx, dy, index); const t = o.sim?.traffic; if (!t) return o; yield;
  for (const k of ['sink', 'left', 'jobs', 'flow', 'foot', 'footfall']) if (Array.isArray(t[k])) { for (let i = 0; i < t[k].length; i += 2) t[k][i] = index(t[k][i]); yield; }
  const [a, ax, ay, b, bx, by, w, h] = parts, part = (l, v) => { if (!Array.isArray(l)) return l; const r = new Array(b * b).fill(v); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const q = l[(ay + y) * a + ax + x]; if (q !== undefined) r[(by + y) * b + bx + x] = q; } return r; };
  for (const [k, v] of DISTRICTS) { const at = holder(t, k); yield; if (at) at[k] = part(at[k], v); }
  return o;
}
export function saveGame(game) { const it = saveSteps(game); for (;;) { const r = it.next(); if (r.done) return r.value; } }
/** The same save made in slices of a few milliseconds, for a server that has other towns to look after. The town must not change between the first slice and the last. */
export function* saveSteps(game, { live = false } = {}) { // live: for a change of frame. The layers are the arrays themselves (world.from), to be read before the town goes on: nothing is written out and read again
  const { world: w, state: s } = game, layers = {};
  // must come first: the simulation completes the running day before describing itself
  const raw = game.sim.serializeSteps ? yield* game.sim.serializeSteps() : game.sim.serialize?.() ?? null; yield; const sim = yield* plainSteps(raw, 0, dataOf(w.tiles)); yield;
  const { x0, y0, w: W, h: H, size: n } = w, lx = x0 - w.ox, ly = y0 - w.oy;
  if (!live) { for (const k of STORED) { layers[k] = yield* packSteps(w[k], n, x0, y0, W, H); yield; } if (w.grown && w.own) layers.own = yield* packSteps(w.own, n, x0, y0, W, H); if (w.district && s.districts) layers.district = yield* packSteps(w.district, n, x0, y0, W, H); if (w.farm && s.country) layers.farm = yield* packSteps(w.farm, n, x0, y0, W, H); } const height = live ? null : yield* packSteps(w.height, n + 1, x0, y0, W + 1, H + 1);
  const buildings = []; for (const b of w.buildings.values()) { buildings.push(lastFigures(b, plain(b))); if (buildings.length % 1000 === 0) yield; }
  const out = {
    format: SAVE_FORMAT, version: w.grown ? 3 : 2,
    meta: { name: s.name, mayor: s.mayor, year: s.year, month: s.month, day: s.day, population: s.population, funds: s.funds, size: w.first, scenario: s.scenario?.id ?? null, sandbox: !!s.sandbox, difficulty: s.difficulty, ...(w.grown ? { land: [W, H] } : {}) },
    world: { size: w.first, ...(w.grown ? { land: { x: lx, y: ly, w: W, h: H, worked: w.worked ? [w.worked.x0 - w.ox, w.worked.y0 - w.oy, w.worked.x1 - w.ox, w.worked.y1 - w.oy] : null, hills: w.hills } } : {}), seaLevel: w.seaLevel, nextId: w.nextId, height, layers, buildings, signs: w.signs.map(q => ({ ...q })) },
    state: writtenLife(plain(s)), rng: game.rng.getState(), acc: game.acc, utilDirty: game.utilitiesPending, sim,
  };
  if (live) out.world.from = w; if (n === W && n === H && !w.ox && !w.oy) return out; yield;
  const m = Math.ceil(n / 8), side = Math.max(W, H);
  yield* rename(out, -w.ox, -w.oy, i => ((i / n | 0) - y0) * W + i % n - x0, [m, x0 >> 3, y0 >> 3, Math.ceil(side / 8), 0, 0, Math.ceil(W / 8), Math.ceil(H / 8)]);
  if (side > WIDEST && !live && out.sim?.traffic) for (const [k] of DISTRICTS) { const t = holder(out.sim.traffic, k); if (t) t[k] = rolled(t[k]); yield; } return out;
}

/** JSON.stringify(save) in slices, for a town of millions; the value returned is the very same text. */
export function* textSteps(v, depth = 3) {
  if (typeof v === 'string' && v.length > 1 << 22) { const out = []; let k = 0; while (k < v.length) { let e = Math.min(v.length, k + (1 << 21)); if (e < v.length && (v.charCodeAt(e - 1) & 0xfc00) === 0xd800) e++; out.push(JSON.stringify(v.slice(k, e)).slice(1, -1)); k = e; yield; } return `"${out.join('')}"`; }
  if (Array.isArray(v) && v.length > 2000) { const out = []; for (let k = 0; k < v.length; k += 1000) { out.push(JSON.stringify(v.slice(k, k + 1000)).slice(1, -1)); yield; } return `[${out.join(',')}]`; }
  if (!depth || !v || typeof v !== 'object' || Array.isArray(v)) return JSON.stringify(v); const out = [];
  for (const k in v) { const t = yield* textSteps(v[k], depth - 1); if (t !== undefined) out.push(`${JSON.stringify(k)}:${t}`); if (t?.length > 20000) yield; } return `{${out.join(',')}}`;
}

/** Rebuilds a game from untrusted data; throws SaveError with an Italian message when it cannot be trusted. */
export function loadGame(obj, Game, how) { const it = loadSteps(obj, Game, how); for (;;) { const r = it.next(); if (r.done) return r.value; } }
/** The same in slices. max: the land will be opened up to that width right afterwards (Game.open), so it goes at once into a frame with room. own: the data belongs to nobody else and need not be copied. */
export function* loadSteps(obj, Game, { frame = 0, want = 0, max = 0, own = false } = {}) {
  if (typeof obj === 'string') { try { obj = JSON.parse(obj); } catch { bad('il file non è leggibile'); } }
  if (!obj || typeof obj !== 'object' || obj.format !== SAVE_FORMAT) bad('non è una partita di Poggiomare');
  if (!Number.isInteger(obj.version) || obj.version < 1) bad('versione sconosciuta');
  if (obj.version > SAVE_VERSION) bad('creato da una versione più recente del gioco');
  obj = migrate(obj);
  const src = obj.world;
  if (!src || typeof src !== 'object' || !Object.values(SIZES).includes(src.size)) bad('dimensione della mappa');
  if (!Number.isInteger(src.seaLevel) || src.seaLevel < 0 || src.seaLevel > 12) bad('livello del mare');
  const grown = obj.version >= 3; if (grown && (!src.land || typeof src.land !== 'object')) bad('dimensione della mappa');
  const land = grown ? src.land : { x: 0, y: 0, w: src.size, h: src.size }, W = land.w, H = land.h, big = Math.max(W, H);
  if (![land.x, land.y, W, H].every(Number.isInteger) || W < src.size || H < src.size || big > UTMOST || land.x > 0 || land.y > 0 || land.x + W < src.size || land.y + H < src.size || (land.x | land.y | W | H) & 7) bad('dimensione della mappa');
  if (max && !frame && !obj.state?.editor) frame = frameFor(W, H, max);
  if (grown && !(typeof land.hills === 'number' && land.hills >= 0 && land.hills <= 1)) bad('colline');
  if (big > WIDEST && obj.sim?.traffic) { const q = obj.sim, t = q.traffic = { ...q.traffic, mem: { ...q.traffic.mem } }, most = Math.ceil(big / 8) ** 2; for (const [k] of DISTRICTS) { holder(t, k)[k] = unrolled(holder(t, k)[k], most); yield; } }
  if (grown) frame = Math.max(frame, big); if (frame && frame < big) frame = big;
  const w = frame > big || grown ? World.framed(frame, W, H, land.x, land.y, want) : new World(src.size), n = w.size, dx = w.ox, dy = w.oy; w.seaLevel = src.seaLevel; w.grown = grown; w.first = src.size; if (grown) w.hills = land.hills;
  if (dx || dy || n !== W || n !== H) { // from the names of the save to the places of this frame
    const m = Math.ceil(n / 8), index = i => (Number.isInteger(i) && i >= 0 && i < W * H ? (w.y0 + (i / W | 0)) * n + w.x0 + i % W : -1);
    if (!own) obj = { ...obj, world: structuredClone({ ...src, height: null, layers: null, from: null }), state: structuredClone(obj.state), sim: structuredClone(obj.sim) };
    if (obj.state && typeof obj.state === 'object') yield* rename(obj, dx, dy, index, [Math.ceil(big / 8), 0, 0, m, w.x0 >> 3, w.y0 >> 3, Math.ceil(W / 8), Math.ceil(H / 8)]);
  } yield;
  if (grown && (land.worked ?? null) !== null) {
    const k = land.worked; if (!Array.isArray(k) || k.length !== 4 || !k.every(v => Number.isInteger(v) && !(v & 7)) || k[0] < land.x || k[1] < land.y || k[2] > land.x + W || k[3] > land.y + H || k[0] > 0 || k[1] > 0 || k[2] < src.size || k[3] < src.size) bad('area di lavoro');
    w.worked = { x0: k[0] + dx, y0: k[1] + dy, x1: k[2] + dx, y1: k[3] + dy };
  }
  const named = obj.world, from = own && src.from instanceof World ? src.from : null; // only a change of frame hands over the arrays themselves
  const read = (text, a, to, e, max, what) => (from ? moveSteps(a, from.size + e, from.x0, from.y0, to, n + e, w.x0, w.y0, W + e, H + e) : unpackSteps(text, to, n + e, w.x0, w.y0, W + e, H + e, max, why => bad(`dati ${what} ${why}`)));
  for (let y = w.y0; y <= w.y1; y++) w.height.fill(0, y * (n + 1) + w.x0, y * (n + 1) + w.x1 + 1); // what is zero is not written, and new ground is not at zero
  yield* read(src.height, from?.height, w.height, 1, MAX_HEIGHT, 'quote');
  yield; if (!from) for (let y = w.y0; y < w.y1; y += 64) { if (!slopesValid(w, y, Math.min(w.y1, y + 64))) bad('terreno impossibile'); yield; }
  const caps = { water: 2, trees: MAX_TREES, zone: 8, net: 511, under: 3, hazard: 7, powered: 1, watered: 1 };
  for (const k of STORED) {
    if (!from && src.layers?.[k] === undefined && !(k in caps)) continue; // a data field added later: the simulation refills it
    if (k === 'growth') for (let y = w.y0; y < w.y1; y++) w.growth.fill(0, y * n + w.x0, y * n + w.x1);
    yield* read(src.layers?.[k], from?.[k], w[k], 0, caps[k] ?? 255, k); yield;
  }
  if (from ? from.district : src.layers?.district !== undefined) { w.district = new Uint8Array(n * n); yield* read(src.layers?.district, from?.district, w.district, 0, 255, 'quartieri'); yield; }
  if (from ? from.farm : src.layers?.farm !== undefined) { w.farm = new Uint8Array(n * n); yield* read(src.layers?.farm, from?.farm, w.farm, 0, 127, 'campi'); yield; }
  if (grown) { const own = w.own = new Uint8Array(n * n); if (!from || from.own) yield* read(src.layers?.own, from?.own, own, 0, 15, 'own'); for (let y = w.y0; y < w.y1; y++) { for (let i = y * n + w.x0, to = y * n + w.x1; i < to; i++) if (own[i]) { if (!w.net[i]) w.disown(i, 1); if (!(w.under[i] & UNDER.PIPE)) w.disown(i, 2); if (!(own[i] & 3)) own[i] = 0; } if ((y & 63) === 63) yield; } }
  yield; for (let y = w.y0; y < w.y1; y++) { for (let i = y * n + w.x0, to = y * n + w.x1; i < to; i++) {
    if (!w.water[i]) continue;
    if (w.net[i] && !(w.net[i] & NET.BRIDGE)) bad('strade sull\'acqua');
    if (w.water[i] === WATER.SEA) { const c = i + y, H = w.height; if (Math.max(H[c], H[c + 1], H[c + n + 1], H[c + n + 2]) > w.seaLevel) bad('mare sopra la terraferma'); }
    w.trees[i] = 0; w.zone[i] = 0;
  } if ((y & 63) === 63) yield; }

  if (!Array.isArray(named.buildings) || named.buildings.length > n * n) bad('elenco degli edifici');
  let top = 0;
  for (const raw of named.buildings) {
    const def = raw && typeof raw === 'object' && typeof raw.type === 'string' && raw.type.length < 24 ? buildingDef(raw.type) : null;
    if (!def || !def.w) bad('edificio sconosciuto');
    const b = plain(raw), { id, x, y } = b;
    if (!Number.isInteger(id) || id < 1 || id > 2e9 || w.buildings.has(id)) bad('identificativo di un edificio');
    if (id < top) bad('ordine degli edifici');
    if (!Number.isInteger(x) || !Number.isInteger(y) || !fitsLot(def, b.w, b.h) || !w.inb(x, y) || !w.inb(x + b.w - 1, y + b.h - 1)) bad('posizione di un edificio');
    if (!Number.isFinite(b.level) || b.level < 1 || b.level > 5) b.level = 1;
    if (!Number.isInteger(b.variant) || b.variant < 0) b.variant = 0;
    for (const k of ['people', 'built', 'builtDay']) if (!Number.isFinite(b[k]) || Math.abs(b[k]) > 1e9) b[k] = 0;
    if (b.people < 0) b.people = 0;
    for (const k of ['commute', 'fill', 'freight', 'stress', 'empty', 'score', 'wear', 'output', 'stored', 'burn', 'spent', 'clogged']) if (k in b && !(Number.isFinite(b[k]) && Math.abs(b[k]) < 1e9)) delete b[k];
    if ('homes' in b && !(def.cat === 'great' && Number.isInteger(b.homes) && b.homes > 0 && b.homes <= 65000)) delete b.homes;
    if ('legacy' in b && !(b.legacy > 1 && b.legacy <= 6)) delete b.legacy;
    if ('pace' in b && !PACES[b.pace]) delete b.pace; if ('pick' in b && b.pick !== 'a' && b.pick !== 'b') delete b.pick; if ('site' in b && typeof b.site !== 'string') delete b.site;
    if ('progress' in b && !(b.progress >= 0 && b.progress < 1)) b.progress = 0; if ('asked' in b && !(Number.isInteger(b.asked) && b.asked >= 0)) delete b.asked;
    if ('why' in b && typeof b.why !== 'string') delete b.why;
    if ('sector' in b && !INDUSTRY_SECTORS.includes(b.sector)) delete b.sector;
    for (const k of ['abandoned', 'powered', 'watered']) b[k] = !!b[k]; cleanBuilding(b);
    for (let yy = y; yy < y + b.h; yy++) for (let xx = x; xx < x + b.w; xx++) {
      const i = yy * n + xx;
      if (w.bld[i] || w.net[i] || (w.water[i] && w.water[i] !== SITE_WATER[def.terrain])) bad('edifici sovrapposti');
      w.bld[i] = id;
    }
    w.buildings.set(id, building(b)); top = id; if (w.buildings.size % 500 === 0) yield;
  }
  w.nextId = Number.isInteger(src.nextId) && src.nextId > top && src.nextId < 2e9 ? src.nextId : top + 1;
  const spots = new Set();
  for (const q of Array.isArray(named.signs) ? named.signs.slice(0, MAX_SIGNS) : []) {
    const text = cleanText(q?.text);
    if (text && Number.isInteger(q.x) && Number.isInteger(q.y) && w.inb(q.x, q.y) && !spots.has(q.y * n + q.x)) { spots.add(q.y * n + q.x); w.signs.push({ x: q.x, y: q.y, text }); }
  }

  yield; if (!obj.state || typeof obj.state !== 'object' || Array.isArray(obj.state)) bad('stato della città');
  if (obj.state.land !== undefined) { const q = obj.state.land; if (!q || typeof q !== 'object' || !Number.isInteger(q.due) || q.due < 0 || q.due > 4.1e6) bad('arrivo della nuova terra'); }
  const s = plain(obj.state), size = Object.keys(SIZES).find(k => SIZES[k] === src.size), int = (v, a, b, d) => (Number.isInteger(v) && v >= a && v <= b ? v : d);
  s.year = int(s.year, 1900, 9999, 1950); s.month = int(s.month, 0, 11, 0); s.day = int(s.day, 1, 30, 1); s.totalDays = int(s.totalDays, 0, 4e6, 0); s.speed = int(s.speed, 0, 3, 1);
  if (!DIFFICULTY[s.difficulty]) s.difficulty = 'normal';
  s.name = cleanText(s.name, 40) || 'Poggiomare'; s.mayor = cleanText(s.mayor, 40) || 'Sindaco';
  if (typeof s.seed !== 'number' && typeof s.seed !== 'string') s.seed = 1;
  s.size = size; if (s.land) s.land = { due: s.land.due };
  const fresh = createInitialState({ size, seed: s.seed, year: Number.isInteger(s.startYear) ? s.startYear : s.year, difficulty: s.difficulty, name: s.name, mayor: s.mayor, sandbox: !!s.sandbox });
  tidy(conform(s, fresh), fresh);
  const spot = u => u && typeof u === 'object' && Number.isFinite(u.x) && Number.isFinite(u.y);
  for (const k of ['police', 'fire', 'medic']) s.units[k] = (Array.isArray(s.units[k]) ? s.units[k] : []).filter(spot).slice(0, 200);
  s.disasters = s.disasters.filter(d => spot(d) && validDisaster(d, w)).slice(0, 12); yield* cleanLife(w, s);

  let rng;
  try { rng = new RNG(1).setState(obj.rng); } catch { bad('stato casuale'); }
  yield; if (from?.hull) { const h = from.hull; w.hull = { x0: h.x0 - from.ox + w.ox, y0: h.y0 - from.oy + w.oy, x1: h.x1 - from.ox + w.ox, y1: h.y1 - from.oy + w.oy }; } if (w.grown) yield* w.settledSteps(); yield;
  const game = new Game(w, s, rng);
  game.acc = Number.isFinite(obj.acc) ? Math.max(0, Math.min(1e4, obj.acc)) : 0;
  try {
    game.sim.monthlyFactors?.(true); // fills the ordinance effects, so that the template below is complete
    yield; const fresh = yield* game.sim.serializeSteps(); yield; const sim = obj.sim && typeof obj.sim === 'object' ? yield* plainSteps(obj.sim, 0, dataOf(W * H)) : null; yield;
    if (sim) {
      const wide = big > WIDEST && sim.traffic?.mem && typeof sim.traffic.mem === 'object', kept = {}; // unrolled() has judged these already, and they are millions of numbers
      if (wide) for (const [k] of DISTRICTS) { const a = holder(sim.traffic, k), b = holder(fresh.traffic, k); if (!Array.isArray(a[k]) || Array.isArray(b[k]) && a[k].length !== b[k].length) continue; kept[k] = a[k]; a[k] = b[k] = null; }
      compact(sim); yield; conform(sim, fresh); yield; for (const k in kept) holder(sim.traffic, k)[k] = kept[k];
    } yield* game.sim.restoreSteps(sim, true);
  } catch { bad('dati della simulazione'); }
  // Undelivered utility changes are recomputed only when they were pending, so that a round trip is exact.
  game.utilDirty = obj.utilDirty !== false; game.knowLinks();
  return game;
}

const NEEDS = { // numeric fields each evolving disaster relies on
  fire: [], flood: ['base', 'peak', 'until', 'level'], tornado: ['vx', 'vy', 'until', 'radius'], quake: ['until', 'shock'], storm: ['radius', 'until', 'level', 'reach'], riot: ['crowd', 'until', 'radius'],
  toxic: ['vx', 'vy', 'strength', 'until'], meltdown: ['radius', 'until', 'a'], volcano: ['until', 'grow'], landslide: ['until'], blackout: ['until'], sirocco: ['until'], bloom: ['strength', 'first', 'netted'], adrift: ['tx', 'ty', 'sx', 'sy', 'until', 'tow'],
};
function validDisaster(d, w) {
  const n = w.size;
  if (!Object.hasOwn(NEEDS, d.type) || !Number.isInteger(d.id) || !Number.isInteger(d.days)) return false;
  if (!NEEDS[d.type].every(k => Number.isFinite(d[k])) || (d.radius !== undefined && !(d.radius >= 0 && d.radius <= 40))) return false;
  if (Math.abs(d.x) > 4 * n || Math.abs(d.y) > 4 * n) return false; // it may have left the land
  const tile = i => Number.isInteger(i) && i >= 0 && w.inb(i % n, (i / n) | 0), on = Number.isInteger(d.x) && Number.isInteger(d.y) && w.inb(d.x, d.y);
  if (d.type === 'volcano') return on && Array.isArray(d.flows) && d.flows.every(tile);
  if (d.type === 'landslide') return Array.isArray(d.path) && d.path.length > 0 && d.path.every(tile);
  if (d.type === 'bloom') return on && d.first > 0;
  if (d.type === 'riot') return on;
  if (d.type === 'adrift') return w.inb(d.tx, d.ty) && d.until > 0;
  if (d.type === 'flood') return on && d.peak <= 6;
  if (d.type === 'storm') return d.reach <= 12;
  return true;
}

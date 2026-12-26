// Compact, versioned, validated saves. Layers are run-length encoded and stored as base64; everything else is plain JSON.
import { World, LAYERS, building } from './world.js';
import { SIZES, MAX_HEIGHT, DIFFICULTY, NET, WATER, INDUSTRY_SECTORS, NEUTRAL_TAX, MAX_TAX } from './constants.js';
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

export const SAVE_FORMAT = 'poggiomare', SAVE_VERSION = 2;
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
export function plain(v, depth = 0, budget = { n: 0 }) {
  if (++budget.n > 600000) bad('troppi dati');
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

export function saveGame(game) {
  const { world: w, state: s } = game, layers = {};
  // must come first: the simulation completes the running day before describing itself
  const sim = plain(game.sim.serialize?.() ?? null);
  for (const k of STORED) layers[k] = encodeArray(w[k]);
  return {
    format: SAVE_FORMAT, version: SAVE_VERSION,
    meta: { name: s.name, mayor: s.mayor, year: s.year, month: s.month, day: s.day, population: s.population, funds: s.funds, size: w.size, scenario: s.scenario?.id ?? null, sandbox: !!s.sandbox, difficulty: s.difficulty },
    world: { size: w.size, seaLevel: w.seaLevel, nextId: w.nextId, height: encodeArray(w.height), layers, buildings: [...w.buildings.values()].map(b => plain(b)), signs: w.signs.map(q => ({ ...q })) },
    state: plain(s), rng: game.rng.getState(), acc: game.acc, utilDirty: game.utilitiesPending, sim,
  };
}

/** Rebuilds a game from untrusted data; throws SaveError with an Italian message when it cannot be trusted. */
export function loadGame(obj, Game) {
  if (typeof obj === 'string') { try { obj = JSON.parse(obj); } catch { bad('il file non è leggibile'); } }
  if (!obj || typeof obj !== 'object' || obj.format !== SAVE_FORMAT) bad('non è una partita di Poggiomare');
  if (!Number.isInteger(obj.version) || obj.version < 1) bad('versione sconosciuta');
  if (obj.version > SAVE_VERSION) bad('creato da una versione più recente del gioco');
  obj = migrate(obj);
  const src = obj.world;
  if (!src || typeof src !== 'object' || !Object.values(SIZES).includes(src.size)) bad('dimensione della mappa');
  if (!Number.isInteger(src.seaLevel) || src.seaLevel < 0 || src.seaLevel > 12) bad('livello del mare');
  const w = new World(src.size), n = w.size;
  w.seaLevel = src.seaLevel;
  decodeArray(src.height, w.height, MAX_HEIGHT, 'quote');
  if (!slopesValid(w)) bad('terreno impossibile');
  const caps = { water: 2, trees: MAX_TREES, zone: 8, net: 511, under: 3, hazard: 7, powered: 1, watered: 1 };
  for (const k of STORED) {
    if (src.layers?.[k] === undefined && !(k in caps)) continue; // a data field added later: the simulation refills it
    decodeArray(src.layers?.[k], w[k], caps[k] ?? 255, k);
  }
  for (let i = 0; i < n * n; i++) {
    if (!w.water[i]) continue;
    if (w.net[i] && !(w.net[i] & NET.BRIDGE)) bad('strade sull\'acqua');
    if (w.water[i] === WATER.SEA && w.maxH(i % n, (i / n) | 0) > w.seaLevel) bad('mare sopra la terraferma');
    w.trees[i] = 0; w.zone[i] = 0;
  }

  if (!Array.isArray(src.buildings) || src.buildings.length > n * n) bad('elenco degli edifici');
  let top = 0;
  for (const raw of src.buildings) {
    const def = raw && typeof raw === 'object' && typeof raw.type === 'string' && raw.type.length < 24 ? buildingDef(raw.type) : null;
    if (!def || !def.w) bad('edificio sconosciuto');
    const b = plain(raw), { id, x, y } = b;
    if (!Number.isInteger(id) || id < 1 || id > 2e9 || w.buildings.has(id)) bad('identificativo di un edificio');
    if (id < top) bad('ordine degli edifici');
    if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 || !fitsLot(def, b.w, b.h) || x + b.w > n || y + b.h > n) bad('posizione di un edificio');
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
    for (const k of ['abandoned', 'powered', 'watered']) b[k] = !!b[k];
    for (let yy = y; yy < y + b.h; yy++) for (let xx = x; xx < x + b.w; xx++) {
      const i = yy * n + xx;
      if (w.bld[i] || w.net[i] || (w.water[i] && w.water[i] !== SITE_WATER[def.terrain])) bad('edifici sovrapposti');
      w.bld[i] = id;
    }
    w.buildings.set(id, building(b)); top = id;
  }
  w.nextId = Number.isInteger(src.nextId) && src.nextId > top && src.nextId < 2e9 ? src.nextId : top + 1;
  const spots = new Set();
  for (const q of Array.isArray(src.signs) ? src.signs.slice(0, MAX_SIGNS) : []) {
    const text = cleanText(q?.text);
    if (text && Number.isInteger(q.x) && Number.isInteger(q.y) && w.inb(q.x, q.y) && !spots.has(q.y * n + q.x)) { spots.add(q.y * n + q.x); w.signs.push({ x: q.x, y: q.y, text }); }
  }

  if (!obj.state || typeof obj.state !== 'object' || Array.isArray(obj.state)) bad('stato della città');
  const s = plain(obj.state), size = Object.keys(SIZES).find(k => SIZES[k] === n), int = (v, a, b, d) => (Number.isInteger(v) && v >= a && v <= b ? v : d);
  s.year = int(s.year, 1900, 9999, 1950); s.month = int(s.month, 0, 11, 0); s.day = int(s.day, 1, 30, 1); s.totalDays = int(s.totalDays, 0, 4e6, 0); s.speed = int(s.speed, 0, 3, 1);
  if (!DIFFICULTY[s.difficulty]) s.difficulty = 'normal';
  s.name = cleanText(s.name, 40) || 'Poggiomare'; s.mayor = cleanText(s.mayor, 40) || 'Sindaco';
  if (typeof s.seed !== 'number' && typeof s.seed !== 'string') s.seed = 1;
  s.size = size;
  const fresh = createInitialState({ size, seed: s.seed, year: Number.isInteger(s.startYear) ? s.startYear : s.year, difficulty: s.difficulty, name: s.name, mayor: s.mayor, sandbox: !!s.sandbox });
  tidy(conform(s, fresh), fresh);
  const spot = u => u && typeof u === 'object' && Number.isFinite(u.x) && Number.isFinite(u.y);
  for (const k of ['police', 'fire', 'medic']) s.units[k] = (Array.isArray(s.units[k]) ? s.units[k] : []).filter(spot).slice(0, 200);
  s.disasters = s.disasters.filter(d => spot(d) && validDisaster(d, n)).slice(0, 12);

  let rng;
  try { rng = new RNG(1).setState(obj.rng); } catch { bad('stato casuale'); }
  const game = new Game(w, s, rng);
  game.acc = Number.isFinite(obj.acc) ? Math.max(0, Math.min(1e4, obj.acc)) : 0;
  try {
    game.sim.monthlyFactors?.(true); // fills the ordinance effects, so that the template below is complete
    const fresh = game.sim.serialize?.();
    game.sim.restore?.(obj.sim && typeof obj.sim === 'object' && fresh ? conform(compact(plain(obj.sim)), fresh) : null);
  } catch { bad('dati della simulazione'); }
  // Undelivered utility changes are recomputed only when they were pending, so that a round trip is exact.
  game.utilDirty = obj.utilDirty !== false; game.knowLinks();
  return game;
}

const NEEDS = { // numeric fields each evolving disaster relies on
  fire: [], flood: ['base', 'peak', 'until', 'level'], tornado: ['vx', 'vy', 'until', 'radius'], quake: ['until', 'shock'], storm: ['radius', 'until', 'level', 'reach'], riot: ['crowd', 'until', 'radius'],
  toxic: ['vx', 'vy', 'strength', 'until'], meltdown: ['radius', 'until', 'a'], volcano: ['until', 'grow'], landslide: ['until'], blackout: ['until'], sirocco: ['until'], bloom: ['strength', 'first', 'netted'], adrift: ['tx', 'ty', 'sx', 'sy', 'until', 'tow'],
};
function validDisaster(d, n) {
  if (!Object.hasOwn(NEEDS, d.type) || !Number.isInteger(d.id) || !Number.isInteger(d.days)) return false;
  if (!NEEDS[d.type].every(k => Number.isFinite(d[k])) || (d.radius !== undefined && !(d.radius >= 0 && d.radius <= 40))) return false;
  if (Math.abs(d.x) > 4 * n || Math.abs(d.y) > 4 * n) return false;
  const tile = i => Number.isInteger(i) && i >= 0 && i < n * n, on = Number.isInteger(d.x) && Number.isInteger(d.y) && d.x >= 0 && d.y >= 0 && d.x < n && d.y < n;
  if (d.type === 'volcano') return on && Array.isArray(d.flows) && d.flows.every(tile);
  if (d.type === 'landslide') return Array.isArray(d.path) && d.path.length > 0 && d.path.every(tile);
  if (d.type === 'bloom') return on && d.first > 0;
  if (d.type === 'riot') return on;
  if (d.type === 'adrift') return d.tx >= 0 && d.ty >= 0 && d.tx < n && d.ty < n && d.until > 0;
  if (d.type === 'flood') return on && d.peak <= 6;
  if (d.type === 'storm') return d.reach <= 12;
  return true;
}

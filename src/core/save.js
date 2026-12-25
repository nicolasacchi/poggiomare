// Compact, versioned, validated saves. Layers are run-length encoded and stored as base64; everything else is plain JSON.
import { World, LAYERS } from './world.js';
import { SIZES, MAX_HEIGHT, DIFFICULTY, NET, WATER } from './constants.js';
import { buildingDef } from './catalog.js';
import { RNG } from './rng.js';
import { slopesValid } from './terrain.js';
import { cleanText, MAX_SIGNS, MAX_TREES } from './commands.js';
import { createInitialState } from './sim/index.js';

export const SAVE_FORMAT = 'poggiomare', SAVE_VERSION = 1;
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
    if (v === undefined) obj[k] = plain(t);
    else if (t !== null && kind(v) !== kind(t)) { if (!(k === 'seed')) obj[k] = plain(t); } else if (kind(t) === 'object' && v) conform(v, t);
    else if (kind(t) === 'array' && t.length && typeof t[0] === 'number') { if (v.length !== t.length || v.some(q => typeof q !== 'number')) obj[k] = t.slice(); }
  }
  return obj;
}

export function saveGame(game) {
  const { world: w, state: s } = game, layers = {};
  // must come first: the simulation completes the running day before describing itself
  const sim = plain(game.sim.serialize?.() ?? null);
  for (const k of STORED) layers[k] = encodeArray(w[k]);
  return {
    format: SAVE_FORMAT, version: SAVE_VERSION,
    meta: { name: s.name, mayor: s.mayor, year: s.year, month: s.month, day: s.day, population: s.population, funds: s.funds, size: w.size, scenario: s.scenario?.id ?? null },
    world: { size: w.size, seaLevel: w.seaLevel, nextId: w.nextId, height: encodeArray(w.height), layers, buildings: [...w.buildings.values()].map(b => plain(b)), signs: w.signs.map(q => ({ ...q })) },
    state: plain(s), rng: game.rng.getState(), acc: game.acc, utilDirty: game.utilDirty, sim,
  };
}

/** Rebuilds a game from untrusted data; throws SaveError with an Italian message when it cannot be trusted. */
export function loadGame(obj, Game) {
  if (typeof obj === 'string') { try { obj = JSON.parse(obj); } catch { bad('il file non è leggibile'); } }
  if (!obj || typeof obj !== 'object' || obj.format !== SAVE_FORMAT) bad('non è una partita di Poggiomare');
  if (!Number.isInteger(obj.version) || obj.version < 1) bad('versione sconosciuta');
  if (obj.version > SAVE_VERSION) bad('creato da una versione più recente del gioco');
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
  for (let i = 0; i < n * n; i++) if (w.net[i] && w.water[i] && !(w.net[i] & NET.BRIDGE)) bad('strade sull\'acqua');

  if (!Array.isArray(src.buildings) || src.buildings.length > n * n) bad('elenco degli edifici');
  let top = 0;
  for (const raw of src.buildings) {
    const def = raw && typeof raw === 'object' && typeof raw.type === 'string' && raw.type.length < 24 ? buildingDef(raw.type) : null;
    if (!def || !def.w) bad('edificio sconosciuto');
    const b = plain(raw), { id, x, y } = b;
    if (!Number.isInteger(id) || id < 1 || id > 2e9 || w.buildings.has(id)) bad('identificativo di un edificio');
    if (id < top) bad('ordine degli edifici');
    if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 || b.w !== def.w || b.h !== def.h || x + def.w > n || y + def.h > n) bad('posizione di un edificio');
    if (!Number.isFinite(b.level) || b.level < 1 || b.level > 5) b.level = 1;
    if (!Number.isInteger(b.variant) || b.variant < 0) b.variant = 0;
    for (const k of ['people', 'built', 'builtDay']) if (!Number.isFinite(b[k])) b[k] = 0;
    for (const k of ['abandoned', 'powered', 'watered']) b[k] = !!b[k];
    for (let yy = y; yy < y + b.h; yy++) for (let xx = x; xx < x + b.w; xx++) {
      const i = yy * n + xx;
      if (w.bld[i] || w.net[i] || (w.water[i] && !(def.terrain === 'waterfall' && w.water[i] === WATER.FRESH))) bad('edifici sovrapposti');
      w.bld[i] = id;
    }
    w.buildings.set(id, b); top = id;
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
  conform(s, createInitialState({ size, seed: s.seed, year: Number.isInteger(s.startYear) ? s.startYear : s.year, difficulty: s.difficulty, name: s.name, mayor: s.mayor, sandbox: !!s.sandbox }));
  const spot = u => u && typeof u === 'object' && Number.isFinite(u.x) && Number.isFinite(u.y);
  for (const k of ['police', 'fire', 'medic']) s.units[k] = (Array.isArray(s.units[k]) ? s.units[k] : []).filter(spot).slice(0, 200);
  s.disasters = s.disasters.filter(d => spot(d) && validDisaster(d, n)).slice(0, 12);

  let rng;
  try { rng = new RNG(1).setState(obj.rng); } catch { bad('stato casuale'); }
  const game = new Game(w, s, rng);
  game.acc = Number.isFinite(obj.acc) ? Math.max(0, Math.min(1e4, obj.acc)) : 0;
  try {
    const fresh = game.sim.serialize?.();
    game.sim.restore?.(obj.sim && typeof obj.sim === 'object' && fresh ? conform(plain(obj.sim), fresh) : null);
  } catch { bad('dati della simulazione'); }
  // Undelivered utility changes are recomputed only when they were pending, so that a round trip is exact.
  game.utilDirty = obj.utilDirty !== false;
  return game;
}

const NEEDS = { // numeric fields each evolving disaster relies on
  fire: [], flood: ['base', 'peak', 'until', 'level'], tornado: ['vx', 'vy', 'until', 'radius'], quake: ['until', 'shock'], storm: ['radius', 'until', 'level', 'reach'], riot: ['crowd', 'until', 'radius'],
  plane: ['tx', 'ty', 'vx', 'vy', 'fall'], toxic: ['vx', 'vy', 'strength', 'until'], meltdown: ['radius', 'until', 'a'], volcano: ['until', 'grow'], landslide: ['until'], blackout: ['until'], meteor: ['fall', 'radius'], crab: ['mood', 'until'],
};
function validDisaster(d, n) {
  if (!Object.hasOwn(NEEDS, d.type) || !Number.isInteger(d.id) || !Number.isInteger(d.days)) return false;
  if (!NEEDS[d.type].every(k => Number.isFinite(d[k])) || (d.radius !== undefined && !(d.radius >= 0 && d.radius <= 40))) return false;
  if (Math.abs(d.x) > 4 * n || Math.abs(d.y) > 4 * n) return false;
  const tile = i => Number.isInteger(i) && i >= 0 && i < n * n, on = Number.isInteger(d.x) && Number.isInteger(d.y) && d.x >= 0 && d.y >= 0 && d.x < n && d.y < n;
  if (d.type === 'volcano') return on && Array.isArray(d.flows) && d.flows.every(tile);
  if (d.type === 'landslide') return Array.isArray(d.path) && d.path.length > 0 && d.path.every(tile);
  if (d.type === 'crab') return on && Array.isArray(d.hats) && d.hats.every(t => typeof t === 'string') && Array.isArray(d.home) && d.home.length === 2 && tile(d.home[1] * n + d.home[0]) && d.home[0] < n;
  if (d.type === 'riot') return on;
  if (d.type === 'plane') return d.tx >= 0 && d.ty >= 0 && d.tx < n && d.ty < n && d.fall <= 10;
  if (d.type === 'flood') return on && d.peak <= 6;
  if (d.type === 'storm') return d.reach <= 12;
  return true;
}

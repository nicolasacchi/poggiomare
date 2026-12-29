// The picture of a city that lives on the server: how it is told and how it is kept. CityStream remembers what it has said and says the rest; Mirror keeps the same
// world and state the renderer and the interface read, without the engine. No Node and no DOM: server, page and tests share it. The messages are in city-protocol.js.
//
//   server   s = new CityStream(game, { epoch, audience })   one for the members and, when somebody looks, one for the visitors
//            s.frame({ live })   -> a message `f` or `land`, or null when nothing has changed. live: look also at power, water, traffic and every building
//            s.whole()           -> the message `city` as of s.rev; add you and people
//            s.watch(layers)     the data maps anybody has open; s.map(layer) -> `m` whole, for who has just opened it; s.maps() -> [`m`], what has changed, for all of them
//            s.follow(game)      the same city in another object (Game.widen)          s.digest()          s.dispose()
//   page     m = new Mirror(city, { emit, max })   m.world  m.state  m.fields  m.apply(message)  m.map(message)  m.adopt(city)  m.digest()
import { World, building } from '../core/world.js';
import { unpackSteps, moveSteps, whole as run } from '../core/pack.js';
import { Told, rowsOf } from './told.js';
import { frameFor, WIDEST } from '../core/frame.js';
import { SIZES, SEA_LEVEL } from '../core/constants.js';
import { createInitialState } from '../core/sim/state.js';
import { MAP_LAYERS, LIVE_LAYERS, DATA_LAYERS, MODERN_LAYERS, BUILDING_FIELDS, PUBLIC_BUILDING, KEPT_STATE, PUBLIC_STATE, MEMBER_EVENTS, VISITOR_EVENTS, LIMITS, WIDE, MAY_LACK, MEMBER_STATE } from './city-protocol.js';
import { veiled } from '../core/life/desk-kinds.js';
import { SHAPES, SLOTS } from '../core/life/shapes.js';
import { move, placed } from '../core/life/shape.js';

export class StreamError extends Error { constructor(m) { super('Quadro della città non valido: ' + m); this.name = 'StreamError'; } }
const bad = m => { throw new StreamError(m); };
const plain = v => (v === undefined ? undefined : JSON.parse(JSON.stringify(v))), isObj = v => v !== null && typeof v === 'object';
const DRAWN = new Set([...MAP_LAYERS, ...LIVE_LAYERS]), MODERN = new Set(MODERN_LAYERS), KEPT = new Set(KEPT_STATE), AT = Object.fromEntries(BUILDING_FIELDS.map((k, i) => [k, i]));
/** What a tile holds before anybody has told anything about it, as in a new World. */
const blankOf = k => (k === 'growth' ? 128 : k === 'height' ? SEA_LEVEL + 1 : 0);

// ------------------------------------------------------------------------------------------------ numbers of a layer
/** Changes from `old` to `now`, both of the same length, and brings `old` up to date: [gap, count, value * count, ...]; a negative count is a run of one value. */
export function diffLayer(old, now) {
  const out = [], n = now.length; let last = 0;
  for (let i = 0; i < n;) {
    if (old[i] === now[i]) { i++; continue; }
    let j = i + 1, same = 0; while (j < n && same < 3) { if (old[j] === now[j]) same++; else same = 0; j++; } j -= same; // short equal stretches cost less told than skipped
    let flat = true; for (let k = i + 1; k < j; k++) if (now[k] !== now[i]) { flat = false; break; }
    if (flat && j - i > 2) out.push(i - last, i - j, now[i]); else { out.push(i - last, j - i); for (let k = i; k < j; k++) out.push(now[k]); }
    for (let k = i; k < j; k++) old[k] = now[k]; last = i = j;
  }
  return out;
}
/** Walks the changes: put(first, value) for every tile. Refuses what does not fit in `length` tiles. */
export function eachChange(d, length, put) {
  let i = 0;
  for (let p = 0; p < d.length;) {
    const gap = d[p++]; let c = d[p++]; if (!Number.isInteger(gap) || gap < 0 || !Number.isInteger(c) || !c || (i += gap) + Math.abs(c) > length) bad('cambiamenti fuori misura');
    if (c < 0) { const v = d[p++]; if (!Number.isInteger(v)) bad('valori mancanti'); for (c = -c; c > 0; c--) put(i++, v); } else { if (p + c > d.length) bad('valori mancanti'); for (; c > 0; c--) { const v = d[p++]; if (!Number.isInteger(v)) bad('valori mancanti'); put(i++, v); } }
  }
}
export function runs(a) { const o = []; for (let i = 0; i < a.length;) { let j = i + 1; while (j < a.length && a[j] === a[i]) j++; o.push(j - i, a[i]); i = j; } return o; }
export function unrun(d, a) {
  let i = 0; for (let p = 0; p < d.length; p += 2) { const c = d[p], v = d[p + 1]; if (!Number.isInteger(c) || c < 1 || i + c > a.length || !Number.isInteger(v)) bad('strato fuori misura'); a.fill(v, i, i += c); }
  if (i !== a.length) bad('strato incompleto'); return a;
}

// ------------------------------------------------------------------------------------------------ plain data
/** Deep equality of plain JSON. */
export function same(a, b) {
  if (a === b) return true; if (!isObj(a) || !isObj(b) || Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a)) { if (a.length !== b.length) return false; for (let i = 0; i < a.length; i++) if (!same(a[i], b[i])) return false; return true; }
  const k = Object.keys(a); if (k.length !== Object.keys(b).length) return false; for (const q of k) if (!Object.hasOwn(b, q) || !same(a[q], b[q])) return false; return true;
}
/** What leads from a to b, both plain JSON: undefined = nothing, [v] = replace, [drop, tail, 1] = a list that moved on, 0 = remove (inside an object), { k: ... } = go inside. */
export function diff(a, b) {
  if (a === b) return undefined; if (!isObj(a) || !isObj(b) || Array.isArray(a) !== Array.isArray(b)) return [b];
  if (Array.isArray(b)) {
    if (same(a, b)) return undefined;
    for (let drop = 0; drop <= 40 && drop < a.length; drop++) { const left = a.length - drop; if (left > b.length) continue; let ok = true; for (let i = 0; i < left && ok; i++) ok = same(a[i + drop], b[i]); if (ok) return [drop, b.slice(left), 1]; }
    return [b];
  }
  let o; for (const k in b) { const d = Object.hasOwn(a, k) ? diff(a[k], b[k]) : [b[k]]; if (d !== undefined) (o ||= {})[k] = d; } for (const k in a) if (!Object.hasOwn(b, k)) (o ||= {})[k] = 0; return o;
}
const POISON = new Set(['__proto__', 'constructor', 'prototype']);
/** Carries it out; the value returned takes the place of `a`, which may have been changed inside. */
export function patch(a, d) {
  if (d === undefined) return a;
  if (Array.isArray(d)) { if (d.length === 1) return d[0]; if (d.length !== 3 || !Array.isArray(a) || !Array.isArray(d[1]) || !(d[0] >= 0 && d[0] <= a.length)) bad('elenco'); return a.slice(d[0]).concat(d[1]); }
  if (!isObj(d) || !isObj(a) || Array.isArray(a)) bad('stato'); for (const k in d) if (POISON.has(k)) bad('stato'); else if (d[k] === 0) delete a[k]; else a[k] = patch(a[k], d[k]); return a;
}
/** Only what the tree allows, see PUBLIC_STATE. */
export function allowed(v, tree) {
  if (tree === true) return v; if (Array.isArray(tree)) return Array.isArray(v) ? v.map(q => allowed(q, tree[0])) : undefined; if (!isObj(v) || Array.isArray(v)) return undefined;
  const o = {}, every = tree['*']; if (every !== undefined) { for (const k in v) { const q = allowed(v[k], every); if (q !== undefined) o[k] = q; } return o; } for (const k in tree) if (Object.hasOwn(v, k)) { const q = allowed(v[k], tree[k]); if (q !== undefined) o[k] = q; } return o;
}
/** What a visitor is not told keeps the quiet value of a new city, so that whoever reads the state finds the shape it expects. */
function fill(v, blank) { if (v === undefined) return blank; if (isObj(v) && !Array.isArray(v) && isObj(blank) && !Array.isArray(blank)) for (const k in blank) v[k] = fill(v[k], blank[k]); return v; }

// ------------------------------------------------------------------------------------------------ places and names
/** Parts of the state that name a tile: the same ones rename() of src/core/save.js moves. A key missing here is caught by the test that compares the stream with a save. */
const MOVING = SLOTS.filter(k => placed(SHAPES[k])), PLACED = new Set(['news', 'offers', 'pledges', 'scenario', 'units', 'disasters', 'modern', 'edition', ...MOVING]);
const step = (v, by) => { v += by; return Number.isInteger(v) ? v : Math.round(v * 1e6) / 1e6; }; // as in a save: sums of fractions leave crumbs
const shift = (q, dx, dy) => { if (isObj(q) && Number.isFinite(q.x) && Number.isFinite(q.y)) { q.x = step(q.x, dx); q.y = step(q.y, dy); } return q; }, all = (l, dx, dy) => { if (Array.isArray(l)) for (const q of l) shift(q, dx, dy); };
/** Moves one key of the state, in place. index: the new number of a tile. */
export function moveState(key, v, dx, dy, index) {
  if (!isObj(v)) return v;
  switch (key) {
    case 'news': case 'pledges': all(v, dx, dy); break;
    case 'offers': for (const q of v) { shift(q, dx, dy); shift(q?.data, dx, dy); } break;
    case 'scenario': shift(v.spot, dx, dy); break;
    case 'units': for (const k in v) all(v[k], dx, dy); break;
    case 'modern': shift(v.mem?.survey?.dataAt, dx, dy); break;
    case 'edition': all(v.articles, dx, dy); all(v.briefs, dx, dy); break;
    case 'disasters': for (const d of v) {
      shift(d, dx, dy); for (const [a, b] of [['tx', 'ty'], ['sx', 'sy']]) if (Number.isFinite(d[a]) && Number.isFinite(d[b])) { d[a] = step(d[a], dx); d[b] = step(d[b], dy); }
      for (const k of ['flows', 'path']) if (Array.isArray(d[k])) d[k] = d[k].map(index); if (Array.isArray(d.trail)) d.trail = d.trail.map(([x, y]) => [step(x, dx), step(y, dy)]);
    } break;
    default: if (MOVING.includes(key)) move(v, SHAPES[key], dx, dy, index);
  }
  return v;
}
const landOf = w => ({ x0: w.x0 - w.ox, y0: w.y0 - w.oy, w: w.x1 - w.x0, h: w.y1 - w.y0 }), sameLand = (a, b) => a.x0 === b.x0 && a.y0 === b.y0 && a.w === b.w && a.h === b.h;
/** Whether a place is written exactly like its name: then nothing has to be moved. */
const plainPlaces = w => !w.ox && !w.oy && !w.x0 && !w.y0 && w.x1 === w.size;
/** The epoch after the land has grown: made from the old one and from the new land, so that both streams of a city arrive at the same. */
export function nextEpoch(epoch, l) { const [a, b] = hashText(`${epoch}:${l.x0},${l.y0},${l.w},${l.h}`); return hex(a) + hex(b); }
export function newEpoch() { return [...globalThis.crypto.getRandomValues(new Uint32Array(4))].map(hex).join(''); }

/** The layer cut to the land. Heights belong to corners: one more column and one more row. */
function crop(a, w, corners) {
  const e = corners ? 1 : 0, n = w.size + e, W = w.x1 - w.x0 + e, H = w.y1 - w.y0 + e; if (!w.x0 && !w.y0 && W === n) return a.length === W * H ? a : a.subarray(0, W * H);
  const o = new a.constructor(W * H); for (let y = 0; y < H; y++) { const at = (w.y0 + y) * n + w.x0; o.set(a.subarray(at, at + W), y * W); } return o;
}
// ------------------------------------------------------------------------------------------------ digest
const hex = v => (v >>> 0).toString(16).padStart(8, '0');
function hashText(t, a = 2166136261, b = 5381) { for (let i = 0; i < t.length; i++) { const c = t.charCodeAt(i); a = Math.imul(a ^ c, 16777619); b = (Math.imul(b, 33) + c) | 0; } return [a, b]; }
function hashNumbers(l, a, b) { for (let i = 0; i < l.length; i++) { const c = l[i]; a = Math.imul(a ^ (c & 65535), 16777619); a = Math.imul(a ^ (c >>> 16), 16777619); b = (Math.imul(b, 33) + c) | 0; } return [a, b]; }
const sorted = v => (Array.isArray(v) ? v.map(sorted) : isObj(v) ? Object.fromEntries(Object.keys(v).sort().map(k => [k, sorted(v[k])])) : v);
/** Two copies of the same picture have the same digest; a land that marks nothing as laid by the province (own) is like one without that layer, which appears only when the land grows. layer(k): the numbers of the land or null; records: buildings by id; state: in names. */
function digestOf({ land, sea, layer, records, state, signs }) {
  let h = hashText(JSON.stringify([land.x0, land.y0, land.w, land.h, sea, signs])); for (const k of [...MAP_LAYERS, ...LIVE_LAYERS]) { const l = layer(k); h = hashText(k, ...h); if (l && (!MAY_LACK.has(k) || l.some(v => v))) h = hashNumbers(l, ...h); }
  for (const r of records) h = hashText(JSON.stringify(r), ...h); for (const k of Object.keys(state).sort()) h = hashText(k + JSON.stringify(sorted(state[k])), ...h); return hex(h[0]) + hex(h[1]);
}

// ------------------------------------------------------------------------------------------------ the server side
/** The last things said, so that who comes back after a short absence gets only what is missing. */
export class Ring {
  constructor(size = LIMITS.ring) { this.size = size; this.list = []; this.last = 0; }
  push(rev, item) { if (this.list.length && rev !== this.last + 1) this.list = []; this.list.push(item); this.last = rev; if (this.list.length > this.size) this.list.shift(); }
  clear() { this.list = []; }
  /** Everything after `rev`, oldest first; null when it has already been forgotten. now: the rev of the stream. */
  after(rev, now = this.last) { if (rev === now) return []; const first = this.last - this.list.length; return this.list.length && now === this.last && rev >= first && rev < now ? this.list.slice(rev - first) : null; }
}

/** Fractions are told to the thousandth: nobody sees more, and they would change at every look. */
const tidy = v => (typeof v === 'number' ? (Number.isInteger(v) ? v : Number.isFinite(v) ? Math.round(v * 1000) / 1000 : null) : v ?? null);
/** The values of BUILDING_FIELDS, in that order. Written out because there are thousands of buildings to look at, and reading a field by a computed name takes ten times as long. */
export function readBuilding(b, ox, oy, o) {
  o[0] = b.id; o[1] = b.type; o[2] = b.x - ox; o[3] = b.y - oy; o[4] = b.w; o[5] = b.h; o[6] = b.level; o[7] = b.variant; o[8] = b.built; o[9] = b.builtDay; o[10] = b.abandoned; o[11] = b.powered; o[12] = b.watered; o[13] = b.people;
  o[14] = b.sector; o[15] = b.homes; o[16] = b.site; o[17] = b.fill; o[18] = b.progress; o[19] = b.output; o[20] = b.dir; o[21] = b.pick; o[22] = b.pace; o[23] = b.legacy; o[24] = b.decay; o[25] = b.guard; o[26] = b.restored; o[27] = b.illegal; o[28] = b.slope; o[29] = b.shut; o[30] = b.trade; return o;
}
const sheet = new Array(BUILDING_FIELDS.length), BAND = 1 << 20 /* tiles looked at in turn on a wide land, besides what the game says it has touched */, EVENTS = { members: new Set(MEMBER_EVENTS), visitors: new Set(VISITOR_EVENTS) }, MAX_EVENTS = 200;

export class CityStream {
  constructor(game, { epoch = newEpoch(), audience = 'members' } = {}) {
    if (!EVENTS[audience]) throw new Error('unknown audience'); this.audience = audience; this.epoch = epoch; this.past = []; this.rev = 0; this.watched = new Set(); this.events = []; this.dirty = new Set(); this.touched = []; this.turn = { town: 0, land: 0 };
    const open = new Set(audience === 'visitors' ? PUBLIC_BUILDING : BUILDING_FIELDS); this.shown = BUILDING_FIELDS.map(k => open.has(k)); this.follow(game); this.start();
  }
  get visitors() { return this.audience === 'visitors'; }
  /** From now on the city is this object. The places may differ, the names do not. */
  follow(game) {
    this.off?.(); this.game = game; this.relief = this.sweep = true; const pass = EVENTS[this.audience];
    const off = [game.on('building', e => { if (e?.b) this.dirty.add(e.b.id); }), game.on('terrain', r => { this.relief = true; this.touch(r); }), game.on('tiles', r => this.touch(r)), game.on('*', (k, p) => { if (pass.has(k)) { this.events.push([k, this.payload(k, p)]); if (this.events.length > MAX_EVENTS) this.events.shift(); } })];
    this.off = () => { off.forEach(f => f()); this.off = null; };
  }
  dispose() { this.off?.(); }
  get wide() { return this.land.w * this.land.h > WIDE; }
  /** What the game has just changed, from places to names. */
  touch(r) {
    const w = this.game.world, c = (v, a, b) => Math.max(a, Math.min(b, v)), q = r?.x0 === undefined ? { x0: w.x0, y0: w.y0, x1: w.x1, y1: w.y1 } : { x0: c(r.x0, w.x0, w.x1), y0: c(r.y0, w.y0, w.y1), x1: c(r.x1 + 1, w.x0, w.x1), y1: c(r.y1 + 1, w.y0, w.y1) };
    this.touched.push({ x0: q.x0 - w.ox, y0: q.y0 - w.oy, x1: q.x1 - w.ox, y1: q.y1 - w.oy }); if (this.touched.length > 100) this.touched = [this.touched.reduce((a, b) => ({ x0: Math.min(a.x0, b.x0), y0: Math.min(a.y0, b.y0), x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1) }))];
  }
  /** The part of the land to look at this time: all of it as long as it is small. On a wide one what has been touched, what has just joined (was: the land before), and a band of the town and one of the country in turn. */
  part(was) {
    const l = this.land, all = { x0: l.x0, y0: l.y0, x1: l.x0 + l.w, y1: l.y0 + l.h }, R = this.touched; this.touched = []; if (!this.wide) return [all];
    if (was) R.push({ ...all, y1: was.y0 }, { ...all, y0: was.y0 + was.h }, { ...all, x1: was.x0 }, { ...all, x0: was.x0 + was.w });
    const band = (k, b, size) => { const h = b.y1 - b.y0, n = Math.max(8, Math.ceil(size / (b.x1 - b.x0))), y = this.turn[k] >= h ? 0 : this.turn[k]; this.turn[k] = y + n; R.push({ ...b, y0: b.y0 + y, y1: Math.min(b.y1, b.y0 + y + n) }); }; band('town', this.town(), BAND); band('land', all, BAND >> 2); return R;
  }
  /** Where the simulation works, in names: nothing else changes by itself. */
  town() { const { ox, oy } = this.game.world, w = this.game.world, a = this.game.sim?.area || w; return { x0: a.x0 - ox, y0: a.y0 - oy, x1: a.x1 - ox, y1: a.y1 - oy }; }
  /** Brings what has been said about a layer up to date over `rows`; the changes, or null. */
  look(k, rows, quiet = false) {
    const a = this.source(k), w = this.game.world, e = k === 'height' ? 1 : 0, l = this.land, n = w.size + e;
    if (!a) { const old = MAY_LACK.has(k) && this.old[k]; if (!old) return null; delete this.old[k]; return old.look(new Uint8Array(n * n), w.oy * n + w.ox, n, rowsOf([{ x0: l.x0, y0: l.y0, x1: l.x0 + l.w, y1: l.y0 + l.h }]), l, quiet); } // a layer that is gone: whatever was told of it is empty, and it is told once
    return (this.old[k] ??= new Told(a.constructor, blankOf(k))).look(a, w.oy * n + w.ox, n, rows, e ? { x0: l.x0, y0: l.y0, w: l.w + 1 } : l, quiet);
  }
  rows(rects, k) { return rowsOf(k === 'height' ? rects.map(r => ({ ...r, x1: r.x1 + 1, y1: r.y1 + 1 })) : rects); }
  /** The layers of a wide land are read for the first time in slices, when the first picture is written. */
  *first() { const l = this.land; while (this.unread.length) { const k = this.unread.pop(), H = l.h + (k === 'height' ? 1 : 0), n = Math.max(8, Math.ceil(BAND / l.w)); for (let y = 0; y < H; y += n) { this.look(k, rowsOf([{ x0: l.x0, y0: l.y0 + y, x1: l.x0 + l.w + (k === 'height' ? 1 : 0), y1: l.y0 + Math.min(H, y + n) }]), true); yield; } } }

  start() {
    const w = this.game.world; this.land = landOf(w); this.sea = w.seaLevel; this.old = {}; this.unread = [...DRAWN].filter(k => this.source(k)); if (!this.wide) run(this.first());
    this.told = new Map(); for (const b of w.buildings.values()) this.told.set(b.id, this.record(b)); this.said = new Map(); for (const [k, raw] of this.texts()) this.said.set(k, { raw, v: this.named(k, raw) }); this.signs = JSON.stringify(this.signsNow());
    this.relief = this.sweep = false; this.dirty.clear(); this.events = []; this.touched = [];
  }
  source(k) { const g = this.game; return MODERN.has(k) ? g.sim?.modern?.fields?.[k] || null : g.world[k] || null; }
  record(b) { const { ox, oy } = this.game.world; return readBuilding(b, ox, oy, new Array(BUILDING_FIELDS.length)).map((v, i) => (this.shown[i] ? tidy(v) : null)); }
  signsNow() { const { signs, ox, oy } = this.game.world; return signs.map(q => ({ x: q.x - ox, y: q.y - oy, text: q.text })); }
  *texts() {
    const s = this.game.state, tree = this.visitors ? PUBLIC_STATE : null;
    for (const k in s) { if (KEPT.has(k) || (tree && !Object.hasOwn(tree, k))) continue; const raw = JSON.stringify(tree ? allowed(s[k], tree[k]) : MEMBER_STATE[k] ? allowed(k === 'desk' ? veiled(s[k]) : s[k], MEMBER_STATE[k]) : s[k]); if (raw !== undefined) yield [k, raw]; }
  }
  /** The value of a key of the state, with names for places. */
  named(k, raw) { const v = JSON.parse(raw), w = this.game.world; if (!PLACED.has(k) || plainPlaces(w)) return v; return moveState(k, v, -w.ox, -w.oy, i => w.rank(i)); }
  payload(k, p) {
    if (p === undefined || p === null) return null; const { ox, oy } = this.game.world, { b, scenario, ...q } = isObj(p) ? p : { value: p }, o = plain(q);
    shift(o, -ox, -oy); shift(o.data, -ox, -oy); if (b) o.b = b.id; return o; // the page has both the building and the scenario already
  }

  /** What has changed since the last time, or null. live: also what is looked at only every couple of seconds. */
  frame({ live = false } = {}) {
    const g = this.game, w = g.world, f = {}, land = landOf(w), was = this.land, grew = !sameLand(land, was); let some = grew; live ||= this.sweep; if (this.unread.length) run(this.first());
    if (grew) { if (land.x0 > was.x0 || land.y0 > was.y0 || land.x0 + land.w < was.x0 + was.w || land.y0 + land.h < was.y0 + was.h) throw new Error('the land of a running city can only grow'); this.land = land; this.past.push(this.epoch); if (this.past.length > 40) this.past.shift(); this.epoch = nextEpoch(this.epoch, land); }
    const L = {}, rects = this.part(grew ? was : null), tiles = this.rows(rects), look = k => { const d = this.look(k, k === 'height' ? this.rows(rects, k) : tiles); if (d) { L[k] = d; some = true; } };
    for (const k of MAP_LAYERS) if (k !== 'height' || live || grew || this.relief) look(k); if (live || grew) for (const k of LIVE_LAYERS) look(k); this.relief = this.sweep = false; for (const k in L) { f.L = L; break; }

    const gone = [], come = [], other = [], { shown } = this, check = b => { // compared field by field: a town has thousands of buildings and few change
      const old = this.told.get(b.id); if (!old) { const now = this.record(b); this.told.set(b.id, now); come.push(now.slice()); return; }
      readBuilding(b, w.ox, w.oy, sheet); let c = null; for (let i = 1; i < sheet.length; i++) if (old[i] !== sheet[i] && shown[i]) { const v = tidy(sheet[i]); if (old[i] !== v) { (c ||= [b.id]).push(i, v); old[i] = v; } } if (c) other.push(c);
    };
    if (live) { for (const id of this.told.keys()) if (!w.buildings.has(id)) gone.push(id); for (const b of w.buildings.values()) check(b); } else for (const id of this.dirty) { const b = w.buildings.get(id); if (b) check(b); else if (this.told.has(id)) gone.push(id); }
    this.dirty.clear(); for (const id of gone) this.told.delete(id); if (gone.length) f.r = gone; if (come.length) f.a = come; if (other.length) f.c = other; some ||= !!(gone.length || come.length || other.length);

    const S = {}, seen = new Set(); let state = false;
    for (const [k, raw] of this.texts()) {
      seen.add(k); const o = this.said.get(k); if (o && o.raw === raw && !(grew && PLACED.has(k))) continue; const v = this.named(k, raw), d = o ? diff(o.v, v) : [v]; this.said.set(k, { raw, v }); if (d !== undefined) { S[k] = d; state = true; }
    }
    for (const k of this.said.keys()) if (!seen.has(k)) { this.said.delete(k); S[k] = 0; state = true; } if (state) { f.S = S; some = true; }
    const signs = this.signsNow(), t = JSON.stringify(signs); if (t !== this.signs) { this.signs = t; f.signs = signs; some = true; } if (this.events.length) { f.e = this.events; this.events = []; some = true; }
    if (!some) return null; this.rev++; const head = { t: grew ? 'land' : 'f', rev: this.rev, day: g.state.totalDays }; if (grew) Object.assign(head, { epoch: this.epoch, land, grows: !!g.horizon }); return Object.assign(head, f);
  }
  /** Whether a page that stopped in this epoch can go on from there: now, or before the land grew. The frames it has missed tell it so. */
  knows(epoch) { return epoch === this.epoch || this.past.includes(epoch); }
  /** Everything said so far, for somebody who arrives now: the frames that follow go on from here. Data maps are asked for with `watch`. */
  whole() {
    run(this.first()); const layers = {}; for (const k of DRAWN) if (this.old[k]) { const e = k === 'height' ? 1 : 0; layers[k] = this.wide ? run(this.old[k].pack(this.land, e)) : this.old[k].list(this.land, e); } const state = {}; for (const [k, o] of this.said) state[k] = o.v;
    return { ...this.head(), layers, buildings: this.records(), state, signs: JSON.parse(this.signs) };
  }
  /** The text of whole(), in slices: a wide land takes a while to write. What is said meanwhile would not fit it: no frame() until it is over. */
  *wholeSteps() {
    yield* this.first(); const head = this.head(), { signs } = this, L = [], S = [], B = [];
    for (const k of DRAWN) if (this.old[k]) { const e = k === 'height' ? 1 : 0; L.push(this.wide ? `"${k}":"${yield* this.old[k].pack(this.land, e)}"` : `"${k}":[${this.old[k].list(this.land, e).join(',')}]`); yield; } for (const [k, o] of this.said) { S.push(`${JSON.stringify(k)}:${JSON.stringify(o.v)}`); yield; }
    const R = this.records(); yield; for (let k = 0; k < R.length; k += 500) { B.push(JSON.stringify(R.slice(k, k + 500)).slice(1, -1)); yield; }
    return `${JSON.stringify(head).slice(0, -1)},"layers":{${L.join(',')}},"buildings":[${B.join(',')}],"state":{${S.join(',')}},"signs":${signs}}`;
  }
  head() { const h = this.game.horizon; return { t: 'city', rev: this.rev, epoch: this.epoch, land: this.land, grows: !!h, ...(h ? { most: h.max } : {}), sea: this.sea }; }
  records() { return [...this.told.values()].sort((a, b) => a[0] - b[0]); } // of this stream: to be written out, not kept

  watch(layers) {
    const want = new Set(layers.filter(k => DATA_LAYERS.includes(k))); for (const k of this.watched) if (!want.has(k)) { this.watched.delete(k); delete this.old[k]; }
    for (const k of want) if (!this.watched.has(k)) this.open(k);
  }
  open(k) { const a = this.source(k), l = this.land; this.watched.add(k); this.old[k] = new Told(a?.constructor || Uint8Array, blankOf(k)); if (a && sameLand(l, landOf(this.game.world))) this.look(k, rowsOf([{ x0: l.x0, y0: l.y0, x1: l.x0 + l.w, y1: l.y0 + l.h }]), true); }
  map(k) { if (!DATA_LAYERS.includes(k)) return null; if (!this.watched.has(k)) this.open(k); return { t: 'm', layer: k, whole: true, d: this.wide ? run(this.old[k].pack(this.land)) : this.old[k].list(this.land) }; }
  /** Call it after frame(): the maps count by the land of the last frame. */
  maps() { const w = this.game.world, out = []; if (!sameLand(this.land, landOf(w))) return out; const l = this.land, rows = rowsOf([this.wide ? this.town() : { x0: l.x0, y0: l.y0, x1: l.x0 + l.w, y1: l.y0 + l.h }]); for (const k of this.watched) { const d = this.look(k, rows); if (d) out.push({ t: 'm', layer: k, d }); } return out; }
  /** Of what has been said up to rev. */
  digest() { run(this.first()); const state = {}; for (const [k, o] of this.said) state[k] = o.v; return digestOf({ land: this.land, sea: this.sea, layer: k => this.old[k]?.flat(this.land, k === 'height' ? 1 : 0), records: this.records(), state, signs: JSON.parse(this.signs) }); }
}
/** The digest of a running game as it is now, for comparing a mirror with the truth and not with what has been said about it. */
export function digestOfGame(game, audience = 'members') { const s = new CityStream(game, { epoch: 'confronto', audience }); s.dispose(); return s.digest(); }

// ------------------------------------------------------------------------------------------------ the page side
const VISIBLE = new Set(['type', 'x', 'y', 'w', 'h', 'level', 'variant', 'abandoned', 'sector', 'homes', 'site', 'dir', 'pick', 'pace', 'decay', 'guard', 'restored', 'illegal', 'slope', 'shut', 'trade'].map(k => AT[k])), FOOT = new Set([AT.x, AT.y, AT.w, AT.h]); // the game itself is silent about the others
const NEWS = 20, STRIP = 32;

export class Mirror {
  /** emit(event, payload): the events of Game, after every message, when everything is in its place. max: widest frame to lay the land in; visitor: fill in what is not told. */
  constructor(city, { emit = () => {}, max = WIDEST, visitor = !!city.you?.visitor } = {}) { this.emit = emit; this.max = max; this.visitor = visitor; this.replace(city); }

  /** Starts over from a whole picture, with a new world. */
  replace(m) {
    this.broken = false;
    const l = m.land; if (m.most) this.max = m.most; this.land = { ...l }; this.grows = !!m.grows; this.rev = m.rev; this.epoch = m.epoch;
    this.world = this.frame(l, this.grows); const w = this.world; w.seaLevel = m.sea; this.fields = Object.fromEntries(MODERN_LAYERS.map(k => [k, new Uint8Array(w.size ** 2)]));
    for (const k of MAP_LAYERS) if (!MAY_LACK.has(k) && !m.layers[k]) bad(`manca ${k}`);
    for (const k in m.layers) { if (!DRAWN.has(k)) continue; const e = k === 'height' ? 1 : 0, a = this.layer(k); this.unpack(m.layers[k], a, e); }
    this.raw = m.state; this.state = {}; this.blank = this.visitor ? quiet(m.state) : null; for (const k of new Set([...Object.keys(m.state), ...Object.keys(this.blank || {})])) this.derive(k);
    for (const r of m.buildings) this.add(r); this.order(); this.setSigns(m.signs); this.about();
  }
  /** A whole layer, as numbers or as text, into its place. */
  unpack(d, a, e) {
    const w = this.world, W = w.x1 - w.x0 + e, H = w.y1 - w.y0 + e, n = w.size + e; if (typeof d !== 'string') return this.lay(a, unrun(d, new a.constructor(W * H)), e);
    this.painted ??= new WeakSet(); if (e || a === w.growth || this.painted.has(a)) for (let y = w.y0; y < w.y0 + H; y++) a.fill(0, y * n + w.x0, y * n + w.x0 + W); this.painted.add(a); // the text writes no zeros
    run(unpackSteps(d, a, n, w.x0, w.y0, W, H, 65535, () => bad('strato fuori misura')));
  }
  /** An empty world with this land in it. */
  frame(l, grows) { const square = l.w === l.h && !l.x0 && !l.y0; return !grows && square ? new World(l.w) : World.framed(frameFor(l.w, l.h, grows ? this.max : 0), l.w, l.h, l.x0, l.y0); }
  about() { const w = this.world, first = SIZES[this.state.size] || this.land.w; w.first = first; w.grown = this.land.w !== first || this.land.h !== first; }
  layer(k) { const w = this.world; if (MAY_LACK.has(k) && !w[k]) w[k] = new Uint8Array(w.size ** 2); return MODERN.has(k) ? this.fields[k] : w[k]; }
  /** Copies a layer cut to the land into its place. */
  lay(a, from, e) { const w = this.world, W = w.x1 - w.x0 + e, n = w.size + e; for (let y = 0; y < w.y1 - w.y0 + e; y++) a.set(from.subarray(y * W, y * W + W), (w.y0 + y) * n + w.x0); }
  derive(k) {
    let v = this.raw[k]; const w = this.world; if (PLACED.has(k) && !plainPlaces(w)) v = moveState(k, plain(v), w.ox, w.oy, i => (i < 0 ? -1 : w.nth(i)));
    if (this.blank) v = fill(v === this.raw[k] ? plain(v) : v, plain(this.blank[k])); if (v === undefined) delete this.state[k]; else this.state[k] = v;
  }
  setSigns(l) { const w = this.world; w.signs = l.map(q => ({ x: q.x + w.ox, y: q.y + w.oy, text: String(q.text) })); }

  // --- buildings
  add(r) {
    if (!Array.isArray(r) || r.length > BUILDING_FIELDS.length || !Number.isInteger(r[0])) bad('edificio'); const w = this.world, b = {}; BUILDING_FIELDS.forEach((k, i) => { b[k] = r[i] ?? undefined; }); b.x += w.ox; b.y += w.oy;
    if (typeof b.type !== 'string' || ![b.x, b.y, b.w, b.h].every(Number.isInteger) || b.w < 1 || b.h < 1 || !w.inb(b.x, b.y) || !w.inb(b.x + b.w - 1, b.y + b.h - 1)) bad('posizione di un edificio');
    const q = building(b); if (w.buildings.has(q.id)) this.foot(w.buildings.get(q.id), 0); w.buildings.set(q.id, q); this.foot(q, q.id); if (q.id >= w.nextId) w.nextId = q.id + 1; return q;
  }
  foot(b, v) { const { bld, size: n } = this.world; for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) if (v || bld[y * n + x] === b.id) bld[y * n + x] = v; }
  /** Buildings are always walked from the oldest; one that comes back after an undo goes to its old seat. */
  order() { const l = this.world.buildings; let last = 0, ok = true; for (const id of l.keys()) { if (id < last) { ok = false; break; } last = id; } if (ok) return; const s = [...l.values()].sort((a, b) => a.id - b.id); l.clear(); for (const b of s) l.set(b.id, b); }
  record(b) { const w = this.world; return BUILDING_FIELDS.map(k => (k === 'x' ? b.x - w.ox : k === 'y' ? b.y - w.oy : b[k] ?? null)); }

  // --- what arrives
  /** A frame, or a frame in which the land has grown. Throws a StreamError when it does not fit: ask for the whole picture, which adopt() lays over whatever is left. quiet: no news of the past. */
  apply(f, quiet = false) { try { return this.take(f, quiet); } catch (e) { this.broken = true; throw e; } }
  take(f, quiet) {
    const out = [], say = (e, p) => out.push([e, p]), before = this.moment(); let inner = null;
    if (f.t === 'land') { inner = this.widen(f, say); this.epoch = f.epoch; }
    const w = this.world, n = w.size, T = new Set(), R = { x0: 1e9, y0: 1e9, x1: -1, y1: -1 }, old = inner || w;
    const touch = (x, y) => { if (x >= old.x0 && y >= old.y0 && x < old.x1 && y < old.y1) T.add((y >> 3) * 4096 + (x >> 3)); }, ground = (x, y) => { if (x < old.x0 || y < old.y0 || x >= old.x1 || y >= old.y1) return; if (x < R.x0) R.x0 = x; if (x > R.x1) R.x1 = x; if (y < R.y0) R.y0 = y; if (y > R.y1) R.y1 = y; };
    let live = false;
    for (const k in f.L || {}) {
      if (!DRAWN.has(k)) continue; const e = k === 'height' ? 1 : 0, a = this.layer(k), W = w.x1 - w.x0 + e, H = w.y1 - w.y0 + e, N = n + e, map = MAP_LAYERS.includes(k); if (!map) live = true;
      eachChange(f.L[k], W * H, (i, v) => {
        const x = w.x0 + i % W, y = w.y0 + ((i / W) | 0); a[y * N + x] = v;
        if (e) { ground(x, y); ground(x - 1, y); ground(x, y - 1); ground(x - 1, y - 1); } else if (k === 'water') ground(x, y); else if (map) touch(x, y);
      });
    }
    const gone = [], come = [], other = []; for (const id of f.r || []) { const b = w.buildings.get(id); if (!b) bad('edificio sconosciuto'); w.buildings.delete(id); this.foot(b, 0); gone.push(b); }
    const moved = []; for (const c of f.c || []) {
      const b = w.buildings.get(c[0]); if (!b || !(c.length & 1)) bad('edificio sconosciuto'); let look = false, foot = false; for (let p = 1; p < c.length; p += 2) if (FOOT.has(c[p])) foot = true; if (foot) { this.foot(b, 0); moved.push(b); }
      for (let p = 1; p < c.length; p += 2) { const k = BUILDING_FIELDS[c[p]], v = c[p + 1] ?? undefined; if (!k || k === 'id') bad('campo di un edificio'); b[k] = k === 'x' ? v + w.ox : k === 'y' ? v + w.oy : v; if (VISIBLE.has(c[p])) look = true; } if (look) other.push(b);
    }
    for (const b of moved) { if (![b.x, b.y, b.w, b.h].every(Number.isInteger) || !w.inb(b.x, b.y) || !w.inb(b.x + b.w - 1, b.y + b.h - 1)) bad('posizione di un edificio'); this.foot(b, b.id); } for (const r of f.a || []) come.push(this.add(r)); if (come.length) this.order();
    const keys = []; if (f.S) { for (const k in f.S) { if (POISON.has(k)) bad('stato'); if (f.S[k] === 0) delete this.raw[k]; else this.raw[k] = patch(this.raw[k], f.S[k]); keys.push(k); this.derive(k); } } if (inner) for (const k of PLACED) if (!keys.includes(k) && k in this.raw) this.derive(k); if (f.signs) this.setSigns(f.signs); this.rev = f.rev; this.about();

    if (R.x1 >= 0) say('terrain', R); for (const b of gone) say('building', { op: 'remove', b }); for (const b of come) say('building', { op: 'add', b }); for (const b of other) say('building', { op: 'change', b });
    for (const b of [...gone, ...come]) for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) touch(x, y);
    for (const r of blocks(T)) say('tiles', { x0: Math.max(w.x0, r.x0), y0: Math.max(w.y0, r.y0), x1: Math.min(w.x1 - 1, r.x1), y1: Math.min(w.y1 - 1, r.y1) });
    if (f.signs) say('signs', w.signs); if (live) say('fields', {}); if (keys.length) say('state', { keys }); this.happened(before, say, quiet, new Set(keys)); if (!quiet) for (const e of f.e || []) this.heard(e, say);
    for (const [e, p] of out) this.emit(e, p); return this;
  }
  /** What the calendar and the troubles were before a message. */
  moment() { const s = this.state; return { day: s.totalDays, month: s.month, year: s.year, funds: s.funds, speed: s.speed, edition: s.edition?.number, news: s.news, disasters: s.disasters || [] }; }
  /** The events of the game that can be read in what has changed. */
  happened(p, say, quiet, keys) {
    const s = this.state; if (s.funds !== p.funds) say('funds', s.funds); if (s.speed !== p.speed) say('speed', s.speed); if (keys.has('weather')) say('weather', s.weather);
    const now = s.disasters || []; if (now !== p.disasters) { const was = new Map(p.disasters.map(d => [d.id, d])); for (const d of now) { say('disaster', { phase: was.has(d.id) ? 'move' : 'start', d }); was.delete(d.id); } for (const d of was.values()) say('disaster', { phase: 'end', d }); }
    if (keys.has('units')) say('dispatch', { kind: null });
    if (!quiet && s.news && s.news !== p.news) { const known = new Set((p.news || []).map(q => q.id)); for (const q of s.news.filter(q => !known.has(q.id)).slice(-NEWS)) say('news', q); } if (!quiet && s.edition && s.edition.number !== p.edition) say('edition', s.edition);
    if (s.month !== p.month || s.year !== p.year) say('month', { year: s.year, month: s.month }); if (s.year !== p.year) say('year', { year: s.year, budget: s.budget }); if (s.totalDays !== p.day) say('day', { year: s.year, month: s.month, day: s.day, totalDays: s.totalDays });
  }
  heard([k, p], say) {
    if (!isObj(p)) return say(k, p ?? undefined); if ('value' in p && Object.keys(p).length === 1) return say(k, p.value); const w = this.world, q = { ...p, ...(isObj(p.data) ? { data: { ...p.data } } : {}) }; shift(q, w.ox, w.oy); shift(q.data, w.ox, w.oy);
    if ('b' in q) { q.b = w.buildings.get(q.b); if (!q.b) return; } if (k === 'scenario') q.scenario = this.state.scenario; say(k, q);
  }
  /** The land grows inside the frame, or moves into a wider one. Returns the old rectangle, in places. */
  widen(f, say) {
    const w = this.world, l = f.land, o = { x0: w.x0, y0: w.y0, x1: w.x1, y1: w.y1 }, x0 = l.x0 + w.ox, y0 = l.y0 + w.oy, x1 = x0 + l.w, y1 = y0 + l.h; if (x0 > o.x0 || y0 > o.y0 || x1 < o.x1 || y1 < o.y1) bad('la terra non può restringersi');
    this.land = { ...l }; this.grows = !!f.grows; if (x0 < 0 || y0 < 0 || x1 > w.size || y1 > w.size) return this.reframe(l, say);
    for (const [side, a, b] of [[0, y0, o.y0], [3, x0, o.x0], [2, o.y1, y1], [1, o.x1, x1]]) for (let k = b - a, at = side === 0 || side === 3 ? b : a; k > 0; k -= STRIP) { // one strip after the other, as they were laid
      const d = Math.min(STRIP, k); if (side === 0) { w.y0 = at -= d; say('land', { side, x0: w.x0, y0: at, x1: w.x1 - 1, y1: at + d - 1 }); } else if (side === 3) { w.x0 = at -= d; say('land', { side, x0: at, y0: w.y0, x1: at + d - 1, y1: w.y1 - 1 }); }
      else if (side === 2) { say('land', { side, x0: w.x0, y0: at, x1: w.x1 - 1, y1: at + d - 1 }); w.y1 = at += d; } else { say('land', { side, x0: at, y0: w.y0, x1: at + d - 1, y1: w.y1 - 1 }); w.x1 = at += d; }
    }
    w.blank(o); return o;
  }
  /** The same city in a wider frame: a new world, places that change, one event `replaced`. */
  reframe(l, say) {
    const a = this.world, F = this.fields, w = this.world = this.frame(l, true), dx = w.ox - a.ox, dy = w.oy - a.oy, W = a.x1 - a.x0, H = a.y1 - a.y0; w.seaLevel = a.seaLevel; w.nextId = a.nextId; this.fields = {};
    const move = (from, to, e) => { for (let y = 0; y < H + e; y++) { const at = (a.y0 + y) * (a.size + e) + a.x0; to.set(from.subarray(at, at + W + e), (a.y0 + y + dy) * (w.size + e) + a.x0 + dx); } };
    const some = (from, to) => run(moveSteps(from, a.size, a.x0, a.y0, to, w.size, a.x0 + dx, a.y0 + dy, W, H));
    for (const k of [...DRAWN, ...DATA_LAYERS]) if (!MODERN.has(k) && a[k]) { if (k === 'height' || k === 'growth') move(a[k], this.layer(k), k === 'height' ? 1 : 0); else some(a[k], this.layer(k)); } for (const k of MODERN_LAYERS) some(F[k], this.fields[k] = new Uint8Array(w.size ** 2));
    for (const b of a.buildings.values()) { const q = { ...b, x: b.x + dx, y: b.y + dy }; w.buildings.set(q.id, q); this.foot(q, q.id); } w.signs = a.signs.map(q => ({ ...q, x: q.x + dx, y: q.y + dy })); for (const k of PLACED) if (k in this.raw) this.derive(k);
    say('replaced', { why: 'frame', size: w.size }); return { x0: a.x0 + dx, y0: a.y0 + dy, x1: a.x1 + dx, y1: a.y1 + dy };
  }
  /** A data map, whole or changed. */
  map(m) {
    const a = this.layer(m.layer), w = this.world, W = this.land.w, H = this.land.h; if (!a) bad('mappa sconosciuta'); if (m.whole) this.unpack(m.d, a, 0); else eachChange(m.d, W * H, (i, v) => { a[(w.y0 + ((i / W) | 0)) * w.size + w.x0 + i % W] = v; });
    this.emit('fields', { layer: m.layer });
  }
  /** Another whole picture of the same city, after an absence: only what differs is touched, so that the drawing and the camera stay. When that is not possible the world is new, and `replaced` says so. */
  adopt(m) {
    const w = this.world, l = m.land, o = this.land, fits = l.x0 <= o.x0 && l.y0 <= o.y0 && l.x0 + l.w >= o.x0 + o.w && l.y0 + l.h >= o.y0 + o.h, inside = l.x0 + w.ox >= 0 && l.y0 + w.oy >= 0 && l.x0 + w.ox + l.w <= w.size && l.y0 + w.oy + l.h <= w.size;
    if (this.broken || !fits || !inside || typeof m.layers.height === 'string' || m.sea !== w.seaLevel || m.state.size !== this.raw.size || [...MAY_LACK].some(k => w[k] && !m.layers[k])) { this.replace(m); this.emit('replaced', { why: 'picture', size: this.world.size }); return this; }
    for (const k of MAP_LAYERS) if (!MAY_LACK.has(k) && !m.layers[k]) bad(`manca ${k}`);
    const f = { t: sameLand(l, o) ? 'f' : 'land', rev: m.rev, epoch: m.epoch, land: l, grows: m.grows, L: {}, r: [], a: [], c: [], S: {}, signs: m.signs }, box = { size: w.size, x0: l.x0 + w.ox, y0: l.y0 + w.oy, x1: l.x0 + w.ox + l.w, y1: l.y0 + w.oy + l.h };
    for (const k in m.layers) { if (!DRAWN.has(k)) continue; const e = k === 'height' ? 1 : 0, a = MAY_LACK.has(k) && !w[k] ? null : this.layer(k), C = a?.constructor || Uint8Array, old = a ? crop(a, box, !!e).slice() : new C(l.w * l.h), q = diffLayer(old, unrun(m.layers[k], new C((l.w + e) * (l.h + e)))); if (q.length) f.L[k] = q; }
    const had = new Set(w.buildings.keys()); for (const r of m.buildings) { const b = w.buildings.get(r[0]); had.delete(r[0]); if (!b) { f.a.push(r); continue; } const old = this.record(b), c = [r[0]]; for (let i = 1; i < BUILDING_FIELDS.length; i++) if (old[i] !== (r[i] ?? null)) c.push(i, r[i] ?? null); if (c.length > 1) f.c.push(c); } f.r = [...had];
    for (const k in m.state) { const d = Object.hasOwn(this.raw, k) ? diff(this.raw[k], m.state[k]) : [m.state[k]]; if (d !== undefined) f.S[k] = d; } for (const k in this.raw) if (!Object.hasOwn(m.state, k)) f.S[k] = 0;
    if (same(this.signs(), m.signs)) delete f.signs; this.apply(f, true); this.epoch = m.epoch; this.grows = !!m.grows; return this;
  }
  signs() { const w = this.world; return w.signs.map(q => ({ x: q.x - w.ox, y: q.y - w.oy, text: q.text })); }
  /** The digest of what this page really holds, in the terms of CityStream.digest(). */
  digest() {
    const w = this.world;
    return digestOf({ land: this.land, sea: w.seaLevel, layer: k => (w[k] ? crop(w[k], w, k === 'height') : null), records: [...w.buildings.values()].map(b => this.record(b)), state: this.raw, signs: this.signs() }); // raw: the state as it was told; `state` is the same with places for names
  }
}
/** The accounts of a city nobody has told us about. */
const quiet = s => { const o = plain(createInitialState({ size: s.size, year: s.startYear, difficulty: s.difficulty, name: s.name, mayor: s.mayor })); o.funds = 0; delete o.seed; return o; };
/** Rectangles that cover the touched blocks of 8 tiles: runs along a row, then equal runs of the following rows. */
function blocks(T) {
  const rows = new Map(); for (const k of [...T].sort((a, b) => a - b)) { const y = Math.floor(k / 4096), x = k % 4096, l = rows.get(y) || rows.set(y, []).get(y), q = l.at(-1); if (q && q[1] === x - 1) q[1] = x; else l.push([x, x]); }
  const out = []; let open = []; for (const [y, l] of rows) { open = l.map(([a, b]) => { const q = open.find(o => o.a === a && o.b === b && o.y1 === y - 1); if (q) { q.y1 = y; return q; } const r = { a, b, y0: y, y1: y }; out.push(r); return r; }); }
  return out.map(r => ({ x0: r.a * 8, y0: r.y0 * 8, x1: r.b * 8 + 7, y1: r.y1 * 8 + 7 }));
}

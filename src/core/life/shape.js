// The shape of a slot of "vita" (docs/VITA.md, 1.2), written once and used for everything that has to know it: cleaning a save, moving the tiles it names when the frame of the
// land changes, telling a visitor only what is open, and taking back a change without losing the figures the simulation has written meanwhile. Pure data and pure functions.
//
//   rec({ needed }, { optional })   a record: without a valid needed field it is dropped; what is not named here is dropped as well
//   list(shape, most, { key })      bounded; key: a field that must be different in every entry (records are told apart by it); invalid entries are dropped
//   dict(shape, most, pattern)      names that match the pattern -> values
//   int(a, b) real(a, b) flag() text(most) word(pattern) one(...values)
//   spot()                          { x, y }, a tile (place in memory, name in a save), dropped when it is outside the known land. spot({ more }, { optional }) carries other fields
//   path(most)                      a list of tile numbers, in order; one that is outside the land drops the whole path
//   figure(shape)                   written by the simulation: kept as it is when a change is undone            closed(shape)   never told to a visitor
//   dark(shape)                     a figure that is never told to anybody, member or visitor, nor printed by a command or an error: it is in the save and nowhere else
import { cleanLabel } from './words.js';

const POISON = new Set(['__proto__', 'constructor', 'prototype']), isObj = v => v !== null && typeof v === 'object' && !Array.isArray(v);
export const int = (a, b) => ({ t: 'int', a, b }), real = (a, b) => ({ t: 'real', a, b }), flag = () => ({ t: 'flag' }), text = most => ({ t: 'text', most }), word = pattern => ({ t: 'word', pattern }), one = (...of) => ({ t: 'one', of });
export const rec = (need, may = {}) => ({ t: 'rec', need, may }), list = (of, most, { key } = {}) => ({ t: 'list', of, most, key }), dict = (of, most, pattern = /^[a-z][\w:-]{0,39}$/i) => ({ t: 'dict', of, most, pattern });
export const spot = (need = {}, may = {}) => ({ t: 'rec', spot: true, need: { x: int(-1e5, 1e5), y: int(-1e5, 1e5), ...need }, may }), path = most => ({ t: 'path', most });
export const figure = s => ({ ...s, figure: true }), closed = s => ({ ...s, closed: true }), dark = s => ({ ...s, figure: true, closed: true, dark: true });

const fits = (o, k) => Object.hasOwn(o, k) && !POISON.has(k);
/** A new value with only what the shape allows, or undefined. land: { inb(x, y), size }: tiles are places. Numbers out of range are refused, never bent: a wrong save loses the entry, not its meaning. */
export function clean(v, s, land) {
  switch (s.t) {
    case 'int': return Number.isInteger(v) && v >= s.a && v <= s.b ? v : undefined;
    case 'real': return typeof v === 'number' && v >= s.a && v <= s.b ? v : undefined;
    case 'flag': return typeof v === 'boolean' ? v : undefined;
    case 'text': { const q = typeof v === 'string' ? cleanLabel(v, s.most) : ''; return q || undefined; }
    case 'word': return typeof v === 'string' && v.length <= 80 && s.pattern.test(v) ? v : undefined;
    case 'one': return s.of.includes(v) ? v : undefined;
    case 'path': { if (!Array.isArray(v) || v.length > s.most) return undefined; for (const i of v) if (!Number.isInteger(i) || i < 0 || !land.inb(i % land.size, (i / land.size) | 0)) return undefined; return v.slice(); }
    case 'list': {
      if (!Array.isArray(v)) return undefined; const out = [], seen = new Set();
      for (let k = 0; k < v.length && k < s.most * 4 && out.length < s.most; k++) { const q = clean(v[k], s.of, land); if (q === undefined || (s.key && seen.has(q[s.key]))) continue; if (s.key) seen.add(q[s.key]); out.push(q); }
      return out;
    }
    case 'dict': { if (!isObj(v)) return undefined; const out = {}; let n = 0; for (const k of Object.keys(v)) { if (n >= s.most) break; if (POISON.has(k) || !s.pattern.test(k)) continue; const q = clean(v[k], s.of, land); if (q !== undefined) { out[k] = q; n++; } } return out; }
    case 'rec': {
      if (!isObj(v)) return undefined; const out = {};
      for (const k in s.need) { const q = fits(v, k) ? clean(v[k], s.need[k], land) : undefined; if (q === undefined) return undefined; out[k] = q; }
      if (s.spot && !land.inb(out.x, out.y)) return undefined;
      for (const k in s.may) { const q = fits(v, k) ? clean(v[k], s.may[k], land) : undefined; if (q !== undefined) out[k] = q; } return out;
    }
  }
  throw new Error('unknown shape');
}
/** The same value with the fields of every record in the order of the shape, so that a save reads the same whatever was written first. What the shape does not know stays, at the end. */
export function ordered(v, s) {
  if (v === null || typeof v !== 'object') return v; if (s.t === 'list') return Array.isArray(v) ? v.map(q => ordered(q, s.of)) : v; if (Array.isArray(v)) return v; if (s.t === 'dict') { for (const k in v) v[k] = ordered(v[k], s.of); return v; } if (s.t !== 'rec') return v;
  const o = {}; for (const g of [s.need, s.may]) for (const k in g) if (fits(v, k) && v[k] !== undefined) o[k] = ordered(v[k], g[k]); for (const k in v) if (!(k in o)) o[k] = v[k]; return o;
}
/** Every tile the value names, moved in place. index(i): the new number of a tile. */
export function move(v, s, dx, dy, index) {
  if (v === undefined || v === null || typeof v !== 'object') return v;
  if (s.t === 'path') { if (Array.isArray(v)) for (let k = 0; k < v.length; k++) v[k] = index(v[k]); } else if (s.t === 'list') { if (Array.isArray(v)) for (const q of v) move(q, s.of, dx, dy, index); } else if (s.t === 'dict') { for (const k in v) move(v[k], s.of, dx, dy, index); }
  else if (s.t === 'rec' && !Array.isArray(v)) { if (s.spot && Number.isFinite(v.x) && Number.isFinite(v.y)) { v.x += dx; v.y += dy; } for (const g of [s.need, s.may]) for (const k in g) if (fits(v, k)) move(v[k], g[k], dx, dy, index); }
  return v;
}
/** Does anything in this shape name a tile? */
export const placed = s => s.t === 'path' || !!s.spot || (s.of && !Array.isArray(s.of) ? placed(s.of) : false) || (s.t === 'rec' && [s.need, s.may].some(g => Object.values(g).some(placed)));
/** The tree of what a visitor receives, in the terms of PUBLIC_STATE (src/net/city-protocol.js); undefined: nothing. In a dict whose records keep something for themselves the tree stands under the name '*', which means every name. */
export function open(s, hidden = 'closed') {
  if (s[hidden]) return undefined; if (s.t === 'list') { const q = open(s.of, hidden); return q === undefined ? undefined : q === true ? true : [q]; } if (s.t === 'dict') { const q = open(s.of, hidden); return q === undefined ? undefined : q === true ? true : { '*': q }; } if (s.t !== 'rec') return true;
  const o = {}; let all = true; for (const g of [s.need, s.may]) for (const k in g) { const q = open(g[k], hidden); if (q !== true) all = false; if (q !== undefined) o[k] = q; } return all ? true : o;
}
/** The tree of what a member receives: everything but what is dark. true: all of it. */
export const told = s => open(s, 'dark');
/** The other half: what is kept from visitors, in the terms of RESERVED_STATE; undefined: nothing is. */
export function reserved(s) {
  if (s.closed) return true; if (s.t === 'list') { const q = reserved(s.of); return q === undefined ? undefined : q === true ? true : [q]; } if (s.t === 'dict') { const q = reserved(s.of); return q === undefined || q === true ? q : { '*': q }; } if (s.t !== 'rec') return undefined;
  const o = {}; let any = false; for (const g of [s.need, s.may]) for (const k in g) { const q = reserved(g[k]); if (q !== undefined) { o[k] = q; any = true; } } return any ? o : undefined;
}
/** The part somebody has decided: a copy without the figures. */
export function decided(v, s) {
  if (s.figure || v === undefined) return undefined; if (s.t === 'list') return v.map(q => decided(q, s.of)); if (s.t === 'path') return v.slice(); if (s.t === 'dict') return Object.fromEntries(Object.keys(v).map(k => [k, decided(v[k], s.of)])); if (s.t !== 'rec') return v;
  const o = {}; for (const g of [s.need, s.may]) for (const k in g) { const q = decided(v[k], g[k]); if (q !== undefined) o[k] = q; } return o;
}
/** `was` again, with the figures of now: records of a list are the same when their key is. */
export function restored(was, now, s) {
  if (s.figure) return now === undefined ? was : now; if (was === undefined || now === undefined || s.t === 'path') return was;
  if (s.t === 'list') { if (!s.key) return was; const by = new Map(now.map(q => [q[s.key], q])); return was.map(q => (by.has(q[s.key]) ? restored(q, by.get(q[s.key]), s.of) : q)); } if (s.t === 'dict') return Object.fromEntries(Object.keys(was).map(k => [k, restored(was[k], now[k], s.of)])); if (s.t !== 'rec') return was;
  const o = {}; for (const g of [s.need, s.may]) for (const k in g) { const q = restored(was[k], now[k], g[k]); if (q !== undefined) o[k] = q; } return o;
}

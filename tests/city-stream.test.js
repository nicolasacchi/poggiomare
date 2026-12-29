// The picture of a city on the server and its copy in a page: equal after a year of everything (acceptance test 1 of docs/COMUNE.md), poor for a visitor (test 3), whole after an absence.
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { Game } from '../src/core/game.js';
import { saveGame } from '../src/core/save.js';
import { createInitialState } from '../src/core/sim/state.js';
import { CityStream, Mirror, Ring, StreamError, digestOfGame, diffLayer, eachChange, runs, unrun, diff, patch, same, nextEpoch, readBuilding } from '../src/net/city-stream.js';
import { BUILDING_FIELDS, KEPT_BUILDING, PUBLIC_BUILDING, KEPT_STATE, PUBLIC_STATE, RESERVED_STATE, MEMBER_EVENTS, VISITOR_EVENTS, DATA_LAYERS, LIMITS, fromPage, fromServer, cleanLine, say } from '../src/net/city-protocol.js';
import { town, whim, place, greatWork, grow, dice, wire } from './city-stream-towns.js';

const TROUBLES = ['fire', 'flood', 'tornado', 'quake'];
/** Days with works, troubles, a great work and new land; both streams told now and then, and each copy compared with its stream, with the live game and, at the end, with a save. */
function year(g, { days = 360, every = 6, sides = {}, seed = 9 } = {}) {
  const r = dice(seed), M = new CityStream(g, { epoch: 'prova-epoca' }), V = new CityStream(g, { epoch: 'prova-epoca', audience: 'visitors' }), page = new Mirror(wire(M.whole())), guest = new Mirror(wire({ ...V.whole(), you: { id: 'v', name: 'V', visitor: true } }));
  g.state.sandbox = false; g.state.funds = 5e7; const out = { ok: 0, tried: 0, digests: [], bytes: 0, frames: 0, disasters: new Set(), work: greatWork(g), epochs: new Set([M.epoch]), guest, M, V, page }; g.on('disaster', ({ d }) => { if (d) out.disasters.add(d.type); }); M.watch(DATA_LAYERS); for (const k of DATA_LAYERS) page.map(wire(M.map(k)));
  const tell = live => { for (const [s, m] of [[M, page], [V, guest]]) { const f = s.frame({ live }); if (f) { const t = JSON.stringify(f); if (s === M) { out.bytes += t.length; out.frames++; } m.apply(wire(f)); } } for (const f of M.maps()) page.map(wire(f)); out.epochs.add(M.epoch); };
  for (let d = 0; d < days; d++) {
    if (d % 3 === 0) { out.tried++; if (g.exec(place(g, whim(M.land, r))).ok) out.ok++; } if (d % 40 === 20) g.undo(); if (d % 90 === 45) g.disasters.trigger(TROUBLES[(d / 90) | 0]); if (sides[d] !== undefined) grow(g, sides[d]); g.runDays(1); if (d % every === 0) tell(d % (every * 4) === 0);
    if (d % 60 === 59) { tell(true); out.digests.push([M.digest(), page.digest(), digestOfGame(g)], [V.digest(), guest.digest(), digestOfGame(g, 'visitors')]); }
  }
  tell(true); out.maps = DATA_LAYERS.filter(k => { const a = page.layer(k), b = M.source(k), w = page.world, v = g.world; for (let y = 0; y < w.y1 - w.y0; y++) for (let x = 0; x < w.x1 - w.x0; x++) if (a[(w.y0 + y) * w.size + w.x0 + x] !== b[(v.y0 + y) * v.size + v.x0 + x]) return true; return false; });
  return out;
}

describe.each([['64', { size: 'small' }, {}], ['96', { size: 'medium', seed: 3 }, {}], ['128', { size: 'large', seed: 9 }, {}], ['256, grown while we watch', { size: 'large', seed: 9, frame: 512, sides: [0, 1, 2, 3, 0, 1] }, { sides: { 100: 2, 220: 3 }, days: 240 }]])('a year of a town of %s', (name, make, how) => {
  let g, o; beforeAll(() => { g = town(make); o = year(g, how); }, 120000);
  it('has had works, troubles and a great work', () => { expect(o.ok).toBeGreaterThan(30); expect(o.disasters.size).toBeGreaterThan(1); expect(o.work).toMatch(/^gw_/); });
  it('leaves page, stream and game with the same digest, for members and for visitors', () => { expect(o.digests.length).toBeGreaterThan(7); for (const [a, b, c] of o.digests) { expect(b).toBe(a); expect(c).toBe(a); } expect(new Set(o.digests.map(q => q[0])).size).toBe(o.digests.length); });
  it('keeps the open data maps equal too', () => { expect(o.maps).toEqual([]); });
  it('says of the state what a save says', () => { const s = JSON.parse(JSON.stringify(saveGame(g).state)), q = o.M.whole().state; for (const k of KEPT_STATE) delete s[k]; for (const k in q) expect(q[k], k).toEqual(k in s ? s[k] : q[k]); expect(Object.keys(s).filter(k => !(k in q))).toEqual([]); });
  it('puts what happens on the map in the same spot', () => { const at = (q, w) => q && [Math.round((q.x - w.ox) * 1000), Math.round((q.y - w.oy) * 1000)], all = (s, w) => [...s.news, ...s.disasters, ...(s.edition?.articles || []), ...s.offers].map(q => at(q, w)); expect(all(o.page.state, o.page.world)).toEqual(all(g.state, g.world)); expect(g.state.news.some(q => Number.isFinite(q.x))).toBe(true); });
  it('builds the same town on the other side', () => { const { world: w } = o.page, v = g.world; expect([...w.buildings.keys()]).toEqual([...v.buildings.keys()].sort((a, b) => a - b)); expect(w.nextId).toBeLessThanOrEqual(v.nextId); let wrong = 0; for (let y = 0; y < w.y1 - w.y0; y++) for (let x = 0; x < w.x1 - w.x0; x++) if (w.bld[(w.y0 + y) * w.size + w.x0 + x] !== v.bld[(v.y0 + y) * v.size + v.x0 + x]) wrong++; expect(wrong).toBe(0); });
  it(name.includes('grown') ? 'has a new epoch for every strip, the same in both streams' : 'stays in one epoch', () => { if (name.includes('grown')) expect(o.epochs.size).toBeGreaterThan(2); else expect(o.epochs.size).toBe(1); expect(o.V.epoch).toBe(o.M.epoch); });
});

describe('what a visitor receives', () => {
  let g, s, body, state, records, leaves, tree;
  beforeAll(() => {
    g = town({ size: 'small' }); g.runDays(40); s = new CityStream(g, { audience: 'visitors' }); body = wire(s.whole()); state = body.state; records = body.buildings; const later = []; g.on('*', k => later.push(k)); g.toast('segreto'); g.emit('offer', { amount: 987654321 }); g.setSpeed(2); s.frame({ live: true }); g.emit('achievement', { id: 'x' });
    g.state.funds = 123456789; g.runDays(31); body.later = s.frame({ live: true }); tree = (a, b, path, out) => { for (const k in a) { const p = path + k; if (b === true) continue; if (b?.['*'] !== undefined) { if (b['*'] !== true && a[k] && typeof a[k] === 'object') tree(a[k], b['*'], p + '.', out); continue; } if (Array.isArray(a[k]) && Array.isArray(b?.[k])) { for (const q of a[k]) tree(q, b[k][0], p + '[].', out); } else if (b?.[k] === undefined) out.push(p); else if (b[k] !== true && a[k] && typeof a[k] === 'object') tree(a[k], b[k], p + '.', out); } return out; };
    leaves = (v, path = '', out = new Set()) => { if (v && typeof v === 'object') { for (const k in v) leaves(v[k], path + (Array.isArray(v) ? '[]' : '.' + k), out); } else out.add(path); return out; };
  });
  it('no key of the state is left without a decision', () => {
    const both = (a, b) => { if (a === true || b === true) return true; if (Array.isArray(a) || Array.isArray(b)) return [both(a?.[0] ?? {}, b?.[0] ?? {})]; const o = {}; for (const k of new Set([...Object.keys(a || {}), ...Object.keys(b || {})])) o[k] = both(a?.[k] ?? {}, b?.[k] ?? {}); return o; };
    const known = both(PUBLIC_STATE, RESERVED_STATE); for (const q of [g.state, createInitialState({ size: 'small', year: 1950, difficulty: 'normal', name: 'A', mayor: 'B' })]) expect(tree(q, known, '', [])).toEqual([]);
  });
  it('a key is either open or reserved, not both', () => { const walk = (a, b, p = '') => Object.keys(a).flatMap(k => (b?.[k] === undefined ? [] : a[k] === true || b[k] === true ? [p + k] : walk(Array.isArray(a[k]) ? a[k][0] : a[k], Array.isArray(b[k]) ? b[k][0] : b[k], p + k + '.'))); expect(walk(PUBLIC_STATE, RESERVED_STATE)).toEqual([]); });
  it('nothing outside the list is in the picture, nor in what follows', () => { expect(tree(state, PUBLIC_STATE, '', [])).toEqual([]); expect(tree(patch(structuredClone(state), structuredClone(body.later.S)), PUBLIC_STATE, '', [])).toEqual([]); for (const k of ['funds', 'loans', 'budget', 'offers', 'news', 'region', 'seed', 'edition']) { expect(state).not.toHaveProperty(k); expect(body.later.S).not.toHaveProperty(k); } expect(JSON.stringify(body)).not.toMatch(/123456789|segreto|987654321/); });
  it('hears only what is meant for everybody', () => { expect((body.later.e || []).filter(([k]) => !VISITOR_EVENTS.includes(k))).toEqual([]); expect(MEMBER_EVENTS).toEqual(expect.arrayContaining([...VISITOR_EVENTS])); });
  it('of a building only the open fields have a value', () => { const shut = BUILDING_FIELDS.map((k, i) => [k, i]).filter(([k]) => !PUBLIC_BUILDING.includes(k)); expect(shut.length).toBeGreaterThan(3); for (const r of records) for (const [k, i] of shut) expect(r[i], k).toBeNull(); for (const c of body.later.c || []) for (let p = 1; p < c.length; p += 2) expect(PUBLIC_BUILDING).toContain(BUILDING_FIELDS[c[p]]); });
  it('every field of a building is sent or kept on purpose', () => { const seen = new Set(); for (const b of g.world.buildings.values()) for (const k in b) seen.add(k); expect([...seen].filter(k => !BUILDING_FIELDS.includes(k) && !KEPT_BUILDING.includes(k))).toEqual([]); });
  it('the page fills the rest with the quiet values of a new city', () => { const m = new Mirror({ ...body, you: { visitor: true } }); expect(m.state).toMatchObject({ funds: 0, loans: [], news: [] }); expect(m.state.budget).toBeTruthy(); expect(m.state.population).toBe(state.population); });
});

describe('the reading of a building', () => {
  let b; beforeEach(() => { b = Object.fromEntries(BUILDING_FIELDS.map((k, i) => [k, 100 + i])); });
  it('follows the order of the protocol', () => { expect(readBuilding(b, 0, 0, [])).toEqual(BUILDING_FIELDS.map((_, i) => 100 + i)); expect(readBuilding(b, 5, 7, [])[3]).toBe(103 - 7); });
});

describe('land that grows', () => {
  let g, s, page, seen;
  beforeEach(() => { g = town({ size: 'small', frame: 512 }); s = new CityStream(g); page = new Mirror(wire(s.whole())); seen = []; page.emit = (k, p) => seen.push([k, p]); });
  it('arrives as a message that carries both the rectangle and what lies there', () => {
    const old = s.epoch; grow(g, 3); const f = wire(s.frame()); expect(f).toMatchObject({ t: 'land', land: { x0: -32, y0: 0, w: 96, h: 64 } }); expect(f.epoch).toBe(nextEpoch(old, f.land)); page.apply(f); expect(seen.filter(([k]) => k === 'land').map(q => q[1].side)).toEqual([3]); expect(page.digest()).toBe(s.digest());
    expect(seen.find(([k]) => k === 'terrain')).toBeUndefined(); const w = page.world; expect([w.x1 - w.x0, w.y1 - w.y0]).toEqual([96, 64]); expect(w.grown).toBe(true);
  });
  it('several strips at once are told one after the other', () => { grow(g, 0); grow(g, 0); grow(g, 1); page.apply(wire(s.frame())); const w = page.world; expect(seen.filter(([k]) => k === 'land').map(([, p]) => p.side)).toEqual([0, 0, 1]); expect([w.x1 - w.x0, w.y1 - w.y0]).toEqual([96, 128]); expect(page.digest()).toBe(s.digest()); });
  it('moves the page into a wider frame when the old one is full', () => { for (let k = 0; k < 4; k++) grow(g, 1); const w = page.world, f = wire(s.frame()); page.apply(f); expect(page.world).not.toBe(w); expect(page.world.size).toBeGreaterThan(w.size); expect(seen.filter(([k]) => k === 'replaced')).toHaveLength(1); expect(page.digest()).toBe(s.digest()); g.runDays(3); page.apply(wire(s.frame({ live: true }))); expect(page.digest()).toBe(digestOfGame(g)); });
  it('goes on unchanged when the server lays the city in another frame', () => { grow(g, 2); page.apply(wire(s.frame())); const h = Game.widen(g, 384); s.follow(h); const f = s.frame({ live: true }); if (f) page.apply(wire(f)); expect(f?.L).toBeUndefined(); expect(f?.a || f?.c || f?.r).toBeUndefined(); h.runDays(2); page.apply(wire(s.frame({ live: true }))); expect(page.digest()).toBe(digestOfGame(h)); });
});

describe('after an absence', () => {
  let g, s, page, seen, before;
  beforeEach(() => { g = town({ size: 'small' }); s = new CityStream(g); page = new Mirror(wire(s.whole()), { emit: (k, p) => seen.push([k, p]) }); seen = []; before = page.world; g.exec({ tool: 'z_rl', x0: 2, y0: 2, x1: 5, y1: 5 }); g.runDays(35); s.frame({ live: true }); });
  it('a whole picture is laid over the old one without starting again', () => { page.adopt(wire(s.whole())); expect(page.world).toBe(before); expect(page.rev).toBe(s.rev); expect(page.digest()).toBe(s.digest()); const names = new Set(seen.map(q => q[0])); for (const k of ['tiles', 'day', 'month', 'building']) expect(names).toContain(k); for (const k of ['news', 'replaced', 'toast']) expect(names).not.toContain(k); });
  it('a different town is a new world', () => { const other = new CityStream(town({ size: 'medium' })); page.adopt(wire(other.whole())); expect(page.world).not.toBe(before); expect(seen.at(-1)).toEqual(['replaced', { why: 'picture', size: 96 }]); expect(page.digest()).toBe(other.digest()); });
  it.each([['a building nobody knows', { r: [999999] }], ['a layer too long', { L: { net: [0, -99999, 1] } }], ['a hole outside', { L: { zone: [5000, 1, 1] } }], ['a wrong record', { a: [['x']] }], ['a list that is not there', { S: { funds: [1, [], 1] } }], ['a poisoned name', { S: JSON.parse('{"modern":{"__proto__":{"x":[1]}}}') }]])('%s is refused, and the next whole picture heals', (_, more) => {
    expect(() => page.apply({ t: 'f', rev: 1, day: 1, ...more })).toThrow(StreamError); expect({}.x).toBeUndefined(); page.adopt(wire(s.whole())); expect(page.digest()).toBe(s.digest());
  });
});

describe('small things', () => {
  let r, a, b, ring; beforeEach(() => { r = dice(4); a = Uint16Array.from({ length: 5000 }, () => r() * 4 | 0); b = a.map((v, i) => (r() < 0.05 || (i > 900 && i < 1400) ? (r() < 0.5 ? 7 : v + 1) : v)); ring = new Ring(3); for (let k = 1; k <= 5; k++) ring.push(k, 'f' + k); });
  it('changes of a layer lead from one to the other', () => { const c = a.slice(), d = diffLayer(a.slice(), b); eachChange(d, 5000, (i, v) => { c[i] = v; }); expect(c).toEqual(b); expect(unrun(runs(b), new Uint16Array(5000))).toEqual(b); expect(diffLayer(b.slice(), b)).toEqual([]); });
  it.each([[{ a: 1, b: [1, 2, 3] }, { a: 1, b: [2, 3, 4] }], [{ a: { b: 1, c: 2 } }, { a: { b: 1 } }], [[1, 2], [2]], [{ a: null }, { a: { x: 1 } }], [{ a: [] }, { a: {} }], [{ l: [{ x: 1 }] }, { l: [{ x: 2 }] }], [{ a: 0 }, {}], [5, 'x']])('%j becomes %j', (x, y) => { expect(same(patch(structuredClone(x), JSON.parse(JSON.stringify(diff(x, y)))), y)).toBe(true); expect(diff(x, structuredClone(x))).toBeUndefined(); });
  it('the ring gives what is missing, or says that it has forgotten', () => { expect(ring.after(5)).toEqual([]); expect(ring.after(3)).toEqual(['f4', 'f5']); expect(ring.after(2)).toEqual(['f3', 'f4', 'f5']); expect(ring.after(1)).toBeNull(); expect(ring.after(9)).toBeNull(); ring.clear(); expect(ring.after(4, 5)).toBeNull(); expect(ring.after(5, 5)).toEqual([]); });
  it('nothing new, nothing said', () => { const s = new CityStream(town({ size: 'small' })); s.frame({ live: true }); expect(s.frame({ live: true })).toBeNull(); expect(s.rev).toBeLessThan(2); });
});

describe('the cleaning of messages', () => {
  it.each([
    [{ t: 'hello', v: 1, city: 'c-1234', tab: 'abcdefgh' }, true], [{ t: 'hello', v: 1, city: 'c-1234', tab: 'abcdefgh', epoch: 'abcdefgh', since: 4 }, true], [{ t: 'hello', v: 1, city: 'c-1234', tab: 'abcdefgh', since: 4 }, false], [{ t: 'hello', v: 1, city: '../etc', tab: 'abcdefgh' }, false], [{ t: 'hello', v: 1, city: 'c-1234', tab: 'abcdefgh', user: 'altro' }, false],
    [{ t: 'cmd', n: 1, name: 'build', input: {} }, true], [{ t: 'cmd', n: 0, name: 'build', input: {} }, false], [{ t: 'cmd', n: 1, name: 'constructor!', input: {} }, false], [{ t: 'cmd', n: 1, name: 'build', input: [] }, false], [{ t: 'cmd', n: 1, name: 'build', input: {}, actor: 'sindaco' }, false],
    [{ t: 'ask', n: 1, q: 'tile', x: -40, y: 3 }, true], [{ t: 'ask', n: 1, q: 'tile', x: 1.5, y: 3 }, false], [{ t: 'ask', n: 1, q: 'save' }, false], [{ t: 'ask', n: 2, q: 'quote', side: 1, kind: 'water', dir: 'buy' }, true], [{ t: 'ask', n: 2, q: 'quote', side: 4, kind: 'water', dir: 'buy' }, false],
    [{ t: 'clock', speed: 2 }, true], [{ t: 'clock', speed: 2, pause: true }, false], [{ t: 'clock', speed: 9 }, false], [{ t: 'clock', pause: 1 }, false], [{ t: 'watch', layers: ['crime', 'crime'] }, true], [{ t: 'watch', layers: ['funds'] }, false], [{ t: 'seen', rev: 3 }, true], [{ t: 'away' }, true], [{ t: 'look', x: 50000, y: 0 }, false], [{ t: 'altro' }, false], ['{', false], [null, false], [{ t: '__proto__' }, false],
  ])('from a page: %j', (m, ok) => { expect(fromPage(typeof m === 'string' ? m : JSON.stringify(m)).ok).toBe(ok); });
  it('refuses names that poison and texts too long', () => { expect(fromPage('{"t":"cmd","n":1,"name":"build","input":{"__proto__":{"a":1}}}').ok).toBe(false); expect(fromPage(JSON.stringify({ t: 'cmd', n: 1, name: 'build', input: { a: 'x'.repeat(LIMITS.fromPage) } })).ok).toBe(false); });
  it('makes one plain line of what people write', () => { expect(cleanLine('  ciao\n\u202emondo\u0000 ')).toBe('ciao mondo'); expect(cleanLine('🌊'.repeat(300))).toHaveLength(480); expect(cleanLine('a\ud800b')).toBe('a b'); expect(cleanLine(5)).toBe(''); });
  it('knows its own messages', () => { for (const m of [say.done(1, { ok: true, data: { a: 1 }, pending: true }, 4, 2), say.done(2, { ok: false, error: 'rotto' }), say.answer(3, { ok: true }), say.people({}, [], {}), say.props([], { gone: ['a'], whole: true }), say.log([]), say.load(0.5), say.same(3, 'abcdefgh', { id: 'a' })]) expect(fromServer(JSON.stringify(m)), m.t).toMatchObject({ ok: true }); expect(fromServer('{"t":"domani"}')).toMatchObject({ ok: false, unknown: true }); expect(say.done(2, { ok: false, error: 'rotto' }).error).toEqual({ code: 'internal', message: 'rotto' }); });
});

// The film of a city (docs/VITA.md, 7): what is written each month, what is read back, what is given up when it grows, and bytes nobody should trust.
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import * as F from '../src/core/life/film.js';
import * as C from '../src/core/life/film-codec.js';
import { Game } from '../src/core/game.js';
import { demo, find } from './land-town.js';
import { fill, street } from './life-town.js';
import { Studio, wrong, whole, handmade, sameState, dice } from './film-helpers.js';

const { KIND } = C;
let base; beforeAll(() => { base = JSON.stringify(demo('small', 12).save()); });
const city = () => Game.open(Game.load(JSON.parse(base)), { max: 512 });

describe('what a month writes', () => {
  let s; beforeEach(() => { s = new Studio(city()); s.shoot(); });
  it('a whole picture first, then only what has changed', () => { s.g.runDays(30); s.shoot(); /* the land has opened */ s.g.runDays(30); const r = s.shoot(); expect(s.frames[0].whole).toBe(true); expect(r.whole).toBe(false); expect(r.bytes.length).toBeLessThan(s.frames[0].bytes.length / 10); expect(wrong(s.frames, s.g)).toBe(0); });
  it('nothing changed is a few bytes', () => { expect(s.shoot().bytes.length).toBeLessThan(30); });
  it('a street, trees cut, ground raised, all in their place by name', () => { const w = s.g.world, at = find(s.g, (i, x, y) => x < w.x1 - 8 && y < w.y1 - 8 && y > w.y0 + 3 && [0, 1, 2, 3, 4, 5].every(k => !w.bld[i + k] && !w.water[i + k] && !w.net[i + k]) && w.isFlat(x, y)); s.g.exec({ tool: 'road', x0: at.x, y0: at.y, x1: at.x + 4, y1: at.y }); s.g.exec({ tool: 'raise', x0: at.x + 2, y0: at.y + 4, radius: 1 }); s.g.state.totalDays++; s.shoot(); expect(wrong(s.frames, s.g)).toBe(0); const a = F.reel(s.frames).seek(9e9), k = (at.y - w.oy - a.box.y0) * a.box.w + at.x + 1 - w.ox - a.box.x0; expect(a.tiles[k] & 63).toBe(KIND.STREET); expect(a.tiles[k] >> 6 & 10).toBe(10); });
  it('the game is only read, and no number is drawn from it', () => { const before = JSON.stringify(s.g.save()); s.shoot(); s.last = undefined; s.shoot(); expect(JSON.stringify(s.g.save())).toBe(before); });
  it('it goes in slices', () => { const it2 = F.record(s.g, undefined, []); let n = 0; while (!it2.next().done) n++; expect(n).toBeGreaterThan(s.g.world.tiles / 4096); });
  it('its memory is two bytes for each tile, and little more', () => { expect(s.last.tiles.byteLength).toBe(s.g.world.tiles * 2); expect(s.last.marks.byteLength).toBeLessThan(s.g.world.tiles / 10); });
  it('no money and no number of a building or of a person', () => { s.g.state.funds = 987654321; const r = s.shoot([{ kind: 'news', text: 'La cassa ha 987654321 fiorini' }, { kind: 'news', text: 'Aperto il molo nuovo' }, { kind: 'command', actor: 'anna', text: 'Strada' }, { kind: 'news', actor: 'anna', text: 'Anna dice' }]), H = C.look(r.bytes); expect(H.heads).toEqual(['Aperto il molo nuovo']); expect(Buffer.from(r.bytes).includes('987654321')).toBe(false); expect(Object.keys(H).sort()).toEqual(['day', 'flags', 'h', 'heads', 'month', 'people', 'sea', 'vote', 'w', 'work', 'x0', 'y0', 'year']); });
  it('at most three headlines of sixty letters, the great ones first', () => { const l = F.headlinesOf([...Array.from({ length: 9 }, (_, k) => ({ kind: 'news', text: 'Notizia ' + k })), { kind: 'disaster', phase: 'start', text: 'Terremoto: in corso' }, { kind: 'disaster', phase: 'end', text: 'Terremoto: cessato allarme' }, { kind: 'achievement', text: 'x'.repeat(30) + ' ' + 'y'.repeat(60) }]); expect(l.length).toBe(3); expect(l).toContain('Terremoto'); for (const t of l) expect([...t].length).toBeLessThanOrEqual(60); });
});

describe('what only some cities have', () => {
  let s; beforeEach(() => { s = new Studio(fill(city())); s.shoot(); });
  it('districts, lines and votes are told once, and again when they change', () => { const H = C.look(s.frames[0].bytes); expect(H.flags & (C.DISTRICT | C.LINES | C.VOTE)).toBe(C.DISTRICT | C.LINES | C.VOTE); expect(C.look(s.shoot().bytes).flags & (C.DISTRICT | C.LINES | C.VOTE)).toBe(0); s.frames.pop(); s.g.state.totalDays += 30; s.g.world.district[s.g.world.y0 * s.g.world.size + s.g.world.x0] = 1; expect(C.look(s.shoot().bytes).flags & C.DISTRICT).toBe(C.DISTRICT); expect(wrong(s.frames, s.g)).toBe(0); });
  it('a line is where its street is, by name', () => { const a = F.reel(s.frames).seek(9e9), w = s.g.world, way = street(s.g); expect(a.lines).toEqual([{ mode: 'bus', color: 2, route: way.map(i => [i % w.size - w.ox, ((i / w.size) | 0) - w.oy]) }]); expect(a.vote).toEqual({ year: 2011, share: 52, name: 'Ada Corsi' }); });
  it('taken away, they go', () => { delete s.g.state.lines; s.g.world.district = null; s.g.state.totalDays += 30; s.shoot(); const a = F.reel(s.frames).seek(9e9); expect(a.lines).toEqual([]); expect(a.district.every(v => !v)).toBe(true); });
  it('restored and forsaken houses have their mark', () => { const [a, , c] = [...s.g.world.buildings.values()]; expect(F.codeOf({ ...a, restored: 12 }, 1900) & C.RESTORED).toBeTruthy(); expect(F.codeOf({ ...a, decay: 90 }, 1900) & C.FORLORN).toBeTruthy(); expect(F.codeOf({ ...c, restored: undefined, decay: undefined, abandoned: false }, 1900) & (C.RESTORED | C.FORLORN)).toBe(0); });
});

describe('a long story', () => {
  let s, r, k = 0; beforeAll(() => { s = new Studio(city()); r = dice(5); });
  for (const from of [0, 60, 120, 180]) beforeAll(() => { // the same story in four parts, each with its own time: all at once it did not fit in the time of one on a busy machine
    for (let m = from; m < from + 60; m++) { // twenty years, opened twenty times, a strip on each side now and then
      s.g.state.sandbox = true; if (m % 12 === 5) s.open(); if (m % 15 === 7) s.grow(k++ % 4); const { world: w } = s.g; for (let q = 0; q < 6; q++) { const x = w.x0 + 2 + Math.floor(r() * (w.w - 9)), y = w.y0 + 2 + Math.floor(r() * (w.h - 9)); s.g.exec({ tool: ['road', 'z_rl', 'trees', 'bulldoze', 'raise', 'z_ch'][q], x0: x, y0: y, x1: x + 4, y1: y, ...(q === 4 ? { radius: 1 } : {}) }); } if (m % 40 === 0) s.g.runDays(30); else { s.g.state.totalDays += 30; s.g.state.month = (s.g.state.month + 1) % 12; if (!s.g.state.month) s.g.state.year++; } s.shoot([{ kind: 'news', text: 'Mese ' + m }]);
    }
  });
  it('the last picture of the film is the city, tile by tile', () => { expect(s.frames.length).toBe(240); expect(s.g.world.w * s.g.world.h).toBeGreaterThan(64 * 64 * 4); expect(wrong(s.frames, s.g)).toBe(0); });
  it('any day is found, forwards and backwards, the same as from the beginning', () => { const R = F.reel(s.frames), r = dice(3); for (let k = 0; k < 12; k++) { const d = R.from + Math.floor(r() * R.duration), a = R.seek(d), n = s.frames.findLastIndex(f => f.day <= d), b = F.reel(s.frames.slice(0, n + 1)).seek(9e9); expect(a.day).toBe(b.day); let bad = 0; for (let y = 0; y < b.box.h; y++) for (let x = 0; x < b.box.w; x++) if (b.tiles[y * b.box.w + x] !== a.tiles[(y + b.box.y0 - a.box.y0) * a.box.w + x + b.box.x0 - a.box.x0]) bad++; expect(bad).toBe(0); } });
  it('what has changed is told, no more and no less', () => { const R = F.reel(s.frames), T = R.seek(R.from).tiles.slice(); for (const f of s.frames.slice(1, 40)) { const a = R.seek(f.day); if (a.changed) { const l = new Set(a.changed); for (let i = 0; i < T.length; i++) if (T[i] !== a.tiles[i] && !l.has(i)) throw new Error('untold'); } T.set(a.tiles); } expect(R.at.day).toBe(s.frames[39].day); });
  it('made sparser, it ends in the same picture, starts from a whole one and keeps the last years by the month', () => { for (const level of F.SPARSE) { const l = whole(F.thinSteps(s.frames, level)); expect(l[0].whole).toBe(true); expect(l[0].day).toBe(s.frames[0].day); expect(l.at(-1).day).toBe(s.frames.at(-1).day); expect(sameState(F.reel(l), F.reel(s.frames))).toBe(true); expect(wrong(l, s.g)).toBe(0); } const l = whole(F.thinSteps(s.frames, F.SPARSE[0])); expect(l.filter(f => f.day > s.frames.at(-1).day - 5 * 360).length).toBe(60); expect(l.length).toBeLessThan(130); });
  it('made sparse twice, still the same', () => { const a = whole(F.thinSteps(s.frames, F.SPARSE[0])), b = whole(F.thinSteps(a, F.SPARSE[2])); expect(sameState(F.reel(b), F.reel(s.frames))).toBe(true); });
  it('fits where it is told to fit, when it can', () => { const all = s.frames.reduce((n, f) => n + f.bytes.length + 13, 8), l = F.thin(s.frames, all / 3); expect(l.reduce((n, f) => n + f.bytes.length + 13, 8)).toBeLessThanOrEqual(all / 3); });
  it('a broken record costs only up to the next whole one', () => { const l = s.frames.map(f => ({ ...f })), k = 30; l[k] = { ...l[k], bytes: l[k].bytes.subarray(0, 5) }; const R = F.reel(l); expect(R.list.length).toBeLessThan(l.length); expect(R.list.length).toBeGreaterThan(l.length - 14); expect(wrong(l, s.g)).toBe(0); });
  it('a city that went back to a smaller land goes on from there', () => { const g = city(), t = new Studio(g); g.state.totalDays = s.g.state.totalDays + 30; t.shoot(); const l = [...s.frames, ...t.frames], a = F.reel(l).seek(9e9); expect([a.w, a.h]).toEqual([64, 64]); expect(wrong(l, g)).toBe(0); });
});

describe('bytes nobody should trust', () => {
  it('a record by hand is read', () => { const R = F.reel([handmade(), handmade({ day: 400, flags: 0, people: 7 }, [[9, 2, KIND.STREET]])]); expect(R.duration).toBe(399); const a = R.seek(500); expect([a.people, a.tiles[9], a.tiles[10], a.tiles[11]]).toEqual([7, KIND.STREET, KIND.STREET, 1]); expect(R.seek(2).tiles[9]).toBe(1); });
  it('nothing, rubbish and a film that starts in the middle give nothing', () => { for (const l of [undefined, null, [], [null], [{}], [{ bytes: new Uint8Array() }], [{ bytes: new Uint8Array([1, 2, 3]) }], [handmade({ flags: 0 })]]) expect(F.reel(l)).toBeNull(); });
  it('runs beyond the land, lands beyond measure, lengths that lie', () => { for (const f of [handmade({}, [[0, 65, 1]]), handmade({}, [[60, 5, 1]]), handmade({ w: 32000, h: 32000 }, []), handmade({ flags: C.WHOLE | C.GROUND, tail: [1, 7] }), handmade({ flags: C.WHOLE | C.GROUND, tail: [255, 255, 255, 1, 0, 4, 0] }), handmade({ flags: C.WHOLE | C.DISTRICT, tail: [0, 1] }), handmade({ flags: C.WHOLE | C.LINES, tail: [1, 0, 0, 255, 255, 255, 15] }), handmade({ flags: C.WHOLE | C.LINES, tail: [1, 9, 0, 0] }), handmade({ flags: 64 })]) expect(F.reel([f])).toBeNull(); });
  it('any byte changed never breaks it, never loops and never takes much memory', () => { const s = new Studio(city()), r = dice(11); s.shoot(); for (let k = 0; k < 4; k++) { s.g.runDays(30); s.shoot([{ kind: 'news', text: 'Ciao' }]); } const t = performance.now(); let read = 0; for (let k = 0; k < 400; k++) { const l = s.frames.map(f => ({ ...f, bytes: f.bytes.slice() })), f = l[Math.floor(r() * l.length)]; for (let j = 0; j < 3; j++) f.bytes[Math.floor(r() * Math.min(f.bytes.length, k % 2 ? 40 : 1e9))] = Math.floor(r() * 256); const R = F.reel(l); if (R) { read++; const a = R.seek(R.to); expect(a.tiles.byteLength + a.ground.byteLength).toBeLessThan(16 << 20); } } expect(read).toBeGreaterThan(50); expect(performance.now() - t).toBeLessThan(25000); });
  it('a film that asks for endless work is cut', () => { const l = Array.from({ length: 3000 }, (_, k) => handmade({ day: k + 1, w: 2048, h: 2048 }, [[0, 1 << 22, k & 7]])), t = performance.now(), R = F.reel(l); expect(performance.now() - t).toBeLessThan(15000); expect(R.records.length).toBeLessThan(200); expect(R.keys.reduce((n, q) => n + q.tiles.byteLength + q.ground.byteLength, 0) + R.S.tiles.byteLength + R.S.ground.byteLength).toBeLessThan(64 << 20); });
  it('headlines carry no hidden letters', () => { const a = F.reel([handmade({ flags: C.WHOLE | C.HEADS, heads: ['A\u202eB\u0000<b>'] })]).seek(1); expect(a.headlines).toEqual(['A B <b>']); });
});

describe('a land wider than the film', () => {
  let w; beforeEach(() => { w = { x0: 100, y0: 100, x1: 100 + 4096, y1: 100 + 4096, ox: 100, oy: 100, tiles: 4096 * 4096, hull: { x0: 3000, y0: 200, x1: 3200, y1: 400 } }; });
  it('is seen through a window around the town, which then stays', () => { const f = F.frameOf(w); expect([f.x1 - f.x0, f.y1 - f.y0]).toEqual([2048, 2048]); expect(f.x0).toBeLessThanOrEqual(3000); expect(f.x1).toBeGreaterThanOrEqual(3200); expect(f.y0).toBe(100); w.hull = { x0: 100, y0: 100, x1: 300, y1: 300 }; expect(F.frameOf(w, { x0: f.x0 - 100, y0: f.y0 - 100, w: 2048, h: 2048 })).toEqual(f); });
});

// Names outside, places inside: a program that plays never notices the frame, nor that the land has grown to the north and to the west.
import { describe, it, expect, beforeAll } from 'vitest';
import { CityApi, Room, Guard, REGISTRY, carryBook, journalOf } from '../src/api/index.js';
import { Game } from '../src/core/game.js';
import { demo, copy, text } from './land-town.js';

const WRITES = [
  ['build', { tool: 'road', x0: 0, y0: 9, x1: 0, y1: 16 }], ['build', { tool: 'z_rl', x0: 1, y0: 12, x1: 4, y1: 15 }], ['batch', { jobs: [{ tool: 'wire', x0: 9, y0: 9, x1: 13, y1: 9 }, { tool: 'road', x0: 900, y0: 2 }] }],
  ['note', { text: 'Qui il parco', x: 5, y: 6 }], ['trigger_disaster', { type: 'fire', x: 30, y: 30 }], ['dispatch', { unit: 'fire', x: 30, y: 30 }], ['build', { tool: 'road', x0: 63, y0: 63, x1: 64, y1: 63 }], ['undo', {}],
];
const READS = [
  ['status', {}], ['problems', { limit: 20 }], ['neighbours', {}], ['people', {}], ['offers', {}], ['works', {}], ['modern', {}], ['news', {}], ['demand', {}], ['finances', {}], ['who', { x: 30, y: 30 }], ['tile', { x: 30, y: 30 }], ['tile', { x: 0, y: 63 }], ['tile', { x: 64, y: 3 }],
  ['sites', { tool: 'b_s_police' }], ['sites', { area: [6, 5], near: { x: 10, y: 50 } }], ['map', {}], ['map', { x0: 5, y0: 7, x1: 40, y1: 33, layers: ['base', 'power', 'zones'] }], ['buildings', { limit: 40 }], ['preview', { tool: 'z_ch', x0: 1, y0: 1, x1: 9, y1: 9 }], ['preview', { tool: 'road', x0: -3, y0: 5 }], ['events', {}], ['changes', { cursor: 'aaaaa-1' }], ['proposals', {}],
];
const REFUSED = ['tile {"x":64,"y":3}'];
const strip = r => JSON.parse(JSON.stringify(r, (k, v) => (['growing', 'cursor', 'at', 'city_id'].includes(k) ? undefined : v)));
const known = list => list.filter(([c]) => Object.hasOwn(REGISTRY, c));
async function play(api, list) { const out = {}; for (const [c, i] of known(list)) out[`${c} ${JSON.stringify(i)}`] = strip(await api.call(c, structuredClone(i))); return out; }

describe('the same city on a bare map and in a frame', () => {
  const s = {}; beforeAll(async () => {
    const a = demo('small', 5), b = copy(a, 256); a.clearUndo(); s.frame = [a.world.ox, b.world.ox]; const A = new CityApi(a, { actor: 'prova' }), B = new CityApi(b, { actor: 'prova' });
    s.wrote = [await play(A, WRITES), await play(B, WRITES)]; s.read = [await play(A, READS), await play(B, READS)]; for (const g of [a, b]) g.runDays(40); s.later = [await play(A, READS), await play(B, READS)]; s.saved = [text(a), text(b)];
  }, 60000);
  it('are really kept in different places', () => { expect(s.frame).toEqual([0, 96]); });
  it('every command is known, and only what lies outside is refused', () => { expect(known(WRITES).length + known(READS).length).toBe(WRITES.length + READS.length); expect(Object.entries({ ...s.wrote[0], ...s.read[0] }).filter(([, r]) => !r.ok).map(([k]) => k)).toEqual(REFUSED); });
  it.each(WRITES.map(([c, i]) => `${c} ${JSON.stringify(i)}`))('%s answers the same', k => { expect(s.wrote[1][k]).toEqual(s.wrote[0][k]); });
  it.each(READS.map(([c, i]) => `${c} ${JSON.stringify(i)}`))('%s answers the same, at once and after 40 days', k => { expect(s.read[1][k]).toEqual(s.read[0][k]); expect(s.later[1][k]).toEqual(s.later[0][k]); });
  it('and they save the same file', () => { expect(s.saved[1]).toBe(s.saved[0]); });
});

describe('a city that grows to the west and to the north', () => {
  const s = {}; beforeAll(async () => {
    let g = Game.open(copy(demo('small', 5), 256)); const api = new CityApi(null, { room: new Room({ getGame: () => g, guard: new Guard({ level: 'act' }) }), actor: 'prova' }), ask = async (c, i) => (await api.call(c, i)).data;
    s.first = await ask('status', {}); await api.call('build', { tool: 'road', x0: 0, y0: 9, x1: 0, y1: 16 }); s.b = (await ask('buildings', { limit: 40 })).items; s.tile = await ask('tile', { x: 30, y: 30 }); s.cursor = (await ask('events', {})).cursor;
    g.horizon.grow(3); g.horizon.grow(0); s.grown = await ask('status', {}); s.b1 = (await ask('buildings', { limit: 40 })).items; s.tile1 = await ask('tile', { x: 30, y: 30 });
    s.west = await api.call('tile', { x: -20, y: -20 }); s.beyond = await api.call('build', { tool: 'road', x0: -40, y0: 3 }); s.map = await ask('map', {}); s.lines = (await ask('events', { cursor: s.cursor, kinds: ['land'] })).events; s.sea = await ask('map', { x0: -32, y0: -32, x1: -20, y1: -25 });
    const book = journalOf(g), wide = Game.widen(g, 384); carryBook(g, wide); s.same = journalOf(wide) === book && book.game === wide; g = wide;
    s.b2 = (await ask('buildings', { limit: 40 })).items; s.tile2 = await ask('tile', { x: 30, y: 30 }); await api.call('note', { text: 'dopo', x: 1, y: 2 }); s.after = await ask('events', { cursor: s.cursor });
  }, 60000);
  it('says how far the land goes, with the last tile included', () => { expect(s.first.land).toEqual({ x0: 0, y0: 0, x1: 63, y1: 63 }); expect(s.grown.land).toEqual({ x0: -32, y0: -32, x1: 63, y1: 63 }); expect([s.first.size, s.grown.size, s.grown.growing]).toEqual([64, 64, true]); });
  it('finds everything at the name it had, after two strips and in another frame', () => { expect(s.b.length).toBeGreaterThan(10); expect(s.b1).toEqual(s.b); expect(s.b2).toEqual(s.b); expect(s.tile1).toEqual(s.tile); expect(s.tile2).toEqual(s.tile); });
  it('has tiles with negative names, and says where it ends', () => { expect(s.west.ok).toBe(true); expect([s.west.data.x, s.west.data.y]).toEqual([-20, -20]); expect(s.beyond.error.hint).toContain('x=-32'); });
  it('writes every strip in the logbook', () => { expect(s.lines.map(e => e.side ?? e.text)).toHaveLength(2); expect(JSON.stringify(s.lines[1])).toContain('da x=-32 a x=63 e da y=-32 a y=63'); });
  it('draws the rulers with negative names', () => { const t = JSON.stringify(s.sea); expect(t).toContain('-32 '); expect(t).toContain('-------------'); });
  it('keeps the logbook and its cursors when the frame changes', () => { expect(s.same).toBe(true); expect(s.after.events.map(e => [e.text, e.x, e.y])).toContainEqual(['dopo', 1, 2]); });
});

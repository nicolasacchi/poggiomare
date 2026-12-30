// E and F on a land that grows, and in what each person receives (docs/vita/E-usura.md 15, docs/vita/F-tempi.md 14).
import { describe, it, expect, beforeAll, vi } from 'vitest';
import { Game } from '../src/core/game.js';
import { CityStream } from '../src/net/city-stream.js';
import { SHAPES, clean } from '../src/core/life/index.js';
import { copy } from './land-town.js';
import { aged, bridge } from './wear-town.js';

vi.setConfig({ testTimeout: 90000, hookTimeout: 400000 });
const plain = v => JSON.parse(JSON.stringify(v)); let town;
beforeAll(() => {
  const g = aged(['wear', 'times']), { wear: w, times: t } = g.state; bridge(g); w.policy = { strade: 'rimanda', binari: 'rimanda', acqua: 'rimanda', edifici: 'rimanda', ponti: 'normale' }; for (const s of w.spans) s.c = 420; for (const k in w.cells) w.cells[k] = w.cells[k].map(v => (v < 0 ? v : 420));
  t.guests = { came: 200, left: 120, until: g.state.totalDays + 300, choice: 'accogli' }; g.sim.traffic.stale(); g.sim.traffic.feel(); g.touchUtilities(); town = g;
});

describe('three strips of land, a reload and a wider frame', () => {
  const seen = []; let sizes;
  beforeAll(() => {
    const all = [Game.open(copy(town)), Game.open(copy(town)), Game.open(copy(town, 512))]; sizes = all.map(g => g.world.size);
    for (const side of [3, 0, 1]) { all.forEach((g, k) => { g.runDays(37); g.horizon.grow(side); g.runDays(20); if (k === 1) all[1] = Game.open(copy(g)); }); seen.push(all.map(g => { const { wear, times, funds, population, approval } = plain(g.save()).state; return { wear, times, funds, population, approval }; })); }
  });
  it('are three different ways to the same city', () => { expect(sizes[2]).toBeGreaterThan(sizes[0]); for (const [a, b, c] of seen) { expect(b).toEqual(a); expect(c).toEqual(a); } });
  it('with works and bridges still in their places', () => { expect(seen.at(-1)[0].wear.spans.length).toBeGreaterThan(0); expect(Object.keys(seen.at(-1)[0].wear.cells).length).toBeGreaterThan(3); });
});
describe('who reads what', () => {
  let of; beforeAll(() => { const g = copy(town), { wear: w, times: t } = g.state; w.purse = 777; w.spent = 555; w.was = 333; t.next = 88001; t.nextGuests = 88002; t.ready = 61; of = audience => plain(new CityStream(g, { epoch: 'e', audience }).whole().state); });
  it('nobody receives the day of the next blow, of the next arrival, or the dice', () => { for (const a of ['members', 'visitors']) { const { times } = of(a); for (const k of ['next', 'nextGuests', 'rng']) expect(times, `${a} ${k}`).not.toHaveProperty(k); expect(JSON.stringify(times)).not.toMatch(/8800[12]/); } });
  it('a visitor sees the state of the streets and not the money', () => { const { wear, times } = of('visitors'); expect(wear.cells).toBeTruthy(); for (const k of ['purse', 'spent', 'was']) expect(wear).not.toHaveProperty(k); for (const k of ['need', 'care', 'calm', 'stalls', 'mains']) expect(wear.sum).not.toHaveProperty(k); expect(times).not.toHaveProperty('ready'); });
  it('a member sees both', () => { const { wear, times } = of('members'); expect(wear.purse).toBe(777); expect(times.ready).toBe(61); });
});
describe('a slot written by somebody else', () => {
  const bad = [null, 5, 'x', [], {}, { cells: { '0_0': [1e99, -5, 'a', null, NaN] } }, { cells: { __proto__: [1, 2, 3, 4, 5], zz: 1 }, spans: [{ id: -1 }], works: 'no', policy: { strade: 'gratis' } }, { phase: 'eterna', level: 9, dear: 40, prep: -3, blow: { kind: 'drago', from: 'ieri' }, guests: { came: 1e12, left: 1e13 } }];
  it('is cleaned or thrown away, and the city goes on', () => {
    for (const name of ['wear', 'times']) for (const v of bad) { const raw = plain(town.save()); raw.state[name] = v; const g = Game.load(raw); g.runDays(33); const s = g.state[name]; if (s !== undefined) expect(JSON.stringify(clean(plain(s), SHAPES[name], g.world)), `${name} ${JSON.stringify(v)}`).toBe(JSON.stringify(plain(s))); expect(Number.isFinite(g.state.funds) && Number.isFinite(g.state.population) && Number.isFinite(g.state.approval), `${name} ${JSON.stringify(v)}`).toBe(true); }
  });
});

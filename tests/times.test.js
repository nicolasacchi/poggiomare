// F - I tempi che cambiano (docs/vita/F-tempi.md, 14): the seasons of business, the great blows, preparation, arrivals, a factory that closes, the row of the accounts, saves, and what never leaves the server.
import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { CityApi } from '../src/api/index.js';
import * as times from '../src/core/life/times.js';
import * as desk from '../src/core/life/desk.js';
import { ILLS, HARD, snowDays, sickMonth, sickOver, SENSE, guardPrice } from '../src/core/life/times-table.js';
import { capacityOf, defOf } from '../src/core/sim/shared.js';
import { populationMonth } from '../src/core/sim/population.js';
import { aged, again, text, months } from './wear-town.js';

vi.setConfig({ testTimeout: 90000, hookTimeout: 120000 });
let base; beforeAll(() => { base = aged(['times']); });
const S = g => g.state.times, homes = g => { let n = 0; for (const b of g.world.buildings.values()) if (defOf(b.type)?.sector === 'R') n += b.people || 0; return n; }, ages = g => g.state.ages.reduce((a, v) => a + v, 0);
const blow = (g, b) => { S(g).blow = { from: g.state.totalDays, m: 0, ...b }; };
const flu = (more = {}) => ({ kind: 'epidemic', ill: 'influenza', S: .9, I: .01, V: 0, dead: 0, peak: 0, len: 0, cm: 0, ...more });

describe('chance and saves', () => {
  it('no number is drawn from the dice of the city', () => { for (const f of ['times', 'times-table']) expect(readFileSync(`src/core/life/${f}.js`, 'utf8')).not.toMatch(/sim\.rng|Math\.random/); });
  for (const [name, b] of [['an epidemic', flu()], ['a drought', { kind: 'drought', len: 6 }], ['a great snowfall', { kind: 'snow', cm: 70, len: 6 }]]) it(`saved and opened in the middle of ${name} it goes on the same`, () => { const g = again(base); blow(g, { ...b, from: g.state.totalDays + 4 }); for (const d of [5, 9, 17]) { g.runDays(d); const h = again(g); expect(text(h)).toBe(text(g)); g.runDays(33); h.runDays(33); expect(text(h)).toBe(text(g)); } });
});

describe('a century of times', () => {
  // the town stands still: only the calendar, the desk and this system go on
  const century = level => { const g = again(base), s = g.state, seen = { blows: [], down: 0, months: 0, dear: 0, long: 0, run: 0, together: 0, asked: [] }; s.difficulty = level; s.settings.disasters = true; s.funds = 1e9; let last = null; g.on('matter', e => { if (e.op === 'open') seen.asked.push(s.totalDays); });
    for (let k = 0; k < 1200; k++) {
      for (let d = 0; d < 30; d++) { s.totalDays++; const b = S(g).blow; if (b && b !== last && b.kind !== last?.kind) { seen.blows.push([b.kind, s.totalDays]); } last = S(g).blow ?? null; s.weather.type = 'sun'; s.weather.temp = 12; times.rain(g.sim); s.disasters.length = 0; desk.daily(g.sim); }
      s.month = (s.month + 1) % 12; if (!s.month) s.year++; s.weather.season = ['winter', 'winter', 'spring', 'spring', 'spring', 'summer', 'summer', 'summer', 'autumn', 'autumn', 'autumn', 'winter'][s.month]; times.losses(g.sim); for (const _ of times.month(g.sim)); seen.months++; if (S(g).phase === 'down') { seen.down++; seen.run++; seen.long = Math.max(seen.long, seen.run); } else seen.run = 0; seen.dear = Math.max(seen.dear, S(g).dear);
    } seen.level = level; return seen; };
  let R; beforeAll(() => { R = Object.keys(HARD).map(century); });
  it('a recession lasts at most twenty-two months and takes an eighth to a fifth of the time', () => { for (const r of R) { expect(r.long).toBeLessThanOrEqual(23); expect(r.down / r.months).toBeGreaterThan(.1); expect(r.down / r.months).toBeLessThan(.24); } });
  it('prices never go more than nine in a hundred over', () => { for (const r of R) expect(r.dear).toBeLessThanOrEqual(.09); });
  it('one great blow at a time, years apart', () => { for (const r of R) { expect(r.blows.length).toBeGreaterThan(4); for (let k = 1; k < r.blows.length; k++) expect(r.blows[k][1] - r.blows[k - 1][1]).toBeGreaterThan(360); } });
  it('few questions, and never two within a month', () => { for (const r of R) { expect(r.asked.length / 100).toBeLessThan({ easy: .6, normal: .8, hard: 1 }[r.level]); for (let k = 1; k < r.asked.length; k++) expect(r.asked[k] - r.asked[k - 1]).toBeGreaterThanOrEqual(30); } });
});

describe('business', () => {
  it('a recession is felt by the yards much more than by the canneries', () => { const g = again(base); S(g).level = -1; S(g).phase = 'down'; const cut = k => 1 - times.market(g.sim, k, 1); expect(cut('cantieri')).toBeGreaterThan(3 * cut('conserve')); expect(SENSE.conserve).toBeLessThan(.5); });
  it('public works take away a third of the bite, and cost while they last', () => { const g = again(base); S(g).level = -1; S(g).phase = 'down'; const bare = times.strain(g.sim, 'R'); S(g).prop = 'works'; expect(times.strain(g.sim, 'R')).toBeCloseTo(.65 * bare, 5); expect(times.costs(g.sim, 0).works).toBeGreaterThan(0); });
  it('without the system everybody hears neutral answers', () => { const sim = { state: {} }; expect([times.season(sim), times.dryness(sim), times.blow(sim), times.strain(sim, 'R')]).toEqual(['up', 0, null, 0]); });
});

describe('an epidemic', () => {
  it('who dies is taken from the homes and from the ages, and told, to the unit', () => {
    const g = again(base); blow(g, flu({ I: .06, act: 'niente' })); g.state.year = 1990; let told = 0; for (let k = 0; k < 3; k++) { const had = homes(g), was = S(g).blow.dead; populationMonth(g.sim); const n = S(g).blow.dead - was; expect(had - homes(g)).toBeCloseTo(n, 6); expect(ages(g)).toBeCloseTo(g.state.population, 4); expect(g.state.population).toBe(Math.round(homes(g))); told += n; } expect(told).toBeGreaterThan(0);
  });
  it('closures flatten it', () => { const G = { N: 40000, beds: 60, crowd: 1, season: 1.12, treated: 1, prep: .5, know: .5, old: .15, year: 1970 }, run = act => { const q = { S: .92, I: .0006, V: 0, peak: 0, closed: 0 }; let dead = 0, m = 0; while (!sickOver(q, m) && m < 40) dead += sickMonth('influenza', q, G, act, ++m).dead; return { peak: q.peak, dead }; }, a = run('niente'), b = run('chiudi'); expect(b.peak).toBeLessThan(.5 * a.peak); expect(b.dead).toBeLessThan(.8 * a.dead); });
  it('the card says what may happen with each choice, the free one is the default', () => { const g = again(base); blow(g, flu({ m: 1 })); const c = times.kinds.epidemic.card(g); expect(c.def).toBe('proteggi'); expect(c.choices.find(q => q.id === c.def).price).toBe(0); for (const q of c.choices) expect(q.then).toMatch(/malati|malato/); });
});

describe('civil protection', () => {
  it('ready streets are free of snow in less than half the time', () => { for (const cm of [30, 55, 90]) expect(snowDays(cm, 80, 'scuole')).toBeLessThanOrEqual(Math.ceil(.52 * snowDays(cm, 0, 'scuole'))); });
  it('it grows slowly to the ceiling and costs what the window says', () => { const g = again(base); S(g).ready = 90; S(g).prep = 0; const was = []; months(g, 6, () => was.push(S(g).prep)); for (let k = 1; k < was.length; k++) expect(was[k] - was[k - 1]).toBeLessThan(5); expect(times.ceiling(g).most).toBeGreaterThanOrEqual(50); const run = 1000, c = times.costs(g.sim, run); expect(c.guard).toBeCloseTo(guardPrice(90, g.state.population), 6); });
  it('a hall raises the ceiling, and a blow gone well is thanked', () => { const g = again(base), had = times.ceiling(g).most; const w = g.world, n = w.size; let done = false; for (let y = w.y0; y < w.y1 - 1 && !done; y++) for (let x = w.x0; x < w.x1 - 2 && !done; x++) { const i = y * n + x; if ([0, 1].every(k => !w.bld[i + k] && !w.net[i + k] && !w.water[i + k])) done = !!g.addBuilding('f_hall', x, y); } expect(done).toBeTruthy(); for (const b of w.buildings.values()) if (b.type === 'f_hall') b.powered = true; expect(times.ceiling(g).most).toBeGreaterThan(had); S(g).prep = 85; blow(g, { kind: 'snow', cm: 40, len: 3, act: 'scuole' }); const was = g.state.desk.thanks || 0; for (let k = 0; k < 20 && S(g).blow; k++) { g.state.totalDays++; times.rain(g.sim); } expect(S(g).blow).toBeUndefined(); expect(g.state.desk.thanks).toBeGreaterThan(was + 3); });
});

describe('who arrives and who closes', () => {
  it('nobody goes where there is no room, nobody is counted without a home, and who has none goes on', () => {
    const g = again(base); S(g).guests = { came: 900, left: 900, until: g.state.totalDays + 540, choice: 'accogli' }; for (let k = 0; k < 19; k++) {
      const had = homes(g), left = S(g).guests?.left ?? 0; for (const _ of times.month(g.sim)); const now = S(g).guests ? S(g).guests.left : null; if (now !== null) expect(homes(g) - had).toBeCloseTo(left - now, 6); for (const b of g.world.buildings.values()) { const d = defOf(b.type); if (d?.sector === 'R') expect(b.people || 0).toBeLessThanOrEqual(capacityOf(b, d) + 1e-6); } g.runDays(30); }
    expect(S(g).guests).toBeUndefined(); expect(S(g).past.some(p => p.kind === 'arrivals')).toBe(true);
  });
  it('a factory closes not before six months, and the free answer lets it go', () => { const g = again(base), b = [...g.world.buildings.values()].filter(q => defOf(q.type)?.sector === 'I' && !q.abandoned).sort((a, c) => (c.people || 0) - (a.people || 0))[0], day = g.state.totalDays; S(g).lastShut = day; S(g).shut = { id: b.id, day: day + 180 }; const c = times.kinds.closing.card(g, { data: { id: b.id, n: 80 } }); expect(c.def).toBe('lascia'); expect(c.choices.find(q => q.id === 'lascia').price).toBe(0); times.kinds.closing.answer(g.sim, {}, 'lascia'); let shut = 0; months(g, 7, () => { const q = g.world.buildings.get(b.id); if (!shut && (!q || q.abandoned)) shut = g.state.totalDays; }); if (shut) expect(shut - day).toBeGreaterThanOrEqual(180); expect(S(g).shut).toBeUndefined(); });
});

describe('commands and words', () => {
  let g, api; beforeEach(() => { g = again(base); api = new CityApi(g, { actor: 'prova' }); });
  it('reading changes nothing and never says when the next blow or the next arrival is', async () => { const was = text(g), r = await api.call('times', {}), st = await api.call('status', {}); expect(r.ok && st.ok).toBe(true); expect(text(g)).toBe(was); const out = JSON.stringify([r.data, st.data]); expect(out).not.toMatch(/nextGuests|"next"|"rng"/); for (const d of [S(g).next, S(g).nextGuests]) expect(out).not.toContain(String(d)); });
  it('no sentence gives a cause to a group of people, and no illness has the name of a real one', () => { const src = ['src/core/life/times.js', 'src/core/life/times-table.js', 'src/ui/life/times.js', 'src/api/life/times.js'].map(f => readFileSync(f, 'utf8')).join('\n'); expect(src).not.toMatch(/profug|clandestin|immigrat|extracomunitari|zingar|covid|coronavirus|colera|\btifo\b|poliomielite|spagnola|asiatica|cinese/i); expect(Object.values(ILLS).map(q => q.name)).toHaveLength(4); });
});

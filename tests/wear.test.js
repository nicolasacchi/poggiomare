// E - La città che si consuma (docs/vita/E-usura.md, 15): what wears, what mends it, bridges, rain, the row of the accounts, saves, what each role sees, maps and page.
import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { CityApi } from '../src/api/index.js';
import { HAZ, NET } from '../src/core/constants.js';
import * as wear from '../src/core/life/wear.js';
import * as desk from '../src/core/life/desk.js';
import { clean } from '../src/core/life/shape.js';
import { SHAPES } from '../src/core/life/shapes.js';
import { GROUPS, spread, forecast, bill, yardsAt } from '../src/core/life/wear-table.js';
import { BUILDINGS } from '../src/core/catalog.js';
import { home, wearAt, drainsAt, STEPS, DRAINS, paintWear } from '../src/core/life/wear-seen.js';
import { aged, again, text, toMonth, months, bridge, tire, still } from './wear-town.js';

vi.setConfig({ testTimeout: 90000, hookTimeout: 120000 });
let base; beforeAll(() => { base = aged(['wear']); });
const all = policy => Object.fromEntries(GROUPS.map(g => [g, policy])), W = g => g.state.wear, span = (g, id) => W(g).spans.find(s => s.id === id);

describe('chance and saves', () => {
  it('no number is drawn from the dice of the city', () => { for (const f of ['wear', 'wear-table', 'wear-seen']) expect(readFileSync(`src/core/life/${f}.js`, 'utf8')).not.toMatch(/sim\.rng|Math\.random/); });
  it('saved and opened on any day it goes on the same', () => { const g = again(base); W(g).policy = all('rimanda'); for (const d of [3, 11, 17]) { g.runDays(d); const h = again(g); expect(text(h)).toBe(text(g)); g.runDays(33); h.runDays(33); expect(text(h)).toBe(text(g)); } });
  it('changed in the middle of a month it goes on the same', () => { const g = again(base); g.runDays(9); expect(g.live('wear', w => { w.streets = 'calma'; }).ok).toBe(true); g.runDays(2); const h = again(g); g.runDays(25); h.runDays(25); expect(text(h)).toBe(text(g)); });
  it('a square without rails keeps its five places through a save', () => { const g = again(base), k = Object.keys(W(g).cells).find(q => W(g).cells[q].includes(-1)); expect(k).toBeDefined(); expect(W(again(g)).cells[k]).toEqual(W(g).cells[k]); expect(W(g).cells[k]).toHaveLength(5); });
  it('two thousand squares and two hundred bridges stay under 200 kB', () => { const slot = { ...structuredClone(W(base)), cells: {}, was: {}, spans: [] }; for (let k = 0; k < 2048; k++) { slot.cells[`${k % 64}_${k >> 6}`] = [812, 903, 745, -1, 688]; slot.was[`${k % 64}_${k >> 6}`] = [1240, 820, 410, 0, 5200]; } for (let k = 0; k < 200; k++) slot.spans.push({ id: k + 1, at: { x: k, y: 3 }, c: 700, state: 'limit', day: 40 }); expect(JSON.stringify(slot).length).toBeLessThan(200000); expect(Object.keys(clean(slot, SHAPES.wear, base.world).cells)).toHaveLength(2048); });
});

describe('a century on a town that stands still', () => {
  let R; beforeAll(() => { R = {}; for (const p of ['rimanda', 'normale', 'previeni']) { const g = again(base), q = R[p] = { low: [101, 101, 101, 101, 101], sum: [0, 0, 0, 0, 0], n: 0 }; g.state.funds = 1e9; W(g).policy = all(p); q.cost = still(g, wear, 100, (k, cost) => { W(g).sum.c.forEach((c, j) => { if (c >= 0 && k > 240) { q.low[j] = Math.min(q.low[j], c / 10); q.sum[j] += c / 10; } }); if (k > 240) q.n++; if (k === 119) q.ten = cost; }); q.income = g.sim.lastIncome; } });
  it('putting off costs less at first and much more over the century', () => { expect(R.rimanda.ten).toBeLessThan(R.normale.ten); expect(R.rimanda.cost).toBeGreaterThan(1.2 * R.normale.cost); });
  it('the ordinary setting stays between 2 and 7 percent of the income', () => { const share = R.normale.cost / 100 / R.normale.income; expect(share).toBeGreaterThan(.02); expect(share).toBeLessThan(.07); });
  it('Normale never lets a kind fall under 45, Previeni never under 70 on average', () => { for (const v of R.normale.low) expect(v).toBeGreaterThan(45); R.previeni.sum.forEach((v, j) => { if (R.previeni.low[j] < 101) expect(v / R.previeni.n).toBeGreaterThan(70); }); });
  it('squares laid in the same year do not fall due together', () => { const due = new Set(); for (let k = 0; k < 40; k++) due.add(spread(`${k}_3`, 0)); expect(due.size).toBeGreaterThan(9); });
  it('what the window foresees goes the way the months go', () => { const f = p => forecast(W(base), p, 25), sum = l => l.reduce((a, v) => a + v, 0); expect(f('previeni').c[0]).toBeGreaterThan(f('normale').c[0]); expect(f('normale').c[0]).toBeGreaterThan(f('rimanda').c[0]); expect(sum(f('rimanda').cost.slice(0, 6))).toBeLessThanOrEqual(sum(f('normale').cost.slice(0, 6)) + 1); });
});

describe('bridges', () => {
  let g, s; beforeEach(() => { g = again(base); s = bridge(g); });
  it('a tired one is limited, then closed, and by itself it never falls', () => {
    W(g).policy = all('rimanda'); tire(g, s, 40); months(g, 1); expect(span(g, s.id).state).toBe('limit'); tire(g, s, 20); months(g, 5); expect(span(g, s.id).state).toBe('shut'); const i = s.at.y * g.world.size + s.at.x; W(g).policy = all('rimanda'); g.state.funds = 1e9;
    still(g, wear, 60); expect(span(g, s.id).state).toBe('shut'); expect(g.world.net[i] & NET.BRIDGE).toBeTruthy();
  });
  it('nobody passes over a closed one', () => { const i = s.at.y * g.world.size + s.at.x, T = { mask: new Uint16Array(g.world.net.length).fill(65535), board: new Uint16Array(g.world.net.length).fill(65535), feel() {} }; W(g).spans.find(q => q.id === s.id).state = 'shut'; wear.ways(T, g.sim); expect(T.mask[i] & 1).toBe(0); expect(T.mask[i] & (1 << 8)).toBeTruthy(); });
  it('kept open against the advice it falls only after a year and three warnings', () => {
    const fell = [], warned = []; g.on('news', e => { if (e.type === 'wearWarn') warned.push(g.state.totalDays); if (e.type === 'wearFall') fell.push(g.state.totalDays); }); const q = W(g).spans.find(z => z.id === s.id); q.state = 'risk'; q.day = g.state.totalDays; const from = q.day; g.state.funds = 1e9; W(g).policy = all('rimanda');
    still(g, wear, 40, () => { const z = span(g, s.id); if (z?.state === 'risk') z.c = 60; }); if (span(g, s.id) === undefined) expect(g.world.net[s.at.y * g.world.size + s.at.x] & NET.BRIDGE).toBeFalsy(); for (const d of fell) { expect(d - from).toBeGreaterThan(360); expect(warned.filter(w => w < d).length).toBeGreaterThanOrEqual(3); } expect(span(g, s.id)).toBeUndefined();
  });
  it('mended by who governs it is as new, and it costs what was said', async () => { W(g).policy = all('rimanda'); tire(g, s, 20); months(g, 5); expect(span(g, s.id).state).toBe('shut'); const api = new CityApi(g, { actor: 'prova' }), had = g.state.funds, p = await api.call('set_upkeep', { mend: s.id, preview: true }); expect(p.ok, JSON.stringify(p.error)).toBe(true); expect(g.state.funds).toBe(had); const r = await api.call('set_upkeep', { mend: s.id }); expect(r.ok).toBe(true); expect(had - g.state.funds).toBeCloseTo(p.data.cost, 0); expect(span(g, s.id)).toMatchObject({ c: 950 }); expect(span(g, s.id).state).toBeUndefined(); });
});

describe('rain and drains', () => {
  const pour = (g, days) => { let hit = 0; for (let k = 0; k < days; k++) { g.state.totalDays += 97; W(g).floods = []; for (const q in W(g).cells) if (W(g).cells[q][2] >= 0) W(g).cells[q][2] = 380; g.state.weather.type = 'storm'; g.state.month = k % 12; if (wear.rain(g.sim)) hit += W(g).floods.at(-1).n; g.world.hazard.fill(0); } return hit; };
  let g; beforeEach(() => { g = again(base); });
  it('old drains let some storms into the street, for a couple of days, and nothing burns or falls', () => { expect(pour(g, 120)).toBeGreaterThan(4); g = again(base); const n = g.world.buildings.size; for (const q in W(g).cells) W(g).cells[q][2] = 100; g.state.weather.type = 'storm'; let k = 0; while (!W(g).floods?.length && k++ < 200) { g.state.totalDays++; wear.rain(g.sim); } expect(g.world.hazard.includes(HAZ.FLOOD)).toBe(true); g.state.weather.type = 'sun'; g.runDays(5); expect(g.world.hazard.includes(HAZ.FLOOD)).toBe(false); expect(g.world.buildings.size).toBe(n); });
  it('separate drains take away at least sixty floods in a hundred', () => { const plain = pour(g, 200); g = again(base); W(g).separate = true; W(g).convert = 100; expect(pour(g, 200)).toBeLessThan(.4 * plain); });
  it('a map says it before the rain does', () => { home.game = g; const k = Object.keys(W(g).cells).find(q => W(g).cells[q][2] >= 0); W(g).cells[k][2] = 0; const [X, Y] = k.split('_').map(Number), w = g.world; let seen = null; for (let y = Y * 16; y < Y * 16 + 16; y++) for (let x = X * 16; x < X * 16 + 16; x++) { const i = (y + w.oy) * w.size + x + w.ox; if (w.net[i]) seen ??= drainsAt(g, w, i); } expect(DRAINS[seen][0]).toMatch(/[lx]/); });
});

describe('what it changes', () => {
  let g; beforeEach(() => { g = again(base); });
  const at = v => { for (const k in W(g).cells) W(g).cells[k][0] = v; };
  it('a worn street is expected to be slower, a sound one is not', () => { expect(wear.felt(g.sim)).toBeNull(); at(200); const f = wear.felt(g.sim), i = g.world.net.findIndex(v => v & NET.ROAD); expect(f[i]).toBeGreaterThan(g.world.traffic[i]); });
  it('good care pays back: goodwill and value of the homes', () => { at(300); const bad = again(g); at(940); months(g, 14); months(bad, 14, q => { for (const k in W(q).cells) W(q).cells[k][0] = Math.min(W(q).cells[k][0], 300); }); expect(g.state.desk.thanks).toBeGreaterThan(2); expect(g.state.desk.thanks).toBeGreaterThan((bad.state.desk.thanks || 0) + 2); expect(g.state.averages.value).toBeGreaterThan(bad.state.averages.value); });
  it('thirty an hour takes away a third of the injured and hardly lengthens the trip', () => { const h = again(g); g.live('wear', w => { w.streets = 'calma'; }); months(g, 4); months(h, 4); expect(W(g).sum.hurt).toBeLessThan(.7 * W(h).sum.hurt); expect(g.state.transport.avgCommute).toBeLessThan(1.05 * h.state.transport.avgCommute + .5); });
  it('a department whose buildings fall to pieces works worse', () => { const eff = sim => { const e = { ...sim.eff }; wear.factors(sim); return e; }, was = { ...g.sim.eff }; for (const k in W(g).cells) if (W(g).cells[k][4] >= 0) W(g).cells[k][4] = 100; eff(g.sim); expect(Object.keys(was).some(d => g.sim.eff[d] < was[d])).toBe(true); });
  it('the card of the yard says how many have work', () => { expect([yardsAt(0, 9e4), yardsAt(1, 9e4), yardsAt(2, 24999), yardsAt(2, 25000), yardsAt(5, 9e5)]).toEqual([0, 1, 1, 2, 2]); expect(BUILDINGS.e_yard.desc).toMatch(/Ne basta uno; un secondo serve dai 25\.000 abitanti/); });
  it('works leave every street open', () => { W(g).policy = all('previeni'); at(500); toMonth(g); expect(W(g).works.length).toBeGreaterThan(0); for (const o of W(g).works) for (const i of o.tiles || []) expect(g.world.hazard[i]).toBe(0); });
  it('shoddy work takes its points and nothing else', () => { const i = g.world.net.findIndex(v => v & NET.ROAD), k = wear.cellOf(g, i % g.world.size, (i / g.world.size) | 0), was = W(g).cells[k].slice(); wear.shoddy(g.sim, [i, i], 10); expect(W(g).cells[k]).toEqual([was[0] - 100, ...was.slice(1)]); });
});

describe('the accounts', () => {
  it('the row is what leaves the cash, to the florin, and the other rows do not move', () => {
    const g = again(base); let wrong = 0; months(g, 14, () => { const s = g.state; wrong += Math.abs(g.sim.proj.expense.wear - bill(W(g), false).total) > 1e-6 && W(g).streets !== 'normale' ? 1 : 0; void s; }); expect(wrong).toBe(0);
    const s = g.state, sum = o => Object.values(o).reduce((a, v) => a + v, 0); while (s.day !== 28) g.runDays(1); const had = s.funds, y0 = sum(s.budget.ytd.income) - sum(s.budget.ytd.expense); while (s.day !== 2) g.runDays(1); if (s.month !== 0) expect(s.funds - had).toBeCloseTo(sum(s.budget.ytd.income) - sum(s.budget.ytd.expense) - y0, 0);
  });
  it('thirty an hour and dear kerbs change the row, never the slot of the others', () => { const g = again(base), B = bill(W(g), false).total; W(g).streets = 'calma'; expect(bill(W(g), false).total).toBeGreaterThan(B); W(g).streets = 'normale'; W(g).kerbs = 'pagamento'; expect(bill(W(g), false).total).toBeLessThanOrEqual(B); });
  it('in thrift everything is put off, and the fund asks nothing', () => { const l = bill(W(base), true); expect(l.fund).toBe(0); expect(l.total).toBeLessThanOrEqual(bill(W(base), false).total); });
});

describe('questions', () => {
  it('a century of the ordinary setting asks at most once a year, never two together, and never needs a coin', () => {
    const g = again(base), asked = []; g.state.funds = 1e9; g.on('matter', e => { if (e.op === 'open') { asked.push(g.state.totalDays); const c = desk.card(g); expect(c.choices.find(q => q.id === c.def).price || 0).toBe(0); expect(c.choices.length).toBeLessThanOrEqual(4); } }); const s = g.state;
    for (let k = 0; k < 1200; k++) { s.totalDays++; for (let d = 0; d < 29; d++) { desk.daily(g.sim); s.totalDays++; } s.month = (s.month + 1) % 12; if (!s.month) s.year++; for (const _ of wear.month(g.sim, { newYear: !s.month })); } expect(asked.length).toBeLessThan(100); for (let k = 1; k < asked.length; k++) expect(asked[k] - asked[k - 1]).toBeGreaterThanOrEqual(30);
  });
});

describe('commands and maps', () => {
  let g, api; beforeEach(() => { g = again(base); api = new CityApi(g, { actor: 'prova' }); });
  it('reading changes nothing', async () => { const was = text(g); for (const c of ['upkeep', 'status', 'problems']) expect((await api.call(c, {})).ok, c).toBe(true); for (const l of ['wear', 'drains']) { const r = await api.call('map', { layers: [l] }); expect(r.ok, l).toBe(true); expect(JSON.stringify(r.data)).toMatch(/usura|stato|tiene|allaga/i); } expect(text(g)).toBe(was); });
  it('where it is not in use it says so, and nothing is written', async () => { const old = again(base); delete old.state.wear; delete old.state.desk; const was = text(old), p = new CityApi(old, { actor: 'prova' }); for (const [c, i] of [['set_upkeep', { policy: 'previeni' }], ['set_streets', { streets: 'calma' }], ['upkeep', {}]]) { const r = await p.call(c, i); if (!r.ok) expect(r.error.message.length).toBeGreaterThan(5); } expect(text(old)).toBe(was); });
  it('what the map draws is what it says in letters', () => { home.game = g; for (const k in W(g).cells) W(g).cells[k][0] = 300; const w = g.world, i = w.net.findIndex(v => v & NET.ROAD), out = [0, 0, 0, 0]; expect(STEPS[wearAt(g, w, i)][0]).toBe('3'); paintWear(w, i, out); expect(out[3]).toBeGreaterThan(200); paintWear(w, w.net.findIndex((v, k) => !v && !w.bld[k] && !w.under[k]), out); expect(out[3]).toBeLessThan(120); });
});

// E and F in words: what the windows, the newspaper, the advisors, the problems and the maps say, in good times and in the worst ones (docs/VITA2.md, 6). The pictures are looked at by hand.
import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { sayWear, levels, turning, praise } from '../src/ui/life/wear.js';
import { sayTimes, sayGuard, worthOf } from '../src/ui/life/times.js';
import * as wear from '../src/core/life/wear.js';
import * as times from '../src/core/life/times.js';
import { STEP_WORD } from '../src/core/life/wear-table.js';
import { STEPS, DRAINS } from '../src/core/life/wear-seen.js';
import { CityApi } from '../src/api/index.js';
import { councilReport } from '../src/core/advisors.js';
import { whyCity } from '../src/ui/why.js';
import { buildModel } from '../src/render/models.js';
import { aged, again, bridge } from './wear-town.js';

vi.setConfig({ testTimeout: 90000, hookTimeout: 120000 });
const BROKEN = /undefined|NaN|\[object|null|Infinity/; let base, span; beforeAll(() => { base = aged(['wear', 'times']); span = bridge(base); });
/** The town in one of its worst days. */
const worst = g => {
  const w = g.state.wear, t = g.state.times, day = g.state.totalDays; for (const k in w.cells) w.cells[k] = w.cells[k].map(v => (v < 0 ? v : 210)); w.sum = { ...w.sum, c: w.sum.c.map(v => (v < 0 ? v : 210)), backlog: 9000, leak: .3 }; w.floods = [{ at: { ...span.at }, day: day - 3, n: 2 }]; for (const s of w.spans) if (s.id === span.id) Object.assign(s, { c: 180, state: 'shut', day }); else Object.assign(s, { c: 400, state: 'limit', day });
  t.phase = 'down'; t.level = -1; t.dear = .06; t.prep = 12; t.guests = { came: 300, left: 200, until: day + 200, choice: 'accogli' }; return g;
};
const BLOWS = [{ kind: 'epidemic', ill: 'influenza', S: .8, I: .03, V: 0, dead: 1, peak: .03, len: 0, cm: 0 }, { kind: 'drought', len: 6 }, { kind: 'snow', cm: 55, len: 4 }, { kind: 'woods', at: { x: 9, y: 9 }, len: 60, cm: 400 }, { kind: 'bridge', at: { x: 9, y: 9 } }];

describe('sentences', () => {
  let g; beforeEach(() => { g = again(base); });
  it('the row says how the streets are, and first what is shut', () => { expect(sayWear(wear.report(g))).toMatch(/^Strade a \d+ su 100: /); expect(sayWear(wear.report(worst(g)))).toMatch(/Un ponte è chiuso/); expect(sayWear({ measured: false })).toMatch(/fine del mese/); });
  it('putting off pays now and costs later, and the window says when it turns', () => { const L = levels(wear && worst(g).state.wear); expect(L[0].now).toBeLessThan(L[1].now); expect(L[1].now).toBeLessThan(L[2].now); expect(L[0].later).toBeGreaterThan(L[1].later); expect(L[0].c).toBeLessThan(L[1].c); expect(L[1].c).toBeLessThan(L[2].c); expect(turning(g.state.wear)).toBeGreaterThan(1); });
  it('good streets are worth points only over 68', () => { expect(praise(68)).toBe(0); expect(praise(undefined)).toBe(0); expect(praise(90)).toBeGreaterThan(3); expect(praise(90)).toBeLessThan(7); });
  it('every season and every blow, announced and here, has its sentence', () => {
    for (const phase of ['up', 'boom', 'slow', 'down']) { g.state.times.phase = phase; expect(sayTimes(times.report(g))).not.toMatch(BROKEN); }
    for (const b of BLOWS) for (const [m, from] of [[0, 9], [2, -40]]) { g.state.times.blow = { ...b, m, from: g.state.totalDays + from }; const t = sayGuard(times.report(g)); expect(t.length, b.kind).toBeGreaterThan(10); expect(t, b.kind).not.toMatch(BROKEN); }
    for (const p of [0, 20, 60, 100]) for (const t of worthOf(p)) expect(t).not.toMatch(BROKEN);
  });
  it('the words for a condition fit streets, pipes and bridges alike', () => { for (const w of STEP_WORD) expect(w).not.toMatch(/nuov[oaie]|consumat|malandat|rotto/); });
});
describe('who speaks of it', () => {
  let g, api; beforeEach(() => { g = worst(again(base)); api = new CityApi(g, { actor: 'prova' }); });
  it('advisors, problems, status and the two registers have no hole, whatever is going on', async () => {
    for (const b of [undefined, ...BLOWS]) { if (b) g.state.times.blow = { ...b, m: 1, from: g.state.totalDays - 5 }; else delete g.state.times.blow; for (const f of [councilReport, whyCity]) expect(JSON.stringify(f(g))).not.toMatch(/undefined|NaN|\[object/); for (const c of ['problems', 'status', 'upkeep', 'times']) { const r = await api.call(c, {}); expect(r.ok, c).toBe(true); expect(JSON.stringify(r.data), c).not.toMatch(/undefined|NaN|\[object/); } }
    const ids = (await api.call('problems', { limit: 30 })).data.problems.map(p => p.id); expect(ids.some(k => /^wear_bridge/.test(k)) && ids.some(k => /^wear_streets/.test(k))).toBe(true);
  });
  it('every piece of news has its headline', () => { const paper = readFileSync('src/core/newspaper.js', 'utf8'), src = ['wear', 'times'].map(f => readFileSync(`src/core/life/${f}.js`, 'utf8')).join(''); const kinds = new Set([...src.matchAll(/'((?:wear|times)[A-Z]\w+)'/g)].map(m => m[1])); expect(kinds.size).toBeGreaterThan(18); for (const k of kinds) expect(paper, k).toMatch(new RegExp(`\\b${k}\\b`)); });
  it('every question has at most four answers, a free default and no hole', () => {
    const spots = { at: { ...span.at }, data: { cost: 100, len: 4, axis: 0, bits: 1, id: [...g.world.buildings.values()].find(b => /^I/.test(b.type)).id, n: 90, why: 1 } }; g.state.times.shut = { id: spots.data.id, day: g.state.totalDays + 170 };
    const look = (kinds, k) => { const c = kinds[k].card(g, { kind: k, ...spots }), d = c.choices.find(q => q.id === c.def); expect(c.choices.length, k).toBeLessThanOrEqual(4); expect(d, k).toBeDefined(); expect(d.price || 0, k).toBe(0); expect(d.yearly || 0, k).toBe(0); expect(d.allowed, k).not.toBe(false); expect(JSON.stringify(c), k).not.toMatch(/undefined|NaN|\[object/); expect(c.title.length, k).toBeLessThan(70); };
    for (const k in wear.kinds) look(wear.kinds, k); for (const k in times.kinds) { const b = BLOWS.find(q => q.kind === k); if (b) g.state.times.blow = { ...b, m: 1, from: g.state.totalDays }; look(times.kinds, k); }
  });
});
describe('what is drawn', () => {
  const light = h => { const [r, a, b] = [1, 3, 5].map(k => parseInt(h.slice(k, k + 2), 16) / 255).map(c => (c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4)); return .2126 * r + .7152 * a + .0722 * b; };
  it('each step of the two maps is darker than the one before: they read without telling hues apart', () => { for (const L of [STEPS, DRAINS]) for (let k = 2; k < L.length; k++) expect(light(L[k][2]), L[k][1]).toBeLessThan(.8 * light(L[k - 1][2])); });
  it('the five buildings have a model that stands in its lot', () => { for (const [t, w, h] of [['e_yard', 2, 2], ['e_basin', 2, 2], ['e_silo', 2, 2], ['f_hall', 2, 1], ['f_shelter', 2, 2]]) { const m = buildModel(t, 0); expect(m, t).toBeTruthy(); const P = m.position?.array || m.p || m.attributes?.position?.array; if (P) for (let k = 0; k < P.length; k += 3) { expect(Math.abs(P[k]), t).toBeLessThanOrEqual(w / 2 + .06); expect(Math.abs(P[k + 2]), t).toBeLessThanOrEqual(h / 2 + .06); } } });
});

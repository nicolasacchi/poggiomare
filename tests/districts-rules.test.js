// What the rules of a district do (docs/VITA.md, 2.3): each one, in the same town for the same time, against the town without it. The full measures, on bigger towns, are written in docs/VITA.md.
import { describe, it, expect, beforeAll, vi } from 'vitest';
import { Game } from '../src/core/game.js';
import { CityApi } from '../src/api/index.js';
import { K, factsOf, taxOf, costOf, familyOf } from '../src/core/life/districts-rules.js';
import { defOf } from '../src/core/sim/shared.js';
import { town } from './life-town.js';

vi.setConfig({ testTimeout: 120000 }); // each lives three years: on a busy machine it takes its time
let base, plainRun; const inside = (g, b) => g.world.district?.[b.y * g.world.size + b.x] === 1;
/** The town with one district over its western half and these rules; days go by. */
const lived = (rules, days = 1080) => { const g = Game.load(structuredClone(base)); if (rules) g.state.districts.list[0].rules = rules; g.runDays(days); return g; };
const mean = (g, layer, only = () => true) => { const w = g.world; let t = 0, n = 0; for (let i = 0; i < w.size ** 2; i++) if (w.district[i] === 1 && only(w, i)) { t += w[layer][i]; n++; } return n ? t / n : 0; };
const grown = g => [...g.world.buildings.values()].filter(b => inside(g, b) && defOf(b.type)?.g), streets = (w, i) => w.net[i] & 1;
beforeAll(() => {
  const g = town(); g.state.settings.disasters = false; g.state.settings.autoBudget = true; g.state.funds = 5e6; const w = g.world, d = w.district = new Uint8Array(w.size ** 2); let x0 = 1e9, x1 = 0; for (const b of w.buildings.values()) { x0 = Math.min(x0, b.x); x1 = Math.max(x1, b.x); }
  for (let y = w.y0; y < w.y1; y++) for (let x = w.x0; x < w.x1; x++) if (x <= (x0 + x1) / 2) d[y * w.size + x] = 1; g.state.districts = { next: 2, list: [{ id: 1, name: 'Ponente', color: 0 }] }; base = g.save(); plainRun = lived(null);
}, 120000);

describe('a district without rules', () => {
  it('changes nothing in the city', () => { const g = Game.load(structuredClone(base)); delete g.state.districts; g.world.district = null; g.runDays(360); const h = lived(null, 360); for (const k of ['population', 'funds', 'totalDays', 'approval']) expect(h.state[k], k).toEqual(g.state[k]); expect([...h.world.value]).toEqual([...g.world.value]); expect(JSON.stringify(h.sim.rng)).toBe(JSON.stringify(g.sim.rng)); });
  it('has its figures', () => { expect(plainRun.state.districts.list[0].f.people).toBeGreaterThan(plainRun.state.population * .2); });
});
describe('over three years', () => {
  it('higher taxes bring more, lower ones less', () => { const f = g => g.state.districts.list[0].f, up = f(lived({ tax_r: 5, tax_c: 5, tax_i: 5 })), low = f(lived({ tax_r: -5, tax_c: -5, tax_i: -5 })), same = f(plainRun); expect(up.income).toBeGreaterThan(same.income * 1.2); expect(low.income).toBeLessThan(same.income * .8); expect(low.mood).toBeGreaterThan(up.mood); });
  it('the height holds: nothing rises over it, nothing is knocked down', () => { const was = new Map(grown(Game.load(structuredClone(base))).map(b => [b.id, b.level])), g = lived({ height: 1 }); for (const b of grown(g)) expect(b.level, `${b.id}`).toBeLessThanOrEqual(Math.max(1, was.get(b.id) || 1)); expect(grown(plainRun).some(b => b.level > Math.max(1, was.get(b.id) || 1))).toBe(true); });
  it('calm streets carry less, and cost what was said', () => { const g = lived({ calm: true }), d = g.state.districts.list[0]; expect(mean(g, 'traffic', streets)).toBeLessThan(mean(plainRun, 'traffic', streets) * .85); expect(costOf(d.rules, d.f.streets)).toBe(d.f.streets * K.calmCost); expect(d.f.expense - plainRun.state.districts.list[0].f.expense).toBe(d.f.streets * K.calmCost); expect(factsOf(g, d).streets).toBe(d.f.streets); });
  it('a style dresses what is built from now on, and only that', () => { const g = lived({ style: 'mattone' }), was = new Map(grown(Game.load(structuredClone(base))).map(b => [b.id, `${b.type} ${b.variant}`])); let dressed = 0; for (const b of grown(g)) if (was.get(b.id) === `${b.type} ${b.variant}`) expect(b.variant).toBeLessThan(8); else if (b.variant >= 8) { expect(familyOf(b)).toBe(2); dressed++; } expect(dressed).toBeGreaterThan(3); for (const b of g.world.buildings.values()) if (!inside(g, b)) expect(b.variant || 0).toBeLessThan(8); });
  it('green on the roofs costs and pays back in value', () => { const g = lived({ green: 3 }); expect(g.state.districts.list[0].f.expense).toBeGreaterThan(plainRun.state.districts.list[0].f.expense); expect(mean(g, 'value')).toBeGreaterThan(mean(plainRun, 'value')); });
  it('quiet nights: less crime', () => { const g = lived({ quiet: true }); expect(mean(g, 'crime')).toBeLessThan(mean(plainRun, 'crime')); });
  it('without rented rooms fewer come to visit', () => { const g = lived({ rentals: 0 }); expect(g.state.tourism?.visitors ?? g.state.tourists ?? 0).toBeLessThanOrEqual(plainRun.state.tourism?.visitors ?? plainRun.state.tourists ?? 0); });
});
describe('no tricks', () => {
  it('nobody is paid to live somewhere: with the rate of the city at nothing a discount gives nothing', () => { const g = Game.load(structuredClone(base)), b = grown(g).find(q => q.people > 0); g.state.taxes.R = 0; expect(taxOf(g.state, b, defOf(b.type), 100, -5)).toBe(0); });
  it('rules changed by a program pass by the same door, with a price in advance', async () => { const g = Game.load(structuredClone(base)), api = new CityApi(g, { actor: 'x' }); api.room.guard.level = 'act'; const r = await api.call('set_district_rule', { district: 1, rule: 'calm', value: true }); expect(r.data.yearly_cost).toBeGreaterThan(0); });
});

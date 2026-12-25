import { describe, it, expect, beforeAll } from 'vitest';
import { Game } from '../src/core/game.js';
import { api } from '../src/ui/bridge.js';
import { SERIES_INFO } from '../src/ui/panels/city.js';
import { HISTORY_KEYS } from '../src/core/sim/state.js';
import { STEPS, planFor, measure } from '../src/ui/tutorial.js';
import { parseImport, wrapExport } from '../src/ui/store.js';
import { buildDemoCity } from '../src/core/scenarios.js';

let demo, scen, empty;
beforeAll(() => {
  demo = Game.create({ seed: 42, size: 'small', year: 2000, name: '<img src=x onerror=alert(1)>', mayor: 'M' }); buildDemoCity(demo); demo.runDays(65);
  scen = Game.create({ scenario: api.scenarios()[0].id }); empty = Game.create({ seed: 5, size: 'small', year: 1950 });
}, 120000);

describe('ponte fra interfaccia e motore', () => {
  it('ogni serie storica ha un nome in italiano', () => { for (const k of HISTORY_KEYS) expect(SERIES_INFO[k], k).toBeTruthy(); });
  it('ha i cinque consiglieri su città piena e su mappa vuota', () => { for (const g of [demo, empty]) { const c = api.advice(g); expect(c).toHaveLength(5); for (const a of c) { expect(a.name && a.role && a.headline).toBeTruthy(); expect([-1, 0, 1]).toContain(a.mood); } } });
  it('misura gli obiettivi dello scenario', () => { for (const q of scen.state.scenario.goals) { const r = api.goal(scen, q); expect(r.text).toBeTruthy(); expect(r.progress).toBeGreaterThanOrEqual(0); expect(r.progress).toBeLessThanOrEqual(1); expect(r.done).toBe(r.progress === 1); } });
  it('elenca almeno sei scenari con obiettivi leggibili', () => { expect(api.scenarios().length).toBeGreaterThanOrEqual(6); for (const s of api.scenarios()) for (const g of s.goals) expect(api.goalText(g)).not.toMatch(/undefined/); });
  it('chiede preventivi ai vicini senza errori', () => { for (let i = 0; i < 4; i++) for (const k of ['power', 'water', 'waste']) for (const d of ['buy', 'sell']) { const q = api.quote(demo, i, k, d); expect(q.ok || typeof q.error === 'string').toBeTruthy(); } });
  it('la guida parte da zero e riconosce una città avviata', () => { const a = { ...measure(empty), camera: 0, budget: false, asked: false }, b = { ...measure(demo), camera: 1, budget: true, asked: true }, first = { ...a, rubble: 9 }; expect(STEPS.filter(s => s.id !== 'rubble' && s.done(a, a))).toHaveLength(0); expect(STEPS.filter(s => !s.done(b, first)).map(s => s.id)).toEqual([]); });
  it('esporta e reimporta la stessa città', () => { const g = Game.load(parseImport(wrapExport(demo.save()))); expect(g.state.population).toBe(demo.state.population); expect(g.world.buildings.size).toBe(demo.world.buildings.size); });
});

describe('scheda di una casella', () => {
  let cards;
  beforeAll(() => { const n = demo.world.size, at = [...demo.world.buildings.values()].filter((b, i) => i % 7 === 0).map(b => [b.x, b.y]); for (let k = 0; k < n; k += 5) at.push([k, k], [n - 1 - k, k]); cards = at.map(([x, y]) => api.inspect(demo, x, y)); });
  it('ha titolo e fatti leggibili ovunque', () => { for (const c of cards) { expect(c.title).toBeTruthy(); expect(JSON.stringify([c.facts, c.place, c.cover, c.notes, c.problems])).not.toMatch(/undefined|NaN|\bnull\b|\[object/); } });
  it('non ripete lo stesso problema due volte', () => { const flat = t => t.toLowerCase().replace(/[^a-zà-ù]/g, ''); for (const c of cards) { const l = [...c.problems, ...c.notes].map(flat); expect(new Set(l).size).toBe(l.length); } });
});

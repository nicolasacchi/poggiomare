import { describe, it, expect, beforeEach } from 'vitest';
import { Game } from '../src/core/game.js';
import { play } from '../scripts/sim_balance.mjs';

describe('simulation inside the real Game', () => {
  let r; beforeEach(() => { r = play({ years: 3, year: 1949, size: 'medium', log: false }); }, 90000);
  it('lets a careful mayor reach a small town in three years', () => { expect(r.marks[3]).toBeGreaterThan(1500); expect(r.game.state.funds).toBeGreaterThan(0); expect(r.game.state.over).toBe(false); });
  it('resumes a saved city exactly', () => { const c = Game.load(JSON.parse(JSON.stringify(r.game.save()))); r.game.runDays(60); c.runDays(60); expect(c.state.population).toBe(r.game.state.population); expect(c.state.funds).toBe(r.game.state.funds); }, 60000);
  it('reacts at once to taxes and funding in the projection', () => { const g = r.game, a = g.state.budget.current.income.taxR; g.setTax('R', 12); expect(g.state.budget.current.income.taxR).toBeGreaterThan(a); const p = g.state.budget.current.expense.transport; g.setFunding('transport', 50); expect(g.state.budget.current.expense.transport).toBeLessThan(p); });
});
describe('neglect', () => {
  let pop; beforeEach(() => { pop = Object.fromEntries(['nopower', 'noroads', 'hightax'].map(m => [m, play({ years: 2, mode: m, size: 'medium', log: false }).game.state.population])); }, 90000);
  it('keeps a town without power, streets or fair taxes empty', () => { expect(pop.nopower).toBe(0); expect(pop.noroads).toBe(0); expect(pop.hightax).toBeLessThan(300); });
});

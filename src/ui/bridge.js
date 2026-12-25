// Single place where the interface adapts to the exact shape of the core modules.
import { TOOLS, buildingDef } from '../core/catalog.js';
import { SCENARIOS, METRICS, goalLabel, monthsLeft } from '../core/scenarios.js';
import { ACHIEVEMENTS } from '../core/sim/milestones.js';
import { lockReason } from './catalogue.js';
export const api = {
  def: buildingDef, lock: lockReason, rewards: () => Object.values(TOOLS).filter(t => t.group === 'reward'), scenarios: () => SCENARIOS, monthsLeft, goalText: goalLabel,
  /** Live goal: measured now, not only at month end. progress 0..1, for both "at least" and "at most" goals. */
  goal(g, q) {
    const value = METRICS[q.metric] ? METRICS[q.metric].get(g) : q.current, done = q.op === '<=' ? value <= q.value : value >= q.value;
    return { text: q.label || goalLabel(q), value, target: q.value, unit: q.unit || METRICS[q.metric]?.unit || '', done, progress: done ? 1 : q.op === '<=' ? Math.max(0, q.value / Math.max(1e-9, value)) : Math.max(0, Math.min(1, value / (q.value || 1))) };
  },
  achievements: () => ACHIEVEMENTS,
  /** Five council members: {portrait,name,role,mood,headline,tips[]} */
  advice: g => g.sim.council(),
  quote: (g, side, kind, dir) => g.sim.dealQuote(side, kind, dir), signDeal: (g, side, kind, dir) => g.sim.signDeal(side, kind, dir), cancelDeal: (g, side, i) => g.sim.cancelDeal(side, i), maxUnits: (g, kind) => g.disasters.capacity(kind),
};

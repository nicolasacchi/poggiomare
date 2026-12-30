// Towns shared by the tests of E - La città che si consuma and F - I tempi che cambiano (docs/vita/E-usura.md, docs/vita/F-tempi.md).
import { Game } from '../src/core/game.js';
import { NET } from '../src/core/constants.js';
import { demo } from './land-town.js';

export const text = g => JSON.stringify(g.save()), again = g => Game.load(JSON.parse(text(g)));
/** A demo town with the given systems on, that pays and earns, without chance fires. */
export function aged(systems = ['wear', 'times'], { funds = 60000, months = 2, seed = 12, year = 2015 } = {}) {
  const g = demo('small', seed, { year }); g.state.sandbox = false; g.state.funds = funds; for (const s of systems) { const r = g.setLife(s, true); if (!r.ok) throw new Error(`${s}: ${r.error}`); g.runDays(31); } g.runDays(30 * months); return g;
}
/** The day after the monthly step, when everything a month writes is there. */
export const toMonth = g => { do g.runDays(1); while (g.state.day !== 2); return g; };
/** Runs month by month and hands each one to `each`. */
export const months = (g, n, each) => { for (let k = 0; k < n; k++) { g.runDays(30); each?.(g, k); } return g; };
/** A street over the first water it finds, laid by the bridge tool. Returns the record of the bridge after a month, or null. */
export function bridge(g) {
  const w = g.world, n = w.size; for (const [dx, dy] of [[1, 0], [0, 1]]) for (let y = w.y0 + 2; y < w.y1 - 14; y++) for (let x = w.x0 + 2; x < w.x1 - 14; x++) {
    const i = y * n + x; if (w.water[i] || w.net[i] || w.bld[i] || w.zone[i]) continue; let k = 1; while (k < 9 && w.water[(y + dy * k) * n + x + dx * k]) k++; if (k < 3 || k > 8) continue; const X = x + dx * k, Y = y + dy * k; if (w.water[Y * n + X] || w.net[Y * n + X] || w.bld[Y * n + X]) continue;
    if (g.exec({ tool: 'road', x0: x, y0: y, x1: X, y1: Y }).ok && w.net[(y + dy) * n + x + dx] & NET.BRIDGE) { toMonth(g); return g.state.wear.spans.find(s => s.at.x >= Math.min(x, X) && s.at.x <= Math.max(x, X) && s.at.y >= Math.min(y, Y) && s.at.y <= Math.max(y, Y)) ?? null; }
  } return null;
}
/** Lets a bridge grow old at once, as shoddy work would. */
export const tire = (g, s, c) => { g.state.wear.spans.find(q => q.id === s.id).c = c * 10; };
export const answerAll = (g, choose) => g.on('matter', e => { if (e.op !== 'open') return; const m = g.state.desk?.open; const c = choose?.(m); if (m && c) g.answerMatter(m.id, c); });
/** Years on a town that stands still: only the wear of things, the fund and the works go on. each(k) after every month. Gives what the row and the works have cost. */
export function still(g, wear, years, each) {
  const s = g.state, sim = g.sim; let cost = 0; for (let k = 0; k < years * 12; k++) {
    s.totalDays += 30; s.month = (s.month + 1) % 12; const newYear = s.month === 0; if (newYear) s.year++; cost += wear.bill(s.wear, false).total / 12; const was = s.budget.ytd.expense.wear || 0; for (const _ of wear.month(sim, { newYear })); cost += (s.budget.ytd.expense.wear || 0) - was; each?.(k, cost);
  } return cost;
}

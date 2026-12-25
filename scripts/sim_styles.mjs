// Three very different mayors, every era with its starting town: the cautious one keeps savings and high taxes, the reckless one borrows, spends to the last coin
// and forgets the services. usage: node scripts/sim_styles.mjs [years=15] [style,style|all] [year,year|all] [seed,seed=11] [difficulty=normal] [size=medium]
import { Game } from '../src/core/game.js';
import { ERAS, START_YEARS } from '../src/core/constants.js';
import { Mayor } from './mayor.mjs';

export const STYLES = {
  cautious: { thrift: 2500, maxTax: 14.5, minTax: 10, frugal: true, denseAt: 6000, laws: ['cisterne'] },
  steady: { green: true },
  reckless: { reckless: true, maxTax: 11.5, minTax: 7, denseAt: 1000, heavy: true, buffer: 0 },
};
export function playStyle(style, { years = 15, year = 1949, era = ERAS.find(e => e.year === year)?.id, seed = 11, difficulty = 'normal', size = 'medium' } = {}) {
  const g = Game.create({ seed, size, year, era, difficulty, terrain: {} }), s = g.state, m = new Mayor(g, STYLES[style]), log = [];
  m.month(); let low = s.funds, dark = 0;
  for (let k = 1; k <= years * 12 && !s.over; k++) { g.runDays(30); m.month(); low = Math.min(low, s.funds); if (s.power.unserved > 5) dark++; if (k === 3 || k === 6 || k % 12 === 0) log.push({ k, pop: s.population, funds: Math.round(s.funds), net: Math.round(g.sim.lastIncome - g.sim.lastExpense), empty: Math.round(1000 * g.sim.abandonRate) / 10, mood: Math.round(s.approval) }); }
  return { g, m, log, low: Math.round(low), dark };
}
if (process.argv[1]?.endsWith('sim_styles.mjs')) {
  const [, , years = 15, styles = 'all', starts = 'all', seeds = '11', difficulty = 'normal', size = 'medium'] = process.argv;
  for (const seed of seeds.split(',')) for (const year of starts === 'all' ? START_YEARS : starts.split(',').map(Number)) for (const style of styles === 'all' ? Object.keys(STYLES) : styles.split(',')) {
    const { g, log, low, dark } = playStyle(style, { years: +years, year, seed: +seed, difficulty, size }), at = [3, 6, 12, 24, 60, 120, 180, 240, 360];
    console.log(`${style.padEnd(8)} ${year} #${seed} ${difficulty} ${g.state.over ? 'FALLITO ' : ''}cassa minima ${low}, mesi al buio ${dark}, prestiti ${g.state.loans.length} | lodi ${g.state.honours.merits} opere ${g.sim.works.list().map(q => q.id.slice(3) + q.done).join(',') || '-'} | ${log.filter(q => at.includes(q.k) || q === log.at(-1)).map(q => `m${q.k} ${q.pop}ab ${q.funds}f ${q.net >= 0 ? '+' : ''}${q.net} vuoti${q.empty} gr${q.mood}`).join(' | ')}`);
  }
}

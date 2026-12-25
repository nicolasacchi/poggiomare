// Honours: every month the town is judged on twelve qualities. A quality kept long enough earns a merit, and each merit offers three works to choose from.
import { QUALITIES, QUALITY, LEVELS, LEVEL_NAMES, HONOUR_POP, PRAISE_GAP } from '../honours.js';
import { BUILDINGS } from '../catalog.js';
import { DIFFICULTY, WATER } from '../constants.js';
import { defOf, isPlant } from './shared.js';
import { eraEq, eraLife } from './population.js';
import { treatmentLevel } from './water.js';
import { clamp01, florins } from './util.js';

const CLEAN = new Set(['pp_hydro', 'pp_wind', 'pp_solar', 'pp_tidal', 'pp_geo', 'pp_wave', 'pp_deep', 'pp_fusion', 'pp_offshore', 'm_battery']);
/** How the sea in front of town is doing, 0..1: sewage, smoke over the shore, spilt oil, and what the town gives back. */
export function* seaTask(sim) {
  const { world, state, n } = sim; if (sim.coastShare <= 0) { state.averages.sea = 0; return; }
  let dirt = 0, k = 0;
  for (let i = 0; i < n * n; i++) {
    if ((i & 4095) === 4095) yield;
    if (world.water[i] || !(world.pollution[i] || world.bld[i])) continue; const x = i % n;
    if ((x && world.water[i - 1] === WATER.SEA) || (x < n - 1 && world.water[i + 1] === WATER.SEA) || (i >= n && world.water[i - n] === WATER.SEA) || (i < n * (n - 1) && world.water[i + n] === WATER.SEA)) { dirt += world.pollution[i]; k++; }
  }
  const sewage = (1 - treatmentLevel(sim)) * clamp01(state.population / 12000) * .5, smoke = k ? clamp01(dirt / k / 110) * .55 : 0;
  state.averages.sea = Math.round(clamp01(.94 - sewage - smoke - Math.min(.4, (state.spill || 0) * .03) + (sim.fx.sea || 0)) * 1000) / 1000;
}
// 1 or more = the quality holds this month. The figure also tells which quality is strongest.
const GRADE = {
  mare: s => s.coastShare > .02 ? s.state.averages.sea / .88 : 0,
  libri: s => clamp01((s.state.eq / eraEq(s.state.year) - .8) / .32) * 1.0001,
  notti: s => 22 / Math.max(6, s.state.averages.crime),
  piazze: s => s.leisure / (s.state.population * 1.8 + 3500),
  porte: s => s.state.tourism / (s.state.population * .05 + 260),
  rimessa: () => 0, // judged when the rubble is gone, see month()
  conti: s => s.state.funds > 0 && s.lastIncome > 0 && s.state.loans.reduce((a, l) => a + l.remaining, 0) < s.lastIncome * 1.2 ? s.lastIncome / Math.max(1, s.lastExpense) / 1.18 : 0,
  vecchi: s => s.state.lifeExpectancy / (eraLife(s.state.year) + 1.5),
  mestieri: s => 3.2 / Math.max(1.6, s.state.unemployment),
  passo: s => (1 - s.state.transport.shares.car) / .52,
  luce: s => { let clean = 0, all = 0; for (const b of s.world.buildings.values()) { const d = defOf(b.type); if (!d || !isPlant(d) || b.abandoned) continue; const o = b.output ?? d.power; all += o; if (CLEAN.has(b.type)) clean += o; } return all > 0 && s.state.power.unserved < Math.max(1, s.state.power.demand * .03) ? clean / all / .85 : 0; },
  vicinato: s => { const N = s.state.neighbors, deals = N.reduce((a, q) => a + q.deals.filter(d => d.ok !== false).length, 0), roads = N.filter(q => q.links.trade?.road || q.links.trade?.rail).length; return deals ? (deals + roads) / 3 : 0; },
};

export class Honours {
  constructor(sim) { this.sim = sim; }
  get book() { return this.sim.state.honours; }
  grade(id) { return Math.max(0, GRADE[id](this.sim) || 0); }
  /** Months asked for a level at this difficulty. */
  need(level) { return Math.round((LEVELS[level] ?? Infinity) * DIFFICULTY[this.sim.state.difficulty].merit); }
  /** What the honours window shows. */
  report() { return QUALITIES.map(q => { const lv = this.book.level[q.id] || 0, need = this.need(lv); return { ...q, level: lv, months: this.book.held[q.id] || 0, need: lv >= LEVELS.length ? 0 : need, grade: q.id === 'rimessa' ? (this.book.scar ? .5 : 0) : this.grade(q.id) }; }); }

  month() {
    const { sim } = this, { state } = sim, h = this.book;
    if (state.spill > 0) state.spill = Math.max(0, state.spill - 1 - (sim.fx.sea > .1 ? 1 : 0));
    this.recover();
    if (state.population < HONOUR_POP) return;
    let ready = null; // the council gives one praise at a time, to the strongest quality that has waited long enough
    for (const q of QUALITIES) {
      if (q.id === 'rimessa') continue; const lv = h.level[q.id] || 0; if (lv >= LEVELS.length) continue;
      const g = this.grade(q.id), ok = g >= 1; h.held[q.id] = Math.max(0, (h.held[q.id] || 0) + (ok ? 1 : -2)); // a bad month costs two good ones
      if (h.held[q.id] >= this.need(lv) && (!ready || g > ready[1])) ready = [q.id, g];
    }
    if (ready && this.rest <= 0) this.award(ready[0]);
  }
  /** Days before the council may praise the town again. */
  get rest() { return h0(this.book.lastPraise) + PRAISE_GAP * 30 * DIFFICULTY[this.sim.state.difficulty].merit - this.sim.state.totalDays; }
  /** A disaster leaves a mark; clearing it in time is a merit of its own. */
  struck(before) { const h = this.book; if (!h.scar && this.sim.state.population >= HONOUR_POP) h.scar = { pop: this.sim.state.population, day: this.sim.state.totalDays, rubble: before }; }
  recover() {
    const { sim } = this, { state } = sim, h = this.book, q = h.scar; if (!q || state.disasters.length) return;
    if (!q.hurt) { q.hurt = Math.max(0, sim.scars - q.rubble); q.lost = Math.max(0, q.pop - state.population); if (q.hurt < 6) { h.scar = null; return; } }
    if (state.totalDays - q.day > 720) { h.scar = null; return; }
    if (sim.scars <= q.rubble + 2 && state.population >= q.pop * .97) { h.scar = null; if ((h.level.rimessa || 0) < LEVELS.length && state.totalDays - (h.lastScar ?? -9999) > 1800) { h.lastScar = state.totalDays; this.award('rimessa'); } }
  }
  award(id) {
    const { sim } = this, { state, game } = sim, h = this.book, q = QUALITY[id], lv = h.level[id] = (h.level[id] || 0) + 1; h.held[id] = 0; h.merits++; h.lastPraise = state.totalDays; sim.goodwill += 3;
    const options = this.options(id);
    sim.report('honour', { name: q.name, level: LEVEL_NAMES[lv], what: q.desc, x: undefined }, 'good');
    if (options.length) { const p = { id: ++h.seq, quality: id, level: lv, options, day: state.totalDays }; h.proposals.push(p); game.emit('honour', p); } else { const gift = 600 * lv + Math.round(state.population * .02 / 50) * 50; sim.earn('grants', gift); game.emit('toast', { text: `${q.name}, ${LEVEL_NAMES[lv].toLowerCase()}: le opere ci sono già tutte, la regione manda ${florins(gift)}.`, tone: 'good' }); }
  }
  /** One work for the quality that earned it, one for the strongest of the others, one from the rest: never the same three for two towns governed differently. */
  options(id) {
    const { sim } = this, h = this.book, taken = new Set([...sim.state.unlocked, ...h.proposals.flatMap(p => p.options)]); for (const b of sim.world.buildings.values()) if (BUILDINGS[b.type]?.honour) taken.add(b.type);
    const free = w => !taken.has(w) && (BUILDINGS[w].terrain !== 'coast' || sim.coastShare > .01), out = [], add = l => { const w = l.find(k => free(k) && !out.includes(k)); if (w) out.push(w); };
    add(QUALITY[id].works);
    const others = QUALITIES.filter(q => q.id !== id && q.id !== 'rimessa').map(q => [this.grade(q.id) + (h.level[q.id] || 0) * .2, q]).sort((a, b) => b[0] - a[0]);
    for (const [, q] of others) { if (out.length >= 2) break; add(q.works); }
    const rest = Object.values(BUILDINGS).filter(b => b.honour && free(b.id) && !out.includes(b.id)).map(b => b.id); while (out.length < 3 && rest.length) out.push(rest.splice(sim.rng.int(rest.length), 1)[0]);
    return out;
  }
  choose(proposal, work) {
    const { sim } = this, h = this.book, i = h.proposals.findIndex(p => p.id === proposal), p = h.proposals[i];
    if (!p) return { ok: false, error: 'La proposta non c\'è più.' }; if (!p.options.includes(work)) return { ok: false, error: 'Quest\'opera non è fra le tre proposte.' };
    h.proposals.splice(i, 1); h.chosen.push({ work, quality: p.quality, level: p.level, day: sim.state.totalDays }); sim.unlock(work);
    return { ok: true, work };
  }
}
export const freshHonours = () => ({ held: {}, level: {}, merits: 0, proposals: [], chosen: [], seq: 0, scar: null, lastScar: null, lastPraise: null });
const h0 = v => v ?? -9999;


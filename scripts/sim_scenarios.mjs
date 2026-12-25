// Plays the scenarios with a competent mayor (or a lazy one) and prints how close each goal got.
// usage: node scripts/sim_scenarios.mjs [id,id|all] [good|plain|idle] [seedShift=0]
import { Game } from '../src/core/game.js';
import { SCENARIOS, placeNear, wireTo, monthsLeft } from '../src/core/scenarios.js';
import { NET, HAZ } from '../src/core/constants.js';
import { BUILDINGS } from '../src/core/catalog.js';
import { Mayor, line } from './mayor.mjs';

const clean = m => { const { g, w } = m, s = g.state; let p = 0; for (const b of w.buildings.values()) if (/^pp_(hydro|wind|solar|tidal|geo)$/.test(b.type)) p += BUILDINGS[b.type].power * ({ pp_solar: 0.55, pp_wind: 0.5 }[b.type] || 0.95); return { p, need: s.power.demand }; };
export const PLANS = {
  ginestra: { opts: { tourist: true, maxTax: 9 }, special(m) { if (m.s.population > 900 && m.count('p_beach') < 3 && m.cash > 1500) seaside(m, 'p_beach'); } },
  ciminiere: { opts: { green: true, laws: ['clean_air', 'smoke_det'], heavy: false } },
  lampara: { opts: { clean: true, green: true, laws: ['insulation', 'recycling'] }, special(m) {
    const { p, need } = clean(m), old = [...m.w.buildings.values()].filter(b => /^(pp_coal|pp_oil|pp_gas|g_incin)$/.test(b.type));
    if (old.length && p < need * 1.35 + 30 && m.cash > 1800) m.power(); if (!old.length && p < 175 && m.cash > 2500) m.power();
    if (old.length && p > need * 1.3 + 15) m.ex('bulldoze', old[0].x, old[0].y); } },
  cambiali: { opts: { frugal: true, minTax: 8, maxTax: 10, thrift: 300 }, special(m) {
    const s = m.s, debt = s.loans.reduce((t, l) => t + l.remaining, 0), net = m.g.sim.lastIncome - m.g.sim.lastExpense;
    const share = net < 600 && s.funds < 3000 ? 80 : 100; for (const d in s.funding) if (s.funding[d] !== share) m.g.setFunding(d, share); for (let i = 0; i < s.loans.length; i++) if (s.funds > s.loans[i].remaining + 2500) { m.g.repayLoan(i); break; }
    const urgent = s.power.unserved > 2 || s.averages.health < 40 || s.waste.uncollected > 5; const years = net > 0 ? (debt + 6000 - s.funds) / net : 99; m.o.thrift = !urgent && monthsLeft(m.g) / 12 < years * 1.3 + 1 && s.population > 5000 ? s.funds - 500 : 300;
    if (s.averages.health < 40 && !m.count('s_hospital') && !m.count('s_clinic')) m.serve(s.funds > 1600 ? 's_hospital' : 's_clinic', 100); } },
  brontolona: { opts: { green: false, laws: ['volunteer_fire', 'seismic'] }, special(m) { while (m.s.population > 2500 && m.count('s_hospital') < 2 && m.cash > 1200 && m.serve('s_hospital')); } },
  binari: { opts: { laws: ['reading', 'evening_school'] }, special: rails },
  chele: { opts: { laws: ['tourism_ad', 'festival'] }, special(m) { const c = m.cash; if (m.count('p_beach') < 6 && c > 1500) seaside(m, 'p_beach'); else if (m.count('p_marina') < 3 && c > 2500) seaside(m, 'p_marina'); else if (m.count('s_museum') < 2 && c > 4000 && m.s.population > 3000) m.serve('s_museum'); else if (!m.count('p_zoo') && c > 6000) m.serve('p_zoo'); else if (!m.count('p_arena') && c > 9000) m.serve('p_arena'); } },
  orizzonte: { opts: { port: true, green: true, laws: ['clean_air', 'festival'] }, special(m) { const s = m.s; if (s.unlocked.some(u => u.startsWith('h_')) && m.o.minTax !== 8.5 && !m.count('h_terrace') && !m.count('h_coral')) { m.o.minTax = 8.5; for (const k of ['R', 'C', 'I']) m.g.setTax(k, 8.5); }
    for (const h of ['h_terrace', 'h_coral']) if (s.unlocked.includes(h) && !m.count('h_terrace') && !m.count('h_coral')) { m.o.thrift = 0; if (s.funds > BUILDINGS[h].cost + 1500) m.serve(h, 1000); else m.o.thrift = Math.max(0, s.funds - 3000); } } },
};
function seaside(m, type) { const at = placeNear(m.g, type, Math.round(m.home.a * 6), Math.round(m.home.b * 6), m.n >> 1, { access: false }); if (at) wireTo(m.g, at, 40); return at; }
// A line from the border to a station by the town, on three sides.
function rails(m) {
  const { g, w, n } = m, s = m.s; if (s.population < 1500 || s.month % 3 || m.cash < 2500) return;
  const open = [0, 1, 2, 3].filter(k => !s.neighbors[k].links.rail && !(m.railed ??= {})[k]); if (open.length <= 1) return;
  let best = null; const X = m.town.map(c => c.X), Y = m.town.map(c => c.Y), x0 = Math.min(...X) - 3, x1 = Math.max(...X) + 9, y0 = Math.min(...Y) - 3, y1 = Math.max(...Y) + 9, cx = (x0 + x1) >> 1, cy = (y0 + y1) >> 1;
  for (const k of open) for (let q = -24; q <= 24; q += 2) for (const depth of [0, 3, 6, 10]) {
    const a = [[cx + q, 0, cx + q, y0 - depth], [n - 1, cy + q, x1 + depth, cy + q], [cx + q, n - 1, cx + q, y1 + depth], [0, cy + q, x0 - depth, cy + q]][k]; if (a.some(v => v < 0 || v >= n)) continue;
    const p = g.preview({ tool: 'rail', x0: a[0], y0: a[1], x1: a[2], y1: a[3] }); if (p.ok && (!best || p.cost < best.cost)) best = { cost: p.cost, a, k }; }
  if (!best || best.cost + 1500 > m.cash) return;
  if (!m.ex('rail', ...best.a)) return; m.railed[best.k] = true; let at = null; // the station stands beside the inner end of the track
  const dx = Math.sign(best.a[2] - best.a[0]), dy = Math.sign(best.a[3] - best.a[1]);
  for (let t = 0; t < 14 && !at; t++) for (const o of [1, -2]) { const x = best.a[2] - dx * t + (dx ? 0 : o) - (dx > 0 ? 1 : 0), y = best.a[3] - dy * t + (dy ? 0 : o) - (dy > 0 ? 1 : 0); if (g.exec({ tool: 'b_t_rail', x0: x, y0: y }).ok) { at = { x, y }; break; } }
  if (at) { wireTo(g, at, 40); m.reach(at.x, at.y, 2, 2); } else m.note.push('binario senza stazione ' + best.k);
}
export function playScenario(id, mode = 'good', { log = false, stop = true } = {}) {
  const g = Game.create({ scenario: id }), s = g.state, plan = PLANS[id] || {}, m = mode === 'idle' ? null : new Mayor(g, { ...(mode === 'plain' ? { air: false } : plan.opts), special: mode === 'plain' ? undefined : plan.special });
  if (m) m.month();
  while (!s.over && s.scenario.status === 'active') { g.runDays(30); if (s.scenario.status !== 'active') break; if (m) m.month(); if (log && s.month === 0) console.log(line(g), goals(s)); }
  return { g, m, status: s.over ? 'lost (conti)' : s.scenario.status, months: s.scenario.month };
}
const goals = s => s.scenario.goals.map(q => `${q.metric} ${q.current}/${q.value}${q.done ? ' ok' : ''}`).join(', ');
if (process.argv[1]?.endsWith('sim_scenarios.mjs')) {
  const [, , ids = 'all', mode = 'good'] = process.argv;
  for (const sc of SCENARIOS) if (ids === 'all' || ids.split(',').includes(sc.id)) { const t = Date.now(), r = playScenario(sc.id, mode, { log: !!process.env.LOG }); console.log(`${sc.id.padEnd(11)} ${mode} ${r.status} al mese ${r.months}/${sc.years * 12} | ${goals(r.g.state)} | ${Date.now() - t} ms ${r.m?.note.join('; ') || ''}\n   ${line(r.g)}`); if (process.env.VERBOSE) console.log(r.m?.fail); }
}

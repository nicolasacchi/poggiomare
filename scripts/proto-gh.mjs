// Throwaway: runs scripts/proto-gh-modello.mjs under four mayors. usage: node scripts/proto-gh.mjs small:1949:42 cura|medio|ignora|pessimo|senza [to=2050] [enough=20000]
import { play } from './long_games.mjs';
import { Systems, HOMES, BIG, TOMBS } from './proto-gh-modello.mjs';
import { BUILDINGS } from '../src/core/catalog.js';
import { defOf } from '../src/core/sim/shared.js';
const [name, kind = 'medio', to = 2050, enough = 20000] = process.argv.slice(2);
const can = (S, v) => S.g.state.funds > v * 2.5 + 800;
const WHO = {
  // reads everything, spends on it, builds a few homes at a time in dear areas
  cura: { aid: 2, level: 2, safe: true, open: true, tender: 'fair', build: 1, answer: (q, S) => ({ sfratti: 'pay', rione_caro: 'pact', rione_vuoto: 'mend', camposanto: 'wider', inverno: 'open', difetti: 'fix', abusi: 'down', pizzo: 'shield', busta: 'tell' }[q.id]) },
  // the settings as they come, answers when it is cheap, builds late
  medio: { aid: 1, level: 1, safe: false, open: false, tender: 'cheap', build: .4, answer: (q, S) => { const v = { sfratti: 'plan', rione_caro: 'let', rione_vuoto: 'green', camposanto: 'shorter', inverno: 'open', difetti: 'sue', abusi: 'allow', pizzo: 'raid', busta: 'no' }[q.id]; return can(S, q.price?.[v] || 0) ? v : q.none; } },
  // never opens a window: basic settings, defaults, no building
  ignora: { build: 0 },
  // as little as possible and every envelope
  pessimo: { aid: 0, level: 0, tender: 'cheap', build: 0, answer: q => ({ busta: 'yes', abusi: 'allow' }[q.id]) },
};
let S = null, seen = 0, year = 0; const rows = [];
const homes = m => { let k = 0; for (const b of m.w.buildings.values()) if (HOMES[b.type]) k += HOMES[b.type]; return k; };
function civic(m, how) { // what the careful and the average one build, one thing a month, when the books allow it
  const s = m.s, pop = s.population, net = m.g.sim.lastIncome - m.g.sim.lastExpense, c = id => m.count(id), want = [];
  if (net < 0 || m.cash < 1500 || pop < 1500) return; const add = (id, target) => { const lack = target * how - c(id); if (lack > .5) want.push([lack / Math.max(1, target), id]); };
  add('s_cemetery', pop > 2500 ? Math.max(1 / how, pop / 42000) : 0); add('c_hall', pop > 3500 ? 1 / how : 0); add('s_desk', pop / 25000 + .3); add('s_hostel', S.G.street > 25 ? Math.max(1 / how, S.G.street / 80) : 0); add('s_nursery', pop / 3600); add('s_daycentre', pop / 9000); add('s_elders', pop > 8000 ? pop / 24000 : 0); add('c_market', pop / 15000); add('c_meeting', pop / 9000); add('c_law', pop > 9000 ? 1 / how : 0);
  const share = homes(m) / pop; if (share < .035 * how) want.push([1.2 - share / .035 / how, how > .8 ? (pop > 9000 && s.month % 3 === 0 ? 'h_block' : 'h_court') : 'h_tower']);
  want.sort((a, b) => b[0] - a[0]); for (const [, id] of want.slice(0, 3)) if (m.serve(id, 900)) return;
}
const t0 = Date.now(), { g } = play(name, { to: +to, opts: { enough: +enough }, watch(g, m) {
  if (!S && kind !== 'senza') m.count = id => { let k = 0; for (const b of g.world.buildings.values()) if (b.type === id && (!b.abandoned || b.shut)) k++; return k; };
  if (kind !== 'senza' && !S) S = new Systems(g, WHO[kind]);
  if (S) { for (const b of g.world.buildings.values()) if (b.id > seen) S.signed(b, defOf(b.type)); if (WHO[kind].build) civic(m, WHO[kind].build); for (const b of g.world.buildings.values()) if (b.id > seen) S.signed(b, defOf(b.type)); } seen = g.world.nextId - 1;
  const s = g.state; if (s.month !== 11 || s.year === year) return; year = s.year; const r = v => Math.round(v * 100) / 100, q = { y: s.year, pop: s.population, inc: Math.round(g.sim.lastIncome), exp: Math.round(g.sim.lastExpense), funds: Math.round(s.funds), gr: Math.round(s.approval), u: r(s.unemployment), dR: r(s.demand.R), crime: r(s.averages.crime), le: r(s.lifeExpectancy), eq: r(s.eq), slides: S?.H.slides || 0 };
  if (S) Object.assign(q, { senza: Math.round(S.G.street), beds: Math.round(S.G.beds), mille: r(S.mille), sfr: Math.round(S.evictYear), strain: r(S.G.strain * 100), low: r(S.lowShare * 100), own: r(S.G.share * 100), left: r(S.left), work: r(S.work * 100), k: r(S.H.k), abus: S.H.now, abTot: S.H.houses, grip: r(S.H.G * 100), leak: Math.round(S.leak * g.sim.proj.income.taxC), W: S.H.n || 0, mar: Math.round(g.sim.proj.expense.margini), leg: Math.round(g.sim.proj.expense.legalita), ask: S.desk.log.length, can: Math.round(g.sim.proj.income.canoni), poll: s.poll.issues.slice(0, 4).map(i => i.id + ':' + i.weight).join(' ') });
  rows.push(q); console.log(JSON.stringify(q));
} });
const n = {}; let first = {}; for (const [d, id, v] of S?.desk.log || []) { (n[id] ??= {})[v] = (n[id][v] || 0) + 1; first[id] ??= Math.round(d / 360); }
console.log(JSON.stringify({ name, kind, end: g.state.year, over: g.state.over, sec: Math.round((Date.now() - t0) / 1000), asked: S?.desk.log.length, perYear: S && Math.round(100 * S.desk.log.length / (g.state.totalDays / 360)) / 100, held: S?.desk.held, n, first, H: S && Object.fromEntries(['n', 'houses', 'demolished', 'legal', 'slides', 'gain', 'caught', 'lost', 'saved', 'repair', 'broke', 'waits', 'waited'].map(k => [k, Math.round(S.H[k] || 0)])), ms: S && [S.t.ms / S.t.n, S.t.max].map(v => Math.round(v * 100) / 100) }));
if (process.argv[6]) console.log(Object.keys(HOMES).map(k => [k, HOMES[k]]), TOMBS);

// Throwaway: what real towns look like to systems G (margini) and H (legalita'). The automatic mayor plays; once a year the figures the two systems would read are written down.
// usage: node scripts/proto-gh-misura.mjs small:1949:42 [toYear=2060]      prints one JSON line a year, then the list of works by price
import { play } from './long_games.mjs';
import { defOf, capacityOf } from '../src/core/sim/shared.js';
import { NET, WATER } from '../src/core/constants.js';
const [name, to = 2060] = process.argv.slice(2);
export const Q = 16;
/** Squares of 16 tiles: homes, shops, value, police, crime of each. */
export function areas(g) {
  const w = g.world, n = w.size, M = new Map();
  for (const b of w.buildings.values()) {
    const d = defOf(b.type), x = b.x - w.ox, y = b.y - w.oy, k = Math.floor(x / Q) + ',' + Math.floor(y / Q); let a = M.get(k); if (!a) M.set(k, a = { k, people: 0, cap: 0, value: 0, shops: 0, shopCap: 0, shopV: 0, crime: 0, police: 0, edu: 0, n: 0, empty: 0, lots: 0 });
    const i = b.y * n + b.x; a.n++; a.crime += w.crime[i]; a.police += w.police[i];
    if (d?.g) { a.lots++; if (b.abandoned) { a.empty++; continue; } }
    if (d?.sector === 'R' || d?.housing) { a.people += b.people; a.cap += capacityOf(b, d); a.value += w.value[i] * b.people; a.edu += w.education[i] * b.people; }
    else if (d?.sector === 'C') { a.shops += b.people; a.shopCap += capacityOf(b, d); a.shopV += w.value[i] * b.people; }
  }
  for (const a of M.values()) { a.crime /= a.n; a.police /= a.n; if (a.people) { a.value /= a.people; a.edu /= a.people; } if (a.shops) a.shopV /= a.shops; }
  return [...M.values()];
}
/** Free land by a street where somebody could put up a house without asking: on a slope, or by the sea. */
export function wild(g) {
  const w = g.world, n = w.size, T = g.sim.traffic; let slope = 0, coast = 0;
  for (let y = w.y0 + 1; y < w.y1 - 1; y++) for (let x = w.x0 + 1; x < w.x1 - 1; x++) { const i = y * n + x; if (w.zone[i] || w.bld[i] || w.water[i] || w.net[i] || w.hazard[i] || T.door(i) < 0) continue; if (w.maxH(x, y) - w.minH(x, y) === 1) slope++; else { let sea = false; for (let k = -2; k <= 2 && !sea; k++) sea = w.water[i + k] === WATER.SEA || w.water[i + k * n] === WATER.SEA; if (sea) coast++; } }
  return { slope, coast };
}
if (process.argv[1].endsWith('proto-gh-misura.mjs')) {
  const works = []; let seen = 0; const r2 = v => Math.round(v * 100) / 100;
  const { g } = play(name, { to: +to, watch(g) {
    const s = g.state, sim = g.sim; for (const b of g.world.buildings.values()) if (b.id > seen) { const d = defOf(b.type); if (!d.g && d.cost && b.builtDay > 0) works.push([s.year, b.type, d.cost, Math.round(sim.lastIncome), s.population]); } seen = Math.max(seen, g.world.nextId - 1);
    if (s.month !== 11) return; const m = s.modern, A = areas(g), P = A.filter(a => a.people > 20).sort((a, b) => a.value - b.value), v = P.map(a => Math.round(a.value));
    console.log(JSON.stringify({ y: s.year, pop: s.population, inc: Math.round(sim.lastIncome), exp: Math.round(sim.lastExpense), funds: Math.round(s.funds), gr: Math.round(s.approval), u: r2(s.unemployment), eq: Math.round(s.eq), era: Math.round(sim.eraEq), ws: r2(sim.workShare), hi: r2(m.mem.income), rent: m.housing.rent, burden: m.housing.burden, press: r2(m.housing.pressure), old: r2(m.elderly), dR: r2(s.demand.R), dC: r2(s.demand.C), deaths: s.deaths, births: s.births, crime: Math.round(s.averages.crime), police: Math.round(s.averages.police), val: Math.round(s.averages.value), jobsC: s.jobs.C, fillC: r2(s.jobsFilled.C / Math.max(1, s.jobs.C)), taxC: Math.round(sim.proj.income.taxC), taxR: Math.round(sim.proj.income.taxR), admin: Math.round(sim.proj.expense.admin), ab: r2(sim.abandonRate), areas: A.length, v: [v[0], v[v.length >> 2], v[v.length >> 1], v[(v.length * 3) >> 2], v.at(-1)], shopLow: A.filter(a => a.shops > 10 && a.shopV < 110).length, shopAreas: A.filter(a => a.shops > 10).length, ...wild(g), tour: s.tourism, tC: s.taxes.R, over: s.over })); } });
  const big = t => works.filter(q => q[2] >= t); console.log(JSON.stringify({ name, end: g.state.year, over: g.state.over, works: works.length, w300: big(300).length, w700: big(700).length, w1000: big(1000).length, share15: works.filter(q => q[2] >= 700 && q[2] > q[3] * .15).length, spend: works.reduce((t, q) => t + q[2], 0), spend700: big(700).reduce((t, q) => t + q[2], 0) }));
}

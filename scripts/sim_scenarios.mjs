// Plays the scenarios with a competent mayor (or a lazy one) and prints how close each goal got.
// usage: node scripts/sim_scenarios.mjs [id,id|all] [good|plain|idle]       GROW=1: the land follows the town
import { Game } from '../src/core/game.js';
import { SCENARIOS, placeNear, wireTo, monthsLeft } from '../src/core/scenarios.js';
import { NET, HAZ } from '../src/core/constants.js';
import { BUILDINGS } from '../src/core/catalog.js';
import { Mayor, line } from './mayor.mjs';

const clean = m => { const { g, w } = m, s = g.state; let p = 0; for (const b of w.buildings.values()) if (/^pp_(hydro|wind|solar|tidal|geo|wave|deep)$/.test(b.type)) p += BUILDINGS[b.type].power * ({ pp_solar: 0.55, pp_wind: 0.5 }[b.type] || 0.95); return { p, need: s.power.demand }; };
export const PLANS = {
  ginestra: { opts: { tourist: true, maxTax: 13, laws: ['cartoline', 'fermo_pesca'] }, special(m) { const lidos = m.count('p_beach') + m.count('p_marina'), lonely = m.s.month % 3 === 0 && m.cash > 900 && [...m.w.buildings.values()].find(b => /^p_(beach|marina)$/.test(b.type) && !m.g.sim.hasRoad(b)); if (lonely) m.reach(lonely.x, lonely.y, lonely.w, lonely.h); /* a lido without a street has no guests */ if (m.s.population > 900 && lidos < 6 && m.cash > 1500) seaside(m, lidos % 3 === 2 && m.cash > 3000 ? 'p_marina' : 'p_beach'); else if (m.s.population > 2500 && !m.count('s_museum') && m.cash > 3500) m.serve('s_museum'); } },
  ciminiere: { opts: { green: true, laws: ['camini', 'cisterne'], heavy: false, noCoal: true, buffer: 8 }, special(m) {
    const coal = [...m.w.buildings.values()].filter(b => b.type === 'pp_coal'), P = m.s.power; // new plants first, then the old ones go
    if (coal.length) { if (P.capacity - BUILDINGS.pp_coal.power > P.demand * 1.05) m.ex('bulldoze', coal[0].x, coal[0].y); else if (m.cash > 2500 && m.s.population > 1500) m.power(); }
    // the smokiest homes make room for trees or works
    const { w, n } = m, bad = new Map(); for (const b of m.homes()) if (w.pollution[b.y * n + b.x] > 38) { const c = m.at(Math.floor((b.x - m.town[0].X) / 6) + m.town[0].a, Math.floor((b.y - m.town[0].Y) / 6) + m.town[0].b); if (c?.kind === 'R') bad.set(c, (bad.get(c) || 0) + b.people); }
    const worst = [...bad].sort((p, q) => q[1] - p[1])[0]; if (worst && m.s.population > 6000 && m.cash > 3000 && m.s.month % 2 === 0) { const c = m.convert(q => q === worst[0], 'I', () => 0); if (c) m.ex('z_il', c.X + 1, c.Y + 1, c.X + 5, c.Y + 5); } } },
  lampara: { opts: { clean: true, green: true, laws: ['persiane', 'vuoto_rendere'] }, special(m) {
    const { p, need } = clean(m), old = [...m.w.buildings.values()].filter(b => /^(pp_coal|pp_oil|pp_gas|g_incin)$/.test(b.type));
    if (old.length && p < need * 1.35 + 30 && m.cash > 1800) m.power(); if (!old.length && p < 330 && m.cash > 2500) m.power();
    if (old.length && p > need * 1.3 + 15) m.ex('bulldoze', old[0].x, old[0].y); } },
  cambiali: { opts: { frugal: true, minTax: 11.5, maxTax: 14.5, thrift: 300 }, special(m) {
    const s = m.s, debt = s.loans.reduce((t, l) => t + l.remaining, 0), net = m.g.sim.lastIncome - m.g.sim.lastExpense;
    const share = net < 600 && s.funds < 3000 ? 80 : 100; for (const d in s.funding) if (s.funding[d] !== share) m.g.setFunding(d, share); for (let i = 0; i < s.loans.length; i++) if (s.funds > s.loans[i].remaining + 2500) { m.g.repayLoan(i); break; }
    const urgent = s.power.unserved > 2 || s.averages.health < 40 || s.waste.uncollected > 5; const years = net > 0 ? (debt + 6000 - s.funds) / net : 99; m.o.thrift = !urgent && (years < 5 || monthsLeft(m.g) / 12 < years * 1.3 + 1) && s.population > 5000 ? s.funds - 500 : 300;
    if (s.averages.health < 40 && !m.count('s_hospital') && !m.count('s_clinic')) m.serve(s.funds > 1600 ? 's_hospital' : 's_clinic', 100); } },
  brontolona: { opts: { enough: 16500, laws: ['secchi_campane', 'tiranti'], unsafe: (c, m) => { const p = m.s.scenario.spot; return Math.hypot(c.X + 3 - p.x, c.Y + 3 - p.y) < 19; } }, special(m) {
    const sc = m.s.scenario, low = sc.goals.find(q => q.metric === 'sheltered'); if (low.current < 84 && m.s.population > 1500 && m.cash > 1200) { const { w, n } = m, miss = { fire: 0, health: 0 }; for (const b of m.homes()) for (const k in miss) if (w[k][b.y * n + b.x] <= 60) miss[k] += b.people; m.serve(miss.fire > miss.health ? 's_fire' : m.s.population > 2500 ? 's_hospital' : 's_clinic'); }
    if (m.cash > 1500) for (const c of m.town) if (c.kind === 'R' && m.o.unsafe(c, m)) { m.convert(q => q === c, 'I', () => 0); m.ex('z_il', c.X + 1, c.Y + 1, c.X + 5, c.Y + 5); break; } } },
  binari: { opts: { laws: ['libri_barca', 'banchi_sera'] }, special: rails },
  meduse: { opts: { green: true, laws: ['cartoline', 'festa_lampare', 'fermo_pesca'] }, special(m) { const c = m.cash, d = m.s.disasters.find(q => q.type === 'bloom'); if (d) for (let k = 0; k < 2; k++) m.g.exec({ tool: k ? 'dispatch_medic' : 'dispatch_fire', x0: Math.round(d.x), y0: Math.round(d.y) }); if (m.count('p_beach') < 6 && c > 1500) seaside(m, 'p_beach'); else if (m.count('p_marina') < 3 && c > 2500) seaside(m, 'p_marina'); else if (m.count('s_museum') < 2 && c > 4000 && m.s.population > 3000) m.serve('s_museum'); else if (!m.count('p_zoo') && c > 6000) m.serve('p_zoo'); else if (!m.count('p_arena') && c > 9000) m.serve('p_arena'); } },
  orizzonte: { opts: { port: true, green: true, laws: ['camini', 'festa_lampare'], works: ['gw_gradoni', 'gw_laguna', 'gw_deriva', 'gw_saline'], enough: 36000 } },
};
function seaside(m, type) { const at = placeNear(m.g, type, Math.round(m.home.a * 6), Math.round(m.home.b * 6), m.span, { access: false }); if (at) wireTo(m.g, at, 40); return at; }
// A line from the border to a station by the town, on three sides.
function rails(m) {
  const { g, w } = m, s = m.s, stops = m.stops ??= {};
  for (const k in stops) if (!w.buildingAt(stops[k].x, stops[k].y) && m.cash > 1500 && g.exec({ tool: 'b_t_rail', x0: stops[k].x, y0: stops[k].y }).ok) { wireTo(g, stops[k], 40); m.note.push(`stazione rifatta ${s.year}`); } // a fire may take one
  if (s.population < 1500 || s.month % 3 || m.cash < 2500) return;
  const open = [0, 1, 2, 3].filter(k => !s.neighbors[k].links.rail && !(m.railed ??= {})[k]); if (open.length <= 1) return;
  let best = null; const X = m.town.map(c => c.X), Y = m.town.map(c => c.Y), x0 = Math.min(...X) - 3, x1 = Math.max(...X) + 9, y0 = Math.min(...Y) - 3, y1 = Math.max(...Y) + 9, cx = (x0 + x1) >> 1, cy = (y0 + y1) >> 1;
  for (const k of open) for (let q = -24; q <= 24; q += 2) for (const depth of [0, 3, 6, 10]) {
    const a = [[cx + q, w.y0, cx + q, y0 - depth], [w.x1 - 1, cy + q, x1 + depth, cy + q], [cx + q, w.y1 - 1, cx + q, y1 + depth], [w.x0, cy + q, x0 - depth, cy + q]][k]; if (!w.inb(a[0], a[1]) || !w.inb(a[2], a[3])) continue;
    const p = g.preview({ tool: 'rail', x0: a[0], y0: a[1], x1: a[2], y1: a[3] }); if (p.ok && (!best || p.cost < best.cost)) best = { cost: p.cost, a, k }; }
  if (!best || best.cost + 1500 > m.cash) return;
  if (!m.ex('rail', ...best.a)) return; m.railed[best.k] = true; let at = null; // the station stands beside the inner end of the track
  const dx = Math.sign(best.a[2] - best.a[0]), dy = Math.sign(best.a[3] - best.a[1]);
  for (let t = 0; t < 14 && !at; t++) for (const o of [1, -2]) { const x = best.a[2] - dx * t + (dx ? 0 : o) - (dx > 0 ? 1 : 0), y = best.a[3] - dy * t + (dy ? 0 : o) - (dy > 0 ? 1 : 0); if (g.exec({ tool: 'b_t_rail', x0: x, y0: y }).ok) { at = { x, y }; break; } }
  if (at) { stops[best.k] = at; wireTo(g, at, 40); const b = w.buildingAt(at.x, at.y); m.reach(b.x, b.y, b.w, b.h); } else m.note.push('binario senza stazione ' + best.k);
}
export function playScenario(id, mode = 'good', { log = false, grow = false } = {}) {
  const g = grow ? Game.open(Game.create({ scenario: id })) : Game.create({ scenario: id }), s = g.state, plan = PLANS[id] || {}, m = mode === 'idle' ? null : new Mayor(g, { ...(mode === 'plain' ? { air: false } : plan.opts), special: mode === 'plain' ? undefined : plan.special });
  if (m) m.month();
  while (!s.over && s.scenario.status === 'active') { g.runDays(30); if (s.scenario.status !== 'active') break; if (m) m.month(); if (log && s.month === 0) console.log(line(g), goals(s)); }
  return { g, m, status: s.over ? 'lost (conti)' : s.scenario.status, months: s.scenario.month };
}
const goals = s => s.scenario.goals.map(q => `${q.metric} ${q.current}/${q.value}${q.done ? ' ok' : ''}`).join(', ');
if (process.argv[1]?.endsWith('sim_scenarios.mjs')) {
  const [, , ids = 'all', mode = 'good'] = process.argv;
  for (const sc of SCENARIOS) if (ids === 'all' || ids.split(',').includes(sc.id)) { const t = Date.now(), r = playScenario(sc.id, mode, { log: !!process.env.LOG, grow: !!process.env.GROW }); console.log(`${sc.id.padEnd(11)} ${mode} ${r.status} al mese ${r.months}/${sc.years * 12} | ${goals(r.g.state)} | terra ${r.g.world.w}x${r.g.world.h} | ${Date.now() - t} ms ${r.m?.note.join('; ') || ''}\n   ${line(r.g)}`); if (process.env.VERBOSE) console.log(r.m?.fail); }
}

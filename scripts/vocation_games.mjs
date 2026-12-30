// Long games with the vocations at work (docs/vita/J-vocazioni.md, 11): the automatic mayor governs, and this one takes care of the trade of the city, or does not.
// usage: node scripts/vocation_games.mjs small:lampare:7 motori|...|none|ignore|off [--to 2058] [--every 10] [--turn rinnova|difendi|lascia] [--who '{"effort":2,"seeds":true,"zone":true,"relief":30,"lead":true}'] [--coast none] [--systems vocation,times] [--json file]
//   none: answers the desk, never chooses. ignore: never touches the desk. off: the system is not there. lean: takes the direction the city proposes.
import { appendFileSync } from 'node:fs';
import { Game } from '../src/core/game.js';
import { BUILDINGS } from '../src/core/catalog.js';
import { placeNear, wireTo } from '../src/core/planner.js';
import { Mayor } from './mayor.mjs';
import { VOC, VOCATIONS, valueOf, costOf, active, workersOf } from '../src/core/life/vocation-table.js';
import * as desk from '../src/core/life/desk.js';
import { runCommand } from './lib/command.mjs';

const A = process.argv.slice(2), opt = (k, d) => { const i = A.indexOf('--' + k); return i < 0 ? d : A[i + 1]; }, name = A[0], way = A[1] || 'none', to = +opt('to', 2058), every = +opt('every', 10), out = opt('json', ''), systems = opt('systems', 'vocation').split(',');
const goal = VOC.includes(way) ? way : null, who = { effort: 2, seeds: true, zone: true, relief: 30, lead: true, turn: opt('turn', 'rinnova'), ...JSON.parse(opt('who', '{}')) };
const [size, start, seed, difficulty = 'normal'] = name.split(':'), era = /^\d+$/.test(start) ? null : start, coast = opt('coast', '');
const g = Game.create({ seed: +seed, size, difficulty, terrain: coast ? { coast } : {}, ...(era ? { era, settle: true } : { year: +start }), ...(way === 'off' ? {} : { systems }) }), m = new Mayor(g, { enough: +opt('enough', 12000) }), s = g.state, sim = g.sim;
const T = { months: 0, red: 0, low: 100, app: 0, pop: 0, inc: 0, title: 0, first: {}, most: 0, many: 0, top: 0, asked: 0, late: 0, seeds: 0, cost: 0, gain: 0, all: 0, kinds: {}, log: [], path: [], ms: 0, whole: 0 }, tried = {}; let seen = 0, mark = 0;
const say = t => T.log.push(`${s.year}/${s.month + 1} ${t}`), V = () => s.vocation;
g.on?.('matter', e => { if (e.op === 'open') { T.asked++; T.kinds[e.kind] = (T.kinds[e.kind] || 0) + 1; } if (e.op !== 'gone' && e.op !== 'open') say(`${e.op} ${e.kind} ${e.choice ?? ''}`); });
if (goal && who.first !== false) await runCommand(g, 'set_vocation', { vocation: goal, effort: who.effort, training: 100 });

/** The desk: one answer a month, when there is something. */
function answers() {
  const c = desk.card(g); if (!c || way === 'ignore') return; const pick = { voc_lean: way === 'lean' ? 'yes' : 'no', voc_turn: goal || way === 'lean' ? who.turn : 'lascia', voc_lead: !who.lead || s.funds < 2 * jobs(c) ? 'no' : who.half ? 'half' : 'full' }[c.kind] ?? c.def;
  const r = g.answerMatter(c.id, c.choices.find(q => q.id === pick)?.allowed ? pick : c.def); if (!r.ok) say(`risposta rifiutata: ${r.error}`);
}
const jobs = () => (s.desk.open?.data?.jobs || 0) * 3.2;
/** A seed building each time the books allow it, no more than the city can fill. */
function plant() {
  const k = V()?.goal; if (!k || !who.seeds || !active(s) || s.month % 3 || s.population < 1500 || s.power.unserved > 2) return; const W = V().sum?.work || 0, net = sim.lastIncome - sim.lastExpense, T1 = VOCATIONS[k];
  const want = [[T1.seed, 1 + Math.floor(W / 14000)], ['v_istituto', 1 + Math.floor(W / 18000)], ['v_fondo', 1 + Math.floor(W / 16000)]]; if (T1.aid && k !== 'salute') want.push([T1.aid, 1 + Math.floor(W / 6000)]);
  for (const [id, most] of want) {
    const d = BUILDINGS[id]; if (s.year < d.year || m.count(id) >= most || tried[id] === s.year || net < d.upkeep * 1.6 || m.cash < d.cost * 1.5 + 800) continue; tried[id] = s.year; const hx = Math.round(m.home.a * 6) + 3, hy = Math.round(m.home.b * 6) + 3, wild = d.terrain || id === 'pp_wind';
    let at = wild ? null : m.serve(id, 600), far = false; if (!at) { at = placeNear(g, id, hx, hy, m.span, { access: false }); far = true; } if (at) { if (far) { wireTo(g, at, 40); m.reach?.(at.x, at.y, d.w, d.h); } if (id.startsWith('v_')) T.cost += d.cost; T.seeds++; say(`costruito ${id}`); } return;
  }
}
/** The trade district the window proposes, once there are enough firms to put it round. */
async function zone() {
  const k = V()?.goal; if (!k || !who.zone || s.month !== 6 || s.districts?.list.some(d => d.rules?.trade === k) || workersOf(V(), k) < 120) return; const r = await runCommand(g, 'vocation', { vocation: k }), z = r.data?.vocations?.[0]?.zone; if (!z) return;
  const c = await runCommand(g, 'create_district', { name: `Mestieri ${T.zones = (T.zones || 0) + 1}`, ...z }); if (!c.ok) return say(`quartiere rifiutato: ${c.error?.message}`); const id = s.districts.list.at(-1).id; for (const [rule, value] of [['trade', k], ['relief', who.relief]]) if (value) { const q = await runCommand(g, 'set_district_rule', { district: id, rule, value }); if (!q.ok) say(`${rule}: ${q.error?.message}`); } say(`quartiere dei mestieri ${k}`);
}
while (s.year < to && !s.over) {
  m.month(); if (V()) { answers(); if (way !== 'ignore') { plant(); await zone(); } } const a = performance.now(); g.runDays(30); T.whole += performance.now() - a;
  T.months++; T.app += s.approval; T.pop += s.population; T.inc += sim.lastIncome / 12; if (s.funds < 0) T.red++; T.low = Math.min(T.low, s.approval); for (const p of V()?.past || []) if (p.day > seen) say(`${p.kind} ${p.k} ${p.n ?? ''}`); seen = V()?.past?.at(-1)?.day ?? seen;
  if (V()?.v) { const v = V().v, k = V().goal || V().sum.best, q = v[k], L = VOC.map(o => v[o].level); T.most = Math.max(T.most, q.level); if (q.title !== undefined) T.title++; T.many = Math.max(T.many, L.filter(l => l >= 3).length); T.top = Math.max(T.top, ...VOC.map(o => v[o].share)); T.all = Math.max(T.all, VOC.reduce((t, o) => t + v[o].share, 0)); for (let l = 1; l <= 4; l++) if (q.level >= l) T.first[l] ??= s.year; const w = valueOf(s), c = costOf(s); T.gain += (Object.values(w.trades).reduce((t, x) => t + x, 0) + w.lead - w.grief) / 12; T.spent = (T.spent || 0) + (c.push + c.lead + Object.values(c.turn).reduce((t, x) => t + x, 0)) / 12; if (s.month === 0 && s.year % 10 === 0) T.path.push(q.level + (V().goal ? '' : k.slice(0, 3))); }
  if (every && s.year >= mark && s.month === 11) { mark = (Math.floor(s.year / every) + 1) * every; const v = V()?.v; console.log(`${s.year} pop ${s.population} cassa ${Math.round(s.funds)} +${Math.round(sim.lastIncome)}-${Math.round(sim.lastExpense)} gr ${Math.round(s.approval)} dis ${Math.round(s.unemployment)} eq ${Math.round(s.eq)} C${s.jobs.C} I${s.jobs.I} tur ${s.tourism}${v ? ' | ' + VOC.map(k => [k, v[k]]).sort((a, b) => b[1].power * b[1].share - a[1].power * a[1].share).slice(0, 3).map(([k, q]) => `${k.slice(0, 4)} L${q.level}${q.title === undefined ? '' : '*'} forza ${(q.power * 100).toFixed(0)} quota ${(q.share * 100).toFixed(0)}% (m ${(q.craft * 100).toFixed(0)} v ${(q.near * 100).toFixed(0)} f ${(q.chain * 100).toFixed(0)} n ${(q.fame * 100).toFixed(0)} luogo ${(q.place * 100).toFixed(0)} seme ${(q.seed * 100).toFixed(0)} merc ${q.market.toFixed(2)} svolta ${((q.turn || 0) * 100).toFixed(0)})`).join(' | ') : ''}`); }
}
const M = T.months, r = { name: name + (coast ? ':' + coast : ''), way, over: s.over, year: s.year, pop: s.population, popMean: Math.round(T.pop / M), funds: Math.round(s.funds), income: Math.round(T.inc * 12 / M), approval: +(T.app / M).toFixed(1), low: Math.round(T.low), red: T.red, most: T.most, first: T.first, title: +(T.title / 12).toFixed(0), many: T.many, top: +T.top.toFixed(2), all: +T.all.toFixed(2), asked: T.asked, kinds: T.kinds, seeds: T.seeds, spent: Math.round((T.spent || 0) / M * 12), gain: Math.round(T.gain / M * 12), young: V()?.sum && [V().sum.born || 0, V().sum.shut || 0, V().sum.dear || 0, V().sum.grown || 0], path: T.path.join(' '), bytes: V() ? JSON.stringify(V()).length : 0, second: Math.round(T.whole / 1000) };
if (every) console.log(T.log.join('\n')); console.log(JSON.stringify(r)); if (out) appendFileSync(out, JSON.stringify(r) + '\n');

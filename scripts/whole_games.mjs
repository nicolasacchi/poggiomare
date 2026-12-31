// The balance of the whole game: the same town, the same builder (scripts/mayor.mjs), four ways of looking after the six systems of docs/VITA2.md with all of them on together.
//   cura     attentive: every system set with care as far as the books allow, its buildings, the desk answered well, committees heard
//   media    average: everything as it is at the founding, the desk and the committees answered with sense when the answer costs little
//   ignora   ignoring: everything as it is at the founding, nobody ever answers: each card goes by its default
//   senza    the same builder in the same town with all the systems off
// usage: node scripts/whole_games.mjs [--jobs 2] [--years 50] [--ways cura,media,ignora,senza] [--out /tmp/whole/games.jsonl] [--tag a] [--off vocation,times] [--full] small:1908:5:easy medium:lampare:5 ...
//   a case is size:era or year:seed[:difficulty]. Every game is one line of the file as soon as it ends, and what is there already (same case, way, years and tag) is not played again: a run that was stopped goes on.
//   --off  systems left off, to see what one of them does among the others.   --only: the opposite, the systems that are on.
//   --keep dir [--at 100000]   saves the town of `senza` at the end, or when it first has that many people.
//   --from file [--cash 0]     goes on from a saved town: the systems are switched on one a month, as its owner would; --cash sets the till first (a number of florins, or -70% of the income as -0.7).   --still: nobody builds.
//   --table  only reads the file and prints the table.
import { fork } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Game } from '../src/core/game.js';
import { BUILDINGS } from '../src/core/catalog.js';
import { SYSTEMS, LIFE_LINES, LIFE_LIMIT, barred, effects } from '../src/core/life/index.js';
import * as desk from '../src/core/life/desk.js';
import { VOCATIONS, active } from '../src/core/life/vocation-table.js';
import { Mayor } from './mayor.mjs';
import { runCommand } from './lib/command.mjs';

const A = process.argv.slice(2), opt = (k, d) => { const i = A.indexOf('--' + k); if (i < 0) return d; const v = A[i + 1]; A.splice(i, 2); return v; }, flag = k => { const i = A.indexOf('--' + k); if (i >= 0) A.splice(i, 1); return i >= 0; };
export const WAYS = ['cura', 'media', 'ignora', 'senza'];
const O = { jobs: +opt('jobs', 2), years: +opt('years', 50), ways: opt('ways', WAYS.join()).split(','), out: opt('out', '/tmp/whole/games.jsonl'), tag: opt('tag', ''), off: opt('off', ''), only: opt('only', ''), again: +opt('again', 1), luck: +opt('luck', 0), keep: opt('keep', ''), at: +opt('at', 0), from: opt('from', ''), cash: opt('cash', ''), still: flag('still'), full: flag('full'), table: flag('table'), one: opt('one', '') };
const sum = o => Object.values(o || {}).reduce((a, b) => a + b, 0), round = (v, k = 1) => Math.round(v * k) / k;

// ------------------------------------------------------------------------------------------------ the answers
/** What each mayor would like to answer, the first that he may give and can pay. The average one takes the cheaper of the good ones. */
const BEST = {
  drains: ['raddoppia', 'vasche', 'pulizia'], bill: ['piano'], bridge_tired: ['ripara'], bridge_shut: ['ripara'],
  lean: ['cantieri'], closing: ['aiuta', 'corsi'], arrivals: ['apri', 'accogli'], epidemic: ['proteggi'], drought: ['invito'], woods: ['fasce'], snow: ['tutto', 'scuole'], bridge_down: ['rifai', 'provvisorio'],
  evictions: ['pay', 'plan'], dear: ['pact'], emptying: ['mend', 'green'], cemetery: ['wider', 'away'], winter: ['always', 'once'], flaw: ['fix'], houses: ['allow'], blackmail: ['shield', 'patrol'], favour: ['tell', 'no'],
  fields_law: ['tutela'], nets: ['quote'], blight: ['cura', 'taglia'], bid: ['sobria'], legacy: ['tieni'], voc_lean: ['yes'], voc_turn: ['rinnova'], voc_lead: ['half'],
};
const PLAIN = { ...BEST, drains: ['vasche', 'pulizia'], lean: ['duro'], closing: ['aiuta', 'corsi'], arrivals: ['accogli'], snow: ['scuole'], evictions: ['plan'], emptying: ['green'], winter: ['once'], blackmail: ['patrol'], fields_law: ['costruire'], blight: ['aspetta'], bid: ['no'], voc_lean: ['yes'], voc_turn: ['lascia'], voc_lead: ['no'] };
function answers(g, way, T) {
  const c = desk.card(g); if (!c) return; const s = g.state, purse = Math.max(way === 'cura' ? 300 : 150, s.funds * (way === 'cura' ? .3 : .12)); if (T.seen !== c.id) { T.seen = c.id; if (way === 'media' && T.cards % 4 === 3) T.skip = c.id; } if (T.skip === c.id) return; // the average mayor lets one in four go
  for (const id of (way === 'cura' ? BEST : PLAIN)[c.kind] || []) { const q = c.choices.find(o => o.id === id); if (!q?.allowed || (q.price || 0) > purse) continue; if (desk.answer(g, c.id, id).ok) { T.answered++; return; } }
}
/** A committee: yes to what can be done now and is done at once, no to the rest. */
async function committees(g, m, way) {
  const s = g.state; for (const q of (s.politics?.groups || []).filter(o => o.state === 'open' && !o.yes)) {
    const a = q.ask || {}, B = a.build && BUILDINGS[a.build], purse = m.cash - 600, net = g.sim.lastIncome - g.sim.lastExpense; let yes = false;
    if (B && purse > B.cost * 2 && net > B.upkeep) { const at = near(g, a.build, q.at.x, q.at.y, 5); yes = !!at; } else if (a.kind === 'law') yes = net > s.population * .02 && g.setOrdinance(a.key, true)?.ok !== false; else if (a.kind === 'tax' && way === 'cura' && net > g.sim.lastIncome * .12) { for (const k of ['R', 'C', 'I']) if (k === a.key) g.setTax(k, a.value); yes = s.taxes[a.key] <= a.value; } else if (a.tool && a.tool !== 'bulldoze') yes = true;
    await runCommand(g, 'answer_group', { id: q.id, accept: yes });
  }
}

// ------------------------------------------------------------------------------------------------ the buildings
/** The nearest free place around a point, nothing but wires on it. */
function near(g, id, x, y, far) { const w = g.world, d = BUILDINGS[id]; for (let r = 0; r <= far; r++) for (let v = -r; v <= r; v++) for (let u = -r; u <= r; u++) { if (Math.max(Math.abs(u), Math.abs(v)) !== r || !w.inb(x + u, y + v)) continue; const i = (y + v) * w.size + x + u; if (w.bld[i] || w.water[i] || w.zone[i] > 6) continue; const q = g.exec({ tool: 'b_' + id, x0: x + u, y0: y + v }); if (q.ok) return { x: x + u, y: y + v, w: d.w, h: d.h }; } return null; }
/** Among the services, nearest to the middle; what is wider than the wires of this mayor leave gets a block of its own; the shore for what wants it. */
function place(m, id) {
  const d = BUILDINGS[id]; if (d.terrain) { const at = near(m.g, id, Math.round(m.home.a * 6) + 3, Math.round(m.home.b * 6) + 3, 40); if (at) { m.reach(at.x, at.y, at.w, at.h); m.join(at); } return !!at; }
  for (const c of m.town.filter(q => q.kind === 'S').sort((a, b) => m.dist(a) - m.dist(b))) if (m.fits(id, c) && m.put(id, c)) return true;
  if (d.w <= 2) { const c = m.open('S'); return !!c && !!m.put(id, c); }
  const c = m.frontier().sort((a, b) => a.relief - b.relief || m.dist(a) - m.dist(b))[0]; if (!c) return false; m.clear(c.X + 1, c.Y + 1, c.X + 5, c.Y + 5); c.kind = 'S'; c.slots = true; m.town.push(c); m.streets(c); m.wires(c); m.pipes(c); const ok = m.put(id, c); if (ok && d.power < 0) { const b = m.w.buildingAt(ok.x, ok.y); if (b) m.relink(); } return !!ok;
}

// ------------------------------------------------------------------------------------------------ care
/** What a person who looks at the windows does in a month: the settings follow the books, one building at a time, and nothing that would leave the town without money. */
async function care(g, m, T) {
  const s = g.state, sim = g.sim, inc = Math.max(1, sim.lastIncome || 0), net = inc - (sim.lastExpense || 0), rich = s.funds > inc * .25 && net > -inc * .02, poor = s.funds < inc * .08 || net < -inc * .06, pop = s.population;
  T.mood = poor ? 0 : rich ? 2 : T.mood === 0 && s.funds < inc * .15 ? 0 : 1; const L = T.mood, want = { wear: L ? 'previeni' : 'normale', ready: [40, 60, 80][L], controls: L > 1 || L && (s.legality?.sum?.grip || 0) > .2 ? 'fitti' : 'normali', safe: L > 0, books: L > 0, feasts: [100, 110, 125][L], team: 100, water: L ? 2 : 1, aid: L > 1 && (s.margins?.street || 0) > pop / 1000 ? 'largo' : 'normale' };
  if (s.wear && s.wear.policy.strade !== want.wear) await runCommand(g, 'set_upkeep', { policy: want.wear }); if (s.times && s.times.ready !== want.ready) await runCommand(g, 'set_protection', { level: want.ready });
  if (s.legality && pop > 1000 && (s.legality.controls !== want.controls || s.legality.safe !== want.safe)) await runCommand(g, 'set_legality', { controls: want.controls, safe: want.safe, books: want.books }); if (s.margins && pop > 1000 && s.margins.aid !== want.aid) await runCommand(g, 'set_margins', { aid: want.aid });
  if (s.country && (s.country.feasts !== want.feasts || s.country.water !== want.water)) await runCommand(g, 'set_country', { feasts: want.feasts, team: want.team, water: want.water });
  if (L < 1 || s.month % 2 || pop < 900 || s.power.unserved > 2) return; const M = s.margins?.sum || {}, n = id => m.count(id), list = [], add = (id, when) => { if (when && BUILDINGS[id] && s.year >= (BUILDINGS[id].year || 0)) list.push(id); };
  if (s.margins) { add('s_nursery', n('s_nursery') * 3600 < pop * .85 && pop > 1500); add('s_elders', n('s_elders') * 12000 < pop * .8 && pop > 3000); add('s_cemetery', (M.left ?? 99) < 5 && pop > 1500); add('s_hostel', (s.margins.street || 0) > 40 && n('s_hostel') * 80 < s.margins.street * .8); add('s_desk', (s.margins.street || 0) > 25 && n('s_desk') * 150 < s.margins.street); add(pop > 8000 ? 'h_block' : 'h_court', (M.homes?.asked || 0) > 60 && (M.share || 0) < .1 && !(M.homes?.free > 40)); add('c_meeting', n('c_meeting') * 9000 < pop && pop > 3000); add('c_market', n('c_market') * 16000 < pop && pop > 3000); }
  if (s.times) { add('f_shelter', pop > 1500 && n('f_shelter') < Math.min(4, pop / 6000)); add('f_hall', pop > 2000 && !n('f_hall')); } if (s.wear) add('e_yard', pop > 4000 && n('e_yard') < Math.min(2, pop / 25000 + .01)); if (s.legality) { add('c_law', pop > 9000 && !n('c_law')); add('c_hall', pop > 12000 && !n('c_hall')); }
  if (s.country) { add('k_fair', pop > 1500 && !n('k_fair')); add('k_pitch', pop > 1200 && !n('k_pitch')); add('k_press', pop > 1500 && !n('k_press')); add('k_landing', pop > 1500 && sim.coastShare > .02 && !n('k_landing')); add('k_pavilion', n('k_pavilion') < 1 && s.country.last?.gift >= s.totalDays); }
  const V = s.vocation, k = V?.goal; if (k && active(s)) { const W = V.sum?.work || 0; add(VOCATIONS[k].seed, W > 1500 && !n(VOCATIONS[k].seed)); add('v_istituto', W > 4000 && !n('v_istituto')); add('v_fondo', W > 6000 && !n('v_fondo')); }
  for (const id of list) { const d = BUILDINGS[id]; if ((T.tried[id] ?? -9) > s.year * 12 + s.month - 12 || m.cash - 900 < d.cost * 2 || net < d.upkeep * 3) continue; if (place(m, id)) { T.built[id] = (T.built[id] || 0) + 1; T.price += d.cost; } else T.tried[id] = s.year * 12 + s.month; break; }
}
/** The direction the window would advise: the place, the roots and the market of today, once the town has some work to give it. */
async function direction(g) {
  const s = g.state, V = s.vocation; if (!V || V.goal || s.population < 2500 || s.month !== 3) return; const worth = v => ({ good: 2, yes: 2, fair: 1, some: 1 }[v.fit] ?? (v.fit === 'no' ? -9 : 1)) + (v.rooted === 'easy' ? 1 : v.rooted === 'hard' ? -1 : 0) + (v.place || 0) / 100 + (v.strength || 0) / 50;
  const r = await runCommand(g, 'vocation', {}), l = (r.data?.vocations || []).filter(v => v.fit !== 'no' && v.market > 75 && v.trend !== 'down' && v.trend !== 'falling').sort((a, b) => worth(b) - worth(a)); if (l[0]) await runCommand(g, 'set_vocation', { vocation: l[0].id, effort: 2, training: 100 });
}

// ------------------------------------------------------------------------------------------------ one game
export async function play(name, way, o = {}) {
  const [size, start, seed, difficulty = 'normal'] = name.split(':'), era = /^\d+$/.test(start) ? null : start, off = (o.off || '').split(','), list = way === 'senza' ? [] : SYSTEMS.filter(k => (o.only ? o.only.split(',').includes(k) : !off.includes(k)));
  const g = o.from ? Game.load(JSON.parse(readFileSync(o.from, 'utf8'))) : Game.create({ seed: +seed, size, difficulty, terrain: {}, politics: true, ...(era ? { era, settle: true } : { year: +start }), ...(list.length ? { systems: list } : {}) }), s = g.state, sim = g.sim; const begun = s.totalDays, from = s.year;
  for (const k of ['setTax', 'setOrdinance', 'setFunding']) { const f = g[k].bind(g); g[k] = (...a) => { if (barred(g, { setTax: 'set_tax', setOrdinance: 'set_ordinance', setFunding: 'set_funding' }[k], k === 'setTax' ? { key: a[0], percent: a[1] } : k === 'setOrdinance' ? { id: a[0], active: a[1] } : { department: a[0], percent: a[1] })) return { ok: false, error: 'vincolato' }; return f(...a); }; }
  const m = new Mayor(g, {}); if (o.cash !== undefined && o.cash !== '') { g.runDays(1); s.funds = +o.cash > -1 && +o.cash < 0 ? +o.cash * sim.lastIncome : +o.cash; }
  const T = { cards: 0, kinds: {}, days: [], answered: 0, silent: 0, tried: {}, built: {}, price: 0, grip: 0, was: [0, 0], mood: 1, two: 0, pair: {}, floods: 0, red: 0, mon: 0, app: 0, low: 100, pop: 0, peak: 0, inc: 0, rows: {}, back: {}, gain: 0, bought: 0, keep: 0, street: 0, worst: 0, dark: 0, dirty: 0, dry: 0, lost: 0, votes: 0, issues: {}, fx: {}, lean: 0, path: [], year: { exp: {}, inc: {} } }; let voted = s.politics?.past?.length || 0, flood = s.wear?.floods?.at(-1)?.day, turned = 0, t0 = Date.now();
  g.on('matter', e => { if (e.op === 'open') { T.cards++; const k = e.kind === 'private' ? 'riservata' : e.kind; T.kinds[k] = (T.kinds[k] || 0) + 1; T.days.push(s.totalDays); } if (e.op === 'default') T.silent++; });
  const spent = () => sum(T.rows) + T.keep + T.price; // all that care has cost so far
  const mine = Object.values(BUILDINGS).filter(d => d.system), own = new Set(mine.map(d => d.id)), rows = LIFE_LINES.expense, back = LIFE_LINES.income;
  while (s.totalDays - begun < o.years * 360 && !s.over) {
    if (o.from && turned < list.length && s.totalDays - begun >= turned * 31) { const r = g.setLife(list[turned], true); if (!r.ok) console.log(name, way, r.error); turned++; }
    if (!o.still) m.month(); if (way === 'cura') { await care(g, m, T); await direction(g); } if (way === 'cura' || way === 'media') { answers(g, way, T); await committees(g, m, way); }
    const y0 = { ...s.budget.ytd.expense }, i0 = { ...s.budget.ytd.income }, year = s.year;
    for (let d = 0; d < 30 && !s.over; d++) { g.runDays(1); if (s.desk && (s.desk.open ? 1 : 0) + desk.offers(s).length + desk.committees(s).length > 1) { T.two++; const k = [s.desk.open?.kind, ...desk.offers(s).map(q => 'proposta ' + q.kind), ...desk.committees(s).map(() => 'comitato')].filter(Boolean).join(' + '); T.pair[k] = (T.pair[k] || 0) + 1; } const f = s.wear?.floods?.at(-1)?.day; if (f !== flood && f !== undefined) { flood = f; T.floods++; } if (way === 'cura' && s.desk?.open?.urgency === 3 && d % 10 === 9) answers(g, way, T); }
    // the rows of the six as the till has paid them, one-off answers included; the year that closes in between is closed with the last month of the projection
    for (const k in rows) { if (['districts', 'heritage', 'lines'].includes(k)) continue; const v = (s.budget.ytd.expense[k] || 0) - (s.year === year ? y0[k] || 0 : 0); T.rows[k] = (T.rows[k] || 0) + Math.max(0, s.year === year ? v : (sim.proj.expense[k] || 0) / 12); } for (const k in back) { const v = Math.max(0, s.year === year ? (s.budget.ytd.income[k] || 0) - (i0[k] || 0) : (sim.proj.income[k] || 0) / 12); T.gain += v; T.back[k] = (T.back[k] || 0) + v; }
    let keep = 0; for (const b of g.world.buildings.values()) if (own.has(b.type) && !b.shut) keep += BUILDINGS[b.type].upkeep; T.keep += keep / 12;
    if (!T.mon) for (let k = 0; k < (o.luck || 0) * 997; k++) sim.rng.next(); T.grip += s.legality?.sum?.grip || 0; T.mon++; T.app += s.approval; T.pop += s.population; T.tax = (T.tax || 0) + s.taxes.R; T.peak = Math.max(T.peak, s.population); T.inc += (sim.lastIncome || 0) / 12; if (s.funds < 0) T.red++; if (desk.lean(sim)) T.lean++; if (s.approval < T.low && T.mon > 6) { T.low = s.approval; T.lowAt = s.year; T.why = s.poll.issues.slice(0, 4).map(q => q.id + q.weight).join(' '); }
    for (const q of s.poll.issues) T.issues[q.id] = (T.issues[q.id] || 0) + q.weight; if (s.margins) { const v = (s.margins.street || 0) / Math.max(1, s.population) * 1000; T.street += v; if (v > T.worst) T.worst = v; } if (list.length) { const e = Object.fromEntries(Object.keys(LIFE_LIMIT).map(k => [k, 0])); effects(sim, e); for (const k in e) T.fx[k] = (T.fx[k] || 0) + e[k]; T.fx.goodwill = (T.fx.goodwill || 0) + (s.desk?.thanks || 0); }
    if (s.power.shortage > .05 && s.population > 500) T.dark++; if (sim.wasteRatio > .08) T.dirty++; if (s.water.shortage > .05) T.dry++; const p = s.politics?.past || []; if (p.length > voted) { for (const v of p.slice(voted)) { T.votes++; if (v.rival) T.lost++; } voted = p.length; }
    if (o.keep && o.at && s.population >= o.at) break; if (s.month === 11 && (s.year + 1) % 10 === 0 || T.mon === o.years * 12) (T.path.push([s.year, s.population, Math.round(s.funds), Math.round(s.approval), Math.round(sim.lastIncome - sim.lastExpense), Math.round(s.unemployment), Math.round(s.averages.value), round(100 * (spent() - T.was[0]) / Math.max(1, T.inc - T.was[1]), 10)]), T.was = [spent(), T.inc]);
  }
  if (o.keep) { mkdirSync(o.keep, { recursive: true }); writeFileSync(`${o.keep}/${name.replaceAll(':', '-')}-${s.year}.json`, JSON.stringify(g.save())); }
  const N = Math.max(1, T.mon), yrs = N / 12, most = T.days.reduce((a, d, i) => Math.max(a, T.days.filter((q, j) => j >= i && q - d < 360).length), 0), care$ = sum(T.rows), pc = v => round(100 * v / Math.max(1, T.inc), 10), mean = q => Object.fromEntries(Object.entries(q).map(([k, v]) => [k, round(v / N, 1000)]).filter(q => Math.abs(q[1]) >= .003).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 12)), shut = (s.wear?.spans || []).filter(q => q.state === 'shut').length;
  return { name, way, tag: o.tag || '', luck: o.luck || 0, years: o.years, over: !!s.over, from, year: s.year, people: s.population, meanPeople: Math.round(T.pop / N), peak: T.peak, land: m.town.reduce((a, c) => (a[c.kind] = (a[c.kind] || 0) + 1, a), {}), density: Math.round(s.averages.density || 0), tax: round(T.tax / N, 10), funds: Math.round(s.funds), income: Math.round(T.inc / yrs), red: T.red, lean: T.lean, approval: round(T.app / N, 10), low: Math.round(T.low), lowAt: T.lowAt, why: T.why, cards: round(T.cards / yrs, 100), most, two: T.two, pair: T.pair, kinds: T.kinds, silent: T.silent, answered: T.answered, floods: T.floods, closed: (s.times?.past || []).filter(q => q.kind === 'closing').length, shut, street: round(T.street / N, 10), worst: round(T.worst, 10), votes: T.votes, lost: T.lost, care: pc(care$ + T.keep + T.price), rows: Object.fromEntries(Object.entries(T.rows).map(([k, v]) => [k, pc(v)])), homes: pc(T.keep + T.price), gain: pc(T.gain), back: Object.fromEntries(Object.entries(T.back).map(([k, v]) => [k, pc(v)])), grip: round(T.grip / N, 1000), dark: T.dark, dirty: T.dirty, dry: T.dry, issues: mean(T.issues), fx: mean(T.fx), blows: (s.times?.past || []).reduce((a, q) => ({ ...a, [q.kind]: (a[q.kind] || 0) + 1 }), {}), goal: s.vocation?.goal, best: s.vocation?.sum?.best && `${s.vocation.sum.best}${s.vocation.v[s.vocation.sum.best].level}`, built: T.built, path: T.path, note: O.full ? m.note : undefined, ms: Math.round((Date.now() - t0) / N) };
}

// ------------------------------------------------------------------------------------------------ the table
export function table(l) {
  const by = new Map(), pad = (v, n) => String(v).padStart(n), of = r => `${r.name}|${r.tag}|${r.years}`; for (const r of l) { const k = of(r), q = by.get(k) ?? by.set(k, {}).get(k); (q[r.way] ??= []).push(r); } const mean = (q, f) => q.reduce((a, r) => a + f(r), 0) / q.length, most = (q, k) => Math.max(...q.map(r => r[k]));
  console.log(`${'town'.padEnd(28)} way    n   people    mean income   funds  red  appr low  card/y most two floods clos home‰ lost%  care% gain%  dark dirty dry`);
  for (const [k, q] of by) for (const w of WAYS) if (q[w]) { const t = q[w], m = (f, d = 0) => mean(t, r => (typeof f === 'function' ? f(r) : r[f])).toFixed(d), bad = t.filter(r => r.over).length; console.log(`${(w === WAYS.find(z => q[z]) ? k : '').padEnd(28)} ${w.padEnd(6)}${pad(t.length, 2)}${pad(m('people'), 9)}${pad(m('meanPeople'), 8)}${pad(m('income'), 7)}${pad(m(r => r.funds / 1000) + 'k', 8)}${pad(m('red', 1), 5)}${pad(m('approval', 1), 6)}${pad(Math.min(...t.map(r => r.low)), 4)}${pad(m('cards', 2), 7)}${pad(most(t, 'most'), 5)}${pad(most(t, 'two'), 4)}${pad(m('floods', 1), 7)}${pad(m('closed', 1), 5)}${pad(m('street', 1), 6)}${pad(m(r => 100 * r.lost / Math.max(1, r.votes)), 6)}${pad(m('care', 1), 7)}${pad(m('gain', 1), 6)}${pad(m('dark', 1), 6)}${pad(m('dirty', 1), 6)}${pad(m('dry', 1), 4)}${bad ? `  FALLITE ${bad}` : ''}`); }
  // against the same town without: the means of the logarithms, town by town, and the error of the mean over the towns and the runs of luck
  const full = [...by.values()].filter(q => q.senza); for (const w of WAYS) {
    const l = full.filter(q => q[w]); if (!l.length) continue; const rel = f => { const v = l.flatMap(q => { const o = mean(q.senza, r => Math.log(f(r))); return q[w].map(r => Math.log(f(r)) - o); }), a = v.reduce((x, y) => x + y, 0) / v.length, e = Math.sqrt(v.reduce((x, y) => x + (y - a) ** 2, 0) / Math.max(1, v.length - 1) / v.length); return `${a >= 0 ? '+' : ''}${(100 * (Math.exp(a) - 1)).toFixed(1)}% (±${(100 * e).toFixed(1)})`; }, all = l.flatMap(q => q[w]), m = k => mean(all, r => r[k]);
    console.log(`${w.padEnd(7)} ${l.length} towns, ${all.length} games, against without: people at the end ${rel(r => r.people)}, on the mean ${rel(r => r.meanPeople)}, income ${rel(r => r.income)}; funds ${(mean(all, r => r.funds / r.income) - mean(l.flatMap(q => q.senza), r => r.funds / r.income)).toFixed(1)} years of income; approval ${m('approval').toFixed(1)}, cards ${m('cards').toFixed(2)}, care ${m('care').toFixed(1)}%, red ${m('red').toFixed(1)} months, votes lost ${(100 * mean(all, r => r.lost / Math.max(1, r.votes))).toFixed(0)}%, failed ${all.filter(r => r.over).length}`);
  }
}
const read = () => (existsSync(O.out) ? readFileSync(O.out, 'utf8').split('\n').filter(Boolean).map(t => JSON.parse(t)) : []);

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (O.one) { const [name, way] = O.one.split('/'), r = await play(name, way, O); if (process.send) process.send(r, () => process.exit(0)); else console.log(JSON.stringify(r)); }
  else if (O.table) table(read().filter(r => (!O.tag || r.tag === O.tag) && (!A.length || A.includes(r.name))));
  else {
    mkdirSync(dirname(O.out), { recursive: true }); const key = (k, luck) => `${k}/${O.years}/${O.tag}/${luck}`, done = new Set(read().map(r => key(`${r.name}/${r.way}`, r.luck || 0).replace(`/${O.years}/${O.tag}/`, `/${r.years}/${r.tag}/`))), todo = Array.from({ length: O.again }, (_, luck) => A.flatMap(n => O.ways.map(w => [`${n}/${w}`, luck + O.luck]))).flat().filter(k => !done.has(key(...k))), mark = []; let live = 0;
    const pass = ['years', 'tag', 'off', 'only', 'keep', 'at', 'from', 'cash'].flatMap(k => (O[k] === '' || O[k] === 0 ? [] : [`--${k}`, String(O[k])])).concat(O.still ? ['--still'] : [], O.full ? ['--full'] : []);
    await new Promise(end => { const next = () => { if (!todo.length && !live) return end(); while (live < O.jobs && todo.length) { const [k, luck] = todo.shift(); live++; const p = fork(fileURLToPath(import.meta.url), ['--one', k, '--luck', String(luck), ...pass]); let r = null; p.on('message', q => { r = q; }); p.on('exit', code => { live--; if (r) { appendFileSync(O.out, JSON.stringify(r) + '\n'); mark.push(r); if (O.full) console.log(JSON.stringify(r)); else console.log(`${k} ${r.year} people ${r.people} approval ${r.approval} care ${r.care}% cards ${r.cards}${r.over ? ' FALLITA' : ''} (${r.ms} ms a month)`); } else console.log(`${k}: finito male (${code})`); next(); }); } }; next(); }); table(mark);
  }
}

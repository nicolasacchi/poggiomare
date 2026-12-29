// THROWAWAY (docs/vita/INSIEME.md). The prototypes of E, F, G, H and I at work in ONE game, with one desk of decisions, the order of the month and the ceilings of INSIEME.md.
// usage: node scripts/proto-insieme.mjs small:lampare:7 careful|average|ignore|worst|none [--to 2050 | --years 100] [--sys EFGHI] [--asis] [--enough 20000] [--from town.json] [--idle] [--calm] [--crisis] [--line 10] [--json file] [--fixed] [--debt .6] [--thrift]
//   --asis: no common ceilings and every system with a desk of its own, as the five documents had it. --idle: nobody builds. --crisis: the town starts with an empty till and a deep recession.
import { readFileSync, appendFileSync } from 'node:fs';
import { play } from './long_games.mjs';
import { Game } from '../src/core/game.js';
import { SimRng, hashSeed, clamp, clamp01 } from '../src/core/sim/util.js';
import { defOf } from '../src/core/sim/shared.js';
import { Wear } from './proto-wear.mjs';
import { Times } from './proto-times.mjs';
import { Systems, HOMES, AID, CHECK } from './proto-gh-modello.mjs';
import { Life } from './proto-i-model.mjs';

/** Least and most that all the systems TOGETHER may add to each term of fx (INSIEME.md 4). */
export const LIFE_LIMIT = { approval: [-.08, .04], tourism: [-.4, .4], health: [-.12, .05], water: [-.2, .35], transit: [-.25, 0], traffic: [0, .15], demandR: [-.05, .03], demandC: [-.08, .05], demandI: [-.08, .06], education: [-.02, .03], loans: [0, 2.25] };
const FIXED = process.argv.includes('--fixed'); if (FIXED) { AID[1].cost = 10; AID[2].cost = 22; CHECK[1].cost = 7; CHECK[2].cost = 14; } // the levels as INSIEME.md 5 leaves them
const WORRY = { easy: FIXED ? .35 : .7, normal: FIXED ? .5 : .7, hard: FIXED ? .6 : .7 }, GOOD = [-12, 10];                                      // all the voices of the poll together; goodwill the systems may have standing
export const squeeze = (sum, most) => (sum > 0 ? most * (1 - Math.exp(-sum / most)) / sum : 1);

const WAIT = { 1: 60, 2: 45, 3: 20 }, REACT = { careful: [10, 1], average: [25, .75], ignore: [0, 0], worst: [25, .75] };
/** The one desk: one card at a time, also with the old proposals; an old proposal is never made beside a card. */
export class Desk {
  constructor(g, who, asis) { this.g = g; this.who = who; this.asis = asis; this.rng = new SimRng(hashSeed(g.state.seed + ':scrivania')); this.q = []; this.now = null; this.opened = []; this.n = {}; this.unseen = {}; this.waits = []; this.mine = 0; this.byDefault = 0; this.busy = 0; this.days = 0; this.two = 0; this.old = 0; this.seen = new Set(); this.full = 0; }
  get day() { return this.g.state.totalDays; }
  /** kinds of one system do not follow each other within `rest` days. */
  put(of, kind, urgency, run) { if (this.q.some(m => m.kind === kind) || this.now?.kind === kind) return false; if (this.q.length >= 6) { this.full++; const low = this.q.reduce((a, m) => (m.urgency < a.urgency ? m : a)); if (low.urgency >= urgency) return false; this.q.splice(this.q.indexOf(low), 1); } this.q.push({ of, kind, urgency, run, born: this.day }); return true; }
  close(mine) { const m = this.now; this.now = null; mine ? this.mine++ : this.byDefault++; m.run?.(mine); }
  step() {
    const s = this.g.state, day = this.day, offers = s.offers.filter(o => o.kind !== 'rescue'); this.days++; for (const o of s.offers) if (!this.seen.has(o.id)) { this.seen.add(o.id); this.old++; if (!this.asis) this.opened.push(day); }
    if (this.now) { this.busy++; if (offers.length) this.two++; const [after, odds] = REACT[this.who], m = this.now; if (odds && m.luck < odds && day - m.day >= after) this.close(true); else if (day - m.day >= WAIT[m.urgency]) this.close(false); }
    else if (offers.length) this.busy++;
    if (this.asis) { for (const m of this.q.splice(0)) { this.count(m); this.opened.push(day); m.run?.(this.rng.next() < REACT[this.who][1]); } return; }
    for (const m of this.q) if (m.urgency < 3 && day - m.born > 180) { m.gone = true; this.unseen[m.kind] = (this.unseen[m.kind] || 0) + 1; m.run?.(false); } this.q = this.q.filter(m => !m.gone);
    if (this.now || !this.q.length) return; const last = this.opened.at(-1) ?? -999, year = this.opened.filter(d => day - d < 360).length;
    const may = this.q.filter(m => m.urgency === 3 || !offers.length && day - last >= (m.urgency === 2 ? 30 : 60) && (m.urgency === 2 || year < 5)); if (!may.length) return;
    may.sort((a, b) => b.urgency - a.urgency || a.born - b.born); const m = may[0]; this.q.splice(this.q.indexOf(m), 1); if (offers.length) for (const o of offers) { s.offers.splice(s.offers.indexOf(o), 1); this.g.sim.lastOffer[o.kind] = -9999; } // only for what cannot wait: the old proposal comes back another day
    m.day = day; m.luck = this.rng.next(); this.now = m; this.opened.push(day); this.waits.push(day - m.born); this.count(m);
  }
  count(m) { (this.n[m.of] ??= {})[m.kind] = (this.n[m.of][m.kind] || 0) + 1; }
  /** Before the poll of the month: while a card is open or waiting, no new proposal. */
  gate() { if (this.asis) return; const { sim } = this.g; if (!this.held && (this.now || this.q.length)) { this.held = sim.lastOffer; sim.lastOffer = new Proxy({}, { get: (t, k) => t[k] ?? 1e9, set: (t, k, v) => { t[k] = v; this.held[k] = v; return true; } }); } }
  open() { if (this.held) { this.g.sim.lastOffer = this.held; this.held = null; } }
}
const MODES = { careful: { e: 'prevenire', ea: 'care', f: 'care' }, average: { e: 'normale', ea: 'default', f: 'default' }, ignore: { e: 'normale', ea: 'ignore', f: 'default' }, worst: { e: 'rimanda', ea: 'gamble', f: 'ignore' } };
const can = (S, v) => S.g.state.funds > v * 2.5 + 800;
const GH = {
  careful: { aid: 2, level: 2, safe: true, open: true, tender: 'fair', build: 1, answer: q => ({ sfratti: 'pay', rione_caro: 'pact', rione_vuoto: 'mend', camposanto: 'wider', inverno: 'open', difetti: 'fix', abusi: 'down', pizzo: 'shield', busta: 'tell' }[q.id]) },
  average: { aid: 1, level: 1, tender: 'cheap', build: .4, answer: (q, S) => { const v = { sfratti: 'plan', rione_caro: 'let', rione_vuoto: 'green', camposanto: 'shorter', inverno: 'open', difetti: 'sue', abusi: 'allow', pizzo: 'raid', busta: 'no' }[q.id]; return can(S, q.price?.[v] || 0) ? v : q.none; } },
  ignore: { build: 0 }, worst: { aid: 0, level: 0, tender: 'cheap', build: 0, answer: q => ({ busta: 'yes', abusi: 'allow' }[q.id]) },
};
class LifeI extends Life {
  constructor(g, who, desk, calm) { super(g, { careful: 'careful', average: 'average' }[who] || 'ignore', {}); this.D = desk; this.lazy = who === 'ignore' || who === 'worst'; if (who === 'careful') { this.v.feasts = 110; this.v.team = 90; } if (who === 'worst') { this.v.feasts = this.v.team = 0; } }
  month() { super.month(); this.out = this.fx; this.fx = {}; } worries() { return {}; } voices() { return super.worries(); }
  decide(D, inc) {
    if (this.desk || !this.D) return; const v = this.v.event; super.decide(D, inc); const d = this.desk; if (!d) return; this.desk = null; if (d.kind === 'siccita') return; // F asks about the drought
    this.D.put('I', d.kind, d.kind === 'malattia' ? 2 : 1, mine => { let a = mine ? (this.who === 'careful' ? d.good : d.mid) : d.def; if (d.opts[a].cost && this.s.funds < d.opts[a].cost) a = d.def; if (d.kind.startsWith('event') && a !== d.def && d.kind === 'event_after' && !this.v.event) return; if (d.kind === 'event_after' && !this.v.event) return; const o = d.opts[a]; if (o.cost && a !== 'smonta') { this.sim.charge('construction', o.cost); this.sum.spent += o.cost; } o.do?.(); this.asked.push([this.s.year, this.s.month, d.kind, a]); });
  }
}
class TimesF extends Times {
  constructor(g, mode, desk, lazy) { super(g, mode); this.D = desk; this.lazy = lazy; }
  pick(o) { return this.lazy && o[1] === 'corsi' ? 'niente' : super.pick(o); }
  free() { return this.D.asis ? super.free() : !this.D.now && !this.D.q.length; }
  ask(kind, text) { super.ask(kind, text); this.D?.put('F', kind, { epidemia: 3, neve: 3, chiusura: 2, siccita: 2, bosco: 2 }[kind] || 1); }
}
class WearE extends Wear { ask(kind) { super.ask(kind); this.D?.put('E', kind, kind === 'ponte2' ? 3 : kind === 'ponte' ? 2 : 1); } }

export class City {
  constructor(g, who, { sys = 'EFGHI', asis = false } = {}) {
    this.g = g; this.who = who; this.asis = asis; const D = this.desk = new Desk(g, who, asis), M = MODES[who], { sim } = g, me = this, s = g.state, on = k => sys.includes(k);
    this.E = on('E') ? new WearE(g, M.e, { answer: M.ea }) : null; if (this.E) this.E.D = D; this.F = on('F') ? new TimesF(g, M.f, D, who === 'ignore') : null;
    this.S = on('G') || on('H') ? new Systems(g, GH[who]) : null; this.I = on('I') ? new LifeI(g, who, D) : null;
    if (this.S) { const S = this.S, own = S.month.bind(S); S.month = () => { own(); S.out = S.fx; S.fx = {}; S.said = S.worry; S.worry = {}; }; S.desk.offer = (day, list) => { for (const [q, rest] of list) if (day - (S.desk.when[q.id] ?? -9999) >= rest && !(this.asis && day - S.desk.last < 30)) { if (D.put('GH', q.id, 1, mine => { const pick = (mine && S.desk.answer(q)) || q.none; S.desk.log.push([D.day, q.id, pick, 0]); q.go(pick); })) { S.desk.when[q.id] = day; S.desk.last = day; if (!this.asis) break; } } }; }
    this.range = {}; this.raw = {}; this.cost = { E: 0, F: 0, GH: 0, I: 0 }; this.inc = 0; this.good = { E: 0, F: 0, GH: 0, I: 0 }; this.stand = 0; this.goodRange = [0, 0]; this.worryMax = 0; this.voices = {}; this.ms = 0; this.months = 0; this.fx = {}; this.eff = 1; this.idle = 1;
    const mod = sim.modern, month = mod.month; mod.month = function* (calm) { if (!calm) me.before(); yield* month.call(this, calm); if (!calm) me.after(); };
    const worries = mod.worries; mod.worries = function () { return { ...worries.call(this), ...me.said }; };
    const mf = sim.monthlyFactors; sim.monthlyFactors = function (p) { mf.call(this, p); for (const d of ['health', 'school', 'college', 'police', 'fire', 'culture']) this.eff[d] *= me.eff; this.automation *= me.idle; };
    g.on('day', () => { this.E?.day(); D.step(); if (s.day >= 29) D.gate(); else if (s.day === 2) D.open(); });
  }
  /** «In economia»: two months in the red bring every setting to its cheapest, half a year in the black brings them back (INSIEME.md 5). */
  thrift() {
    const { E, F, S, I } = this, red = this.g.state.funds < 0; this.inRed = red ? (this.inRed || 0) + 1 : 0; this.inBlack = red ? 0 : (this.inBlack || 0) + 1; const on = this.lean ? this.inBlack < 6 : this.inRed >= 2; if (on === !!this.lean) return; this.lean = on;
    if (on) { this.was = { e: E?.policy, f: F?.who, aid: S?.G.aid, level: S?.H.level, safe: S?.H.safe, open: S?.H.open, feasts: I?.v.feasts, team: I?.v.team }; if (E) E.policy = 'rimanda'; if (F) F.who = 'ignore'; if (S) { S.G.aid = 0; S.H.level = 0; S.H.safe = S.H.open = false; } if (I) { I.v.feasts = Math.min(60, I.v.feasts); I.v.team = Math.min(20, I.v.team); } this.thrifts = (this.thrifts || 0) + 1; }
    else { const w = this.was; if (E) E.policy = w.e; if (F) F.who = w.f; if (S) { S.G.aid = w.aid; S.H.level = w.level; S.H.safe = w.safe; S.H.open = w.open; } if (I) { I.v.feasts = w.feasts; I.v.team = w.team; } }
  }
  before() { // F, then E, then G and H, then I: those two run inside the month of `modern`
    if (flag('thrift')) this.thrift(); const t = performance.now(), { E, F, g } = this, { sim } = g; this.parts = {}; this.mood = sim.goodwill; if (F) { const w = sim.goodwill, e = F.month(); this.parts.F = e; this.idle = e.idle; sim.charge('times', e.cost); this.cost.F += e.cost; this.good.F += sim.goodwill - w; } if (E) { const p = E.paid, e = E.month(); this.parts.E = e; this.eff = e.eff; const c = E.paid - p; sim.charge('wear', c); this.cost.E += c; } this.t0 = performance.now() - t;
  }
  after() {
    const t = performance.now(), { S, I, F, E, g, parts } = this, { sim } = g, s = g.state, sum = {}, add = o => { for (const k in o) if (o[k]) sum[k] = (sum[k] || 0) + o[k]; }; this.said = {}; const said = {};
    if (parts.F) add(parts.F.fx); if (parts.E) { const e = parts.E; add({ water: e.water, traffic: e.traffic + e.slow * .5, transit: e.transit, health: e.health }); if (e.worry) said.blight_ways = Math.min(.35, e.worry); }
    if (S) { add(S.out); Object.assign(said, S.said); if (F) S.G.street += (S.G.evicted.at(-1) || 0) * .3 * .6 * Math.max(0, -F.level); if (E) { S.flawKeep = 0; for (const q of S.H.works) if (q.flaw >= 15 && !q.told) { q.told = 1; const b = g.world.buildings.get(q.id), w = g.world, k = b && Math.floor((b.x - w.ox) / 16) + '_' + Math.floor((b.y - w.oy) / 16), c = k && E.c.get(k), v = k && E.S.cells.get(k)?.v[4]; if (c && v) c[4] = Math.max(0, c[4] - q.flaw / 2 * Math.min(1, q.cost / v)); } } }
    if (I) { add(I.out); Object.assign(said, I.voices()); }
    for (const k in sum) { const r = this.raw[k] ??= [0, 0, 0, 0]; r[0] = Math.min(r[0], sum[k]); r[1] = Math.max(r[1], sum[k]); r[2] += sum[k]; const L = LIFE_LIMIT[k]; if (L && (sum[k] < L[0] || sum[k] > L[1])) r[3]++; if (L && !this.asis) sum[k] = clamp(sum[k], ...L); }
    const fx = s.modern.fx; for (const k in sum) fx[k] = (fx[k] || 0) + sum[k]; this.fx = sum;
    let w = 0; for (const k in said) { w += said[k]; this.voices[k] = Math.max(this.voices[k] || 0, said[k]); } this.worryMax = Math.max(this.worryMax, w); this.worrySum = (this.worrySum || 0) + w; const f = this.asis ? 1 : squeeze(w, WORRY[s.settings?.difficulty ?? s.difficulty] ?? .5); for (const k in said) if (said[k]) this.said[k] = said[k] * f; delete this.said.blight_ways; if (said.blight_ways) this.said.blight = (0) + said.blight_ways * f;
    this.stand = this.stand * .94 + (sim.goodwill - this.mood); this.goodRange = [Math.min(this.goodRange[0], this.stand), Math.max(this.goodRange[1], this.stand)]; if (!this.asis) { const c = clamp(this.stand, ...GOOD); sim.goodwill += c - this.stand; this.stand = c; }
    if (S) { const e = sim.proj.expense; this.cost.GH += ((e.margini || 0) + (e.legalita || 0)) / 12; for (const b of g.world.buildings.values()) if (b.type[1] === '_' && 'hsc'.includes(b.type[0]) && NEW.has(b.type)) this.cost.GH += defOf(b.type).upkeep / 12; } if (I) this.cost.I += (I.extra.exp - I.extra.inc) / 12 + (I.f.paid || 0);
    this.inc += sim.lastIncome / 12; this.months++; this.ms += performance.now() - t + this.t0;
  }
}
const NEW = new Set(['h_court', 'h_block', 'h_tower', 's_nursery', 's_elders', 's_daycentre', 's_hostel', 's_desk', 's_cemetery', 'c_hall', 'c_law', 'c_market', 'c_meeting']);
function civic(m, S, how) { // as in proto-gh.mjs: one thing a month, when the books allow it
  const s = m.s, pop = s.population, net = m.g.sim.lastIncome - m.g.sim.lastExpense, c = id => m.count(id), want = []; if (net < 0 || m.cash < 1500 || pop < 1500) return; const add = (id, target) => { const lack = target * how - c(id); if (lack > .5) want.push([lack / Math.max(1, target), id]); };
  add('s_cemetery', pop > 2500 ? Math.max(1 / how, pop / 42000) : 0); add('c_hall', pop > 3500 ? 1 / how : 0); add('s_desk', pop / 25000 + .3); add('s_hostel', S.G.street > 25 ? Math.max(1 / how, S.G.street / 80) : 0); add('s_nursery', pop / 3600); add('s_daycentre', pop / 9000); add('s_elders', pop > 8000 ? pop / 24000 : 0); add('c_market', pop / 15000); add('c_meeting', pop / 9000); add('c_law', pop > 9000 ? 1 / how : 0);
  let k = 0; for (const b of m.w.buildings.values()) if (HOMES[b.type]) k += HOMES[b.type]; if (k / pop < .035 * how) want.push([1.2 - k / pop / .035 / how, how > .8 ? (pop > 9000 && s.month % 3 === 0 ? 'h_block' : 'h_court') : 'h_tower']); want.sort((a, b) => b[0] - a[0]); for (const [, id] of want.slice(0, 3)) if (m.serve(id, 900)) return;
}
const BUY = [['landing', 1911, 300], ['press', 1920, 300], ['field', 1924, 150], ['fair', 1930, 220]];

const A = process.argv.slice(2), opt = (k, d) => { const i = A.indexOf('--' + k); return i < 0 ? d : A[i + 1]; }, flag = k => A.includes('--' + k), name = A[0], who = A[1] || 'average', from = opt('from', null), every = +opt('line', 0);
let C = null, seen = 0, mark = 0, red = 0, low = 100, end = null, over = null, firstRed = null, back = null; const f = v => Math.round(v), T = { appr: 0, pop: 0, tour: 0, n: 0, un: 0, red10: 0 }, t0 = Date.now(), track = [];
function watch(g, m) {
  const s = g.state, { sim } = g; if (!end) { end = +opt('to', 0) || s.year + +opt('years', 100); if (flag('calm')) s.settings.disasters = false; }
  if (!C && who !== 'none') { if (m) m.count = id => { let k = 0; for (const b of g.world.buildings.values()) if (b.type === id && (!b.abandoned || b.shut)) k++; return k; }; C = new City(g, who, { sys: opt('sys', 'EFGHI'), asis: flag('asis') }); seen = g.world.nextId - 1; }
  if (!T.n && flag('crisis')) { s.funds = -sim.lastIncome * +opt('debt', .1); s.approval = 38; sim.goodwill = -10; if (C?.F) { C.F.phase = 'down'; C.F.deep = 1.25; C.F.level = -1; C.F.until = s.totalDays + 660; } }
  if (C?.S && m) { const sign = () => { for (const b of g.world.buildings.values()) if (b.id > seen) C.S.signed(b, defOf(b.type)); seen = g.world.nextId - 1; }; sign(); if (GH[who].build) civic(m, C.S, GH[who].build); sign(); }
  if (C?.I && who === 'careful' && s.month === 5) { const b = BUY.find(([k, y]) => !C.I.own?.[k] && s.year >= y); if (b && C.I.own && s.funds > 6 * b[2]) { C.I.own[b[0]] = 1; sim.charge('construction', b[2]); } }
  T.n++; T.appr += s.approval; T.pop += s.population; T.tour += s.tourism; T.un += s.unemployment; if (s.funds < 0) { red++; firstRed ??= s.year; } low = Math.min(low, s.approval); if (flag('crisis') && T.n % 12 === 0) track.push(`${T.n / 12}: ${f(s.approval)}/${f(s.funds)}/${s.population}`);
  if (every && s.month === 11 && s.year >= mark) { mark = (Math.floor(s.year / every) + 1) * every; console.log(`${s.year} pop ${s.population} appr ${f(s.approval)} cassa ${f(s.funds)} entr ${f(sim.lastIncome)} usc ${f(sim.lastExpense)} dis ${f(s.unemployment)} tur ${s.tourism}` + (C ? ` | fx ${Object.entries(C.fx).map(([k, v]) => k + v.toFixed(3)).join(' ')} | voci ${Object.entries(C.said).map(([k, v]) => k + v.toFixed(2)).join(' ')} | ${C.F?.phase} strada ${f(C.S?.G.street || 0)} ricatto ${f((C.S?.H.G || 0) * 100)} | domande ${C.desk.opened.length}` : '')); }
}
let g; if (from) { g = Game.load(JSON.parse(readFileSync(from, 'utf8'))); const { Mayor } = await import('./mayor.mjs'), m = flag('idle') ? null : new Mayor(g, {}); watch(g, m); while (g.state.year < end && !g.state.over) { m?.month(); g.runDays(30); watch(g, m); } }
else ({ g } = play(name, { to: +opt('to', 0) || (+(name.split(':')[1]) || 1908) + +opt('years', 100), opts: { enough: +opt('enough', 20000) }, watch }));
const s = g.state, D = C?.desk, years = T.n / 12, days = D ? D.opened.map((d, k) => d - (D.opened[k - 1] ?? -999)) : [], r3 = v => Math.round(v * 1000) / 1000; let peak = 0; if (D) for (let k = 0; k < D.opened.length; k++) { let c = 0; for (let j = k; j < D.opened.length && D.opened[j] - D.opened[k] < 360; j++) c++; peak = Math.max(peak, c); }
const R = { name: from ? from.split('/').at(-1) : name, who, asis: flag('asis'), fixed: flag('fixed'), thrift: flag('thrift'), sys: opt('sys', 'EFGHI'), end: s.year, over: !!s.over, years: f(years), pop: s.population, popMean: f(T.pop / T.n), appr: r3(T.appr / T.n), low: f(low), red, firstRed, funds: f(s.funds), tour: f(T.tour / T.n), unemp: r3(T.un / T.n), sec: f((Date.now() - t0) / 1000) };
if (C) Object.assign(R, { costPct: Object.fromEntries(Object.entries(C.cost).map(([k, v]) => [k, r3(100 * v / C.inc)])), costAll: r3(100 * Object.values(C.cost).reduce((a, b) => a + b, 0) / C.inc), perYear: r3((D.mine + D.byDefault + (D.now ? 1 : 0) || D.opened.length) / years), oldPerYear: r3(D.old / years), peakYear: peak, least: days.length > 1 ? Math.min(...days.slice(1)) : null, busy: r3(D.busy / D.days), two: D.two, waitMean: D.waits.length ? f(D.waits.reduce((a, b) => a + b, 0) / D.waits.length) : 0, waitMax: Math.max(0, ...D.waits), unseen: D.unseen, asked: D.n, raw: Object.fromEntries(Object.entries(C.raw).map(([k, v]) => [k, [r3(v[0]), r3(v[1]), r3(v[2] / C.months), r3(v[3] / C.months)]])), worryMax: r3(C.worryMax), worryMean: r3(C.worrySum / C.months), voices: Object.fromEntries(Object.entries(C.voices).filter(([, v]) => v).map(([k, v]) => [k, r3(v)])), good: C.goodRange.map(r3), msMonth: r3(C.ms / C.months), track: track.length ? track : undefined });
else if (track.length) R.track = track;
console.log(JSON.stringify(R)); if (opt('json', null)) appendFileSync(opt('json'), JSON.stringify(R) + '\n');

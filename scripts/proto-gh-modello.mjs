// Throwaway: systems G (Le persone ai margini) and H (Legalita') on the real simulation, in a closed loop, without touching src. Buildings are added to the catalogue in memory, effects enter by wrapping the
// methods where docs/vita/G-margini.md and H-legalita.md ask for a hook. The formulas are those of the two documents.
import { BUILDINGS, TOOLS } from '../src/core/catalog.js';
import { derive, FINISH } from '../src/core/model.js';
import { BUDGET_LINES } from '../src/core/sim/economy.js';
import { ISSUES } from '../src/core/sim/approval.js';
import { defOf, capacityOf } from '../src/core/sim/shared.js';
import { rentFor, tightness } from '../src/core/modern/society.js';
import { NET, WATER, DIFFICULTY } from '../src/core/constants.js';
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), c01 = v => clamp(v, 0, 1);
const curve = (p, x) => { if (x <= p[0][0]) return p[0][1]; for (let k = 1; k < p.length; k++) if (x <= p[k][0]) return p[k - 1][1] + (p[k][1] - p[k - 1][1]) * (x - p[k - 1][0]) / (p[k][0] - p[k - 1][0]); return p.at(-1)[1]; };

// --- buildings: physical inputs, as in model.js
export const INPUTS = {
  h_court: { size: [2, 1], cover: .45, floors: 3, finish: 'corrente', kit: 6, staff: 1 },
  h_block: { size: [2, 2], cover: .4, floors: 5, finish: 'corrente', kit: 14, staff: 2 },
  h_tower: { size: [3, 3], cover: .35, floors: 9, finish: 'corrente', kit: 90, staff: 6 },
  s_nursery: { size: [2, 1], cover: .4, floors: 1, finish: 'civico', kit: 20, staff: 14, care: 260, minutes: 9, by: 'piedi' },
  s_elders: { size: [2, 2], cover: .4, floors: 3, finish: 'civico', kit: 90, staff: 26, care: 460 },
  s_daycentre: { size: [1, 1], cover: .5, floors: 1, finish: 'civico', kit: 12, staff: 8, care: 500 },
  s_hostel: { size: [2, 1], cover: .5, floors: 2, finish: 'civico', kit: 24, staff: 14 },
  s_desk: { size: [1, 1], cover: .4, floors: 2, finish: 'civico', kit: 10, staff: 8 },
  s_cemetery: { size: [4, 4], green: 1, cover: .04, floors: 1, finish: 'opera', kit: 60, staff: 6 },
  c_hall: { size: [3, 2], cover: .45, floors: 3, finish: 'opera', kit: 120, staff: 60 },
  c_law: { size: [3, 2], cover: .45, floors: 3, finish: 'civico', kit: 80, staff: 44 },
  c_market: { size: [3, 2], cover: .7, floors: 1, finish: 'civico', kit: 40, staff: 10, places: 160 },
  c_meeting: { size: [2, 1], cover: .5, floors: 1.5, finish: 'opera', kit: 20, staff: 2, places: 320 },
};
export const HOMES = Object.fromEntries(['h_court', 'h_block', 'h_tower'].map(k => { const m = INPUTS[k]; return [k, Math.round(m.size[0] * m.size[1] * 1600 * m.cover * m.floors / 50)]; }));
export const BEDS = 80, DESK = 150, TOMBS = 16 * 1600 * .55 / 3 * 2.2 | 0;
const NAME = { h_court: 'Corte comunale', h_block: 'Palazzina comunale', h_tower: 'Caseggiato comunale', s_nursery: 'Nido', s_elders: 'Residenza per anziani', s_daycentre: 'Centro diurno', s_hostel: 'Locanda dei passi', s_desk: 'Sportello della casa', s_cemetery: 'Camposanto', c_hall: 'Palazzo del comune', c_law: 'Palazzo di giustizia', c_market: 'Mercato coperto', c_meeting: 'Casa del raccoglimento' };
for (const id in INPUTS) {
  const b = BUILDINGS[id] = { w: 1, h: 1, cost: 0, upkeep: 0, power: id[0] === 'h' ? -2 * INPUTS[id].size[0] : -2, water: -2, pollution: 0, landValue: 0, year: 1900, jobs: 0, desc: '', id, name: NAME[id], cat: 'service', dept: 'margini', ...derive(INPUTS[id]) };
  if (HOMES[id]) { b.housing = HOMES[id]; b.social = true; } TOOLS['b_' + id] = { id: 'b_' + id, name: b.name, group: 'service', mode: 'place', cost: b.cost, building: id, year: b.year };
}
Object.assign(ISSUES, { margini: 'Persone senza casa', camposanto: 'Cimitero senza posto', pizzo: 'Botteghe sotto ricatto', fiducia: 'Poca fiducia nel comune' });
BUDGET_LINES.expense.margini = 'Casa e cura'; BUDGET_LINES.expense.legalita = 'Controlli e trasparenza'; BUDGET_LINES.income.canoni = 'Affitti comunali';

const Q = 16, LOW = .55, MID = 1, HIGH = 2;
export const AID = [{ cost: 3, stop: 0, out: .03 }, { cost: 12, stop: .35, out: .045 }, { cost: 30, stop: .65, out: .07 }];
export const CHECK = [{ cost: 2, k: .2 }, { cost: 8, k: .45 }, { cost: 20, k: .7 }];
export const TENDER = { cheap: { price: .9, wait: 1.3, late: [.45, .3], bad: [.5, .4], flaw: [20, 70] }, fair: { price: 1, wait: 1, late: [.1, .07], bad: [.1, .07], flaw: [15, 45] }, quick: { price: 1.18, wait: 0, late: [0, 0], bad: [.18, .1], flaw: [15, 50] } };
export const BIG = 700;

/** One question at a time, and at least 30 days between two: the desk of all the systems. */
export class Desk {
  /** list: [question, rest in days]. */
  offer(day, list) { const at = q => (day - (this.when[q[0].id] ?? -5000)) / q[1]; list = list.filter(q => at(q) >= 1).sort((a, b) => at(b) - at(a)); if (list[0]) this.ask(day, ...list[0]); this.held += Math.max(0, list.length - 1); }
  constructor(answer) { this.answer = answer; this.last = -999; this.log = []; this.when = {}; this.held = 0; }
  ask(day, q, gap = 1080) { if (day - (this.when[q.id] ?? -9999) < gap) return false; if (day - this.last < 30) { this.held++; return false; } this.last = day; this.when[q.id] = day; const pick = this.answer(q) ?? q.none; this.log.push([day, q.id, pick, Math.round(q.price?.[pick] || 0)]); q.go(pick); return true; }
}

export class Systems {
  constructor(game, who) {
    this.g = game; this.who = who; this.desk = new Desk(q => who.answer?.(q, this)); this.t = { ms: 0, n: 0, max: 0 }; const s = game.state;
    this.G = { aid: who.aid ?? 1, street: 0, beds: 0, evicted: [], was: {}, tombs: 0, turn: 30, dead: [], pact: {}, own: 0, cov: { pact: 0 }, ownRent: 0, people: 0, share: 0, strain: 0, away: false };
    this.H = { level: who.level ?? 1, safe: !!who.safe, open: !!who.open, tender: who.tender ?? 'fair', works: [], houses: 0, grip: {}, G: 0, amnesty: -9999, traces: [], trust: 0, gain: 0, lost: 0, saved: 0, repair: 0, demolished: 0, legal: 0, caught: 0 };
    this.fx = {}; this.worry = {}; this.work = 1; this.leak = 0; this.flawKeep = 0; this.wire();
  }
  get day() { return this.g.state.totalDays; }
  wire() {
    const { g } = this, { sim } = g, me = this, M = sim.modern;
    const month = M.month; M.month = function* (calm) { yield* month.call(this, calm); if (!calm) { const t = performance.now(); me.month(); const d = performance.now() - t; me.t.ms += d; me.t.n++; me.t.max = Math.max(me.t.max, d); } };
    const worries = M.worries; M.worries = function () { return { ...worries.call(this), ...me.worry }; };
    const book = M.bookYear; M.bookYear = function (i, e) { book.call(this, i, e); me.book(i, e); };
    const mf = sim.monthlyFactors; sim.monthlyFactors = function (p) { mf.call(this, p); for (const k in me.fx) this.fx[k] = (this.fx[k] || 0) + me.fx[k]; };
    let ws = sim.workShare; Object.defineProperty(sim, 'workShare', { get: () => ws * me.work, set: v => { ws = v; }, configurable: true, enumerable: true });
    const hab = sim.growth.habitat; sim.growth.habitat = function (b, d) { if (!HOMES[b.type]) hab.call(this, b, d); };
    const lot = sim.growth.lot; sim.growth.lot = function (b, d, i) { if (b.illegal) { if (b.people < 7) b.people++; return; } lot.call(this, b, d, i); };
  }
  pay(line, v) { this.g.sim.charge(line, v); }
  book(inc, exp) {
    const s = this.g.state, th = s.population / 1000, { G, H } = this; exp.margini += AID[G.aid].cost * th + G.cov.pact * 1 + (G.away ? s.deaths * .12 : 0); exp.legalita = CHECK[H.level].cost * th + (H.safe ? 3 * th : 0) + (H.open ? 2 * th : 0) + this.flawKeep;
    inc.canoni = G.people * .55 * .2 * this.g.sim.modern.income / 2.4 + G.ownRent; inc.taxR -= G.people * 5.5 * s.taxes.R / 100 * .7 * .65; H.lost += inc.taxC * this.leak / 12; inc.taxC *= 1 - this.leak;
  }
  month() {
    const { g, G, H } = this, s = g.state, w = g.world, sim = g.sim, n = w.size, M = sim.modern, I = M.income, tight = tightness(M) * (1 - .5 * Math.min(.3, G.share)), V = M.S.value, u = s.unemployment / 100, day = this.day, rng = sim.rng, seen = {}, A = new Map();
    const at = b => { const k = Math.floor((b.x - w.ox) / Q) + ',' + Math.floor((b.y - w.oy) / Q); let a = A.get(k); if (!a) A.set(k, a = { k, x: b.x, y: b.y, people: 0, value: 0, low: 0, high: 0, strained: 0, own: 0, shops: 0, shopV: 0, police: 0, lots: 0, empty: 0, market: 0 }); return a; };
    let people = 0, own = 0, homes = 0, evict = 0; const illegal = [];
    const pLow = .3 + .9 * Math.max(0, u - .04) - .25 * (clamp(s.eq / Math.max(30, sim.eraEq), .75, 1.35) - 1);
    for (const b of w.buildings.values()) {
      const d = defOf(b.type); if (!d) continue; if (INPUTS[b.type]) seen[b.type] = (seen[b.type] || 0) + (b.powered ? 1 : .3); if (!d.g && !d.housing && b.type !== 'c_market') continue; const i = b.y * n + b.x, a = at(b); if (b.illegal) { illegal.push(b); if (b.level > 2) b.level = 2; }
      if (d.g) { a.lots++; if (b.abandoned) { a.empty++; continue; } }
      if (b.type === 'c_market') a.market = 1;
      if (HOMES[b.type]) { const room = HOMES[b.type] - (b.people || 0), take = Math.min(room, Math.ceil(HOMES[b.type] * .12)); if (take > 0) { const poor = Math.min(G.street, take * .5); G.street -= poor; b.people = (b.people || 0) + take; } own += b.people; people += b.people; a.people += b.people; a.own += b.people; a.value += w.value[i] * b.people; a.low += b.people; continue; }
      if (d.sector === 'R' || d.housing) {
        const p = b.people || 0; if (!p) continue; const z = (w.value[i] - V) / 60 + .12 * ((b.level || 1) - 3), low = clamp(pLow - .16 * z, .06, .72), high = clamp(.16 + .14 * z, .02, .7), rent = rentFor(w.value[i], tight) * (G.pact[a.k] > day ? .8 : 1), load = rent * .62 / (LOW * I * (1 + (seen.c_market ? .04 : 0))), sig = c01((load - .33) / .22);
        people += p; a.people += p; a.value += w.value[i] * p; a.low += p * low; a.high += p * high; a.strained += p * low * sig; homes += p / 2.4;
      } else if (d.sector === 'C') { a.shops += b.people; a.shopV += w.value[i] * b.people; a.police += w.police[i] * b.people; }
    }
    // ------------------------------------------------ G
    const pop = Math.max(1, people), aid = AID[G.aid], law = seen.c_law ? .15 : 0, stop = 1 - (1 - aid.stop) * (1 - law); let strained = 0, iso = 0, mix = 0, pact = 0; const rising = [], falling = [];
    for (const a of A.values()) { if (!a.people) continue; a.value /= a.people; const old = G.was[a.k] ??= a.value; a.trend = a.value / Math.max(20, old) - 1; G.was[a.k] = old + (a.value - old) / 48; a.sig = a.strained / Math.max(1, a.low); strained += a.strained; const m = a.own / a.people; iso += a.people * c01((m - .35) / .4); if (m <= .25) mix += a.own; if (G.pact[a.k] > day) pact += a.people; if (a.trend > .12 && a.sig > .3 && a.people > 400) rising.push(a); if (a.lots > 12 && a.empty / a.lots > .12 || a.trend < -.15 && a.people > 200 && a.value < 110) falling.push(a); }
    G.cov.pact = pact * .06; G.people = own; G.share = own / pop; G.strain = strained / pop; G.ownRent = 0;
    const jobs = Math.max(0, s.unemployment - (G.u ?? s.unemployment)) * .0006 * pLow * pop; G.u = s.unemployment;
    evict = strained * .006 * (1 - stop) + jobs * (1 - stop) * .5; G.evicted.push(evict); if (G.evicted.length > 12) G.evicted.shift(); const year = G.evicted.reduce((a, b) => a + b, 0);
    const desk = c01((seen.s_desk || 0) * DESK / Math.max(1, G.street)), exit = aid.out + .05 * desk; G.street = clamp(G.street + evict * .3 + pop * .00008 - G.street * exit, 0, pop * .025); G.beds = Math.min(G.street, (seen.s_hostel || 0) * BEDS);
    // the dead
    const years = curve([[1960, 0], [1980, .05], [2005, .15], [2025, .4], [2060, .65]], s.year), need = s.deaths / 12 * (1 - years * .83), space = (seen.s_cemetery ? Math.round(seen.s_cemetery) : 0) * TOMBS + (G.extra || 0) * TOMBS * .3;
    const gone = G.dead.length >= G.turn * 12 ? G.dead.splice(0, G.dead.length - G.turn * 12 + 1).reduce((a, b) => a + b, 0) : 0; G.tombs = Math.max(0, G.tombs - gone); G.away = G.tombs + need > space; if (!G.away) { G.tombs += need; G.dead.push(need); }
    const left = !space ? 0 : space >= need * 12 * G.turn ? 99 : (space - G.tombs) / Math.max(.1, need) / 12, full = pop > 3000 && G.away;
    // families
    const cov = id => c01((seen[id] || 0) * BUILDINGS[id].capacity / pop), nido = cov('s_nursery'), old = c01(cov('s_elders') + cov('s_daycentre') + .3 * c01((seen.c_meeting || 0) * 6000 / pop)), womenYear = curve([[1900, .3], [1960, .6], [1990, 1]], s.year);
    this.work = 1 + .035 * nido * womenYear + .012 * old * c01(M.st.elderly / .06); const out = G.street - G.beds, mille = out / pop * 1000;
    // ------------------------------------------------ H
    const office = .75 + (seen.c_hall ? .15 : 0) + (seen.c_law ? .1 : 0), k = c01(CHECK[H.level].k * office + (H.safe ? .1 : 0) + (H.open ? .05 : 0) + (H.boost > day ? .1 : 0)); H.k = k;
    // works
    H.works = H.works.filter(q => w.buildings.has(q.id)); this.flawKeep = 0; let flawed = null;
    for (const q of H.works) {
      const b = w.buildings.get(q.id), T = TENDER[q.how]; if (b.shut && q.flaw !== undefined && b.shut <= day) { delete b.shut; b.abandoned = false; g.touchUtilities(); }
      if (q.flaw === undefined) { const late = rng.next() < T.late[0] - T.late[1] * k; q.late = late ? 60 + rng.int(180) : 0; if (b.shut) { b.shut += q.late; H.waited = (H.waited || 0) + b.shut - q.day; H.waits = (H.waits || 0) + 1; } q.flaw = rng.next() < T.bad[0] - T.bad[1] * k ? T.flaw[0] + rng.int(T.flaw[1] - T.flaw[0]) : rng.int(8); }
      if (q.flaw >= 15 && !q.fixed) { this.flawKeep += q.cost * .0004 * q.flaw; if (!q.found && rng.next() < .012 + .02 * k) q.found = day; if (q.found && q.cost >= 1000) { const price = q.cost * (.15 + q.flaw / 120); flawed ??= ({ id: 'difetti', price: { fix: price, sue: price * .35, wait: 0 }, none: 'wait', go: v => { q.done = v; if (v === 'fix') { this.pay('legalita', price); H.repair += price; q.fixed = 1; } else if (v === 'sue') { this.pay('legalita', price * .35); H.repair += price * .35; if (rng.next() < .25 + .35 * k + (seen.c_law ? .2 : 0)) q.fixed = 1; else q.found = 0; } else q.found = 0; } }); }
        if (!q.fixed && rng.next() < .004 * q.flaw / 40) { const price = q.cost * (.15 + q.flaw / 120) * 1.4; this.pay('legalita', price); H.repair += price; q.fixed = 1; H.broke = (H.broke || 0) + 1; } }
    }
    // houses without a licence
    const want = c01((s.demand.R - .25) / .5) * (.6 + .8 * c01(G.strain * 4)), lam = Math.min(4, .9 * want * (1 - k) ** 1.3 * Math.sqrt(pop / 10000) * (day - H.amnesty < 3600 ? 1.6 : 1)) * (pop > 1200 ? 1 : 0), most = Math.min(80, pop / 300, Math.min(160, pop / 150) - (H.kept || 0)); H.lam = lam;
    let tries = Math.floor(lam + rng.next()); while (tries-- > 0 && illegal.length < most) { const i = this.site(); if (i < 0) break; const b = g.addBuilding('RL_1', i % n, (i / n) | 0, { illegal: 1, level: 1 }); if (!b) break; b.powered = true; b.people = 4; b.stress = 0; const wh = w.maxH(b.x, b.y) - w.minH(b.x, b.y); b.slope = wh > 0 ? 1 : 0; H.houses++; illegal.push(b); }
    H.now = illegal.length; const slopes = illegal.filter(b => b.slope).length, fresh = illegal.length;
    if (illegal.length && rng.next() < .0002 * slopes * (.5 + s.weather.wetness)) { const v = rng.pick(illegal.filter(b => b.slope)); if (v && !s.disasters.length) { g.triggerDisaster('landslide', v.x, v.y); H.slides = (H.slides || 0) + 1; } }
    // the racket
    let shops = 0, sum = 0, hot = null; for (const a of A.values()) if (a.shops >= 40) { const v = a.shopV / a.shops, weak = c01((130 - v) / 90), un = 1 - c01(a.police / a.shops / 150), target = c01((pop - 2500) / 5000) * 100 * c01(.18 + .55 * weak + .45 * un + .3 * c01((s.unemployment - 6) / 15) - .6 * k - .2 * a.market - ((H.shield ??= {})[a.k] > day ? .25 : 0)); const gg = H.grip[a.k] = (H.grip[a.k] || 0) + (target - (H.grip[a.k] || 0)) * .035; shops += a.shops; sum += a.shops * gg; if (gg > 50 && gg > (hot?.v || 0)) hot = { k: a.k, v: gg }; } H.G = shops ? sum / shops / 100 : 0; this.leak = .25 * H.G;
    // favours come out
    for (const t of H.traces) if (!t.out && rng.next() < (.004 + .012 * k) * (day - t.day > 3600 ? .5 : 1)) { t.out = day; H.caught++; this.pay('penalties', t.gain * 2); sim.goodwill -= 12; H.trust = day + 1080; }
    H.traces = H.traces.filter(t => !t.out && day - t.day < 7200);
    // ------------------------------------------------ what the town feels
    const rentW = this.worry.x || 0; this.worry = { margini: .5 * c01((mille - 1) / 7), camposanto: full ? .12 : 0, pizzo: .35 * c01((H.G - .15) / .5), fiducia: H.trust > day ? .35 * (H.trust - day) / 1080 : 0 }; for (const q in this.worry) if (!this.worry[q]) delete this.worry[q];
    this.fx = { health: .010 * old - .02 * c01(mille / 15), demandC: -.05 * H.G, education: own ? .008 * mix / own * c01(G.share / .04) : 0 };
    // ------------------------------------------------ questions
    const inc = Math.max(500, sim.lastIncome), list = [], ask = (q, gap) => list.push([q, gap]);
    if (year / homes / 2.4 > .003 && year > 30) ask({ id: 'sfratti', price: { pay: year / 2.4 * 1.2, plan: year / 2.4 * .4, let: 0 }, none: 'let', go: v => { if (v !== 'let') { this.pay('margini', year / 2.4 * (v === 'pay' ? 1.2 : .4)); G.street *= v === 'pay' ? .7 : .85; sim.goodwill += v === 'pay' ? 2 : 1; } else sim.goodwill -= 2; } }, 1440);
    if (rising[0]) ask({ id: 'rione_caro', price: { pact: rising[0].people * .06 * 5, let: 0 }, none: 'let', go: v => { if (v === 'pact') G.pact[rising[0].k] = day + 1800; else sim.goodwill -= 1; } }, 1800);
    if (falling[0]) ask({ id: 'rione_vuoto', price: { mend: 200 + falling[0].empty * 40, green: 60 + falling[0].empty * 6, let: 0 }, none: 'let', go: v => { if (v === 'mend') this.pay('margini', 200 + falling[0].empty * 40); if (v === 'green') this.pay('margini', 60 + falling[0].empty * 6); sim.goodwill += v === 'let' ? -1 : 2; } }, 1800);
    if (space && left < 4) ask({ id: 'camposanto', price: { shorter: 0, wider: 110, away: need * 12 * .12 * 10 }, none: 'shorter', go: v => { if (v === 'shorter') { G.turn = Math.max(15, G.turn - 5); sim.goodwill -= 1.5; } else if (v === 'wider') { this.pay('margini', 110); G.extra = (G.extra || 0) + 1; } } }, 2160);
    if (s.month === 10 && out > 40 && rng.next() < .3) ask({ id: 'inverno', price: { open: 40 + out * .6, no: 0 }, none: 'no', go: v => { if (v === 'open') { this.pay('margini', 40 + out * .6); sim.goodwill += 1.5; } else sim.goodwill -= 1.5; } }, 1080);
    if (fresh - (H.asked || 0) >= 10) ask({ id: 'abusi', price: { down: fresh * 30, allow: -fresh * 20, let: 0 }, none: 'let', go: v => { H.asked = v === 'let' ? fresh : 0; if (v === 'down') { this.pay('legalita', fresh * 30); H.demolished += fresh; for (const b of illegal) { G.street += (b.people || 0) * .05; g.removeBuilding(b.id); } sim.goodwill -= 3; } else if (v === 'allow') { sim.earn('ordinances', fresh * 20); H.legal += fresh; H.amnesty = day; for (const b of illegal) { delete b.illegal; b.once = 1; H.kept = (H.kept || 0) + 1; } } } }, 2160);
    if (hot) ask({ id: 'pizzo', price: { shield: 60 + inc * .015, raid: 30 + inc * .004, no: 0 }, none: 'no', go: v => { if (v === 'shield') { this.pay('legalita', 60 + inc * .015); H.grip[hot.k] *= .4; H.shield[hot.k] = day + 2160; H.boost = day + 720; } else if (v === 'raid') { this.pay('police', 30 + inc * .004); H.grip[hot.k] *= .65; } else H.grip[hot.k] = Math.min(100, H.grip[hot.k] + 8); } }, 2160);
    if (pop > 3000 && H.works.some(q => day - q.day < 360) && rng.next() < .06 * (1 - .6 * k)) { const gain = Math.round(inc * (.03 + .03 * rng.next())); ask({ id: 'busta', price: { yes: -gain, no: 0, tell: 0 }, none: 'no', go: v => { if (v === 'yes') { sim.earn('grants', gain); H.gain += gain; H.traces.push({ day, gain }); } else if (v === 'tell') { H.boost = day + 1080; sim.goodwill += 1; } else sim.goodwill += .5; } }, 1080); }
    if (flawed) ask(flawed, 1440);
    this.desk.offer(day, list);
    Object.assign(this, { out, mille, evictYear: year, homesN: homes, left, seen, areasN: A.size, rising: rising.length, falling: falling.length, lowShare: [...A.values()].reduce((t, a) => t + a.low, 0) / pop });
  }
  /** A free tile by a street, on a slope or by the sea. */
  site() { const w = this.g.world, n = w.size, { sim } = this.g; for (let k = 0; k < 400; k++) { const i = sim.nth(sim.rng.int(sim.lots)), x = i % n, y = (i / n) | 0; if (w.zone[i] || w.bld[i] || w.water[i] || w.net[i] || w.hazard[i] || sim.traffic.door(i) < 0) continue; if (w.maxH(x, y) - w.minH(x, y) === 1) return i; for (let q = -2; q <= 2; q++) if (w.water[i + q] === WATER.SEA || w.water[i + q * n] === WATER.SEA) return i; } return -1; }
  /** The price of the tender chosen, as the plan of the command would have it: here it is settled after the work. */
  signed(b, d) { if (d.g || d.cost < BIG || d.honour || this.g.state.population < 3000) return; const T = TENDER[this.H.tender], dv = d.cost * (1 - T.price); if (dv > 0) { this.H.saved += dv; this.pay('construction', -dv); } else if (dv < 0) { this.H.saved += dv; this.pay('construction', -dv); } if (['service', 'leisure', 'transport'].includes(d.cat) && T.wait) { b.abandoned = true; b.shut = this.day + Math.round(clamp(20 + d.cost / 30, 30, 150) * T.wait); }
    this.H.works.push({ id: b.id, day: this.day, how: this.H.tender, cost: d.cost }); this.H.n = (this.H.n || 0) + 1; }
}

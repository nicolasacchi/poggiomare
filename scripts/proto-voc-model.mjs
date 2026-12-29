// Throwaway prototype of system J (docs/vita/J-vocazioni.md): the one mechanism of the vocations and their table. Fed by the real town, month by month. Not product code.
import { SimRng, hashSeed, clamp, clamp01, curve } from '../src/core/sim/util.js';
import { defOf } from '../src/core/sim/shared.js';
import { BUILDINGS, TOOLS } from '../src/core/catalog.js';
import { derive } from '../src/core/model.js';
import { rentFor, tightness } from '../src/core/modern/society.js';

// ------------------------------------------------------------------------------------------------ seed buildings, with physical inputs as in model.js
export const SEEDS = {
  v_istituto: { size: [4, 3], cover: .28, floors: 2, finish: 'civico', kit: 260, staff: 46, care: 60, since: [1878, 22] },
  v_fondo:    { size: [2, 1], cover: .5, floors: 2, finish: 'civico', kit: 20, staff: 12, supplies: 90, since: [1946, 12] },
  v_pista:    { size: [5, 4], cover: .06, finish: 'capanno', kit: 780, staff: 24, supplies: 30, since: [1907, 10] },
  v_calcolo:  { size: [2, 2], cover: .45, floors: 2, finish: 'civico', kit: 980, staff: 24, supplies: 20, since: [1951, 12] },
  v_scalo:    { size: [4, 2], cover: .35, finish: 'capanno', kit: 820, staff: 30, supplies: 12 },
  v_cucina:   { size: [3, 2], cover: .4, floors: 2, finish: 'civico', kit: 240, staff: 26, supplies: 24, since: [1895, 9] },
  v_polo:     { size: [4, 3], cover: .3, floors: 3, finish: 'civico', kit: 1250, staff: 58, supplies: 60, since: [1932, 18] },
  v_teatri:   { size: [5, 4], cover: .4, floors: 1.3, finish: 'capanno', kit: 960, staff: 40, supplies: 26, since: [1909, 7] },
  v_palazzo:  { size: [4, 3], cover: .42, floors: 2, finish: 'opera', kit: 160, staff: 30, supplies: 18, since: [1938, 16] },
  v_prove:    { size: [4, 3], cover: .15, floors: 1, finish: 'civico', kit: 1080, staff: 26, supplies: 26, since: [1899, 11] },
};
const EXTRA = { v_istituto: { power: -4, water: -3 }, v_fondo: { power: -1 }, v_pista: { landValue: -14, power: -2, tourism: 10 }, v_calcolo: { power: -9 }, v_scalo: { terrain: 'coast', landValue: -4, power: -4 }, v_cucina: { power: -3, water: -3, landValue: 5, tourism: 8 }, v_polo: { power: -12, water: -7 }, v_teatri: { power: -8, tourism: 16 }, v_palazzo: { power: -6, water: -3, landValue: 10, tourism: 40 }, v_prove: { power: -2, landValue: -4 } };
for (const id in SEEDS) { const d = { w: 1, h: 1, cost: 0, upkeep: 0, power: 0, water: 0, pollution: 0, landValue: 0, year: 1900, jobs: 0, desc: '', id, name: id, cat: 'service', dept: 'college', ...derive(SEEDS[id]), ...EXTRA[id] }; delete d.capacity; BUILDINGS[id] = d; TOOLS['b_' + id] = { id: 'b_' + id, name: id, group: 'service', mode: 'place', cost: d.cost, year: d.year, building: id }; }

// ------------------------------------------------------------------------------------------------ the eight
// old, neu: market of the first and of the second chapter. shock: nervousness; gain: taxable value added by a worker of a mature trade; pace: how fast the craft is learnt; skill: schooling asked at full strength.
// trades: [id, host, sector|null, from, chapter, weight]
export const VOC = {
  motori:   { name: 'Motori', old: [[1900, .1], [1912, .6], [1930, 1], [1965, 1.35], [1990, 1.1], [2010, .9], [2035, .35], [2150, .15]], neu: [[2005, .1], [2020, .7], [2035, 1.25], [2070, 1.1], [2150, .85]], shock: 1.1, gain: .95, pace: 1, skill: 66, seed: 'v_pista', aid: null,
    trades: [['meccanica', 'I', 'officine', 1905, 0, 3], ['carrozze', 'I', 'fonderie', 1908, 0, 2], ['progetto', 'C', null, 1948, 2, 1], ['trazione', 'I', 'strumenti', 2008, 1, 4]] },
  digitale: { name: 'Digitale', old: [[1958, 0], [1970, .35], [1985, .95], [2000, 1.3], [2020, 1.25], [2035, .7], [2060, .45], [2150, .35]], neu: [[2018, .1], [2030, 1], [2050, 1.35], [2090, 1.1], [2150, .95]], shock: 1.4, gain: 1.1, pace: 1.15, skill: 96, seed: 'v_calcolo', aid: 'm_startup',
    trades: [['calcolatori', 'I', 'strumenti', 1962, 0, 2], ['programmi', 'C', null, 1975, 0, 4], ['pagamenti', 'C', null, 1984, 2, 2], ['ragionanti', 'C', null, 2022, 1, 4]] },
  mare:     { name: 'Mare', old: [[1900, 1.2], [1945, 1.15], [1975, .85], [2000, .7], [2040, .5], [2150, .45]], neu: [[2010, .1], [2028, .9], [2050, 1.25], [2100, 1.15], [2150, 1.1]], shock: 1, gain: 1.05, pace: .9, skill: 58, seed: 'v_scalo', aid: 'p_marina',
    trades: [['maestri', 'I', 'cantieri', 1900, 0, 3], ['vele', 'I', 'telai', 1900, 0, 2], ['armatori', 'C', null, 1900, 2, 2], ['piattaforme', 'I', 'cantieri', 2014, 1, 4]] },
  sapori:   { name: 'Sapori', old: [[1900, 1.05], [1935, 1], [1970, .8], [1995, 1], [2015, 1.1], [2045, .75], [2150, .55]], neu: [[2015, .2], [2040, 1], [2080, 1.25], [2150, 1.2]], shock: .55, gain: .8, pace: 1.1, skill: 44, seed: 'v_cucina', aid: 'm_vertical',
    trades: [['dispense', 'I', 'conserve', 1900, 2, 3], ['cucine', 'C', null, 1900, 2, 3], ['cantine', 'C', null, 1900, 0, 1], ['fermenti', 'I', 'alghe', 2018, 1, 2]] },
  salute:   { name: 'Salute e ricerca', old: [[1900, .3], [1930, .7], [1955, 1.1], [1985, 1.15], [2010, 1], [2040, .6], [2150, .4]], neu: [[2012, .1], [2032, .9], [2060, 1.3], [2110, 1.25], [2150, 1.2]], shock: .5, gain: .95, pace: .65, skill: 92, seed: 'v_polo', aid: 's_hospital',
    trades: [['farmaci', 'I', 'saponi', 1912, 0, 3], ['laboratori', 'C', null, 1946, 2, 2], ['apparecchi', 'I', 'strumenti', 1955, 2, 2], ['terapie', 'C', null, 2018, 1, 3]] },
  arte:     { name: 'Arte e cinema', old: [[1905, .3], [1925, .9], [1955, 1.35], [1975, 1.1], [1995, .8], [2020, .65], [2150, .4]], neu: [[1998, .1], [2015, .8], [2035, 1.2], [2080, 1.1], [2150, 1.1]], shock: 1.7, gain: .75, pace: 1.1, skill: 72, seed: 'v_teatri', aid: 's_museum',
    trades: [['riprese', 'C', null, 1912, 0, 3], ['sartorie', 'I', 'telai', 1900, 2, 2], ['gallerie', 'C', null, 1900, 2, 2], ['mondi', 'C', null, 2004, 1, 3]] },
  turismo:  { name: 'Turismo', old: [[1900, .45], [1925, .75], [1950, 1], [1970, 1.35], [1995, 1.15], [2020, .95], [2045, .55], [2150, .5]], neu: [[2005, .15], [2025, .8], [2050, 1.1], [2150, 1.15]], shock: 1.1, gain: .65, pace: 1.35, skill: 40, seed: 'v_palazzo', aid: 'p_beach',
    trades: [['alberghi', 'C', null, 1900, 2, 3], ['barche', 'C', null, 1900, 0, 2], ['convegni', 'C', null, 1954, 2, 1], ['soggiorni', 'C', null, 2008, 1, 3]] },
  energia:  { name: 'Energia pulita', old: [[1900, .45], [1915, .7], [1950, .6], [1975, .65], [1990, .85], [2010, 1.2], [2035, 1.35], [2065, .75], [2150, .5]], neu: [[2040, .2], [2065, 1], [2095, 1.3], [2150, 1.25]], shock: .7, gain: .9, pace: .8, skill: 74, seed: 'v_prove', aid: 'pp_wind',
    trades: [['dinamo', 'I', 'officine', 1905, 0, 3], ['pale', 'I', 'fonderie', 1980, 0, 2], ['reti', 'C', null, 1990, 2, 2], ['accumuli', 'I', 'strumenti', 2016, 2, 2], ['profondo', 'I', 'officine', 2045, 1, 3]] },
};
export const IDS = Object.keys(VOC), TRADE = {}; for (const v of IDS) for (const t of VOC[v].trades) TRADE[t[0]] = v;
export const LEVEL = [.25, .42, .57, .78];
const P0 = { CAP: .44, Q: 1, E0: .11, UP: 250, DOWN: 340, NUP: 150, NDOWN: 200, MOVE: .004, RETOOL: 1, PUSH: [0, .3, .5, .7], SEED: .3, DIST: .15, COST: [0, 5, 9, 14], TRAIN: 5, GAIN: 9, RENEW: .25, DEFEND: .25, EASE: .22, HURT: .9, BASE: .5, TOOL: .8 };

export class Voc {
  /** who: { goal, effort 0..3, train 0..150, seeds, zone, relief, lead, turn: 'rinnova'|'difendi'|'lascia' } */
  constructor(g, who = {}, P = {}) {
    this.g = g; this.who = who; this.P = { ...P0, ...P }; const s = g.state; this.rng = new SimRng(hashSeed(s.seed + ':mestieri')); this.log = []; this.asks = []; this.sum = { cost: 0, gain: 0, lost: 0 }; this.lead = null; this.found = []; this.lastLead = -9999; this.lastFound = -9999; this.lastAsk = -9999;
    this.v = Object.fromEntries(IDS.map(k => [k, { craft: .04, fame: 0, cyc: 0, turn: 0, stance: null, title: 0, held: 0, low: 0, share: 0, near: 0, chain: 0, place: 0, market: 0, power: 0, level: 0 }]));
    for (const b of g.world.buildings.values()) delete b.trade;
  }
  get s() { return this.g.state; }
  get goal() { return this.who.goal && this.s.population > 900 && this.market(this.who.goal) > .38 && this.v[this.who.goal].place > .2 ? this.who.goal : null; }
  market(k, t = this.v[k].turn) { const V = VOC[k], y = this.s.year + this.s.month / 12; return curve(V.old, y) * (1 - t) + curve(V.neu, y) * t; }
  /** 0 for the trade most people live on. */
  rank(k) { const m = q => this.v[q].share; return IDS.filter(o => m(o) > m(k)).length; }
  ask(kind, text) { this.asks.push([this.s.totalDays, kind]); this.log.push(`${this.s.year}/${this.s.month + 1} ${kind}: ${text}`); }

  // -------------------------------------------------------------------------------------------- one look at the town
  look() {
    const { g, s } = this, w = g.world, n = w.size, D = this.D = { W: 0, wv: {}, tr: {}, sec: {}, cells: {}, bld: {}, firms: [], C: 0 }; for (const k of IDS) { D.wv[k] = 0; D.cells[k] = new Map(); }
    for (const b of w.buildings.values()) {
      const d = defOf(b.type); if (!d || b.abandoned) continue; if (!d.g) { if (b.powered || d.power >= 0) D.bld[b.type] = (D.bld[b.type] || 0) + 1; continue; } if (d.sector === 'R') continue;
      const p = b.people || 0; D.W += p; if (d.sector === 'I') D.sec[b.sector] = (D.sec[b.sector] || 0) + p; else D.C += p; D.firms.push(b); b.cell = (b.y >> 3) * 1024 + (b.x >> 3);
      if (b.trade) { const v = TRADE[b.trade]; D.wv[v] += p; D.tr[b.trade] = (D.tr[b.trade] || 0) + p; const c = D.cells[v]; c.set(b.cell, (c.get(b.cell) || 0) + p); }
    }
    if (!this.land || s.month === 0) { const A = g.sim.area; let open = 0, hill = 0, all = 0; for (let y = A.y0; y < A.y1; y += 3) for (let x = A.x0; x < A.x1; x += 3) { const i = y * n + x; if (w.water[i]) continue; all++; if (!w.bld[i] && !w.zone[i] && !w.net[i]) open++; if (w.minH(x, y) > w.seaLevel + 5) hill++; } this.land = { open: all ? open / all : 0, hill: all ? hill / all : 0 }; }
    return D;
  }
  around(cells, c) { let t = 0; for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) t += cells.get(c + y * 1024 + x) || 0; return t; }

  // -------------------------------------------------------------------------------------------- needs of place, supply chain: every figure is one the simulation already has
  place(k) {
    const { s, land } = this, sim = this.g.sim, A = s.averages, coast = clamp01(sim.coastShare / .2), air = clamp01(1.25 - A.pollution / 60), safe = clamp01(1.4 - A.crime / 60), eq = clamp01(s.eq / Math.max(1, sim.eraEq) - .35), links = clamp01(sim.linkCount / 3), val = clamp01((A.value - 40) / 110), sea = A.sea || 0, open = clamp01(land.open / .5), hill = clamp01(land.hill / .35);
    switch (k) {
      case 'motori': return .4 * links + .3 * eq + .3 * open; case 'digitale': return .45 * eq + .2 * val + .15 * safe + .2 * links;
      case 'mare': return coast === 0 ? 0 : .6 * coast + .4 * clamp01(.4 + sim.portPower / 30); case 'sapori': return .35 * open + .3 * air + .15 * coast + .2 * (1 - clamp01((s.water.shortage || 0) * 3));
      case 'salute': return .45 * eq + .25 * air + .3 * clamp01(A.health / 130); case 'arte': return .3 * val + .3 * clamp01(sim.cultureReach) + .2 * safe + .2 * Math.max(coast, hill);
      case 'turismo': return .4 * coast + .2 * sea * coast + .15 * air + .1 * safe + .15 * hill; case 'energia': return .3 * hill + .3 * coast + .2 * eq + .2 * open;
    }
  }
  chain(k) {
    const { s, D } = this, sim = this.g.sim, B = D.bld, w = Math.max(60, D.wv[k]), sec = (q, per) => clamp01((D.sec[q] || 0) / (w * per)), has = (t, per) => clamp01((B[t] || 0) * per / w), st = s.modern, S = sim.services, y = s.year, teach = clamp01(Math.max(S.collegeRatio, (B.v_istituto || 0) * 2400 / Math.max(1200, s.population)));
    let clean = 0, all = 0; if (k === 'energia') for (const b of this.g.world.buildings.values()) { const d = defOf(b.type); if (d && d.power > 0 && !b.abandoned) { const o = b.output ?? d.power; all += o; if (/^pp_(hydro|wind|solar|tidal|geo|wave|deep|offshore|fusion)$/.test(b.type)) clean += o; } }
    switch (k) {
      case 'motori': return .3 * sec('fonderie', .35) + .2 * sec('officine', .5) + .25 * teach + .25 * clamp01(Math.max(sim.linkCount / 2, sim.portPower / 20));
      case 'digitale': return .3 * (y < 1999 ? clamp01(sim.linkCount / 2) : st.fibreCover) + .3 * teach + .2 * clamp01(has('v_calcolo', 700) + has('m_datacenter', 2500) + has('m_datasea', 1500)) + .2 * sec('strumenti', .25);
      case 'mare': return .35 * clamp01(sim.portPower / 16) + .2 * sec('telai', .25) + .2 * sec('fonderie', .2) + .25 * clamp01(has('p_marina', 500) + has('t_ferry', 350));
      case 'sapori': return .3 * sec('conserve', .3) + .3 * clamp01(this.land.open / .45) + .2 * clamp01(sim.leisure / Math.max(2000, s.population * 1.4)) + .2 * clamp01(s.tourism / Math.max(300, s.population * .05));
      case 'salute': return .3 * S.healthRatio + .3 * teach + .2 * sec('saponi', .3) + .2 * sec('strumenti', .2);
      case 'arte': return .35 * clamp01(sim.cultureReach) + .2 * clamp01(sim.leisure / Math.max(2000, s.population * 1.4)) + .2 * sec('telai', .25) + .25 * clamp01(s.tourism / Math.max(300, s.population * .05));
      case 'turismo': return .35 * clamp01((has('p_beach', 160) + has('p_marina', 500) + has('s_museum', 400) + has('p_zoo', 500) + has('hw_belvedere', 400))) + .25 * clamp01((sim.linkCount + sim.airPower / 10 + (B.t_ferry || 0)) / 4) + .2 * clamp01(D.C / Math.max(200, w * 2.5)) + .2 * clamp01(1.5 - s.averages.crime / 40);
      case 'energia': return .4 * (all ? clean / all : 0) + .25 * clamp01(((D.sec.officine || 0) + (D.sec.strumenti || 0)) / (w * .5)) + .2 * teach + .15 * clamp01((s.power.capacity / Math.max(1, s.power.demand) - 1) / .25);
    }
  }
  seeds(k) { const V = VOC[k], B = this.D.bld, need = Math.max(500, this.D.W * .12); return clamp01(((B[V.seed] || 0) * 1500 + (V.aid ? (B[V.aid] || 0) * 220 : 0) + (B.v_istituto || 0) * 420 + (B.v_fondo || 0) * 300) / need); }

  // -------------------------------------------------------------------------------------------- a month
  month() {
    const { s, g, P, rng, who } = this, sim = g.sim, day = s.totalDays, D = this.look(), W = Math.max(1200, D.W), goal = this.goal, th = s.population / 1000; let cost = 0, gain = 0; const fx = {}, add = (q, x) => { fx[q] = (fx[q] || 0) + x; }, effort = goal ? who.effort ?? 2 : 0;
    const train = (goal ? who.train ?? 100 : 0) / 100; if (goal) cost += th * (P.COST[effort] + P.TRAIN * train) / 12;
    // where the trade district is: around the thickest group of the chosen trade (the real one is drawn by the player)
    this.zone = null; if (goal && who.zone !== false && D.cells[goal].size) { let m = 0, at = 0; for (const c of D.cells[goal].keys()) { const q = this.around(D.cells[goal], c); if (q > m) { m = q; at = c; } } this.zone = at; }
    const inZone = c => this.zone !== null && Math.abs((c >> 10) - (this.zone >> 10)) <= 1 && Math.abs((c & 1023) - (this.zone & 1023)) <= 1;
    let sumA = 0;
    for (const k of IDS) {
      const V = VOC[k], q = this.v[k], w = D.wv[k]; q.share = w / W; q.place = this.place(k); q.chain = clamp01(this.chain(k));
      const H = clamp(w * .4, 120, 2500); let near = 0, zoned = 0; for (const [c, x] of D.cells[k]) { near += x * Math.min(1, this.around(D.cells[k], c) / H); if (k === goal && inZone(c)) zoned += x; } q.near = w > 0 ? clamp01(near / w * (1 + .25 * zoned / w)) * clamp01(w / 120) : 0; q.zoned = zoned;
      q.cyc = clamp(q.cyc * .975 + (rng.next() - .5) * .07 * V.shock, -.4, .3); const season = k === 'turismo' ? { summer: 1.2, spring: 1.02, autumn: .92, winter: .72 }[s.weather.season] : 1;
      q.market = Math.max(0, this.market(k) * (1 + q.cyc) + (q.shield > day ? .12 : 0)); q.season = season; const learn = clamp01(1 - (V.skill - s.eq) / 60), seed = q.seed = this.seeds(k), e2 = q.share ** 2;
      const Kg = clamp01(e2 / (e2 + P.E0 ** 2) * (.7 + .3 * learn) + .1 * seed + (k === goal ? .06 * train : 0)), up = V.pace * (1 + .4 * seed + (k === goal ? .35 * train : 0)) / P.UP; q.craft += (Kg - q.craft) * (Kg > q.craft ? up : 1 / P.DOWN);
      const Ng = clamp01(q.craft * (.35 + .3 * q.near + .3 * q.chain) + (this.lead?.k === k ? .12 : 0) + (q.title ? .08 : 0) + .03 * Math.min(3, this.found.filter(f => f.k === k && f.big).length)) * clamp01(.15 + .75 * q.market); q.fame += (Ng - q.fame) / (Ng > q.fame ? P.NUP : P.NDOWN);
      q.power = clamp01(.4 * q.craft + .25 * q.fame + .35 * Math.sqrt(q.craft) * (.4 * q.near + .6 * q.chain));
      q.A = q.market * (.12 + .88 * q.place) * (.3 + .9 * q.power) * (1 + (k === goal ? P.PUSH[effort] : 0) + P.SEED * seed + (k === goal && who.zone !== false ? P.DIST : 0) + (this.lead?.k === k ? .1 : 0)) * (.55 + .45 * learn); if (s.population < 900) q.A *= .5; sumA += q.A ** 2;
    }
    this.move(D, W, sumA, goal, inZone);
    // --- what comes of it
    let dep = 0, best = null; const big = curve([[1900, .86], [1950, 1], [2000, 1.08], [2150, 1.2]], s.year), tax = (s.taxes.C + s.taxes.I) / 200 * .7;
    for (const k of IDS) {
      const V = VOC[k], q = this.v[k], x = Math.min(1, q.share / .2) * (.4 + .6 * q.power), m = q.market * q.season; const good = V.gain * q.power * Math.min(1.4, m), worth = good * (P.BASE + P.TOOL * q.seed) - P.HURT * clamp01(.75 - m); q.x = x; q.worth = worth; dep += q.share ** 2;
      gain += D.wv[k] * P.GAIN * worth * tax * big / 12; if (k === goal) this.sum.tool = (this.sum.tool || 0) + D.wv[k] * P.GAIN * good * P.TOOL * q.seed * tax * big / 12; const lift = x * (Math.min(1.3, m) - .72); add('demandC', .035 * lift); add('demandI', .045 * lift * (V.trades[0][1] === 'I' ? 1 : .4)); PRICE[k](add, x, m);
      if (k === goal && who.relief !== 0) { const lose = q.zoned * 6.6 * tax * (who.relief ?? .3) * big / 12; cost += lose; }
      let lv = q.share < .04 ? 0 : LEVEL.filter(t => q.power >= t).length; if (lv > 2 && (q.share < .1 || D.wv[k] < 300 || this.rank(k) > 1)) lv = 2; q.level = lv; if (lv >= 3) { q.held++; q.low = 0; } else { q.held = Math.max(0, q.held - 2); if (q.title && q.power < .47) q.low++; }
      if (!q.title && q.held >= 24 && s.population > 1500) { q.title = day; this.log.push(`${s.year}/${s.month + 1} titolo ${k}`); } if (q.title && q.low > 60) { q.title = 0; q.low = 0; q.held = 0; this.log.push(`${s.year}/${s.month + 1} titolo perso ${k}`); }
      if (!best || q.power * q.share > this.v[best].power * this.v[best].share) best = k;
      // --- the turn from the first to the second chapter
      const now = curve(V.old, s.year), next = curve(V.neu, s.year); if (q.turn < 1 && next > .3 && (next > now || q.stance)) {
        if (!q.stance && q.power > .42 && q.share > .07) { if (day - this.lastAsk > 180) { q.stance = who.turn ?? 'lascia'; if (q.stance === 'difendi') q.shield = day + 2880; this.lastAsk = day; this.ask('svolta', `${k}: ${q.stance}`); } }
        const r = { rinnova: 1.5, difendi: q.shield > day ? .1 : P.EASE }[q.stance] ?? P.EASE; q.turn = Math.min(1, q.turn + r * (.45 + .55 * clamp01(q.craft / .4)) * (.7 + .5 * q.seed) / 150); if (q.stance === 'rinnova' && q.turn < 1) cost += D.wv[k] * P.RENEW / 12; if (q.shield > day) cost += D.wv[k] * P.DEFEND / 12; q.craft *= 1 - .0012 * r;
      }
      if (q.power > .42 && q.share > .08 && m / q.season < .62 && !q.crisis) { q.crisis = true; this.crises = (this.crises || 0) + 1; this.log.push(`${s.year}/${s.month + 1} crisi ${k} mercato ${m.toFixed(2)}`); } else if (q.crisis && q.market > .8) q.crisis = false;
    }
    this.dep = dep; this.best = best; this.founders(D, add); cost += this.leader(D, goal);
    this.sum.cost += cost; this.sum.gain += gain; return { fx, cost, gain };
  }
  /** Workshops, offices and shops change trade a few at a time: towards the target share, where the like already are. Nobody is thrown out, a trade that is left is an ordinary firm again. */
  move(D, W, sumA, goal, inZone) {
    const { s, P } = this, y = s.year, free = D.firms.filter(b => !b.trade && b.people > 0); let retool = P.RETOOL;
    for (const k of [...IDS].sort((a, b) => this.v[b].A - this.v[a].A)) {
      const V = VOC[k], q = this.v[k]; q.target = P.CAP * q.A ** 2 / (P.Q ** 2 + sumA); let room = W * clamp(q.target - q.share, -P.MOVE, P.MOVE);
      const open = V.trades.filter(t => y >= t[3] && (t[4] !== 1 || q.turn > .05)), weight = t => t[5] * (t[4] === 0 ? 1 - q.turn : t[4] === 1 ? q.turn : 1), all = open.reduce((a, t) => a + weight(t), 0) || 1, lack = open.map(t => [t, q.target * W * weight(t) / all - (D.tr[t[0]] || 0)]).sort((a, b) => b[1] - a[1]);
      const cells = D.cells[k], score = b => { const c = this.around(cells, b.cell); return Math.min(1, c / 300) * 2 + (k === goal && inZone(b.cell) ? 2 : 0) + (defOf(b.type).grow[1] === 'H' ? .3 : 0); };
      if (room > 0) for (const [t, miss] of lack) {
        if (room <= 0 || miss < 4) continue; let list = free.filter(b => !b.trade && defOf(b.type).sector === t[1] && (!t[2] || b.sector === t[2])); let turn = false;
        if (!list.length && t[2] && retool > 0) { list = free.filter(b => !b.trade && defOf(b.type).sector === 'I' && (s.industries[b.sector]?.demand ?? 1) < 1.05); turn = true; } if (!list.length) continue;
        let b = null, bs = -1; for (const o of list) { if (o.people > Math.max(miss * 1.6, 30)) continue; const v = score(o) - (o.id % 97) * 1e-4; if (v > bs) { bs = v; b = o; } } if (!b) continue; if (turn) { b.sector = t[2]; retool--; } b.trade = t[0]; D.tr[t[0]] = (D.tr[t[0]] || 0) + b.people; room -= b.people;
      }
      const drop = lack.filter(([t, m]) => -m > Math.max(20, .12 * q.target * W)); if (drop.length || room < 0) { const id = (drop[drop.length - 1] || lack[lack.length - 1])?.[0][0]; if (id) { const own = D.firms.filter(b => b.trade === id).sort((a, b) => score(a) - score(b))[0]; if (own && (drop.length || q.share > q.target * 1.12)) delete own.trade; } }
      for (const b of D.firms) if (b.trade && TRADE[b.trade] === k && !open.some(t => t[0] === b.trade)) delete b.trade;
    }
  }
  /** Garages: born where there is craft and school, alive while the rent is low. */
  founders(D, add) {
    const { s, g, rng } = this, day = s.totalDays, w = g.world, M = g.sim.modern, rent = b => rentFor(w.value[b.y * w.size + b.x], tightness(M)); this.born ??= 0; this.dead ??= 0;
    for (let i = this.found.length - 1; i >= 0; i--) { const f = this.found[i], b = w.buildings.get(f.id); if (!b || b.abandoned) { this.found.splice(i, 1); this.dead++; continue; } if (f.big) { if (rng.chance(.0012 + .006 * clamp01(.7 - this.v[f.k].market))) this.found.splice(i, 1); continue; } const r = rent(b) * (this.zone !== null && f.k === this.goal ? .8 : 1); f.rent = r; if (rng.chance(.003 + .03 * clamp01((r - .8) / .5) + .01 * clamp01(.7 - this.v[f.k].market))) { this.found.splice(i, 1); this.dead++; } else if (day - f.day > 3600 + 90 * (f.id % 20)) { f.big = true; this.grown = (this.grown || 0) + 1; this.v[f.k].fame = Math.min(1, this.v[f.k].fame + .04); } }
    if (this.found.length < 8 && s.population > 1200) { const list = IDS.filter(k => this.v[k].craft > .22 && this.v[k].market > .6), p = list.reduce((a, k) => a + .012 * this.v[k].craft * (.5 + this.v[k].seed), 0) * clamp(s.eq / Math.max(1, g.sim.eraEq), .5, 1.4); if (list.length && rng.chance(Math.min(.03, p))) { const k = list[rng.int(list.length)], own = D.firms.filter(b => TRADE[b.trade] === k && b.people < 60 && !this.found.some(f => f.id === b.id)); if (own.length) { const b = own[rng.int(own.length)]; this.found.push({ id: b.id, k, day }); this.born++; } } }
  }
  /** A company known outside, contended with two other towns. */
  leader(D, goal) {
    const { s, rng, who, g } = this, day = s.totalDays, L = this.lead; if (L) {
      const q = this.v[L.k], good = q.market - .75 + .5 * (q.power - .4) - .02 * (s.taxes.I - 10) - clamp01((L.until - day) < 0 ? .12 : 0); L.mood = clamp((L.mood ?? 60) + good * 1.6, 0, 100); L.jobs *= 1 + clamp(good * .01, -.01, .008);
      if (L.mood < 12 || day > L.until + 3600 && rng.chance(.004)) { this.log.push(`${s.year}/${s.month + 1} se ne va l'azienda guida (${L.k})`); this.lead = null; this.lastLead = day; q.fame *= .85; g.sim.goodwill -= 3; this.left = (this.left || 0) + 1; return 0; } return day < L.until ? L.aid / 12 : 0;
    }
    if (!goal || who.lead === false || day - this.lastLead < 3600 || s.population < 3000 || day - this.lastAsk < 360) return 0; const q = this.v[goal]; if (q.market < .85 || q.power < .3 || !rng.chance(.03)) return 0;
    this.lastAsk = day; this.lastLead = day - 2160; const jobs = Math.round(clamp(D.W * .06, 60, 1500)), pay = jobs * 3.2; if (s.funds < pay * 2) { this.ask('guida', 'rinuncia'); return 0; } const odds = clamp(.18 + .55 * q.power + .3 * q.place - .15 + .12, .08, .85); if (rng.chance(odds)) { this.lead = { k: goal, jobs, aid: jobs * .55, until: day + 3600, day }; this.ask('guida', `${goal} vinta (${Math.round(odds * 100)}%), ${jobs} posti`); this.won = (this.won || 0) + 1; g.sim.boosts.push(...VOC[goal].trades.filter(t => t[2] && s.year >= t[3]).slice(0, 1).map(t => ({ sector: t[2], amount: .3, until: day + 1080 }))); return pay; } this.ask('guida', `${goal} persa (${Math.round(odds * 100)}%)`); return 0;
  }
  line() { const r = IDS.map(k => [k, this.v[k]]).sort((a, b) => b[1].power * b[1].share - a[1].power * a[1].share).slice(0, 3); return r.map(([k, q]) => `${k.slice(0, 4)} L${q.level}${q.title ? '*' : ''} forza ${(q.power * 100).toFixed(0)} quota ${(q.share * 100).toFixed(0)}% (m ${(q.craft * 100).toFixed(0)} v ${(q.near * 100).toFixed(0)} f ${(q.chain * 100).toFixed(0)} n ${(q.fame * 100).toFixed(0)} luogo ${(q.place * 100).toFixed(0)} merc ${q.market.toFixed(2)} svolta ${(q.turn * 100).toFixed(0)})`).join(' | '); }
}
/** The true price and the gift of each, per month, with x = how much of the city lives on it (0..1) and m its market. */
export const PRICE = {
  motori: (a, x) => { a('pollution', .13 * x); a('traffic', .025 * x); a('demandR', -.012 * x); a('approval', -.008 * x); },
  digitale: (a, x) => { a('demandR', -.042 * x); a('approval', -.012 * x); a('power', .06 * x); a('education', .015 * x); },
  mare: (a, x) => { a('sea', -.08 * x); a('tourism', .05 * x); a('pollution', .03 * x); a('approval', .006 * x); },
  sapori: (a, x) => { a('water', .07 * x); a('approval', .012 * x); a('tourism', .07 * x); a('health', .012 * x); },
  salute: (a, x) => { a('health', .04 * x); a('education', .02 * x); a('waste', .05 * x); a('water', .03 * x); },
  arte: (a, x, m) => { a('tourism', .12 * x); a('approval', .014 * x * (m > .7 ? 1 : -1)); a('crime', .035 * x); a('demandR', -.014 * x); },
  turismo: (a, x, m) => { a('tourism', .28 * x * Math.min(1.2, m)); a('demandR', -.03 * x); a('approval', -.016 * x); a('waste', .08 * x); a('water', .05 * x); a('demandC', .02 * x * (m > .75 ? 1 : -1.2)); },
  energia: (a, x) => { a('pollution', -.08 * x); a('tourism', -.05 * x); a('power', -.05 * x); a('approval', -.004 * x); },
};

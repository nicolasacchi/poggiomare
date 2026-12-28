// The contemporary city: one object that hangs from the simulation (sim.modern). Once a month it looks at the town in short slices and works out electric
// cars, the day of the grid, cables and machines, rents, carbon and heat; once a day it moves heat waves and outages. What it finds is plain data in
// game.state.modern, so it is saved with everything else; the rest of the simulation reads it there or through the few methods below.
import { NET, WATER } from '../constants.js';
import { defOf, isPlant, capacityOf } from '../sim/shared.js';
import { powerNeed } from '../sim/power.js';
import { waterNeed } from '../sim/water.js';
import { BUILDINGS, ORDINANCES } from '../catalog.js';
import { SimRng, hashSeed, blur, wipe, clamp, clamp01, curve, dec, elide, florins, fmt } from '../sim/util.js';
import { TRAITS, MODERN_IDS, MODERN_ORDINANCES } from './definitions.js';
import { dayBalance, hourRows, dayOfRows, typicalOutput, windOut, SEASON, MW_PER_MWH } from './energy.js';
import { mobilityMonth, evAppeal, share } from './mobility.js';
import { digitalMonth, digitalDay, startOutage } from './digital.js';
import { societyMonth, homeIncome, rentFor, tightness, burdenWords } from './society.js';
import { carbonMonth, carbonTarget, heatDay, heatMonth, shelter } from './climate.js';
import { Detail } from './detail.js';

export const FIELDS = ['charge', 'fibre', 'mobile', 'heat', 'rent'];
const COVERED = 60;                                                              // from this value on a field the service is really there
const EASE_MONTHS = 96;                                                          // a town saved before all this feels its loads and its costs little by little, over eight years
const HISTORY = ['year', 'ev', 'solar', 'carbon', 'target', 'burden', 'remote', 'fibre', 'peak'];
// roof area of a tile x usable part x 0.2 kW a square metre x 1300 sunny hours: MWh a year of panels on every lot
const COVER = { RL: [.18, .22, .26, .3, .34], RH: .42, CL: [.2, .26, .32, .38, .44], CH: .45, IL: [.3, .36, .42, .48, .54], IH: .5 };
const roofOf = (grow, level) => { const c = COVER[grow]; return 1600 * (Array.isArray(c) ? c[clamp(level - 1, 0, 4)] : c) * .35 * .2 * 1.3; };
const heatPumpWish = y => curve([[2006, 0], [2020, .06], [2035, .36], [2055, .76], [2085, .92]], y), roofWish = y => curve([[2004, 0], [2012, .03], [2024, .11], [2035, .26], [2050, .48], [2085, .7]], y);
const LIMIT = { traffic: [-.35, .15], transit: [0, .2], health: [-.12, .1], education: [0, .03], demandR: [-.09, .05], demandC: [-.12, .06], demandI: [-.05, .07], crime: [-.05, .06], fire: [0, .12], approval: [-.05, .03], tourism: [-.1, .2], water: [-.12, 0] };

const freshSurvey = () => ({ power: 0, bankMW: 0, water: 0, dataWater: 0, dock: 0, buses: 0, ebuses: 0, plazas: 0, lockers: 0, hubs: 0, droneports: 0, shores: 0, startups: 0, farms: 0, control: 0, controls: 0, capture: 0, hydrogen: 0, compute: 0, sharedCover: 0, lockerCover: 0, warm: 0, yards: 0, shade: 0, trees: 0, heat: 90, value: 90, dataAt: null, need: { R: 0, C: 0, I: 0, S: 0, flat: 0 }, roof: { R: 0, C: 0, I: 0 } });
const emptyDay = () => Array.from({ length: 24 }, () => ({ demand: 0, wind: 0, sun: 0, other: 0, battery: 0, import: 0 }));
export function createModernState(seed = 1) {
  return {
    version: 1, evShare: 0, ebusShare: 0, chargeCover: 0, fibreCover: 0, mobileCover: 0, remote: 0, autoShare: 0, parcels: { perDay: 0, vans: 0, lockers: 0, air: 0 }, roofSolar: 0, heatPumps: 0,
    grid: { hours: emptyDay(), badHours: emptyDay(), badPeak: 0, stored: 0, capacity: 0, peakHour: 20, short: 0, shortHours: 0, badShort: 0, curtailed: 0, flexed: 0, co2: 0, clean: 0, hydrogen: 0, load: { R: 1, C: 1, I: 1, S: 1 }, out: { sun: 1, wind: 1, battery: 0, calm: 0 }, flex: 1 },
    carbon: { perHead: 0, total: 0, target: 6, met: true, parts: {} }, housing: { rent: 0, burden: 0, shortLets: 0, pressure: 0 }, digital: { load: 0, capacity: 0, outage: 0, used: 0, away: 0, attackRisk: 0, faultRisk: 0, cause: '', lost: 0 }, heatwave: 0,
    // additive extras
    heatMean: 0, warmed: 0, online: 0, firms: 0, elderly: 0, care: 0, network: 0, smart: 0, fumes: 1, noise: 1, cars: { total: 0, electric: 0, shared: 0, pumps: 0, points: 0 }, fx: {}, reasons: [], books: { income: [], expense: [] }, history: Object.fromEntries(HISTORY.map(k => [k, []])),
    mem: { rng: hashSeed(seed + ':domani'), ease: 1, office: 0, cooled: 0, income: 2.7, sun: 0, hot: 0, heatSum: 0, last: {}, marks: {}, reuse: [], survey: freshSurvey(), months: 0 },
  };
}
const SHARES = ['evShare', 'ebusShare', 'chargeCover', 'fibreCover', 'mobileCover', 'remote', 'autoShare', 'roofSolar', 'heatPumps', 'heatwave', 'heatMean', 'warmed', 'online', 'elderly', 'care', 'network', 'smart'];
/** Brings back whatever came from a file to the shape and the range of a fresh record. Unknown keys are dropped where the shape is fixed. */
function mend(v, fresh, free) {
  if (typeof fresh === 'number') return Number.isFinite(v) && Math.abs(v) < 1e12 ? v : fresh;
  if (typeof fresh === 'string') return typeof v === 'string' ? v.slice(0, 200) : fresh;
  if (typeof fresh === 'boolean') return typeof v === 'boolean' ? v : fresh;
  if (Array.isArray(fresh)) return Array.isArray(v) && (!fresh.length || v.length === fresh.length) ? (fresh.length ? fresh.map((f, i) => mend(v[i], f)) : v.slice(-400)) : fresh;
  if (fresh === null) return v && typeof v === 'object' && Number.isFinite(v.x) && Number.isFinite(v.y) ? { x: v.x, y: v.y } : null;
  const o = {}, src = v && typeof v === 'object' && !Array.isArray(v) ? v : {}; for (const k in fresh) o[k] = mend(src[k], fresh[k]);
  if (!Object.keys(fresh).length) for (const k of Object.keys(src)) if (/^[\w-]{1,40}$/.test(k) && k !== '__proto__' && Number.isFinite(src[k])) o[k] = src[k];
  return o;
}

export class Modern {
  constructor(game) {
    this.game = game; const n = this.n = game.world.size, N = n * n, s = game.state;
    this.fields = Object.fromEntries(FIELDS.map(k => [k, new Uint8Array(N)])); this.f = new Float32Array(N); this.tmp = new Float32Array(N);
    s.modern = s.modern && typeof s.modern === 'object' ? this.repair(s.modern) : createModernState(s.seed);
    if (!s.modern.mem.months && s.totalDays > 0) s.modern.mem.ease = 0;            // saved before any of this existed
    this.raw = false; this.bag = {}; this.links = 0; this.detail = new Detail(this);
  }
  get sim() { return this.game.sim; }
  get state() { return this.game.state; }
  get st() { return this.game.state.modern; }
  get mem() { return this.st.mem; }
  get S() { return this.mem.survey; }
  get officeShare() { return this.mem.office; }
  get income() { return this.mem.income; }
  repair(v) {
    const fresh = createModernState(this.game.state.seed), o = mend(v, fresh);
    for (const k of SHARES) o[k] = clamp01(o[k]); o.housing.shortLets = clamp01(o.housing.shortLets); o.parcels.lockers = clamp01(o.parcels.lockers); o.mem.ease = clamp01(o.mem.ease); o.digital.outage = clamp(Math.round(o.digital.outage), 0, 60); o.fumes = clamp(o.fumes, 0, 5); o.noise = clamp01(o.noise);
    for (const k in o.grid.load) o.grid.load[k] = clamp(o.grid.load[k], .05, 6); for (const k in o.grid.out) o.grid.out[k] = clamp(o.grid.out[k], 0, 3); o.grid.flex = clamp01(o.grid.flex);
    o.reasons = (Array.isArray(v.reasons) ? v.reasons : []).filter(r => r && typeof r.key === 'string' && typeof r.why === 'string' && Number.isFinite(r.value)).slice(0, 60);
    for (const k of ['income', 'expense']) o.books[k] = (Array.isArray(v.books?.[k]) ? v.books[k] : []).filter(r => Array.isArray(r) && Number.isFinite(r[0]) && typeof r[1] === 'string').slice(0, 30);
    for (const k in LIMIT) if (k in o.fx) o.fx[k] = clamp(o.fx[k], ...LIMIT[k]); for (const k of HISTORY) o.history[k] = o.history[k].map(q => (Number.isFinite(q) ? q : 0));
    o.mem.reuse = o.mem.reuse.filter(Number.isInteger); return o;
  }

  // --- what the rest of the simulation asks ------------------------------------------------------
  /** Demand factor of a building in the thinnest hour of the day (power.js, powerNeed). */
  sectorLoad(k) {
    if (this.raw) return 1; const g = this.st.grid, e = this.mem.ease, v = 1 + (g.load[k] - 1) * e;
    return k === 'R' || k === 'C' ? v * (1 + .1 * this.st.heatwave * this.mem.cooled * e) : v;
  }
  /** The few works that choose their own hours (`timed` in shared.js). */
  load(b) {
    if (this.raw) return 1;
    if (b.type === 'm_hydrogen') return .1;                                      // it stops when everybody else is at the stove
    if (b.type === 'm_capture') return .3;                                       // fans slow down in the evening, the air will still be there at night
    return this.mem.reuse.includes(b.id) ? .5 : 1;                               // m_heat
  }
  /** Output factor of a source in that same hour (power.js, plantOutput). Plants that burn or boil are left as they are. */
  output(b, wind) {
    if (this.raw) return b.type === 'm_battery' ? 0 : 1; const o = this.st.grid.out, e = this.mem.ease;
    switch (b.type) { case 'pp_solar': return 1 + (o.sun - 1) * e; case 'pp_wind': return 1 + (o.wind - 1) * e; case 'pp_offshore': return windOut(b.type, wind) * o.wind; case 'm_battery': return o.calm + (o.battery - o.calm) * clamp01(wind / SEASON[this.state.weather.season].wind);  // after a still day there is less to give back
      default: return 1; }
  }
  /** Adds the yearly sums to the projection (economy.js, projectTask). */
  bookYear(inc, exp) { const B = this.st.books; for (const [v] of B.income) inc.modern = (inc.modern || 0) + v; for (const [v] of B.expense) exp.modern = (exp.modern || 0) + v; }
  /** Weights for the monthly poll (approval.js), under the keys of MODERN_ISSUES. */
  worries() { const st = this.st, e = this.mem.ease; return { rent: .4 * st.housing.pressure * e, network: (.16 * st.network + (st.digital.outage > 0 ? .35 * st.fibreCover : 0)) * e, heat: .5 * Math.max(0, st.heatwave - .25) * e }; }
  /** Everything in one record, for the interface, the command line and the tests. */
  effects() {
    const st = this.st, g = st.grid; return { fx: { ...st.fx }, reasons: st.reasons.map(r => ({ ...r })), power: { load: { ...g.load }, out: { ...g.out }, peakHour: g.peakHour, short: g.short, curtailed: g.curtailed }, traffic: { fumes: st.fumes, noise: st.noise, vehicles: st.fx.traffic || 0 }, pollution: { fumes: st.fumes }, demand: { R: st.fx.demandR || 0, C: st.fx.demandC || 0, I: st.fx.demandI || 0 },
      economy: { income: st.books.income.map(([value, why]) => ({ value, why })), expense: st.books.expense.map(([value, why]) => ({ value, why })) }, approval: { fx: st.fx.approval || 0, worries: this.worries() } };
  }
  describe(b) { return this.detail.describe(b); }
  /** Florins a year for an ordinary home in this building. */
  homeRent(b) { return rentFor(this.game.world.value[b.y * this.n + b.x], tightness(this)) * (.86 + .07 * (b.level || 1)); }
  citizen(id) { return this.detail.citizen(id); }
  roadDetail(x, y) { return this.detail.road(x, y); }

  // --- small services for the modules ------------------------------------------------------------
  roll() { const r = new SimRng(this.mem.rng), v = r.next(); this.mem.rng = r.s; return v; }
  push(key, value, why) { if (Math.abs(value) < 1e-5) return; this.bag[key] = (this.bag[key] || 0) + value; this.why.push({ key, value: Math.round(value * 1e4) / 1e4, why }); }
  book(side, value, why) { if (value > .5) this.sums[side].push([Math.round(value * 10) / 10, why]); }
  /** Something the player should notice: event, notice and page of the news. `rest` = days before the same kind may return. */
  tell(kind, e, rest = 360) {
    const s = this.state, last = this.mem.last[kind]; if (this.calm || (last !== undefined && s.totalDays - last < rest)) return false;
    this.mem.last[kind] = s.totalDays; this.game.emit('modern', { kind, ...e }); this.game.news?.({ headline: e.title, body: e.text, tone: e.tone || 'neutral', x: e.x, y: e.y }); return true;
  }
  once(mark, kind, e) { if (this.mem.marks[mark]) return; this.mem.marks[mark] = 1; this.tell(kind, e, 0); }

  // --- time --------------------------------------------------------------------------------------
  daily() { heatDay(this); digitalDay(this); }
  /** The whole month, cut in slices. calm: nobody is told, and habits are taken as already settled (first day of a town). */
  *month(calm = false) {
    this.calm = calm; this.bag = {}; this.why = []; this.sums = { income: [], expense: [] };
    yield* this.paint(); yield; yield* this.survey(); yield;
    this.links = this.sim.linkCount || 0; this.mem.income = homeIncome(this);
    digitalMonth(this, calm); mobilityMonth(this, calm); yield; societyMonth(this, calm); yield; heatMonth(this); this.energyMonth(calm); yield; carbonMonth(this); this.publish(); this.stories(); this.calm = false;
  }
  settle() { this.drain(this.month(true)); }
  drain(gen) { while (!gen.next().done); }

  *paint() {
    const { world, state } = this.game, { fields: F, n, f, tmp } = this, A = this.game.sim?.area || { x0: world.x0, y0: world.y0, x1: world.x1, y1: world.y1 };
    for (const k of ['charge', 'fibre', 'mobile']) wipe(F[k], n, A); wipe(f, n, A); yield; let k = 0;
    for (const b of world.buildings.values()) {
      const d = defOf(b.type); if (!d || b.abandoned) continue;
      if (d.modern && (b.powered || d.power >= 0)) { if (b.type === 'm_exchange') spot(F.fibre, n, b, d.reach, A); else if (b.type === 'm_mast') spot(F.mobile, n, b, d.reach, A); else if (b.type === 'm_charge') spot(F.charge, n, b, d.reach, A); yield; }
      else if (d.grow === 'RL' && state.year >= 2008) { for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) if (F.charge[y * n + x] < 130) F.charge[y * n + x] = 130; }  // a socket in the yard
      if (d.cat === 'leisure' || d.cat === 'honour') for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) f[y * n + x] = 190;
      if ((++k & 255) === 0) yield;
    }
    for (let y = A.y0; y < A.y1; y++) { for (let i = y * n + A.x0, to = y * n + A.x1; i < to; i++) { if (world.water[i]) f[i] = 230; else if (world.trees[i]) f[i] = Math.max(f[i], 120 + 40 * Math.min(3, world.trees[i])); } if ((y & 15) === 15) yield; }
    yield* blur(f, tmp, n, 2, A);
    const tight = tightness(this), paved = state.ordinances.viali_ombra ? 18 : 34;
    for (let y = A.y0; y < A.y1; y++) { for (let i = y * n + A.x0, to = y * n + A.x1; i < to; i++) {
      if (world.water[i] === WATER.SEA) { F.heat[i] = 0; F.rent[i] = 0; } else {
        F.heat[i] = clamp(58 + world.density[i] * .62 + (world.net[i] & (NET.ROAD | NET.HIGHWAY) ? paved : 0) + world.traffic[i] * .1 - f[i] * .42, 0, 255);
        F.rent[i] = world.bld[i] || world.zone[i] ? clamp(rentFor(world.value[i], tight) * 100, 0, 255) : 0;
      }
    } if ((y & 15) === 15) yield; }
  }

  *survey() {
    const { sim, n, fields: F } = this, { world, state } = this.game, S = freshSurvey(), cover = { charge: 0, fibre: 0, mobile: 0 }, near = { m_mobility: [], m_locker: [], m_heat: [], data: [] };
    let homes = 0, flats = 0, yards = 0, office = 0, jobs = 0, k = 0, shade = 0, heat = 0, value = 0, bank = 0; const plants = {}; let wind = 0, sun = 0; const season = SEASON[state.weather.season];
    for (const b of world.buildings.values()) if (b.type[1] === '_' && b.type[0] === 'm' && !b.abandoned && b.powered) { if (near[b.type]) near[b.type].push(b); else if (TRAITS[b.type]?.compute) near.data.push(b); }
    const far = (list, b, r) => { for (const q of list) if (Math.hypot(q.x + q.w / 2 - b.x - b.w / 2, q.y + q.h / 2 - b.y - b.h / 2) <= r) return false; return true; };
    const served = { m_mobility: 0, m_locker: 0, m_heat: 0 }; this.raw = false;
    for (const b of world.buildings.values()) {
      const d = defOf(b.type); if (!d || b.abandoned) continue; const i = b.y * n + b.x, ppl = b.people || 0;
      this.raw = true; const mw = d.power < 0 ? powerNeed(sim, b, d) : 0, w = d.water < 0 ? waterNeed(sim, b, d) : 0; let out = 0;
      if (d.power > 0 && isPlant(d)) { const a = d.life ? sim.ageYears(b) / d.life : 0; out = typicalOutput(b, d, season, (a > .75 ? 1 - .35 * clamp01((a - .75) / .25) : 1) * (b.legacy || 1)); }
      this.raw = false; S.water += w;
      if (d.g) {
        S.need[d.sector] += mw; S.roof[d.sector] += roofOf(d.grow, b.level || 1) * d.w * d.h; const c = d.sector === 'R' ? 0 : capacityOf(b, d); jobs += c; if (d.grow === 'CH') office += c * .85; else if (d.grow === 'CL') office += c * .12;
      } else { jobs += d.jobs || 0; if (d.cat === 'service') office += (d.jobs || 0) * .3; if (TRAITS[b.type]?.compute) S.need.flat += mw; else if (b.type !== 'm_hydrogen') S.need.S += mw * (b.type === 'm_capture' ? .3 : b.type === 'm_heat' && this.mem.reuse.includes(b.id) ? .5 : 1); }
      if (d.sector === 'R' || d.housing) {
        homes += ppl; if (F.charge[i] >= COVERED) cover.charge += ppl; if (F.fibre[i] >= COVERED) cover.fibre += ppl; if (F.mobile[i] >= COVERED) cover.mobile += ppl; if (d.grow === 'RL') yards += ppl; else flats += ppl;
        heat += F.heat[i] * ppl; value += world.value[i] * ppl; shade += clamp01((140 - F.heat[i]) / 90) * ppl;
        if (near.m_mobility.length && !far(near.m_mobility, b, 7)) served.m_mobility += ppl; if (near.m_locker.length && !far(near.m_locker, b, 8)) served.m_locker += ppl; if (near.m_heat.length && !far(near.m_heat, b, 13)) served.m_heat += ppl;
      }
      const on = b.powered || d.power >= 0;
      if (b.type === 'pp_wind' || b.type === 'pp_offshore') wind += out; else if (b.type === 'pp_solar') sun += out; else if (b.type === 'm_battery') { S.power++; bank += d.power * (b.legacy || 1) * wearOf(sim, b, d); } else if (out) plants[b.type] = (plants[b.type] || 0) + out;
      if (b.type === 't_bus' && on) S.buses++; if (d.modern && on) this.count(S, b, d, F);
      if ((++k & 127) === 0) yield;
    }
    yield; let trees = 0; const A = sim.area; for (let y = A.y0; y < A.y1; y++) { for (let i = y * n + A.x0, to = y * n + A.x1; i < to; i++) { trees += Math.min(3, world.trees[i]); } if ((y & 15) === 15) yield; }
    const pop = Math.max(1, homes), st = this.st; S.trees = trees; S.dock = sim.portPower || 0; S.heat = homes ? heat / pop : 90; S.value = homes ? value / pop : 90; S.shade = homes ? shade / pop : 0; S.yards = homes ? yards / pop : 0;
    S.control = clamp01(S.controls * TRAITS.m_control.people / Math.max(TRAITS.m_control.people, homes)); S.sharedCover = served.m_mobility / pop; S.lockerCover = served.m_locker / pop;
    // a plaza serves so many cars and no more; a yard serves its own
    const evs = Math.max(1, (st.cars.electric || 0) * flats / pop), room = clamp01(S.plazas * TRAITS.m_charge.cars / evs), fromFlats = Math.max(0, cover.charge - yards);
    st.chargeCover = homes ? clamp01((Math.min(yards, cover.charge) + fromFlats * room) / pop) : 0; st.fibreCover = homes ? cover.fibre / pop : 0; st.mobileCover = homes ? cover.mobile / pop : 0;
    st.warmed = homes ? Math.min(served.m_heat, near.m_heat.length * TRAITS.m_heat.people) / pop : 0;
    this.mem.reuse = near.m_heat.filter(b => !far(near.data, b, 13)).map(b => b.id); this.mem.office = jobs ? clamp01(office / jobs) : 0;
    this.plants = plants; this.wind = wind; this.sun = sun; this.mem.sun = Math.round(sun); S.bankMW = bank; for (const r of ['R', 'C', 'I']) for (const q of ['need', 'roof']) S[q][r] = Math.round(S[q][r] * 1000) / 1000; this.mem.survey = S;
  }
  count(S, b, d, F) {
    const i = b.y * this.n + b.x, t = TRAITS[b.type]; switch (b.type) {
      case 'm_ebus': S.ebuses++; break; case 'm_charge': S.plazas++; break; case 'm_locker': S.lockers++; break; case 'm_logistics': S.hubs++; break; case 'm_droneport': S.droneports++; break; case 'm_shore': S.shores++; break;
      case 'm_startup': S.startups++; break; case 'm_vertical': S.farms++; break; case 'm_control': S.controls++; break; case 'm_capture': S.capture++; break; case 'm_hydrogen': S.hydrogen++; break;
      case 'm_datacenter': case 'm_datasea': { S.compute += t.compute * (F.fibre[i] >= COVERED ? 1 : .15) * (d.water < 0 && !b.watered ? .45 : 1); S.dataAt = { x: b.x, y: b.y }; if (d.water < 0) S.dataWater += -d.water; break; }
    }
  }

  energyMonth(calm) {
    const { st, S, state: s, sim } = this, law = s.ordinances, y = s.year + s.month / 12, season = SEASON[s.weather.season], g = st.grid, pop = s.population;
    const hp = clamp01(heatPumpWish(y) * (law.addio_caldaie ? 1.45 : 1)), sol = clamp01(roofWish(y) * (law.tetti_lucenti ? 1.7 : 1)); st.heatPumps = calm ? hp : Math.max(st.heatPumps - .001, share(st.heatPumps, hp, 9)); st.roofSolar = calm ? sol : Math.max(st.roofSolar - .001, share(st.roofSolar, sol, 7));
    const roofs = S.roof.R + S.roof.C + S.roof.I, mw = v => v * MW_PER_MWH, imports = sim.dealFlow ? sim.dealFlow('power', 'buy').reduce((a, v) => a + v, 0) : 0;
    this.mem.cooled = curve([[1965, .1], [2000, .5], [2030, .85]], y) * (1 - .5 * st.warmed);
    const input = { need: S.need, extra: { ev: mw(this.evMWh || 0), heat: mw(pop * .55 * st.heatPumps * (1 - st.warmed)) * season.heat, roof: mw(roofs * st.roofSolar) * season.roof }, roofR: roofs ? S.roof.R / roofs : 1, roofC: roofs ? S.roof.C / roofs : 0, roofI: roofs ? S.roof.I / roofs : 0, smart: st.smart, wind: this.wind, sun: this.sun, plants: Object.entries(this.plants), imports, bank: { mw: S.bankMW, mwh: S.bankMW * TRAITS.m_battery.hours }, flex: S.hydrogen * TRAITS.m_hydrogen.flexMW, year: y };
    const r = dayBalance(input), t = r.typical, r1 = v => Math.round(v * 10) / 10; this.day = r; this.dayInput = input;
    const fossil = t.co2 / Math.max(1, t.total);
    Object.assign(g, { hours: hourRows(t), badHours: hourRows(r.bad), badPeak: r.bad.peak, stored: r1(t.stored), capacity: r1(input.bank.mwh), peakHour: r.peakHour, short: r1(Math.max(...t.short)), shortHours: t.short.filter(v => v > .05).length, badShort: r1(Math.max(...r.bad.short)), curtailed: r1(t.curtailed), flexed: r1(t.flexed), co2: Math.round(t.co2 * 10) / 10, clean: Math.round(clamp01(1 - fossil / .92) * 1000) / 1000 });
    for (const k of ['R', 'C', 'I', 'S']) g.load[k] = Math.round(r.load[k] * 1e4) / 1e4; for (const k of ['sun', 'wind', 'battery', 'calm']) g.out[k] = Math.round(r.out[k] * 1e4) / 1e4;
    if (st.roofSolar > .02) this.push('demandR', .03 * st.roofSolar, 'Bollette leggere sotto i pannelli');
    // hydrogen drinks what would be thrown away and a few hours of night power
    if (S.hydrogen) { const made = t.flexed + (g.short > 0 ? 0 : Math.min(S.hydrogen * 30 * 6, (r.steady + r.firm) * .1)); g.hydrogen = Math.round(made); this.book('income', made * .16, 'Idrogeno venduto'); }
    if (law.conto_carbonio && y >= 2026) this.push('demandI', -.01 * clamp01(st.carbon.perHead / 4), 'Conto del carbonio alle officine');
  }

  publish() {
    const { st, mem, state: s } = this; for (const k in LIMIT) { const v = (this.bag[k] || 0) * mem.ease; st.fx[k] = Math.round(clamp(v, ...LIMIT[k]) * 1e5) / 1e5; }
    st.reasons = this.why.slice(0, 60); st.books = this.sums; mem.months++; if (mem.ease < 1 && !this.calm) mem.ease = Math.min(1, mem.ease + 1 / EASE_MONTHS);
    if (mem.ease < 1) st.books.expense = st.books.expense.map(([v, w]) => [Math.round(v * mem.ease * 10) / 10, w]);
    const H = st.history; if (!this.calm && H.year.at(-1) !== s.year) { const g = st.grid, row = { year: s.year, ev: st.evShare, solar: st.roofSolar, carbon: st.carbon.perHead, target: st.carbon.target, burden: st.housing.burden, remote: st.remote, fibre: st.fibreCover, peak: Math.max(...g.hours.map(h => h.demand)) }; for (const k of HISTORY) { H[k].push(Math.round(row[k] * 1000) / 1000); if (H[k].length > 400) H[k].shift(); } }
  }
  stories() {
    if (this.calm) return; const { st, state: s, S } = this, g = st.grid, y = s.year, pct = v => Math.round(v * 100); if (s.population < 500) return;
    for (const [m, title, text] of [[.1, 'Un\'auto su dieci ha la spina', 'Il benzinaio ha messo due sedie e una macchina del caffè.'], [.5, 'Più spine che pompe', 'Metà delle auto è elettrica. Le vie sono più silenziose, la sera la rete lavora di più.'], [.9, 'L\'ultimo pieno', 'Nove auto su dieci sono elettriche: i meccanici imparano a leggere i diagrammi.']]) if (st.evShare >= m) this.once('ev' + pct(m), 'ev', { title, text: `${text} ${st.chargeCover < .5 ? 'Chi abita nei palazzi però non sa dove ricaricare.' : ''}`.trim(), value: m, tone: 'good' });
    if (g.short > Math.max(4, s.power.demand * .02)) this.tell('gridPeak', { title: `Alle ${g.peakHour} la corrente non basta`, text: `Nell'ora più tirata mancano ${fmt(g.short)} MW. ${g.capacity ? 'Le batterie non bastano' : g.curtailed > g.short && BUILDINGS.m_battery?.year <= y ? 'Un parco di accumulatori' : 'Serve'} ${g.capacity ? 'a coprirla: servono altre centrali o ricariche spostate a notte.' : g.curtailed > g.short && BUILDINGS.m_battery?.year <= y ? 'sposterebbe a sera la corrente del giorno.' : 'una centrale che lavori anche col buio e senza vento.'}`, tone: 'bad', value: g.short }, 540);
    else if (g.curtailed > 60 && g.curtailed > s.power.demand * .6) this.tell('curtailed', { title: 'Sole e vento buttati', text: `Nelle ore piene si sprecano ${fmt(g.curtailed)} MWh al giorno: accumulatori o un'officina dell'idrogeno saprebbero che farne.`, tone: 'neutral', value: g.curtailed }, 1440);
    if (st.housing.burden > .43 && s.population > 2500) this.tell('rent', { title: 'L\'affitto si mangia lo stipendio', text: `Una casa costa ${dec(st.housing.rent.toFixed(2))} fiorini l'anno, ${elide(pct(st.housing.burden))}% del reddito di una famiglia. ${st.housing.shortLets > .08 ? 'Molti alloggi ospitano turisti a notte.' : 'Mancano case: zone nuove e case del comune abbassano i prezzi.'}`, tone: 'bad', value: st.housing.burden }, 1080);
    if (st.remote > .15) this.once('remote', 'remote', { title: 'La cucina è un ufficio', text: `Un impiegato su ${Math.max(2, Math.round(1 / st.remote))} lavora da casa: meno code al mattino, meno caffè venduti in centro.`, tone: 'neutral' });
    if (s.population > 3000 && y >= 2003 && st.fibreCover < .1) this.tell('noFibre', { title: 'Navighiamo a remi', text: 'Senza una centrale della fibra le imprese guardano altrove e nessuno lavora da casa.', tone: 'bad' }, 1800);
    if (st.digital.away > 4 && st.digital.away > st.digital.load * .5) this.tell('computeShort', { title: 'I nostri dati abitano altrove', text: `Affittiamo ${fmt(st.digital.away)} MW di macchine lontane. Una sala dati qui porterebbe affitti, ma anche un gran consumo di corrente e d'acqua.`, tone: 'neutral' }, 2520);
    if (y >= 2025 && s.population > 2500) { if (st.carbon.met) this.once('carbon', 'carbon', { title: 'Sotto il tetto delle emissioni', text: `${dec(st.carbon.perHead)} tonnellate a testa: la regione versa un premio al comune.`, tone: 'good' }); else if (st.carbon.perHead > st.carbon.target * 1.6) this.tell('carbonHigh', { title: 'Quote da comprare', text: `${dec(st.carbon.perHead)} tonnellate a testa contro ${dec(st.carbon.target)} richieste. Pesa soprattutto ${HEAVY[heaviest(st.carbon.parts)]}.`, tone: 'bad' }, 1800); }
    if (S.compute === 0 && this.mem.marks.data) delete this.mem.marks.data; else if (S.compute > 0) this.once('data', 'datacenter', { title: 'Si accendono le macchine', text: 'La sala dati comincia a lavorare: affitti alti, pochi addetti e un ronzio continuo.', tone: 'good', ...(S.dataAt || {}) });
  }

  // --- words for the player ----------------------------------------------------------------------
  /** Facts, causes and what to do about them, in Italian: one row for each theme. act: a tool, an ordinance or a map to open. */
  report() {
    const { st, state: s, S } = this, g = st.grid, D = st.digital, H = st.housing, C = st.carbon, A = evAppeal(this), p = v => `${Math.round(v * 100)}%`, y = s.year, rows = [];
    const row = (id, group, title, value, tone, text, act) => rows.push({ id, group, title, value, tone, text, act: doable(act) });
    const doable = a => Array.isArray(a) ? a.map(doable).find(Boolean) ?? null : !a ? null : a.building ? BUILDINGS[a.building]?.year <= y ? { ...a, tool: 'b_' + a.building } : null : s.ordinances[a.ordinance] || !(ORDINANCES.find(o => o.id === a.ordinance)?.year <= y) ? null : a;
    if (y >= 2008) row('ev', 'Strade', 'Auto elettriche', p(st.evShare), st.evShare > .5 ? 'good' : 'neutral', `Tra le auto nuove sono ${elide(Math.round(A.sales * 100))}%. ${st.chargeCover < .5 ? `Le frena la ricarica: ${p(1 - st.chargeCover)} dei residenti non ha una presa vicina.` : A.purse < .85 ? 'Le frena il prezzo: i redditi sono bassi.' : 'Prezzo e ricarica non sono un ostacolo.'} ${st.smart < .5 && st.evShare > .15 ? 'Si caricano quasi tutte alle sette di sera, quando la rete è più tirata.' : ''}`.trim(), st.chargeCover < .5 ? { building: 'm_charge' } : st.smart < .5 && st.evShare > .15 ? { ordinance: 'ricarica_notte' } : { ordinance: 'bonus_spina' });
    if (st.parcels.perDay) row('parcels', 'Strade', 'Pacchi al giorno', fmt(st.parcels.perDay), 'neutral', `${fmt(st.parcels.vans)} ${st.parcels.vans === 1 ? 'furgone' : 'furgoni'} in giro, ${p(st.parcels.lockers)} dei pacchi finisce negli armadi. Ogni fermata in doppia fila rallenta la via.`, { building: 'm_locker' });
    if (y >= 2005) row('buses', 'Strade', 'Bus elettrici', p(st.ebusShare), 'neutral', !S.buses && !S.ebuses ? 'In città non c\'è ancora una rimessa.' : S.ebuses && st.ebusShare > .95 ? 'Si caricano di notte nella loro rimessa e tolgono fumo dalle vie strette.' : S.ebuses ? `Si caricano di notte nella loro rimessa. ${S.buses ? `Gli altri escono ancora da ${S.buses === 1 ? 'una rimessa' : `${S.buses} rimesse`} a gasolio.` : 'Gli ultimi a gasolio vanno in pensione in un paio d\'anni.'}` : st.ebusShare > .95 ? 'I vecchi mezzi a gasolio non si fabbricano più: la rimessa li ha cambiati tutti.' : st.ebusShare >= .01 ? 'Quelli a gasolio si cambiano da soli, ma piano, man mano che invecchiano. Una rimessa elettrica fa prima.' : 'Senza una rimessa elettrica gli autobus restano a gasolio.', { building: 'm_ebus' });
    row('grid', 'Energia', 'Ora più tirata', `ore ${g.peakHour}`, g.short > 1 ? 'bad' : 'good', g.short > 1 ? `Mancano ${fmt(g.short)} MW per ${g.shortHours} ore. ${this.mem.sun > g.capacity ? 'Il sole è già basso quando tutti accendono la cucina.' : 'Le centrali non reggono il picco.'}` : g.badShort > 1 ? `Un giorno normale è coperto. Senza vento e sotto le nuvole mancherebbero ${fmt(g.badShort)} MW.` : 'Anche in un giorno senza vento né sole la corrente basta.', g.short > 1 ? (g.curtailed > g.short ? [{ building: 'm_battery' }, ...STEADY] : STEADY) : g.badShort > 1 ? STEADY : null);
    if (g.capacity) row('bank', 'Energia', 'Accumulatori', `${fmt(g.stored)} di ${fmt(g.capacity)} MWh`, 'neutral', `Coprono ${p(g.out.battery)} della loro potenza all'ora di punta. ${g.stored < g.capacity * .5 && g.short > 1 ? 'Non si riempiono: di giorno non avanza abbastanza corrente.' : ''}`.trim());
    if (g.curtailed > 1) row('curtailed', 'Energia', 'Corrente sprecata', `${fmt(g.curtailed)} MWh al giorno`, g.curtailed > 100 ? 'bad' : 'neutral', 'A mezzogiorno sole e vento danno più di quanto si usi.', { building: y >= 2032 ? 'm_hydrogen' : 'm_battery' });
    if (y >= 2005) row('roofs', 'Energia', 'Tetti con pannelli', p(st.roofSolar), 'neutral', `Producono di giorno, niente all'ora di cena. ${p(st.heatPumps)} delle case si scalda con pompe di calore e d'inverno chiede più corrente.`, { ordinance: 'tetti_lucenti' });
    if (y >= 1999) row('fibre', 'Rete', 'Case con la fibra', p(st.fibreCover), st.fibreCover > .7 ? 'good' : st.network > .3 ? 'bad' : 'neutral', `${p(st.remote)} del lavoro d'ufficio si fa da casa e ${p(st.online)} degli acquisti passa dallo schermo.`, { building: 'm_exchange' });
    if (y >= 1990) row('mobile', 'Rete', 'Copertura mobile', p(st.mobileCover), st.mobileCover > .7 ? 'good' : 'neutral', 'Ogni antenna arriva a mezzo chilometro.', { building: 'm_mast' });
    if (D.load > .5) row('data', 'Rete', 'Calcolo', `${dec(D.load)} MW richiesti, ${dec(D.capacity)} in città`, D.outage ? 'bad' : 'neutral', D.outage ? `Rete ferma ancora per ${D.outage} giorni.` : `${D.attackRisk >= .0005 ? `Rischio di intrusioni: ${dec(Math.round(D.attackRisk * 12000) / 10)}% l'anno. ` : ''}${D.away > 0 ? 'Il resto si affitta lontano.' : D.used > D.load ? 'Il surplus si affitta alla regione.' : 'Le macchine in città bastano.'}`.trim(), s.ordinances.scudo_rete ? { building: 'm_control' } : { ordinance: 'scudo_rete' });
    row('rent', 'Casa', 'Affitto', burdenWords(H.burden), H.burden > .36 ? 'bad' : 'neutral', `${dec(H.rent.toFixed(2))} fiorini l'anno per una casa media. ${H.shortLets > .05 ? `${p(H.shortLets)} degli alloggi va ai turisti a notte.` : s.demand.R > .5 ? 'Molti cercano casa e pochi la trovano.' : ''}`.trim(), H.shortLets > .05 ? { ordinance: 'chiavi_residenti' } : { ordinance: 'case_comune' });
    row('old', 'Casa', 'Oltre i sessantacinque', p(st.elderly), 'neutral', st.care > .4 ? 'Molti sono seguiti a distanza.' : 'Hanno più bisogno di cure e temono il caldo.', { ordinance: 'nonni_vicini' });
    if (y >= 1998) row('carbon', 'Clima', 'Carbonio a testa', `${dec(C.perHead)} t su ${dec(C.target)}`, C.met ? 'good' : 'bad', `Pesa soprattutto ${HEAVY[heaviest(C.parts)]}.${y >= 2025 ? C.met ? ' La regione premia il comune.' : ' Le quote mancanti si comprano.' : ''}`, C.met ? null : CURE[heaviest(C.parts)]);
    row('heat', 'Clima', 'Riparo dal caldo', p(shelter(this)), st.heatwave > .4 ? 'bad' : 'neutral', st.heatwave > .2 ? 'È in corso un\'ondata di caldo: gli anziani rischiano, i condizionatori corrono.' : 'Alberi e parchi tra le case rinfrescano le vie.', { ordinance: 'viali_ombra' });
    return rows;
  }

  // --- persistence -------------------------------------------------------------------------------
  /** Everything that matters lives in state.modern, which is saved with the town: the maps are drawn again from it. */
  serialize() { return { v: 1 }; }
  /** Call it once the rest of the simulation is back on its feet. A town saved before all this gets its cars, panels and cables here. */
  restore() { this.drain(this.restoreSteps()); }
  *restoreSteps() {
    if (this.mem.months) yield* this.paint(); else yield* this.month(true);
    const g = this.st.grid; if (!this.day && g.badHours.some(q => q.demand)) this.day = { bad: dayOfRows(g.badHours, g.badPeak) }; return this;
  }
}
/** Plants that give the same at midnight and in a dead calm, best first. */
const STEADY = [{ building: 'pp_smr' }, { building: 'pp_geo' }, { building: 'pp_gas' }, { building: 'pp_coal' }];
export const HEAVY = { power: 'la corrente delle centrali a fiamma', cars: 'il traffico', heating: 'il riscaldamento', works: 'le officine', waste: 'i rifiuti' };
const CURE = { power: { building: 'pp_offshore' }, cars: { ordinance: 'bonus_spina' }, heating: { ordinance: 'addio_caldaie' }, works: { ordinance: 'conto_carbonio' }, waste: { building: 'g_recycle' } };
export const heaviest = parts => Object.keys(HEAVY).reduce((a, k) => ((parts[k] || 0) > (parts[a] || 0) ? k : a), 'power');
const wearOf = (sim, b, d) => { const a = sim.ageYears(b) / d.life; return a > .75 ? 1 - .35 * clamp01((a - .75) / .25) : 1; };
function spot(f, n, b, r, A) {
  const cx = b.x + (b.w - 1) / 2, cy = b.y + (b.h - 1) / 2;
  for (let y = Math.max(A.y0, Math.ceil(cy - r)); y <= Math.min(A.y1 - 1, cy + r); y++) for (let x = Math.max(A.x0, Math.ceil(cx - r)); x <= Math.min(A.x1 - 1, cx + r); x++) { const d = Math.hypot(x - cx, y - cy); if (d > r) continue; const v = Math.round(255 * Math.min(1, .3 + 1.3 * (1 - d / (r + 1)))), i = y * n + x; if (f[i] < v) f[i] = v; }
}
export { MODERN_IDS, MODERN_ORDINANCES, TRAITS, startOutage, carbonTarget };

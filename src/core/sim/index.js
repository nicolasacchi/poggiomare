// The simulation engine. Owns the calendar and spreads every heavy job over many short slices.
import { DAYS_PER_MONTH, MONTHS_PER_YEAR, INDUSTRY_SECTORS, ZONE_SECTOR, WATER, NET, MAX_TAX } from '../constants.js';
import { BUILDINGS } from '../catalog.js';
import { findLinks } from './links.js';
import { findRoadAccess } from '../networks.js';
import { Newspaper, disasterName } from '../newspaper.js';
import { councilReport } from '../advisors.js';
import { createInitialState, DEPTS, DEPT_NAMES, SECTOR_NAMES, HISTORY_KEYS } from './state.js';
import { SimRng, hashSeed, nowMs, clamp, clamp01, curve, elide, florins, inTurns, wipe } from './util.js';
import { defOf, capacityOf, ordinanceFx, isPlant } from './shared.js';
import { powerTask, agePlants, plantOutput } from './power.js';
import { waterTask, pumpOutput } from './water.js';
import { wasteTask } from './waste.js';
import { Traffic } from './traffic.js';
import { coverageTask, pollutionTask, valueTask, crimeTask, densityTask } from './fields.js';
import { updateMarkets } from './industry.js';
import { populationMonth, eraLife, eraEq } from './population.js';
import { demandTask } from './demand.js';
import { SpecialZones } from './special.js';
import { Growth, WHY_TEXT } from './growth.js';
import * as eco from './economy.js';
import { pollMonth } from './approval.js';
import { offersMonth, answerOffer, offerRescue } from './offers.js';
import { milestonesMonth, techYear } from './milestones.js';
import { Honours, seaTask } from './honours.js';
import { Works } from './works.js';
import { weatherDay } from './weather.js';
import { Modern } from '../modern/index.js';
import * as life from '../life/index.js';
import { opening } from '../life/legality.js'; // vita H

export { createInitialState };
const MARGIN = 24;                 // tiles worked on around a town in a wide land: more than any fume or station carries with force
const CITY_SIZE = 700;            // buildings
export const HISTORY_MAX = 1200; // months kept at full detail (a century)

export class Sim {
  constructor(game) { this.game = game; this.alloc(); }
  get state() { return this.game.state; }
  get world() { return this.game.world; }

  alloc() {
    const n = this.n = this.game.world.size, N = n * n; this.settle(); for (const k of ['f1', 'f2', 'f3', 'f4', 'tmp', 'queue', 'mark', 'grid', 'mains', 'traffic', 'special', 'modern', 'wayMark', 'wayQueue']) this[k] = undefined; // the old ones go before the new ones come
    for (const k of ['f1', 'f2', 'f3', 'f4', 'tmp']) this[k] = new Float32Array(N);
    this.queue = new Int32Array(N); this.mark = new Uint8Array(N);
    const grid = () => ({ ready: false, nc: 0, start: [], from: [], comp: new Int32Array(N), q: new Int32Array(N), cond: new Uint8Array(N) });
    this.grid = grid(); this.mains = grid();                         // cached wiring and plumbing, see power.js and water.js
    this.pSeeds = []; for (const k of 'ABCDEFG') this['c' + k] = [];
    this.tmpList = []; this.tmpIds = []; this.appeal = new Float64Array(INDUSTRY_SECTORS.length); this.sectorSize = {};
    this.rng = new SimRng(hashSeed((this.state?.seed ?? 1) + ':simulazione'));
    this.fx = {}; this.eff = Object.fromEntries(DEPTS.map(d => [d, 1]));
    this.services = { healthRatio: 0, schoolRatio: 0, collegeRatio: 0, healthCap: 0, schoolCap: 0, collegeCap: 0, prison: 0 };
    this.proj = { income: {}, expense: {} }; this.lastIncome = 0; this.lastExpense = 0;
    this.linkTile = { road: [-1, -1, -1, -1], rail: [-1, -1, -1, -1], wire: [-1, -1, -1, -1], pipe: [-1, -1, -1, -1] }; this.linkCount = 0;
    this.traffic = new Traffic(this); this.growth = new Growth(this); this.special = new SpecialZones(this); this.paper = new Newspaper(this); this.honours = new Honours(this); this.works = new Works(this); this.leisure = 0;
    this.know = new Float64Array(20); this.workShare = 0.5; this.waterEvery = 2; this.wasteRatio = 0; this.wasteEra = 1; this.automation = 1; this.pace = 0.24; this.eraEq = 60; this.localTrade = 0.45; this.quota = { R: 90, C: 25, I: 60 };
    this.cycles = {}; this.marketRef = {}; this.boosts = []; this.anger = {}; this.goodwill = 0; this.crimeWave = 0; this.lastOffer = {}; this.offerSeq = 0; this.editionNo = 0;
    this.flags = { popMark: 0 }; this.scars = 0; this.abandonRate = 0; this.cultureReach = 0; this.airPower = 0; this.portPower = 0; this.coastShare = 0; this.popGrowth = 0; this.oldPlants = 0; this.treatment = 0;
    this.freeLots = { R: 0, C: 0, I: 0 }; this.hasZones = false; this.blame = {}; this.flows = {}; this.count = { recovered: 0, collapsed: 0, abandoned: 0, improved: 0, merged: 0 };
    this.modern = new Modern(this.game);
    this.tasks = []; this.current = null; this.inDay = false; this.dirtyUtilities = true; this.utilWanted = false; this.utilJob = null; this.slices = { max: 0, last: 0 };
    this.offDisaster?.(); this.offDisaster = this.game.on?.('disaster', e => this.onDisaster(e));
  }
  dispose() { this.offDisaster?.(); }
  /**
   * Where the map-wide work is done. A land that never grew: all of it, as always. Afterwards the first land and the town with what surrounds it, in steps of 8 tiles,
   * so that costs follow what is built. It only widens. Whatever was worked out on the old rectangle is thrown away: networks, streets, search arrays.
   */
  settle() {
    const w = this.world, was = this.area; let a = { x0: w.x0, y0: w.y0, x1: w.x1, y1: w.y1 };
    if (w.grown) {
      const M = MARGIN, o = w.worked ?? { x0: w.ox, y0: w.oy, x1: w.ox + w.first, y1: w.oy + w.first }, dn = v => v & ~7, up = v => (v + 7) & ~7;
      const around = t => (t ? { x0: Math.min(o.x0, Math.max(w.x0, dn(t.x0 - M))), y0: Math.min(o.y0, Math.max(w.y0, dn(t.y0 - M))), x1: Math.max(o.x1, Math.min(w.x1, up(t.x1 + M))), y1: Math.max(o.y1, Math.min(w.y1, up(t.y1 + M))) } : { ...o });
      a = around(w.town); if (!sameBox(a, o)) a = around(w.settled()); // the rectangle kept during play may still hold what has been pulled down since: a reload would not know of it
      w.worked = a;
    }
    this.area = a; this.lots = (a.x1 - a.x0) * (a.y1 - a.y0);
    if (!was || !this.grid || sameBox(a, was) && this.tiles === w.tiles) { this.tiles = w.tiles; return; }
    this.tiles = w.tiles; this.grid.ready = this.mains.ready = false; this.traffic.resize();
  }
  /** The land is about to change outside midnight: the job in hand is finished on the old one... */
  pause() { if (this.current) { this.drain(this.current); this.current = null; } }
  /** ...and a refresh that was under way starts again on the new. */
  rearrange() { this.settle(); if (this.utilJob) { this.utilJob = null; this.utilWanted = true; } }
  /** How many draws make the same rate on a wide land as `k` on the first one. */
  tries(k) { return this.world.grown ? Math.round(k * this.lots / this.world.first ** 2) : k; }
  /** The k-th tile of that area, for the draws of the simulation. */
  nth(k) { const A = this.area, w = A.x1 - A.x0; return (A.y0 + ((k / w) | 0)) * this.n + A.x0 + k % w; }

  // --- small services used by every subsystem ------------------------------------------------------
  report(type, data, tone) { return this.paper.event(type, data, tone); }
  deptName(d) { return DEPT_NAMES[d].toLowerCase(); }
  /** `builtDay` is the total day count at construction, `built` the calendar year, `wear` extra years of hard use. */
  ageYears(b) { return Math.max(0, (this.state.totalDays - (b.builtDay ?? 0)) / 360) + (b.wear || 0); }
  charge(line, v) { const { state } = this, y = state.budget.ytd.expense; y[line] = (y[line] || 0) + v; if (!state.sandbox) state.funds -= v; this.game.emit('funds', state.funds); }
  earn(line, v) { const { state } = this, y = state.budget.ytd.income; y[line] = (y[line] || 0) + v; if (!state.sandbox) state.funds += v; this.game.emit('funds', state.funds); }
  unlock(id) { const { state } = this; if (state.unlocked.includes(id)) return; state.unlocked.push(id); this.game.emit('unlock', { what: id, kind: 'building', name: BUILDINGS[id].name }); this.report('unlock', { name: BUILDINGS[id].name }, 'good'); }
  isHome(b) { const d = defOf(b.type); return !!d && (d.sector === 'R' || d.housing > 0); }
  /** The rule of the builder and of the traffic: a street within three tiles, and not one that passes overhead or below. */
  hasRoad(b) { return !!findRoadAccess(this.world, b.x, b.y, b.w, b.h, 3, NET.ROAD | NET.TRAM | NET.BIKE); }
  dealFlow(kind, dir) { const f = this.flows[kind + dir] || (this.flows[kind + dir] = [0, 0, 0, 0]); for (let s = 0; s < 4; s++) { f[s] = 0; const nb = this.state.neighbors[s]; if (nb) for (const d of nb.deals) if (d.kind === kind && d.dir === dir && !d.cut) f[s] += d.amount; } return f; }
  dealStatus(kind, dir, side, ok) { for (const d of this.state.neighbors[side].deals) if (d.kind === kind && d.dir === dir && !d.cut) d.ok = ok; }
  /** Fraction of earthquake damage avoided thanks to building rules (0..1). */
  quakeResistance() { return clamp01(-this.fx.quake || 0); }
  onDisaster(e) {
    const t = e?.d?.type; if (!t) return;
    // the disaster module already breaks the news: here it only enters the next edition of the paper
    if (e.phase === 'start') this.honours.struck(this.scars);
    if (e.phase === 'start') this.paper.event('disasterStart', { dis: disasterName(t), x: Math.round(e.d.x), y: Math.round(e.d.y) }, 'bad', true);
    else if (e.phase === 'end') this.paper.event('disasterEnd', { dis: disasterName(t) }, 'neutral', true);
    if (e.phase !== 'move') this.dirtyUtilities = true;
  }

  // --- lifecycle -----------------------------------------------------------------------------------
  onNewGame() {
    this.alloc(); this.scars = 0; const s = this.state;
    s.lifeExpectancy = eraLife(s.year); s.eq = eraEq(s.year) * 0.92; for (let a = 0; a < 20; a++) this.know[a] = a < 4 ? s.eq * a / 4 : s.eq;
    for (const t of INDUSTRY_SECTORS) s.industries[t].tax = s.taxes.industries[t];
    const w = this.world, { water } = w; let sea = 0; for (let y = w.y0; y < w.y1; y++) for (let i = y * w.size + w.x0, to = y * w.size + w.x1; i < to; i++) if (water[i] === WATER.SEA) sea++; this.coastShare = clamp01(sea / this.world.tiles * 2);
    this.monthlyFactors(); updateMarkets(this); this.recomputeUtilities();
    this.drain(this.traffic.begin()); this.drain(valueTask(this)); this.drain(valueTask(this)); this.drain(coverageTask(this)); this.drain(demandTask(this)); this.modern.settle(); this.drain(eco.projectTask(this)); eco.publishBudget(this); eco.rateCredit(this); this.census();
    for (const b of this.world.buildings.values()) if (defOf(b.type)?.g) { this.prime(); break; }
  }
  /** A town that did not grow under our eyes (scenarios, demo city): two quiet months, so that maps, traffic, demand and budget are those of a lived-in place. */
  prime() { this.drain(this.primeSteps()); }
  *primeSteps() {
    const s = this.state; this.recomputeUtilities(); this.monthlyFactors(true);
    for (let k = 0; k < 3; k++) {
      yield* this.traffic.begin(); for (let d = 0; d < 26; d++) yield* this.traffic.daily(); yield* this.traffic.freight(); yield* this.traffic.commit();
      for (const task of [densityTask, wasteTask, coverageTask, pollutionTask, valueTask, crimeTask, pollutionTask, valueTask, demandTask, demandTask]) yield* task(this);
    }
    populationMonth(this); for (let k = 0; k < 6; k++) pollMonth(this); this.flags.popMark = s.population; this.growth.refill(); yield* this.modern.month(true); this.monthlyFactors(true); this.refreshBudget(); eco.rateCredit(this); this.drain(this.census()); s.migration = 0;
    this.game.emit('fields', { kinds: ['power', 'water'] });
  }
  drain(gen) { while (!gen.next().done); }
  /** Immediate refresh after network edits: power, water, neighbour links and street access. */
  recomputeUtilities() { this.requestUtilities(); this.pumpUtilities(1e9); }
  /** Same refresh, spread over frames: ask once, then call pumpUtilities(budgetMs) each frame until it returns true. */
  requestUtilities() { this.utilWanted = true; }
  pumpUtilities(budgetMs = 4) {
    if (!this.utilWanted && !this.utilJob) return true;
    const limit = nowMs() + budgetMs;
    do {
      if (this.current) { if (this.current.next().done) this.current = null; }      // a half-finished daily task still owns the scratch buffers
      else if (this.utilWanted) { this.utilWanted = false; this.utilJob = this.refreshTask(); }   // asked again meanwhile: start over
      else if (this.utilJob.next().done) { this.utilJob = null; return true; }
    } while (nowMs() < limit);
    return false;
  }
  *refreshTask() {
    if (this.world.grown) this.settle();
    this.findLinks(); this.gatherFx(); yield;
    yield* powerTask(this); yield* waterTask(this, false); yield* this.traffic.graph(); this.dirtyUtilities = false; this.game.emit('fields', { kinds: ['power', 'water'] });
  }
  findLinks() {
    this.linkCount = findLinks(this);
  }
  /** Everything that pushes the city from outside its streets: laws, great works, modern times, the systems of "vita". Written again from nothing at every order to build, so with one of the systems on the wave of crimes is
   * here too, and the sum is the same whenever it is made in the month. Without them each line is where it always was. */
  gatherFx() { ordinanceFx(this.state, this.fx, this.world); if (life.running(this.state)) { this.fx.crime += this.crimeWave; life.effects(this, this.fx); } }
  monthlyFactors(preview = false) {
    const { state } = this;
    if (life.running(state)) { if (this.crimeWave && !preview) this.crimeWave = Math.max(0, this.crimeWave - 0.012); this.gatherFx(); }
    else { ordinanceFx(state, this.fx, this.world); if (this.crimeWave) { this.fx.crime += this.crimeWave; if (!preview) this.crimeWave = Math.max(0, this.crimeWave - 0.012); } }
    for (const d of DEPTS) this.eff[d] = state.strikes[d] > 0 ? 0.08 : eco.fundingEffect(state.funding[d] ?? 100);
    this.eraEq = eraEq(state.year); this.localTrade = 0.45 * (1 - clamp01((state.population - 1500) / 7000));   // small towns sell what they make at the market
    this.wasteEra = curve([[1900, 0.35], [1950, 0.6], [1985, 1], [2030, 0.95], [2150, 0.7]], state.year);
    this.automation = curve([[1900, 1], [1960, 0.97], [2000, 0.85], [2060, 0.72], [2150, 0.62]], state.year);
    life.factors(this);
  }

  // --- time ----------------------------------------------------------------------------------------
  /** Works for at most budgetMs. Returns true when a day has just been completed. */
  step(budgetMs = 6) {
    if (this.state.over) return true;
    const t0 = nowMs(), limit = t0 + budgetMs;
    if (!this.pumpUtilities(budgetMs)) { this.endSlice(t0); return false; }
    if (!this.inDay) this.beginDay();
    for (;;) {
      if (!this.current) { const t = this.tasks.shift(); if (!t) { this.inDay = false; this.endSlice(t0); return true; } const g = t(); this.current = g && typeof g.next === 'function' ? g : null; }
      else if (this.current.next().done) this.current = null;
      if (nowMs() >= limit) { if (!this.current && !this.tasks.length) { this.inDay = false; this.endSlice(t0); return true; } this.endSlice(t0); return false; }
    }
  }
  endSlice(t0) { const d = nowMs() - t0; this.slices.last = d; if (d > this.slices.max) this.slices.max = d; }
  runDays(n) { for (let k = 0; k < n; k++) while (!this.step(1e9)); }

  beginDay() {
    const s = this.state; this.inDay = true; this.game.horizon?.dawn(); if (this.world.grown) this.settle(); s.day++;
    let newMonth = false, newYear = false;
    if (s.day > DAYS_PER_MONTH) { s.day = 1; s.month++; newMonth = true; if (s.month >= MONTHS_PER_YEAR) { s.month = 0; s.year++; newYear = true; } }
    // a city takes turns: power one day, water and streets the next; a disaster, or a build order (game.js), refreshes them all at once
    const T = this.tasks, d = s.day, run = f => T.push(f), even = s.totalDays % this.waterEvery === 0, turns = this.world.buildings.size > CITY_SIZE; let struck = false;
    run(() => { weatherDay(this); this.modern.daily(); if (life.rain(this)) this.gatherFx(); if (this.dirtyUtilities) { this.dirtyUtilities = false; this.findLinks(); struck = true; } });
    if (newMonth) this.planMonth(newYear);
    run(() => struck || !turns || !even || s.totalDays <= (s.blackoutUntil || 0) ? powerTask(this) : null); if (even) run(() => waterTask(this));
    run(() => struck || !turns || even ? this.traffic.graph() : null); if (d >= 3 && d <= 28) run(() => this.traffic.daily());
    run(() => this.growth.tick(s.totalDays));
    const fields = { 4: coverageTask, 7: pollutionTask, 10: densityTask, 13: valueTask, 16: crimeTask, 19: wasteTask, 22: pollutionTask, 25: valueTask }[d];
    if (fields) { run(() => fields(this)); run(() => life.fieldTurns(this, FIELD_NAMES[d])); run(() => { this.game.emit('fields', { day: d }); }); }
    if (d === 2) run(() => this.traffic.begin());
    if (d === 5 || d === 15 || d === 25) run(() => this.special.grow());
    if (d === 6 || d === 18) run(() => this.traffic.freight());
    if (d === 11 || d === 21) run(() => demandTask(this));
    if (d === 29) run(() => { life.crowd(this.traffic, this); return this.traffic.commit(); });
    run(() => { this.game.disasters?.daily?.(); life.day(this); });
    run(() => { s.totalDays++; this.game.emit('day', { year: s.year, month: s.month, day: s.day, totalDays: s.totalDays }); });
  }
  planMonth(newYear) {
    const s = this.state, run = f => this.tasks.push(f);
    run(() => this.findLinks()); run(() => { this.monthlyFactors(); updateMarkets(this); });
    run(() => populationMonth(this)); run(() => demandTask(this)); run(() => this.growth.refill()); run(() => eco.projectTask(this));
    run(() => {
      // the month that just ended is paid before the books of the year are closed
      eco.closeMonth(this);
      if (newYear) { const B = s.budget; B.last = { income: round(B.ytd.income), expense: round(B.ytd.expense), year: s.year - 1 }; B.ytd = { income: {}, expense: {} }; }
      eco.publishBudget(this);
    });
    run(() => agePlants(this)); run(() => { eco.dealsMonth(this); this.works.month(); }); run(() => { eco.strikesMonth(this); eco.potholes(this); });
    run(() => this.census()); run(() => this.modern.month()); run(() => seaTask(this)); run(() => life.month(this, { newYear })); run(() => { if (life.running(s)) this.gatherFx(); });
    run(() => { pollMonth(this); life.polled(this); this.stories(); offersMonth(this); }); run(() => this.honours.month()); run(() => { milestonesMonth(this); this.keepHistory(); }); run(() => life.verdict(this, { newYear }));
    if (newYear) run(() => techYear(this));
    run(() => { if (s.population > 0 && s.month % 3 === 0) this.paper.edition(); });
    run(() => { this.game.emit('month', { year: s.year, month: s.month }); if (newYear) this.game.emit('year', { year: s.year, budget: s.budget }); });
  }
  // Free lots per sector, ageing plants, rubble: numbers advisors and the poll rely on.
  *census() {
    const { world, n } = this, F = { R: 0, C: 0, I: 0 }; let scars = 0, zones = false, old = 0;
    const A = this.area; for (let y = A.y0; y < A.y1; y++) { for (let i = y * n + A.x0, to = y * n + A.x1; i < to; i++) { const z = world.zone[i]; if (z) { zones = true; if (z < 7 && !world.bld[i] && !(world.net[i] & ~NET.WIRE)) F[ZONE_SECTOR[z]]++; } if (world.hazard[i]) scars++; } if ((y & 15) === 15) yield; }
    yield* inTurns(world.buildings.values(), 500, b => { const d = defOf(b.type); if (d && isPlant(d) && d.life && this.ageYears(b) > d.life * 0.9) old++; });
    Object.assign(this.freeLots, F); this.hasZones = zones; this.scars = scars; this.oldPlants = old;
    for (const k in this.blame) if ((this.blame[k] *= 0.8) < 0.3) delete this.blame[k];
  }
  stories() {
    const s = this.state, pop = s.population, top = Object.entries(this.blame).sort((a, b) => b[1] - a[1])[0];
    if (this.count.abandoned >= 4 && top) this.report('blight', { n: this.count.abandoned, cause: WHY_TEXT[top[0]] || 'mancano le condizioni' }, 'bad');
    this.count.abandoned = 0;
    if (pop > 100 && s.power.shortage > 0.06) this.report('blackout', { pct: elide(Math.round(s.power.shortage * 100)) }, 'bad');
    if (pop > 1000 && s.water.shortage > 0.25 && this.rng.chance(0.3)) this.report('thirst', { pct: elide(Math.round(s.water.shortage * 100)) }, 'bad');
    if (s.transport.congestion > 0.4 && this.rng.chance(0.25)) this.report('jam', { min: Math.round(s.transport.avgCommute) }, 'bad');
  }
  keepHistory() {
    const s = this.state, A = s.averages, v = { population: s.population, approval: s.approval, funds: Math.round(s.funds), income: Math.round(this.lastIncome), expense: Math.round(this.lastExpense), demandR: r2(s.demand.R), demandC: r2(s.demand.C), demandI: r2(s.demand.I), jobsC: s.jobs.C, jobsI: s.jobs.I, unemployment: r2(s.unemployment), pollution: r2(A.pollution), crime: r2(A.crime), value: r2(A.value), traffic: r2(s.transport.congestion * 100), power: Math.round(s.power.capacity), powerDemand: Math.round(s.power.demand), water: Math.round(s.water.supply), waste: Math.round(s.waste.produced), eq: r2(s.eq), health: r2(s.lifeExpectancy), transit: r2((s.transport.shares.bus + s.transport.shares.tram + s.transport.shares.rail + s.transport.shares.metro + s.transport.shares.ferry) * 100), tourism: s.tourism, cityValue: s.cityValue };
    for (const k of HISTORY_KEYS) { const h = s.history[k] || (s.history[k] = []); h.push(v[k]); if (h.length > HISTORY_MAX) h.shift(); }
  }

  // --- actions the game and the interface can delegate ----------------------------------------------
  takeLoan(a) { return eco.takeLoan(this, a); }
  repayLoan(i) { return eco.repayLoan(this, i); }
  offerRescue() { return offerRescue(this); }
  answerOffer(id, yes) { return answerOffer(this, id, yes); }
  dealQuote(side, kind, dir) { return eco.dealQuote(this, side, kind, dir); }
  signDeal(side, kind, dir) { return eco.signDeal(this, side, kind, dir); }
  cancelDeal(side, i) { return eco.cancelDeal(this, side, i); }
  setTax(key, pct) {
    const t = this.state.taxes, v = clamp(Math.round(+pct * 10) / 10 || 0, 0, MAX_TAX);
    if (key === 'R' || key === 'C' || key === 'I') { t[key] = v; if (key === 'I') for (const s of INDUSTRY_SECTORS) t.industries[s] = this.state.industries[s].tax = v; }
    else if (key in t.industries) { t.industries[key] = this.state.industries[key].tax = v; t.I = Math.round(INDUSTRY_SECTORS.reduce((a, s) => a + t.industries[s], 0) / INDUSTRY_SECTORS.length * 10) / 10; } else return { ok: false, error: 'Tassa sconosciuta.' };
    return this.refreshBudget();
  }
  setFunding(dept, pct) { if (!DEPTS.includes(dept)) return { ok: false, error: 'Settore sconosciuto.' }; this.state.funding[dept] = clamp(Math.round(+pct) || 0, 0, 120); this.policyChanged(); return { ok: true }; }
  setOrdinance(id, on) { if (!(id in this.state.ordinances)) return { ok: false, error: 'Ordinanza sconosciuta.' }; this.state.ordinances[id] = !!on; this.policyChanged(); return { ok: true }; }
  /** Recomputes the yearly projection at once, for the budget window. */
  refreshBudget() { this.drain(eco.projectTask(this)); this.lastIncome = total(this.proj.income); this.lastExpense = total(this.proj.expense); eco.publishBudget(this); return { ok: true }; }
  /** Called by Game after any tax, funding or ordinance change. */
  policyChanged() { if (this.game.decreed) { this.game.owed = true; return; } this.monthlyFactors(true); this.refreshBudget(); }
  council() { return councilReport(this.game); }

  /** Plain facts for the inspect window. rows: {label,value,tone}. */
  describe(x, y) {
    const { world, state } = this, rows = [], notes = [], i = world.idx(x, y), b = world.buildingAt(x, y), add = (label, value, tone) => rows.push({ label, value: String(value), tone });
    const word = (v, a) => a[Math.min(a.length - 1, (v / 256 * a.length) | 0)];
    if (b) {
      const d = defOf(b.type), cap = capacityOf(b, d);
      if (d.g) {
        add(d.sector === 'R' ? 'Residenti' : 'Lavoratori', `${b.people || 0} su ${cap}`); add('Livello', b.level); if (b.sector) add('Settore', SECTOR_NAMES[b.sector] || b.sector);
        if (b.score !== undefined) add('Qualità del posto', `${b.score}/100`, b.score > 55 ? 'good' : b.score < 25 ? 'bad' : undefined);
        if (b.commute !== undefined) add('Viaggio al lavoro', b.commute > 0.7 ? 'comodo' : b.commute > 0.4 ? 'accettabile' : b.commute > 0.15 ? 'lungo' : 'impossibile', b.commute < 0.25 ? 'bad' : b.commute > 0.7 ? 'good' : undefined);
        if (b.why) notes.push(`Problema: ${WHY_TEXT[b.why]}.`); if (b.abandoned) notes.push('Edificio abbandonato: tornerà in uso se il problema si risolve.');
      } else {
        if (isPlant(d)) { add('Produzione', `${Math.round(b.output ?? plantOutput(this, b, d))} MW su ${Math.round(d.power * (b.legacy || 1))}`); if (d.life) add('Età', `${Math.floor(this.ageYears(b))} anni su ${d.life}`, this.ageYears(b) > d.life * 0.9 ? 'bad' : undefined); }
        if (d.water > 0) add('Portata', `${Math.round(pumpOutput(this, b, d))} unità`); if (d.storage) add('Riserva', `${Math.round(b.stored || 0)} su ${d.storage}`);
        if (b.type === 'g_landfill') add('Riempimento', `${Math.round((b.fill || 0) * 100)}%`, b.fill > 0.9 ? 'bad' : undefined);
        if (d.housing) add('Residenti', `${b.people || 0} su ${cap}`); if (d.jobs) add('Impieghi', d.jobs); if (d.upkeep) add('Gestione annua', florins(d.upkeep));
      }
      if (b.illegal) add('Licenza', 'nessuna', 'bad'); if (b.shut) add('Apertura', opening(state, b.shut)); else if (d.power < 0) add('Corrente', b.powered ? 'collegata' : 'assente', b.powered ? 'good' : 'bad'); if (d.water < 0) add('Acqua', b.watered ? 'collegata' : 'assente', b.watered ? 'good' : d.g ? undefined : 'bad');
    } else if (world.zone[i] && world.zone[i] < 7) {
      if (!world.powered[i]) notes.push('Per crescere manca la corrente.'); if (this.traffic.door(i) < 0) notes.push('Serve una strada entro tre caselle.'); if (state.demand[ZONE_SECTOR[world.zone[i]]] <= 0.02) notes.push('Al momento non c\'è domanda per questa zona.');
    }
    if (!world.water[i]) { const l5 = ['minimo', 'basso', 'medio', 'alto', 'altissimo']; add('Valore del terreno', word(world.value[i], l5)); add('Inquinamento', word(world.pollution[i], l5), world.pollution[i] > 100 ? 'bad' : undefined); add('Criminalità', word(world.crime[i], l5), world.crime[i] > 100 ? 'bad' : undefined); if (world.net[i] & (NET.ROAD | NET.HIGHWAY)) add('Traffico', word(world.traffic[i], ['scorrevole', 'regolare', 'intenso', 'bloccato']), world.traffic[i] > 170 ? 'bad' : undefined); }
    return { rows, notes };
  }

  // --- persistence ---------------------------------------------------------------------------------
  serialize() {
    const it = this.serializeSteps(); for (;;) { const r = it.next(); if (r.done) return r.value; }
  }
  /** The same in slices: the town must not change until the last one. */
  *serializeSteps() {
    // finish the running day first, so that a save is always a clean midnight
    while (this.inDay) { this.step(4); yield; }
    const T = this.traffic, keep = {}, A = this.area, n = this.n, list = {}; for (const k of KEEP) keep[k] = this[k];
    for (const k of ['sink', 'left', 'jobs', 'flow', 'foot', 'footfall']) { list[k] = yield* sparse(T[k], n, A); yield; }
    const D = []; for (const a of [T.cj, T.cl, T.mem.work, T.mem.ship, T.mem.trip]) { D.push(a && plainList(a)); yield; } // the memory of the districts: a million numbers on the widest land
    const out = JSON.parse(JSON.stringify({ v: 1, rng: this.rng.s, know: [...this.know], keep, paper: this.paper.serialize(), traffic: { tripNo: T.tripNo || 0, offset: T.offset || 0, ext: T.ext, stat: { ...T.stat, modes: [...T.stat.modes] }, month: T.month || 0, weight: T.weight || 0, workers: T.workers || 0, jobTotal: T.jobTotal || 0, carShare: T.carShare, carCost: T.carCost, transitK: T.transitK, cj: null, cl: null, mem: { work: 0, ship: 0, trip: 0 }, outlets: T.outlets || 0, } })), Q = out.traffic; [Q.cj, Q.cl, Q.mem.work, Q.mem.ship, Q.mem.trip] = D; yield;
    Q.origins = [...T.origins]; Q.cum = [...T.cum]; Object.assign(Q, list); return out; // plain figures, copied already
  }
  /** Lists that start empty have no template to be judged by: what is not a number would turn the accounts into nonsense for ever. */
  figuresOnly() {
    for (const k of ['cycles', 'marketRef', 'anger', 'lastOffer']) for (const q in this[k]) if (!Number.isFinite(this[k][q])) delete this[k][q];
    this.boosts = this.boosts.filter(p => p && Number.isFinite(p.amount) && Number.isFinite(p.until));
  }
  restore(o) { this.drain(this.restoreSteps(o)); }
  /** fresh: nothing has happened since the arrays were made. On a wide land making them twice would stop everybody for a moment. */
  *restoreSteps(o, fresh = false) {
    if (!o) { this.onNewGame(); return; } if (!fresh) this.alloc(); yield;
    this.rng.s = o.rng >>> 0; this.know.set(o.know); Object.assign(this, structuredClone(o.keep)); this.figuresOnly(); this.paper.restore(structuredClone(o.paper));
    const T = this.traffic, t = o.traffic;
    this.findLinks(); yield; yield* T.begin();                       // rebuilds graph and access
    this.rng.s = o.rng >>> 0;
    Object.assign(T, { tripNo: t.tripNo, offset: t.offset, ext: t.ext.slice(), month: t.month, weight: t.weight, workers: t.workers, jobTotal: t.jobTotal, carShare: t.carShare, carCost: t.carCost, transitK: t.transitK, origins: t.origins.slice(), cum: t.cum.slice() });
    const parts = Math.ceil(this.n / 8) ** 2, whole = a => Array.isArray(a) && a.length === parts; if (whole(t.cj) && whole(t.cl)) { T.cj = Float32Array.from(t.cj); T.cl = Float32Array.from(t.cl); } else T.cj = T.cl = null; yield;
    for (const k in T.mem) if (t.mem?.[k]?.length === T.mem[k].length) { T.mem[k].set(t.mem[k]); yield; } T.outlets = t.outlets || 0;
    T.stat = { ...t.stat, modes: Float64Array.from(t.stat.modes) }; for (const k of ['sink', 'left', 'jobs', 'flow', 'foot', 'footfall']) { if (k === 'sink' || k === 'left' || k === 'jobs') wipe(T[k], this.n, this.area); /* begin() has just filled these; the others are new */ unsparse(t[k], T[k]); yield; }
    this.dirtyUtilities = false; yield; yield* this.modern.restoreSteps();
  }
}
const FIELD_NAMES = { 4: 'coverage', 7: 'pollution', 10: 'density', 13: 'value', 16: 'crime', 19: 'waste', 22: 'pollution', 25: 'value' };
const sameBox = (a, b) => a.x0 === b.x0 && a.y0 === b.y0 && a.x1 === b.x1 && a.y1 === b.y1;
const KEEP = ['fx', 'eff', 'services', 'proj', 'lastIncome', 'lastExpense', 'workShare', 'wasteRatio', 'wasteEra', 'automation', 'eraEq', 'localTrade', 'quota', 'cycles', 'marketRef', 'boosts', 'anger', 'goodwill', 'crimeWave', 'lastOffer', 'offerSeq', 'leisure', 'editionNo', 'flags', 'scars', 'abandonRate', 'cultureReach', 'airPower', 'portPower', 'coastShare', 'popGrowth', 'oldPlants', 'treatment', 'freeLots', 'hasZones', 'blame', 'count'];
const r2 = v => Math.round(v * 100) / 100;
const round = o => { const r = {}; for (const k in o) r[k] = Math.round(o[k]); return r; };
const total = o => { let t = 0; for (const k in o) t += o[k]; return t; };
function* sparse(a, n, A) { const o = [], rows = Math.max(16, (1 << 18) / (A.x1 - A.x0) | 0); for (let y = A.y0; y < A.y1; y++) { for (let i = y * n + A.x0, to = y * n + A.x1; i < to; i++) if (a[i]) o.push(i, a[i]); if ((y - A.y0) % rows === rows - 1) yield; } return o; }
/** The figures as JSON would give them back. */
const plainList = a => { const o = new Array(a.length); for (let i = 0; i < o.length; i++) o[i] = Number.isFinite(a[i]) ? a[i] + 0 : null; return o; };
const unsparse = (o, a) => { for (let i = 0; i < o.length; i += 2) a[o[i]] = o[i + 1]; };

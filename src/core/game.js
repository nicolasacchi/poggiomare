// Game facade: the only object UI, renderer and simulation talk to.
import { World } from './world.js';
import { SIZES, DIFFICULTY, DAY_MS, SPEEDS, NET, UNDER, WATER, HAZ, ZONE, HEIGHT_SCALE, INDUSTRY_SECTORS, ERAS, MAX_TAX } from './constants.js';
import { BUILDINGS, TOOLS, ORDINANCES, DISASTERS, GROW, buildingDef } from './catalog.js';
import { RNG } from './rng.js';
import { Emitter } from './emitter.js';
import { spanAt } from './networks.js';
import { Draft, generateTerrain, normalizeTerrainOpts, recomputeSea, slopesValid } from './terrain.js';
import { florins } from './sim/util.js';
import { planCommand, applyDraft, revertJournal, revertTiles, toolLock, siteError, stageBuilding, turned, SITE_WATER, cleanText } from './commands.js';
import { Disasters } from './disasters.js';
import { saveGame, saveSteps, loadGame, loadSteps } from './save.js';
import { STEP } from './land.js';
import { diagnose } from './inspect.js';
import { settle, eraOf } from './eras.js';
import { Horizon } from './horizon.js';
import { frameFor, WIDEST } from './frame.js';
import { setupScenario, monthlyScenario, SCENARIOS } from './scenarios.js';
import { Sim, createInitialState } from './sim/index.js';
import { change, revertLife, moveStep, built, gone, SYSTEMS } from './life/index.js';
import * as desk from './life/desk.js';
import { opening } from './life/legality.js'; // vita H
import { founded } from './life/politics.js';
import { challengeOf, setupChallenge, begun, valueOf } from './life/challenge.js';

export const UNDO_LIMIT = 20, UNDO_DAYS = 30;
const UTIL_PATIENCE = 250; // ms a refresh may be restarted by new edits before it is completed in one go
const DEPT_KEYS = ['police', 'fire', 'health', 'school', 'college', 'culture', 'transport', 'parks'];
const ZONE_NAMES = ['Nessuna', 'Case basse', 'Case alte', 'Botteghe', 'Uffici e negozi', 'Officine', 'Fabbriche', 'Porto', 'Aeroporto'];
const LINK_NAMES = { road: 'strada', rail: 'ferrovia', wire: 'linea elettrica', pipe: 'acquedotto' };
const HAZ_NAMES = ['', 'Incendio', 'Macerie', 'Radiazioni', 'Allagamento', 'Sommossa', 'Nube tossica', 'Lava'];
const paints = t => !!t.zone || t.id === 'dezone' || t.id === 'rubble'; // steps made of single tiles, see undo()
const pct = v => Math.round(v / 2.55);
const nf = n => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const clock = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

export class Game {
  /** Internal: use Game.create or Game.load. */
  constructor(world, state, rng) {
    this.world = world; this.state = state; this.rng = rng;
    this.events = new Emitter(); this.undoStack = []; this.horizon = null; /* the land grows only in a city that Game.open has opened */ this.visit = false; /* somebody else's city, to look at */ this.acc = 0; this.utilDirty = false; this.pendingEra = null;
    this.dayCost = 0; this.spent = 0; // running average of the work of a day, in ms: only paces update(), never saved
    this.utilSince = 0; this.linked = null; // refresh in progress (start time) and the links with the neighbours the player already knows of
    this.disasters = new Disasters(this);
    this.sim = new Sim(this);
    this.on('month', () => monthlyScenario(this));
    this.on('day', () => { this.announceLinks(); while (this.undoStack.length && !this.undoable(this.undoStack[0])) this.undoStack.shift(); });
  }

  static create(opts = {}) {
    const scenario = opts.scenario ? SCENARIOS.find(s => s.id === (opts.scenario.id ?? opts.scenario)) : null;
    if (opts.scenario && !scenario) throw new Error('Scenario sconosciuto');
    const trial = opts.challenge ? challengeOf(opts.challenge) : null; if (opts.challenge && !trial) throw new Error('Sfida sconosciuta'); // challenge: 'YYYY-MM', docs/VITA.md 6; politics: true for a city with a political life, 4
    const o = { ...opts, ...(trial ? { ...trial.options, name: opts.name || trial.options.name, sandbox: false } : {}), ...(scenario ? { size: scenario.size, year: scenario.year, difficulty: scenario.difficulty, seed: scenario.seed, terrain: scenario.terrain, name: opts.name || scenario.city, sandbox: false } : {}) };
    const size = SIZES[o.size] ? o.size : Object.keys(SIZES).find(k => SIZES[k] === o.size) || 'medium';
    const seed = o.seed === undefined || o.seed === null || o.seed === '' ? 1 : typeof o.seed === 'number' ? o.seed : String(o.seed).slice(0, 40);
    const era = scenario ? null : eraOf(o.era), year = Number.isInteger(o.year) ? Math.max(1900, Math.min(2300, o.year)) : era?.year ?? 1949;
    const terrain = normalizeTerrainOpts(o.terrain);
    const world = new World(SIZES[size]);
    generateTerrain(world, terrain, seed);
    const state = createInitialState({ size, seed, year, difficulty: DIFFICULTY[o.difficulty] ? o.difficulty : 'normal', name: cleanText(o.name, 40) || 'Poggiomare', mayor: cleanText(o.mayor, 40) || 'Sindaco', terrain, sandbox: !!o.sandbox, scenario: scenario?.id ?? null, era: era?.id ?? null, ahead: era?.ahead });
    state.terrain = terrain; state.size = size; state.seed = seed; state.editor = false;
    state.disasters ??= []; state.units ??= { police: [], fire: [], medic: [] }; state.settings ??= { autoBudget: true, disasters: true };
    const game = new Game(world, state, new RNG('partita:' + seed));
    if (scenario) setupScenario(game, scenario); else if (era && o.settle !== false) settle(game, era.id);
    if (trial) state.challenge = (setupChallenge(game, trial), begun(trial, { late: !!opts.late, attempt: opts.attempt ?? 1, now: valueOf(game, trial) })); const life = o.politics && !scenario && !trial && !state.sandbox ? founded(game, o) : undefined; if (life) state.politics = life;
    desk.founded(game, trial ? trial.options.systems : o.systems); // the systems of docs/VITA2.md: none unless they are named
    game.sim.onNewGame?.();
    game.sim.recomputeUtilities?.();
    game.clearUndo(); game.knowLinks();
    return game;
  }

  // ---------------------------------------------------------------- events
  on(event, fn) { return this.events.on(event, fn); }
  emit(event, payload) { this.events.emit(event, payload); }
  toast(text, tone = 'neutral') { this.emit('toast', { text, tone }); }
  /** Adds an entry to the news feed and emits it. type: what it is about, for whoever has to tell it to who was away (src/api/journal.js). */
  news({ headline, body = '', tone = 'neutral', x, y, type }) {
    const s = this.state, list = (s.news ??= []);
    s.newsSeq = Math.max(s.newsSeq || 0, 0) + 1;
    const n = { id: 'c' + s.newsSeq, date: { year: s.year, month: s.month, day: s.day }, headline, body, tone, ...(type ? { type } : {}) };
    if (Number.isFinite(x) && Number.isFinite(y)) { const w = this.world; n.x = Math.max(w.x0, Math.min(w.x1 - 1, x)); n.y = Math.max(w.y0, Math.min(w.y1 - 1, y)); }
    list.push(n); // newest last, like the newspaper
    if (list.length > 200) list.splice(0, list.length - 200);
    this.emit('news', n);
    return n;
  }

  // ---------------------------------------------------------------- money
  /** Immediate spending, recorded in the running year's books. Sandbox and editor are free. */
  charge(amount, line = 'construction') {
    const s = this.state;
    if (s.sandbox || s.editor || !amount) return 0;
    s.funds -= amount;
    const e = s.budget?.ytd?.expense; if (e) { e[line] = (e[line] || 0) + amount; if (!e[line]) delete e[line]; }
    this.emit('funds', s.funds);
    return amount;
  }
  earn(amount, line = 'grants') {
    const s = this.state;
    if (s.sandbox || !amount) return 0;
    s.funds += amount;
    const e = s.budget?.ytd?.income; if (e) e[line] = (e[line] || 0) + amount;
    this.emit('funds', s.funds);
    return amount;
  }

  // ---------------------------------------------------------------- commands
  /** why: also the reasons of the tiles left out, { reason: how many }; the picture a page draws does without. */
  preview(cmd, { why = false } = {}) {
    const p = planCommand(this, cmd), r = { ok: p.ok, cost: p.cost, tiles: p.tiles, error: p.ok ? null : p.error };
    if (p.warning) r.warning = p.warning;
    if (p.size) Object.assign(r, p.size);
    if (why && p.reasons) r.reasons = p.reasons;
    return r;
  }
  exec(cmd) {
    const p = planCommand(this, cmd);
    if (!p.ok) return { ok: false, cost: p.cost, changed: 0, error: p.error };
    if (p.action?.query) return { ok: true, cost: 0, changed: 0, error: null, query: this.query(p.tiles[0].x, p.tiles[0].y) };
    if (p.action?.dispatch) { this.disasters.dispatch(p.action.dispatch, p.action.x, p.action.y); return { ok: true, cost: 0, changed: 1, error: null }; }
    const entry = { day: this.state.totalDays, cost: 0, year: this.state.year, journal: null, signs: null, tiles: paints(TOOLS[cmd.tool]) };
    let changed = 1;
    if (p.action && 'sign' in p.action) {
      const { sign, x, y } = p.action, before = this.world.signs.map(s => ({ ...s })), at = this.world.signs.findIndex(s => s.x === x && s.y === y);
      if (at >= 0) this.world.signs.splice(at, 1, ...(sign ? [{ x, y, text: sign }] : [])); else this.world.signs.push({ x, y, text: sign });
      entry.signs = before; entry.signsAfter = JSON.stringify(this.world.signs);
      this.emit('tiles', { x0: x, y0: y, x1: x, y1: y }); this.emit('signs', this.world.signs);
    } else {
      const s = this.state;
      entry.journal = applyDraft(this, p.draft, { now: { built: s.totalDays, builtDay: s.totalDays } }); if (s.desk) for (const b of entry.journal.added) built(this.sim, b, { command: cmd });
      changed = entry.journal.count;
      this.touchUtilities();
    }
    entry.cost = this.charge(p.cost); this.keepStep(entry);
    this.emit('command', { tool: cmd.tool, cost: p.cost });
    const r = { ok: true, cost: p.cost, changed, error: null };
    if (p.warning) r.warning = p.warning;
    return r;
  }
  /** One more step that can be taken back. */
  keepStep(e) {
    this.undoStack.push({ day: this.state.totalDays, cost: 0, year: this.state.year, journal: null, signs: null, tiles: false, ...e });
    if (this.undoStack.length > (this.undoMost || UNDO_LIMIT)) this.undoStack.shift(); // undoMost: with several people at the table the server keeps twenty steps for each
  }
  /** A change of districts, lines, old town...: see life/index.js. */
  live(id, fn, how) { return change(this, id, fn, how); }
  /** The question on the mayor's desk, and the switches of the six systems: see life/desk.js. */
  answerMatter(id, choice, how) { return desk.answer(this, id, choice, how); }
  setLife(system, on) { return desk.turn(this, system, on); }
  /** What the city itself decides about taxes, funds and laws (the outcome of a vote): fn calls setTax and the like, and the logbook does not sign it with the name of a person. The accounts are made again once, at the end, however many things it changes. */
  decree(fn) { this.decreed = true; try { return fn(); } finally { this.decreed = false; if (this.owed) { this.owed = false; this.sim.policyChanged(); } } }
  /** Reverts the last command of the past month and refunds it. False when there is nothing, or when the tiles it touched have changed since. */
  undo() {
    if (!this.canUndo()) return false;
    const e = this.undoStack.pop();
    if (e.journal && e.tiles) { // painted land goes back tile by tile: what has been built meanwhile stays, and is not refunded
      const [back, all] = revertTiles(this, e.journal);
      if (back) {
        if (e.cost) this.refund({ year: e.year, cost: Math.round(e.cost * back / all) });
        if (back < all) this.toast(`Annullato solo in parte: ${all - back === 1 ? 'una casella è cambiata' : `${nf(all - back)} caselle sono cambiate`} nel frattempo e ${all - back === 1 ? 'resta' : 'restano'} così.`);
        this.touchUtilities(); return true;
      }
      this.toast('Non si può più annullare: da allora qualcosa è cambiato proprio lì', 'bad'); return false;
    }
    if (e.life ? !revertLife(this, e.life) : e.journal ? !revertJournal(this, e.journal) : JSON.stringify(this.world.signs) !== e.signsAfter) { // only this step is lost: older ones have their own check
      this.toast('Non si può più annullare: da allora qualcosa è cambiato proprio lì', 'bad'); return false;
    }
    if (e.signs) { this.world.signs = e.signs; this.emit('signs', e.signs); this.emit('tiles', { x0: 0, y0: 0, x1: 0, y1: 0 }); }
    if (e.cost) this.refund(e);
    if (e.journal) this.touchUtilities();
    return true;
  }
  undoable(e) { return this.state.totalDays - e.day <= UNDO_DAYS; }
  canUndo() { const e = this.undoStack.at(-1); return !!e && !this.state.over && this.undoable(e); }
  /** Gives the money back, in the books of the year it was spent in. */
  refund({ cost, year }) {
    const s = this.state, closed = year !== s.year;
    if (!closed) return this.charge(-cost);
    s.funds += cost;
    const e = s.budget?.last?.year === year ? s.budget.last.expense : null;
    if (e?.construction) { e.construction = Math.round(e.construction - cost); if (!e.construction) delete e.construction; }
    this.emit('funds', s.funds);
  }
  clearUndo() { this.undoStack.length = 0; }
  /** Why a tool cannot be used right now (year, population, ordinance, uniqueness), or null. */
  toolLock(id) { return toolLock(this, id); }

  // ---------------------------------------------------------------- programmatic construction (simulation, scenarios)
  /**
   * Places a building without player rules on price or year. Returns it, or null when the site is not usable.
   * Grown buildings may stand on ground with 1 step of difference; opts: level, variant, free (default true), and any extra fields.
   */
  addBuilding(type, x, y, opts = {}) {
    let def = buildingDef(type); const w = this.world, s = this.state;
    if (!def || !Number.isInteger(x) || !Number.isInteger(y)) return null;
    const d = new Draft(w);
    if (opts.turn) def = turned(def);
    if (siteError(d, def, x, y)) { const t = turned(def); if (opts.turn !== undefined || t === def || siteError(d, t, x, y)) return null; def = t; }
    let lo = 99, hi = 0;
    for (let yy = y; yy < y + def.h; yy++) for (let xx = x; xx < x + def.w; xx++) { lo = Math.min(lo, w.minH(xx, yy)); hi = Math.max(hi, w.maxH(xx, yy)); }
    if (hi - lo > 1 && !SITE_WATER[def.terrain]) return null;
    const { free = true, level = 1, variant, turn, ...extra } = opts;
    const cost = free ? 0 : def.cost;
    if (cost && !s.sandbox && cost > s.funds) return null;
    stageBuilding(d, type, x, y, def.w, def.h, { ...extra, level, ...(variant === undefined ? {} : { variant }) });
    applyDraft(this, d, { now: { built: extra.built ?? s.totalDays, builtDay: extra.builtDay ?? s.totalDays } });
    this.charge(cost);
    if (!GROW[def.grow]) this.touchUtilities();
    return d.added[0];
  }
  removeBuilding(id, { rubble = false } = {}) {
    const b = this.world.buildings.get(id);
    if (!b) return false; gone(this, b);
    const w = this.world; // written straight to the map: disasters and growth do this many times a day
    w.buildings.delete(id);
    for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) { const i = y * w.size + x; w.bld[i] = 0; if (rubble && !w.water[i]) { w.hazard[i] = HAZ.RUBBLE; w.hazardT[i] = 0; } }
    this.emit('building', { op: 'remove', b });
    this.emit('tiles', { x0: b.x, y0: b.y, x1: b.x + b.w - 1, y1: b.y + b.h - 1 });
    if (!GROW[buildingDef(b.type)?.grow]) this.touchUtilities();
    return true;
  }
  changeBuilding(b, patch) {
    if (typeof b === 'number') b = this.world.buildings.get(b);
    if (!b) return null;
    Object.assign(b, patch);
    this.emit('building', { op: 'change', b, patch });
    return b;
  }

  // ---------------------------------------------------------------- time
  setSpeed(v) {
    v = Math.max(0, Math.min(3, Math.round(Number(v)) || 0));
    if (this.state.speed !== v) { this.state.speed = v; this.emit('speed', v); }
    if (!v) this.acc = 0;
  }
  /** Something that carries power, water or traffic changed. */
  touchUtilities() { this.utilDirty = true; }
  /** Refreshes the utilities for at most budgetMs; true when they are up to date. Edits made meanwhile start it over, but not forever. */
  pumpUtilities(budgetMs) {
    if (!this.utilDirty && !this.utilSince) return true;
    if (this.utilDirty) { this.utilDirty = false; this.utilSince ||= clock(); this.sim.requestUtilities(); }
    if (!this.sim.pumpUtilities(clock() - this.utilSince > UTIL_PATIENCE ? 1e9 : budgetMs)) return false;
    this.utilSince = 0;
    this.announceLinks();
    return true;
  }
  get utilitiesPending() { return this.utilDirty || !!this.utilSince; }
  /** A road or a railway counts when goods can really travel on it, a line or a pipe as soon as it reaches the border. */
  openLinks() { return (this.state.neighbors || []).map(({ links: l }) => Object.fromEntries(Object.keys(LINK_NAMES).map(k => [k, k === 'road' || k === 'rail' ? { there: !!l?.[k], open: !!(l?.trade || l)?.[k] } : { there: !!l?.[k], open: !!l?.[k] }]))); }
  /** Takes the links as they are, without a word: at the start of a game and after loading one. */
  knowLinks() { this.linked = this.openLinks().map(q => Object.fromEntries(Object.entries(q).map(([k, v]) => [k, v.open]))); }
  /** Tells once about every link that has opened, also when it is a new house beside an old road that opens it. */
  announceLinks() {
    if (!this.linked) return;
    this.openLinks().forEach((q, side) => { for (const k in q) {
      const known = this.linked[side], { name } = this.state.neighbors[side];
      if (!q[k].there) known[k] = false; else if (q[k].open && !known[k]) { known[k] = true; this.emit('link', { side, kind: k, name }); this.toast(`Nuovo collegamento con ${name}: ${LINK_NAMES[k]}.`, 'good'); }
    } });
  }
  /** The whole refresh at once. */
  refreshUtilities() { this.pumpUtilities(1e9); }
  /** Advances by real milliseconds, never working much longer than budgetMs. */
  update(realMs, budgetMs = 6) {
    const s = this.state, t0 = clock();
    if (s.editor) return;
    if (this.horizon) if (s.speed && !s.over) this.horizon.pump(Math.min(this.horizon.pace, budgetMs)); else if (!s.over) this.horizon.idle(Math.min(2, budgetMs));
    // a slow device or a hidden tab must not accumulate an endless backlog
    if (s.speed && !s.over) this.acc = Math.min(this.acc + Math.max(0, Math.min(1000, Number(realMs) || 0)) * SPEEDS[s.speed], DAY_MS * 4);
    if (!this.pumpUtilities(budgetMs)) return; // before the pause check: what is built while paused lights up at once
    if (s.over || !s.speed) return;
    // the work of a day is shared out over the time it lasts, instead of filling the first frames and leaving the others idle; slow frames too, they need it most.
    // A quarter more than the average, for the first of the month; whatever falls behind is caught up in proportion.
    const frames = DAY_MS / SPEEDS[s.speed] / Math.max(1, realMs), calm = realMs < 250 && this.acc < DAY_MS * 2 && this.dayCost > 0;
    if (calm) budgetMs = Math.min(budgetMs, Math.max(1, 1.25 * this.dayCost / Math.max(1, frames) * Math.max(1, this.acc / DAY_MS)));
    while (this.acc >= DAY_MS) {
      const now = clock(), left = budgetMs - (now - t0);
      if (left <= 0) return;
      const done = this.sim.step(left); this.spent += clock() - now;
      if (!done) return; // day still in progress: continue next frame
      this.dayCost += (this.spent - this.dayCost) * (this.dayCost ? 0.1 : 1); this.spent = 0;
      this.acc -= DAY_MS;
      if (s.over || !s.speed) return;
    }
  }
  /** Runs whole days synchronously: tests, scenario preparation, fast-forward. */
  runDays(days) {
    for (let k = 0; k < days && !this.state.over; k++) {
      this.refreshUtilities();
      while (!this.sim.step(1e9));
    }
  }

  // ---------------------------------------------------------------- editor
  /** Free terrain editing before the game starts. Leaving it starts the clock. */
  setEditor(on) {
    if (on && (this.world.buildings.size || this.state.totalDays > 0 || this.horizon || this.world.grown)) return false;
    this.state.editor = !!on; this.clearUndo(); this.emit('editor', this.state.editor);
    return true;
  }
  /** Ends the shaping of the land and, when an era was chosen, sets its small beginning on it. */
  found() {
    this.setEditor(false); const id = this.pendingEra; this.pendingEra = null; if (!id || this.world.buildings.size) return;
    settle(this, id); this.sim.onNewGame?.(); this.sim.recomputeUtilities?.(); this.clearUndo(); this.knowLinks();
  }
  /** Rebuilds the map from new options; only while editing. */
  regenerate(options = {}, seed = this.state.seed) {
    if (!this.state.editor) return false;
    const w = this.world;
    for (const l of ['zone', 'net', 'under', 'hazard', 'hazardT']) w[l].fill(0);
    w.signs.length = 0; w.district = null; for (const k of ['districts', 'heritage', 'lines']) delete this.state[k]; w.farm = null; for (const k of [...SYSTEMS, 'desk']) delete this.state[k];
    this.state.terrain = generateTerrain(w, { ...this.state.terrain, ...options }, seed); this.state.seed = seed;
    this.clearUndo(); this.emit('terrain', { x0: 0, y0: 0, x1: w.size - 1, y1: w.size - 1 }); this.emit('tiles', { x0: 0, y0: 0, x1: w.size - 1, y1: w.size - 1 });
    return true;
  }
  setSeaLevel(v) {
    if (!this.state.editor) return false;
    this.world.seaLevel = Math.max(0, Math.min(12, Math.round(Number(v)) || 0));
    recomputeSea(this.world); this.clearUndo();
    this.emit('terrain', { x0: 0, y0: 0, x1: this.world.size - 1, y1: this.world.size - 1 });
    return true;
  }

  // ---------------------------------------------------------------- policy
  setTax(key, value) {
    const t = this.state.taxes, v = Math.max(0, Math.min(MAX_TAX, Math.round((Number(value) || 0) * 2) / 2));
    if (key === 'R' || key === 'C' || key === 'I') {
      t[key] = v;
      if (key === 'I') for (const s of INDUSTRY_SECTORS) { t.industries[s] = v; if (this.state.industries[s]) this.state.industries[s].tax = v; }
    } else if (INDUSTRY_SECTORS.includes(key)) { t.industries[key] = v; if (this.state.industries[key]) this.state.industries[key].tax = v; t.I = Math.round(INDUSTRY_SECTORS.reduce((a, s) => a + t.industries[s], 0) / INDUSTRY_SECTORS.length * 2) / 2; } else return false;
    this.sim.policyChanged?.();
    this.emit('policy', { kind: 'tax', key, value: v });
    return true;
  }
  setFunding(dept, value) {
    if (!DEPT_KEYS.includes(dept) || !Number.isFinite(Number(value))) return false;
    this.state.funding[dept] = Math.max(0, Math.min(120, Math.round(Number(value))));
    this.sim.policyChanged?.();
    this.emit('policy', { kind: 'funding', key: dept, value: this.state.funding[dept] });
    return true;
  }
  setOrdinance(id, on) {
    const o = ORDINANCES.find(q => q.id === id);
    if (!o || (on && (o.year || 0) > this.state.year)) return false;
    this.state.ordinances[id] = !!on;
    this.sim.policyChanged?.();
    this.emit('policy', { kind: 'ordinance', key: id, value: !!on });
    return true;
  }
  takeLoan(amount) { return this.sim.takeLoan(amount); }
  repayLoan(index) { return this.sim.repayLoan(index); }
  answerOffer(id, accept) { return this.sim.answerOffer(id, !!accept); }
  triggerDisaster(type, x, y) { return this.disasters.trigger(type, x, y); }
  /** Total earthquake effect of ordinances and works, e.g. -0.45. */
  quakeFactor() { return this.sim.fx?.quake || 0; }
  /** The three works proposed for a merit: picks one of them. */
  chooseHonour(proposal, work) { return this.sim.honours.choose(proposal, work); }
  /** Pace (0 still, 1 quiet, 2 full) and mid-way choice ('a' or 'b') of a great work. */
  setWorkPace(id, pace) { return this.sim.works.setPace(id, pace); }
  chooseWork(id, choice) { return this.sim.works.choose(id, choice); }

  // ---------------------------------------------------------------- inspect
  query(x, y) {
    const w = this.world;
    if (!Number.isInteger(x) || !Number.isInteger(y) || !w.inb(x, y)) return null;
    const i = w.idx(x, y), b = w.buildingAt(x, y), v = w.net[i], u = w.under[i], rows = [], notes = [];
    const row = (label, value, tone = 'neutral') => rows.push({ label, value: String(value), tone });
    const scale = (label, val, hi, badHigh = true) => { const p = pct(val), t = badHigh ? (p > hi ? 'bad' : p < hi / 2 ? 'good' : 'neutral') : p > hi ? 'good' : p < hi / 2 ? 'bad' : 'neutral'; row(label, p + '%', t); };
    let title;
    if (b) {
      const def = buildingDef(b.type), n = def.w * def.h, g = GROW[def.grow];
      title = def.name;
      if (def.desc) notes.push(def.desc);
      if (b.abandoned) { row('Stato', 'Abbandonato', 'bad'); }
      if (g) {
        row('Livello', `${b.level} di 5`);
        row(g.sector === 'R' ? 'Residenti' : 'Posti di lavoro', `${nf(b.people || 0)} su ${nf(g.people[Math.max(0, Math.min(4, b.level - 1))] * n)}`);
        if (b.illegal) row('Licenza', 'Nessuna', 'bad');
        if (b.sector) row('Settore', b.sector[0].toUpperCase() + b.sector.slice(1));
      } else if (def.jobs) row('Addetti', nf(def.jobs));
      if (def.housing) row('Residenti', `${nf(b.people || 0)} su ${nf(b.homes || def.housing)}`);
      if (def.cat === 'great') this.sim.works?.describe(b, row, notes);
      if (def.power > 0) row('Potenza', `${nf(b.output ?? def.power)} di ${nf(def.power)} MW`, (b.output ?? def.power) >= def.power * 0.6 ? 'good' : 'bad');
      if (b.shut) row('Apertura', `Non ancora aperto: ${opening(this.state, b.shut)}`, 'neutral');
      else if (def.power < 0) row('Corrente', b.powered ? 'Collegata' : 'Assente', b.powered ? 'good' : 'bad');
      if (def.water < 0) row('Acqua', b.watered ? 'Collegata' : 'Assente', b.watered ? 'good' : 'bad');
      if (def.water > 0) row('Acqua prodotta', nf(b.output ?? def.water));
      if (def.radius) row('Raggio di servizio', `${def.radius} caselle`);
      if (def.upkeep) row('Mantenimento', `${florins(def.upkeep)} l'anno`);
      const age = Math.floor(this.sim.ageYears?.(b) ?? (this.state.totalDays - (b.builtDay || 0)) / 360);
      row('Età', age === 1 ? '1 anno' : `${age} anni`, def.life && age > def.life * 0.9 ? 'bad' : 'neutral');
      if (def.life) row('Vita utile', `${def.life} anni`);
      const range = w.maxH(x, y) !== w.minH(x, y);
      if (range) notes.push('Costruito su un pendio, con fondamenta a gradoni.');
      if (b.illegal) notes.push(`Casa senza licenza: non paga tasse${b.slope ? ', e sta su un pendio che può franare' : ''}.`);
      if (!b.powered && def.power < 0 && !g && !b.shut) notes.push('Senza corrente: collegalo a una centrale con linee o edifici contigui.');
    } else if (w.water[i] === WATER.SEA) title = v & NET.BRIDGE ? 'Ponte sul mare' : 'Mare';
    else if (w.water[i] === WATER.FRESH) title = v & NET.BRIDGE ? 'Ponte' : w.isFlat(x, y) ? 'Acqua dolce' : 'Cascata';
    else if (v & NET.TUNNEL) title = v & NET.RAIL ? 'Galleria ferroviaria' : v & NET.HIGHWAY ? 'Galleria della superstrada' : 'Galleria stradale';
    else if (v & NET.RAMP) title = 'Svincolo';
    else if (v) title = [[NET.HIGHWAY, 'Superstrada'], [NET.ROAD, 'Strada'], [NET.TRAM, 'Tram'], [NET.RAIL, 'Ferrovia'], [NET.BIKE, 'Pista ciclabile'], [NET.WIRE, 'Linea elettrica']].filter(([m]) => v & m).map(([, t]) => t).join(' e ');
    else if (w.zone[i]) title = 'Zona: ' + ZONE_NAMES[w.zone[i]].toLowerCase();
    else title = w.trees[i] ? (w.trees[i] > 2 ? 'Bosco' : 'Alberi') : 'Terreno libero';
    if (w.hazard[i]) { row('Emergenza', HAZ_NAMES[w.hazard[i]], 'bad'); if (w.hazard[i] === HAZ.RADIATION) notes.push('La contaminazione svanisce in molti anni; la protezione civile accelera la bonifica.'); }
    if (w.zone[i] && b) row('Zona', ZONE_NAMES[w.zone[i]]);
    if (w.zone[i] && !b && w.zone[i] < ZONE.PORT) row('Corrente', w.powered[i] ? 'Disponibile' : 'Assente', w.powered[i] ? 'good' : 'bad');
    const metres = Math.round((w.elevation(x + 0.5, y + 0.5) / HEIGHT_SCALE - w.seaLevel) * 12);
    row('Quota', metres >= 0 ? `${metres} m` : `${-metres} m sotto il mare`);
    if (!w.water[i]) {
      if (!v) row('Valore del terreno', pct(w.value[i]) + '%', w.value[i] > 140 ? 'good' : w.value[i] < 50 ? 'bad' : 'neutral');
      if (v & (NET.ROAD | NET.HIGHWAY)) scale('Traffico', w.traffic[i], 60);
      scale('Inquinamento', w.pollution[i], 40); scale('Criminalità', w.crime[i], 40);
      if (b || w.zone[i]) { scale('Rischio incendi', w.fireRisk[i], 50); scale('Polizia', w.police[i], 50, false); scale('Pompieri', w.fire[i], 50, false); scale('Sanità', w.health[i], 50, false); scale('Istruzione', w.education[i], 50, false); }
    }
    if (w.edge(x, y)) {
      const own = w.own?.[i] || 0, borders = [y === w.y0, x === w.x1 - 1, y === w.y1 - 1, x === w.x0], side = own && borders[own >> 2] ? own >> 2 : borders.findIndex((on, k) => on && (!v || !(v & (NET.BRIDGE | NET.TUNNEL)) || k % 2 === spanAt(w, x, y).axis ^ 1)), nb = this.state.neighbors?.[side];
      const lines = [v & (NET.ROAD | NET.HIGHWAY) && 'strada', v & NET.RAIL && 'ferrovia', v & NET.WIRE && 'linea elettrica', u & UNDER.PIPE && 'acquedotto'].filter(Boolean);
      if (nb) row('Confine', lines.length ? `${nb.name}, collegato con ${lines.join(' e ')}` : nb.name, lines.length ? 'good' : 'neutral');
    }
    diagnose(this, x, y, rows, notes);
    if (u) row('Sottosuolo', [u & UNDER.PIPE && 'Tubature', u & UNDER.METRO && 'Metropolitana'].filter(Boolean).join(', '));
    const sign = w.signs.find(s => s.x === x && s.y === y);
    if (sign) notes.push(`Cartello: «${sign.text}»`);
    return { x, y, title, rows, building: b, notes };
  }

  // ---------------------------------------------------------------- persistence
  save() { return saveGame(this); }
  /** The same in slices: a generator whose last value is the save. Nothing may touch the game until it is done. */
  saveSteps() { return saveSteps(this); }
  static load(obj, opts) { return loadGame(obj, Game, opts); }
  /** The same in slices; max: straight into a frame with room for land up to that width, for whoever calls Game.open next. */
  static loadSteps(obj, opts) { return loadSteps(obj, Game, opts); }
  /** Lets the land follow the town: the same city in a frame with room around, and a horizon. The game itself comes back when it must stay as it is (editor, visit). max: the widest land, in tiles. */
  static open(game, { max = WIDEST } = {}) {
    if (game.state.editor || game.visit) return game;
    const w = game.world, room = Math.min(w.x0, w.y0, w.size - w.x1, w.size - w.y1), frame = frameFor(w.w, w.h, max), g = room >= STEP || w.size === frame && (w.grown || w.size !== w.w) ? game : loadGame(saveGame(game), Game, { frame });
    if (g !== game) moveIn(game, g); g.horizon = new Horizon(g, { max }); return g;
  }
  /** The same game in another frame, with room on the sides that want land. Names do not change, the undo stack comes along; the running objects are new ones. */
  static widen(game, frame) { const it = Game.widenSteps(game, frame); for (;;) { const r = it.next(); if (r.done) return r.value; } }
  /** The same in slices, for a host with other cities to look after: until the last one the old game may be looked at, not changed. */
  static *widenSteps(game, frame) {
    const h = game.horizon, saved = yield* saveSteps(game, { live: true }); yield; const g = yield* loadSteps(saved, Game, { frame, want: h?.wanted ?? 0, own: true }); yield; moveIn(game, g);
    if (h || !g.state.editor && !g.visit) { g.horizon = new Horizon(g, { max: h?.max }); g.horizon.halted = !!h?.halted; } return g;
  }
  /** Why the land will not grow any more, or null. */
  boundedWhy() { if (this.state.editor) return 'editor'; if (this.visit) return 'visit'; if (!this.horizon) return 'closed'; return [0, 1, 2, 3].some(s => this.horizon.may(s)) ? null : 'limit'; }
}
/** What a save does not hold and a change of frame must keep: the steps that can be undone, with places and buildings of the new frame. A step that cannot be moved takes the older ones with it. */
function moveIn(from, to) {
  const a = from.world, b = to.world, n = a.size, N = b.size, dx = b.ox - a.ox, dy = b.oy - a.oy, twins = new Map(), out = [];
  const grid = side => i => { const x = i % (n + side) + dx, y = ((i / (n + side)) | 0) + dy; if (x < b.x0 || y < b.y0 || x >= b.x1 + side || y >= b.y1 + side) throw new RangeError('fuori dal quadro'); return y * (N + side) + x; }, tile = grid(0), corner = grid(1);
  const twin = q => { let t = twins.get(q); if (!t) twins.set(q, t = a.buildings.get(q.id) === q && b.buildings.get(q.id) || { ...q, x: q.x + dx, y: q.y + dy }); return t; }, signs = l => l.map(s => ({ ...s, x: s.x + dx, y: s.y + dy }));
  for (let k = from.undoStack.length - 1; k >= 0; k--) {
    const e = from.undoStack[k], j = e.journal; let moved; try {
      moved = { ...e, signs: e.signs && signs(e.signs), journal: j && { ...j, cells: j.cells.map(([l, i, old, v]) => [l, tile(i), old, v]), heights: j.heights.map(([c, old, h]) => [corner(c), old, h]), touched: j.touched.map(tile), removed: j.removed.map(twin), added: j.added.map(twin) } };
      if (e.life) moved.life = moveStep(e.life, dx, dy, tile); if (e.signs) moved.signsAfter = JSON.stringify(signs(JSON.parse(e.signsAfter)));
    } catch { break; }
    out.unshift(moved);
  }
  to.undoStack = out; to.pendingEra = from.pendingEra; to.dayCost = from.dayCost; to.linked = from.linked && from.linked.map(q => ({ ...q })); to.visit = from.visit;
}
export { TOOLS, BUILDINGS, DISASTERS, SCENARIOS, slopesValid };

// One city in play, inside a worker: its calendar, the commands of whoever may give them, and what is told to who is looking.
// Work is done in turns of a few milliseconds (scheduler.mjs). Inside a turn nothing waits for a timer or for the disk, so nothing can come in between.
import { Game } from '../src/core/game.js';
import { DAY_MS, SPEEDS } from '../src/core/constants.js';
import { METRICS } from '../src/core/scenarios.js';
import { CityApi, Room, Guard, ApiError, journalOf, carryBook, TURNING } from '../src/api/index.js';
import { figures, dateOf, changesSince } from '../src/api/look.js';
import { CityStream, Ring } from '../src/net/city-stream.js';
import { LIMITS, PUBLIC_BUILDING, say } from '../src/net/city-protocol.js';
import { Clock } from './clock.mjs';
import { Allowance } from './scheduler.mjs';
import { authorize } from './gate.mjs';
import { cardOf } from './card.mjs';

const BACKLOG = 1000, WINDOW = 5000, WAITING = 60, TABS = 40, PATIENCE = 45000, OPEN = 512;
export const SEATS = ['piano', 'strade', 'energia', 'acqua', 'servizi', 'verde', 'sindaco'];
const WHY = { nessuno: 'Non c’era nessuno.', termine: 'Il tempo stabilito è finito.', disastro: 'È cominciato un disastro.', scelta: 'C’è una scelta da fare.', conti: 'I conti stanno per andare in rosso.', bilancio: 'C’è il bilancio di gennaio da approvare.', scenario: 'Lo scenario è finito.', mandato: 'Il mandato è finito.', disco: 'Il server non riesce a scrivere sul disco.', chiusura: 'Il server si è riavviato.' };
const copy = v => JSON.parse(JSON.stringify(v ?? null)), failed = (name, code, message, hint, wait) => ({ ok: false, command: name, error: { code, message, ...(hint ? { hint } : {}), ...(wait ? { wait } : {}) } });
const known = (name, e) => { if (e instanceof ApiError || e?.code && e.hint !== undefined) return { ok: false, command: name, error: { code: e.code, message: e.message, ...(e.hint ? { hint: e.hint } : {}), ...(e.extra || {}) } }; throw e; };

export class City {
  /** out(message): to the main thread. pack(text): what travels, already compressed. clock: milliseconds that never go back. */
  constructor({ id, game, meta = {}, out = () => {}, pack = text => ({ text }), clock = () => performance.now(), grow = true }) {
    Object.assign(this, { id, out, pack, clock, lines: new Map(), streams: {}, jobs: [], job: null, fast: null, actors: new Map(), tabs: new Map(), dones: [], midday: false, touched: false, rest: 0, listening: false, widening: 0, back: null, told: '', pace: 1, want: 0, lost: 0 });
    const now = clock(); this.at = now; this.next = now; this.liveAt = now; this.window = now; this.reported = { at: now, text: '' }; this.time = new Clock({ alone: meta.alone, left: meta.clock?.left, stopped: meta.clock?.stopped ?? null, ceiling: meta.ceiling ?? 1, now });
    this.grow = grow; if (grow) game = Game.open(game, { max: OPEN }); if (meta.pendingEra && game.state.editor) game.pendingEra = meta.pendingEra; this.know(meta); this.adopt(game); this.seq = this.journal.seq; this.absence = meta.absence || this.leaving();
  }
  know(meta) { this.owner = { id: meta.owner, name: meta.ownerName || 'Sindaco' }; }
  /** From now on the city is this object: at the start, and when the land needs a wider frame. */
  adopt(game) {
    this.off?.forEach(f => f()); if (this.game) carryBook(this.game, game); this.game = game; this.journal = journalOf(game); for (const s of Object.values(this.streams)) s.stream.follow(game); const on = (e, f) => game.on(e, f), brake = (why, always) => { if (this.time.brake(why, always, this.clock())) this.stopFast(WHY[why]); };
    this.off = [
      on('disaster', ({ phase }) => { if (phase !== 'start') return; if (game.state.speed > 1) game.setSpeed(1); brake('disastro'); }), on('offer', () => brake('scelta')), on('honour', () => brake('scelta')), on('work', e => { if (e.kind === 'choice') brake('scelta'); }),
      on('month', () => { const s = game.state, f = figures(game); if (!s.sandbox && (s.funds < 0 || s.funds + f.yearly_balance / 4 < 0)) brake('conti'); }), on('year', () => { if (!game.state.settings.autoBudget) { game.setSpeed(0); brake('bilancio', true); } }),
      on('scenario', ({ status }) => { if (status === 'won' || status === 'lost') { game.setSpeed(0); brake('scenario', true); } }), on('gameover', () => { game.setSpeed(0); brake('mandato', true); }), on('frame', e => { this.widening = e?.size || 0; }), on('land', () => { this.next = Math.min(this.next, this.clock() + LIMITS.afterCommand); this.touch(); }),
      this.journal.subscribe(e => this.noted(e)),
    ];
  }
  get front() { return this.lines.size > 0 && this.time.here(this.clock()) || this.jobs.length > 0 || !!this.job || !!this.saving; }

  // ---- turns
  /** An error of the game in the middle of a day: this copy can no longer be trusted, the last save can. */
  ill(e) { console.error(`città ${this.id}`, e); if (this.broken) return; this.broken = true; this.saving?.no(e); this.out({ t: 'broken', why: String(e?.message || e).slice(0, 80) }); }
  async turn(ms, now) {
    if (this.broken) return false;
    const g = this.game, s = g.state, was = this.time.turn(now); if (was) this.crossed(was); const { speed } = this.time.rate(s.speed, now), still = !speed || s.over || s.editor;
    // the calendar owes only the time in which somebody was there, and never more than a second of it
    const dt = Math.max(0, Math.min(1000, now - this.at)); this.at = now; if (still || this.fast || this.job?.holds) g.acc = 0; else { const due = dt * SPEEDS[speed], most = Math.max(DAY_MS * 4, BACKLOG * SPEEDS[speed]); g.acc += due; this.want += due; if (g.acc > most) { this.lost += g.acc - most; g.acc = most; } }
    this.report(now); this.measure(now); if (this.lines.size && now >= this.next) { this.tell(now); return true; }
    if (this.saving) return this.write(ms); if ((this.job || this.jobs.length) && now >= this.rest) { await this.work(ms); const used = this.clock() - now; if (used > ms) this.rest = this.clock() + used; return true; } // after a long job the others get as much
    const h = g.horizon, drawing = !!h?.want && (still && !this.fast && !this.midday && !this.time.held && !this.job?.holds ? !!h.idle(Math.min(h.pace, ms)) || !!h.job : (h.pump(Math.min(h.pace, ms)), false)); // while the clock stands still the land comes as soon as it is drawn
    if (g.utilitiesPending) { g.pumpUtilities(ms); return true; } if (this.job?.holds) return false;
    if (this.widening && !this.midday) { const size = this.widening; this.widening = 0; this.adopt(Game.widen(g, size)); this.next = now; return true; }
    if (this.fast) return this.hurry(ms); if (!this.midday) { if (still || g.acc < DAY_MS) return drawing; g.acc -= DAY_MS; this.midday = true; } // the day is paid for when it begins
    if (g.sim.step(ms)) { this.midday = false; this.time.day(now); } return true;
  }
  /** How much of the time that was due has really passed, over a few seconds. */
  measure(now) {
    if (now - this.window < WINDOW) return; const p = this.want > 0 ? Math.max(0, Math.min(1, 1 - this.lost / this.want)) : 1; this.window = now; this.want = this.lost = 0;
    const r = p > 0.97 ? 1 : Math.round(p * 20) / 20; if (r !== this.pace) { this.pace = r; this.cast('all', JSON.stringify(say.load(r))); }
  }
  /** A save always falls between two days, and is made in turns like everything else; meanwhile the commands of this city wait. */
  save() { if (this.saving) return this.saving.done; const q = this.saving = {}; q.done = new Promise((ok, no) => Object.assign(q, { ok, no })); return q.done; }
  write(ms) {
    const { game: g, saving: q } = this, t = this.clock(); if (this.midday) { if (g.sim.step(ms)) { this.midday = false; this.time.day(t); } return true; } if (!q.it) { q.it = g.saveSteps(); this.touched = false; }
    do { const { done, value } = q.it.next(); if (done) { this.saving = null; q.ok({ text: JSON.stringify(value), ...this.record() }); return true; } } while (this.clock() - t < ms); return true;
  }
  record() { const t = this.time; return { card: cardOf(this.game), clock: { left: Number.isFinite(t.left) ? t.left : null, stopped: t.stopped }, runs: t.runsAlone && !this.game.state.over && !this.game.state.editor, absence: this.absence, pendingEra: this.game.pendingEra || undefined }; }
  touch() { if (!this.touched) { this.touched = true; this.out({ t: 'touched' }); } }
  /** Now and then the main thread hears how the city is, to know when to save it and what to show in the list. */
  report(now, always) { if (!always && now - this.reported.at < 1000) return; this.reported.at = now; const { absence, ...r } = this.record(), text = JSON.stringify(r); if (text === this.reported.text) return; this.reported.text = text; this.out({ t: 'card', ...r }); }

  // ---- nobody there, and back
  leaving() { const s = this.game.state; return { day: s.totalDays, funds: s.funds, population: s.population, since: Date.now(), by: {}, events: [] }; }
  crossed(how) {
    const g = this.game, s = g.state; if (how === 'left') { this.absence ??= this.leaving(); this.back = null; return; }
    this.stopFast('è arrivato qualcuno'); const a = this.absence; this.absence = null; if (!a || (s.totalDays === a.day && !Object.keys(a.by).length)) return; const { stopped, left, alone } = this.time, why = stopped || (alone.mode === 'termine' && left <= 0 ? 'termine' : null);
    this.back = { days: s.totalDays - a.day, since: a.since, funds: Math.round(s.funds - a.funds), population: s.population - a.population, by: Object.entries(a.by).map(([name, q]) => ({ name, ...q })), events: a.events, stopped: why, ...(why ? { text: WHY[why] } : {}) }; this.touch(); this.next = this.clock();
  }
  noted(e) {
    if (this.listening) this.out({ t: 'entry', entry: copy(e) }); const a = this.absence; if (!a) return; if (e.actor) { if (!Object.hasOwn(a.by, e.actor) && Object.keys(a.by).length >= 12) return; const q = (a.by[e.actor] ??= { works: 0, spent: 0 }); q.works++; q.spent += Math.max(0, e.cost || 0); }
    else if (e.alarm || TURNING.has(e.kind)) { a.events.push({ date: e.date, text: e.text }); if (a.events.length > 20) a.events.shift(); }
  }

  // ---- commands
  /** The voice of an actor: a ceiling and a count of his own, one logbook for everybody. */
  voice(actor) {
    let v = this.actors.get(actor.id); if (v) return v; let name = actor.name, k = 1; const taken = new Set([...this.actors.values()].map(q => q.name)); while (taken.has(name)) name = `${actor.name} (${++k})`;
    if (this.actors.size > 200) this.actors.delete(this.actors.keys().next().value); const room = new Room({ getGame: () => this.game, host: { kind: 'server' }, guard: new Guard({ level: 'act' }) }), api = new CityApi(null, { room, actor: name }); this.actors.set(actor.id, v = { name: api.actor, api, purse: new Allowance({ clock: this.clock }) }); return v;
  }
  /** Puts a command in line. reply(result, undo) is called once. */
  order({ actor, name, input, why, tag, step, reply }) {
    if (this.jobs.filter(j => j.actor.id === actor.id).length >= WAITING) return reply(failed(name, 'busy', 'Troppi comandi in attesa.', 'Aspetta le risposte prima di mandarne altri.', 1000)); this.jobs.push({ actor, name, input, why, tag, step, reply, begun: false });
  }
  cancel(tag) { const k = this.jobs.findIndex(j => j.tag === tag); if (k >= 0) this.jobs.splice(k, 1); if (this.fast?.tag === tag) this.stopFast('chi l\'aveva chiesto se n\'è andato'); }
  async work(ms) {
    const j = this.job ||= this.jobs.shift(), { purse } = this.voice(j.actor), wait = j.begun ? 0 : purse.wait, t = this.clock(); let r; j.begun = true;
    if (wait) r = failed(j.name, 'busy', 'Stai chiedendo troppo lavoro al server.', `Riprova fra ${(wait / 1000).toFixed(1)} secondi.`, wait);
    else { try { j.step ||= this.begin(j); r = await j.step(ms); } catch (e) { try { r = known(j.name, e); } catch { console.error('errore in un comando', j.name, e); r = failed(j.name, 'internal', 'Il comando si è interrotto per un errore del gioco, non tuo.'); } } purse.spend(this.clock() - t); }
    if (r === undefined) return; this.job = null; if (r !== true) j.reply(r); // true: the answer comes later
  }
  /** The gate, and then the way the command is carried out: a function called once a turn until it returns the answer. */
  begin(j) {
    const { actor, name } = j, { command, value } = authorize(actor, name, j.input), { api } = this.voice(actor), from = this.journal.seq;
    const end = r => { if (j.why) for (const e of this.journal.list) if (e.seq > from && e.actor) e.why = j.why; if (r.ok || r.data) { this.touch(); if (command.kind === 'write') { this.next = Math.min(this.next, this.clock() + LIMITS.afterCommand); r.shown = true; } } return r; };
    if (name === 'advance') return () => this.advance(j, value); if (name === 'speed') return () => { this.setSpeed(value.value); this.touch(); return { ok: true, command: name, data: { speed: this.game.state.speed } }; };
    if (command.kind === 'read' || command.peek?.(value)) return ms => { if (this.game.utilitiesPending && !this.game.pumpUtilities(ms)) return undefined; return api.run(name, value); };
    if (name === 'batch') return this.batch(j, value, api, end);
    return async () => { const r = end(await api.run(name, value)); if (this.grow && name === 'land' && r.ok && !this.game.state.editor) this.adopt(Game.open(this.game, { max: OPEN })); return r; }; // founded: from now on the land may grow
  }
  /** One job after the other, a few milliseconds a turn. The calendar of this city waits, the other cities do not. */
  batch(j, { jobs, on_error: rule }, api, end) {
    const all = { total_cost: 0, yearly_cost: 0, done: 0, of: jobs.length, changed: 0, complete: false, errors: [], warnings: [] }; let k = 0, tried = rule !== 'none', stopped; j.holds = true;
    return async ms => {
      const t = this.clock(); if (!tried) { tried = true; const r = await api.run('batch', { jobs, on_error: 'none', dry_run: true }); if (!r.ok) return r; if (r.data.errors.length) { const e = r.data.errors[0]; return failed(j.name, 'refused', `Non ho fatto nulla: il lavoro ${e.index + 1} di ${jobs.length} non è possibile. ${e.error}`, e.hint); } return undefined; }
      while (k < jobs.length && stopped === undefined) {
        const index = k++; let r; try { authorize(j.actor, 'build', jobs[index]); r = await api.run('batch', { jobs: [jobs[index]], on_error: 'continue' }); } catch (e) { r = known(j.name, e); }
        const d = r.data; if (d?.done) { all.done++; all.total_cost += d.total_cost; all.yearly_cost += d.yearly_cost || 0; all.changed += d.changed; if (d.warnings.length && all.warnings.length < 10) all.warnings.push({ index, warning: d.warnings[0].warning }); }
        else { const e = d?.errors[0] || { tool: jobs[index].tool, error: r.error?.message, hint: r.error?.hint }; if (all.errors.length < 20) all.errors.push({ ...e, index }); if (rule !== 'continue') stopped = index; } if (this.clock() - t >= ms) break;
      }
      if (k < jobs.length && stopped === undefined) return undefined; all.complete = all.done === jobs.length; if (!all.yearly_cost) delete all.yearly_cost; return end({ ok: true, command: 'batch', data: { funds: Math.round(this.game.state.funds), ...all, ...(stopped !== undefined && rule === 'stop' ? { stopped_at: stopped } : {}) } });
    };
  }
  setSpeed(v) { const s = this.game.state; if (s.over || s.editor) return; this.journal.as(this.owner.name, () => this.game.setSpeed(v)); }

  // ---- days asked for by a program, when nobody is there
  advance(j, { days, until, condition }) {
    const g = this.game, s = g.state, no = (code, m, h) => failed('advance', code, m, h), max = days ?? (until || condition ? 360 : 30); if (s.editor) return no('refused', 'Non disponibile nell\'editor del terreno'); if (s.over) return no('refused', 'La partita è finita');
    if (this.time.here(this.clock())) return no('not_allowed', 'In città c\'è qualcuno: il calendario lo muove il sindaco.', 'Costruisci pure; i giorni passano da soli, e changes dice che cosa succede.'); if (this.time.held) return no('busy', WHY[this.time.held] || 'Il calendario è fermo.', undefined, 5000); if (this.fast) return no('busy', 'Un altro advance è in corso.', 'Aspetta che finisca.');
    const reached = () => { const v = METRICS[condition.metric].get(g); return condition.op === '>=' ? v >= condition.value : v <= condition.value; };
    this.fast = { j, max, until, condition, reached, from: this.journal.mark(figures(g)), start: s.totalDays, seq: this.journal.seq, began: this.clock(), month: s.month, year: s.year, why: condition && reached() ? 'condizione già vera' : null, tag: j.tag }; return true;
  }
  stopFast(why) { if (this.fast) this.fast.why ||= why; }
  hurry(ms) {
    const f = this.fast, g = this.game, s = g.state; f.why ||= this.time.held ? WHY[this.time.held] : null; if (f.why && !this.midday) return this.rested(); const t = this.clock(); this.midday = true; const day = g.sim.step(ms); this.voice(f.j.actor).purse.spend((this.clock() - t) / 10); if (!day) return true; this.midday = false; // only a tenth: these days have the lowest place in line
    const turning = f.until === 'event' && this.journal.list.find(e => e.seq > f.seq && (e.alarm || TURNING.has(e.kind)) && !(e.kind === 'disaster' && e.phase === 'end')), month = s.month !== f.month, year = s.year !== f.year; f.month = s.month;
    f.why ||= s.over ? 'il mandato è finito' : f.until === 'month' && month ? 'fine del mese' : f.until === 'year' && year ? 'fine dell\'anno' : turning ? `evento: ${turning.text}` : f.condition && month && f.reached() ? 'condizione raggiunta' : null;
    if (f.why || s.totalDays - f.start >= f.max) return this.rested(); if (this.clock() - f.began > PATIENCE) { f.late = true; f.why = 'tempo di risposta esaurito: chiama ancora advance per i giorni che mancano'; return this.rested(); } return true;
  }
  rested() {
    const f = this.fast, g = this.game, s = g.state, n = s.totalDays - f.start; if (g.utilitiesPending && !g.pumpUtilities(4)) return true; this.fast = null; this.touch();
    f.j.reply({ ok: true, command: 'advance', data: { days: n, stopped_by: f.why || 'giorni richiesti trascorsi', ...(f.late ? { days_left: f.max - n } : {}), ...(f.condition ? { condition_met: f.reached() } : {}), date: dateOf(s), ...changesSince(g, f.from, 25) } }); return true;
  }

  // ---- lines
  you({ who, role }) { return { id: who.id, name: who.name, ...(role === 'visitor' ? { visitor: true } : {}), ...(role === 'mayor' ? { mayor: true } : {}), seats: role === 'mayor' ? SEATS : [], undo: this.undos(who) }; }
  undos(who) { const n = this.actors.get(who.id)?.name; return n === undefined ? 0 : this.game.undoStack.filter(e => e.actor === n && this.game.undoable(e)).length; }
  people(visitor) { const now = this.clock(), at = new Map(); for (const l of this.lines.values()) if (l.look) at.set(l.who.id, l.look); const { alone, ...clock } = this.time.report(this.game.state.speed, now); return say.people(Object.fromEntries(SEATS.map(k => [k, this.owner])), this.time.people(now).filter(p => p.here).map(({ id, name }) => ({ id, name, ...at.get(id) })), { ...clock, ...(visitor ? {} : { alone }) }); }
  group(name) { return (this.streams[name] ||= { stream: new CityStream(this.game, { audience: name }), ring: new Ring(LIMITS.ring) }); }
  of(name) { return [...this.lines.values()].filter(l => name === 'all' || l.group === name); }
  join({ line, who, role, tab, epoch, since }) {
    const group = role === 'visitor' ? 'visitors' : 'members', { stream, ring } = this.group(group), now = this.clock(), l = { line, who, role, tab: `${who.id}:${tab}`, group, maps: [] };
    this.show(group, true); this.lines.set(line, l); if (role !== 'visitor') this.time.join(line, who.id, who.name); const missed = stream.knows(epoch) && since !== undefined ? ring.after(since, stream.rev) : null;
    if (missed) { this.to(l, JSON.stringify({ ...say.same(stream.rev, epoch, this.you(l)), people: this.people(role === 'visitor') })); for (const p of missed) this.out({ t: 'to', line, ...p }); } else this.whole(l); if (this.pace < 1) this.to(l, JSON.stringify(say.load(this.pace))); this.next = Math.min(this.next, now + LIMITS.frameEvery); this.told = '';
  }
  whole(l) {
    if (typeof l === 'number' && !(l = this.lines.get(l))) return; const { stream } = this.group(l.group), { t: _, ...people } = this.people(l.role === 'visitor'); this.to(l, JSON.stringify({ ...stream.whole(), you: this.you(l), people }), { whole: true });
    for (const k of l.maps) this.to(l, JSON.stringify(stream.map(k))); if (l.group === 'members') this.to(l, JSON.stringify(say.log(this.journal.list.slice(-50).map(entry), true)));
  }
  leave(line) {
    const l = this.lines.get(line); if (!l) return; this.lines.delete(line); this.time.leave(line, this.clock()); this.gather(l.group);
  }
  gather(group) { this.streams[group]?.stream.watch([...new Set(this.of(group).flatMap(l => l.maps))]); }
  to(l, text, more) { this.out({ t: 'to', line: l.line, ...this.pack(text), ...more }); }
  cast(group, text) { const p = this.pack(text); for (const g of group === 'all' ? ['members', 'visitors'] : [group]) if (this.of(g).length) this.out({ t: 'cast', group: g, ...p }); return p; }
  /** What has changed, to who follows this stream. */
  show(group, live) {
    const { stream, ring } = this.group(group), f = stream.frame({ live }); if (f) { const p = this.cast(group, JSON.stringify(f)); ring.push(stream.rev, p); }
    for (const m of stream.maps()) { const who = this.of(group).filter(l => l.maps.includes(m.layer)); if (!who.length) continue; const p = this.pack(JSON.stringify(m)); this.out({ t: 'cast', group, lines: who.map(l => l.line), ...p }); }
  }
  tell(now) {
    this.next = now + LIMITS.frameEvery; const live = now >= this.liveAt; if (live) this.liveAt = now + LIMITS.liveEvery; for (const g in this.streams) if (this.of(g).length) this.show(g, live);
    const fresh = this.journal.list.filter(e => e.seq > this.seq); this.seq = this.journal.seq; if (fresh.length && this.of('members').length) this.cast('members', JSON.stringify(say.log(fresh.map(entry))));
    for (const d of this.dones.splice(0)) d(); const text = JSON.stringify(this.people()); if (text !== this.told || this.back) { this.told = text; this.cast('members', this.back ? JSON.stringify({ ...this.people(), back: this.back }) : text); this.back = null; if (this.of('visitors').length) this.cast('visitors', JSON.stringify(this.people(true))); }
  }

  /** A message of a page, already cleaned. */
  hear(m) {
    const l = this.lines.get(m.line); if (!l) return; const now = this.clock(), mayor = l.role === 'mayor';
    switch (m.t) {
      case 'seen': return this.time.seen(m.line, now); case 'away': return this.time.hide(m.line); case 'look': l.look = { x: m.x, y: m.y }; return;
      case 'clock': if (!mayor) return; if (m.pause === undefined) { this.setSpeed(m.speed); if (m.speed) this.time.halt(l.who.id, l.who.name, false, true); } else this.time.halt(l.who.id, l.who.name, m.pause, mayor); this.touch(); this.next = Math.min(this.next, now + LIMITS.afterCommand); return;
      case 'watch': { const old = l.maps; l.maps = m.layers; this.gather(l.group); for (const k of m.layers) if (!old.includes(k)) this.to(l, JSON.stringify(this.group(l.group).stream.map(k))); return; }
      case 'cmd': return this.command(l, m); case 'ask': return this.order({ actor: this.actor(l), name: 'ask', reply: r => this.reply(l.line, l.tab, say.answer(m.n, r)), ...this.asked(l, m) });
    }
  }
  actor({ who, role }) { return { id: who.id, name: who.name, role }; }
  /** A number that comes again is answered, not executed. */
  command(l, { n, name, input, why }) {
    let T = this.tabs.get(l.tab); if (!T) { if (this.tabs.size >= TABS) this.tabs.delete(this.tabs.keys().next().value); this.tabs.set(l.tab, T = new Map()); } const old = T.get(n); if (old) { if (old.text) this.to(l, old.text); return; } const e = { text: null }; T.set(n, e); if (T.size > LIMITS.results) T.delete(T.keys().next().value);
    this.order({ actor: this.actor(l), name, input, why, reply: r => {
      const { shown, ...result } = r, send = rev => { e.text = JSON.stringify(say.done(n, result, rev, this.undos(l.who))); this.reply(l.line, l.tab, e.text); }; if (r.error?.code === 'busy') T.delete(n); // not executed: the same number may try again
      if (shown) this.dones.push(() => send(this.group(l.group).stream.rev)); else send();
    } });
  }
  /** To the line that asked or, when it has dropped meanwhile, to the one the same page has now. */
  reply(line, tab, m) { const l = this.lines.get(line) || [...this.lines.values()].find(q => q.tab === tab); if (l) this.to(l, typeof m === 'string' ? m : JSON.stringify(m)); }
  /** Questions of the interface. The answers of the API layer already speak in names. */
  asked(l, m) {
    const g = this.game, w = g.world, ok = data => ({ ok: true, data: copy(data) }), names = q => { if (q && Number.isFinite(q.x)) { q.x -= w.ox; q.y -= w.oy; } return q; };
    const run = {
      tile: () => { const p = w.ox || w.oy ? w.toPlace(m.x, m.y) : m, q = copy(g.query(p.x, p.y)); if (!q) return failed('ask', 'refused', 'Fuori dalla mappa'); names(q); if (q.building) { names(q.building); if (l.role === 'visitor') q.building = Object.fromEntries(PUBLIC_BUILDING.filter(k => k in q.building).map(k => [k, q.building[k]])); } return ok(q); },
      digest: () => { this.show(l.group, true); const { stream } = this.group(l.group); return ok({ rev: stream.rev, digest: stream.digest() }); }, council: () => ok(g.sim.council()), quote: () => ok(g.sim.dealQuote(m.side, m.kind, m.dir)), honours: () => ok(g.sim.honours.report()), works: () => ok(g.sim.works.list().map(({ b, ...q }) => ({ ...q, building: b.id }))),
      person: () => { const p = copy(g.sim.modern.citizen(String(m.id))); if (p) { names(p.home); names(p.work); for (const q of p.day || []) names(q); } return ok(p); },
      diagnosis: () => (m.x === undefined ? this.voice(this.actor(l)).api.run('problems', { limit: 10 }) : run.tile()),
    };
    return { step: ms => { if (l.role === 'visitor' && m.q !== 'tile' && m.q !== 'digest') return failed('ask', 'not_allowed', 'Sei in visita: questo lo sa solo chi governa.'); if (g.utilitiesPending && m.q !== 'digest' && !g.pumpUtilities(ms)) return undefined; return run[m.q](); } };
  }
  setMeta(meta) { this.know(meta); this.time.ceiling = meta.ceiling ?? 1; if (JSON.stringify(meta.alone) !== JSON.stringify(this.time.alone)) this.time.setAlone(meta.alone); this.told = ''; this.report(this.clock(), true); }
  hold(why) { this.time.held = why || null; }
  dispose() { this.saving?.no(new Error('la città si chiude')); this.off?.forEach(f => f()); for (const s of Object.values(this.streams)) s.stream.dispose(); }
}
const entry = ({ seq, kind, date, text, actor, x, y, cost, tone, why }) => ({ seq, kind, date, text, ...(actor ? { by: actor } : {}), ...(x === undefined ? {} : { x, y }), ...(cost ? { cost } : {}), ...(tone && tone !== 'neutral' ? { tone } : {}), ...(why ? { why } : {}) });

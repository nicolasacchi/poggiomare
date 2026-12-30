// One city in play, inside a worker: its calendar, the commands of whoever may give them, and what is told to who is looking.
// Work is done in turns of a few milliseconds (scheduler.mjs). Inside a turn nothing waits for a timer or for the disk, so nothing can come in between.
import { Game } from '../src/core/game.js';
import { DAY_MS, SPEEDS } from '../src/core/constants.js';
import { WIDEST } from '../src/core/frame.js';
import { METRICS } from '../src/core/scenarios.js';
import { CityApi, Room, ApiError, REGISTRY, validate, journalOf, carryBook, TURNING } from '../src/api/index.js';
import { placeFacts, todayFacts, quotesOf, personFacts, ribbons } from '../src/api/facts.js';
import { shifted, nameOut } from '../src/api/names.js';
import { obj, int, TILE } from '../src/api/schema.js';
import { problemSteps } from '../src/api/problems.js';
import { centreOf } from '../src/api/sites.js';
import { DEPARTMENTS, DEPT_IDS, concerns } from '../src/core/council/departments.js';
import { Council } from '../src/core/council/council.js';
import { monthOf } from '../src/core/council/ledger.js';
import { figures, dateOf, changesSince } from '../src/api/look.js';
import { CityStream, Ring } from '../src/net/city-stream.js';
import { LIMITS, PUBLIC_BUILDING, say } from '../src/net/city-protocol.js';
import { cityOf } from '../src/net/protocol.js';
import { followRegion, snapshotOf, joinError, lastRead } from '../src/core/region.js';
import { Clock } from './clock.mjs';
import { Allowance } from './scheduler.mjs';
import { authorize, theirs, tableInput, payers, Purse, TABLE } from './gate.mjs';
import { listed, halfway } from './commands.mjs';
import { needs, free as freeNow, size as gb } from './memory.mjs';
import { Proposals, sameAs } from './proposals.mjs';
import { textSteps } from '../src/core/save.js';
import { Voices, apart, lineApart, said } from './keys.mjs';
import { cardOf } from './card.mjs';
import { ready, summary } from '../src/core/life/index.js';
import * as filming from '../src/core/life/film.js';
import { running } from '../src/core/life/challenge.js';
import { onlyThose } from '../src/core/life/politics.js';

const BACKLOG = 1000, WINDOW = 5000, WAITING = 60, TABS = 40, PATIENCE = 45000, HEAVY = 320 << 20; // letters of a save: beyond this the land stops, because a text has a longest length
export const SEATS = DEPT_IDS;
/** Steps each person can take back; what is computed for programs at most once a month of the calendar covers at most so many tiles a side. */
const STEPS = 20, SIDE = 128, NONE = new Set(['Sindaco', 'sindaco']), WINDOW_SCHEMA = obj({ x0: int('Colonna', ...TILE), y0: int('Riga', ...TILE), x1: int('Colonna', ...TILE), y1: int('Riga', ...TILE) }, ['x0', 'y0', 'x1', 'y1']);
const WHY = { nessuno: 'Non c’era nessuno.', termine: 'Il tempo stabilito è finito.', disastro: 'È cominciato un disastro.', scelta: 'C’è una scelta da fare.', conti: 'I conti stanno per andare in rosso.', bilancio: 'C’è il bilancio di gennaio da approvare.', scenario: 'Lo scenario è finito.', mandato: 'Il mandato è finito.', disco: 'Il server non riesce a scrivere sul disco.', chiusura: 'Il server si è riavviato.' };
const MOVING = 'La città si sta spostando: riprova fra un momento.';
const copy = v => JSON.parse(JSON.stringify(v ?? null)), failed = (name, code, message, hint, wait) => ({ ok: false, command: name, error: { code, message, ...(hint ? { hint } : {}), ...(wait ? { wait } : {}) } });
const known = (name, e) => { if (e instanceof ApiError || e?.code && e.hint !== undefined) return { ok: false, command: name, error: { code: e.code, message: e.message, ...(e.hint ? { hint: e.hint } : {}), ...(e.extra || {}) } }; throw e; };

/** What will be told to who comes back: the last twenty things. A disaster that is over takes the place of its beginning, and what happens again is counted. */
export function happened(events, { date, text, phase }) {
  const drop = q => { const k = events.findLastIndex(q); return k < 0 ? null : events.splice(k, 1)[0]; }; if (phase === 'end') drop(e => e.phase === 'start' && e.text.split(':')[0] === text.split(':')[0]);
  const old = drop(e => e.text === text), n = old ? (old.n || 1) + 1 : 1; events.push({ date, text, ...(phase === 'start' ? { phase } : {}), ...(n > 1 ? { n } : {}) }); if (events.length > 20) events.shift();
}
/** What counts as playing a challenge: changes of the city, not seats, words or the clock. */
const PLAYED = new Set(['command', 'undo', 'policy', 'money', 'life']);
export class City {
  /** out(message): to the main thread. pack(text): what travels, already compressed. packLater: the same beside the game, a promise, for whole pictures. clock: milliseconds that never go back. */
  constructor({ id, game, meta = {}, out = () => {}, pack = text => ({ text }), packLater = null, clock = () => performance.now(), grow = true, land = WIDEST, free = freeNow }) {
    Object.assign(this, { id, land, free, out, pack, packLater, moving: null, clock, lines: new Map(), streams: {}, jobs: [], job: null, fast: null, actors: new Map(), tabs: new Map(), dones: [], midday: false, touched: false, rest: 0, listening: false, widening: 0, back: null, told: '', pace: 1, want: 0, lost: 0, council: new Council(meta, meta.books), props: new Proposals(undefined, meta.books?.asked), waiters: [], surveys: new Map(), signing: null });
    const now = clock(); this.at = now; this.next = now; this.liveAt = now; this.window = now; this.reported = { at: now, text: '' }; this.time = new Clock({ alone: meta.alone, left: meta.clock?.left, stopped: meta.clock?.stopped ?? null, ceiling: meta.ceiling ?? 1, now });
    this.grow = grow; if (grow) game = Game.open(game, { max: land }); if (meta.pendingEra && game.state.editor) game.pendingEra = meta.pendingEra; this.played = { people: 0, programs: 0, models: [], ...meta.books?.played }; this.know(meta); this.adopt(game); this.signed(); this.governed(meta.office?.id); this.plots(); this.result(); this.inGulf(meta.gulf || { view: null, pasts: [] }); this.seq = this.shot = this.journal.seq; this.absence = meta.absence || this.leaving();
    if (meta.kept) { this.props.take(meta.kept.props); this.sift(); for (const [who, name] of meta.kept.pauses) if (this.council.isIn(who)) { this.time.pauses.set(who, name); this.time.gone.set(who, now); } }
  }
  know(meta) { this.council.know(meta); if (this.game) this.council.sit(this.game.state); this.owner = this.council.owner; this.signed(); this.filmed = meta.film !== false; if (!this.filmed) this.refilm(); }
  /** The film no longer has what the memory of the recorder goes on from (switched off, or a record not written): the next one is a whole picture. */
  refilm() { this.reel = undefined; this.shooting = null; }

  // ---- docs/VITA.md: what the main thread has to know of districts, votes, film and challenge
  /** A vote may have changed who governs: departments nobody holds change hands, and the record of the city says so too. told: who the record says. */
  governed(told) { const C = this.council, was = C.mayor.id; C.sit(this.game.state); const o = C.office, now = o?.id ?? null; if (C.mayor.id !== was) this.moved(() => {}, was); if ((told ?? null) !== now || this.officer !== undefined && this.officer !== now) this.out({ t: 'office', office: o ? { ...(o.id ? { id: o.id } : {}), name: o.name, until: o.until, ...(o.rival ? { rival: true } : {}) } : null }); this.officer = now; }
  /** Districts entrusted to somebody that are no longer there: at the start, after a return to an old version, and at the end of each month, when a deletion can no longer be undone. */
  plots() { const alive = new Set((this.game.state.districts?.list || []).map(d => d.id)), C = this.council, all = [...[...C.areas.values()].map(a => a.ids), ...[...C.keys.values()].map(k => k.areas || [])].flat(); if (all.some(d => !alive.has(d))) this.out({ t: 'areas', alive: [...alive] }); }
  /** The first district taken back leaves no slot, and numbers start again: a grant must not wait for the new one. */
  sweep({ of }) { if (of !== 'districts' || this.game.state.districts) return; const l = [...this.council.areas.values()], k = [...this.council.keys.values()].filter(q => q.areas?.length); if (l.some(a => a.ids.length) || k.length) this.out({ t: 'areas', alive: [] }); for (const a of l) a.ids = []; for (const q of k) q.areas = []; }
  /** What a firm gave in secret is signed with the name of the mayor in the save, which stays the same when the city is given to somebody else. Whoever has it now did not take that money: neither reads of it nor pays for it whole. */
  signed() {
    const s = this.game?.state, L = s?.legality, me = this.owner.id; if (!L || !me || !L.traces?.length && L.hand === undefined) return; if (L.hand !== undefined && L.hand !== me) { const name = String(s.mayor ?? '').slice(0, 80); L.traces = (L.traces ?? []).map(q => (q.by === name ? { ...q, by: '' } : q)); }
    if (L.traces?.length) L.hand = me; else delete L.hand;
  }
  /** Who has left the city leaves the lists of the vote and the office: at the end of each month, and on the days when a vote may come, or a town could choose somebody who is no longer there. */
  onlyHere() { const C = this.council; onlyThose(this.game.state, id => (id[0] === 'k' && C.keys.has(id.slice(1)) ? !!C.key({ key: id.slice(1) }) : C.isIn(id))); this.governed(this.officer); }
  dawn() { this.signed(); const { politics: p, totalDays } = this.game.state; if (p?.on && p.next <= totalDays + 1) this.onlyHere(); }
  monthly() { this.onlyHere(); this.plots(); if (ready('film') && this.filmed && !this.game.state.editor) this.shooting = filming.record(this.game, this.reel, this.journal.list.filter(e => e.seq > this.shot && !e.actor)); }
  /** A record of the film, in slices between two days. A film that fails is a month without film: the city goes on. */
  shoot(ms) {
    const t = this.clock(); try { do { const { done, value: r } = this.shooting.next(); if (!done) continue; this.shooting = null; this.shot = this.journal.seq; if (r) { this.reel = r.last; this.out({ t: 'film', day: this.game.state.totalDays, whole: !!r.whole, bytes: r.bytes }); } return true; } while (this.clock() - t < ms); } catch (e) { console.error(`città ${this.id}: ripresa del film non riuscita`, e); this.shooting = null; this.reel = undefined; /* the next one is a whole picture */ } return true;
  }
  /** The end of a challenge goes to the board of the server, once: who played is read from what was done, not from what is said. */
  result() {
    const c = this.game.state.challenge; if (!c?.done || this.sentResult) return; this.sentResult = true; const { people, programs, models } = this.played;
    this.out({ t: 'result', row: { month: c.month, version: c.version, score: c.done.score, won: c.done.won, days: c.done.day, attempt: c.attempt, late: c.late, who: people && programs ? 'mixed' : programs ? 'programs' : 'people', name: this.game.state.mayor, models } });
  }
  /** From now on the city is this object: at the start, and when the land needs a wider frame. */
  adopt(game) {
    this.off?.forEach(f => f()); if (this.game) carryBook(this.game, game); this.game = game; game.undoMost = STEPS * 40; this.surveys.clear(); this.journal = journalOf(game); for (const s of Object.values(this.streams)) s.stream.follow(game); const on = (e, f) => game.on(e, f), brake = (why, always) => { if (this.time.brake(why, always, this.clock())) { this.braked = game.state.totalDays; this.stopFast(WHY[why]); } };
    this.off = [
      on('disaster', ({ phase }) => { if (phase !== 'start') return; if (game.state.speed > 1) game.setSpeed(1); brake('disastro'); }), on('day', () => this.props.expire(game.state.totalDays)), on('offer', () => brake('scelta')), on('matter', e => { if (e.op === 'open' && e.urgency > 1) brake('scelta'); if (e.op === 'default') this.unanswered(e); }), on('honour', () => brake('scelta')), on('work', e => { if (e.kind === 'choice') brake('scelta'); }),
      on('life', e => this.sweep(e)), on('month', () => { this.monthEnd = true; const s = game.state, f = figures(game); if (!s.sandbox && (s.funds < 0 || s.funds + f.yearly_balance / 4 < 0)) brake('conti'); }), on('year', () => { if (!game.state.settings.autoBudget) { game.setSpeed(0); brake('bilancio', true); } }),
      on('scenario', ({ status }) => { if (status === 'won' || status === 'lost') { game.setSpeed(0); brake('scenario', true); } }), on('gameover', () => { game.setSpeed(0); brake('mandato', true); }), on('frame', e => { this.widening = e?.size || 0; }), on('land', () => { this.next = Math.min(this.next, this.clock() + LIMITS.afterCommand); this.touch(); }),
      this.journal.subscribe(e => this.noted(e)), ribbons(game),
    ];
  }
  get front() { return this.lines.size > 0 && this.time.here(this.clock()) || this.jobs.length > 0 || !!this.job || !!this.saving || !!this.finishing; }

  // ---- turns
  /** An error of the game in the middle of a day: this copy can no longer be trusted, the last save can. */
  ill(e) { console.error(`città ${this.id}`, e); if (this.broken) return; this.broken = true; this.saving?.no(e); this.out({ t: 'broken', why: String(e?.message || e).slice(0, 80) }); }
  async turn(ms, now) {
    if (this.broken) return false; if (this.still) return this.saving ? this.write(ms) : false;
    const g = this.game, s = g.state, was = this.time.turn(now); if (was) this.crossed(was); const { speed } = this.time.rate(s.speed, now), still = !speed || s.over || s.editor;
    // the calendar owes only the time in which somebody was there, and never more than a second of it
    const dt = Math.max(0, Math.min(1000, now - this.at)); this.at = now; if (still || this.fast || this.job?.holds) g.acc = 0; else { const due = dt * SPEEDS[speed], most = Math.max(DAY_MS * 4, BACKLOG * SPEEDS[speed]); g.acc += due; this.want += due; if (g.acc > most) { this.lost += g.acc - most; g.acc = most; } }
    this.wakeUp(now); this.gulfTurn(now); if (this.gulf?.waits) await this.gulfAnswer(now); this.report(now); this.measure(now); if (this.draw(ms)) return true; if (this.lines.size && now >= this.next && !this.painting) { this.tell(now); return true; }
    if (this.moving) return this.move(ms); if (this.shooting) return this.shoot(ms); if (this.saving) return this.write(ms); if ((this.job || this.jobs.length) && now >= this.rest && !this.gulf?.waits) { await this.work(ms); const used = this.clock() - now; if (used > ms) this.rest = this.clock() + used; return true; } // after a long job the others get as much
    if (this.finishing && !this.job && !this.jobs.length && !this.fast && !this.midday && !(this.lines.size && (this.dones.length || this.painting))) { this.still = true; this.report(now, true); this.finishing(); this.finishing = null; return true; }
    const h = g.horizon, drawing = !!h?.want && (still && !this.fast && !this.midday && !this.time.held && !this.job?.holds ? !!h.idle(Math.min(h.pace, ms)) || !!h.job : (h.pump(Math.min(h.pace, ms)), false)); // while the clock stands still the land comes as soon as it is drawn
    if (g.utilitiesPending) { g.pumpUtilities(ms); return true; } if (this.job?.holds) return false;
    if (this.widening && !this.midday) { const size = this.widening; this.widening = 0; if (!this.fits(size)) return true; this.moving = Game.widenSteps(g, size); return true; }
    if (this.fast) return this.hurry(ms); if (!this.midday) { if (still || g.acc < DAY_MS) return drawing; g.acc -= DAY_MS; this.midday = true; this.dawn(); } // the day is paid for when it begins
    if (g.sim.step(ms)) { this.midday = false; this.dayDone(); this.time.day(now); } return true;
  }
  dayDone() { if (this.monthEnd) { this.monthEnd = false; this.monthly(); } if (this.game.state.challenge) this.result(); }
  /** How much of the time that was due has really passed, over a few seconds. */
  measure(now) {
    if (now - this.window < WINDOW) return; const p = this.want > 0 ? Math.max(0, Math.min(1, 1 - this.lost / this.want)) : 1; this.window = now; this.want = this.lost = 0;
    const r = p > 0.97 ? 1 : Math.round(p * 20) / 20; if (r !== this.pace) { this.pace = r; this.cast('all', JSON.stringify(say.load(r))); }
  }
  /** Is there memory for this frame, with the land open to its borders and the town grown as much? If not, the land ends here until the city is opened again, and the newspaper says so as at any other limit. */
  fits(frame) {
    const g = this.game, w = g.world, k = (frame / w.size) ** 2, now = { land: w.tiles, area: g.sim.lots, buildings: w.buildings.size }, need = needs({ land: frame * frame, area: Math.min(frame * frame, now.area * k), buildings: now.buildings * k }) - needs(now) + needs(now) / 2, have = this.free(); // while it moves, both copies are there
    if (need <= have) return true; this.halt(`servirebbero ${gb(need)} per una terra di ${frame} caselle, liberi ${gb(have)}`); return false;
  }
  halt(why) { const h = this.game.horizon; if (!h || h.halted) return; console.error(`città ${this.id}: la terra si ferma a ${this.game.world.w} x ${this.game.world.h}, ${why}`); h.halted = true; h.tell(); h.date(); this.touch(); }
  /** The city in a wider frame, made in turns: meanwhile it can be looked at, but nothing changes it. */
  move(ms) {
    const t = this.clock(); do { const { done, value: g } = this.moving.next(); if (done) { this.moving = null; g.acc = this.game.acc; g.state.speed = this.game.state.speed; this.adopt(g); this.next = t; return true; } } while (this.clock() - t < ms); return true;
  }
  /** A save always falls between two days, and is made in turns like everything else; meanwhile the commands of this city wait. */
  save() { this.signed(); if (this.saving) return this.saving.done; const q = this.saving = {}; q.done = new Promise((ok, no) => Object.assign(q, { ok, no })); return q.done; }
  /** Before the city closes with people in it: what they have asked is carried out and answered, the day that has begun ends (with its month: the vote, the picture for the film), then this copy stands still and
   * can only be saved. Resolves at that moment with what no save holds, the proposals and the pauses, for the copy that goes on elsewhere; go() takes it back. */
  finish() { this.stopFast(MOVING); this.wakeUp(Infinity); return new Promise(ok => { this.finishing = () => ok({ kept: { props: this.props.carry(), pauses: [...this.time.pauses] } }); }); }
  go() { this.still = false; this.finishing = null; this.at = this.clock(); }
  write(ms) {
    const { game: g, saving: q } = this, t = this.clock(); if (this.midday) { if (g.sim.step(ms)) { this.midday = false; this.dayDone(); this.time.day(t); } return true; } if (!q.it) { q.it = g.saveSteps(); this.touched = false; }
    do { const { done, value } = q.it.next(); if (done && !q.texts) { q.texts = true; q.it = textSteps(value); } else if (done) { this.saving = null; if (value.length > HEAVY) this.halt('il salvataggio è già troppo grande'); q.ok({ text: value, ...this.record(), read: lastRead(this.game) }); return true; } } while (this.clock() - t < ms); return true;
  }
  record() { const t = this.time; return { card: cardOf(this.game), clock: { left: Number.isFinite(t.left) ? t.left : null, stopped: t.stopped }, runs: t.runsAlone && !this.game.state.over && !this.game.state.editor, absence: this.absence, pendingEra: this.game.pendingEra || undefined, books: { ...this.council.record(this.game.state), asked: this.props.seq, ...(this.game.state.challenge ? { played: this.played } : {}) } }; }
  touch() { if (!this.touched) { this.touched = true; this.out({ t: 'touched' }); } }
  /** Now and then the main thread hears how the city is, to know when to save it and what to show in the list. */
  report(now, always) { if (!always && now - this.reported.at < 1000) return; this.reported.at = now; const { absence, books, ...r } = this.record(), text = JSON.stringify(r); if (text === this.reported.text) return; this.reported.text = text; this.out({ t: 'card', ...r }); }

  // ---- nobody there, and back
  leaving() { const s = this.game.state; return { day: s.totalDays, funds: s.funds, population: s.population, since: Date.now(), by: {}, events: [] }; }
  crossed(how) {
    const g = this.game, s = g.state; if (how === 'left') { this.absence ??= this.leaving(); this.back = null; return; }
    this.stopFast('è arrivato qualcuno'); const a = this.absence; this.absence = null; if (!a || (s.totalDays === a.day && !Object.keys(a.by).length)) return; const { stopped, left, alone } = this.time, /* a program may have gone on after the brake */ held = s.totalDays <= (this.braked ?? s.totalDays) + 1, why = (held && stopped) || (alone.mode === 'termine' && left <= 0 ? 'termine' : null);
    this.back = { days: s.totalDays - a.day, since: a.since, funds: Math.round(s.funds - a.funds), population: s.population - a.population, by: Object.entries(a.by).map(([name, q]) => ({ name, ...q })), events: a.events, ...this.lifeOf(a), stopped: why, ...(why ? { text: WHY[why] } : {}) }; this.touch(); this.next = this.clock();
  }
  /** «Vita della città», for who comes back: first what was decided by itself because nobody answered, then the largest thing of each of the six systems. */
  unanswered({ kind, title, then, label }) { const a = this.absence; if (!a) return; const l = a.life ??= []; if (l.length < 8) l.push(kind === 'private' ? 'Una lettera riservata per il sindaco è rimasta senza risposta.' : `${title}: nessuno ha risposto.${then || label ? ` ${then || label}` : ''}`.slice(0, 240)); }
  lifeOf(a) { const l = [...(a.life || []), ...summary(this.game, a.day)].slice(0, 14); return l.length ? { life: l } : {}; }
  noted(e) {
    if (e.actor && PLAYED.has(e.kind) && this.game?.state.challenge && !this.game.state.challenge.done) { const P = this.played; if (this.approver && !this.approver.key) P.people++; /* somebody said yes to it: it is his work too */ if (e.agent || this.signing?.agent) { P.programs++; const m = this.council.keys.get(String(e.who ?? this.signing?.who ?? '').slice(1))?.model; if (m && !P.models.includes(m) && P.models.length < 5) P.models.push(m); } else P.people++; }
    if (e.actor && this.signing) for (const k in this.signing) if (this.signing[k] !== undefined) e[k] ??= this.signing[k]; if (e.kind === 'undo' && e.of) this.council.undone(e.of, e.cost ? -e.cost : 0);
    if (this.listening) this.out({ t: 'entry', entry: lineApart(copy(e), this.voices()) }); const a = this.absence; if (!a) return; if (e.actor) { if (!Object.hasOwn(a.by, e.actor) && Object.keys(a.by).length >= 12) return; const q = (a.by[e.actor] ??= { works: 0, spent: 0, ...(e.agent ? { agent: true } : {}), ...(e.dept ? { dept: e.dept } : {}) }); q.works++; q.spent += Math.max(0, e.cost || 0); }
    else if (e.alarm || TURNING.has(e.kind)) happened(a.events, e);
  }

  // ---- the gulf (server/gulf.mjs keeps it; here there is what it has told us)
  /** From the main thread: { view, online, pasts }. It waits for the end of a save; the last one says everything the others said. */
  gulfNews(m) { this.fresh = m; }
  inGulf({ view, online = [], pasts }) { const waits = this.gulf?.waits; this.gulf = { view, online, photo: this.gulf?.view?.id === view?.id ? this.gulf?.photo : undefined, waits }; if (followRegion(this.game, this.id, view, pasts)) this.touch(); this.next = Math.min(this.next, this.clock() + LIMITS.afterCommand); }
  /** Once a turn: what is new in the gulf enters the game, and a photograph leaves when something in it has changed that the others must know. */
  gulfTurn(now) {
    if (this.saving || this.moving) return; if (this.fresh) { const m = this.fresh; this.fresh = null; this.inGulf(m); } const G = this.gulf, g = this.game, s = g.state; if (!G.view || !s.region || s.region.gone || g.utilitiesPending || now - (G.photo?.at ?? -1e9) < 1000) return;
    const key = JSON.stringify([s.year, s.month, s.name, !!s.over, s.disasters[0]?.type, s.region.stay, s.neighbors.map(nb => [nb.links, nb.deals.map(d => [d.region, d.ok, d.cut])])]); if (key === G.photo?.key && !(s.disasters.length && now - G.photo.sent > 6e4)) { G.photo.at = now; return; }
    G.photo = { at: now, sent: now, key }; this.out({ t: 'photo', snap: snapshotOf(g) });
  }
  /** What the commands of src/api/region.js lean on. as: the voice that asks. */
  region(as) { const { view, online } = this.gulf, me = view && !this.game.state.region?.gone && cityOf(view, this.id); return me ? { view, me, online, run: op => this.askGulf(op, as) } : null; }
  /** The operation leaves, the calendar of this city waits; the answer comes back in a turn, after its effects. */
  askGulf(op, as) { return new Promise(ok => { const n = this.asks = (this.asks || 0) + 1; this.gulf.waits = { n, ok, at: this.clock() }; this.out({ t: 'gulfop', n, op, as, id: this.job?.once }); this.sent?.(); }); }
  gulfSays({ n, r }) { const w = this.gulf.waits; if (w?.n === n) w.r = r; }
  async gulfAnswer(now) { const w = this.gulf.waits; if (this.saving || (!w.r && now - w.at < 20000)) return; this.gulf.waits = null; w.ok(w.r || null); await this.job?.whole; }
  /** A command that ends in the gulf, as a step of a job: undefined until the answer is there. The job holds the calendar, so the funds that were enough when it was asked still are. */
  gulfStep(j, run) { j.holds = true; let r; return async () => { if (j.whole) await j.whole; else { const sent = new Promise(ok => { this.sent = ok; }); j.whole = Promise.resolve(run()).then(q => { r = q; }); await Promise.race([j.whole, sent]); } return r; }; }
  /** May this city live in a gulf? */
  fit() { return { no: joinError(this.game), name: this.game.state.name }; }

  // ---- commands
  /** The voice of an actor: a ceiling and a count of his own, one logbook for everybody. */
  voice(actor) {
    let v = this.actors.get(actor.id); if (v) return v; let name = actor.name, k = 1; const taken = new Set([...this.actors.values()].map(q => q.name)); while (taken.has(name)) name = `${actor.name} (${++k})`;
    if (this.actors.size > 200) this.actors.delete(this.actors.keys().next().value); const room = new Room({ getGame: () => this.game, host: { kind: 'server', region: () => this.region(name), commands: listed, who: () => this.person(actor) }, guard: new Purse(this.council) }), api = new CityApi(null, { room, actor: name }); this.actors.set(actor.id, v = { name: api.actor, api, guard: room.guard, purse: new Allowance({ clock: this.clock }) }); return v;
  }
  /** Who is asking, for what a person does in his own name (standing for election, promising): never a name typed by somebody. */
  person(actor) { const C = this.council; return { id: actor.id, name: actor.name, program: !!actor.key, owner: actor.id === C.owner.id, governs: C.governs(actor), depts: [...C.power(actor)] }; }
  /** Puts a command in line. reply(result, undo) is called once. */
  order({ actor, name, input, why, propose, tag, step, once, reply }) {
    if (this.jobs.filter(j => j.actor.id === actor.id).length >= WAITING) return reply(failed(name, 'busy', 'Troppi comandi in attesa.', 'Aspetta le risposte prima di mandarne altri.', 1000)); this.jobs.push({ actor, name, input, why, propose, tag, step, once, reply: actor.key ? q => reply(this.toProgram(actor, name, q)) : reply, begun: false });
  }
  /** Whoever asked has gone. The answer is given all the same: the main thread counts who is still waiting for one, and lets the city sleep when nobody is. */
  cancel(tag) { const mine = j => j.tag === tag, gone = [...this.jobs.filter(mine), ...this.waiters.map(q => q.j).filter(mine)]; this.jobs = this.jobs.filter(j => !mine(j)); this.waiters = this.waiters.filter(q => !mine(q.j)); for (const j of gone) j.reply(failed(j.name, 'offline', 'Chi l’aveva chiesto se n’è andato.')); if (this.fast?.tag === tag) this.stopFast('chi l\'aveva chiesto se n\'è andato'); }
  async work(ms) {
    const j = this.job ||= this.jobs.shift(), { purse } = this.voice(j.actor), wait = j.begun ? 0 : purse.wait, t = this.clock(); let r; j.begun = true;
    if (wait) r = failed(j.name, 'busy', 'Stai chiedendo troppo lavoro al server.', `Riprova fra ${(wait / 1000).toFixed(1)} secondi.`, wait);
    else { try { j.step ||= this.begin(j); r = await j.step(ms); } catch (e) { try { r = known(j.name, e); } catch { console.error('errore in un comando', j.name, e); r = failed(j.name, 'internal', 'Il comando si è interrotto per un errore del gioco, non tuo.'); } } purse.spend(this.clock() - t); }
    if (r === undefined) return; this.job = null; if (r !== true) j.reply(r); // true: the answer comes later
  }
  /** The gate, with what it needs to know of this city now. */
  allow(actor, name, input, more) { return authorize(actor, name, input, { game: this.game, council: this.council, region: this.region(actor.name), ...more }); }
  soon() { this.next = Math.min(this.next, this.clock() + LIMITS.afterCommand); }
  /** The gate, and then the way the command is carried out: a function called once a turn until it returns the answer. */
  begin(j) {
    const { actor, name } = j; if (Object.hasOwn(TABLE, name) || name === 'proposals') return this.table(j); let { input } = j, area; if (name === 'problems' && input && ['x0', 'y0', 'x1', 'y1'].some(k => Object.hasOwn(input, k))) { const { x0, y0, x1, y1, ...rest } = input; area = { x0, y0, x1, y1 }; input = rest; }
    const a = this.allow(actor, name, input, { propose: j.propose, why: j.why }), { command, value } = a, { api, guard } = this.voice(actor); guard.holds = this.council.sit(this.game.state).power(actor); /* what is for one office only is told to who holds it */
    if (name === 'advance') return () => this.advance(j, value); if (name === 'speed') return () => { this.setSpeed(value.value, actor.name); this.touch(); return { ok: true, command: name, data: { speed: this.game.state.speed } }; };
    if (command.kind === 'read' || command.peek?.(value)) {
      this.voice(actor).guard.open(payers(this.council, null, actor)); const ready = f => ms => { if (this.game.utilitiesPending && !this.game.pumpUtilities(ms)) return undefined; return f(ms); };
      return ready(name === 'problems' || name === 'sites' ? this.survey(j, name, value, area) : name === 'status' && actor.key ? this.brief(j) : () => api.run(name, value));
    }
    if (a.needs.length) return () => this.ask(j, a); return this.perform(j, a, { actor, name, why: j.why });
  }
  /** Carries out what the gate has allowed. who: in whose name; yes: { to, actor }: the department that pays and who agreed, when it had been proposed. */
  perform(j, a, who, yes, grant) {
    const { command, value } = a, { name, actor } = who, { api, guard } = this.voice(actor), C = this.council, s = this.game.state, sign = pays => ({ who: actor.id, agent: actor.key ? true : undefined, dept: pays, why: who.why, yes: yes?.actor.name }), accounts = (pays, plot) => (yes ? payers(C, yes.to, yes.actor) : payers(C, pays, actor, plot));
    const act = async (pays, f, plot) => { const own = guard.holds; if (yes) guard.holds = C.sit(s).power(yes.actor); guard.open(accounts(pays, plot), { command: name }); this.signing = sign(yes?.to ?? pays); this.approver = yes?.actor; try { return await f(); } finally { this.signing = this.approver = null; guard.holds = own; /* who agreed lent his right for this command only */ } }, end = r => { if (r.ok || r.data) { this.touch(); this.soon(); if (command.kind === 'write') r.shown = true; } return r; };
    if (name === 'batch') return this.batch(j, value, { api, end, act, who, grant, accounts });
    const old = name === 'repay_loan' ? s.loans[value.index] : name === 'cancel_deal' ? s.neighbors[value.side]?.deals[value.index] : null, less = !old || old.dir === 'sell' ? 0 : old.payment || old.price, until = old && monthOf(s) + Math.ceil(old.months ?? old.years * 12);
    const go = async () => { const r = end(await act(a.pays, () => api.run(name, value), a.plot)); if (r.ok) { this.settle(a, actor); if (less) guard.note(s, { yearly: -less, until }); } return r; };
    if (command.kind === 'write' && name.startsWith('region_')) return this.gulfStep(j, go);
    return async () => { const r = await go(); if (this.grow && name === 'land' && r.ok && !this.game.state.editor) this.adopt(Game.open(this.game, { max: this.land })); return r; }; // founded: from now on the land may grow
  }
  /** After a work: zoned land taken from Urbanistica, who wrote a sign, twenty steps to take back for each. */
  settle({ value, zoned, pays }, actor) {
    const g = this.game, w = g.world, S = g.undoStack; if (zoned) this.council.takeZone(pays, zoned, g.state, S.at(-1)?.seq); if (value?.tool === 'sign') { const p = shifted({ x: value.x0, y: value.y0 }, w.ox, w.oy); this.council.signed(value.x0, value.y0, w.signs.find(q => q.x === p.x && q.y === p.y)?.text, actor); }
    const n = this.voice(actor).name, own = S.filter(e => e.actor === n); for (const e of own.slice(0, -STEPS)) S.splice(S.indexOf(e), 1); if (this.council.ledger.long) this.council.ledger.tidy(monthOf(g.state), new Set(S.map(e => e.seq)));
  }
  /** One job after the other, a few milliseconds a turn. The calendar of this city waits, the other cities do not. Each job passes the gate when its turn comes; one that needs the others becomes a proposal. */
  batch(j, { jobs, on_error: rule }, { api, end, act, who, grant }) {
    const all = { total_cost: 0, yearly_cost: 0, done: 0, of: jobs.length, changed: 0, complete: false, errors: [], warnings: [] }, { actor } = who, gate = job => this.allow(actor, 'build', job, { why: who.why, grant }); let k = 0, tried = rule !== 'none', stopped; j.holds = true;
    return async ms => {
      const t = this.clock(); if (!tried) {
        tried = true; const none = (index, code, e, more) => ({ ok: false, command: 'batch', error: { code, message: `Non ho fatto nulla: il lavoro ${index + 1} di ${jobs.length} non è possibile. ${e.message || e.error}`, ...(e.hint ? { hint: e.hint } : {}), ...more } });
        for (const [index, job] of jobs.entries()) { try { const a = gate(job); if (a.needs.length) theirs(this.council, a.needs); } catch (e) { if (!(e instanceof ApiError)) throw e; if (e.code !== 'refused') return none(index, e.code, e, e.extra); } } // a plan that fails now may lean on the jobs before it: the rehearsal knows
        const r = await act(null, () => api.run('batch', { jobs, on_error: 'none', dry_run: true })); if (!r.ok) return r; if (r.data.errors.length) { const e = r.data.errors[0]; return none(e.index, 'refused', e); } return undefined;
      }
      while (k < jobs.length && stopped === undefined) {
        const index = k++; let r, a; try { a = gate(jobs[index]); r = a.needs.length ? await this.ask({ actor, why: who.why }, { ...a, command: REGISTRY.build }) : await act(a.pays, () => api.run('batch', { jobs: [jobs[index]], on_error: 'continue' }), a.plot); } catch (e) { r = known(j.name, e); }
        const d = r.data; if (d?.done) { this.settle(a, actor); all.done++; all.total_cost += d.total_cost; all.yearly_cost += d.yearly_cost || 0; all.changed += d.changed; if (d.warnings.length && all.warnings.length < 10) all.warnings.push({ index, warning: d.warnings[0].warning }); }
        else { const e = r.pending ? { tool: jobs[index].tool, error: `Serve il sì di ${d.needs.map(q => DEPARTMENTS[q].name).join(' e ')}: è diventato una proposta.`, proposal: d.proposal } : d?.errors[0] || { tool: jobs[index].tool, code: r.error?.code, error: r.error?.message, hint: r.error?.hint }; if (all.errors.length < 20) all.errors.push({ ...e, index }); if (rule !== 'continue') stopped = index; } if (this.clock() - t >= ms) break;
      }
      if (k < jobs.length && stopped === undefined) return undefined; all.complete = all.done === jobs.length; if (!all.yearly_cost) delete all.yearly_cost; return end({ ok: true, command: 'batch', data: { funds: Math.round(this.game.state.funds), ...all, ...(stopped !== undefined && rule === 'stop' ? { stopped_at: stopped } : {}) } });
    };
  }

  // ---- asking the others (proposals.mjs)
  /** A command that others have to agree to. A plan that fails throws the reason of the game here, and nothing is asked. */
  async ask({ actor, why }, { command, value, needs, own, from, danger }) {
    const { api, name } = this.voice(actor), now = await api.estimate(command, value), to = needs.includes(own) ? own : needs[0], p = this.props.add({ by: { ...actor, name }, from, to, needs, command: command.name, input: copy(value), cost: now.cost, yearly: now.yearly, text: now.text, why, danger }, this.game.state.totalDays); this.soon(); this.touch(); /* its number must be in the next save */ const h = this.council.help(needs);
    return { ok: true, command: command.name, pending: true, data: { proposal: p.id, status: 'waiting', to, needs, cost: p.cost, ...(p.yearly ? { yearly_cost: p.yearly } : {}), asks: p.text, message: `Proposta inviata a ${h.map(q => q.name).join(' e ')}. L'esito è in proposals.`, who: h } };
  }
  /** answer_proposal, withdraw_proposal, departments, proposals. */
  table(j) {
    const { actor, name } = j, C = this.council; if (actor.role === 'visitor' || (actor.key ? !C.key(actor) : !C.isIn(actor.id))) throw new ApiError('not_allowed', actor.role === 'visitor' ? 'Sei in visita: questo lo sa solo chi governa.' : 'Non fai parte di questa città.'); const s = this.game.state;
    if (name === 'departments') { tableInput(name, j.input); const b = C.books(s), mine = C.power(actor); return () => ({ ok: true, command: name, data: { departments: DEPT_IDS.map(d => { const { id, name: person, free } = C.holder(d); return { id: d, name: DEPARTMENTS[d].name, about: DEPARTMENTS[d].motto, held_by: person, ...(free ? { free: true } : {}), ...(mine.has(d) ? { mine: true } : {}), spent_this_month: b[d]?.spent || 0, added_per_year: b[d]?.yearly || 0, ...(b[d]?.ceiling !== undefined ? { ceiling: b[d].ceiling, left: b[d].left } : {}) }; }) } }); }
    if (name === 'proposals') { const { value, errors } = validate(REGISTRY.proposals.input(), j.input); if (errors.length) throw new ApiError('invalid_input', `Dati non validi: ${errors.map(e => `${e.path}: ${e.message}`).join('; ')}`); const data = () => this.proposed(actor, value.id); return () => { if (value.wait && value.id && this.props.list.has(value.id)) { this.waiters.push({ j, id: value.id, until: this.clock() + value.wait * 1000, data }); return true; } return { ok: true, command: name, data: data() }; }; }
    const v = tableInput(name, j.input), p = this.props.get(v.id); if (name === 'withdraw_proposal') { if (p.by.id !== actor.id && !(actor.role === 'mayor' && !actor.key)) throw new ApiError('not_allowed', 'Questa proposta è di un altro.'); this.props.end(p, 'withdrawn'); this.soon(); return () => ({ ok: true, command: name, data: { proposal: p.id, state: 'withdrawn' }, shown: true }); }
    return this.answer(j, p, v);
  }
  proposed(actor, id) {
    const mine = this.council.power(actor), day = this.game.state.totalDays, no = o => (o.because && o.by.id === actor.id ? { because: o.because, decided_by: o.who.name } : {}), row = p => { const q = this.props.show(p); return { id: q.id, rev: q.rev, status: q.state, actor: q.by.name, ...(p.by.id === actor.id ? { mine: true } : {}), ...(p.needs.some(d => mine.has(d) && !p.given.has(d)) && !(actor.key && p.danger) ? { can_answer: true } : {}), to: q.to, needs: q.needs, command: q.command, input: q.input, text: q.text, cost: q.cost, yearly_cost: q.yearly, days_left: this.props.most.days - day + q.day, ...(q.why ? { why: q.why } : {}), ...(q.note ? { note: q.note } : {}) }; };
    if (id !== undefined) { const p = this.props.list.get(id), o = this.props.ended.get(id); if (p) return { proposals: [row(p)] }; if (!o) throw new ApiError('not_found', 'Questa proposta non c’è.'); return { proposals: [{ id, status: o.state, to: o.to, text: o.text, ...(o.error ? { result: o.error } : {}), ...no(o) }] }; } return { proposals: [...this.props.list.values()].map(row), decided: [...this.props.ended.values()].filter(o => o.by.id === actor.id).slice(-10).map(o => ({ id: o.id, status: o.state, text: o.text, ...(o.error ? { result: o.error } : {}), ...no(o) })) };
  }
  /** Yes or no from who holds one of the departments asked. At the last yes everything is planned again and carried out in the same turn, in the name of who asked and at the expense of who agreed. */
  answer(j, p, { yes, rev }) {
    const { actor } = j, C = this.council, name = 'answer_proposal', power = C.power(actor), mine = p.needs.filter(d => power.has(d)), changed = () => new ApiError('changed', 'Nel frattempo la proposta è cambiata: guardala di nuovo.', `Ora: ${p.text}. Costa ${p.cost} fiorini${p.yearly ? `, poi ${p.yearly} l'anno` : ''}.`);
    if (actor.key && (p.danger || C.key(actor).mode !== 'agisce')) throw new ApiError('not_allowed', p.danger ? 'A questa proposta deve rispondere una persona.' : 'Questa chiave non può decidere le proposte.'); if (!mine.length) throw new ApiError('not_yours', `Decide ${C.help(p.needs).map(q => q.name).join(' e ')}.`, undefined, { who: C.help(p.needs) }); if (rev !== undefined && rev !== p.rev) throw changed();
    const by = { ...actor, name: this.voice(actor).name }, over = (state, more) => { this.props.end(p, state, { who: { id: actor.id, name: by.name }, ...more }); this.soon(); this.touch(); };
    if (!yes) return () => { over('rejected', j.why ? { because: j.why } : undefined); this.signing = { who: actor.id, agent: actor.key ? true : undefined, dept: mine[0], why: j.why }; this.journal.write('council', `Proposta rifiutata: ${p.text}`, { actor: by.name }); this.signing = null; return { ok: true, command: name, data: { proposal: p.id, state: 'rejected' }, shown: true }; };
    this.props.agree(p, mine, by); this.soon(); const grant = d => { const q = p.given.get(d); return !!q && C.power(q).has(d); }, lacking = p.needs.filter(d => !grant(d)); for (const d of lacking) p.given.delete(d); if (lacking.length) return () => ({ ok: true, command: name, data: { proposal: p.id, state: 'waiting', needs: lacking }, shown: true }); let inner = null; j.holds = true;
    const again = why => { this.props.renew(p, why, 'È cambiata dopo il sì: guarda di nuovo.'); return changed(); }, take = () => { for (const d of mine) p.given.delete(d); };
    return async ms => {
      if (!inner) {
        const lost = p.needs.filter(d => !grant(d)); if (lost.length) { for (const d of lost) p.given.delete(d); throw new ApiError('changed', 'Il settore ha cambiato mano: serve un altro sì.'); } let now, a; const { api } = this.voice(p.by), c = REGISTRY[p.command];
        try { now = await api.estimate(c, p.input); a = this.allow(p.by, p.command, p.input, { grant, propose: true, why: p.why }); } catch (e) { if (!(e instanceof ApiError)) throw e; over('failed', { error: e.message }); throw e; }
        const needs = [...new Set([...p.needs, ...a.needs])]; if (!sameAs(p, { ...now, needs })) throw again({ ...now, needs }); inner = this.perform(j, a, { actor: p.by, name: p.command, why: p.why }, { to: p.to, actor: by }, grant);
      }
      const r = await inner(ms); if (r === undefined) return undefined; const all = r.ok && (r.data?.done === undefined || r.data.done > 0);
      if (all) { over('done'); return { ok: true, command: name, data: { proposal: p.id, state: 'done', result: r.data }, shown: true }; } const e = r.error || { code: 'refused', message: r.data.errors[0]?.error || 'Non si può più fare.' }; if (e.code === 'limit') { take(); this.props.fresh.add(p.id); return { ok: false, command: name, error: e }; } over('failed', { error: e.message }); return { ok: false, command: name, error: e };
    };
  }
  /** Programs that wait for the end of a proposal. */
  wakeUp(now) { if (!this.waiters.length) return; const go = this.waiters.filter(q => now >= q.until || !this.props.list.has(q.id)); if (!go.length) return; this.waiters = this.waiters.filter(q => !go.includes(q)); for (const { j, data } of go) j.reply({ ok: true, command: 'proposals', data: data() }); }

  // ---- what programs read
  /** problems and sites, in pieces and on a window when the land is large. For a program the same question has the same answer until the end of the month. */
  survey(j, name, value, area) {
    const g = this.game, w = g.world, b = w.namedBounds(), wide = w.w > SIDE || w.h > SIDE, { actor } = j; area ??= name === 'sites' && value.x0 !== undefined ? { x0: value.x0, y0: value.y0, x1: value.x1, y1: value.y1 } : undefined;
    if (area) { const { errors } = validate(WINDOW_SCHEMA, area); if (errors.length) throw new ApiError('invalid_input', `Dati non validi: ${errors.map(e => `${e.path}: ${e.message}`).join('; ')}`, 'Una finestra ha x0, y0, x1 e y1.'); area = { x0: Math.max(b.x0, Math.min(area.x0, area.x1)), y0: Math.max(b.y0, Math.min(area.y0, area.y1)), x1: Math.min(b.x1, Math.max(area.x0, area.x1)), y1: Math.min(b.y1, Math.max(area.y0, area.y1)) }; if (area.x0 > area.x1 || area.y0 > area.y1) throw new ApiError('refused', 'Fuori dalla mappa'); }
    if (wide && (!area || area.x1 - area.x0 >= SIDE || area.y1 - area.y0 >= SIDE)) { const c = centreOf(g); throw new ApiError('invalid_input', `La terra è grande: serve una finestra di al massimo ${SIDE}x${SIDE} caselle.`, `Aggiungi x0, y0, x1 e y1. Il centro è a ${c.x - w.ox},${c.y - w.oy}.`); }
    const { limit, ...rest } = value, key = JSON.stringify([name, rest, area]), m = monthOf(g.state), old = actor.key && this.surveys.get(key), cut = d => ({ ...d, ...(d.problems ? { problems: d.problems.slice(0, limit) } : { sites: d.sites?.slice(0, limit) }), ...(actor.key ? { computed: `${g.state.month + 1}/${g.state.year}`, note: 'Si calcola una volta al mese: quello che hai fatto dopo si vedrà il mese prossimo.' } : {}) });
    if (old && old.month === m && old.limit >= limit) return () => ({ ok: true, command: name, data: cut(copy(old.data)) }); const keep = r => { if (!r.ok) return r; if (actor.key) { if (this.surveys.size >= 60) this.surveys.delete(this.surveys.keys().next().value); this.surveys.set(key, { month: m, limit, data: copy(r.data) }); } return { ...r, data: cut(r.data) }; };
    if (name === 'sites') { const { api } = this.voice(actor); return async () => keep(await api.run(name, { ...value, ...area })); } j.holds = true; const it = this.troubles(limit, area && shifted(area, w.ox, w.oy)); return ms => { const r = it(ms); return r && keep(r); };
  }
  /** The problems, a piece a turn. area: in places. */
  troubles(limit, area) {
    const g = this.game, w = g.world, seen = area ? Object.create(g, { world: { value: Object.create(w, { x0: { value: area.x0 }, y0: { value: area.y0 }, x1: { value: area.x1 + 1 }, y1: { value: area.y1 + 1 } }) } }) : g, it = problemSteps(seen, { limit });
    return ms => { const t = this.clock(); do { const { done, value } = it.next(); if (!done) continue; const inside = ({ where: a }) => !area || !a || (a.x1 ?? a.x0 ?? a.x) >= area.x0 && (a.x0 ?? a.x) <= area.x1 && (a.y1 ?? a.y0 ?? a.y) >= area.y0 && (a.y0 ?? a.y) <= area.y1; /* a tile, or a rectangle that enters the window */ return { ok: true, command: 'problems', data: nameOut(w, 'problems', { ...value, problems: value.problems.filter(inside) }) }; } while (this.clock() - t < ms); return undefined; };
  }
  /** The page of a program: the figures, its departments with what they may still spend, three problems of its own and what waits for it. */
  brief(j) {
    const { actor } = j, C = this.council, g = this.game, w = g.world, s = g.state, mine = C.sit(s).power(actor), k = C.key(actor), plots = C.areasOf(actor, s), v = this.voice(actor), c = centreOf(g), half = SIDE / 2, from = (at, lo, hi) => Math.max(lo, Math.min(at - half, hi - SIDE)), wide = w.w > SIDE || w.h > SIDE;
    const x0 = from(c.x, w.x0, w.x1), y0 = from(c.y, w.y0, w.y1), look = this.survey({ actor }, 'problems', { limit: 10 }, wide ? shifted({ x0, y0, x1: Math.min(w.x1, x0 + SIDE) - 1, y1: Math.min(w.y1, y0 + SIDE) - 1 }, -w.ox, -w.oy) : undefined); j.holds = true;
    return async ms => {
      const found = await look(ms); if (found === undefined) return undefined; v.api.room.problems = () => ({ count: 0, problems: [] }); const r = await v.api.run('status', {}); if (!r.ok) return r; const { problems: _, more_problems: __, ...d } = r.data, books = C.books(s), /* the first remedy that is ours */ ours = p => p.fixes?.find(f => { if (!Object.hasOwn(REGISTRY, f.command) || REGISTRY[f.command].kind === 'read') return false; let q = null; try { q = concerns(g, f.command, shifted(f.input, w.ox, w.oy)); } catch { return false; } return q && [q.own, ...(q.all || [])].some(z => mine.has(z)); });
      const list = found.ok ? found.data.problems : [], own = list.map(p => [p, ours(p)]).filter(([p, f]) => f || !p.fixes?.length).slice(0, 3); d.permissions = { ...d.permissions, level: { guarda: 'look', propone: 'suggest', agisce: 'act' }[k.mode], may_advance_time: k.mode === 'agisce' }; return { ...r, data: { ...d, key: { mode: k.mode, ...(k.ceiling !== undefined ? { ceiling: k.ceiling } : {}), until: new Date(k.until).toISOString().slice(0, 10) }, ...(plots.size ? { districts: s.districts.list.filter(d => plots.has(d.id)).map(d => ({ id: d.id, name: d.name })) } : {}), departments: [...mine].map(id => ({ id, name: DEPARTMENTS[id].name, spent_this_month: books[id]?.spent || 0, added_per_year: books[id]?.yearly || 0, ...(books[id]?.ceiling !== undefined ? { ceiling: books[id].ceiling, left: books[id].left } : {}) })), problems: own.map(([p, f]) => ({ id: p.id, severity: p.severity, title: p.title, cause: p.cause.slice(0, 200), ...(f ? { fix: f } : {}) })), more_problems: Math.max(0, list.length - own.length), proposals: this.proposed(actor).proposals.filter(p => p.can_answer || p.mine).slice(0, 6) } };
    };
  }
  /** Everything people have written that may be read by a program. talk: also reasons and messages. Those appear only in the logbook and in the proposals; elsewhere they are left out, or whoever gives the title of a problem as his reason would take the title away from the problem. */
  voices(talk = true) {
    const V = new Voices(), C = this.council, s = this.game.state, name = (t, by) => { if (!NONE.has(t)) V.add(t, by ?? t); }; if (talk) for (const p of this.props.list.values()) { V.add(p.why, p.by.name); if (p.input?.text) V.add(p.input.text, p.by.name); for (const q of p.input?.jobs || []) if (q.text) V.add(q.text, p.by.name); }
    if (talk) for (const e of this.journal.list) { if (e.why) V.add(e.why, e.actor); if (e.kind === 'note') V.add(e.text, e.actor); } for (const q of this.game.world.signs) V.add(q.text, C.authorOf(q.x - this.game.world.ox, q.y - this.game.world.oy, q.text)?.name); for (const [k, by] of C.signs) V.add(k.slice(k.indexOf('|') + 1), by.name);
    name(s.name, 'chi ha fondato la città'); name(s.mayor); name(C.owner.name); for (const n of C.members.values()) name(n); for (const k of C.keys.values()) name(k.name); for (const v of this.actors.values()) name(v.name); for (const q of C.signs.values()) name(q.name);
    const walk = (v, d) => { if (v && typeof v === 'object' && d < 7) for (const k in v) if (typeof v[k] === 'string') { if (/^(name|mayor|text|note|by_name|from_name)$/.test(k)) name(v[k], 'il golfo'); } else walk(v[k], d + 1); }; walk(this.gulf?.view, 0); for (const nb of s.neighbors) if (s.region) name(nb.name, 'il golfo'); return V;
  }
  /** The answer as a program may read it: what people have written only inside `said`. */
  toProgram(actor, name, r) {
    if (['help', 'guide', 'catalog'].includes(name)) return r; const V = this.voices(), own = this.voice(actor).name, E = r.error, out = { ...r };
    if (E) { const { said: words, ...rest } = apart({ message: E.message, hint: E.hint, who: E.who }, V); out.error = { ...E, hint: undefined, who: undefined, ...rest, message: rest.message || 'Il gioco non accetta questa richiesta: il motivo contiene parole scritte da altri, in said.', ...(words ? { said: words } : {}) }; }
    if (r.data) { const { events, actions_by: by, proposals, decided, ...d } = r.data, line = e => { const q = this.journal.list.find(z => z.seq === e.seq); return lineApart({ ...e, why: q?.why, dept: q?.dept }, V, own); };
      out.data = { ...apart(d, this.voices(false)), ...(Array.isArray(events) ? { events: events.map(line) } : events === undefined ? {} : { events: apart(events, V) }), ...(by ? { actions_by: Object.entries(by).map(([who, works]) => (who === own ? { works, by_you: true } : { works, said: said(who, '') })) } : {}), ...(proposals ? { proposals: proposals.map(({ actor: who, why, because, decided_by: judge, ...p }) => { const q = apart(p, V); if (because) return { ...q, said: said(judge, because) }; return who === undefined ? q : { ...q, said: said(p.mine ? 'tu' : who, [why, ...(q.said ? [q.said].flat().map(z => z.text) : [])].filter(Boolean).join(' - ')) }; }) } : {}), ...(decided ? { decided: decided.map(({ because, decided_by: judge, ...o }) => ({ ...apart(o, V), ...(because ? { said: said(judge, because) } : {}) })) } : {}) }; }
    return copy(out);
  }
  setSpeed(v, name = this.owner.name) { const s = this.game.state; if (s.over || s.editor) return; this.journal.as(name, () => this.game.setSpeed(v)); }

  // ---- days asked for by a program, when nobody is there
  advance(j, { days, until, condition }) {
    const g = this.game, s = g.state, no = (code, m, h) => failed('advance', code, m, h); let max = days ?? (until || condition ? 360 : 30); if (s.editor) return no('refused', 'Non disponibile nell\'editor del terreno'); if (s.over) return no('refused', 'La partita è finita');
    if (this.time.here(this.clock())) return no('not_allowed', 'In città c\'è qualcuno: il calendario lo muove il sindaco.', 'Costruisci pure; i giorni passano da soli, e changes dice che cosa succede.'); if (this.time.held) return no('busy', WHY[this.time.held] || 'Il calendario è fermo.', undefined, 5000); if (this.finishing) return no('busy', MOVING, undefined, 1000); if (this.fast) return no('busy', 'Un altro advance è in corso.', 'Aspetta che finisca.');
    const k = this.council.key(j.actor), { alone, left, stopped } = this.time; if (k && k.by !== this.owner.id && (alone.mode === 'pausa' || stopped)) return no('not_allowed', stopped ? WHY[stopped] : 'Quando non c\'è nessuno questa città resta ferma.', 'Lo ha scelto il sindaco, dalla pagina del gioco.'); if (alone.mode === 'termine') { if (left <= 0) return no('not_allowed', WHY.termine, 'Riparte quando torna qualcuno.'); max = Math.min(max, left); } // the days of a program are those the mayor has given
    const reached = () => { const v = METRICS[condition.metric].get(g); return condition.op === '>=' ? v >= condition.value : v <= condition.value; };
    this.fast = { j, max, until, condition, reached, from: this.journal.mark(figures(g)), start: s.totalDays, seq: this.journal.seq, began: this.clock(), month: s.month, year: s.year, why: condition && reached() ? 'condizione già vera' : null, tag: j.tag }; return true;
  }
  stopFast(why) { if (this.fast) this.fast.why ||= why; }
  hurry(ms) {
    const f = this.fast, g = this.game, s = g.state; f.why ||= this.time.held ? WHY[this.time.held] : null; if (f.why && !this.midday) return this.rested(); const t = this.clock(); if (!this.midday) { this.midday = true; this.dawn(); } const day = g.sim.step(ms); this.voice(f.j.actor).purse.spend((this.clock() - t) / 10); if (!day) return true; this.midday = false; this.dayDone(); if (this.time.alone.mode === 'termine') this.time.day(this.clock()); // only a tenth: these days have the lowest place in line
    const turning = f.until === 'event' && this.journal.list.find(e => e.seq > f.seq && (e.alarm || TURNING.has(e.kind)) && !(e.kind === 'disaster' && e.phase === 'end')), month = s.month !== f.month, year = s.year !== f.year; f.month = s.month;
    f.why ||= s.over ? 'il mandato è finito' : f.until === 'month' && month ? 'fine del mese' : f.until === 'year' && year ? 'fine dell\'anno' : turning ? `evento: ${turning.text}` : f.condition && month && f.reached() ? 'condizione raggiunta' : null;
    if (f.why || s.totalDays - f.start >= f.max) return this.rested(); if (this.clock() - f.began > PATIENCE) { f.late = true; f.why = 'tempo di risposta esaurito: chiama ancora advance per i giorni che mancano'; return this.rested(); } return true;
  }
  rested() {
    const f = this.fast, g = this.game, s = g.state, n = s.totalDays - f.start; if (g.utilitiesPending && !g.pumpUtilities(4)) return true; this.fast = null; this.touch();
    f.j.reply({ ok: true, command: 'advance', data: { days: n, stopped_by: f.why || 'giorni richiesti trascorsi', ...(f.late ? { days_left: f.max - n } : {}), ...(f.condition ? { condition_met: f.reached() } : {}), date: dateOf(s), ...changesSince(g, f.from, 25) } }); return true;
  }

  // ---- lines
  you({ who, role }) { return { id: who.id, name: who.name, ...(role === 'visitor' ? { visitor: true } : {}), ...(role === 'mayor' ? { mayor: true } : {}), ...this.standing(who.id, role), seats: role === 'visitor' ? [] : this.council.seatsOf(who.id), undo: this.undos(who) }; }
  /** Beside who somebody is: governing after a vote, and the districts entrusted to him. */
  standing(id, role) { if (role === 'visitor') return {}; const C = this.council.sit(this.game.state), a = C.areas.get(id), m = monthOf(this.game.state); return { ...(C.mayor !== C.owner && C.mayor.id === id ? { office: true } : {}), ...(a ? { areas: { ids: [...C.areasOf({ id }, this.game.state)], spent: Math.round(C.ledger.spent(`@${id}`, m)), ...(a.ceiling !== undefined ? { ceiling: a.ceiling } : {}) } } : {}) }; }
  undos(who) { const n = this.actors.get(who.id)?.name; return n === undefined ? 0 : this.game.undoStack.filter(e => e.actor === n && this.game.undoable(e)).length; }
  people(visitor) {
    const now = this.clock(), at = new Map(), C = this.council.sit(this.game.state), st = this.game.state; for (const l of this.lines.values()) if (l.look) at.set(l.who.id, l.look); const { alone, ...clock } = this.time.report(st.speed, now), here = this.time.people(now).filter(p => p.here).map(({ id, name }) => ({ id, name, ...at.get(id) })), seats = Object.fromEntries(SEATS.map(k => [k, C.holder(k)]));
    // a visitor reads who governs and who is there, by name: ids are the names people enter the server with
    if (visitor) { const bare = ({ id, ...q }) => q; return say.people(Object.fromEntries(Object.entries(seats).map(([d, q]) => [d, bare(q)])), here.map(bare), { ...clock, pauses: clock.pauses.map(bare) }); }
    return say.people(seats, here, { ...clock, alone }, { members: [{ ...C.owner, mayor: true }, ...[...C.members].map(([id, name]) => ({ id, name, ...this.standing(id) }))], books: C.books(st), agents: C.agents(st) });
  }
  group(name) { return (this.streams[name] ||= { stream: new CityStream(this.game, { audience: name }), ring: new Ring(LIMITS.ring) }); }
  of(name) { return [...this.lines.values()].filter(l => name === 'all' || l.group === name); }
  /** maps: the data maps on the screen of who was already here when the city closed and opened again. */
  join({ line, who, role, tab, epoch, since, maps = [] }) {
    const group = role === 'visitor' ? 'visitors' : 'members', { stream, ring } = this.group(group), now = this.clock(), l = { line, who, role, tab: `${who.id}:${tab}`, group, maps, wait: null };
    if (!this.painting) this.show(group, true); this.lines.set(line, l); if (role !== 'visitor') this.time.join(line, who.id, who.name); const missed = stream.knows(epoch) && since !== undefined ? ring.after(since, stream.rev) : null;
    if (missed) { this.to(l, JSON.stringify({ ...say.same(stream.rev, epoch, this.you(l)), people: this.people(role === 'visitor') })); for (const p of missed) this.out({ t: 'to', line, ...p }); this.papers(l); if (this.pace < 1) this.to(l, JSON.stringify(say.load(this.pace))); } else this.whole(l); this.next = Math.min(this.next, now + LIMITS.frameEvery); this.told = '';
  }
  /** The whole city for a line. On a wide land it is long to write, so it is written in turns and compressed beside the game; until it has left no frame is told, and what is for that line waits. */
  whole(l) {
    if (typeof l === 'number' && !(l = this.lines.get(l))) return; const G = this.group(l.group); l.wait ??= []; if (G.picture && !G.picture.sent) { if (!G.picture.lines.includes(l)) G.picture.lines.push(l); } else if (G.picture) (G.picture.after ??= []).push(l); else G.picture = { it: G.stream.wholeSteps(), lines: [l], sent: false };
  }
  get painting() { return Object.values(this.streams).some(G => G.picture); }
  draw(ms) {
    const G = Object.values(this.streams).find(q => q.picture && !q.picture.sent); if (!G) return false; const P = G.picture, t = this.clock(); let r; do r = P.it.next(); while (!r.done && this.clock() - t < ms); if (!r.done) return true;
    P.sent = true; const L = P.lines.filter(l => this.lines.get(l.line) === l), texts = L.map(l => { const { t: _, ...people } = this.people(l.role === 'visitor'); return `${r.value.slice(0, -1)},"you":${JSON.stringify(this.you(l))},"people":${JSON.stringify(people)}}`; });
    const gone = packed => { G.picture = null; L.forEach((l, k) => {
      if (this.lines.get(l.line) !== l) return; this.out({ t: 'to', line: l.line, ...packed[k], whole: true }); const w = l.wait; l.wait = null; for (const k of l.maps) this.to(l, JSON.stringify(G.stream.map(k))); this.papers(l); if (this.pace < 1) this.to(l, JSON.stringify(say.load(this.pace))); for (const m of w) this.to(l, ...m);
    }); for (const l of P.after || []) this.whole(l); this.told = ''; this.next = Math.min(this.next, this.clock() + LIMITS.afterCommand); };
    if (!this.packLater) gone(texts.map(q => this.pack(q))); else Promise.all(texts.map(q => this.packLater(q))).then(gone).catch(e => this.ill(e)); return true;
  }
  /** What waits for an answer and the last lines of the logbook. */
  papers(l) { if (l.group !== 'members') return; this.to(l, JSON.stringify(say.props(this.props.all(), { whole: true }))); this.to(l, JSON.stringify(say.log(this.journal.list.slice(-50).map(entry), true))); }
  leave(line) {
    const l = this.lines.get(line); if (!l) return; this.lines.delete(line); this.time.leave(line, this.clock()); this.gather(l.group);
  }
  gather(group) { this.streams[group]?.stream.watch([...new Set(this.of(group).flatMap(l => l.maps))]); }
  /** n: the number of the command or question it answers, for the main thread, which keeps those without an answer. */
  to(l, text, n) { if (l.wait) l.wait.push([text, n]); else this.out({ t: 'to', line: l.line, ...(n === undefined ? {} : { n }), ...this.pack(text) }); }
  cast(group, text) { const p = this.pack(text); for (const g of group === 'all' ? ['members', 'visitors'] : [group]) { const all = this.of(g), who = all.filter(l => !l.wait); if (who.length) this.out({ t: 'cast', group: g, ...(who.length < all.length ? { lines: who.map(l => l.line) } : {}), ...p }); } return p; }
  /** What has changed, to who follows this stream. */
  show(group, live) {
    const { stream, ring } = this.group(group), f = stream.frame({ live }); if (f) { const p = this.cast(group, JSON.stringify(f)); ring.push(stream.rev, p); }
    for (const m of stream.maps()) { const who = this.of(group).filter(l => l.maps.includes(m.layer)); if (!who.length) continue; const p = this.pack(JSON.stringify(m)); this.out({ t: 'cast', group, lines: who.map(l => l.line), ...p }); }
  }
  tell(now) {
    this.next = now + LIMITS.frameEvery; const live = now >= this.liveAt; if (live) this.liveAt = now + LIMITS.liveEvery; for (const g in this.streams) if (this.of(g).length) this.show(g, live);
    const fresh = this.journal.list.filter(e => e.seq > this.seq); this.seq = this.journal.seq; if (fresh.length && this.of('members').length) this.cast('members', JSON.stringify(say.log(fresh.map(entry))));
    const news = this.props.news(); if (news && this.of('members').length) this.cast('members', JSON.stringify(say.props(news.list, news))); for (const d of this.dones.splice(0)) d(); const text = JSON.stringify(this.people()); if (text !== this.told || this.back) { this.told = text; this.cast('members', this.back ? JSON.stringify({ ...this.people(), back: this.back }) : text); this.back = null; if (this.of('visitors').length) this.cast('visitors', JSON.stringify(this.people(true))); }
  }

  /** A message of a page, already cleaned. */
  hear(m) {
    const l = this.lines.get(m.line); if (!l) return; const now = this.clock(), mayor = l.role === 'mayor' || l.role === 'member' && this.council.sit(this.game.state).governs({ id: l.who.id });
    switch (m.t) {
      case 'seen': return this.time.seen(m.line, now); case 'away': return this.time.hide(m.line); case 'look': l.look = { x: m.x, y: m.y }; return;
      case 'clock': if (m.pause === undefined ? !mayor : l.role === 'visitor' || !mayor && !this.council.seatsOf(l.who.id).length) return; if (m.pause === undefined) { this.setSpeed(m.speed, l.who.name); if (m.speed) this.time.halt(l.who.id, l.who.name, false, true); } else this.time.halt(l.who.id, l.who.name, m.pause, mayor); this.touch(); this.next = Math.min(this.next, now + LIMITS.afterCommand); return;
      case 'watch': { const old = l.maps; l.maps = m.layers; this.gather(l.group); for (const k of m.layers) if (!old.includes(k)) this.to(l, JSON.stringify(this.group(l.group).stream.map(k))); return; }
      case 'cmd': return this.command(l, m); case 'ask': return this.order({ actor: this.actor(l), name: 'ask', reply: r => this.reply(l.line, l.tab, m.n, JSON.stringify(say.answer(m.n, r))), ...this.asked(l, m) });
    }
  }
  actor({ who, role }) { return { id: who.id, name: who.name, role }; }
  /** A number that comes again is answered, not executed. */
  command(l, { n, name, input, why, propose }) {
    let T = this.tabs.get(l.tab); if (!T) { if (this.tabs.size >= TABS) this.tabs.delete(this.tabs.keys().next().value); this.tabs.set(l.tab, T = new Map()); } const old = T.get(n); if (old) { if (old.text) this.to(l, old.text, n); return; } const e = { text: null }; T.set(n, e); if (T.size > LIMITS.results) T.delete(T.keys().next().value);
    this.order({ actor: this.actor(l), name, input, why, propose, once: `${l.tab}-${n}`.replace(/[^\w-]/g, '-').slice(-60), reply: r => {
      const { shown, ...result } = r, send = rev => { e.text = JSON.stringify(say.done(n, result, rev, this.undos(l.who))); this.reply(l.line, l.tab, n, e.text); }; if (r.error?.code === 'busy') T.delete(n); // not executed: the same number may try again
      if (shown) this.dones.push(() => send(this.group(l.group).stream.rev)); else send();
    } });
  }
  /** To the line that asked or, when it has dropped meanwhile, to the one the same page has now. */
  reply(line, tab, n, text) { const l = this.lines.get(line) || [...this.lines.values()].find(q => q.tab === tab); if (l) this.to(l, text, n); }
  /** Questions of the interface. The answers of the API layer already speak in names. */
  asked(l, m) {
    const g = this.game, w = g.world, ok = data => ({ ok: true, data: copy(data) }), names = q => { if (q && Number.isFinite(q.x)) { q.x -= w.ox; q.y -= w.oy; } return q; };
    const run = {
      tile: () => { const p = w.ox || w.oy ? w.toPlace(m.x, m.y) : m, q = copy(g.query(p.x, p.y)); if (!q) return failed('ask', 'refused', 'Fuori dalla mappa'); names(q); if (q.building) { names(q.building); if (l.role === 'visitor') q.building = Object.fromEntries(PUBLIC_BUILDING.filter(k => k in q.building).map(k => [k, q.building[k]])); } return ok(q); },
      digest: () => { if (this.painting) return undefined; this.show(l.group, true); const { stream } = this.group(l.group); return ok({ rev: stream.rev, digest: stream.digest() }); }, council: () => ok(g.sim.council()), quote: () => ok(g.sim.dealQuote(m.side, m.kind, m.dir)), honours: () => ok(g.sim.honours.report()), works: () => ok(g.sim.works.list().map(({ b, ...q }) => ({ ...q, building: b.id }))),
      person: () => ok(shifted(copy(personFacts(g, m.id)), -w.ox, -w.oy)), today: () => ok(shifted(copy(todayFacts(g)), -w.ox, -w.oy)), quotes: () => ok(quotesOf(g)), matters: async () => { const a = this.actor(l), { api, guard } = this.voice(a); guard.holds = this.council.sit(g.state).power(a); return api.run('matters', {}); },
      place: () => { const p = w.toPlace(m.x, m.y), q = placeFacts(g, p.x, p.y); return q ? ok(shifted(copy(q), -w.ox, -w.oy)) : failed('ask', 'refused', 'Fuori dalla mappa'); },
      diagnosis: ms => (m.x === undefined ? (run.steps ||= this.troubles(10))(ms) : run.tile()),
    };
    return { step: ms => { if (l.role === 'visitor' && m.q !== 'tile' && m.q !== 'digest') return failed('ask', 'not_allowed', 'Sei in visita: questo lo sa solo chi governa.'); if (g.utilitiesPending && m.q !== 'digest' && !g.pumpUtilities(ms)) return undefined; return run[m.q](ms); } };
  }
  /** Proposals of who is no longer here, and every yes of who no longer holds the department. */
  sift() { const C = this.council; this.props.sift(by => (by.key ? !C.key(by) : !C.isIn(by.id))); for (const p of this.props.list.values()) for (const [d, by] of p.given) if (!C.power(by).has(d)) { p.given.delete(d); this.props.fresh.add(p.id); } }
  /** Something is about to change who holds what: fn does it. before: who governed, when it has already changed. */
  moved(fn, before) {
    const C = this.council, was = Object.fromEntries(SEATS.map(d => [d, before !== undefined && C.holder(d).free ? before : C.holder(d).id])); fn(); const moved = new Map(); for (const d of SEATS) { const h = C.holder(d); if (h.id !== was[d]) moved.set(h.id, [...(moved.get(h.id) || []), d]); } for (const [id, l] of moved) this.journal.write('council', `${l.map(d => DEPARTMENTS[d].name).join(', ')}: ora se ne occupa ${C.nameOf(id)}`, { actor: this.owner.name });
    this.sift(); for (const id of [...this.time.pauses.keys()]) if (id !== C.owner.id && !C.seatsOf(id).length) this.time.pauses.delete(id); if (this.fast?.j.actor.key && !C.key(this.fast.j.actor)) this.stopFast('la chiave è stata fermata'); this.touch(); this.soon();
  }
  setMeta(meta) {
    this.moved(() => this.know(meta)); this.time.ceiling = meta.ceiling ?? 1; if (JSON.stringify(meta.alone) !== JSON.stringify(this.time.alone)) this.time.setAlone(meta.alone); this.told = ''; this.report(this.clock(), true); }
  hold(why) { this.time.held = why || null; }
  /** Whoever still waits is answered: what has not begun was not done, of the rest nobody can say. For a page what was begun is said by the main thread, which knows what has no answer (Line.fallen). */
  dispose() {
    this.saving?.no(new Error('la città si chiude')); this.finishing?.(); const tell = (j, r) => { try { j.reply(r); } catch (e) { console.error(`città ${this.id}: risposta non data`, e); } };
    for (const j of [this.job, this.fast?.j, ...this.jobs.splice(0), ...this.waiters.splice(0).map(q => q.j)]) if (j?.begun) { if (!j.once) tell(j, halfway(j.name)); } else if (j) tell(j, failed(j.name, 'busy', this.broken ? 'Il motore della città è ripartito prima di cominciare questo lavoro: non è stato fatto.' : MOVING, undefined, 1000)); this.job = null; this.off?.forEach(f => f()); for (const s of Object.values(this.streams)) s.stream.dispose(); this.lines.clear(); this.moving = null;
  }
}
const entry = ({ seq, kind, date, text, actor, x, y, cost, tone, why, who, agent, dept, yes }) => ({ seq, kind, date, text, ...(actor ? { by: actor } : {}), ...(x === undefined ? {} : { x, y }), ...(cost ? { cost } : {}), ...(tone && tone !== 'neutral' ? { tone } : {}), ...(why ? { why } : {}), ...(who ? { who } : {}), ...(agent ? { agent } : {}), ...(dept ? { dept } : {}), ...(yes ? { yes } : {}) });

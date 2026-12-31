// The cities seen from the main thread: who may enter, which are awake, when they are saved, and the lines of who is looking at them.
// Nothing here opens a save or knows a rule of the game: the workers do.
import { CITY_PROTOCOL, LIMITS, CLOSE, fromPage, say } from '../src/net/city-protocol.js';
import { cleanAlone, MAX_DAYS } from './clock.mjs';
import { newId, NAMED } from './vault.mjs';
import { oneJob, Lost } from './pool.mjs';
import { WIDEST } from '../src/core/frame.js';
import { TOO_WIDE, openedFor } from './memory.mjs';
import { cleanName } from './auth.mjs';
import { Buckets, Bucket } from './limits.mjs';
import { mark, same, secret, newKey, kept, holderIn, isFlorins } from './keys.mjs';
import { Council } from '../src/core/council/council.js';
import { halfway } from './commands.mjs';
import { DEPT_IDS, suggest } from '../src/core/council/departments.js';
import { ready } from '../src/core/life/index.js';
import { VERSION, challengeOf } from '../src/core/life/challenge.js';
import { Films } from './film.mjs';
export { mark };

const MINUTE = 60000, DAY = 864e5, HOUR = 36e5;
export const TIMES = { idle: 10 * MINUTE, soon: 45000, often: 5 * MINUTE, disk: 10 * MINUTE, falls: 10 * MINUTE, invite: 7 * DAY, key: 30 * DAY, keyMost: 180 * DAY, line: DAY / 2 }; // soon: with the write itself it stays below the minute that may be lost
export const MOST = { each: 20, awakeEach: 4, awake: 40, keys: 3, members: 12, invites: 10 };
export class Refused extends Error { constructor(code, text, status = 409, wait) { super(text); this.code = code; this.status = status; this.wait = wait; } }
const no = (code, text, status, wait) => { throw new Refused(code, text, status, wait); };
/** The same answer for a city that is not there and for one that belongs to others. */
export const NOBODY = () => new Refused('unknown', 'Questa città non c’è, o non è aperta a te.', 404);

/** One open page of one person. */
/** Said to who waits when the engine of his city falls (see Line.fallen), and to the page that sees the city go back. */
const UNSURE = { code: 'unsure', message: 'Il motore della città è ripartito: non so se questo lavoro è stato fatto. Quella che vedi adesso è la città com’è.' }, ASK_AGAIN = { code: 'offline', message: 'Il motore della città è ripartito: chiedilo di nuovo.' };
const BUSY = { code: 'busy', message: 'Troppe richieste: aspetta un momento.', wait: 1000 }, wentBack = ms => { const m = Math.max(1, Math.ceil(ms / MINUTE)); return `Il motore della città è ripartito. Quello che è successo ${m === 1 ? 'nell’ultimo minuto' : `negli ultimi ${m} minuti`} può essere andato perso, e le proposte senza risposta vanno rifatte.`; };
/** What a page says again and again counts only the last time. */
const kindOf = m => (m.t === 'cmd' || m.t === 'ask' ? null : m.t === 'away' ? 'seen' : m.t === 'clock' ? (m.pause === undefined ? 'speed' : 'pause') : m.t);
class Line {
  constructor(home, ws, who) {
    Object.assign(this, { home, ws, who, id: ++home.lineSeq, city: null, role: null, tab: null, joined: false, behind: 0, asked: false, early: [], open: new Map(), maps: [], born: Date.now(), heard: Date.now(), looked: 0 }); this.talk = new Bucket(60, 300);
    this.wait = setTimeout(() => ws.close(CLOSE.MISUSE, 'manca il saluto'), home.helloWithin); ws.onpong = ws.onping = () => { this.heard = Date.now(); if (!this.talk.take()) ws.close(CLOSE.MISUSE, 'troppi messaggi'); };
    ws.onmessage = t => { this.heard = Date.now(); try { this.hear(t); } catch (e) { home.log(`errore in un messaggio: ${e.stack || e}`); ws.close(1011, 'errore interno'); } }; ws.ondrain = () => this.drained(); ws.onclose = () => { clearTimeout(this.wait); home.gone(this); };
  }
  hear(t) {
    if (!this.talk.take()) return this.ws.close(CLOSE.MISUSE, 'troppi messaggi'); const r = fromPage(t); if (!r.ok) return this.ws.close(CLOSE.MISUSE, r.why); const { m } = r;
    if (m.t === 'hello') { if (this.city) return this.ws.close(CLOSE.MISUSE, 'saluto ripetuto'); clearTimeout(this.wait); if (m.v !== CITY_PROTOCOL) return this.ws.close(CLOSE.RELOAD, 'versione diversa: ricarica la pagina'); this.city = m.city; this.tab = m.tab; return void this.home.enter(this, m); }
    if (!this.city) return this.ws.close(CLOSE.MISUSE, 'prima il saluto'); if (m.t === 'watch') this.maps = m.layers; if (!this.joined || this.held) return this.keep(m); this.pass(m);
  }
  /** The city is not there yet, or is moving: what the page says waits. A command that finds no room is refused, never lost without a word. */
  keep(m) { const k = kindOf(m); if (k) this.early = this.early.filter(q => kindOf(q) !== k); else if (this.early.length >= 64) return this.tell(m, BUSY); this.early.push(m); }
  /** An answer that the city has not given. */
  tell({ t, n }, error) { const r = { ok: false, error }; this.ws.send(JSON.stringify(t === 'cmd' ? say.done(n, r) : say.answer(n, r))); }
  pass(m) {
    const { home, who } = this, asks = m.t === 'cmd' || m.t === 'ask'; if (asks && !home.orders.take(who.id)) return this.tell(m, BUSY);
    if (m.t === 'look') { if (Date.now() - this.looked < LIMITS.lookEvery * 0.8) return; this.looked = Date.now(); } if (asks) this.open.set(m.n, m.t); home.pool.send(this.city, { ...m, line: this.id });
  }
  /** The engine of the city has fallen: what it had not answered it never will. Whoever waits is told that nobody knows; the city as it is comes right after. */
  fallen() { this.joined = false; const l = [...this.open]; this.open.clear(); for (const [n, t] of l) this.tell({ t, n }, t === 'cmd' ? UNSURE : ASK_AGAIN); }
  /** Held while its city closes (see shut): what the page says meanwhile waits in `early`. */
  free() { this.held = false; if (this.joined) for (const m of this.early.splice(0)) this.pass(m); }
  /** What a worker has made ready: z is the same text already compressed. `whole` puts back in step a line that was left behind. */
  give(m) {
    if (m.n !== undefined) this.open.delete(m.n);
    if (this.behind) { if (m.whole) { this.behind = 0; this.asked = false; } else if (m.t === 'cast') return; } if (this.ws.waiting < LIMITS.waiting) this.large = 0; if (this.ws.waiting > (8 << 20) + (this.large || 0)) return this.ws.close(CLOSE.SLOW, 'linea troppo lenta');
    if (m.whole) this.large = (this.large || 0) + (m.z?.length ?? m.text.length); // the picture of a wide city is many megabytes, and takes its time
    if (m.z !== undefined && this.ws.deflate) this.ws.sendCompressed(m.z); else this.ws.send(m.text ?? this.home.unpack(m.z)); if (this.ws.waiting > LIMITS.waiting + (this.large || 0) && !this.behind) this.behind = Date.now();
  }
  drained() { if (this.behind && !this.asked) { this.asked = true; this.home.pool.send(this.city, { t: 'whole', line: this.id }); } }
}

export class Cities {
  constructor({ vault, pool, unpack, log = () => {}, now = Date.now, limits = {}, times = {}, ceiling = 1, importer, land = WIDEST, board = null }) {
    this.films = new Films({ vault, log }); this.board = board; // docs/VITA.md, 6 and 7
    Object.assign(this, { vault, pool, unpack, log, now, ceiling, importer, land, gulfs: null, stopped: new Set(), live: new Map(), lines: new Map(), lineSeq: 0, closing: false, helloWithin: limits.helloWithin ?? LIMITS.helloWithin, holding: false }); this.times = { ...TIMES, ...times }; this.most = { ...MOST, ...limits };
    this.orders = new Buckets(limits.commandsPerSecond ?? LIMITS.commandsPerSecond, limits.commandsBurst ?? LIMITS.commandsBurst); this.imports = new Buckets(3 / 60, 3); this.births = new Buckets(6 / 60, 6); this.tail = Promise.resolve(); this.jobs = Promise.resolve(); this.queued = 0;
    pool.onmessage = (id, m) => this.told(id, m); pool.onfall = e => this.fell(e); this.beat = setInterval(() => this.tick(), limits.tick ?? 1000); this.beat.unref();
    this.pings = setInterval(() => { const t = Date.now(); for (const l of [...this.lines.values()]) if (t - l.born > this.times.line) l.ws.close(CLOSE.RENEW, 'identità da rinnovare'); else if (t - l.heard > 70000) l.ws.drop(); else l.ws.ping(); }, 25000); this.pings.unref();
  }
  /** Cities that were running on their own go on where they stopped. */
  async resume() { for (const [id, m] of this.vault.metas) if (m.runs && !m.quarantine) await this.wake(id, { alone: true }).catch(e => this.log(`città ${id}: non riaperta (${e.message})`)); }

  // ---- who may enter
  meta(id) { return this.vault.metas.get(id); }
  roleOf(meta, who) { if (!meta || !who) return null; if (meta.owner === who.id) return 'mayor'; if (meta.visibility !== 'privata' && Object.hasOwn(meta.members, who.id)) return 'member'; return meta.visibility === 'visitabile' || this.gulfs?.near(meta.id, who.id) ? 'visitor' : null; }
  /** Is somebody who governs it there now? */
  governed(id) { const c = this.live.get(id); return !!c && [...c.lines].some(l => l.joined && l.role !== 'visitor'); }
  /** The city, if he is its mayor; otherwise the answer of a city that is not there. */
  mine(id, who) { const m = this.meta(id); if (!m || m.owner !== who?.id) throw NOBODY(); return m; }
  card(id, who) {
    const m = this.meta(id), c = this.live.get(id), role = this.roleOf(m, who), k = c?.card || m.card, open = { id, ...k, role, awake: c?.state === 'awake', here: c ? new Set([...c.lines].map(l => l.who.id)).size : 0 };
    if (role === 'visitor') { delete open.funds; return open; } return { ...open, visibility: m.visibility, saved: m.versions.find(v => v.n === m.current)?.at ?? null, ...(m.quarantine ? { quarantine: true } : {}), ...(m.film === false ? { film: false } : {}), ...(this.gulfs?.of(id) ? { gulf: this.gulfs.of(id) } : {}), ...(role === 'mayor' ? { members: Object.entries(m.members).map(([q, p]) => ({ id: q, name: p.name, seats: this.council(m).seatsOf(q), ...(m.areas?.[q] ? { areas: m.areas[q] } : {}) })), alone: cleanAlone(m.alone), ...(m.handover ? { handover: m.handover.to } : {}) } : { owner: m.ownerName }), ...this.shares(m) };
  }
  list(who) {
    const cities = [], places = [], invites = []; for (const [id, m] of this.vault.metas) { const r = this.roleOf(m, who); if (r === 'mayor' || r === 'member') cities.push(this.card(id, who)); else if (r === 'visitor') places.push(this.card(id, who)); if (m.handover?.to === who.id) invites.push({ id, name: m.card.name, from: m.ownerName, handover: true }); }
    const last = (a, b) => (b.saved ?? 0) - (a.saved ?? 0); return { cities: cities.sort(last), invites, places: places.slice(0, 100), limits: { each: this.most.each, awakeEach: this.most.awakeEach }, ceiling: this.ceiling };
  }
  owners() { const s = new Set(); for (const m of this.vault.metas.values()) { s.add(m.owner); for (const k in m.members) s.add(k); } return s; }

  // ---- asleep and awake
  of(id) { let c = this.live.get(id); if (!c) this.live.set(id, c = { id, state: 'asleep', lines: new Set(), opening: null, touched: 0, days: 0, savedDays: 0, savedAt: 0, heard: this.now(), runs: false, card: null, listeners: new Set() }); return c; }
  wake(id, { alone = false } = {}) {
    const m = this.meta(id); if (!m) return Promise.reject(NOBODY()); const c = this.of(id); if (c.changing) return c.changing.then(() => this.wake(id, { alone })); if (c.state === 'awake') return Promise.resolve(c); if (c.opening) return c.opening; if (this.closing) return Promise.reject(new Refused('closing', 'Il server si sta riavviando.', 503, 5000));
    if (m.quarantine) return Promise.reject(new Refused('quarantine', 'Questa città ha fermato il server due volte: si può esportare o riportare a una versione precedente, non aprire.')); if (m.lost) return Promise.reject(new Refused('lost', 'Di questa città non è rimasta una copia integra.'));
    if (!alone) { let all = 0, own = 0; for (const q of this.live.values()) if (q !== c && q.state !== 'asleep') { all++; if (this.meta(q.id)?.owner === m.owner) own++; } if (own >= this.most.awakeEach) return Promise.reject(new Refused('awake_each', `Questo sindaco ha già ${own} città sveglie: una si addormenta dieci minuti dopo che è rimasta vuota.`)); if (all >= this.most.awake) return Promise.reject(new Refused('awake', 'Il server tiene sveglie troppe città: riprova più tardi.')); }
    c.state = 'loading'; c.heard = this.now(); const over = e => { if (c.opening) return c.opening; throw e ?? new Refused('restart', 'Il motore della città è ripartito: riprova.', 503, 2000); }; // the engine fell meanwhile (see fell): this opening counts no more, the next one does
    const mine = c.opening = this.load(c, m).then(() => { if (c.opening !== mine) return over(); c.state = 'awake'; c.opening = null; if (this.holding) this.pool.send(id, { t: 'hold', why: 'disco' }); if (c.listeners.size) this.pool.send(id, { t: 'listen', on: true }); return c; }, e => { if (c.opening !== mine) return over(e); c.state = 'asleep'; c.opening = null; throw e; }); return mine;
  }
  /** The newest save that opens. */
  async load(c, m) {
    const tries = [...m.versions].sort((a, b) => (b.n === m.current) - (a.n === m.current) || b.n - a.n).slice(0, 4); let last;
    for (const v of tries) try {
      const gz = await this.vault.read(c.id, v.n), r = await this.pool.open(c.id, { gz, meta: { ...this.forWorker(m), gulf: this.gulfs?.brief(c.id), kept: c.kept, ...(c.fallen ? { books: { ...m.books, asked: (m.books?.asked || 0) + 100 } } : {}) /* numbers of proposals given after the last save */ } }, this.gulfs?.of(c.id)); c.kept = null; c.fallen = false; Object.assign(c, { card: r.card, days: r.card.days, savedDays: r.card.days, savedAt: this.now(), touched: 0, runs: r.runs }); if (v !== tries[0]) { this.log(`città ${c.id}: aperta la copia ${v.n}`); c.touched = this.now(); }
      if (r.converted) this.vault.change(c.id, q => { const old = q.versions.find(k => k.n === v.n); if (old && !old.name) old.name = 'Prima dell’aggiornamento'; }).catch(() => {}); return;
    } catch (e) { if (e.lost) throw new Refused('restart', 'Il motore della città è ripartito: riprova.', 503, 2000); if (e.message === TOO_WIDE) { this.log(`città ${c.id}: non aperta, memoria libera insufficiente per la sua terra`); throw new Refused('memory', TOO_WIDE, 503, 60000); } last = e; this.log(`città ${c.id}: la copia ${v.n} non si apre (${e.message.slice(0, 120)})`); }
    throw new Refused('damaged', 'La città non si riesce ad aprire. Si può esportare o riportare a una versione precedente.', 409, last && undefined);
  }
  forWorker(m) { return { id: m.id, owner: m.owner, ownerName: m.ownerName, alone: cleanAlone(m.alone), clock: m.clock, absence: m.absence, pendingEra: m.pendingEra, ceiling: this.ceiling, ...this.around(m), office: m.office, film: m.film, books: m.books }; }
  /** Who may come in now, with what they hold: a city closed to guests keeps their seats, but gives them back to the mayor as long as it is closed. */
  around(m) { return { members: m.visibility === 'privata' ? {} : m.members, seats: m.seats, ceilings: m.ceilings, areas: m.areas, keys: (m.keys || []).map(kept) }; }
  /** Has a vote given this person the powers of the mayor in the game? */
  governs(id, who) { const m = this.meta(id); return !!m?.office && ['mayor', 'member'].includes(this.roleOf(m, who)) && this.council(m).governs({ id: who.id }); }
  council(m) { return new Council({ owner: m.owner, ownerName: m.ownerName, ...this.around(m), office: m.office ?? null }); }
  shares(m) { const C = this.council(m); return { seats: Object.fromEntries(DEPT_IDS.map(d => [d, C.holder(d).id])), ceilings: C.ceilings }; }
  /** Districts this person may entrust to a key: true for whoever governs, who has them all. */
  plots(id, who) { const m = this.meta(id), C = this.council(m); return C.mayor.id === who.id ? true : C.areas.get(who.id)?.ids ?? []; }
  /** The mayor, or who holds a department; the others get the answer of a city that is not there. */
  seated(id, who) { const m = this.meta(id), r = this.roleOf(m, who); if (r !== 'mayor' && r !== 'member') throw NOBODY(); return { m, mayor: r === 'mayor', held: this.council(m).seatsOf(who.id) }; }
  /** Keys that no longer open anything: their lines close at once (agents.mjs listens). */
  disarm(ids) { for (const k of ids) for (const f of this.stopped) f(k); }
  /** Nobody is there any more. Whoever comes while the last save is being written keeps the city awake: what he does is not in it. */
  async sleep(id) {
    const c = this.of(id), { heard } = c, needed = () => c.state !== 'awake' || c.changing || c.lines.size || c.asked || c.heard !== heard; if (c.state !== 'awake' || c.changing) return;
    for (let k = 0; k < 3 && (!k || c.touched); k++) { if (c.touched || c.days !== c.savedDays) await this.save(id); if (needed()) return; } if (c.touched) return; c.state = 'asleep'; this.hush(c); await this.pool.close(id).catch(() => {});
  }
  /** Somebody waits at the door of a city whose mayor has the most awake: the one left empty the longest goes to sleep now, saved, without waiting its ten minutes. False when all have people in them or run by themselves. */
  async makeRoom(id) {
    const own = this.meta(id)?.owner, free = [...this.live.values()].filter(c => c.id !== id && this.meta(c.id)?.owner === own && c.state === 'awake' && !c.lines.size && !c.runs && !c.listeners.size && !c.asked && !c.changing).sort((a, b) => a.heard - b.heard);
    for (const c of free) { await this.sleep(c.id).catch(() => {}); if (c.state === 'asleep') return true; } return false;
  }
  /** While fn works on a city nobody can open it: whoever asks for it waits (see wake). */
  async alter(c, fn) { let over; c.changing = new Promise(ok => { over = ok; }); try { return await fn(); } finally { c.changing = null; over(); } }
  /**
   * Takes a city from its worker while people play in it, and nothing that was answered is lost: what has already arrived is carried out and answered, then this copy stands still, and what it has more
   * than the disk is saved. What pages say meanwhile waits for the city to open again. When the disk refuses, everything goes on as before.
   */
  async shut(c) {
    const { id } = c, lines = [...c.lines]; for (const l of lines) l.held = true;
    try { const { kept } = await this.pool.ask(id, { t: 'finish' }); c.kept = kept; if (c.touched || c.days !== c.savedDays) await this.save(id); } catch (e) { c.kept = null; this.pool.send(id, { t: 'go' }); for (const l of lines) l.free(); throw e; }
    if (c.state === 'awake') { c.state = 'asleep'; await this.pool.close(id).catch(() => {}); }
  }
  /** Programs that listen to this city are told that it is over. */
  hush(c) { for (const f of c.listeners) f(null); c.listeners.clear(); }
  /** One city at a time asks its worker for a save and puts it on the disk. */
  save(id, { name, more } = {}) {
    const run = this.tail.then(async () => {
      const c = this.of(id); if (c.state !== 'awake') return null; const first = c.touched; c.touched = 0; try {
        const r = await this.pool.ask(id, { t: 'save' }), v = await this.vault.save(id, r.gz, { name, card: r.card, more: m => { m.clock = r.clock; m.absence = r.absence; m.runs = r.runs; m.pendingEra = r.pendingEra; m.books = r.books; more?.(m); } }); c.savedDays = r.card.days; c.savedAt = this.now(); c.card = r.card; this.gulfs?.read(id, r.read); return v;
      } catch (e) { c.touched ||= first || this.now(); c.savedAt = this.now() - this.times.often + 30000; c.touchedAgain = this.now() + 30000; throw e; }
    }); this.tail = run.catch(() => {}); return run;
  }
  tick() {
    const t = this.now(), stuck = this.vault.stuck && t - this.vault.stuck > this.times.disk; if (!!stuck !== this.holding) { this.holding = !!stuck; this.pool.all(stuck ? { t: 'hold', why: 'disco' } : { t: 'hold', why: null }); }
    if (!this.closing) for (const c of this.live.values()) {
      if (c.state !== 'awake' || c.saving) continue; if (c.lines.size || c.runs || c.listeners.size) c.heard = t; const ran = c.days !== c.savedDays;
      const due = (c.touched && t - c.touched >= this.times.soon && t >= (c.touchedAgain ?? 0)) || (ran && t - c.savedAt >= this.times.often), idle = !c.asked && t - c.heard >= this.times.idle; if (!due && !idle) continue;
      c.saving = true; (idle ? this.sleep(c.id) : this.save(c.id)).catch(e => { if (!e.lost) this.log(`città ${c.id}: non salvata (${e.code || e.message})`); if (this.vault.stuck) this.pool.send(c.id, { t: 'warn', text: 'Il server non riesce a scrivere sul disco: gli ultimi lavori non sono ancora al sicuro.' }); }).finally(() => { c.saving = false; });
    }
    for (const l of this.lines.values()) if (l.behind && Date.now() - l.behind > LIMITS.stuckFor + (l.large || 0) / 200 /* ms: 200 KB a second at least */) l.ws.close(CLOSE.SLOW, 'linea troppo lenta');
    if (++this.ticks % 600 === 0) for (const b of [this.orders, this.imports, this.births]) b.tidy();
  }
  ticks = 0;

  // ---- what the workers say
  told(id, m) {
    const c = this.live.get(id); if (!c) return;
    if (m.t === 'to') return this.lines.get(m.line)?.give(m); if (m.t === 'cast') { for (const l of c.lines) if (l.joined && (l.role === 'visitor') === (m.group === 'visitors') && (!m.lines || m.lines.includes(l.id))) l.give(m); return; }
    if (ROOM[m.t]) return ROOM[m.t].call(this, id, m); if (m.t === 'photo' || m.t === 'gulfop') return this.gulfs?.told(id, m); if (m.t === 'touched') { c.touched ||= this.now(); return; } if (m.t === 'card') { c.card = m.card; c.days = m.card.days; c.runs = m.runs; if (!!this.meta(id)?.runs !== m.runs && !c.noting) { c.noting = true; this.vault.change(id, q => { q.runs = m.runs; q.clock = m.clock; }).catch(() => {}).finally(() => { c.noting = false; }); } return; }
    if (m.t === 'entry') { for (const f of c.listeners) f(m.entry); return; }
    if (m.t === 'broken') this.pool.close(id).catch(() => {}).then(() => this.fell({ why: `errore del gioco: ${m.why}`, culprit: id, ids: [id] }));
  }
  /** A worker had to be stopped. The others go on from their last save; who caused it twice stays closed. */
  fell({ why, culprit, ids }) {
    this.log(`motore fermato (${why})${culprit ? `, girava la città ${culprit}` : ''}: riapro ${ids.length} città`); const back = []; for (const id of ids) { const c = this.of(id); c.state = 'asleep'; c.opening = null; c.saving = false; const lost = c.touched || c.days !== c.savedDays ? this.now() - c.savedAt : 0; for (const l of c.lines) l.fallen(); this.hush(c); c.fallen = true; c.kept = null; c.back = lost && wentBack(lost); if (id !== culprit) back.push(id); }
    const again = id => { const c = this.of(id); if (c.lines.size || c.runs) this.reopen(c, { alone: c.runs }).then(() => { if (c.back && c.state === 'awake') this.pool.send(id, { t: 'warn', text: c.back }); c.back = null; }); };
    if (this.closing) return; back.forEach(again); if (!culprit || !this.meta(culprit)) return;
    const t = this.now(); this.vault.change(culprit, m => { m.falls = [...(m.falls || []).filter(q => t - q < this.times.falls), t]; if (m.falls.length >= 2) { m.quarantine = { at: t, why: String(why).slice(0, 80) }; m.runs = false; } }).then(m => { if (m.quarantine) this.log(`città ${culprit}: in quarantena`); }, () => {}).finally(() => again(culprit));
  }

  // ---- lines
  connect(ws, who) {
    let own = 0; for (const l of this.lines.values()) if (l.who.id === who.id) own++; const l = new Line(this, ws, who); this.lines.set(l.id, l); if (this.lines.size > LIMITS.lines) l.ws.close(CLOSE.SLOW, 'il server ha troppe linee aperte'); else if (own >= LIMITS.linesPerPerson * 5) l.ws.close(CLOSE.LINES, 'troppe linee aperte'); return l;
  }
  async enter(line, hello) {
    const { who, ws } = line, role = this.roleOf(this.meta(hello.city), who); if (!role) return ws.close(CLOSE.GONE, 'questa città non c’è, o non è aperta a te'); const c = this.of(hello.city);
    if ([...c.lines].filter(l => l.who.id === who.id).length >= LIMITS.linesPerPerson) return ws.close(CLOSE.LINES, 'troppe linee aperte'); line.role = role; c.lines.add(line); line.hello = hello;
    try { await this.wake(hello.city).catch(async e => { if (e.code !== 'awake_each' || !await this.makeRoom(hello.city)) throw e; return this.wake(hello.city); }); } catch (e) { if (!(e instanceof Refused)) this.log(`città ${hello.city}: ${e.stack || e}`); return ws.close(['quarantine', 'lost', 'damaged', 'unknown'].includes(e.code) ? CLOSE.GONE : CLOSE.SLOW, (e instanceof Refused ? e.message : 'la città non si apre').slice(0, 110)); }
    if (c.lines.has(line)) this.join(line);
  }
  join(l) { if (l.joined) return; const { tab, epoch, since } = l.hello; l.held = false; l.behind = 0; l.asked = false; if (!this.pool.send(l.city, { t: 'join', line: l.id, who: { id: l.who.id, name: l.who.name }, role: l.role, tab, epoch, since, maps: l.maps })) return; l.joined = true; if (l.role !== 'visitor') this.gulfs?.presence(l.city); const early = l.early; l.early = []; for (const m of early) l.pass(m); }
  gone(l) { if (!this.lines.delete(l.id) || !l.city) return; const c = this.live.get(l.city); if (c?.lines.delete(l)) { c.heard = this.now(); if (l.joined) this.pool.send(l.city, { t: 'leave', line: l.id }); if (l.role !== 'visitor') this.gulfs?.presence(l.city); } }
  /** Lines and keys of who may no longer be there. was: the keys there were before. */
  sift(id, was = []) { const c = this.live.get(id), m = this.meta(id), keys = m?.keys || [], inside = k => ['mayor', 'member'].includes(this.roleOf(m, { id: k.by })); this.disarm([...was.filter(k => !keys.some(q => q.id === k)), ...keys.filter(k => !inside(k)).map(k => k.id)]); if (c) for (const l of [...c.lines]) { const r = this.roleOf(m, l.who); if (r !== l.role) l.ws.close(r ? CLOSE.RESTART : CLOSE.GONE, r ? 'la tua parte in città è cambiata' : 'la città è stata chiusa'); } }

  /** The cities of a gulf share a worker: one that has just joined moves there, with its lines, when the others are elsewhere. */
  async gather(id) {
    const c = this.of(id), group = this.gulfs?.of(id); if (c.state !== 'awake' || c.changing || !group || this.pool.beside(id, group)) return;
    await this.alter(c, () => this.shut(c)); await this.reopen(c, { alone: true });
  }
  /** Opens again a city that has just been closed, for the lines that are still there. If it does not open they are told, and will try again by themselves. */
  async reopen(c, how) { const lines = [...c.lines]; for (const l of lines) l.joined = false; try { await this.wake(c.id, how); } catch (e) { for (const l of lines) l.ws.close(e.code === 'quarantine' ? CLOSE.GONE : CLOSE.SLOW, e.message.slice(0, 110)); return; } for (const l of lines) if (c.lines.has(l)) this.join(l); }

  // ---- programs
  /** A command from outside a page. actor: made by the listener from the key. */
  async command(id, actor, name, input, { signal, why, propose } = {}) {
    if (!this.orders.take(actor.id)) return { ok: false, command: name, error: { code: 'busy', message: 'Troppe richieste.', hint: `Al massimo ${LIMITS.commandsPerSecond} al secondo.`, wait: 1000 } };
    const c = await this.wake(id); if (signal?.aborted) return { ok: false, command: name, error: { code: 'offline', message: 'Chi l’aveva chiesto se n’è andato mentre la città si apriva: non è stato fatto nulla.' } }; c.heard = this.now(); c.asked = (c.asked || 0) + 1; const tag = secret(), stop = () => this.pool.send(id, { t: 'cancel', tag }); signal?.addEventListener('abort', stop, { once: true });
    try { return (await this.pool.ask(id, { t: 'call', tag, actor, name, input, why, propose })).result; } catch (e) { if (e.lost) return halfway(name); throw e; } finally { signal?.removeEventListener('abort', stop); c.asked--; c.heard = this.now(); }
  }
  async listen(id, fn) { const c = await this.wake(id); c.listeners.add(fn); this.pool.send(id, { t: 'listen', on: true }); return () => { c.listeners.delete(fn); c.heard = this.now(); if (!c.listeners.size) this.pool.send(id, { t: 'listen', on: false }); }; }

  // ---- founding, bringing, taking away
  room(who) { let n = 0; for (const m of this.vault.metas.values()) if (m.owner === who.id) n++; if (n >= this.most.each) no('full', `Hai già ${n} città: per farne un'altra cancellane una.`); }
  /** One at a time, and only a short queue. */
  job(o) { if (this.queued >= 4) no('busy', 'Altre città si stanno aprendo: riprova fra poco.', 503, 5000); this.queued++; const run = this.jobs.then(() => oneJob({ ...o, opened: openedFor(this.land) }, { url: this.importer, within: this.times.import ?? 20000 + (o.gz?.length ?? 0) / 250, heap: this.land > 2048 ? 3000 : 512, log: this.log })).finally(() => { this.queued--; }); this.jobs = run.catch(() => {}); return run.catch(e => no('refused', e.message, 422)); }
  async add(who, r, more = {}) { this.room(who); const id = newId(); await this.vault.create({ id, owner: who.id, ownerName: who.name, born: this.now(), visibility: 'privata', members: {}, invites: [], keys: [], alone: cleanAlone(null), next: 0, ...more }, Buffer.from(r.gz), r.card).catch(() => no('disk', 'Il server non riesce a scrivere sul disco: riprova fra poco.', 503)); this.log(`nuova città ${id}`); return this.card(id, who); }
  async found(who, options) { this.room(who); if (!this.births.take(who.id)) no('rate', 'Troppe città nuove: aspetta un minuto.', 429, 20000); const trial = this.trial(who, options); const r = await this.job({ kind: 'found', options: { ...options, ...trial, mayor: options?.mayor || who.name.slice(0, 32) } }); return this.add(who, r, r.pendingEra ? { pendingEra: r.pendingEra } : {}); }
  /** A challenge begins: which month it is and how many times this person has tried is said by the server, not by the page. */
  trial(who, options) {
    if (options?.challenge === undefined) return {}; const month = options.challenge; if (!ready('challenge') || !challengeOf(month)) no('form', 'Questa sfida non c’è.', 400); const now = this.month();
    if (month > now) no('form', 'Questa sfida non è ancora cominciata.', 400); return { late: month < now, attempt: this.board?.attempt(who.id, month, VERSION) ?? 1 };
  }
  /** The month on the calendar of the world, 'YYYY-MM' (UTC, the same everywhere). */
  month() { const d = new Date(this.now()); return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`; }
  /** A city that is a challenge has one life: no older version, no gulf. */
  onTrial(id) { return !!(this.live.get(id)?.card || this.meta(id).card)?.challenge; }
  /** The film as bytes, for whoever may look at the city. */
  async film(id, who) { if (!ready('film') || !this.roleOf(this.meta(id), who)) throw NOBODY(); const b = await this.films.read(id).catch(() => no('disk', 'Il film non si legge: riprova fra poco.', 503)); return b ?? no('empty', 'Di questa città non c’è ancora un film.', 404); }
  async bring(who, gz) {
    this.room(who); if (!this.imports.take(who.id)) no('rate', 'Al massimo tre città al minuto: aspetta.', 429, 20000); const r = await this.job({ kind: 'import', gz });
    for (const [id, m] of this.vault.metas) if (m.owner === who.id && m.origin === r.origin) return { ...this.card(id, who), known: true, digest: r.digest }; const card = await this.add(who, r, { origin: r.origin, brought: true }); await this.withFilm(card.id, r.film); return { ...card, digest: r.digest };
  }
  // vita D: export and import of a city with its film (Films.read and Films.bring). The page puts the two together in the file it saves (src/ui/life/film.js); here the film of a file that comes in
  /** The city is there already: a film that cannot be used costs only itself. */
  async withFilm(id, film) { if (film && ready('film')) await this.films.bring(id, Buffer.from(film, 'base64')).catch(e => this.log(`città ${id}: film del file non preso (${e.code || e.message})`)); }

  /** The bytes of the save, as the page has always exported it. A city that cannot be opened is given as it is on the disk. */
  async export(id, who) { this.mine(id, who); const c = this.of(id); if (c.state === 'awake' && (c.touched || c.days !== c.savedDays)) await this.save(id).catch(() => {}); const m = this.mine(id, who); if (m.lost) no('lost', 'Di questa città non è rimasta una copia integra.'); return { gz: await this.vault.read(id), card: m.card }; }

  /** What can be done to a city, by name. Every one checks who asks, and takes only the fields it knows. */
  async act(id, name, who, b = {}) { const f = Object.hasOwn(ACTIONS, name) ? ACTIONS[name] : null; if (!f || !this.meta(id)) throw NOBODY(); return f.call(this, id, who, b); }
  change(id, fn) { return this.vault.change(id, fn).catch(e => { if (e instanceof Refused) throw e; this.log(`città ${id}: ${e.code || e.message}`); no('disk', 'Il server non riesce a scrivere sul disco: riprova fra poco.', 503); }); }
  tellWorker(id) { const m = this.meta(id); if (m) this.pool.send(id, { t: 'meta', meta: this.forWorker(m) }); }

  /** Saves everything and stops. */
  async close(patience = 48000) {
    if (this.closing) return; this.closing = true; clearInterval(this.beat); clearInterval(this.pings); this.pool.all({ t: 'hold', why: 'chiusura' }); for (const l of [...this.lines.values()]) l.ws.close(CLOSE.RESTART, 'il server si riavvia');
    await Promise.allSettled([...this.live.values()].flatMap(c => [c.opening, c.changing])); const all = [...this.live.values()].filter(c => c.state === 'awake' && (c.touched || c.days !== c.savedDays)), end = Date.now() + patience; let bad = 0;
    const late = new Promise(r => setTimeout(r, patience, 'tardi').unref()); await Promise.race([late, Promise.all(all.map(c => this.save(c.id).catch(() => { bad++; })))]); this.log(`città salvate: ${all.length - bad} su ${all.length} in ${((patience - (end - Date.now())) / 1000).toFixed(1)} s`); await this.pool.end();
  }
}

/** What a city tells about docs/VITA.md, for its record. */
const ROOM = {
  office(id, { office }) { this.vault.change(id, m => { if (office) m.office = office; else delete m.office; }).catch(() => {}); },
  /** Only these districts exist: whatever was entrusted of the others is over, or a new one with the same number would inherit it. */
  areas(id, { alive }) { this.vault.change(id, m => { for (const p in m.areas) { m.areas[p].ids = m.areas[p].ids.filter(d => alive.includes(d)); if (!m.areas[p].ids.length) delete m.areas[p]; } for (const k of m.keys) if (k.areas) k.areas = k.areas.filter(d => alive.includes(d)); }).then(() => this.tellWorker(id), () => {}); },
  film(id, { day, whole, bytes }) { if (this.meta(id)?.film !== false) this.films.append(id, { day, whole, bytes: Buffer.from(bytes) }).catch(e => { this.log(`città ${id}: film non scritto (${e.code || e.message})`); this.pool.send(id, { t: 'refilm' }); }); },
  result(id, { row }) { const m = this.meta(id); if (m) this.board?.add({ ...row, city: id, owner: m.owner }); },
};
const invited = (m, t) => m.invites.filter(q => q.until > t);
/** He is no longer in the city: neither his departments nor his keys are left, nor the offer to become its mayor. */
const forget = (m, person) => { delete m.members[person]; if (m.handover?.to === person) delete m.handover; for (const d in m.seats) if (m.seats[d] === person) delete m.seats[d]; if (m.areas) delete m.areas[person]; m.keys = m.keys.filter(k => k.by !== person); };
const ACTIONS = {
  /** A link for one person, valid a week. It opens the door; it does not give a department. */
  async invite(id, who) { this.mine(id, who); const code = secret(), until = this.now() + this.times.invite; await this.change(id, m => { m.invites = invited(m, this.now()); if (m.invites.length >= this.most.invites) no('full', 'Ci sono già dieci inviti in attesa.'); m.invites.push({ mark: mark(code), until }); if (m.visibility === 'privata') m.visibility = 'invitati'; }); this.tellWorker(id); return { code, until }; },
  async accept(id, who, b) {
    const m = this.meta(id); if (m.handover?.to === who.id && b.handover === true) { const was = m.keys.map(k => k.id); this.room(who); await this.change(id, q => { if (q.handover?.to !== who.id) throw NOBODY(); q.members[q.owner] = { name: q.ownerName, at: this.now() }; delete q.members[who.id]; q.owner = who.id; q.ownerName = who.name; q.keys = []; delete q.handover; for (const d in q.seats) if (q.seats[d] === who.id) delete q.seats[d]; if (q.areas) delete q.areas[who.id]; }); await this.gulfs?.owner(id, who); this.tellWorker(id); this.sift(id, was); return this.card(id, who); }
    if (typeof b.code !== 'string' || b.code.length > 60) throw NOBODY(); const k = mark(b.code); if (!invited(m, this.now()).some(q => same(q.mark, k))) throw NOBODY(); if (m.owner === who.id) no('own', 'Questa città è già tua: l’invito resta valido per un’altra persona.');
    await this.change(id, q => { const at = invited(q, this.now()).findIndex(z => same(z.mark, k)); if (at < 0) throw NOBODY(); if (Object.keys(q.members).length >= this.most.members) no('full', 'In questa città non c’è più posto.'); q.invites = invited(q, this.now()); q.invites.splice(at, 1); q.members[who.id] = { name: who.name, at: this.now() }; }); this.tellWorker(id); this.sift(id); return this.card(id, who);
  },
  async open(id, who, b) { this.mine(id, who); const v = b.to ?? 'invitati'; if (v !== 'invitati' && v !== 'visitabile') no('form', 'Scegli invitati o visitabile.', 400); await this.change(id, m => { m.visibility = v; }); this.tellWorker(id); this.sift(id); return this.card(id, who); },
  /** At once: guests lose their lines, keys stop working. Works and members stay. */
  async close(id, who, b) { const was = this.mine(id, who).keys.map(k => k.id); await this.change(id, m => { m.visibility = 'privata'; m.invites = []; delete m.handover; if (b.forget !== undefined) forget(m, b.forget); }); this.tellWorker(id); this.sift(id, was); return this.card(id, who); },
  async handover(id, who, b) { const m = this.mine(id, who); if (b.to === null) await this.change(id, q => { delete q.handover; }); else { if (!Object.hasOwn(m.members, b.to)) no('member', 'Si può passare la città solo a chi ne fa parte.', 400); await this.change(id, q => { q.handover = { to: b.to, at: this.now() }; }); } return this.card(id, who); },
  async alone(id, who, b) {
    this.mine(id, who); const days = b.years !== undefined ? b.years * 360 : b.days, a = cleanAlone({ ...b, days }); if (b.mode !== a.mode || (days !== undefined && !(Number.isInteger(days) && days > 0 && days <= MAX_DAYS))) no('form', 'Scegli pausa, termine (con un numero di giorni o anni) o sempre.', 400);
    if (a.speed > this.ceiling) no('ceiling', `Su questo server una città senza nessuno va al massimo a velocità ${this.ceiling}.`, 400); await this.change(id, m => { m.alone = a; delete m.clock; }); this.tellWorker(id); return { alone: a };
  },
  async versions(id, who, b) {
    this.mine(id, who); if (this.onTrial(id)) no('challenge', 'In una sfida non si torna indietro: vale la partita com’è andata.'); if (b.name !== undefined) { const name = cleanName(b.name); if (!name) no('form', 'Serve un nome.', 400); if (this.meta(id).versions.filter(v => v.name).length >= NAMED) no('full', `Ci sono già ${NAMED} versioni con un nome: togline una.`); if (this.of(id).state === 'awake') await this.save(id, { name }).catch(() => no('disk', 'Il server non riesce a scrivere sul disco: riprova fra poco.', 503)); else await this.change(id, m => { const v = m.versions.find(q => q.n === m.current); if (v) v.name = name; }); }
    if (b.drop !== undefined) await this.change(id, m => { const v = m.versions.find(q => q.n === b.drop); if (!v) no('unknown', 'Questa versione non c’è.', 404); delete v.name; }); const m = this.meta(id); return { current: m.current, versions: [...m.versions].sort((a, q) => q.n - a.n).map(({ bytes, ...v }) => v) };
  },
  /** The city goes back; who may enter, the keys and what was decided for when nobody is there do not. What it was a moment ago stays among the versions. */
  async restore(id, who, b) {
    const m = this.mine(id, who); if (this.onTrial(id)) no('challenge', 'In una sfida non si torna indietro: vale la partita com’è andata.'); if (!m.versions.some(v => v.n === b.n)) no('unknown', 'Questa versione non c’è.', 404);
    if (this.gulfs?.of(id)) { this.room(who); const r = await this.job({ kind: 'import', gz: await this.vault.read(id, b.n) }); return { ...await this.add(who, r, m.brought ? { brought: true } : {}), copy: true }; } // its neighbours have gone on: the one of then starts a life of its own, with the neighbours of before
    const c = this.of(id), busy = () => no('disk', 'Il server non riesce a scrivere sul disco: riprova fra poco.', 503); if (c.changing) no('busy', 'La città sta già tornando indietro.');
    try {
      await this.alter(c, async () => {
        const gz = await this.vault.read(id, b.n), v = m.versions.find(q => q.n === b.n); if (c.opening) await c.opening.catch(() => {}); if (c.state === 'awake') await this.shut(c).catch(busy);
        await this.vault.save(id, gz, { card: { ...m.card, ...(v.date ? { year: v.date[0], month: v.date[1], day: v.date[2], population: v.population } : {}) }, more: q => { delete q.quarantine; delete q.falls; delete q.clock; delete q.absence; delete q.pendingEra; delete q.office; /* the vote may not have been held yet: the city says so when it opens */ q.runs = false; q.restored = b.n; } }).catch(busy); c.card = null; c.runs = false; c.kept = null; // what had been proposed was about the city of a moment ago
      });
    } finally { if (c.state === 'asleep' && (c.lines.size || c.listeners.size)) await this.reopen(c, { alone: true }); } return this.card(id, who);
  },
  async delete(id, who, b) { this.mine(id, who); if (b.sure !== true) no('sure', 'Per cancellare la città serve una conferma.', 400); const c = this.of(id); if (c.changing) no('busy', 'La città sta cambiando versione.'); await this.gulfs?.bye(id); await this.alter(c, async () => { this.hush(c); for (const l of [...c.lines]) l.ws.close(CLOSE.GONE, 'la città è stata cancellata'); if (c.opening) await c.opening.catch(() => {}); if (c.state === 'awake') { c.state = 'asleep'; await this.pool.close(id).catch(() => {}); } await this.tail; await this.vault.remove(id); this.films.forget(id); this.live.delete(id); }); this.log(`città ${id} cancellata`); return { deleted: true }; },
  /** Keys for programs. Everybody makes his own, for the departments he holds; the mayor sees and stops all of them. */
  async keys(id, who, b) {
    const t = this.now(), { mayor, held } = this.seated(id, who), names = m => new Map([[m.owner, m.ownerName], ...Object.entries(m.members).map(([k, p]) => [k, p.name])]), show = (k, m) => ({ ...kept(k), byName: names(m).get(k.by) });
    if (b.revoke !== undefined) { let gone = false; await this.change(id, m => { const k = m.keys.find(q => q.id === b.revoke && (mayor || q.by === who.id)); if (!k) return; gone = true; m.keys = m.keys.filter(q => q !== k); }); if (gone) { this.tellWorker(id); this.disarm([b.revoke]); } }
    if (b.create !== undefined) {
      if (!b.create || typeof b.create !== 'object' || Array.isArray(b.create)) no('form', 'Richiesta non valida', 400); const k = newKey(b.create, { name: cleanName(b.create.name) || 'programma', by: who.id, held, plots: this.plots(id, who), now: t, most: this.times.keyMost }); if (typeof k === 'string') no('form', k, 400);
      await this.change(id, m => { m.keys = m.keys.filter(q => q.until > t); if (m.keys.filter(q => q.by === who.id).length >= this.most.keys) no('full', `Al massimo ${this.most.keys} chiavi a testa per città: fermane una.`); m.keys.push(k.kept); }); this.tellWorker(id); return { key: k.key, ...show(k.kept, this.meta(id)) };
    }
    const m = this.meta(id); return { keys: m.keys.filter(k => k.until > t && (mayor || k.by === who.id)).map(k => show(k, m)) };
  },
  /** Who holds what. Only the departments named change; forget takes a person out of the city, with his keys. */
  async seats(id, who, b) {
    const m = this.mine(id, who), was = m.keys.map(k => k.id); if (b.seats !== undefined) {
      if (!b.seats || typeof b.seats !== 'object' || Object.keys(b.seats).some(d => !DEPT_IDS.includes(d))) no('form', 'Questo settore non c’è.', 400); for (const p of Object.values(b.seats)) if (p !== null && p !== m.owner && !(typeof p === 'string' && Object.hasOwn(m.members, p))) no('member', 'Un settore si affida solo a chi fa parte della città.', 400);
      await this.change(id, q => { q.seats ??= {}; for (const [d, p] of Object.entries(b.seats)) if (p === null || p === q.owner || !Object.hasOwn(q.members, p)) delete q.seats[d]; else q.seats[d] = p; for (const [d, p] of Object.entries(b.seats)) if (p === q.owner && q.office) q.seats[d] = p; }); // after a vote what nobody holds is of who has won: the owner keeps what he takes for himself
    }
    if (b.forget !== undefined) { if (!Object.hasOwn(m.members, b.forget)) no('member', 'Questa persona non fa parte della città.', 400); await this.change(id, q => forget(q, b.forget)); }
    const now = this.meta(id); if (b.seats !== undefined || b.forget !== undefined) { this.tellWorker(id); this.sift(id, was); }
    return { seats: this.shares(now).seats, suggestion: suggest([now.owner, ...Object.entries(now.members).sort((p, q) => p[1].at - q[1].at).map(([k]) => k)]) };
  },
  /** How much a department may spend in a month; null takes the ceiling away. */
  async ceiling(id, who, b) {
    if (!this.governs(id, who)) this.mine(id, who); if (b.ceilings !== undefined) { if (!b.ceilings || typeof b.ceilings !== 'object' || Object.entries(b.ceilings).some(([d, v]) => !DEPT_IDS.includes(d) || v !== null && !isFlorins(v))) no('form', 'Un tetto è un numero di fiorini al mese per un settore.', 400); await this.change(id, q => { q.ceilings ??= {}; for (const [d, v] of Object.entries(b.ceilings)) if (v === null) delete q.ceilings[d]; else q.ceilings[d] = Math.round(v); }); this.tellWorker(id); } return { ceilings: this.shares(this.meta(id)).ceilings };
  },
  /** Districts entrusted to a member, with what he may spend there in a month: { areas: { person: { ids, ceiling? } or null } }. Only the owner. */
  async areas(id, who, b) {
    if (!ready('districts')) throw NOBODY(); const m = this.mine(id, who); if (b.areas !== undefined) {
      if (!b.areas || typeof b.areas !== 'object' || Array.isArray(b.areas)) no('form', 'Richiesta non valida', 400);
      for (const [p, a] of Object.entries(b.areas)) { if (!Object.hasOwn(m.members, p)) no('member', 'Un quartiere si affida solo a chi fa parte della città.', 400); if (a !== null && !(Array.isArray(a?.ids) && a.ids.length && a.ids.length <= 32 && a.ids.every(d => Number.isInteger(d) && d > 0 && d < 256) && (a.ceiling === undefined || a.ceiling === null || isFlorins(a.ceiling)))) no('form', 'Indica i quartieri e, se vuoi, un tetto in fiorini al mese.', 400); }
      await this.change(id, q => { q.areas ??= {}; for (const [p, a] of Object.entries(b.areas)) if (a === null || !Object.hasOwn(q.members, p)) delete q.areas[p]; else q.areas[p] = { ids: [...new Set(a.ids)], ...(isFlorins(a.ceiling) ? { ceiling: Math.round(a.ceiling) } : {}) }; }); this.tellWorker(id);
    } return { areas: this.meta(id).areas || {} };
  },
  /** The film of the city goes on, or stops and is thrown away: { on }. */
  async film(id, who, b) { if (!ready('film')) throw NOBODY(); this.mine(id, who); if (typeof b.on !== 'boolean') no('form', 'Scegli se filmare la città.', 400); await this.change(id, m => { if (b.on) delete m.film; else m.film = false; }); if (!b.on) await this.films.remove(id); this.tellWorker(id); return { on: b.on }; },
};
/** Who holds this key now, or null: see keys.mjs. */
export const holder = (cities, key) => holderIn(cities.vault.metas, key, cities.now(), (m, id) => cities.roleOf(m, { id }));

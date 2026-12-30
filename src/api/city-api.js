// The command layer. One Room per open city shared by everybody (the person, scripts, language models); one CityApi per voice in it.
// Every call answers with plain data: { ok:true, command, data } or { ok:false, command, error:{ code, message, hint } }. It never throws.
import { ApiError, Guard } from './guard.js';
import { journalOf, PERSON } from './journal.js';
import { validate, closest, publicSchema } from './schema.js';
import { cleanText } from '../core/commands.js';
import { florins } from '../core/sim/util.js';
import { memoryHost } from './host.js';
import { REGISTRY } from './registry.js';
import { hintFor } from './hints.js';
import { sentence } from './words.js';
import { blockedAt, jobYearly, siteYearly } from './running.js';
import { greatOf } from '../core/great.js';
import { TOOLS } from '../core/catalog.js';
import { defOf } from '../core/sim/shared.js';
import { placeIn, nameOut, boundsText } from './names.js';
import { barred } from '../core/life/index.js';

export const API_VERSION = '1.0';
const MAX_PROPOSALS = 20, PROPOSAL_DAYS = 60, KEEP = 60;
/** Names under which the panel shows the person and the page: nobody from outside may wear them. */
const RESERVED = new Set([PERSON, 'tu', 'io', 'gioco', 'console']);
export const nameFor = t => { const n = cleanText(t, 40); return RESERVED.has(n.normalize('NFKD').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')) ? 'aiutante' : n; };
const idle = globalThis.setImmediate ? () => new Promise(r => setImmediate(r)) : () => new Promise(r => setTimeout(r, 8));

export class Room {
  /** host: what the surroundings can do (saves, new games, camera); guard: what outsiders may do; live: a person is playing here. */
  constructor({ getGame, host, guard, live = false, patience = 45000 }) {
    this.getGame = getGame; this.host = host || {}; this.guard = guard || new Guard(); this.live = live; this.patience = patience; // ms one advance() may work before it hands back what it has
    this.tail = Promise.resolve(); this.proposals = []; this.seq = 0; this.running = null; this.waiters = new Set(); this.subs = new Set(); this.actors = new Map();
  }
  get game() { const g = this.getGame(); if (g) journalOf(g); return g; }
  /** What tells one city from another: its logbook, which goes on when the land needs a wider frame and the game becomes another object. */
  get book() { const g = this.getGame(); return g ? journalOf(g) : null; }
  /** Changes to the city happen one at a time, in the order they were asked. */
  queue(fn) { const run = this.tail.then(fn, fn); this.tail = run.catch(() => {}); return run; }
  onChange(fn) { this.subs.add(fn); return () => this.subs.delete(fn); }
  changed(what) { for (const f of [...this.subs]) f(what); }
  seen(actor) { const a = this.actors.get(actor) || { calls: 0, writes: 0 }; a.calls++; a.last = Date.now(); this.actors.set(actor, a); if (this.actors.size > 40) this.actors.delete(this.actors.keys().next().value); return a; }
  /** Stops an advance() in progress, for instance because the person pressed pause. */
  halt(why) { if (this.running) this.running.stop = why; }

  propose(actor, name, input, { cost = 0, yearly = 0, text }, why) {
    this.expire(); const says = JSON.stringify(input), twin = this.proposals.find(q => q.status === 'waiting' && q.actor === actor && q.command === name && q.book === this.book && JSON.stringify(q.input) === says);
    if (twin) { Object.assign(twin, { cost, yearly, text }); this.changed('proposal'); return twin; } // asking again does not make a second question for the person
    if (this.proposals.filter(p => p.status === 'waiting').length >= MAX_PROPOSALS) throw new ApiError('busy', 'Ci sono già venti proposte in attesa.', 'Aspetta che la persona ne decida qualcuna: guarda proposals.');
    const s = this.game?.state || { totalDays: 0 }, p = { id: ++this.seq, actor, command: name, input, text, cost, yearly, why, day: s.totalDays, book: this.book, status: 'waiting' }; this.proposals.push(p);
    while (this.proposals.length > KEEP) { const k = this.proposals.findIndex(q => q.status !== 'waiting' && q.status !== 'running'); if (k < 0) break; this.proposals.splice(k, 1); }
    this.changed('proposal'); return p;
  }
  /** Lapsed proposals, and those meant for another city: they are never carried out here. */
  expire() { const g = this.game, { book } = this, d = g?.state.totalDays ?? 0; for (const p of this.proposals) if (p.status === 'waiting' && (p.book !== book || d - p.day > PROPOSAL_DAYS)) this.settle(p, 'expired'); }
  settle(p, status, result) { p.status = status; p.book = null; if (result) p.result = result; for (const f of [...this.waiters]) f(p); this.changed('proposal'); }
  /** Only the interface calls this, on behalf of the person. */
  async decide(id, yes) {
    this.expire(); const p = this.proposals.find(q => q.id === id && q.status === 'waiting'); if (!p) return null;
    if (!yes) { this.settle(p, 'rejected'); return p; } const api = new CityApi(null, { room: this, actor: p.actor });
    p.status = 'running'; this.changed('proposal'); const r = await api.run(p.command, p.input, p);
    if (r.error?.code === 'changed') { p.status = 'waiting'; p.why = 'è cambiata da quando è stata fatta: conferma di nuovo'; this.changed('proposal'); return p; } this.settle(p, r.ok ? 'done' : 'failed', r); return p;
  }
}

export class CityApi {
  constructor(game, { actor = 'aiutante', getGame, room, host, guard, live, patience, local = false } = {}) {
    let own = game; this.room = room || new Room({ getGame: getGame || (() => own), host: host || memoryHost({ set: g => { own = g; }, get: () => own }), guard, live, patience });
    this.actor = local ? actor : nameFor(actor) || 'aiutante';
  }
  as(actor, o) { return new CityApi(null, { ...o, room: this.room, actor }); }
  get game() { return this.room.game; }
  /** The list of commands with their schemas, ready to be sent anywhere. */
  static describe(names) { return Object.values(REGISTRY).filter(c => !names || names.includes(c.name)).map(c => ({ name: c.name, title: c.title, description: c.desc, kind: c.kind, danger: !!c.danger, input: publicSchema(schemaOf(c)), ...(c.example ? { example: c.example } : {}) })); }
  describe(names) { return CityApi.describe(names); }

  /** Asks for a command by name. Reads answer at once; writes wait their turn. */
  async call(name, input, { signal } = {}) { return this.run(name, input, false, signal); }

  /** approved: the proposal the person has said yes to. */
  async run(name, input, approved, signal) {
    const fail = (code, message, hint, extra) => ({ ok: false, command: String(name).slice(0, 60), error: { code, message, ...(hint ? { hint } : {}), ...(extra || {}) } });
    try {
      let c = typeof name === 'string' && Object.hasOwn(REGISTRY, name) ? REGISTRY[name] : null;
      if (!c) { const near = closest(name, Object.keys(REGISTRY)); return fail('unknown_command', `Il comando «${cleanText(String(name), 40)}» non esiste.`, near.length ? `Forse intendevi ${near.join(', ')}?` : 'L\'elenco dei comandi si ottiene con help.'); }
      const { value, errors } = validate(schemaOf(c), input);
      if (errors.length) return fail('invalid_input', `Dati non validi: ${errors.map(e => `${e.path}: ${e.message}`).join('; ')}`, c.example ? `Esempio valido: ${JSON.stringify(c.example)}` : 'Nessun campo è necessario: prova con {}.', { problems: errors });
      const game = this.game; if (!game && !c.gameless) return fail('no_city', 'Nessuna città aperta.', 'Apri o crea una città: new_game, oppure dal menu del gioco.');
      if (c.peek?.(value)) c = { ...c, kind: 'read' }; // a rehearsal changes nothing: it needs no permission
      this.room.seen(this.actor);
      if (!approved && this.room.guard.verdict(c, this.room.live, value) === 'ask') {
        const price = await this.estimate(c, value), p = this.room.propose(this.actor, c.name, value, price, this.room.guard.level === 'act' ? 'cambia la partita della persona' : undefined);
        return { ok: true, command: c.name, pending: true, data: { proposal: p.id, status: 'waiting', cost: price.cost, ...(price.yearly ? { yearly_cost: price.yearly } : {}), asks: price.text, message: 'Proposta inviata: la persona deve approvarla. Segui l\'esito con proposals.' } };
      }
      const go = async () => { if (signal?.aborted) throw new ApiError('cancelled', 'Chi l\'aveva chiesto se n\'è andato prima che cominciasse: non ho fatto nulla.'); if (c.kind === 'write' && !approved && this.room.guard.verdict(c, this.room.live, value) !== 'go') throw new ApiError('not_allowed', 'Il permesso è cambiato mentre il comando aspettava il suo turno.', 'Rimandalo: diventerà una proposta per la persona.');
        if (game && !c.gameless && this.game !== game) throw new ApiError('refused', 'Mentre il comando aspettava il suo turno è stata aperta un\'altra città: non ho fatto nulla.', 'Riparti da status.'); if (approved) await this.stillTrue(approved, c, value); const ctx = new Ctx(this, c, this.game); ctx.approved = approved; ctx.signal = signal; ctx.allowed = () => { if (approved) return true; try { return this.room.guard.verdict(c, this.room.live, value) === 'go'; } catch { return false; } }; if (c.kind === 'write' && !c.gameless && game) { const why = barred(game, c.name, placeIn(ctx.w, c.name, value)); if (why) ctx.fail('refused', why); } const data = nameOut(this.game === game ? game?.world : null, c.name, await c.run(ctx, placeIn(ctx.w, c.name, value))); return { ok: true, command: c.name, data: data === undefined ? {} : data }; };
      if (c.kind === 'read' && game) await this.upToDate(game);
      const out = c.kind === 'write' && !c.immediate ? await this.room.queue(go) : await go();
      if (c.kind === 'write') { this.room.seen(this.actor).writes++; this.room.changed('action'); }
      return out;
    } catch (e) {
      if (e instanceof ApiError) return fail(e.code, e.message, e.hint, e.extra);
      console.error('errore interno del comando', name, e);
      return fail('internal', 'Il comando si è interrotto per un errore del gioco, non tuo.', 'Riprova; se si ripete, prova un comando diverso e segnala il problema.');
    }
  }
  /**
   * The city may have moved on between the question and the yes, or while the yes waited for its turn: consent to one price is not consent to a higher one,
   * nor to another loan that took the same place in the list. Checked at the last moment, when nothing can come in between.
   */
  async stillTrue(p, c, value) {
    if (!this.room.guard.enabled) throw new ApiError('not_allowed', 'La persona ha spento il comando esterno.'); let now; try { now = await this.estimate(c, value); } catch { return; /* no longer possible: carrying it out tells why */ }
    if (now.cost > p.cost * 1.02 + 5 || now.yearly > p.yearly * 1.05 + 12 || now.text !== p.text) { Object.assign(p, now); throw new ApiError('changed', 'La proposta è cambiata.'); }
  }
  /** Who holds power and water is worked out a little later than the building: whoever looks right after building must not find a dark town. */
  async upToDate(game) { if (!game.utilitiesPending || this.room.running) return; if (!this.room.live) return game.refreshUtilities(); const t = performance.now(); while (game.utilitiesPending && performance.now() - t < 1500 && !game.pumpUtilities(6)) await idle(); }
  /** Checks a proposal while it can still be corrected; tells its price now and every year, and says it in words. */
  async estimate(c, value) { const ctx = new Ctx(this, c, this.game), p = c.price ? await c.price(ctx, placeIn(ctx.w, c.name, value)) : 0, q = typeof p === 'number' ? { cost: p } : p; return { cost: Math.round(q.cost || 0), yearly: Math.round(q.yearly || 0), text: sentence(ctx, c, value) }; }
}
const schemaOf = c => (typeof c.input === 'function' ? c.input() : c.input);

/** What a command handler can lean on. */
class Ctx {
  constructor(api, command, game) { this.api = api; this.room = api.room; this.guard = api.room.guard; this.host = api.room.host; this.actor = api.actor; this.command = command; this.game = game; this.w = game?.world; this.s = game?.state; this.sim = game?.sim; this.journal = game && journalOf(game); }
  fail(code, message, hint, extra) { throw new ApiError(code, message, hint, extra); }
  /** The monthly ceiling. What the person has approved one by one goes through anyway, and is counted. */
  afford(cost, yearly) { if (!this.approved) this.guard.afford(this.s, cost, yearly); }
  /** Something of the game changes on behalf of this actor; money that leaves is counted against the ceiling. */
  sign(fn, { cost = 0, yearly = 0, cuts = 0, live, key } = {}) {
    this.afford(cost, yearly + Math.max(0, cuts)); const before = this.s.funds, r = this.journal.as(this.actor, fn); this.guard.spend(this.s, Math.max(0, before - this.s.funds));
    if (!this.approved && r !== false && r?.ok !== false) this.guard.commit(this.s, live ? live(r) : yearly, { cuts, key }); return r; // a yes of the person covers the yearly part too
  }
  /** The undo list is short and shared: when it overflows, the oldest step of the helper goes, not the person's. */
  fair(oldest) { const S = this.game.undoStack; if (oldest && S[0] !== oldest && oldest.actor !== this.actor) { const k = S.findIndex((e, i) => e.actor === this.actor && i < S.length - 1); if (k >= 0) { S.splice(k, 1); S.unshift(oldest); } } }
  /**
   * The one way to change districts, lines, old town, politics: Game.live (src/core/life/index.js) plus the ceilings, the logbook and the undo of who asks. fn(slot, edit) as there.
   * how: { blank, cost: florins now, yearly: florins a year from now on, text: what was done, in Italian, x, y: where, in places, undo: false when there is no way back }. Throws the reason of a refusal.
   */
  live(id, fn, how = {}) {
    const g = this.game, { cost = 0, yearly = 0 } = how; this.afford(g.state.sandbox ? 0 : cost, Math.max(0, yearly)); const oldest = g.undoStack[0], r = this.journal.as(this.actor, () => g.live(id, fn, how)); if (!r.ok) this.refuse(r.error); this.fair(oldest);
    const seq = how.undo === false ? undefined : g.undoStack.at(-1)?.seq; this.guard.spend(this.s, r.cost, seq); if (yearly && !this.approved) this.guard.commit(this.s, yearly, { step: seq }); return r;
  }
  /** The one way to build, the same the interface uses. Throws the reason of a refusal. */
  exec(cmd) {
    const g = this.game, p = g.preview(cmd, { why: true }); if (!p.ok) this.refuse(p.error + blockedAt(p, this.w), { cost: p.cost || undefined });
    const yearly = jobYearly(g, cmd, this.chain); this.afford(p.cost, yearly);
    const S = g.undoStack, oldest = S[0], r = this.journal.as(this.actor, () => g.exec(cmd)); if (!r.ok) this.refuse(r.error);
    this.fair(oldest);
    if (this.chain?.next) this.chain.now = this.chain.next;
    const seq = S.at(-1)?.seq; this.guard.spend(this.s, r.cost, seq); if (yearly && !this.approved) { const { w } = this; let step = S.at(-1), sum = yearly; const b = this.w.buildingAt(cmd.x0, cmd.y0), site = TOOLS[cmd.tool].building && b && greatOf(b.type) && b.id; this.guard.commit(this.s, () => { if (step?.undone) sum = 0; if (!S.includes(step)) step = null; return site ? siteYearly(w.buildings.get(site)) : sum; }, { step: seq, ...(site ? { key: `site:${site}` } : {}) }); } return { ...r, yearly, ...(p.reasons ? { reasons: p.reasons } : {}) };
  }
  refuse(error, extra) { this.fail('refused', error || 'Qui non si può.', /Fuori dalla mappa/.test(error) ? boundsText(this.w) : hintFor(error, this.command?.name), extra); }
  /** For calls of the game that answer {ok, error}. */
  must(r) { if (r === false) this.refuse('Il gioco non accetta questa scelta.'); if (r && r.ok === false) this.refuse(r.error); return r; }
  money(v) { return florins(v); }
  nameOf(b) { return defOf(b.type)?.name || b.type; }
}

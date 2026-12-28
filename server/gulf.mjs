// The gulfs, in the main thread. Every rule is in src/net/protocol.js; here there are turns, ceilings, the disk, and who is told what.
//
// Membership (create, invite, join, leave, close) comes from the mayor's page over HTTP. Everything a city does in its gulf comes from its worker, as a command of the city: there the gate
// has said who may, and the real funds have been looked at. The file is written before anybody hears of it, so no save knows a line of the ledger that the file has not.
// A city is told of its gulf when it opens and at every change; it takes the lines it has not read between two commands, and says how far it has read once the save that holds them is on the disk.
// Which gulf a city lives in is written only here, never in its own record: two files could disagree after a crash.
//
//   GET  region/gulfs                    { gulfs: [{ id, name, w, h, cities, mayors, online, founder, mine: [city], seats: [city] }], limits }: mine, those he is the mayor of; seats, those in which he holds one
//   GET  region/gulf/<id>?at=<token>     { at, gulf, online: [city], events, invites?, guests? }; with the token of the last answer it waits for a change, { at, same: true } when none comes
//   POST region/gulf                     { name, w, h, op } -> { id }        op: made by the page, so that asking twice makes one gulf
//   POST region/gulf/accept              { code } -> { id, name }
//   POST region/gulf/<id>/<action>       invite {} -> { code, until } · uninvite { person } or {}: that guest, or every link still waiting · join { city, x, y } · leave { city } · free { city } · rename { name } · close { sure: true }
import { randomBytes } from 'node:crypto';
import { REGION_VERSION, LIMITS, errorText, cleanRegion, applyOp, applySnap, readUpTo, setOwner, viewFor, entriesOf, regionIdFor, ledgerBalance, cityOf, pastOf } from '../src/net/protocol.js';
import { Refused, mark } from './cities.mjs';
import { StoreError } from './disk.mjs';
import { Buckets } from './limits.mjs';

const DAY = 864e5, WEEK = 7 * DAY, GUESTS = 64, LINKS = 20, KEPT = 200, SPARE = 1000;
const WORDS = { rate: 'Troppe richieste: aspetta un momento.', disk: 'Il server non riesce a scrivere sul disco: riprova fra poco.', busy: 'Il server è occupato: riprova fra poco.', full_server: 'Il server non può ospitare altri golfi.', too_many_regions: 'Hai già aperto abbastanza golfi.', elsewhere: 'Questa città vive già in un altro golfo: prima deve lasciarlo.' };
const STATUS = { rate: 429, disk: 503, busy: 503, bad_op: 400, bad_name: 400, bad_size: 400 };
const words = code => WORDS[code] || errorText(code), no = (code, text, status) => { throw new Refused(code, text || words(code), status ?? STATUS[code] ?? 409, code === 'busy' ? 2000 : undefined); };
const NOWHERE = () => new Refused('unknown', 'Questo golfo non c’è, o non ti hanno invitato.', 404);
/** What a city may ask for by itself. In the first list it is the one that acts. */
const FROM = new Set(['offer', 'gift', 'aid', 'work_start', 'work_give']), OWN = new Set([...FROM, 'accept', 'decline', 'withdraw', 'cancel', 'say']);

/** Used on load, before anything is trusted. */
export function checkGulf(d, spare = false) {
  if (d.region?.v > REGION_VERSION) throw new StoreError(`golfo scritto da una versione più nuova (${d.region.v})`); const region = cleanRegion(d.region); if (!region) throw new Error('golfo non valido');
  // The second copy may be older than what the cities have read. The numbering jumps ahead: at the next line each city settles the difference, and the accounts are those of this file.
  if (spare) for (const c of [...Object.values(region.cities), ...region.past]) { const b = c.book; c.book = { id: b.id, n: b.n + SPARE, sum: b.sum, acked: 0, base: { n: b.n + SPARE, sum: b.sum }, entries: [] }; }
  const guests = {}; for (const [k, g] of Object.entries(d.guests || {}).slice(0, GUESTS)) if (/^[\w-]{1,64}$/.test(k) && g) guests[k] = { name: String(g.name || 'Sindaco').slice(0, 40), at: +g.at || 0 };
  return { region, guests, invites: (Array.isArray(d.invites) ? d.invites : []).filter(q => typeof q?.mark === 'string' && Number.isFinite(q.until)).slice(-LINKS), touched: Number.isFinite(d.touched) ? d.touched : Date.now() };
}

/** One gulf: requests wait in line, are applied together, written once and then answered. */
class Gulf {
  constructor(home, { region, guests = {}, invites = [], touched }) { Object.assign(this, { home, region, guests, invites, touched, jobs: [], dirty: false, running: null, news: [], n: 0, waiting: new Set() }); }
  get id() { return this.region.id; }
  /** job: { run(region, this) -> answer of the protocol, with { guests, invites } when those change; firm: on the disk before the answer; city: the one that acts, told first }. Resolves with the answer. */
  add(job) { return new Promise(done => { if (this.jobs.length >= 500) return done({ ok: false, error: 'busy' }); this.jobs.push({ ...job, done }); this.start(); }); }
  start() { this.running ??= this.work().catch(e => this.home.log(`errore: ${e.stack || e}`)).finally(() => { this.running = null; if (this.jobs.length) this.start(); }); }
  async work() {
    await null; // whoever arrives in the same moment shares the same write
    while (this.jobs.length) {
      const jobs = this.jobs.splice(0, 100), answers = [], events = []; let next = { region: this.region, guests: this.guests, invites: this.invites }, firm = false; const old = this.region;
      for (const j of jobs) {
        let a; try { a = j.run(next.region, next); } catch (e) { this.home.log(`errore in una operazione: ${e.stack || e}`); a = { ok: false, error: 'busy' }; } answers.push(a); if (!a.ok) continue;
        const { region, guests = next.guests, invites = next.invites } = a; if (region !== next.region || guests !== next.guests || invites !== next.invites) { if (j.firm || a.events.length) firm = true; else this.dirty = true; next = { region, guests, invites }; events.push(...a.events); }
      }
      if (firm && !await this.write(next)) { for (const j of jobs) j.done({ ok: false, error: 'disk' }); continue; } // nothing happened: whoever asked will ask again
      Object.assign(this, next); if (firm) this.touched = this.home.now();
      const first = new Set(jobs.filter((j, i) => j.city && answers[i].ok).map(j => j.city)); for (const e of events) if (e.kind === 'city_left' || e.kind === 'city_joined') first.add(e.city); for (const id of first) this.home.tell(id);
      jobs.forEach((j, i) => j.done(answers[i])); if (next.region.rev === old.rev && !events.length) continue; this.news.push(...events); this.soon(events.length ? 100 : 1000);
    }
  }
  async write(next = this) {
    const { region, guests, invites } = next, t = performance.now(); try { await this.home.disk.saveGulf(this.id, { region, guests, invites, touched: this.home.now() }); this.dirty = false; this.home.stuck = false; const w = this.home.writes, ms = performance.now() - t; w.n++; w.ms += ms; w.worst = Math.max(w.worst, ms); return true; } catch (e) { this.home.stuck = true; this.home.log(`golfo ${this.id} non scritto: ${e.code || e.message}`); return false; }
  }
  flush() { if (this.dirty && !this.jobs.length) return this.add({ firm: true, run: (r, h) => ({ ok: true, region: r, guests: { ...h.guests }, events: [] }) }); }
  /** Changes that come together are shown together: whoever asked already has the answer. */
  soon(ms) { const at = Date.now() + ms; if (this.later && this.laterAt <= at) return; clearTimeout(this.later); this.laterAt = at; this.later = setTimeout(() => this.show(), ms); this.later.unref(); }
  show() { clearTimeout(this.later); this.later = null; this.n++; this.past = [...(this.past || []), ...this.news.map(event => ({ n: this.n, event }))].slice(-KEPT); this.news = []; for (const id in this.region.cities) this.home.tell(id); for (const w of [...this.waiting]) w.go(); }
  stop() { clearTimeout(this.later); for (const w of [...this.waiting]) w.go(); }
}

export class Gulfs {
  constructor({ disk, gulfs = [], log = () => {}, now = Date.now, limits = {} }) {
    Object.assign(this, { disk, log, now, all: new Map(), stuck: false, closed: false, cities: null, moving: new Set(), making: new Set(), writes: { n: 0, ms: 0, worst: 0 }, boot: randomBytes(4).toString('hex'), most: limits.gulfs ?? 60, each: limits.gulfsEach ?? 3, patience: limits.poll ?? 25000, polls: limits.polls ?? 6 });
    this.ops = new Buckets(limits.ops?.rate ?? 4, limits.ops?.burst ?? 40); this.talk = new Buckets(0.5, 6); this.births = new Buckets(1 / 20, 3); this.guesses = new Buckets(10 / 60, 10);
    for (const g of gulfs) { this.all.set(g.region.id, new Gulf(this, g)); const b = ledgerBalance(g.region); if (b) log(`golfo ${g.region.id}: i conti non tornano di ${b}`); }
    this.flusher = setInterval(() => { for (const g of this.all.values()) g.flush(); }, limits.flushMs ?? 15000); this.flusher.unref();
  }
  /** Joins the two halves. A crash between two files may have left the old mayor here: the record of the city is the one that counts. */
  async join(cities) {
    this.cities = cities; cities.gulfs = this;
    for (const g of this.all.values()) for (const c of [...Object.values(g.region.cities), ...g.region.past]) { const m = cities.meta(c.id); if (!m) { if (cityOf(g.region, c.id)) this.log(`golfo ${g.id}: la città ${c.id} non c’è sul disco`); } else if (m.owner !== c.owner) await this.owner(c.id, { id: m.owner, name: m.ownerName }); }
  }

  // ---- what the cities ask (server/cities.mjs)
  home(city) { for (const g of this.all.values()) if (Object.hasOwn(g.region.cities, city)) return g; return null; }
  /** The gulf a city lives in, or undefined: cities with the same one share a worker. */
  of(city) { return this.home(city)?.id; }
  /** Mayors of a gulf may look at each other's cities. */
  near(city, who) { const g = this.home(city); return !!g && Object.values(g.region.cities).some(c => c.owner === who); }
  /** What a city has to know: its gulf as its mayor sees it, with no ledger but its own, and the last lines of the gulfs it has left. */
  brief(city) {
    const g = this.home(city), pasts = []; for (const q of this.all.values()) if (q.region.past.length && pastOf(q.region, city)?.book.n) pasts.push({ id: q.id, entries: entriesOf(q.region, city) }); if (!g) return { view: null, online: [], pasts };
    const view = viewFor(g.region, g.region.cities[city].owner); for (const id in view.cities) if (id !== city) view.cities[id].book = null; return { view, online: this.online(g), pasts };
  }
  online(g) { return Object.keys(g.region.cities).filter(id => this.cities.governed(id)); }
  tell(city) { if (this.cities?.pool.has(city)) this.cities.pool.send(city, { t: 'gulf', ...this.brief(city) }); }
  /** Somebody has arrived in a city, or left it. */
  presence(city) { this.home(city)?.soon(300); }
  /** A message of the worker of that city. */
  told(city, m) {
    const g = this.home(city), meta = this.cities.meta(city); if (m.t === 'photo') { if (g) g.add({ run: r => applySnap(r, city, m.snap, this.now()) }).then(a => { if (a.error === 'disk' || a.error === 'busy') setTimeout(() => this.cities.pool.send(city, { t: 'again' }), 2000).unref(); }); return; } // a photograph that was not kept is taken again: the next one may be a month away, or never come
    const answer = a => this.cities.pool.send(city, { t: 'gulfsays', n: m.n, r: a.ok ? { ok: true, ...(a.made ? { made: a.made } : {}), ...(a.repeated ? { repeated: true } : {}) } : { ok: false, error: { code: a.error, text: words(a.error) } } });
    if (!g || !meta) return answer({ ok: false, error: 'bad_region' }); if (!OWN.has(m.op?.t)) return answer({ ok: false, error: 'bad_op' }); if (!this.ops.take(city) || (m.op.t === 'say' && !this.talk.take(city))) return answer({ ok: false, error: 'rate' });
    const op = FROM.has(m.op.t) ? { ...m.op, from: city } : m.op, who = { id: meta.owner, name: meta.ownerName, city, ...(m.as && m.as !== meta.ownerName ? { as: m.as } : {}) };
    g.add({ firm: true, city, run: r => applyOp(r, op, who, this.now(), m.id) }).then(answer);
  }
  /** marks: { gulf: line }, how far the save now on the disk has read. */
  read(city, marks) { for (const [id, n] of Object.entries(marks || {})) { const g = this.all.get(id), b = g && (cityOf(g.region, city) || pastOf(g.region, city))?.book; if (b && n > b.acked) g.add({ run: r => readUpTo(r, city, n) }); } }
  async owner(city, who) { for (const g of this.all.values()) if (cityOf(g.region, city) || pastOf(g.region, city)) { const a = await g.add({ firm: true, city, run: r => setOwner(r, city, who) }); if (!a.ok) this.log(`golfo ${g.id}: il nuovo sindaco di ${city} non è scritto (${a.error})`); } }
  /** A city that is about to be deleted leaves first: contracts end, the ledger stays. */
  async bye(city) { const g = this.home(city); if (!g) return; const c = g.region.cities[city], a = await g.add({ firm: true, run: r => applyOp(r, { t: 'leave', city }, { id: c.owner, name: c.mayor }, this.now()) }); if (!a.ok && a.error !== 'no_city') no(a.error); }

  // ---- what people ask
  /** Founder, guest, mayor of a city that lives there, or somebody who holds a seat in one. */
  knows(g, who) { return !g.region.ended && (g.region.owner === who.id || Object.hasOwn(g.guests, who.id) || Object.values(g.region.cities).some(c => c.owner === who.id || ['mayor', 'member'].includes(this.cities.roleOf(this.cities.meta(c.id), who)))); }
  open(id, who) { const g = this.all.get(id); if (!g || !this.knows(g, who)) throw NOWHERE(); return g; }
  list(who) {
    const gulfs = [...this.all.values()].filter(g => this.knows(g, who)).map(g => { const r = g.region, C = Object.values(r.cities); return { id: r.id, name: r.name, w: r.w, h: r.h, cities: C.length, mayors: new Set(C.map(c => c.owner)).size, online: this.online(g).length, founder: r.owner === who.id, mine: C.filter(c => c.owner === who.id).map(c => c.id), seats: C.filter(c => this.cities.roleOf(this.cities.meta(c.id), who) === 'member').map(c => c.id) }; });
    return { gulfs: gulfs.sort((a, b) => b.mine.length - a.mine.length || b.founder - a.founder || a.name.localeCompare(b.name, 'it')), limits: { each: this.each, size: LIMITS.size, citiesEach: LIMITS.citiesEach } };
  }
  owners() { const s = new Set(); for (const { region: r, guests } of this.all.values()) { s.add(r.owner); for (const c of [...Object.values(r.cities), ...r.past]) s.add(c.owner); for (const k in guests) s.add(k); } return s; }
  see(g, who, since) {
    const r = g.region, mine = r.owner === who.id, events = since === undefined ? [] : (g.past || []).filter(q => q.n > since).map(q => q.event);
    return { at: `${this.boot}.${g.n}`, gulf: viewFor(r, who.id), online: this.online(g), events, ...(mine ? { invites: g.invites.filter(q => q.until > this.now()).length, guests: Object.entries(g.guests).filter(([k]) => !Object.values(r.cities).some(c => c.owner === k)).map(([id, q]) => ({ id, name: q.name })) } : {}) };
  }
  /** The gulf now or, for who has already seen it, as soon as it changes. gone: a signal, when the page stops waiting. */
  async look(id, who, at, gone) {
    const g = this.open(id, who), [boot, n] = String(at || '').split('.'), since = boot === this.boot && /^\d{1,12}$/.test(n) ? +n : undefined; if (since !== g.n) return this.see(g, who, since);
    if ([...g.waiting].filter(w => w.who === who.id).length >= this.polls) no('rate'); await new Promise(ok => { const w = { who: who.id, go: () => { clearTimeout(t); g.waiting.delete(w); ok(); } }, t = setTimeout(w.go, this.patience); g.waiting.add(w); gone?.addEventListener('abort', w.go, { once: true }); });
    if (this.all.get(id) !== g || !this.knows(g, who)) throw NOWHERE(); return since === g.n ? { at, same: true } : this.see(g, who, since);
  }
  async create(who, b) {
    const op = typeof b.op === 'string' && /^[\w-]{8,48}$/.test(b.op) ? b.op : randomBytes(12).toString('hex'), id = regionIdFor(who.id, op), there = this.all.get(id); if (there) { if (there.region.owner !== who.id || there.region.ended) no('bad_op'); return { id }; } if (this.making.has(id)) no('busy');
    const live = [...this.all.values()].filter(g => !g.region.ended); if (this.all.size + this.making.size >= this.most) no('full_server'); if (live.filter(g => g.region.owner === who.id).length + this.making.size >= this.each) no('too_many_regions');
    const a = applyOp(null, { t: 'create', name: b.name, w: b.w, h: b.h, region: id }, who, this.now(), op); if (!a.ok) no(a.error); if (!this.births.take(who.id)) no('rate');
    this.making.add(id); try { const g = new Gulf(this, { region: a.region, touched: this.now() }); if (!await g.write()) no('disk'); this.all.set(id, g); this.log(`nuovo golfo ${id}`); return { id }; } finally { this.making.delete(id); }
  }
  async accept(who, b) {
    if (typeof b.code !== 'string' || b.code.length > 60 || !this.guesses.take(who.id)) throw NOWHERE(); const k = mark(b.code), t = this.now(), g = [...this.all.values()].find(q => !q.region.ended && q.invites.some(i => i.mark === k && i.until > t)); if (!g) no('invite', 'Questo invito non vale più: chiedine un altro.', 404); if (this.knows(g, who)) return { id: g.id, name: g.region.name };
    const a = await g.add({ firm: true, run: (r, h) => { if (!h.invites.some(i => i.mark === k)) return { ok: false, error: 'invite' }; if (Object.keys(h.guests).length >= GUESTS) return { ok: false, error: 'guests' }; return { ok: true, region: r, events: [], invites: h.invites.filter(i => i.mark !== k), guests: { ...h.guests, [who.id]: { name: who.name, at: t } } }; } });
    if (!a.ok) no(a.error, { invite: 'Questo invito non vale più: chiedine un altro.', guests: 'In questo golfo ci sono già troppi invitati.' }[a.error]); return { id: g.id, name: g.region.name };
  }
  async act(id, name, who, b) { const g = this.open(id, who), f = Object.hasOwn(ACTIONS, name) ? ACTIONS[name] : null; if (!f) throw NOWHERE(); if (!this.ops.take(who.id)) no('rate'); return f.call(this, g, who, b); }
  async run(g, op, who, city) { const a = await g.add({ firm: true, city, run: r => applyOp(r, op, who, this.now()) }); if (!a.ok) no(a.error); return a; }
  /** Who may look at which city has changed. */
  sift(ids) { for (const id of ids) this.cities.sift(id); }

  // ---- housekeeping
  /** A gulf without cities is forgotten after a month, a closed one at once; but only when every city that left has read its last lines. */
  async prune() {
    for (const [id, g] of this.all) { const r = g.region; if (Object.keys(r.cities).length || g.running || g.jobs.length || (!r.ended && this.now() - g.touched < 30 * DAY) || r.past.some(p => p.book.acked < p.book.n && this.cities.meta(p.id))) continue; this.all.delete(id); g.stop(); await this.disk.removeGulf(id); this.log(`golfo ${id} ${r.ended ? 'chiuso' : 'vuoto da un mese'}: tolto`); }
    for (const b of [this.ops, this.talk, this.births, this.guesses]) b.tidy();
  }
  async close() { if (this.closed) return; this.closed = true; clearInterval(this.flusher); await Promise.all([...this.all.values()].map(async g => { g.stop(); while (g.running) await g.running; clearTimeout(g.later); if (g.dirty) await g.write(); })); }
}

const founder = (g, who) => { if (g.region.owner !== who.id) no('not_founder'); };
const ACTIONS = {
  /** A link for one person, valid a week. */
  async invite(g, who) {
    founder(g, who); const code = randomBytes(16).toString('base64url'), t = this.now(), until = t + WEEK, a = await g.add({ firm: true, run: (r, h) => { const old = h.invites.filter(i => i.until > t); return old.length >= LINKS ? { ok: false, error: 'full' } : { ok: true, region: r, events: [], invites: [...old, { mark: mark(code), until }] }; } });
    if (!a.ok) no(a.error, a.error === 'full' ? 'Ci sono già venti inviti in attesa.' : undefined); return { code, until };
  },
  async uninvite(g, who, b) { founder(g, who); const a = await g.add({ firm: true, run: (r, h) => { if (b.person === undefined) return { ok: true, region: r, events: [], invites: [] }; const guests = { ...h.guests }; delete guests[b.person]; return { ok: true, region: r, events: [], guests }; } }); if (!a.ok) no(a.error); return { ok: true }; },
  /** The city wakes, says whether it can live in a gulf, takes the lot and, when the others are elsewhere, moves to their worker. */
  async join(g, who, b) {
    const meta = this.cities.mine(b.city, who), id = meta.id, old = this.home(id); if (old) { if (old !== g) no('elsewhere'); return { city: id }; } if (this.moving.has(id)) no('busy'); this.moving.add(id);
    try {
      await this.cities.wake(id); const r = await this.cities.pool.ask(id, { t: 'fit' }).catch(e => { if (e.lost) no('busy'); throw e; }); if (r.no) no(r.no === 'bad_op' ? 'not_ready' : r.no, r.no === 'bad_op' ? 'Questa città non è ancora fondata, o il suo mandato è finito.' : undefined);
      this.cities.mine(id, who); await this.run(g, { t: 'join', x: b.x, y: b.y, city: { id, name: r.name, brought: !!meta.brought } }, who, id); this.sift(Object.keys(g.region.cities));
      await this.cities.gather(id).catch(e => this.log(`città ${id}: resta dov’era (${e.message})`)); return { city: id };
    } finally { this.moving.delete(id); }
  },
  async leave(g, who, b) { const all = Object.keys(g.region.cities); await this.run(g, { t: 'leave', city: b.city }, who); this.sift(all); return { left: b.city }; },
  async free(g, who, b) { const all = Object.keys(g.region.cities); await this.run(g, { t: 'free', city: b.city }, who); this.sift(all); return { left: b.city }; },
  async rename(g, who, b) { await this.run(g, { t: 'rename', name: b.name }, who); return { name: g.region.name }; },
  async close(g, who, b) { founder(g, who); if (b.sure !== true) no('sure', 'Per chiudere il golfo serve una conferma.', 400); const all = Object.keys(g.region.cities); await this.run(g, { t: 'close' }, who); this.sift(all); this.log(`golfo ${g.id} chiuso`); return { closed: true }; },
};

/** The addresses above. reply(status, value, headers); same: the request comes from our own page; body(): its text. */
export async function gulfHttp(gulfs, req, path, who, { reply, same, body, gone }) {
  const read = req.method === 'GET' || req.method === 'HEAD';
  try {
    if (path === '/region/gulfs') { if (!read) throw new Refused('method', 'Usa GET', 405); return reply(200, gulfs.list(who)); }
    const [, , , id, action, ...rest] = path.split('/'); if (rest.length || (action !== undefined && !action)) throw NOWHERE();
    if (read) { if (!id || action !== undefined) throw NOWHERE(); return reply(200, await gulfs.look(id, who, new URL(req.url, 'http://x').searchParams.get('at'), gone)); }
    if (req.method !== 'POST') throw new Refused('method', 'Usa POST', 405); if (!same) throw new Refused('origin', 'Pagina non ammessa', 403); if (String(req.headers['content-type'] || '').split(';', 1)[0].trim().toLowerCase() !== 'application/json') throw new Refused('type', 'Serve content-type: application/json', 415);
    let m; try { m = JSON.parse(await body() || '{}'); } catch (e) { throw new Refused('form', 'Richiesta non valida', e.status || 400); } if (!m || typeof m !== 'object' || Array.isArray(m)) throw new Refused('form', 'Richiesta non valida', 400);
    if (id === undefined) return reply(200, await gulfs.create(who, m)); if (action === undefined) { if (id !== 'accept') throw NOWHERE(); return reply(200, await gulfs.accept(who, m)); } return reply(200, await gulfs.act(id, action, who, m));
  } catch (e) { if (!(e instanceof Refused)) throw e; return reply(e.status, { error: { code: e.code, text: e.message, ...(e.wait ? { wait: e.wait } : {}) } }, { ...(e.wait ? { 'retry-after': String(Math.ceil(e.wait / 1000)) } : {}), ...(!read && !req.complete ? { connection: 'close' } : {}) }); }
}

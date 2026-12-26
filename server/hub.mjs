// The regions and who is looking at them. Every rule is in src/net/protocol.js: here there are only lines, turns, ceilings and the disk.
// An operation that moves money is answered only after the disk has it; photographs of the cities are written every now and then.
import { createGunzip } from 'node:zlib';
import { PROTOCOL_VERSION, REGION_VERSION, LIMITS, errorText, cleanMessage, cleanRegion, applyOp, applySnap, ackEntries, viewFor, entriesOf, regionIdFor, ledgerBalance } from '../src/net/protocol.js';
import { Bucket, Buckets } from './limits.mjs';
import { StoreError } from './store.mjs';

const DAY = 864e5, OPENED = 24 << 20, WORDS = { rate: 'Troppe richieste: aspetta un momento', disk: 'Il server non riesce a scrivere sul disco: riprova fra poco', busy: 'Il server è occupato: riprova fra poco', region: 'Questo golfo non c’è più', full_server: 'Il server non può ospitare altri golfi', too_many_regions: 'Hai già aperto abbastanza golfi', form: 'Messaggio non valido', visit: 'La copia della città non è valida', elsewhere: 'Questa città vive già in un altro golfo: prima deve lasciarlo.', visit_early: 'La copia della città si pubblica ogni due minuti' };
const words = code => WORDS[code] || errorText(code), problem = code => ({ code, text: words(code) });

/** Used on load, before anything is trusted. */
export function checkRegion(d) {
  if (d.region?.v > REGION_VERSION) throw new StoreError(`golfo scritto da una versione più nuova (${d.region.v})`); const region = cleanRegion(d.region); if (!region) throw new Error('golfo non valido'); return { region, touched: Number.isFinite(d.touched) ? d.touched : Date.now() };
}
/** Reads a compressed city without keeping it: only its size, and that it begins like a save. */
const looksLikeCity = gz => new Promise(done => {
  let n = 0, head = ''; const z = createGunzip(), end = ok => { z.destroy(); done(ok); };
  z.on('data', d => { if (head.length < 200) head += d.subarray(0, 200).toString('latin1'); if ((n += d.length) > OPENED) end(false); }); z.on('error', () => end(false)); z.on('end', () => end(head.startsWith('{') && head.slice(0, 200).includes('"format":"poggiomare"'))); z.end(gz);
});

/** One region: requests wait in line, are applied together, written once and then answered. */
class Room {
  constructor(hub, region, touched) { Object.assign(this, { hub, region, touched, jobs: [], lines: new Set(), dirty: false, events: [], snaps: new Map(), running: null, saved: Date.now() }); }
  get id() { return this.region.id; }
  /** job: { run(region) -> answer of the protocol, done(answer), firm } */
  add(job) { if (this.jobs.length >= 500) return job.done?.({ ok: false, error: 'busy' }); this.jobs.push(job); this.start(); }
  start() { this.running ??= this.work().catch(e => this.hub.log(`errore: ${e.stack || e}`)).finally(() => { this.running = null; if (this.jobs.length) this.start(); }); }
  async work() {
    await null; // whoever arrives in the same moment shares the same write
    while (this.jobs.length) {
      const jobs = this.jobs.splice(0, 100), answers = []; let r = this.region, firm = false; const events = [];
      for (const j of jobs) {
        let a; try { a = j.run(r); } catch (e) { this.hub.log(`errore in una operazione: ${e.stack || e}`); a = { ok: false, error: 'busy' }; }
        if (a.ok && a.region !== r) { r = a.region; events.push(...a.events); if (j.firm || a.events.length) firm = true; else this.dirty = true; } if (j.force && this.dirty) firm = true; answers.push(a);
      }
      if (firm && !await this.save(r)) { this.dirty ||= r !== this.region; for (const j of jobs) j.done?.({ ok: false, error: 'disk' }); continue; } // nothing happened: whoever asked will ask again
      const old = this.region; this.region = r; if (r !== old) { this.touched = this.hub.now(); this.events.push(...events); if (this.events.length > 200) this.events.splice(0, this.events.length - 200); }
      jobs.forEach((j, i) => j.done?.(answers[i])); if (r === old) continue;
      for (const e of events) if (e.kind === 'city_left') { this.snaps.delete(e.city); this.hub.store.dropVisit(this.id, e.city).catch(() => {}); }
      for (const c of Object.values(r.cities)) if ((old.cities[c.id]?.book.n ?? 0) !== c.book.n) for (const l of this.lines) if (l.who.id === c.owner) l.entries(r, c.id);
      this.soon(events.length ? 100 : 1000);
    }
  }
  async save(region) {
    const t = performance.now(); try { this.bytes = await this.hub.store.saveRegion(this.id, { region, touched: this.hub.now() }); this.dirty = false; this.saved = Date.now(); this.hub.stuck = false; this.hub.wrote(performance.now() - t); return true; } catch (e) { this.hub.stuck = true; this.hub.log(`golfo ${this.id} non scritto: ${e.code || e.message}`); return false; }
  }
  /** Changes that come together are shown together: the one who asked already has the answer. */
  soon(ms) { const at = Date.now() + ms; if (this.later && this.laterAt <= at) return; clearTimeout(this.later); this.laterAt = at; this.later = setTimeout(() => this.show(), ms); }
  show() { clearTimeout(this.later); this.later = null; const events = this.events; this.events = []; const views = new Map(); for (const l of this.lines) l.patch(events, views); }
  view(who) { // what viewFor would leave out is not even copied
    const r = this.region, cities = {}; for (const id in r.cities) { const c = r.cities[id]; cities[id] = c.owner === who ? c : { ...c, book: null }; } const v = viewFor({ ...r, cities, recent: null, past: null }, who); v.visits = {}; for (const id in v.cities) { const s = this.hub.store.visits.get(`${this.id}/${id}`); if (s) v.visits[id] = Math.round(s.at); } return v; }
  presence() { const on = new Set([...this.lines].map(l => l.who.id)), online = Object.values(this.region.cities).filter(c => on.has(c.owner)).map(c => c.id), t = JSON.stringify({ t: 'presence', online }); for (const l of this.lines) l.raw(t); }
  /** The last photograph of a city waits for its turn: one every five seconds, the older ones are skipped. */
  snap(line, city, snap) {
    const w = this.snaps.get(city), at = w?.at ?? 0, wait = at + LIMITS.snapEvery - Date.now(); if (w?.timer) { w.next = { line, snap }; return; }
    const go = ({ line, snap }) => { const q = { at: Date.now(), timer: null, next: null }; this.snaps.set(city, q); this.add({ run: r => applySnap(r, city, snap, line.who, this.hub.now()), done: a => { if (!a.ok) { this.snaps.delete(city); line.send({ t: 'error', ...problem(a.error), about: 'snap' }); } } }); };
    if (this.region.cities[city]?.owner !== line.who.id) return line.send({ t: 'error', ...problem(this.region.cities[city] ? 'not_yours' : 'no_city'), about: 'snap' }); // before keeping anything: the names are chosen by the client
    if (wait <= 0) return go({ line, snap }); w.next = { line, snap }; w.timer = setTimeout(() => { w.timer = null; if (this.region.cities[city]) go(w.next); }, wait); w.timer.unref();
  }
  stop() { clearTimeout(this.later); for (const w of this.snaps.values()) clearTimeout(w.timer); }
}

/** One open page of one mayor. */
class Line {
  constructor(hub, ws, who) {
    Object.assign(this, { hub, ws, who, room: null, ready: false, behind: false, born: Date.now(), heard: Date.now(), strikes: 0 }); this.messages = new Bucket(20, 100); this.bytes = new Bucket(60000, 5e6);
    this.hello = setTimeout(() => ws.close(1008, 'manca il saluto'), hub.helloMs); ws.onpong = () => { this.heard = Date.now(); }; ws.onping = () => { this.heard = Date.now(); if (!this.messages.take()) this.strike(); };
    ws.ondrain = () => { if (this.behind && this.room) { this.behind = false; this.patch([]); } }; ws.onclose = () => { clearTimeout(this.hello); this.go(null); hub.gone(this); };
    ws.onmessage = t => { this.heard = Date.now(); try { this.hear(t); } catch (e) { hub.log(`errore in un messaggio: ${e.stack || e}`); ws.close(1011, 'errore interno'); } };
  }
  strike() { if (++this.strikes > 300) this.ws.close(1008, 'troppi messaggi'); }
  raw(text) { if (this.ws.waiting > this.hub.maxWaiting) { this.hub.log(`linea di ${this.who.id} troppo lenta: chiusa`); return this.ws.close(1013, 'linea troppo lenta'); } this.ws.send(text); }
  send(m) { this.raw(JSON.stringify(m)); }
  /** The whole region, unless the line is still busy with the previous one: then only the newest will be sent. */
  patch(events, views = new Map()) { if (!this.room) return; if (this.ws.waiting > 65536) { this.behind = true; return; } let t = views.get(this.who.id); if (!t) views.set(this.who.id, t = JSON.stringify({ t: 'patch', rev: this.room.region.rev, events, region: this.room.view(this.who.id) })); this.raw(t); }
  entries(region, city) { const known = region.cities[city].book.acked, entries = entriesOf(region, city).filter(e => e.n > known); if (entries.length) this.send({ t: 'entries', city, entries }); }
  go(room) { const old = this.room; if (old === room) return; this.room = room; this.behind = false; if (old) { old.lines.delete(this); old.presence(); } room?.lines.add(this); }

  hear(text) {
    if (!this.bytes.take(text.length)) return this.ws.close(1008, 'troppi dati'); const calm = this.messages.take(); if (!calm) this.strike(); let raw; try { raw = JSON.parse(text); } catch { return this.ws.close(1008, 'JSON non valido'); }
    if (text.length > LIMITS.message && raw?.t !== 'visit') return this.ws.close(1008, 'messaggio troppo grande'); const m = cleanMessage(raw);
    if (!m) { if (raw?.t === 'op' && typeof raw.id === 'string' && raw.id.length <= 48) return this.send({ t: 'result', id: raw.id, ok: false, error: problem('bad_op') }); this.strike(); return this.send({ t: 'error', ...problem('form') }); }
    if (!calm) return m.t === 'op' ? this.send({ t: 'result', id: m.id, ok: false, error: problem('rate') }) : m.t === 'hello' ? this.ws.close(1008, 'troppi messaggi') : undefined;
    if (m.t !== 'hello' && !this.ready) return this.ws.close(1008, 'prima il saluto');
    if (m.t === 'hello') {
      if (m.v !== PROTOCOL_VERSION) return this.ws.close(4003, 'versione diversa: ricarica la pagina'); clearTimeout(this.hello); this.ready = true; const room = m.region ? this.hub.rooms.get(m.region) : null; this.go(room || null);
      this.send({ t: 'welcome', v: PROTOCOL_VERSION, you: { id: this.who.id, name: this.who.name }, regions: this.hub.list(this.who) }); if (raw.region && !room) return this.send({ t: 'error', ...problem('region') });
      if (room) { this.send({ t: 'region', rev: room.region.rev, region: room.view(this.who.id) }); for (const c of Object.values(room.region.cities)) if (c.owner === this.who.id) this.entries(room.region, c.id); room.presence(); } return;
    }
    if (m.t === 'op') return this.hub.op(this, m); if (!this.room) return this.send({ t: 'error', ...problem('region') });
    if (m.t === 'snap') return this.room.snap(this, m.city, m.snap); if (m.t === 'ack') return this.room.add({ run: r => ackEntries(r, m.city, m.ids, this.who) }); if (m.t === 'visit') return this.hub.visit(this, this.room, m).catch(e => { this.hub.log(`copia non scritta: ${e.code || e.message}`); this.send({ t: 'error', ...problem('disk'), about: 'visit' }); });
  }
}

export class Hub {
  constructor({ store, regions, log = () => {}, now = Date.now, limits = {} }) {
    Object.assign(this, { store, log, now, rooms: new Map(), lines: new Set(), stuck: false, closed: false, helloMs: limits.helloMs ?? 10000, maxWaiting: limits.maxWaiting ?? 4 << 20, maxLines: limits.lines ?? 300, maxEach: limits.linesEach ?? 8, maxRegions: limits.regions ?? 60, maxOwn: limits.regionsEach ?? 3, maxAge: limits.maxAge ?? DAY / 2 });
    this.ops = new Buckets(limits.ops?.rate ?? 4, limits.ops?.burst ?? 40); this.talk = new Buckets(0.5, 6); this.births = new Buckets(1 / 20, 3); this.results = new Map(); this.making = new Set(); this.checking = 0; this.lastVisit = new Map(); this.writes = { n: 0, ms: 0, worst: 0 };
    for (const { region, touched } of regions) { this.rooms.set(region.id, new Room(this, region, touched)); const b = ledgerBalance(region); if (b) log(`golfo ${region.id}: i conti non tornano di ${b}`); }
    this.beat = setInterval(() => { const t = Date.now(); for (const l of [...this.lines]) if (t - l.born > this.maxAge) l.ws.close(4001, 'identità da rinnovare'); else if (t - l.heard > 70000) l.ws.drop(); else l.ws.ping(); }, limits.beatMs ?? 25000); this.beat.unref();
    this.flusher = setInterval(() => { for (const r of this.rooms.values()) if (r.dirty) r.add({ force: true, run: q => ({ ok: true, region: q, events: [] }) }); }, limits.flushMs ?? 15000); this.flusher.unref();
  }
  wrote(ms) { this.writes.n++; this.writes.ms += ms; this.writes.worst = Math.max(this.writes.worst, ms); }
  get full() { return this.lines.size >= this.maxLines; }
  list(who) {
    return [...this.rooms.values()].map(({ region: r, lines }) => { const C = Object.values(r.cities), on = new Set([...lines].map(l => l.who.id)); return { id: r.id, name: r.name, w: r.w, h: r.h, cities: C.length, mayors: new Set(C.map(c => c.owner)).size, online: on.size, mine: !!who && r.owner === who.id, member: !!who && C.some(c => c.owner === who.id) }; }).sort((a, b) => b.member - a.member || b.mine - a.mine || a.name.localeCompare(b.name, 'it'));
  }
  owners() { const s = new Set(); for (const { region: r } of this.rooms.values()) { s.add(r.owner); for (const c of [...Object.values(r.cities), ...r.past]) s.add(c.owner); } return s; }
  connect(ws, who) {
    const l = new Line(this, ws, who); let same = 0; for (const q of this.lines) if (q.who.id === who.id) same++; this.lines.add(l); if (same >= this.maxEach) l.ws.close(4002, 'troppe linee aperte'); return l;
  }
  gone(line) { this.lines.delete(line); }

  // ---- operations
  /** Answers already given, for whoever lost the line before hearing them. What moved something is also remembered on disk, by the protocol. */
  known(who, id) { return this.results.get(who)?.get(id); }
  keep(who, id, r) { let m = this.results.get(who); if (!m) { if (this.results.size >= 500) this.results.delete(this.results.keys().next().value); this.results.set(who, m = new Map()); } m.set(id, r); if (m.size > LIMITS.opsEach) m.delete(m.keys().next().value); }
  op(line, { id, op, region }) {
    const who = line.who, say = r => line.send({ t: 'result', id, ...r }), old = this.known(who.id, id); if (old) return say(old);
    const end = a => { const r = a.ok ? { ok: true, ...(a.made ? { made: a.made } : {}), ...(a.repeated ? { repeated: true } : {}) } : { ok: false, error: problem(a.error) }; if (!['rate', 'disk', 'busy'].includes(a.error)) this.keep(who.id, id, r); say(r); };
    if (!this.ops.take(who.id) || (op.t === 'say' && !this.talk.take(who.id))) return end({ ok: false, error: 'rate' }); if (op.t === 'create') return void this.create(who, id, op, end);
    const room = region ? this.rooms.get(region) : line.room; if (!room) return end({ ok: false, error: 'bad_region' });
    room.add({ firm: true, run: r => (op.t === 'join' && this.elsewhere(room, op.city.id, who) ? { ok: false, error: 'elsewhere' } : applyOp(r, op, who, this.now(), id)), done: a => { end(a); if (a.ok && (op.t === 'join' || op.t === 'leave' || op.t === 'free')) room.presence(); } });
  }
  /** A city lives in one gulf at a time. Only cities of the same mayor count: an id is public, and a stranger could use it to keep somebody out. */
  elsewhere(room, city, who) { for (const r of this.rooms.values()) if (r !== room && Object.hasOwn(r.region.cities, city) && r.region.cities[city].owner === who.id) return true; return false; }
  async create(who, opId, op, end) {
    const id = regionIdFor(who.id, opId), there = this.rooms.get(id); if (there) return end(there.region.owner === who.id ? { ok: true, made: id, repeated: true } : { ok: false, error: 'bad_op' }); if (this.making.has(id)) return end({ ok: false, error: 'busy' });
    const own = [...this.rooms.values()].filter(r => r.region.owner === who.id).length + [...this.making].length; if (this.rooms.size + this.making.size >= this.maxRegions) return end({ ok: false, error: 'full_server' }); if (own >= this.maxOwn) return end({ ok: false, error: 'too_many_regions' });
    const a = applyOp(null, { ...op, region: id }, who, this.now(), opId); if (!a.ok) return end(a); if (!this.births.take(who.id)) return end({ ok: false, error: 'rate' });
    this.making.add(id); const room = new Room(this, a.region, this.now()), ok = await room.save(a.region); this.making.delete(id); if (!ok) return end({ ok: false, error: 'disk' }); this.rooms.set(id, room); this.log(`nuovo golfo ${id}`); end(a);
  }

  // ---- copies to visit
  async visit(line, room, { city, data }) {
    const mine = () => room.region.cities[city]?.owner === line.who.id && this.rooms.get(room.id) === room, no = code => line.send({ t: 'error', ...problem(code), about: 'visit' }), key = `${room.id}/${city}`; if (!mine()) return no('not_yours');
    if (data === null) { this.lastVisit.delete(key); await this.store.dropVisit(room.id, city); return room.show(); }
    if (data.length > Math.ceil(LIMITS.visitBytes / 3) * 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(data)) return no('visit'); if (Date.now() - (this.lastVisit.get(key) ?? 0) < LIMITS.visitEvery) return no('visit_early'); if (this.checking >= 4) return no('busy');
    const turn = Date.now(); this.lastVisit.set(key, turn); this.checking++; try { const gz = Buffer.from(data, 'base64'); if (!await looksLikeCity(gz)) { this.lastVisit.delete(key); return no('visit'); } if (!mine() || this.lastVisit.get(key) !== turn) return; await this.store.saveVisit(room.id, city, gz); if (!mine() || this.lastVisit.get(key) !== turn) await this.store.dropVisit(room.id, city); room.show(); } finally { this.checking--; }
  }

  /** Regions nobody lives in are forgotten after a month. */
  async prune() {
    for (const [id, r] of this.rooms) if (!Object.keys(r.region.cities).length && !r.lines.size && !r.running && this.now() - r.touched > 30 * DAY) { this.rooms.delete(id); r.stop(); await this.store.removeRegion(id); this.log(`golfo ${id} vuoto da un mese: tolto`); }
    for (const [k, t] of this.lastVisit) if (Date.now() - t > LIMITS.visitEvery) this.lastVisit.delete(k); for (const b of [this.ops, this.talk, this.births]) b.tidy();
  }
  async close() {
    if (this.closed) return; this.closed = true; clearInterval(this.beat); clearInterval(this.flusher); for (const l of [...this.lines]) l.ws.close(1001, 'il server si riavvia');
    await Promise.all([...this.rooms.values()].map(async r => { r.stop(); while (r.running) await r.running; if (r.dirty) await r.save(r.region); }));
  }
}

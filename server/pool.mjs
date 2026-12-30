// The threads the cities live in, seen from the main thread: who is where, questions and answers, and a watch on whoever stops giving signs of life.
import { Worker } from 'node:worker_threads';

export const SILENCE = 15000;
/** A worker that dies soon after its start waits longer and longer before the next one; one that has lived so long begins again from nothing. READY: longer than this to be ready is a worker that will never be. */
const LIVED = 10000, READY = 60000, REST = 30000;
export const restFor = falls => (falls > 1 ? Math.min(REST, 500 * 2 ** (falls - 2)) : 0);
const HEAP = 700; // MB each: two of them, the import and the main thread stay below 2 GB
export class Lost extends Error { constructor(m = 'Il motore della città è ripartito') { super(m); this.lost = true; } }

/** One worker with its cities. sign: [beats, number of the running city]. */
class Room {
  constructor(pool, k) { this.pool = pool; this.k = k; this.cities = new Map(); this.short = 0; this.later = []; this.start(); }
  start() {
    this.sign = new Int32Array(new SharedArrayBuffer(8)); this.beat = -1; this.at = this.born = Date.now(); this.ended = false; this.ready = false;
    const w = this.worker = new Worker(this.pool.url, { workerData: { sign: this.sign, ...this.pool.settings }, resourceLimits: { maxOldGenerationSizeMb: this.pool.heap }, env: {}, execArgv: [] }); // nothing of the environment, where the secrets are, goes to the workers
    w.on('message', m => { if (this.worker === w) this.pool.hear(this, m); }); w.on('error', e => this.fall(w, e.code || e.message)); w.on('exit', c => this.fall(w, `uscita ${c}`)); for (const m of this.later.splice(0)) w.postMessage(m);
  }
  post(m) { if (this.worker) this.worker.postMessage(m); else this.later.push(m); } // between two workers what is asked waits for the next one
  /** The worker is gone, or has been stopped: another one takes its place, and whoever keeps the cities is told which one was running. */
  fall(w, why) {
    if (this.worker !== w || this.ended || this.pool.closed) return; const slot = this.sign[1], culprit = [...this.cities].find(([, s]) => s === slot)?.[0] ?? null, ids = [...this.cities.keys()];
    this.cities.clear(); w.terminate().catch(() => {}); this.worker = null; this.short = this.ready && Date.now() - this.born >= LIVED ? 0 : this.short + 1; const rest = restFor(this.short); if (rest) { this.pool.log(`motore ${this.k}: caduto ${this.short} volte di seguito appena partito, riparte fra ${rest / 1000} s`); this.nap = setTimeout(() => { if (!this.ended && !this.pool.closed) this.start(); }, rest); this.nap.unref(); } else this.start(); this.pool.drop(ids); this.pool.onfall({ why, culprit, ids });
  }
  look(now) { if (!this.worker) return; if (!this.ready) { if (now - this.born > READY) this.fall(this.worker, 'non parte'); return; } const b = Atomics.load(this.sign, 0); if (b !== this.beat) { this.beat = b; this.at = now; } else if (now - this.at > this.pool.silence) this.fall(this.worker, 'nessun segno di vita'); }
}

export class Pool {
  /** onmessage(id, message) for what a city says; onfall({ why, culprit, ids }) when a worker had to be started again. */
  constructor({ size = 2, silence = SILENCE, heap = HEAP, settings = {}, url = new URL('./worker.mjs', import.meta.url), log = () => {} } = {}) {
    Object.assign(this, { silence, heap, settings, url, log, where: new Map(), waiting: new Map(), seq: 0, slots: 0, closed: false, onmessage() {}, onfall() {} }); this.rooms = Array.from({ length: size }, (_, k) => new Room(this, k));
    let last = Date.now(); this.watch = setInterval(() => { const now = Date.now(), slept = now - last > 5000; last = now; for (const r of this.rooms) if (slept) { r.at = now; if (!r.ready) r.born = now; } else r.look(now); }, Math.min(1000, silence / 4)); this.watch.unref(); // when this very thread was held up, nobody else is to blame
  }
  hear(room, m) {
    if (m.t === 'ready') { room.ready = true; return; } if (m.t === 'log') return this.log(m.text);
    if (m.re !== undefined) { const w = this.waiting.get(m.re); if (!w) return; this.waiting.delete(m.re); return m.error ? w.no(Object.assign(new Error(m.error), { refused: true })) : w.ok(m); } if (this.where.get(m.city) === room) this.onmessage(m.city, m);
  }
  /** Questions a stopped worker will never answer. */
  drop(ids) { for (const id of ids) this.where.delete(id); for (const [n, w] of this.waiting) if (ids.includes(w.city)) { this.waiting.delete(n); w.no(new Lost()); } }
  /** group: cities that have to share a worker (those of a gulf). */
  open(id, m, group) {
    const near = group && [...this.where].find(([k]) => k !== id && this.groups?.get(k) === group)?.[1], room = near || this.rooms.reduce((a, b) => (b.cities.size + (b.worker ? 0 : 1e6) < a.cities.size + (a.worker ? 0 : 1e6) ? b : a)); (this.groups ??= new Map()).set(id, group);
    room.cities.set(id, ++this.slots); this.where.set(id, room); return this.ask(id, { ...m, t: 'open', slot: this.slots }).catch(e => { this.forget(id); throw e; });
  }
  /** Do all the cities of this group that are open share the worker of this one? */
  beside(id, group) { const room = this.where.get(id); for (const [k, r] of this.where) if (k !== id && r !== room && this.groups?.get(k) === group) return false; this.groups?.set(id, group); return true; }
  forget(id) { this.where.get(id)?.cities.delete(id); this.where.delete(id); this.groups?.delete(id); }
  has(id) { return this.where.has(id); }
  send(id, m) { const r = this.where.get(id); if (!r) return false; r.post({ ...m, city: id }); return true; }
  ask(id, m) { return new Promise((ok, no) => { const re = ++this.seq; if (!this.where.has(id)) return no(new Lost('La città dorme')); this.waiting.set(re, { ok, no, city: id }); try { this.send(id, { ...m, re }); } catch (e) { this.waiting.delete(re); no(e); /* what cannot be copied has no answer */ } }); }
  /** Whoever comes back while the city is closing may have opened it again, even in another worker: that one stays. */
  async close(id) {
    const room = this.where.get(id), slot = room?.cities.get(id), last = this.seq + 1; try { return await this.ask(id, { t: 'close' }); } finally {
      if (room && room.cities.get(id) === slot) { if (this.where.get(id) === room) this.forget(id); else room.cities.delete(id); }
      for (const [n, w] of this.waiting) if (w.city === id && n <= last) { this.waiting.delete(n); w.no(new Lost()); } // what was asked before and the city, closing, has not answered: nobody else will
    }
  }
  all(m) { for (const r of this.rooms) r.post(m); }
  stats() { return Promise.all(this.rooms.map(r => new Promise(ok => { const re = ++this.seq; this.waiting.set(re, { ok, no: () => ok(null), city: null }); r.post({ t: 'stats', re }); }))); }
  async end() { if (this.closed) return; this.closed = true; clearInterval(this.watch); for (const w of this.waiting.values()) w.no(new Lost('Il server si ferma')); this.waiting.clear(); await Promise.all(this.rooms.map(r => { r.ended = true; clearTimeout(r.nap); return r.worker?.terminate(); })); }
}

/** A thread for one job: an import or the founding of a city. Rejects with a text for the player; stopped after `within` ms. */
export function oneJob(job, { within = 20000, heap = 512, url = new URL('./import-worker.mjs', import.meta.url), log = () => {} } = {}) {
  return new Promise((ok, no) => {
    const w = new Worker(url, { workerData: job, resourceLimits: { maxOldGenerationSizeMb: heap }, env: {}, execArgv: [] }); let over = false;
    const end = (f, v) => { if (over) return; over = true; clearTimeout(t); w.terminate().catch(() => {}); f(v); }, bad = text => end(no, Object.assign(new Error(text), { refused: true })), t = setTimeout(() => bad('Il file ha richiesto troppo tempo: non è stato aperto.'), within);
    w.on('message', m => { if (m.why) log(`apertura non riuscita: ${m.why.slice(0, 300)}`); if (m.ok) end(ok, m); else bad(m.text); }); w.on('error', e => { log(`apertura interrotta: ${e.code || e.message}`); bad('La città è troppo grande per essere aperta.'); }); w.on('exit', () => bad('La città non si può aprire.'));
  });
}

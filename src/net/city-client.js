// The line of a page with the city it governs or visits: it opens it, keeps it, picks it up again where it was, and carries commands and questions one number at a time.
// No DOM and no game: it can be tried in Node with a pretended socket. What the messages say about the city is for who listens (src/ui/remote-game.js); the shapes are in city-protocol.js.
// A command keeps its number until it has an answer. After a drop it leaves again only if the city is still in the same epoch: then the server recognises the number and never does it twice.
import { CITY_PROTOCOL, SUBPROTOCOL, LIMITS, CLOSE, LOCAL_ERRORS, DATA_LAYERS, fromServer } from './city-protocol.js';

/** idle: not opened yet; connecting; online; offline: there is a server, not now, and we try again. The others wait for a person: expired: the login ran out; crowded: too many pages open; outdated: reload the page; gone: no longer admitted, or no longer there; closed: by us. */
export const LINES = ['idle', 'connecting', 'online', 'offline', 'expired', 'crowded', 'outdated', 'gone', 'closed'];
/** Pure: how long to wait before trying again, a little different for everybody. */
export const backoff = (n, random = Math.random) => Math.round(Math.min(20000, 500 * 2 ** Math.min(n, 6)) * (0.7 + random() * 0.6));
/** ms: an answer that takes longer makes the line slow; without a sign of life for so long while we wait the line is dead; after so much silence we ask for a sign; a city that sleeps may need a while to wake. */
const SLOW = 2000, DEAD = 10000, QUIET = 30000, WAKING = 40000, TICK = 1000, MOST = LIMITS.results - 20;
const newTab = () => [...globalThis.crypto.getRandomValues(new Uint32Array(3))].map(v => v.toString(36)).join('').padEnd(12, '0');
const refused = e => ({ ok: false, error: { ...e } }), bytes = t => (t.length * 3 <= LIMITS.fromPage ? t.length : new TextEncoder().encode(t).length);

export class CityClient {
  /**
   * url: ws address of the line. onMessage(m): every message about the city, already checked, in order; when it throws, the whole picture is asked for again. check(): asked when a line does not even open, it resolves with 'expired', 'gone' or anything else for "try again".
   * Everything the browser gives can be handed in from outside.
   */
  constructor({ url, city, onMessage = () => {}, check = async () => null, WebSocket = globalThis.WebSocket, random = Math.random, now = Date.now, later = (f, ms) => setTimeout(f, ms), never = t => clearTimeout(t), tab = newTab(), onLine = () => globalThis.navigator?.onLine !== false } = {}) {
    Object.assign(this, { url, city, onMessage, check, WebSocket, random, now, later, never, tab, onLine }); this.subs = new Set(); this.link = 'idle'; this.slow = false; this.you = null; this.epoch = null; this.rev = 0; this.n = 0; this.tries = 0; this.failed = 0;
    this.waiting = new Map(); this.layers = []; this.seen = true; this.ws = null; this.ready = false; this.heard = 0; this.looked = -1e9; this.speed = null;
  }
  // ---- listeners: fn(what, payload). what: 'link' (its new state) | 'slow' (true or false) | 'unsure' (how many commands may have been lost)
  subscribe(fn) { this.subs.add(fn); return () => this.subs.delete(fn); }
  tell(what, p) { for (const f of [...this.subs]) { try { f(what, p); } catch (e) { console.warn('linea della città', e); } } }
  set(link) { if (this.link === link) return; this.link = link; this.tell('link', link); }
  get online() { return this.link === 'online'; }

  // ---- the line
  /** Opens the line; after `expired`, `crowded`, `gone` and `closed` it opens it again. Safe to call at any time. */
  open() { if (this.ws) return; this.never(this.timer); this.tries = 0; this.closed = false; this.dial(); this.beat(); }
  /** The network is back, or the page is looked at again: no need to wait for the turn. */
  wake() { if (this.link === 'offline' && !this.ws) this.open(); }
  close() { if (this.link === 'closed') return; this.stop('closed'); for (const q of [...this.waiting.values()]) this.settle(q, refused(LOCAL_ERRORS.closed)); }
  /** No more attempts until somebody calls open(). */
  stop(link) { this.closed = true; this.never(this.timer); this.never(this.clock); const ws = this.ws; this.ws = null; this.ready = false; for (const q of this.waiting.values()) q.sent = false; this.calm(); ws?.close(1000); this.set(link); if (link === 'gone' || link === 'outdated') for (const q of [...this.waiting.values()]) this.settle(q, refused(LOCAL_ERRORS.unsure)); }
  dial() {
    if (this.closed || this.ws) return; if (!this.onLine()) return this.again(); if (this.link !== 'offline') this.set('connecting');
    let ws; try { ws = new this.WebSocket(this.url, [SUBPROTOCOL]); } catch { return this.again(); } this.ws = ws; this.ready = false; this.opened = false; this.heard = this.now();
    ws.onopen = () => { if (this.ws !== ws) return; this.opened = true; this.heard = this.now(); this.send({ t: 'hello', v: CITY_PROTOCOL, city: this.city, tab: this.tab, ...(this.epoch && !this.stale ? { epoch: this.epoch, since: this.rev } : {}) }); };
    ws.onmessage = e => { if (this.ws === ws) this.hear(e.data); }; ws.onerror = () => {}; ws.onclose = e => { if (this.ws === ws) this.lost(e.code, e.reason); };
  }
  lost(code, reason = '') {
    this.why = code === CLOSE.SLOW ? String(reason) : ''; /* the server said why, in words for people */ const { opened, ready } = this; this.ws = null; this.ready = false; for (const q of this.waiting.values()) q.sent = false; this.calm(); if (this.closed) return;
    if (code === CLOSE.LINES) return this.stop('crowded'); if (code === CLOSE.RELOAD) return this.stop('outdated'); if (code === CLOSE.GONE) return this.stop('gone'); this.set('offline');
    if (code === CLOSE.RENEW && ready) { this.tries = 0; return this.dial(); } // the server only wants to see again who we are
    if (opened) return this.again(); const k = ++this.failed; // the browser does not say why a line does not open: it is asked separately
    Promise.resolve().then(() => this.check()).catch(() => null).then(r => { if (this.closed || this.ws || k !== this.failed) return; if (r === 'expired' || r === 'gone') this.stop(r); else this.again(); });
  }
  again() { this.set('offline'); this.never(this.timer); if (!this.closed) this.timer = this.later(() => this.dial(), backoff(this.tries++, this.random)); }
  /** The picture no longer holds together: drop the line and ask for the whole of it. */
  resync() { this.stale = true; this.drop(); }
  drop() { const ws = this.ws; if (!ws) return; ws.onclose = null; this.lost(0); ws.close(1000); }
  send(m) { if (this.ws?.readyState !== 1) return false; this.ws.send(typeof m === 'string' ? m : JSON.stringify(m)); return true; }
  calm() { if (this.slow) { this.slow = false; this.tell('slow', false); } }

  hear(raw) {
    this.heard = this.now(); const r = fromServer(raw); if (!r.ok) { if (!r.unknown) this.resync(); return; } const { m } = r;
    if (m.t === 'done' || m.t === 'answer') { const q = this.waiting.get(m.n); if (m.t === 'done') this.deliver(m); if (q) { const { t: _, n, ...rest } = m; this.settle(q, rest); } return; }
    if (m.t === 'f' || m.t === 'land') { if (!this.ready || m.rev <= this.rev) return; if (m.rev !== this.rev + 1) return this.resync(); if (this.deliver(m)) { this.rev = m.rev; if (m.t === 'land') this.epoch = m.epoch; } return; }
    if (m.t === 'city') { const old = this.epoch; if (!this.deliver(m)) return; this.epoch = m.epoch; this.rev = m.rev; this.stale = false; if (m.you) this.you = m.you; return this.enter(old === null || old === m.epoch); }
    if (m.t === 'same') { if (m.epoch !== this.epoch) return this.resync(); if (m.you) this.you = m.you; if (this.deliver(m)) this.enter(true); return; }
    if (this.ready) this.deliver(m);
  }
  deliver(m) { try { this.onMessage(m); return true; } catch (e) { if (e?.name !== 'StreamError') console.error('messaggio della città', e); this.resync(); return false; } }
  /** The city is on screen again. known: it is the one our commands were meant for. */
  enter(known) {
    if (this.ready) return; this.ready = true; this.tries = 0; this.failed = 0; if (this.layers.length) this.send({ t: 'watch', layers: this.layers }); let lost = 0;
    for (const q of [...this.waiting.values()]) { if (q.sent) continue; if (q.cmd && !known) { lost++; this.settle(q, refused(LOCAL_ERRORS.unsure)); } else this.post(q); } this.set('online'); if (this.seen) this.send({ t: 'seen', rev: this.rev }); if (lost) this.tell('unsure', lost);
  }

  // ---- commands and questions
  settle(q, r) { this.waiting.delete(q.n); if (![...this.waiting.values()].some(k => this.now() - k.at > SLOW)) this.calm(); q.done(r); }
  post(q) { q.sent = this.send(q.text); q.at = this.now(); }
  /** A number is spent only on what leaves. The promise never fails: it resolves with { ok, data, rev?, undo?, pending? } or { ok: false, error: { code, message, hint? } }. */
  carry(m, cmd) {
    if (!this.online) return { n: 0, answer: Promise.resolve(refused(this.link === 'closed' ? LOCAL_ERRORS.closed : LOCAL_ERRORS.offline)) }; if (this.waiting.size >= MOST) return { n: 0, answer: Promise.resolve(refused({ code: 'busy', message: 'Troppi lavori in attesa di risposta: aspetta un momento.' })) };
    const n = this.n + 1, text = JSON.stringify({ ...m, n }); if (bytes(text) > LIMITS.fromPage) return { n: 0, answer: Promise.resolve(refused(LOCAL_ERRORS.too_big)) }; this.n = n;
    const q = { n, text, cmd, sent: false, at: this.now() }, answer = new Promise(ok => { q.done = ok; }); this.waiting.set(n, q); this.post(q); return { n, answer };
  }
  /** { n, answer }: n is 0 when the command has not left. */
  command(name, input = {}, why, propose) { return this.carry({ t: 'cmd', name, input, ...(why ? { why } : {}), ...(propose ? { propose: true } : {}) }, true); }
  ask(q, more = {}) { return this.carry({ t: 'ask', ...more, q }, false).answer; }
  speedTo(speed) { return this.ready && this.send({ t: 'clock', speed }); }
  pause(on) { return this.ready && this.send({ t: 'clock', pause: !!on }); }
  /** The data maps on screen, the whole list. */
  watch(layers) { const l = [...new Set(layers)].filter(k => DATA_LAYERS.includes(k)); if (l.length === this.layers.length && l.every(k => this.layers.includes(k))) return; this.layers = l; if (this.ready) this.send({ t: 'watch', layers: l }); }
  /** Where the eye is, in names; more often than once a second it is not told. */
  look(x, y) { const t = this.now(); if (!this.ready || t - this.looked < LIMITS.lookEvery) return false; this.looked = t; const c = v => Math.max(LIMITS.coordMin, Math.min(LIMITS.coordMax, Math.round(v))); return this.send({ t: 'look', x: c(x), y: c(y) }); }
  /** Is the page being looked at? While it is, the calendar goes on. */
  visible(on) { on = !!on; if (on === this.seen) return; this.seen = on; if (this.ready) this.send(on ? { t: 'seen', rev: this.rev } : { t: 'away' }); if (on) this.wake(); }

  // ---- every second
  beat() { this.never(this.clock); this.clock = this.later(() => { if (this.closed) return; this.beat(); this.tick(); }, TICK); }
  tick() {
    const t = this.now(), still = t - this.heard; if (!this.ws) return; if (!this.ready) { if (still > (this.opened ? WAKING : DEAD)) this.drop(); return; } if (this.seen) this.send({ t: 'seen', rev: this.rev });
    let old = 0; for (const q of this.waiting.values()) old = Math.max(old, t - q.at); if (old > SLOW && !this.slow) { this.slow = true; this.tell('slow', true); }
    if (old > DEAD && still > DEAD) return this.drop(); if (this.seen && still > QUIET && !this.waiting.size && this.probe) this.ask('tile', this.probe());
  }
}

// The line with the region server: is there one, who am I, the region as it stands, and the operations that wait their turn. No DOM, no game: it can be tried in Node with a pretended socket.
// An operation keeps its id until the server has answered for good, through lost lines and reloads: it is carried out once.
import { PROTOCOL_VERSION } from './protocol.js';
export const SUBPROTOCOL = 'poggiomare.region.v1';
/** idle: not asked yet; probing; absent: this copy of the game has no region; enter: the invitation is asked for; expired: the login ran out; connecting; online; offline: there is a server, not now; outdated: another version. */
export const LINKS = ['idle', 'probing', 'absent', 'enter', 'expired', 'connecting', 'online', 'offline', 'outdated'];
const KEEP = 'poggiomare.regione', AGAIN = new Set(['rate', 'disk', 'busy']), MAX_QUEUE = 40, OP_LIFE = 7 * 864e5;
const LOST = { code: 'offline', text: 'La linea è caduta: riprovo da solo appena torna.' };
/** Pure: how long to wait before trying again, a little different for everybody. */
export const backoff = (n, random = Math.random) => Math.round(Math.min(30000, 1000 * 2 ** Math.min(n, 5)) * (0.7 + random() * 0.6));

export class RegionClient {
  /** Everything the browser gives can be handed in from outside. base: address of the page. */
  constructor({ base = globalThis.document?.baseURI || 'http://localhost/', fetch = globalThis.fetch?.bind(globalThis), WebSocket = globalThis.WebSocket, storage = safeStorage(), random = Math.random, now = Date.now, later = (f, ms) => setTimeout(f, ms), never = t => clearTimeout(t), uuid = newId, onLine = () => globalThis.navigator?.onLine !== false } = {}) {
    Object.assign(this, { base, fetch, WebSocket, storage, random, now, later, never, uuid, onLine }); this.subs = new Set(); this.link = 'idle'; this.auth = null; this.you = null; this.regions = []; this.region = null; this.rev = 0; this.online = []; this.why = ''; this.want = null; this.tries = 0; this.answers = new Map();
    const kept = this.read(); this.queue = kept.queue; this.last = kept.region; // the gulf looked at last
  }
  url(path) { return new URL(path, this.base).href; }
  // ---- listeners: fn(what, payload). what: 'link' | 'region' | 'presence' | 'entries' | 'events' | 'queue' | 'regions' (the list, when it changed)
  subscribe(fn) { this.subs.add(fn); return () => this.subs.delete(fn); }
  tell(what, p) { for (const f of [...this.subs]) { try { f(what, p); } catch (e) { console.warn('regione', e); } } }
  set(link, why = '') { if (this.link === link && this.why === why) return; this.link = link; this.why = why; this.tell('link', link); }
  read() { try { const o = JSON.parse(this.storage?.getItem(KEEP)) || {}; return { queue: (Array.isArray(o.queue) ? o.queue : []).filter(q => q && typeof q.id === 'string' && q.op && typeof q.op === 'object' && typeof q.who === 'string' && this.now() - q.at < OP_LIFE).slice(-MAX_QUEUE), region: typeof o.region === 'string' ? o.region : null }; } catch { return { queue: [], region: null }; } }
  write() { try { this.storage?.setItem(KEEP, JSON.stringify({ queue: this.queue, region: this.last })); } catch { /* only for this page */ } }

  // ---- who is there
  /** Asks once and quietly: a plain copy of the game carries a file that says no, so that nothing is missing and nothing is written in the console. */
  async probe({ again = false } = {}) {
    if (this.asking) return this.asking; if (!again && !['idle', 'offline'].includes(this.link)) return this.link;
    return this.asking = this.ask().finally(() => { this.asking = null; });
  }
  /** 'absent' with the reason 'silent': nobody answered, which may pass. Without it, the copy of the game said that there is no gulf. */
  async ask() {
    if (!this.onLine()) { this.set(this.auth ? 'offline' : 'absent'); return this.link; } if (!this.auth && this.why !== 'silent') this.set('probing');
    try {
      if (!this.auth) { const r = await this.get('region.json'); if (r.gone) return this.set('expired'), this.link; if (!r.data?.region) { this.set('absent', r.status >= 500 ? 'silent' : ''); return this.link; } }
      const r = await this.get('region/me'); if (r.gone || r.status === 401) { this.set('expired'); return this.link; } if (!r.data?.auth) { this.set(this.auth ? 'offline' : 'absent', !this.auth && r.status >= 500 ? 'silent' : ''); return this.link; }
      if (Number.isInteger(r.data.v) && r.data.v !== PROTOCOL_VERSION) { this.set('outdated'); return this.link; }
      this.auth = r.data.auth; this.you = r.data.you || null; if (!this.you) { this.set(this.auth === 'local' ? 'enter' : 'expired'); return this.link; }
      if (this.link !== 'online') this.set('connecting'); return this.link;
    } catch { this.set(this.auth ? 'offline' : 'absent', this.auth ? '' : 'silent'); return this.link; }
  }
  /** gone: the proxy sends to its login page instead of answering. A redirect is never followed: it leads to another site. */
  async get(path) {
    const r = await this.fetch(this.url(path), { cache: 'no-store', credentials: 'same-origin', redirect: 'manual', headers: { accept: 'application/json' } }); if (r.type === 'opaqueredirect' || r.status >= 300 && r.status < 400 || r.status === 401 && path !== 'region/me') return { gone: true, status: r.status };
    let data = null; try { data = await r.json(); } catch { /* not ours */ } return { status: r.status, data: r.ok ? data : null, error: data?.error };
  }
  /** At home: invitation and name the first time, invitation and return code from another browser. */
  async enter({ code, name, pass }) {
    let r, data; try { r = await this.fetch(this.url('region/enter'), { method: 'POST', credentials: 'same-origin', redirect: 'manual', headers: { 'content-type': 'application/json' }, body: JSON.stringify(pass ? { code, pass } : { code, name }) }); data = await r.json(); } catch { return { ok: false, error: { code: 'offline', text: 'Il server non risponde: controlla la rete e riprova.' } }; }
    if (!r.ok || !data?.you) return { ok: false, error: data?.error || { code: 'internal', text: 'Il server non ha accettato l’ingresso.' } };
    this.you = data.you; this.pass = data.pass; this.set('connecting'); this.open(this.want || this.last); return { ok: true, you: data.you, pass: data.pass };
  }
  async exit() { this.close(); try { await this.fetch(this.url('region/leave'), { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: '{}' }); } catch { /* it will expire */ } this.you = null; this.region = null; this.set('enter'); }
  /** The gulfs there are, asked again. */
  async list() { try { const r = await this.get('region/list'); if (r.gone) this.set('expired'); if (Array.isArray(r.data?.regions)) { const news = JSON.stringify(this.regions) !== JSON.stringify(r.data.regions); this.regions = r.data.regions; if (news) this.tell('regions', this.regions); } } catch { /* the old list stays */ } return this.regions; }
  /** Out of the gulf on screen, back to the list. */
  leaveView() { this.want = null; this.region = null; this.online = []; this.last = null; this.write(); if (this.ready) this.hello(); this.tell('region', null); }
  async visit(region, city) {
    try { const r = await this.get(`region/${encodeURIComponent(region)}/visit/${encodeURIComponent(city)}`); if (r.gone || r.status === 401) { this.set('expired'); return { ok: false, error: { code: 'expired', text: 'L’accesso è scaduto.' } }; } return r.data ? { ok: true, data: r.data } : { ok: false, error: r.error || { code: 'unknown', text: 'Questa città non si può visitare.' } }; }
    catch { return { ok: false, error: { code: 'offline', text: 'Il server non risponde.' } }; }
  }

  // ---- the line
  /** Opens the line, on a region if one is given. Safe to call again. */
  open(region = null) {
    this.want = region || null; this.closed = false; if (this.ws && this.ws.readyState === 1 && this.ready) { if (region && this.region?.id !== region) { this.region = null; this.hello(); } return; }
    if (this.ws) return; this.never(this.timer); this.dial();
  }
  dial() {
    this.timer = null; if (this.closed) return; if (!this.onLine()) { this.set('offline'); return; } if (this.link !== 'offline') this.set('connecting');
    let ws; const at = this.url('region/ws').replace(/^http/, 'ws'); try { ws = new this.WebSocket(at, [SUBPROTOCOL]); } catch { this.set('offline'); return; } this.ws = ws; this.ready = false;
    ws.onopen = () => { if (this.ws === ws) this.hello(); };
    ws.onmessage = e => { if (this.ws !== ws) return; let m; try { m = JSON.parse(e.data); } catch { return; } if (m && typeof m === 'object') this.hear(m); };
    ws.onclose = e => { if (this.ws !== ws) return; this.ws = null; const was = this.ready; this.ready = false; this.online = []; for (const q of this.queue) q.sent = false; if (this.closed) return; this.lost(e.code, was); };
  }
  hello() { this.send({ t: 'hello', v: PROTOCOL_VERSION, ...(this.want ? { region: this.want } : {}) }); }
  async lost(code, was) {
    if (code === 4003) { this.set('outdated'); return; } if (code === 4002) { this.closed = true; this.set('offline', 'Hai troppe pagine aperte su questo golfo: chiudine una e riprova.'); return; }
    this.set('offline'); if (was) this.tries = 0;
    // a line that does not open may be a login that ran out: the browser does not say why, so it is asked separately
    if (!was || code === 4001) { const l = await this.ask(); if (this.closed || this.ws) return; if (l !== 'connecting' && l !== 'offline') return; this.set('offline'); } this.again();
  }
  again() { this.never(this.timer); if (this.closed || !this.onLine()) return; this.timer = this.later(() => this.dial(), backoff(this.tries++, this.random)); }
  /** The network is back, or the page is looked at again: no need to wait for the turn. */
  wake() { if (this.closed || this.link === 'online' || this.ws || this.link === 'absent' || this.link === 'idle') return; this.never(this.timer); this.tries = 0; if (this.link === 'expired' || this.link === 'enter') return this.ask().then(l => { if (l === 'connecting' && !this.ws) this.dial(); }); this.dial(); }
  close() { this.closed = true; this.never(this.timer); const ws = this.ws; this.ws = null; this.ready = false; this.online = []; ws?.close(1000); }
  send(m) { if (this.ws?.readyState !== 1) return false; this.ws.send(JSON.stringify(m)); return true; }

  hear(m) {
    if (m.t === 'welcome') {
      this.ready = true; this.tries = 0; if (m.you?.id) this.you = { id: String(m.you.id), name: String(m.you.name || '') }; this.regions = Array.isArray(m.regions) ? m.regions : []; if (!this.want) this.region = null; this.set('online'); this.tell('region', null); this.flush();
    } else if (m.t === 'region' || m.t === 'patch') {
      if (!m.region || m.t === 'patch' && this.region?.id === m.region.id && m.rev < this.rev) return; this.region = m.region; this.rev = m.rev; this.want = m.region.id; if (this.last !== m.region.id) { this.last = m.region.id; this.write(); } this.tell('region', m.region); if (m.events?.length) this.tell('events', m.events);
    } else if (m.t === 'result') {
      const q = this.queue.find(k => k.id === m.id); if (!q) return; const code = m.error?.code;
      if (!m.ok && AGAIN.has(code)) { q.sent = false; q.wait = Math.min(5, (q.wait || 0) + 1); this.later(() => this.flush(), backoff(q.wait, this.random)); return; }
      this.done(q, m.ok ? { ...m, ok: true } : { ok: false, error: m.error || { code: 'internal', text: 'Il server non ha accettato.' } });
    } else if (m.t === 'entries') this.tell('entries', { city: m.city, entries: Array.isArray(m.entries) ? m.entries : [] });
    else if (m.t === 'presence') { this.online = Array.isArray(m.online) ? m.online.map(String) : []; this.tell('presence', this.online); }
    else if (m.t === 'error') { if (m.code === 'region' && !m.about) { this.want = null; if (this.last) { this.last = null; this.write(); } this.region = null; this.tell('region', null); } this.tell('problem', m); }
  }
  done(q, r) { this.queue = this.queue.filter(k => k !== q); this.write(); this.answers.get(q.id)?.(r); this.answers.delete(q.id); this.tell('queue', { op: q.op, result: r }); }

  // ---- operations
  /** Asks for one operation of the protocol, in the region on screen unless another is named. Resolves with {ok, made?, error?: {code, text}} once the server has decided, however long the line is down. */
  op(op, region = this.region?.id || this.want) {
    if (this.queue.length >= MAX_QUEUE) return Promise.resolve({ ok: false, error: { code: 'busy', text: 'Troppe richieste in attesa: aspetta che la linea torni.' } }); if (!this.you) return Promise.resolve({ ok: false, error: LOST });
    const q = { id: this.uuid(), op, at: this.now(), who: this.you.id, ...(region && op.t !== 'create' ? { region } : {}) }; this.queue.push(q); this.write(); const p = new Promise(ok => this.answers.set(q.id, ok)); this.flush(); this.tell('queue', { op, waiting: true }); return p;
  }
  /** What is still to be decided by the server, oldest first. */
  get pending() { return this.queue.filter(q => q.who === this.you?.id); }
  flush() { if (!this.ready) return; for (const q of this.pending) if (!q.sent && this.send({ t: 'op', id: q.id, op: q.op, ...(q.region ? { region: q.region } : {}) })) q.sent = true; }
  snap(city, snap) { return this.ready && this.send({ t: 'snap', city, snap }); }
  /** data: base64 of a gzip, or null to take the copy away. */
  publish(city, data) { return this.ready && this.send({ t: 'visit', city, data }); }
  ack(city, ids) { return this.ready && ids.length > 0 && this.send({ t: 'ack', city, ids }); }
}
function safeStorage() { try { return globalThis.localStorage || null; } catch { return null; } }
const newId = () => { const b = new Uint8Array(12); globalThis.crypto.getRandomValues(b); return 'o1' + [...b].map(v => v.toString(16).padStart(2, '0')).join(''); }; // randomUUID is missing on a plain http address of the home network
/** The saved city as the server wants it: gzip, then base64. Null when the browser cannot. */
export async function pack(save) {
  if (typeof CompressionStream === 'undefined') return null; const buf = new Uint8Array(await new Response(new Blob([JSON.stringify(save)]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
  let t = ''; for (let i = 0; i < buf.length; i += 32768) t += String.fromCharCode(...buf.subarray(i, i + 32768)); return btoa(t);
}

/**
 * One page at a time governs a city. With locks where the browser has them (secure pages), otherwise by asking the other pages aloud.
 * claim(key) -> true if this page drives; take(key) takes it from the other page; onLost(key) is called when another page takes it, and may return a promise: the wheel is let go when that is done, so that the last copy is on the shelf.
 */
export class Wheel {
  constructor({ locks = globalThis.navigator?.locks, Channel = globalThis.BroadcastChannel, onLost = () => {}, me = newId(), wait = 250 } = {}) {
    Object.assign(this, { locks, onLost, me, wait }); this.key = null; this.ch = Channel ? new Channel('poggiomare.guida') : null; this.ch?.unref?.();
    if (this.ch) this.ch.onmessage = ({ data: m }) => { if (!m || m.from === this.me) return; if (m.t === 'who' && this.key === m.key) this.ch.postMessage({ t: 'mine', key: m.key, from: this.me, to: m.from }); else if (m.t === 'mine' && m.to === this.me && this.wanted === m.key) this.heard = true; else if (m.t === 'take' && this.key === m.key) Promise.resolve(this.onLost(m.key)).catch(() => {}).finally(() => { if (this.key === m.key) this.drop(); }); };
  }
  async claim(key) {
    if (this.key === key) return true; this.drop(); this.wanted = key; this.heard = false;
    if (this.locks?.request) return new Promise(res => { this.locks.request('poggiomare-citta-' + key, { ifAvailable: true }, lock => { if (!lock || this.wanted !== key) return void res(false); this.key = key; res(true); return new Promise(free => { this.free = free; }); }).catch(() => { this.key = key; res(true); }); });
    if (this.ch) { this.ch.postMessage({ t: 'who', key, from: this.me }); await new Promise(r => setTimeout(r, this.wait)); if (this.heard || this.wanted !== key) return false; } this.key = key; return true;
  }
  /** The other page lets go and this one drives. */
  async take(key) { this.ch?.postMessage({ t: 'take', key, from: this.me }); for (let k = 0; k < 12; k++) { await new Promise(r => setTimeout(r, 60 * (k + 1))); if (await this.claim(key)) return true; } return false; }
  drop() { this.key = this.wanted = null; this.free?.(); this.free = null; }
  close() { this.drop(); this.ch?.close(); }
}

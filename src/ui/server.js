// The addresses of the server, as the page uses them: who I am, my cities, and what can be done to one. Every call resolves with { ok, data } or { ok: false, error: { code, text, wait? } }
// and never fails; `state` says what the title has to show. The city in play has its own line (remote-game.js).
import { PROTOCOL_VERSION } from '../net/protocol.js';
import { CITY_PROTOCOL } from '../net/city-protocol.js';

/** asking: nothing known yet; ready: I am somebody; enter: say who you are; expired: the login ran out; outdated: the page is older than the server; away: nobody answers; none: there is no server at this address. */
export const STATES = ['asking', 'ready', 'enter', 'expired', 'outdated', 'away', 'none'];
export const SAYS = {
  away: { code: 'away', text: 'Il server non risponde. Riprova fra poco.' }, expired: { code: 'expired', text: 'L’accesso è scaduto: rientra e riprova.' }, odd: { code: 'odd', text: 'Il server ha risposto in un modo che non capisco. Riprova.' },
};
/** Pure: what is written after # in the address. { once } from the server at home, { invite: { id, code } } to a city, { gulf } to a gulf. */
export function readHash(hash) {
  const m = /^#(entra|invito|golfo)=([A-Za-z0-9_.-]{4,140})$/.exec(hash || ''); if (!m) return null; if (m[1] === 'entra') return { once: m[2] }; if (m[1] === 'golfo') return { gulf: m[2] };
  const k = m[2].indexOf('.'); return k > 0 && k < m[2].length - 1 ? { invite: { id: m[2].slice(0, k), code: m[2].slice(k + 1) } } : null;
}
export class Server {
  constructor({ base = document.baseURI, fetch = (...a) => globalThis.fetch(...a) } = {}) { Object.assign(this, { base, fetch, state: 'asking', you: null, auth: null, door: null, cities: [], invites: [], places: [], limits: { each: 20 }, ceiling: 1, known: false, subs: new Set() }); }
  subscribe(fn) { this.subs.add(fn); return () => this.subs.delete(fn); }
  tell() { for (const f of [...this.subs]) f(this); }
  set(state) { if (this.state !== state) { this.state = state; this.tell(); } }
  url(path) { return new URL(path, this.base).href; }
  get line() { return this.url('region/ws').replace(/^http/, 'ws'); }

  async call(path, { method = 'GET', json, gz, as = 'json' } = {}) {
    let r; try { r = await this.fetch(this.url(path), { method, cache: 'no-store', credentials: 'same-origin', redirect: 'manual', headers: { accept: 'application/json', ...(gz ? { 'content-type': 'application/gzip' } : method === 'POST' ? { 'content-type': 'application/json' } : {}) }, body: gz || (method === 'POST' ? JSON.stringify(json || {}) : undefined) }); } catch { return { ok: false, status: 0, error: SAYS.away }; }
    if (r.type === 'opaqueredirect' || r.status >= 300 && r.status < 400 || r.status === 401) return { ok: false, status: 401, error: SAYS.expired };
    if (r.ok && as === 'text') { try { return { ok: true, status: r.status, data: await r.text() }; } catch { return { ok: false, status: 0, error: SAYS.away }; } }
    if (r.ok && as === 'bytes') { try { return { ok: true, status: r.status, data: new Uint8Array(await r.arrayBuffer()) }; } catch { return { ok: false, status: 0, error: SAYS.away }; } }
    let data = null; try { data = await r.json(); } catch { /* not ours */ } if (r.ok && data && typeof data === 'object') return { ok: true, status: r.status, data }; if (data?.error?.text) return { ok: false, status: r.status, error: data.error }; return { ok: false, status: r.status, error: r.status >= 500 ? SAYS.away : SAYS.odd };
  }
  /** Asks who I am. Sets the state; the list of cities comes with list(). */
  async me() {
    const r = await this.call('region/me'); if (r.status === 401) this.set('expired'); else if (!r.ok) this.set(r.status === 404 || r.status === 200 ? 'none' : 'away');
    else if (r.data.v !== PROTOCOL_VERSION || r.data.city !== undefined && r.data.city !== CITY_PROTOCOL) this.set('outdated'); else if (r.data.city === undefined) this.set('none'); else { this.auth = r.data.auth; this.door = r.data.programs || null; this.you = r.data.you; this.set(this.you ? 'ready' : 'enter'); } return this.state;
  }
  /** The first question of the page, with the code of the address when there is one. */
  async start(once) { if (once) this.stale = !(await this.enter({ once })).ok; await this.me(); if (this.state === 'ready') await this.list(); return this.state; }
  async enter(m) { const r = await this.call('region/enter', { method: 'POST', json: m }); if (r.ok && r.data.you) { this.you = r.data.you; this.auth = 'local'; } return r; }
  async leave() { const r = await this.call('region/leave', { method: 'POST' }); this.you = null; this.cities = []; this.known = false; this.set('enter'); return r; }
  async list() {
    const r = await this.call('region/cities'); if (r.status === 401) { this.set(this.auth === 'local' ? 'enter' : 'expired'); return r; } if (!r.ok) { if (!r.status || r.status >= 500) this.set('away'); return r; }
    this.cities = r.data.cities || []; this.invites = r.data.invites || []; this.places = r.data.places || []; this.limits = r.data.limits || this.limits; this.ceiling = r.data.ceiling || 1; this.known = true; this.state = 'ready'; this.tell(); return r;
  }
  found(options) { return this.call('region/city', { method: 'POST', json: options }); }
  bring(gz) { return this.call('region/city/import', { method: 'POST', gz }); }
  act(id, action, json) { return this.call(`region/city/${encodeURIComponent(id)}/${action}`, { method: 'POST', json }); }
  export(id) { return this.call(`region/city/${encodeURIComponent(id)}/export`, { as: 'text' }); }
  /** The film of a city: a Uint8Array, as the server keeps it (server/film.mjs). */
  film(id) { return this.call(`region/city/${encodeURIComponent(id)}/film`, { as: 'bytes' }); }
  /** The board of the challenge of a month, 'YYYY-MM'; without one, that of now. */
  board(month) { return this.call(`region/challenge${month ? `?month=${encodeURIComponent(month)}` : ''}`); }
  card(id) { return this.cities.find(c => c.id === id) || this.places.find(c => c.id === id) || null; }
  invitation(id, code) { return this.url(`./#invito=${id}.${code}`); }
  /** For a line that does not open: 'expired', 'gone' or null to try again. */
  async check(id) { const r = await this.call('region/me'); if (r.status === 401) return 'expired'; if (!r.ok) return null; if (!r.data.you) return 'expired'; const l = await this.call('region/cities'); return l.ok && ![...(l.data.cities || []), ...(l.data.places || [])].some(c => c.id === id) ? 'gone' : null; }
}

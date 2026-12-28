// Mayors and towns for a server with a gulf: real towns, brought as files, and people who speak to it over HTTP and WebSocket as a page does. Used by the tests and by scripts/region_bots.mjs.
import { gzipSync } from 'node:zlib';
import { flatGame } from './world-fixtures.js';
import { NET, UNDER } from '../src/core/constants.js';
import { NEWCOMER } from '../src/net/protocol.js';
import { CITY_PROTOCOL, SUBPROTOCOL } from '../src/net/city-protocol.js';

export const SECRET = 'segreto-di-prova-lungo-abbastanza', ORIGIN = 'https://gioco.example.org';
export const as = user => ({ 'x-region-proxy': SECRET, 'remote-user': user, origin: ORIGIN }), wait = ms => new Promise(r => setTimeout(r, ms));
export const until = async (f, ms = 20000) => { const t = Date.now(); for (;;) { const v = await f(); if (v) return v; if (Date.now() - t > ms) throw new Error(`mai: ${f}`); await wait(15); } };

/** These towns have just arrived and earn nothing: here they may give all the same. The rule itself is tried in tests/gulf-newcomer.test.js. */
export const RULE = { ...NEWCOMER }, trusting = (on = true) => Object.assign(NEWCOMER, on ? { months: 0, free: 1e9 } : RULE); trusting();

/** A small living town whose streets, wires and pipes reach all four borders; current and water to spare. */
export function town({ name = 'Paese', seed = 3, plants = 1, funds = 50000 } = {}) {
  const g = flatGame({ funds }), w = g.world, n = w.size; g.state.name = name; g.state.seed += seed;
  for (let k = 0; k < n; k++) { w.net[32 * n + k] |= NET.ROAD; w.net[k * n + 32] |= NET.ROAD; w.net[34 * n + k] |= NET.WIRE; w.net[k * n + 34] |= NET.WIRE; w.under[35 * n + k] |= UNDER.PIPE; w.under[k * n + 35] |= UNDER.PIPE; }
  w.net[32 * n + 34] |= NET.WIRE; w.net[34 * n + 32] |= NET.WIRE;
  for (let k = 0; k < plants; k++) g.addBuilding('pp_gas', 36 + k * 4, 35); for (let k = 0; k < 10; k++) g.addBuilding('RL_1', 4 + k * 2, 33, { level: 1, people: 20 }); for (let k = 0; k < 4; k++) g.addBuilding('w_pump', 36 + k, 33);
  g.addBuilding('s_fire', 28, 30); g.refreshUtilities(); g.runDays(2); return g;
}
export const packed = game => gzipSync(JSON.stringify(game.save()));

/** One person. headers: what proves who he is. port may change, when the server starts again elsewhere. */
export class Mayor {
  constructor(port, headers) { Object.assign(this, { port, headers, lines: new Set() }); }
  get base() { return `http://127.0.0.1:${this.port}/region/`; }
  /** { status, ...answer }; `body` undefined is a GET. */
  async ask(path, body, type = 'application/json') { const r = await fetch(this.base + path, { method: body === undefined ? 'GET' : 'POST', headers: { ...this.headers, ...(body === undefined ? {} : { 'content-type': type }) }, body: body === undefined || body instanceof Uint8Array ? body : JSON.stringify(body) }), t = await r.text(); let v; try { v = JSON.parse(t); } catch { v = { text: t }; } return { ...v, status: r.status }; }
  /** The same, for what must succeed. */
  async do(path, body, type) { const r = await this.ask(path, body, type); if (r.status !== 200) throw new Error(`${path}: ${r.status} ${JSON.stringify(r.error)}`); return r; }
  bring(game) { return this.do('city/import', packed(game), 'application/gzip'); }
  /** The gulf as this person sees it. */
  see(gulf, at) { return this.do(`gulf/${gulf}${at ? `?at=${at}` : ''}`); }
  async open(city) { const l = new Line(this, city); this.lines.add(l); await l.ready; return l; }
  close() { for (const l of this.lines) l.close(); }
}
/** One page on one city: do(command, input) as the page does it. */
export class Line {
  constructor(who, city) {
    Object.assign(this, { who, city, n: 0, waits: new Map(), got: [], code: null }); const ws = this.ws = new WebSocket(`ws://127.0.0.1:${who.port}/region/ws`, { protocols: [SUBPROTOCOL], headers: who.headers }), tab = `t${Math.random().toString(36).slice(2, 12)}0000`.slice(0, 12);
    this.ready = new Promise((ok, no) => { ws.onopen = () => ws.send(JSON.stringify({ t: 'hello', v: CITY_PROTOCOL, city, tab })); ws.onmessage = e => { const m = JSON.parse(e.data); this.got.push(m); if (this.got.length > 400) this.got.shift(); if (m.t === 'city') { this.state = m.state; this.seen(); ok(this); } if (m.t === 'd' && m.S) this.dirty = true; if ((m.t === 'done' || m.t === 'answer') && this.waits.has(m.n)) { this.waits.get(m.n)(m); this.waits.delete(m.n); } }; const end = c => { this.code ??= c; clearInterval(this.beat); for (const f of this.waits.values()) f({ ok: false, error: { code: 'offline' } }); this.waits.clear(); no(new Error(`linea chiusa: ${c}`)); }; ws.onclose = e => end(e.code); ws.onerror = () => end(1006); }); this.ready.catch(() => {});
    this.beat = setInterval(() => this.seen(), 1000);
  }
  seen() { if (!this.hidden && this.ws.readyState === 1) this.ws.send(JSON.stringify({ t: 'seen', rev: 0 })); }
  send(m) { if (this.ws.readyState === 1) this.ws.send(JSON.stringify(m)); }
  do(name, input = {}) { return new Promise(ok => { if (this.ws.readyState !== 1) return ok({ ok: false, error: { code: 'offline' } }); const n = ++this.n; this.waits.set(n, ok); this.send({ t: 'cmd', n, name, input }); }); }
  close() { clearInterval(this.beat); this.ws.close(); }
}

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { gunzipSync } from 'node:zlib';
import { RegionClient, Wheel, backoff, pack } from '../src/net/client.js';
import { PROTOCOL_VERSION } from '../src/net/protocol.js';
import { viewOf } from './region-fixture.js';

/** A pretended browser: answers by address, sockets that the test opens and closes, a clock moved by hand. */
function world() {
  const w = { replies: {}, asked: [], sockets: [], timers: [], store: new Map(), online: true };
  w.reply = (path, body, o = {}) => { w.replies[path] = { status: 200, body, ...o }; };
  const fetch = async (url, opt) => { const path = new URL(url).pathname.slice(1); w.asked.push(path); const r = w.replies[path]; if (!r) throw new TypeError('rete'); return { type: r.type || 'basic', status: r.status, ok: r.status < 300 && r.status >= 200, json: async () => { if (r.body === undefined) throw new SyntaxError('no'); return r.body; }, opt }; };
  class WS { constructor(url, protocols) { Object.assign(this, { url, protocols, readyState: 0, sent: [] }); w.sockets.push(this); } send(t) { this.sent.push(JSON.parse(t)); } close(code) { this.readyState = 3; this.code = code; } }
  w.make = () => new RegionClient({ base: 'http://casa.test/', fetch, WebSocket: WS, storage: { getItem: k => w.store.get(k) ?? null, setItem: (k, v) => w.store.set(k, v) }, random: () => 0.5, now: () => 1e6, later: (f, ms) => { w.timers.push({ f, ms }); return w.timers.length; }, never: () => { w.timers.length = 0; }, onLine: () => w.online });
  w.last = () => w.sockets.at(-1); w.say = m => w.last().onmessage({ data: JSON.stringify(m) }); w.up = () => { w.last().readyState = 1; w.last().onopen(); }; w.down = (code = 1006) => { w.last().readyState = 3; w.last().onclose({ code }); }; w.tick = () => w.timers.splice(0).forEach(t => t.f());
  w.welcome = () => { w.up(); w.say({ t: 'welcome', v: PROTOCOL_VERSION, you: { id: 'anna-1', name: 'Anna' }, regions: [] }); }; return w;
}
const flush = () => new Promise(r => setTimeout(r, 0));
let w, c, heard;
beforeEach(() => { w = world(); c = w.make(); heard = []; c.subscribe((what, p) => heard.push([what, p])); w.reply('region.json', { region: true }); w.reply('region/me', { v: PROTOCOL_VERSION, auth: 'proxy', you: { id: 'anna-1', name: 'Anna' } }); });

describe('c\'è un golfo?', () => {
  it('una copia senza server risponde no con una sola domanda', async () => { w.reply('region.json', { region: false }); expect(await c.probe()).toBe('absent'); expect(w.asked).toEqual(['region.json']); });
  it('senza rete non chiede niente', async () => { w.online = false; expect(await c.probe()).toBe('absent'); expect(w.asked).toEqual([]); });
  it('un server che non risponde non rompe niente', async () => { w.replies = {}; expect(await c.probe()).toBe('absent'); expect(c.why).toBe('silent'); });
  it('distingue chi non risponde da chi non ha un golfo', async () => { w.reply('region.json', undefined, { status: 502 }); await c.probe(); expect([c.link, c.why]).toEqual(['absent', 'silent']); w.reply('region.json', { region: false }); await c.probe({ again: true }); expect([c.link, c.why]).toEqual(['absent', '']); });
  it('e appena torna si collega', async () => { w.reply('region.json', undefined, { status: 502 }); await c.probe(); w.reply('region.json', { region: true }); expect(await c.probe({ again: true })).toBe('connecting'); });
  it('dice chi sono', async () => { expect(await c.probe()).toBe('connecting'); expect(c.you.name).toBe('Anna'); });
  it('a casa senza identità chiede l\'invito', async () => { w.reply('region/me', { v: PROTOCOL_VERSION, auth: 'local', you: null }); expect(await c.probe()).toBe('enter'); });
  it('un rinvio è un accesso scaduto, e non viene seguito', async () => { w.reply('region.json', undefined, { type: 'opaqueredirect', status: 0 }); expect(await c.probe()).toBe('expired'); });
  it('anche un 401 è un accesso scaduto', async () => { w.reply('region/me', { error: {} }, { status: 401 }); expect(await c.probe()).toBe('expired'); });
  it('un\'altra versione chiede di ricaricare', async () => { w.reply('region/me', { v: PROTOCOL_VERSION + 1, auth: 'proxy', you: { id: 'a' } }); expect(await c.probe()).toBe('outdated'); });
});

describe('la linea', () => {
  beforeEach(async () => { await c.probe(); c.open('g1-prova'); w.up(); });
  it('saluta con la versione e il golfo', () => { expect(w.last().url).toBe('ws://casa.test/region/ws'); expect(w.last().sent[0]).toEqual({ t: 'hello', v: PROTOCOL_VERSION, region: 'g1-prova' }); });
  it('tiene la regione più nuova e scarta quelle vecchie', () => { w.welcome(); const v = viewOf(); w.say({ t: 'region', rev: 9, region: v }); w.say({ t: 'patch', rev: 7, events: [], region: { ...v, name: 'Vecchia' } }); expect(c.region.name).toBe(v.name); w.say({ t: 'patch', rev: 11, events: [{ kind: 'said' }], region: { ...v, name: 'Nuova' } }); expect(c.region.name).toBe('Nuova'); expect(heard.some(([k]) => k === 'events')).toBe(true); });
  it('ritenta da sola, e dopo il rientro saluta di nuovo', () => { w.welcome(); w.down(); expect(c.link).toBe('offline'); w.tick(); expect(w.sockets).toHaveLength(2); w.welcome(); expect(c.link).toBe('online'); });
  it('se la linea non si apre chiede se l\'accesso è scaduto', async () => { w.reply('region/me', undefined, { type: 'opaqueredirect', status: 0 }); w.down(); await flush(); expect(c.link).toBe('expired'); expect(w.timers).toHaveLength(0); });
  it('dopo un nuovo accesso si ricollega', async () => { w.reply('region/me', undefined, { status: 401 }); w.down(4001); await flush(); expect(c.link).toBe('expired'); w.reply('region/me', { v: PROTOCOL_VERSION, auth: 'proxy', you: { id: 'anna-1', name: 'Anna' } }); await c.wake(); expect(w.sockets).toHaveLength(2); });
  it('la versione diversa ferma i tentativi', () => { w.down(4003); expect(c.link).toBe('outdated'); expect(w.timers).toHaveLength(0); });
  it('un messaggio rotto non fa cadere niente', () => { w.last().onmessage({ data: '{no' }); w.last().onmessage({ data: '3' }); expect(c.link).toBe('connecting'); });
  it('un golfo sparito libera la scelta', () => { w.welcome(); w.say({ t: 'region', rev: 1, region: viewOf() }); w.say({ t: 'error', code: 'region', text: 'x' }); expect(c.region).toBe(null); expect(c.want).toBe(null); });
});

describe('le operazioni', () => {
  const op = { t: 'say', text: 'ciao' }; const ops = () => w.last().sent.filter(m => m.t === 'op');
  beforeEach(async () => { await c.probe(); c.open('g1-prova'); w.welcome(); w.say({ t: 'region', rev: 1, region: viewOf() }); });
  it('finiscono con la risposta del server', async () => { const p = c.op(op); w.say({ t: 'result', id: ops()[0].id, ok: true, made: 'm3' }); expect(await p).toMatchObject({ ok: true, made: 'm3' }); expect(c.pending).toHaveLength(0); });
  it('ricordano il golfo per cui sono nate', () => { c.op(op); expect(ops()[0]).toMatchObject({ region: 'g1-prova', op }); });
  it('un rifiuto definitivo torna indietro con le parole', async () => { const p = c.op(op); w.say({ t: 'result', id: ops()[0].id, ok: false, error: { code: 'bad_text', text: 'Vuoto' } }); expect(await p).toEqual({ ok: false, error: { code: 'bad_text', text: 'Vuoto' } }); });
  it.each(['rate', 'disk', 'busy'])('«%s» si ripete con lo stesso id', code => { c.op(op); const { id } = ops()[0]; w.say({ t: 'result', id, ok: false, error: { code } }); w.tick(); expect(ops().map(m => m.id)).toEqual([id, id]); });
  it('dopo una caduta partono di nuovo con lo stesso id', () => { c.op(op); const { id } = ops()[0]; w.down(); w.tick(); w.welcome(); expect(ops().map(m => m.id)).toEqual([id]); });
  it('sopravvivono alla pagina', async () => { c.op(op); const { id } = ops()[0]; c.close(); c = w.make(); await c.probe(); c.open('g1-prova'); w.welcome(); expect(ops().map(m => m.id)).toEqual([id]); });
  it('quelle di un altro sindaco non partono', async () => { c.op(op); c.close(); w.reply('region/me', { v: PROTOCOL_VERSION, auth: 'proxy', you: { id: 'bruno-2', name: 'Bruno' } }); c = w.make(); await c.probe(); c.open('g1-prova'); w.up(); w.say({ t: 'welcome', v: PROTOCOL_VERSION, you: { id: 'bruno-2', name: 'Bruno' }, regions: [] }); expect(ops()).toEqual([]); });
  it('la coda ha un tetto', async () => { w.down(); for (let k = 0; k < 40; k++) c.op(op); expect((await c.op(op)).error.code).toBe('busy'); });
});

describe('i ritardi e le copie', () => {
  it('i tentativi si diradano fino a mezzo minuto circa', () => { const t = [0, 1, 2, 3, 4, 5, 9].map(n => backoff(n, () => 0.5)); expect(t[0]).toBe(1000); expect([...t].sort((a, b) => a - b)).toEqual(t); expect(t.at(-1)).toBeLessThanOrEqual(39000); });
  it('la copia impacchettata si riapre uguale', async () => { const o = { format: 'poggiomare', testo: 'è '.repeat(40000) }; expect(JSON.parse(gunzipSync(Buffer.from(await pack(o), 'base64')).toString())).toEqual(o); });
});

describe('una pagina alla volta', () => {
  let a, b, lost, bus;
  beforeEach(() => { bus = new Set(); lost = vi.fn(async () => {}); class Channel { constructor() { bus.add(this); } postMessage(m) { for (const o of bus) if (o !== this) queueMicrotask(() => o.onmessage?.({ data: m })); } close() { bus.delete(this); } } a = new Wheel({ locks: null, Channel, onLost: lost, me: 'a', wait: 5 }); b = new Wheel({ locks: null, Channel, me: 'b', wait: 5 }); });
  afterEach(() => { a.close(); b.close(); });
  it('la seconda pagina trova il posto occupato', async () => { expect(await a.claim('x')).toBe(true); expect(await b.claim('x')).toBe(false); expect(await b.claim('y')).toBe(true); });
  it('può prenderlo, e la prima lo viene a sapere prima di lasciarlo', async () => { await a.claim('x'); expect(await b.take('x')).toBe(true); expect(lost).toHaveBeenCalledWith('x'); expect(a.key).toBe(null); });
  it('lasciato libero si prende subito', async () => { await a.claim('x'); a.drop(); expect(await b.claim('x')).toBe(true); });
});

// The controller of the gulf and the offline worker, with a pretended page around them.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { Gulf, placeOf, borderOf } from '../src/ui/region/index.js';
import { World } from '../src/core/world.js';
import { ANNA, BRUNO, TOWN, T0, gulf, play, viewOf } from './region-fixture.js';

const nothing = () => {}, flush = async () => { for (let k = 0; k < 40; k++) await null; };
/** A server whose gulf is what the test says: waits for a change when the page already has the last one. */
class Pretend {
  constructor(region, who) { Object.assign(this, { region, who, you: { name: who.name }, asked: [], events: [], down: 0, n: 1, held: [] }); }
  get row() { const r = this.region, C = Object.values(r.cities); return { id: r.id, name: r.name, w: r.w, h: r.h, cities: C.length, mayors: 3, online: 0, founder: true, mine: C.filter(c => c.owner === this.who.id).map(c => c.id), seats: this.seats || [] }; }
  change(region, events = []) { this.region = region; this.events = events; this.n++; for (const f of this.held.splice(0)) f(); }
  answer() { return { ok: true, status: 200, data: { at: `t${this.n}`, gulf: viewOf(this.who, this.region), online: [TOWN.b], events: this.events, invites: 1, guests: [] } }; }
  async call(path, { method, json } = {}) {
    this.asked.push([path, json]); if (this.down) return { ok: false, status: this.down === 401 ? 401 : 0, error: { code: 'x', text: 'Non risponde.' } };
    if (path === 'region/gulfs') return { ok: true, status: 200, data: { gulfs: this.region ? [this.row] : [], limits: {} } }; if (path === 'region/cities') return { ok: true, status: 200, data: { cities: this.cities } }; if (method === 'POST') return this.says?.(path, json) || { ok: true, status: 200, data: {} };
    if (path.endsWith(`?at=t${this.n}`)) await new Promise(ok => this.held.push(ok)); return this.answer();
  }
}
let app, server, q; const start = (who = ANNA, region = gulf()) => { server = new Pretend(region, who); q = new Gulf(app, { server, pause: () => new Promise(ok => setTimeout(ok, 1000)) }); };
beforeEach(() => {
  vi.useFakeTimers(); vi.stubGlobal('document', { hidden: false }); vi.stubGlobal('localStorage', { getItem: () => null, setItem: nothing });
  app = { playing: true, on: nothing, toast: vi.fn(), hud: { pins: nothing }, audio: { play: nothing }, windows: { open: new Map(), refresh: nothing, show: vi.fn() }, game: { state: { funds: 5000.75 }, do: vi.fn(async () => ({ ok: true, data: {} })) } }; start();
});
afterEach(() => { q.turn++; vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('la città sul tavolo', () => {
  it('porta con sé il suo golfo, senza che nessuno lo scelga', async () => { q.city(TOWN.a, 'mayor'); await flush(); expect(q.view.name).toBe('Golfo delle Lampare'); expect(q.me.name).toBe('Pietrachiara'); expect(q.acts).toBe(true); expect(q.waiting).toBe(1); expect(q.pin().text).toBe('Una proposta dal golfo'); });
  it('chi la visita non agisce e non ha promemoria', async () => { q.city(TOWN.b, 'visitor'); await flush(); expect(q.me).toBe(null); expect(q.acts).toBe(false); expect(q.pin()).toBe(null); expect((await q.run({ t: 'say', text: 'eh' })).ok).toBe(false); expect(app.game.do).not.toHaveBeenCalled(); });
  it('chi ha un posto in una città ne vede il golfo', async () => { start({ id: 'dora-9', name: 'Dora' }); server.seats = [TOWN.a]; q.city(TOWN.a, 'member'); await flush(); expect(q.me.name).toBe('Pietrachiara'); expect(q.acts).toBe(true); });
  it('le novità arrivano da sole e si dicono una volta', async () => {
    q.city(TOWN.a, 'mayor'); await flush(); const n = server.asked.length; await flush(); expect(server.asked).toHaveLength(n); server.change(play(server.region, [[BRUNO, { t: 'say', text: 'Ci sono' }]]), [{ kind: 'emergency', city: TOWN.b, crew: 'fire', at: T0 }]); await flush(); expect(q.view.chat.at(-1).text).toBe('Ci sono'); expect(app.toast).toHaveBeenCalledTimes(1); expect(q.unread).toBe(2);
  });
  it('tornata ai titoli non chiede più nulla', async () => { q.city(TOWN.a, 'mayor'); await flush(); q.city(null); await flush(); const n = server.asked.length; server.change(server.region); await flush(); expect(server.asked).toHaveLength(n); expect(q.pin()).toBe(null); });
  it('svegliare la pagina non apre una seconda attesa', async () => { q.city(TOWN.a, 'mayor'); await flush(); const n = server.asked.length; q.wake(); q.wake(); await flush(); expect(server.asked).toHaveLength(n); });
});
describe('la borsa', () => {
  it('non conta il denaro già in partenza', async () => { q.city(TOWN.a, 'mayor'); await flush(); expect(q.purse).toBe(5000); q.pending = [{ t: 'gift', amount: 1200 }, { t: 'work_give', amount: 800 }, { t: 'say', text: 'x' }]; expect(q.purse).toBe(3000); });
  it('un dono è un comando della città, e il rifiuto si legge', async () => { q.city(TOWN.a, 'mayor'); await flush(); await q.run({ t: 'gift', from: TOWN.a, to: TOWN.b, amount: 50, note: '' }, 'Partiti.'); expect(app.game.do).toHaveBeenCalledWith('region_give', { city: TOWN.b, amount: 50 }); expect(app.toast.mock.calls.at(-1)[0].text).toBe('Partiti.'); app.game.do = async () => ({ ok: false, error: { message: 'In cassa non bastano.' } }); await q.run({ t: 'gift', to: TOWN.b, amount: 50 }); expect(app.toast.mock.calls.at(-1)[0].text).toBe('In cassa non bastano.'); expect(q.pending).toEqual([]); });
});
describe('un server che tace', () => {
  it('si richiama da solo, e poi riprende', async () => { server.down = 1; q.city(TOWN.a, 'mayor'); await flush(); expect(q.link).toBe('offline'); server.down = 0; await vi.advanceTimersByTimeAsync(1000); await flush(); expect(q.link).toBe('online'); expect(q.me.name).toBe('Pietrachiara'); });
  it('se l’accesso è scaduto lo dice e aspetta', async () => { server.down = 401; q.city(TOWN.a, 'mayor'); await flush(); expect(q.link).toBe('expired'); await vi.advanceTimersByTimeAsync(60000); expect(server.asked).toHaveLength(1); });
});
describe('entrare', () => {
  it('chiedere due volte di aprire un golfo usa lo stesso numero, finché non riesce', async () => { let ok = false; server.says = (p, b) => p === 'region/gulf' && (ok ? { ok: true, data: { id: b.op } } : { ok: false, error: { code: 'x', text: 'No.' } }); await q.create({ name: 'G', w: 2, h: 2 }); ok = true; const r = await q.create({ name: 'G', w: 2, h: 2 }); expect(r.data.id).toBe(server.asked[0][1].op); expect(q.making).toBe(null); });
  it('sceglie solo fra le città che possono entrare', async () => { server.cities = [{ id: '1', role: 'mayor' }, { id: '2', role: 'mayor', gulf: 'g' }, { id: '3', role: 'member' }, { id: '4', role: 'mayor', sandbox: true }, { id: '5', role: 'mayor', scenario: 'x' }]; expect((await q.mine()).list.map(c => c.id)).toEqual(['1']); });
  it('una porta che manca non è un errore', () => { q.view = viewOf(ANNA); expect(() => q.joinNew(2, 2)).not.toThrow(); expect(q.border('E')).toBe(false); });
});
describe('nomi e posti', () => {
  let w; beforeEach(() => { w = World.framed(128, 64, 64, -32, -16); });
  it('il confine è al suo posto anche in una terra cresciuta a ovest', () => { app.game.world = w; const seen = vi.fn(); q.doors.look = seen; expect(borderOf(w, 'E')).toEqual([31, 15]); q.border('E'); q.border('N'); expect(seen.mock.calls).toEqual([[w.x1 - 1, w.y0 + 31], [w.x0 + 31, w.y0]]); });
  it('fuori dalla terra non c’è un posto', () => { expect(placeOf(w, -32, -16)).toEqual({ x: w.x0, y: w.y0 }); expect(placeOf(w, 40, 0)).toBe(null); expect(placeOf(null, 0, 0)).toBe(null); });
});

describe('il gioco già visitato si apre anche se il server riparte', () => {
  let ask;
  beforeEach(() => {
    const on = {}, kept = { status: 200, kept: true }, cache = { match: async () => kept, put: async () => {}, addAll: async () => {} }, world = { self: { addEventListener: (n, f) => { on[n] = f; }, skipWaiting: nothing, clients: {} }, caches: { open: async () => cache, match: async () => kept, keys: async () => [] }, location: new URL('https://gioco.example.org/sw.js') };
    ask = async (path, answer) => { let out; new Function(...Object.keys(world), 'fetch', readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8'))(...Object.values(world), async () => { if (!answer) throw new Error('senza rete'); return answer; }); on.fetch({ request: { method: 'GET', mode: 'navigate', url: 'https://gioco.example.org' + path }, respondWith: p => { out = p; } }); return out; };
  });
  it('502 e niente rete danno la copia', async () => { expect((await ask('/', { status: 502 })).kept).toBe(true); expect((await ask('/', null)).kept).toBe(true); expect((await ask('/', { status: 404 })).kept).toBe(true); });
  it('la pagina buona e il rinvio all’accesso passano', async () => { expect(await ask('/', { status: 200 })).toEqual({ status: 200 }); expect(await ask('/', { status: 0, type: 'opaqueredirect' })).toEqual({ status: 0, type: 'opaqueredirect' }); expect(await ask('/altro', { status: 404 })).toEqual({ status: 404 }); });
});

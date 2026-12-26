// The controller of the gulf and the offline worker, with a pretended page around them.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { Game } from '../src/core/game.js';
import { attachRegion } from '../src/core/region.js';
import { ANNA, BRUNO, TOWN, gulf, viewOf } from './region-fixture.js';

const nothing = () => {}, client = view => ({ region: view, link: 'online', pending: [], online: [], subscribe: nothing, list: vi.fn(), op: vi.fn(), ack: nothing, snap: () => true, publish: nothing });
const pageOf = game => ({ game, playing: false, visiting: null, on: nothing, toast: vi.fn(), autosave: vi.fn(async () => true), hud: { pins: nothing, update: nothing }, audio: { play: nothing }, windows: { open: new Map(), refresh: nothing } });
let Gulf, app, gulfOf;
beforeEach(async () => {
  vi.useFakeTimers(); vi.stubGlobal('addEventListener', nothing); vi.stubGlobal('document', { addEventListener: nothing, hidden: false }); ({ Gulf } = await import('../src/ui/region/index.js'));
  const g = Game.create({ size: 'small', seed: 'pagina', year: 1950 }); g.state.cityId = 'originale'; g.state.funds = 5000.75; attachRegion(g, viewOf(ANNA), TOWN.a);
  app = pageOf(g); gulfOf = view => { const q = new Gulf(app, { client: client(view), wheel: { drop: vi.fn(), claim: async () => true } }); q.game = g; q.drives = true; return q; };
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('la città di un altro sindaco, aperta da un file', () => {
  let q; beforeEach(() => { q = gulfOf(viewOf(BRUNO)); q.follow(q.view); });
  it('continua come copia, con i vicini di prima e un nome suo', () => { const s = app.game.state; expect(s.region).toBeUndefined(); expect(s.cityId).not.toBe('originale'); expect(s.neighbors.some(n => n.name === 'Montesale')).toBe(false); expect(q.drives).toBe(false); });
  it('e lo dice', () => { expect(app.toast.mock.calls.at(-1)[0].text).toMatch(/altro sindaco/); });
});
describe('la borsa', () => {
  it('non conta il denaro già in partenza', () => { const q = gulfOf(viewOf(ANNA, gulf())); expect(q.purse).toBe(5000); q.client.pending = [{ op: { t: 'gift', from: TOWN.a, amount: 1200 } }, { op: { t: 'work_give', from: TOWN.a, amount: 800 } }, { op: { t: 'gift', from: TOWN.a2, amount: 999 } }]; expect(q.purse).toBe(3000); });
});
describe('un server che tace', () => {
  let q; beforeEach(() => { q = gulfOf(null); q.game = null; q.connect = vi.fn(); q.client.link = 'absent'; vi.stubGlobal('navigator', { onLine: true }); app.windows.open.set('gulf', {}); });
  it('si richiama da solo', () => { q.client.why = 'silent'; q.tick(); expect(q.connect).toHaveBeenCalledTimes(1); });
  it('ma una copia senza golfo non si disturba', () => { q.client.why = ''; q.tick(); expect(q.connect).not.toHaveBeenCalled(); });
});
describe('la fotografia', () => {
  let q; beforeEach(() => { app.game.refreshUtilities(); q = gulfOf(viewOf(ANNA)); q.client.snap = vi.fn(() => true); });
  it('parte subito quando finisce il mandato', () => { q.tick(); q.tick(); expect(q.client.snap).toHaveBeenCalledTimes(1); app.game.state.over = true; q.tick(); expect(q.client.snap).toHaveBeenCalledTimes(2); expect(q.client.snap.mock.calls[1][1].over).toBe(true); });
});
describe('l’elenco dei golfi', () => {
  it('si aggiorna da solo mentre lo si guarda, anche senza una città', () => { const q = gulfOf(null); q.game = null; q.tick(); expect(q.client.list).not.toHaveBeenCalled(); app.windows.open.set('gulf', {}); q.tick(); expect(q.client.list).toHaveBeenCalledTimes(1); });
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

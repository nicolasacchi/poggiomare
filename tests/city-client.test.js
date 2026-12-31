// The line of the page, with a pretended socket and a pretended clock: picking up again, repeating only what may be repeated, noticing a line that is dead.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { CityClient, backoff } from '../src/net/city-client.js';
import { fromPage, CLOSE, LIMITS } from '../src/net/city-protocol.js';
import { waitingFor } from '../src/ui/loader.js';

class Socket {
  static all = []; constructor(url, protocols) { Object.assign(this, { url, protocols, readyState: 0, sent: [] }); Socket.all.push(this); }
  send(t) { const r = fromPage(t); if (!r.ok) throw new Error(`${r.why}: ${t}`); this.sent.push(r.m); } close(code) { this.readyState = 3; this.shut = code; }
  open() { this.readyState = 1; this.onopen?.(); } say(m) { this.onmessage?.({ data: JSON.stringify(m) }); } fall(code = 1006, reason) { this.readyState = 3; this.onclose?.({ code, reason }); }
  of(t) { return this.sent.filter(m => m.t === t); }
}
const EPOCH = 'epoca-uno', city = (rev = 0, epoch = EPOCH) => ({ t: 'city', rev, epoch, land: { x0: 0, y0: 0, w: 64, h: 64 }, sea: 4, layers: {}, buildings: [], state: {}, signs: [], you: { id: 'a', name: 'Ada', seats: [] } }), f = rev => ({ t: 'f', rev, day: 1 });
let c, got, told, last, checks, answers;
const settle = async () => { for (let k = 0; k < 5; k++) await Promise.resolve(); }, wait = ms => vi.advanceTimersByTimeAsync(ms), keep = (key, p) => p.then(r => { answers[key] = r; });
beforeEach(async () => {
  vi.useFakeTimers(); Socket.all = []; got = []; told = []; answers = {}; checks = null; c = new CityClient({ url: 'ws://x/region/ws', city: 'c-1234', WebSocket: Socket, random: () => 0.5, onLine: () => true, check: async () => checks, onMessage: m => { if (m.rev === 666) throw new Error('rotto'); got.push(m); } });
  c.subscribe((k, p) => told.push([k, p])); last = () => Socket.all.at(-1); c.open(); last().open(); last().say(city()); await settle();
});
afterEach(() => { c.close(); vi.useRealTimers(); });

describe('the greeting', () => {
  it('says who we are and what we have, and is the only word until the answer', () => { expect(last().sent[0]).toEqual({ t: 'hello', v: 1, city: 'c-1234', tab: c.tab }); expect(last().protocols).toEqual(['poggiomare.city.v1']); expect(told.map(q => q[1])).toEqual(['connecting', 'online']); expect(c.tab.length).toBeGreaterThan(7); });
  it('after a drop goes on from the last frame', async () => {
    last().say(f(1)); last().say(f(2)); last().fall(); expect(c.link).toBe('offline'); await wait(2000); expect(Socket.all).toHaveLength(2); last().open(); expect(last().sent).toEqual([{ t: 'hello', v: 1, city: 'c-1234', tab: c.tab, epoch: EPOCH, since: 2 }]);
    last().say({ t: 'same', rev: 4, epoch: EPOCH }); last().say(f(3)); last().say(f(4)); last().say(f(4)); expect(c.link).toBe('online'); expect(got.filter(m => m.t === 'f').map(m => m.rev)).toEqual([1, 2, 3, 4]);
  });
  it('a frame that is missing, or that does not fit, asks for everything again', async () => { for (const rev of [5, 666]) { if (rev === 666) c.rev = 665; last().say(f(rev)); expect(c.link).toBe('offline'); await wait(3000); last().open(); expect(last().sent[0]).not.toHaveProperty('since'); last().say(city(9)); expect([c.link, c.rev]).toEqual(['online', 9]); } });
  it('land that grows changes the epoch we go on from', async () => { last().say({ t: 'land', rev: 1, day: 1, epoch: 'epoca-due', land: { x0: -32, y0: 0, w: 96, h: 64 } }); last().fall(); await wait(2000); last().open(); expect(last().sent[0]).toMatchObject({ epoch: 'epoca-due', since: 1 }); });
  it('keeps the reason the server gave for not opening, and only that one', () => {
    last().fall(CLOSE.SLOW, 'questo sindaco ha già 4 città sveglie.'); expect(c.why).toBe('questo sindaco ha già 4 città sveglie.'); expect(waitingFor(c.why)).toBe('Questo sindaco ha già 4 città sveglie. Riprovo.'); c.lost(1006, 'altro'); expect(c.why).toBe(''); expect(waitingFor(c.why)).toBe('Il server non risponde: riprovo.');
  });
  it('words of the future are passed over', () => { last().say({ t: 'domani', x: 1 }); expect(c.link).toBe('online'); });
});

describe('commands', () => {
  it('have growing numbers and resolve with what the server said', async () => { keep('a', c.command('build', { tool: 'road' }).answer); keep('b', c.command('undo', {}, 'mi sono sbagliato').answer); keep('t', c.ask('tile', { x: 1, y: 2 })); expect(last().of('cmd').map(m => m.n)).toEqual([1, 2]); expect(last().of('cmd')[1].why).toBe('mi sono sbagliato'); last().say({ t: 'done', n: 2, ok: false, error: { code: 'refused', message: 'No' } }); last().say({ t: 'done', n: 1, ok: true, data: { cost: 5 }, rev: 1 }); last().say({ t: 'answer', n: 3, ok: true, data: { x: 1 } }); await settle(); expect(answers).toEqual({ a: { ok: true, data: { cost: 5 }, rev: 1 }, b: { ok: false, error: { code: 'refused', message: 'No' } }, t: { ok: true, data: { x: 1 } } }); });
  it('without an answer leave again with the same number, in the same epoch', async () => { keep('a', c.command('build', {}).answer); last().fall(); await wait(2000); last().open(); expect(last().of('cmd')).toEqual([]); last().say({ t: 'same', rev: 0, epoch: EPOCH }); expect(last().of('cmd').map(m => m.n)).toEqual([1]); last().say({ t: 'done', n: 1, ok: true, data: null }); await settle(); expect(answers.a.ok).toBe(true); expect(told.some(q => q[0] === 'unsure')).toBe(false); });
  it('also when the whole city comes again, if the epoch is the same', async () => { keep('a', c.command('build', {}).answer); last().fall(); await wait(2000); last().open(); last().say(city(300)); expect(last().of('cmd').map(m => m.n)).toEqual([1]); });
  it('are not repeated in another epoch: it is said that they may be lost; questions are', async () => { keep('a', c.command('build', {}).answer); keep('q', c.ask('council')); last().fall(); await wait(2000); last().open(); last().say(city(0, 'epoca-tre')); await settle(); expect(answers.a.error.code).toBe('unsure'); expect(last().of('cmd')).toEqual([]); expect(last().of('ask').map(m => m.n)).toEqual([2]); expect(told).toContainEqual(['unsure', 1]); });
  it('are refused at once without a line, or when too long', async () => { keep('big', c.command('build', { text: 'è'.repeat(LIMITS.fromPage / 2) }).answer); last().fall(); keep('off', c.command('build', {}).answer); await settle(); expect([answers.big.error.code, answers.off.error.code]).toEqual(['too_big', 'offline']); expect(Socket.all[0].of('cmd')).toEqual([]); });
  it('closing the page answers whoever waits', async () => { keep('a', c.command('build', {}).answer); c.close(); await settle(); expect(answers.a.error.code).toBe('closed'); await wait(60000); expect(Socket.all).toHaveLength(1); });
});

describe('the state of the line', () => {
  it('is slow when an answer takes long, and good again when it comes', async () => { c.command('build', {}); await wait(4000); expect(c.slow).toBe(true); last().say({ t: 'done', n: 1, ok: true }); expect(c.slow).toBe(false); expect(told.filter(q => q[0] === 'slow').map(q => q[1])).toEqual([true, false]); });
  it('is dead when we wait and nothing at all arrives', async () => { c.command('build', {}); await wait(13000); expect(Socket.all.length).toBeGreaterThan(1); expect(Socket.all[0].shut).toBe(1000); });
  it('is not dead while frames arrive', async () => { c.command('build', {}); for (let k = 1; k < 20; k++) { last().say(f(k)); await wait(1000); } expect(Socket.all).toHaveLength(1); });
  it('asks for a sign of life after a long silence', async () => { c.probe = () => ({ x: 0, y: 0 }); await wait(33000); expect(last().of('ask')).toHaveLength(1); await wait(12000); expect(Socket.all.length).toBeGreaterThan(1); });
  it('says that it is looked at every second, and when it is not', async () => { await wait(3100); expect(last().of('seen').length).toBeGreaterThan(2); c.visible(false); const n = last().of('seen').length; await wait(5000); expect(last().of('away')).toHaveLength(1); expect(last().of('seen')).toHaveLength(n); c.visible(true); expect(last().of('seen')).toHaveLength(n + 1); });
  it('repeats which maps are open after every greeting', async () => { c.watch(['crime', 'funds']); c.watch(['crime']); expect(last().of('watch')).toEqual([{ t: 'watch', layers: ['crime'] }]); last().fall(); await wait(2000); last().open(); last().say({ t: 'same', rev: 0, epoch: EPOCH }); expect(last().of('watch')).toHaveLength(1); });
  it('tells where the eye is at most once a second', async () => { expect(c.look(3.4, 5)).toBe(true); expect(c.look(4, 5)).toBe(false); await wait(1100); expect(c.look(9999, 5)).toBe(true); expect(last().of('look')).toEqual([{ t: 'look', x: 3, y: 5 }, { t: 'look', x: 8447, y: 5 }]); });
  it.each([[CLOSE.LINES, 'crowded'], [CLOSE.RELOAD, 'outdated'], [CLOSE.GONE, 'gone']])('%i waits for a person', async (code, link) => { last().fall(code); await wait(60000); expect(c.link).toBe(link); expect(Socket.all).toHaveLength(1); });
  it('an identity to renew is renewed at once', () => { last().fall(CLOSE.RENEW); expect(Socket.all).toHaveLength(2); });
  it('a line that does not open asks why', async () => { checks = 'expired'; last().fall(); await wait(2000); last().fall(); await settle(); await wait(60000); expect(c.link).toBe('expired'); expect(Socket.all).toHaveLength(2); checks = null; c.open(); expect(Socket.all).toHaveLength(3); });
  it('waits longer and longer', () => { expect([0, 1, 2, 9].map(n => backoff(n, () => 0.5))).toEqual([500, 1000, 2000, 20000]); });
});

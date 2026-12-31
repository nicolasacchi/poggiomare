// What the page fetches only when it is wanted: once, again after a failure, with words for who waits; and the doors that stand in the place of a window until its file is here.
import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest';
import { part, missing, reason, fetched, whenQuiet } from '../src/ui/late.js';
import { Life, ORDER } from '../src/ui/life/index.js';
import { PARTS, offered } from '../src/ui/life/city.js';
import { late } from '../src/ui/life/parts.js';
import { install as challenge } from '../src/ui/life/challenge-door.js';
import { council } from '../src/ui/council/index.js';
import { installGulf } from '../src/ui/region/index.js';
import { registerPanels } from '../src/ui/panels/index.js';
import { TOPIC_OF, TOPICS } from '../src/ui/guide.js';
import { drain } from '../src/render/life/country.js';

const nothing = () => {};
/** As much of the page as the installers touch before anything is opened. */
const page = () => { const defs = new Map(), subs = {}; const app = { subs, visiting: null, off: [], overlay: 'none', settings: { folds: {} }, server: { subscribe: nothing, cities: [] }, hud: { addPin: nothing }, palette: { seats: nothing }, tutorial: {}, windows: { defs, open: new Map(), define: (id, d) => defs.set(id, d), again: vi.fn(), render: vi.fn(), toggle: vi.fn() }, on: (e, f) => { (subs[e] ??= []).push(f); return nothing; }, emit: (e, p) => (subs[e] || []).forEach(f => f(p)), toast: vi.fn() }; app.life = new Life(app); return app; };

describe('a file fetched when it is wanted', () => {
  let calls, fail, get; beforeEach(() => { calls = 0; fail = false; get = part(async () => { calls++; if (fail) throw new Error('niente linea'); return { n: calls }; }); });
  it('comes once, for everybody who asks', async () => { const [a, b] = await Promise.all([get(), get()]); expect(a).toBe(b); expect((await get()).n).toBe(1); expect(calls).toBe(1); });
  it('is asked for again after a failure', async () => { fail = true; await expect(get()).rejects.toThrow('niente linea'); fail = false; expect((await get()).n).toBe(2); });
});

describe('why it did not come', () => {
  let answer; beforeEach(() => { vi.stubGlobal('document', { querySelector: () => ({ src: '/assets/index.js' }) }); vi.stubGlobal('fetch', vi.fn(async () => { if (answer instanceof Error) throw answer; return { status: answer, ok: answer < 400 }; })); }); afterEach(() => vi.unstubAllGlobals());
  it('a main file that is gone means a newer game', async () => { answer = 404; expect(await reason('/assets/index.js')).toBe('newer'); expect(fetch).toHaveBeenCalledWith('/assets/index.js', { method: 'HEAD', cache: 'no-store' }); });
  it('no answer, or a server that is being started again, is the line', async () => { answer = new Error('x'); expect(await reason('/a')).toBe('away'); answer = 502; expect(await reason('/a')).toBe('away'); answer = 200; expect(await reason('/a')).toBe('again'); });
  it('says what helps', () => { expect(missing('newer')).toMatchObject({ reload: true, action: 'Ricarica' }); expect(missing('away', 5)).toMatchObject({ reload: false, action: 'Riprova' }); expect(missing('again')).toMatchObject({ reload: false }); expect(missing('again', 2)).toMatchObject({ reload: true }); for (const q of ['newer', 'away', 'again']) expect(missing(q).text).not.toMatch(/undefined|'/); });
  it('a slip with a button that tries again', async () => { answer = new Error('x'); const app = { toast: vi.fn() }, again = vi.fn(), warn = vi.spyOn(console, 'warn').mockImplementation(nothing); expect(await fetched(app, 'prova', async () => { throw new Error('no'); }, again)).toBe(null); warn.mockRestore(); app.toast.mock.calls[0][0].onAction(); expect(again).toHaveBeenCalledOnce(); expect(await fetched(app, 'prova', async () => 7, again)).toBe(7); });
});

describe('the doors', () => {
  let app, real, d, state; beforeAll(() => { state = { politics: undefined }; });
  beforeEach(() => { vi.useFakeTimers(); app = page(); app.playing = true; app.game = null; app.off = []; real = { menu: [{ group: 'La città', id: 'prova', title: 'Prova vera' }], inspect: () => 'pezzo', city: vi.fn() }; d = { load: vi.fn(async () => ({ install: () => { app.windows.define('prova', { title: 'Prova', build: nothing }); return real; } })) }; app.life.add({ prova: late('prova', d.load, () => ({ heads: { prova: { title: 'Prova' } }, menu: [{ group: 'La città', id: 'prova', title: 'Prova' }], here: x => x > 3, soon: s => !!s.now })) }, () => true); });
  afterEach(() => vi.useRealTimers());
  const open = s => { app.game = { state: s, on: nothing }; app.emit('game', app.game); };
  it('show the entry and fetch nothing by themselves', async () => { open({}); await vi.advanceTimersByTimeAsync(5000); expect(app.life.menu('La città').map(m => m.title)).toEqual(['Prova']); expect(d.load).not.toHaveBeenCalled(); });
  it('give their place to the whole window when it is opened, and tell it which city is open', async () => { open(state); await app.windows.defs.get('prova').from(); expect(app.windows.defs.get('prova').build).toBe(nothing); expect(app.life.menu('La città').map(m => m.title)).toEqual(['Prova vera']); expect(real.city).toHaveBeenCalledWith(app.game); expect(app.life.inspect(5, 1)).toEqual(['pezzo']); });
  it('a tile that has something of it sends for it, and the card is written again', async () => { open(state); app.windows.open.set('query', { def: {} }); expect(app.life.inspect(1, 1)).toEqual([]); expect(d.load).not.toHaveBeenCalled(); expect(app.life.inspect(5, 1)).toEqual([]); await vi.advanceTimersByTimeAsync(10); expect(d.load).toHaveBeenCalledOnce(); expect(app.windows.again).toHaveBeenCalledOnce(); });
  it('what speaks by itself comes when the town is drawn, not while it is', async () => { app.opening = true; open({ now: true }); await vi.advanceTimersByTimeAsync(5000); expect(d.load).not.toHaveBeenCalled(); app.opening = false; await vi.advanceTimersByTimeAsync(3000); expect(d.load).toHaveBeenCalledOnce(); });
  it('or later, when the city begins to need it; not for a city that has been left', async () => { const s = {}; open(s); await vi.advanceTimersByTimeAsync(5000); s.now = true; await vi.advanceTimersByTimeAsync(40000); expect(d.load).toHaveBeenCalledOnce(); });
  it('a file that has nothing to add takes nothing away from the others', () => { app.life.put('prova', null); expect(() => open({})).not.toThrow(); expect(app.life.menu('La città')).toEqual([]); });
  it('nothing for a city that has been left', async () => { open({ now: true }); app.game = null; await vi.advanceTimersByTimeAsync(60000); expect(d.load).not.toHaveBeenCalled(); });
  it('quiet means drawn', async () => { const run = vi.fn(), q = { playing: false }; whenQuiet(q, () => true, run); await vi.advanceTimersByTimeAsync(5000); expect(run).not.toHaveBeenCalled(); q.playing = true; await vi.advanceTimersByTimeAsync(1000); expect(run).toHaveBeenCalledOnce(); });
});

describe('the heads of the windows that come later', () => {
  const HEAD = ['title', 'icon', 'width', 'live', 'help', 'modal', 'sticky', 'locked', 'cls', 'noHelp']; let app, heads, whole;
  beforeAll(async () => {
    app = page(); app.windows.defs.clear(); challenge(app); app.life.add(PARTS, offered); council(app); installGulf(app); registerPanels(app); heads = [...app.windows.defs].filter(([, d]) => d.from).map(([id, d]) => [id, d]);
    for (const [, d] of heads) await d.from(); whole = app.windows.defs;
  });
  it('are those of the windows, so that nothing moves when they are written', () => { expect(heads.map(([id]) => id).sort()).toEqual(['care', 'challenge', 'challenge_month', 'council', 'country', 'gulf', 'help', 'keys', 'linemap', 'lines', 'politics', 'proposal', 'vocation', 'why']); for (const [id, head] of heads) { const d = whole.get(id); expect(typeof d.build, id).toBe('function'); expect(d.from, id).toBeUndefined(); for (const k of HEAD) expect([k, head[k]], id).toEqual([k, d[k]]); } });
  it('the entries, the keys and what a visitor may open are the same before and after', () => { const seen = l => ({ menu: l.get('menu').map(m => [m.group, m.id, m.title, m.icon]), keys: l.parts.flatMap(p => Object.keys(p.keys || {})), guests: [...new Set(l.get('guests'))] }), now = seen(app.life), fresh = page(); fresh.life.add(PARTS, offered); expect(seen(fresh.life)).toEqual(now); expect(now.keys.length).toBeGreaterThan(7); });
  it('every part has its place in the order', () => { for (const id of Object.keys(PARTS)) expect(ORDER, id).toContain(id); });
  it('the question marks lead to pages that exist', () => { for (const id of Object.values(TOPIC_OF)) expect(TOPICS.map(t => t.id), id).toContain(id); });
});

describe('work shared out over a few pictures', () => {
  let set, done, clock; beforeEach(() => { set = new Set([1, 2, 3, 4, 5]); done = []; clock = 0; }); const go = (ms, cost = 2) => drain(set, ms, c => { done.push(c); clock += cost; }, () => clock);
  it('stops when the time is over and goes on from there', () => { expect(go(3)).toBe(false); expect(done).toEqual([1, 2]); expect(go(3)).toBe(false); expect(go(3)).toBe(true); expect(done).toEqual([1, 2, 3, 4, 5]); });
  it('does one at least, however long it takes', () => { expect(go(0, 50)).toBe(false); expect(done).toEqual([1]); expect(drain(new Set(), 3, nothing)).toBe(true); });
});

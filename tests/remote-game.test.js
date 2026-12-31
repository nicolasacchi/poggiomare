// A page that governs a city through a real line: works, two drops, a late network, land that grows. Acceptance test 2 of docs/COMUNE.md.
import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach } from 'vitest';
import { createServer } from 'node:http';
import { accept, squeeze, unsqueeze } from '../bin/lib/ws.mjs';
import { RemoteGame, wentBack } from '../src/ui/remote-game.js';
import { shifted } from '../src/api/names.js';
import { CityStream, Ring, digestOfGame } from '../src/net/city-stream.js';
import { SUBPROTOCOL, LIMITS, fromPage, say } from '../src/net/city-protocol.js';
import { town, whim, place, grow, dice } from './city-stream-towns.js';

const nap = ms => new Promise(r => setTimeout(r, ms)), until = async (f, ms = 15000) => { const t = Date.now(); while (!f()) { if (Date.now() - t > ms) throw new Error('too long'); await nap(5); } return f(); };
/** The least a server of one city must do: frames, results kept by page and number, resuming. Every message, in both directions, arrives `delay` ms late. */
class Host {
  constructor(game, delay = 0) { Object.assign(this, { game, delay, stream: new CityStream(game), ring: new Ring(), lines: new Set(), results: new Map(), done: [], again: 0, hellos: [], heard: [], whole: 0, days: 0 }); }
  async start() { this.http = createServer(); this.http.on('upgrade', (q, s, h) => this.join(accept(q, s, h, { protocol: SUBPROTOCOL, maxBytes: LIMITS.fromPage, deflate: true }))); await new Promise(r => this.http.listen(0, '127.0.0.1', r)); this.beat = setInterval(() => { if (this.days) this.game.runDays(this.days); this.show(true); }, 40); return `ws://127.0.0.1:${this.http.address().port}/region/ws`; }
  stop() { clearInterval(this.beat); for (const l of this.lines) l.drop(); this.http.close(); this.stream.dispose(); }
  late(f) { if (this.delay) setTimeout(f, this.delay); else f(); }
  join(ws) { const l = ws; l.onmessage = t => this.late(() => { if (this.lines.has(l) || !l.ended) this.hear(l, t); }); l.onclose = () => { l.ended = true; this.lines.delete(l); }; }
  give(l, z) { this.late(() => { if (l.ended) return; if (l.deflate) l.sendCompressed(z); else l.send(unsqueeze(z)); }); }
  tell(l, m) { this.give(l, squeeze(JSON.stringify(m))); }
  show(live) { const { epoch } = this.stream, f = this.stream.frame({ live }); if (f) { if (epoch !== this.stream.epoch) this.ring.clear(); const z = squeeze(JSON.stringify(f)); this.ring.push(f.rev, z); for (const l of this.lines) this.give(l, z); } for (const m of this.stream.maps()) for (const l of this.lines) this.tell(l, m); }
  hear(l, t) {
    const r = fromPage(t); if (!r.ok) return l.close(1008, r.why); const { m } = r, s = this.stream, you = { id: 'ada', name: 'Ada', mayor: true, seats: [], undo: this.game.undoStack.length }; if (l.ended) return; this.heard.push(m);
    if (m.t === 'hello') { this.hellos.push(m); l.tab = m.tab; this.show(false); const missed = m.epoch === s.epoch ? this.ring.after(m.since, s.rev) : null; if (missed) { this.tell(l, say.same(s.rev, s.epoch, you)); for (const z of missed) this.give(l, z); } else { this.whole++; this.tell(l, { ...s.whole(), you, people: { seats: {}, here: [], clock: { speed: 1, running: true, pauses: [] } } }); } this.lines.add(l); }
    else if (m.t === 'cmd') { const key = `${l.tab}:${m.n}`; let a = this.results.get(key); if (a) this.again++; else { const g = this.game, q = m.name === 'undo' ? { ok: g.undo(), cost: 0 } : g.exec(place(g, m.input)); this.done.push(key); this.show(false); a = say.done(m.n, q.ok ? { ok: true, data: { cost: q.cost } } : { ok: false, error: { code: 'refused', message: q.error || 'No' } }, s.rev, g.undoStack.length); this.results.set(key, a); } this.tell(l, a); }
    else if (m.t === 'ask') { const w = this.game.world, q = m.q === 'tile' ? this.game.query(m.x + w.ox, m.y + w.oy) : null; if (q) { q.x -= w.ox; q.y -= w.oy; if (q.building) q.building = { ...q.building, x: q.building.x - w.ox, y: q.building.y - w.oy }; } this.tell(l, say.answer(m.n, { ok: true, data: q })); }
    else if (m.t === 'watch') { s.watch(m.layers); for (const k of m.layers) this.tell(l, s.map(k)); } else if (m.t === 'clock' && m.speed !== undefined) this.game.setSpeed(m.speed);
  }
}

describe('sixty works over a late line that falls twice', () => {
  let host, page, results, land, toasts, news;
  beforeAll(async () => {
    // the land stays as it is, so that the epoch does too
    const g = town({ size: 'small', frame: 512, sides: [3] }); g.horizon = null; host = new Host(g, 150); page = new RemoteGame({ url: await host.start(), city: 'c-prova', random: () => 0 }); await page.ready; const r = dice(21); results = []; toasts = []; news = []; page.on('toast', t => toasts.push(t.text)); page.on('news', q => news.push(q.id)); land = page.mirror.land; host.days = 1;
    for (let k = 0; k < 60; k++) {
      await until(() => page.online); const w = page.world, put = c => ({ ...c, x0: c.x0 + w.ox, y0: c.y0 + w.oy, ...(c.x1 === undefined ? {} : { x1: c.x1 + w.ox, y1: c.y1 + w.oy }) }); let c = put(whim(land, r)); if (k % 5) for (let q = 0; q < 200 && !page.preview(c).ok; q++) c = put(whim(land, r)); results.push(page.do('build', c));
      if (k === 20 || k === 41) { const n = host.done.length; await until(() => host.done.length > n); for (const l of [...host.lines]) l.drop(); await until(() => !page.online); } else await nap(k % 7 ? 8 : 60);
    }
    results = await Promise.all(results); host.days = 0; await until(() => page.online); await nap(60); await until(() => page.mirror.rev === host.stream.rev); await nap(350);
  }, 60000);
  afterAll(() => { page.close(); host.stop(); });
  it('had what it takes to go wrong', () => { expect(host.hellos).toHaveLength(3); expect(results).toHaveLength(60); expect(results.filter(r => r.ok).length).toBeGreaterThanOrEqual(30); expect(host.heard.filter(m => m.t === 'cmd').length).toBeGreaterThan(60); expect(host.again).toBeGreaterThan(0); });
  it('leaves two equal pictures', () => { expect(page.mirror.rev).toBe(host.stream.rev); expect(page.mirror.digest()).toBe(host.stream.digest()); expect(page.mirror.digest()).toBe(digestOfGame(host.game)); });
  it('did every work once, and answered them all', () => { expect(new Set(host.done).size).toBe(host.done.length); expect(host.done).toHaveLength(60); for (const r of results) expect(r.ok || r.error.code === 'refused', JSON.stringify(r)).toBe(true); });
  it('went on from where it was, without asking for the city again', () => { expect(host.whole).toBe(1); expect(host.hellos.slice(1).every(h => h.since > 0)).toBe(true); expect(toasts.filter(t => /potrebbero non essere arrivati/.test(t))).toEqual([]); });
  it('told every piece of news once', () => { expect(new Set(news).size).toBe(news.length); });
  it('has nothing left on its way', () => { expect(page.arriving).toEqual([]); });
});

describe('a city on the server, read like a game', () => {
  let host, page, seen, spot, at;
  beforeEach(async () => { host = new Host(town({ size: 'small', frame: 512, sides: [0] })); page = new RemoteGame({ url: await host.start(), city: 'c-prova' }); await page.ready; seen = []; for (const k of ['arriving', 'building', 'command', 'fields', 'speed', 'link', 'undo', 'land', 'replaced']) page.on(k, p => seen.push([k, k === 'arriving' ? p.length : p])); at = (X, Y) => ({ x: X + page.world.ox, y: Y + page.world.oy }); const free = () => { const w = page.world; for (let y = w.y0 + 2; y < w.y1 - 4; y++) for (let x = w.x0 + 2; x < w.x1 - 4; x++) if (page.preview({ tool: 'b_p_garden', x0: x, y0: y }).ok) return { x, y }; return null; }; spot = free(); });
  afterEach(() => { page.close(); host.stop(); });
  it('gives the same preview as the game itself', () => { const g = host.game, w = page.world; for (const c of [{ tool: 'road', x0: -2 + w.ox, y0: 3 + w.oy, x1: 9 + w.ox, y1: 3 + w.oy }, { tool: 'b_p_garden', x0: spot.x, y0: spot.y }, { tool: 'b_gw_laguna', x0: 5 + w.ox, y0: 5 + w.oy }, { tool: 'raise', x0: 20 + w.ox, y0: 20 + w.oy, radius: 1 }]) { const a = page.preview(c), b = g.preview({ ...c, x0: c.x0 - w.ox + g.world.ox, y0: c.y0 - w.oy + g.world.oy, ...(c.x1 === undefined ? {} : { x1: c.x1 - w.ox + g.world.ox, y1: c.y1 - w.oy + g.world.oy }) }); expect({ ...a, tiles: a.tiles.length }).toEqual({ ...b, tiles: b.tiles.length }); } expect(page.toolLock('b_s_school')).toBe(g.toolLock('b_s_school')); expect(page.disasters.dispatchError('fire')).toBe(g.disasters.dispatchError('fire')); });
  it('shows a work as arriving, and changes nothing until the frame comes', async () => {
    const wait = page.do('build', { tool: 'b_p_garden', x0: spot.x, y0: spot.y }), n = page.world.size; expect(page.arriving[0].tiles).toContainEqual(spot); expect(page.world.bld[spot.y * n + spot.x]).toBe(0); const r = await wait; expect(r.ok).toBe(true); const b = page.world.buildingAt(spot.x, spot.y); expect(b?.type).toBe('p_garden'); expect(page.arriving).toEqual([]);
    expect(seen.map(q => q[0])).toEqual(expect.arrayContaining(['arriving', 'building', 'command', 'undo'])); expect(page.canUndo()).toBe(true); expect((await page.do('undo')).ok).toBe(true); expect(page.world.buildingAt(spot.x, spot.y)).toBeFalsy(); expect(page.canUndo()).toBe(false);
  });
  it('a refusal says why and leaves nothing behind', async () => { const r = await page.do('build', { tool: 'b_p_garden', x0: 1, y0: 1 }); expect(r).toMatchObject({ ok: false, error: { code: 'refused' } }); expect(page.arriving).toEqual([]); });
  it('asks and is answered in its own places', async () => { const b = [...page.world.buildings.values()][3], r = await page.ask('tile', { x: b.x, y: b.y }); expect(host.world?.size ?? host.game.world.size).not.toBe(page.world.size); expect(r.data).toMatchObject({ x: b.x, y: b.y, building: { id: b.id, x: b.x, y: b.y } }); expect(host.heard.at(-1)).toMatchObject({ q: 'tile', x: b.x - page.world.ox, y: b.y - page.world.oy }); });
  it('opens a data map only when asked', async () => { host.game.world.value.fill(7); page.watch(['value']); await until(() => seen.some(([k, p]) => k === 'fields' && p?.layer === 'value')); const { x, y } = at(3, 3); expect(page.world.value[y * page.world.size + x]).toBe(7); });
  it('the clock is asked for, and heard when it changes', async () => { page.setSpeed(3); await until(() => seen.some(([k, p]) => k === 'speed' && p === 3)); expect(page.state.speed).toBe(3); });
  it('keeps places while the land grows inside the frame', async () => { const { ox } = page.world, w = page.world; grow(host.game, 1); await until(() => seen.some(q => q[0] === 'land')); expect(page.world).toBe(w); expect(w.ox).toBe(ox); await until(() => page.mirror.rev === host.stream.rev); expect(page.mirror.digest()).toBe(host.stream.digest()); });
  it('in another epoch it does not repeat, and says so', async () => {
    const said = []; page.on('toast', t => said.push(t.text)); host.hear = () => {}; const lost = page.do('build', { tool: 'b_p_garden', x0: spot.x, y0: spot.y }); await nap(30); delete host.hear; host.stream.epoch = 'dopo-il-riavvio'; host.ring.clear(); for (const l of [...host.lines]) l.drop(); expect(await lost).toMatchObject({ ok: false, error: { code: 'unsure' } });
    expect(said).toEqual(['Gli ultimi lavori potrebbero non essere arrivati.']); expect(page.arriving).toEqual([]); expect(seen.some(q => q[0] === 'replaced')).toBe(false); await until(() => page.mirror.rev === host.stream.rev); expect(page.mirror.digest()).toBe(host.stream.digest());
  });
  it('says so when the server comes back on an earlier day than the page has seen, and only then', async () => {
    const said = []; page.on('toast', t => said.push(t.text)); const s = host.game.state; expect(wentBack(s.totalDays, s)).toBe(null); expect(wentBack(s.totalDays + 1, { ...s, day: 7, month: 7, year: 1979 })).toBe('Di nuovo in linea, ma la città è tornata all’8 agosto 1979: quello che è stato fatto dopo è andato perso.');
    page.mirror.raw.totalDays = page.state.totalDays += 40; host.stream.epoch = 'dopo-la-caduta'; host.ring.clear(); for (const l of [...host.lines]) l.drop(); await until(() => page.link === 'offline'); await until(() => page.link === 'online'); expect(said.filter(t => t.startsWith('Di nuovo in linea, ma la città è tornata'))).toHaveLength(1); expect(page.state.totalDays).toBe(s.totalDays);
  });
  it('without a line the map stays and works are refused at once', async () => { host.http.close(); clearInterval(host.beat); for (const l of [...host.lines]) l.drop(); await until(() => page.link === 'offline'); expect(page.world.buildings.size).toBeGreaterThan(10); expect(await page.do('build', { tool: 'road', x0: 1, y0: 1 })).toMatchObject({ ok: false, error: { code: 'offline' } }); expect(await page.ask('council')).toMatchObject({ ok: false }); });
});

describe('places in a command', () => {
  it('are moved wherever a tile is named, and the original stays', () => { const i = { tool: 'raise', x0: 1, y0: 2, x1: 3, y1: 4, points: [[1, 2], [3, 4]], jobs: [{ x0: 5, y0: 6 }], x: 0, y: 0, near: { x: 7, y: 8 } }; expect(shifted(i, 10, -1)).toEqual({ tool: 'raise', x0: 11, y0: 1, x1: 13, y1: 3, points: [[11, 1], [13, 3]], jobs: [{ x0: 15, y0: 5 }], x: 10, y: -1, near: { x: 17, y: 7 } }); expect(i.points[0]).toEqual([1, 2]); });
});

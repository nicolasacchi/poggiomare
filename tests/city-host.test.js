// The engine of the server: turns, clock, gate, a city in its worker, the watch over the workers. Acceptance tests 7, 11, 12, 14 and 19 of docs/COMUNE.md.
import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { Game } from '../src/core/game.js';
import { buildDemoCity } from '../src/core/demo.js';
import { REGISTRY, CityApi } from '../src/api/index.js';
import { Scheduler, Allowance } from '../server/scheduler.mjs';
import { Clock, cleanAlone, PRESENT, GRACE } from '../server/clock.mjs';
import { authorize, sizeOf, offered } from '../server/gate.mjs';
import { Council } from '../src/core/council/council.js';
import { DEPT_IDS } from '../src/core/council/departments.js';
import { City, happened } from '../server/city.mjs';
import { Pool, oneJob } from '../server/pool.mjs';
import { Cities } from '../server/cities.mjs';
import { Vault } from '../server/vault.mjs';
import { writeWhole } from '../server/disk.mjs';
import { cardOf } from '../server/card.mjs';
import { unsqueeze } from '../bin/lib/ws.mjs';

vi.setConfig({ testTimeout: 60000, hookTimeout: 90000 });
const wait = ms => new Promise(r => setTimeout(r, ms)), until = async (f, ms = 15000) => { const t = Date.now(); for (;;) { const v = f(); if (v) return v; if (Date.now() - t > ms) throw new Error(`mai: ${f}`); await wait(10); } };
const MAYOR = { id: 'anna', name: 'Anna', role: 'mayor' }, KEY = { id: 'kk1', name: 'programma', role: 'key', key: 'k1' }, KEYS = [{ id: 'k1', name: 'programma', by: 'anna', depts: DEPT_IDS, mode: 'agisce', ceiling: 1e6, until: Date.now() + 1e9 }], WHY = { why: 'prova' }, MEMBER = { id: 'bruno', name: 'Bruno', role: 'member' }, GUEST = { id: 'carla', name: 'Carla', role: 'visitor' };
const refusal = f => { try { f(); return null; } catch (e) { return e.code; } }, pack = g => gzipSync(JSON.stringify(g.save()));
const small = (o = {}) => Game.create({ size: 'small', seed: 'prova', era: 'mareggiata', sandbox: true, ...o });

describe('turns', () => {
  let t, s, unit; const clock = () => t;
  beforeEach(() => { t = 0; s = new Scheduler({ clock }); unit = (front, busy = true) => { const u = { front, n: 0, turn(ms) { if (!busy) return false; u.n++; t += ms; return true; } }; s.add(u); return u; }; });
  it('cities with somebody in them come first, the others get one turn in eight', async () => { const a = unit(true), b = unit(true), c = unit(false); for (let k = 0; k < 400; k++) await s.pass(); expect(Math.abs(a.n - b.n)).toBeLessThan(3); expect(c.n / (a.n + b.n + c.n)).toBeCloseTo(1 / 8, 2); });
  it('gives back control after about eight milliseconds, and at once when nobody has work', async () => { unit(true); expect(await s.pass()).toBe(true); expect(t).toBe(8); s.units.length = 0; unit(true, false); expect(await s.pass()).toBe(false); });
  it('an actor who has used his time waits, and time gives it back', () => { const p = new Allowance({ rate: 100, most: 1000, clock }); expect(p.wait).toBe(0); p.spend(1200); expect(p.wait).toBe(2000); t += 2000; expect(p.wait).toBe(0); });
});

describe('the calendar', () => {
  let c; const alone = (mode, more = {}) => new Clock({ alone: { mode, days: 0, speed: 1, brake: true, ...more } });
  beforeEach(() => { c = alone('pausa'); c.join(1, 'anna', 'Anna'); c.join(2, 'bruno', 'Bruno'); });
  it('goes on only while a visible page is there, and stands still by default when nobody is', () => { expect(c.rate(2, 0).speed).toBe(0); c.seen(1, 0); expect(c.rate(2, PRESENT - 1)).toEqual({ speed: 2, why: null }); expect(c.rate(2, PRESENT)).toEqual({ speed: 0, why: 'nessuno' }); });
  it('a hidden page does not count', () => { c.seen(1, 0); c.hide(1); expect(c.here(1)).toBe(false); c.seen(1, 5); expect(c.here(6)).toBe(true); });
  it('anybody may pause; only he or the mayor lifts it', () => { c.seen(1, 0); c.halt('bruno', 'Bruno', true); expect(c.rate(3, 1).speed).toBe(0); expect(c.halt('carla', 'Carla', false, false)).toBe(false); expect(c.rate(3, 1).speed).toBe(0); expect(c.halt('anna', 'Anna', false, true)).toBe(true); expect(c.rate(3, 1).speed).toBe(3); });
  it('the pause of who has left goes with him after a while, not at the first drop of the line', () => { c.halt('bruno', 'Bruno', true); c.leave(2, 100); c.turn(100 + GRACE - 1); expect(c.pauses.size).toBe(1); c.join(3, 'bruno', 'Bruno'); c.turn(200 + GRACE); expect(c.pauses.size).toBe(1); c.leave(3, 500 + GRACE); c.turn(501 + 2 * GRACE); expect(c.pauses.size).toBe(0); });
  it('for a set term: so many days for every absence, then it stops', () => { c = alone('termine', { days: 2, speed: 2 }); c.ceiling = 3; c.join(1, 'anna', 'Anna'); c.seen(1, 0); c.turn(0); expect(c.turn(PRESENT)).toBe('left'); expect(c.rate(1, PRESENT).speed).toBe(2); c.day(PRESENT); c.day(PRESENT); expect(c.rate(1, PRESENT)).toEqual({ speed: 0, why: 'termine' }); c.seen(1, 9000); expect(c.turn(9000)).toBe('back'); c.turn(9000 + PRESENT); expect(c.left).toBe(2); });
  it('until stopped, and never faster than the server allows', () => { c = alone('sempre', { speed: 3 }); expect(c.rate(1, 0).speed).toBe(1); for (let k = 0; k < 5000; k++) c.day(0); expect(c.runsAlone).toBe(true); });
  it('the brake stops it, unless the mayor has taken it off; the end of a mandate always does', () => { c = alone('sempre'); expect(c.brake('disastro')).toBe(true); expect(c.rate(1, 0)).toEqual({ speed: 0, why: 'disastro' }); c = alone('sempre', { brake: false }); expect(c.brake('disastro')).toBe(false); expect(c.brake('mandato', true)).toBe(true); expect(c.runsAlone).toBe(false); });
  it('anything unclear becomes a pause', () => { for (const a of [null, 7, { mode: 'boh' }, { mode: 'termine' }, { mode: 'termine', days: -3 }, { mode: 'termine', days: 1.5 }]) expect(cleanAlone(a).mode).toBe('pausa'); });
});

describe('the gate', () => {
  const stroke = { tool: 'raise', points: Array.from({ length: 400 }, (_, k) => [k % 2 ? 0 : 500, k]), radius: 8 };
  // The best of many tries is what the refusal costs; the others say who else is using the machine, and the first ones that the code is still being compiled. Copying the same stroke, tried in the
  // same moments, tells how fast this machine is now: it needs about one time and a half the refusal, so a refusal three times as slow as today is seen on any machine.
  it('test 11: the stroke of 400 points and radius 8 is refused in less than 5 ms', () => {
    authorize(MAYOR, 'status', {}); let code; const best = { gate: 1e9, copy: 1e9 }, timed = (k, f) => { const t = performance.now(); f(); best[k] = Math.min(best[k], performance.now() - t); };
    for (let k = 0; k < 200; k++) { timed('gate', () => { code = refusal(() => authorize(MAYOR, 'build', stroke)); }); timed('copy', () => { for (let q = 0; q < 10; q++) JSON.parse(JSON.stringify(stroke)); }); }
    expect(code).toBe('too_big'); expect(best.gate).toBeLessThan(5); expect(best.gate / best.copy).toBeLessThan(2);
  });
  it.each([['rectangle', { tool: 'z_rl', x0: 0, y0: 0, x1: 200, y1: 200 }], ['level', { tool: 'level', x0: 0, y0: 0, x1: 60, y1: 60 }]])('too much work at once: %s', (_, job) => { expect(refusal(() => authorize(MAYOR, 'build', job))).toBe('too_big'); expect(refusal(() => authorize(MAYOR, 'batch', { jobs: [job] }))).toBe('too_big'); expect(refusal(() => authorize(MAYOR, 'preview', job))).toBe('too_big'); });
  it('ordinary jobs are far below the ceilings', () => { for (const j of [{ tool: 'road', x0: 0, y0: 0, x1: 127, y1: 127 }, { tool: 'z_rl', x0: 0, y0: 0, x1: 63, y1: 63 }]) { const [n, most] = sizeOf(j); expect(n).toBeLessThan(most / 2); expect(refusal(() => authorize(MAYOR, 'build', j))).toBeNull(); } });
  it('without a seat nobody acts', () => { for (const [name, c] of Object.entries(REGISTRY)) if (c.kind === 'write' && offered(name) && c.example) for (const who of [MEMBER, GUEST]) expect(refusal(() => authorize(who, name, c.example)), name).toBe('not_allowed'); expect(refusal(() => authorize(MEMBER, 'status', {}, { council: new Council({ owner: 'anna', members: { bruno: { name: 'Bruno' } } }) }))).toBeNull(); expect(refusal(() => authorize(GUEST, 'status', {}))).toBe('not_allowed'); expect(refusal(() => authorize({ id: 'x', role: 'sindaco' }, 'status', {}))).toBe('not_allowed'); });
  it('a key never touches the speed; commands of another city are not here', () => { expect(refusal(() => authorize(KEY, 'speed', { value: 3 }))).toBe('not_allowed'); for (const n of ['new_game', 'load', 'save']) expect(refusal(() => authorize(MAYOR, n, {})), n).toBe('unavailable'); for (const n of ['niente', '__proto__', 'constructor', 7, null]) expect(refusal(() => authorize(MAYOR, n, {}))).toBe('unknown_command'); expect(refusal(() => authorize(MAYOR, 'build', { tool: 'niente', x0: 1, y0: 1 }))).toBe('invalid_input'); });
});

describe('a city', () => {
  let now, out, city, base; const tab = 'pagina-di-prova', step = async ms => { for (const end = now + ms; now < end; now += 10) await city.turn(1e9, now); }, got = t => out.filter(m => m.text).map(m => JSON.parse(m.text)).filter(m => m.t === t), day = () => city.game.state.totalDays;
  const look = (line = 1, a = MAYOR, more = {}) => { city.join({ line, who: { id: a.id, name: a.name }, role: a.role, tab, ...more }); city.hear({ t: 'seen', line }); }, order = async (name, input, actor = KEY) => { let r; city.order({ actor, name, input, ...WHY, reply: q => { r = q; } }); for (let k = 0; k < 4000 && !r; k++) { await city.turn(1e9, now); now += 10; } return r; };
  const saved = async () => { const p = city.save(); let r; p.then(q => { r = q; }); while (!r) await city.turn(1, now); return r; };
  const start = (o = {}, meta = {}) => { now = 0; out = []; city = new City({ id: 'c1', game: Game.load(JSON.parse(JSON.stringify(o.save || base))), meta: { owner: 'anna', ownerName: 'Anna', alone: cleanAlone(null), ceiling: 3, keys: KEYS, ...meta }, out: m => out.push(m), clock: () => now }); };
  beforeAll(() => { const g = small(); g.state.settings.disasters = false; g.state.settings.autoBudget = true; base = g.save(); });
  beforeEach(() => start()); afterEach(() => city.dispose());

  it('stands still with nobody in it', async () => { await step(5000); expect(day()).toBe(0); });
  it('one day every 400 ms at the first speed', async () => { look(); for (let k = 0; k < 8; k++) { city.hear({ t: 'seen', line: 1 }); await step(1000); } expect(day()).toBeGreaterThanOrEqual(19); expect(day()).toBeLessThanOrEqual(20); });
  it('test 19: with the line cut at speed 3 at most 70 days go by', async () => { look(); city.hear({ t: 'clock', line: 1, speed: 3 }); await step(1000); const d = day(); city.hear({ t: 'seen', line: 1 }); await step(20000); expect(day() - d).toBeGreaterThan(50); expect(day() - d).toBeLessThanOrEqual(70); });
  it('a slow machine slows the calendar and tells it, without running after it later', async () => { look(); city.hear({ t: 'clock', line: 1, speed: 3 }); for (let k = 0; k < 60; k++) { city.hear({ t: 'seen', line: 1 }); now += 1000; await city.turn(1e9, now); } expect(got('load').at(-1).pace).toBeLessThan(0.5); expect(city.game.acc).toBeLessThanOrEqual(9000); });
  it('a command that comes twice with the same number is executed once', async () => { look(); const at = { t: 'cmd', line: 1, n: 1, name: 'build', input: { tool: 'raise', x0: 40, y0: 40, radius: 1 } }; city.hear(at); city.hear(at); await step(100); city.hear(at); await step(100); const done = got('done'); expect(done.length).toBe(2); expect(done[1]).toEqual(done[0]); expect(done[0].ok).toBe(true); expect(city.journal.list.filter(e => e.actor === 'Anna').length).toBe(1); });
  it('the answer names a frame that has already been sent', async () => { look(); await step(300); city.hear({ t: 'cmd', line: 1, n: 5, name: 'set_tax', input: { key: 'R', percent: 12 } }); await step(100); const all = out.filter(m => m.text).map(m => JSON.parse(m.text)), k = all.findIndex(m => m.t === 'done'); expect(all[k].ok).toBe(true); expect(all.slice(0, k).some(m => m.t === 'f' && m.rev === all[k].rev)).toBe(true); });
  it('every actor signs his own works and has his own purse of time', async () => { const r = await order('set_tax', { key: 'R', percent: 11 }); expect(r.ok).toBe(true); expect((await order('set_tax', { key: 'C', percent: 11 }, MAYOR)).ok).toBe(true); expect(city.journal.list.slice(-2).map(e => e.actor)).toEqual(['programma', 'Anna']); city.voice(KEY).purse.spend(5000); expect((await order('status', {})).error.code).toBe('busy'); expect((await order('status', {}, MAYOR)).ok).toBe(true); });
  it('a series of jobs gives the same answer as the engine, without stopping the others', async () => {
    const jobs = [{ tool: 'raise', x0: 40, y0: 40, radius: 1 }, { tool: 'raise', x0: 5, y0: 5, radius: 1 }], twin = new CityApi(Game.load(JSON.parse(JSON.stringify(base)))), r = await order('batch', { jobs, on_error: 'continue' }), same = await twin.run('batch', { jobs, on_error: 'continue' }); expect(r.data).toEqual(same.data); expect(r.data.done).toBeGreaterThan(0);
    const off = [{ tool: 'raise', x0: 50, y0: 8, radius: 1 }, { tool: 'road', x0: -300, y0: -300, x1: -290, y1: -300 }], funds = city.game.state.funds, none = await order('batch', { jobs: off, on_error: 'none' }); expect(none.ok).toBe(false); expect(none.error.message).toMatch(/lavoro 2 di 2/); expect(city.game.state.funds).toBe(funds); 
    const stop = await order('batch', { jobs: [off[1], off[0]], on_error: 'stop' }); expect(stop.data).toMatchObject({ done: 0, stopped_at: 0, complete: false });
  });
  it('a program moves the calendar only when nobody is there', async () => { const r = await order('advance', { days: 40 }); expect(r.data.days).toBe(40); expect(day()).toBe(40); look(); expect((await order('advance', { days: 5 })).error.code).toBe('not_allowed'); });
  it('days asked by a program stop when somebody comes in', async () => { let r; city.order({ actor: KEY, name: 'advance', input: { days: 300 }, reply: q => { r = q; } }); for (let k = 0; k < 20; k++) { now += 10; await city.turn(1, now); } look(); for (let k = 0; k < 200 && !r; k++) { now += 10; await city.turn(1, now); } expect(r.data.stopped_by).toBe('è arrivato qualcuno'); expect(r.data.days).toBeLessThan(300); });
  it('alone for a set term, stopped by a disaster, with a summary for who comes back', async () => {
    start({}, { alone: cleanAlone({ mode: 'termine', days: 50 }) }); await step(4000); expect(day()).toBeGreaterThan(5); expect(city.record().runs).toBe(true); const at = day(); city.game.triggerDisaster('fire', 30, 30); await step(3000); expect(day() - at).toBeLessThanOrEqual(1); expect(city.record()).toMatchObject({ runs: false, clock: { stopped: 'disastro' } });
    look(); await step(500); const back = got('people').find(m => m.back)?.back; expect(back).toMatchObject({ stopped: 'disastro' }); expect(back.days).toBeGreaterThan(5); expect(back.events.length).toBeGreaterThan(0); expect(got('people').filter(m => m.back).length).toBe(1);
  });
  describe('a program goes on after the brake', () => {
    beforeEach(async () => { city.game.triggerDisaster('fire', 30, 30); expect(city.time.stopped).toBe('disastro'); await order('advance', { days: 40 }); await order('advance', { days: 40 }); look(); await step(500); });
    it('who comes back is not told of a stop that is over', () => { const back = got('people').find(m => m.back).back; expect(back.days).toBeGreaterThan(5); expect(back.stopped).toBe(null); });
  });
  describe('what happened while nobody was there', () => {
    const events = []; beforeAll(() => { for (const [date, text, phase] of [['1/1', 'Incendio: in corso', 'start'], ['3/1', 'Incendio: cessato allarme', 'end'], ['4/1', 'La regata'], ['5/2', 'Incendio: in corso', 'start'], ['7/2', 'Incendio: cessato allarme', 'end'], ['9/2', 'Incendio: in corso', 'start']]) happened(events, { date, text, phase }); });
    it('says each thing once, how many times, and what is still going on', () => { expect(events.map(e => [e.date, e.text, e.n])).toEqual([['4/1', 'La regata', undefined], ['7/2', 'Incendio: cessato allarme', 2], ['9/2', 'Incendio: in corso', undefined]]); });
  });
  it('the term is all: not one day more', async () => { start({}, { alone: cleanAlone({ mode: 'termine', days: 7 }) }); await step(8000); expect(day()).toBe(7); });
  it('when the land may grow, a wider frame comes between two days and nothing is lost', async () => { city.dispose(); city = new City({ id: 'c1', game: Game.load(JSON.parse(JSON.stringify(base))), meta: { owner: 'anna', ownerName: 'Anna' }, out: m => out.push(m), clock: () => now, grow: true }); look(); const before = city.game, { funds } = city.game.state; city.widening = 384; await step(500); expect(city.game).not.toBe(before); expect(city.game.world.size).toBe(384); expect(city.game.state.funds).toBeCloseTo(funds, -3); city.hear({ t: 'cmd', line: 1, n: 1, name: 'set_tax', input: { key: 'R', percent: 12 } }); await step(300); expect(got('done')[0].ok).toBe(true); });
  it('what was left of the term survives a sleep', async () => { start({}, { alone: cleanAlone({ mode: 'termine', days: 7 }) }); await step(1300); const r = await saved(), left = r.clock.left; expect(left).toBe(7 - r.card.days); start({ save: JSON.parse(r.text) }, { alone: cleanAlone({ mode: 'termine', days: 7 }), clock: r.clock, absence: r.absence }); await step(8000); expect(day()).toBe(7); });
  it('a page that comes back gets only what it has missed, or everything', async () => { look(); await step(400); const { epoch, rev } = got('city')[0], tree = n => city.hear({ t: 'cmd', line: 1, n, name: 'set_tax', input: { key: 'R', percent: 5 + n } }); city.leave(1); look(2); tree(1); city.hear({ t: 'cmd', line: 2, n: 3, name: 'set_tax', input: { key: 'R', percent: 13 } }); await step(300); out.length = 0; look(3, MAYOR, { epoch, since: rev }); expect(got('same').length).toBe(1); expect(got('f').length).toBeGreaterThan(0); expect(got('city').length).toBe(0); out.length = 0; look(4, MAYOR, { epoch: 'altra', since: 1 }); await step(20); expect(got('city').length).toBe(1); });
  it('a visitor sees no accounts and commands nothing', async () => { look(9, GUEST); city.hear({ t: 'clock', line: 9, speed: 3 }); city.hear({ t: 'cmd', line: 9, n: 1, name: 'set_tax', input: { key: 'R', percent: 1 } }); city.hear({ t: 'ask', line: 9, n: 2, q: 'council' }); await step(300); expect(city.game.state.speed).toBe(1); expect(got('done')[0].error.code).toBe('not_allowed'); expect(got('answer')[0].error.code).toBe('not_allowed'); expect(got('city')[0].state.funds).toBeUndefined(); expect(day()).toBe(0); });
  it('saves between two days, and what is saved opens', async () => { look(); for (let k = 0; k < 2000 && !city.midday; k++) { now += 10; await city.turn(0.0001, now); } expect(city.midday).toBe(true); const r = await saved(); expect(city.midday).toBe(false); const g = Game.load(JSON.parse(r.text)); expect(g.state.totalDays).toBe(r.card.days); });
});

describe('workers', () => {
  let dir, demo, plain, stuffed, log; beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), 'pg-host-')); const g = Game.create({ seed: 42, size: 'medium', year: 1998, sandbox: true }); buildDemoCity(g); g.runDays(30); g.state.settings.disasters = false; g.state.settings.autoBudget = true; demo = [pack(g), cardOf(g)]; const p = small(); p.state.settings.disasters = false; p.state.settings.autoBudget = true; plain = [pack(p), cardOf(p)]; const junk = Array.from({ length: 300000 }, (_, k) => k), a = JSON.parse(JSON.stringify(p.save())), b = structuredClone(a); a.state.junk = junk; b.world.buildings[0].junk = junk; stuffed = [a, b].map(o => gzipSync(JSON.stringify(o)));
    writeFileSync(join(dir, 'eterno.mjs'), 'for (;;);');
    writeFileSync(join(dir, 'orologio.mjs'), `import { parentPort } from 'node:worker_threads'; import { DAY_MS } from ${JSON.stringify(new URL('../src/core/constants.js', import.meta.url).href)}; import { City } from ${JSON.stringify(new URL('../server/city.mjs', import.meta.url).href)};
      const post = parentPort.postMessage.bind(parentPort), { report } = City.prototype; let owed = 0; City.prototype.report = function (...a) { owed = this.game.acc / DAY_MS; return report.apply(this, a); };
      parentPort.postMessage = m => post(m.t === 'card' ? { ...m, at: performance.now(), owed } : m); await import(${JSON.stringify(new URL('../server/worker.mjs', import.meta.url).href)});`); // every report says when it was made, and how many days the city was behind
    writeFileSync(join(dir, 'impazzito.mjs'), `import { parentPort, workerData } from 'node:worker_threads'; const slots = {}; parentPort.on('message', m => { if (m.t === 'open') slots[m.city] = m.slot; if (m.t === 'cmd' && m.name === 'blocca') { Atomics.store(workerData.sign, 1, slots[m.city]); for (;;); } }); await import(${JSON.stringify(new URL('../server/worker.mjs', import.meta.url).href)});`);
  });
  afterAll(() => rmSync(dir, { recursive: true, force: true }));
  let pool, cities, n = 0; const who = { id: 'anna', name: 'Anna' }, house = (o = {}) => { log = []; const vault = new Vault({ dir: join(dir, `casa-${++n}`), log: t => log.push(t), ...o.vault }); vault.open(); pool = new Pool({ size: 1, log: t => log.push(t), ...o.pool }); cities = new Cities({ vault, pool, unpack: unsqueeze, ceiling: 3, log: t => log.push(t), ...o.cities }); };
  afterEach(async () => { await cities.close(); });
  const RUN = { alone: { mode: 'sempre', days: 0, speed: 3, brake: false }, runs: true }, add = ([gz, card], more) => cities.add(who, { gz, card }, { keys: KEYS, ...more }).then(c => c.id), days = id => cities.of(id).days;
  /** The pace of a city at speed 3 (22.5 days a second) while fn works. A city tells its days once a second: read at any other moment they are up to a second old, which over nine seconds is more than what is
   *  measured here. So it goes from one report to another, the first after the start and the first after the end, by the clock of the worker
   *  (house with `timed`): on a busy computer a report may arrive much later than it was made. Days that were
   *  already late at the start are not counted: caught up later they would make the city look faster than it is, and this must not say more than the truth (by a day at most). */
  const timed = () => ({ url: new URL(`file://${join(dir, 'orologio.mjs')}`) }), paceWhile = async (id, fn) => { const said = [], { onmessage } = pool, report = () => { const k = said.length; return until(() => said[k]); }; pool.onmessage = (q, m) => { if (q === id && m.t === 'card') said.push([m.at, m.card.days, m.owed]); onmessage(q, m); }; const [t, d, late] = await report(); await fn(); const [u, e] = await report(); pool.onmessage = onmessage; return (e - d - late) / ((u - t) / 1000 * 22.5); };

  /** The best of three trials: when the computer gives the worker no time at all every city slows down, and that is not the neighbour's doing. A server that slows it is slow in all three. */
  const bestOf3 = async (wanted, trial) => { let best = 0; for (let k = 0; k < 3 && !(best > wanted); k++) { if (k) await cities.close(); best = Math.max(best, await trial()); } return best; };
  it('test 12: who sends the heaviest commands leaves the neighbour above 90% of its pace', async () => { expect(await bestOf3(0.9, async () => {
    house({ pool: timed() }); const quiet = await add(plain, RUN), loud = await add(demo); await cities.resume(); await cities.wake(loud); await wait(1500); let going = true, sent = 0, ok = 0, spent = 0; const jobs = Array.from({ length: 200 }, (_, k) => ({ tool: 'z_rl', x0: k % 20, y0: k % 30, x1: k % 20 + 60, y1: k % 30 + 60 }));
    const heavy = [['sites', { tool: 'pp_coal' }], ['batch', { jobs: jobs.slice(0, 20), on_error: 'continue' }], ['map', {}], ['problems', {}], ['preview', { tool: 'raise', points: [[0, 0], [60, 60]], radius: 8 }]], attack = async () => { while (going) { const [name, input] = heavy[sent++ % heavy.length], r = await cities.command(loud, KEY, name, input, WHY); if (r.ok) ok++; if (/troppo lavoro/.test(r.error?.message)) spent++; if (r.error?.wait) await wait(20); } }, hard = () => ok > 5 || (ok > 0 && spent > 0); // he did a lot, or all that his purse of time allows: on a slow computer few of these commands empty it
    const pace = await paceWhile(quiet, async () => { const war = attack(); await wait(9000); await until(hard, 30000); going = false; await war; }); expect(hard()).toBe(true); return pace;
  })).toBeGreaterThan(0.9); }, 200000);
  it('test 14: an import that never ends is stopped, and the cities in play do not notice', async () => { expect(await bestOf3(0.8, async () => {
    house({ pool: timed(), cities: { importer: new URL(`file://${join(dir, 'eterno.mjs')}`), times: { import: 3000 } } }); const id = await add(plain, RUN); await cities.resume(); await wait(1200); let bad, s;
    const pace = await paceWhile(id, async () => { const t = performance.now(); bad = await cities.bring(who, plain[0]).catch(e => e); s = (performance.now() - t) / 1000; }); expect(bad.message).toMatch(/troppo tempo/); expect(s).toBeGreaterThan(2.8); expect(s).toBeLessThan(5); return pace;
  })).toBeGreaterThan(0.8); }, 120000);
  it('the limit of an import is twenty seconds, and a bomb is not opened', async () => { house(); expect(oneJob.toString()).toMatch(/within = 20000/); const t = performance.now(), bad = await cities.bring(who, gzipSync(Buffer.alloc(100 << 20, 32))).catch(e => e); expect(bad.code).toBe('refused'); expect(performance.now() - t).toBeLessThan(8000); });
  it('a file stuffed with what is not a city is refused', async () => { house(); const [thick, fat] = stuffed; for (const f of [thick, fat]) expect(await cities.bring(who, f).catch(e => e.message)).toBe('Il file contiene dati che una città non ha.'); expect((await cities.bring(who, plain[0])).id).toBeTruthy(); });
  it('a worker that no longer answers is started again: the neighbours go on, who did it twice stays closed', async () => {
    house({ pool: { silence: 1000, url: new URL(`file://${join(dir, 'impazzito.mjs')}`) } }); const good = await add(plain, RUN), bad = await add(plain); await cities.resume(); const again = async () => { await cities.wake(bad); pool.send(bad, { t: 'cmd', name: 'blocca' }); await until(() => log.some(t => /motore fermato/.test(t))); await until(() => cities.of(good).state === 'awake'); };
    await again(); expect(log.join()).toContain(bad); await until(() => cities.meta(bad).falls?.length === 1); log.length = 0; await again(); await until(() => cities.meta(bad).quarantine); expect(await cities.wake(bad).catch(e => e.code)).toBe('quarantine'); const d = days(good); await until(() => days(good) > d); expect((await cities.export(bad, who)).gz.equals(plain[0])).toBe(true); await cities.act(bad, 'restore', who, { n: 1 }); await cities.wake(bad); expect(cities.of(bad).state).toBe('awake');
  });
  it('a city nobody looks at falls asleep and is found where it was left', async () => { house({ cities: { times: { idle: 300 }, limits: { tick: 50 } } }); const id = await add(plain); const r = await cities.command(id, KEY, 'advance', { days: 12 }); expect(r).toMatchObject({ ok: true }); expect(r.data.days).toBe(12); await until(() => !pool.has(id)); expect(cities.of(id).state).toBe('asleep'); /* it is asleep, and may be opened again, a moment before its worker has let it go */ const s = await cities.command(id, KEY, 'status', {}); expect(s.data.date.total_days).toBe(12); });
  describe('whoever comes while a city closes', () => {
    let id, gate; const GULF = { of: () => 'g', brief: () => undefined, near: () => false, read() {}, presence() {} }; beforeEach(async () => { gate = null; house({ pool: { size: 2 }, vault: { write: async (f, d) => { await gate?.(); return writeWhole(f, d); } } }); id = await add(plain); await cities.wake(id); });
    const set = percent => cities.command(id, KEY, 'set_tax', { key: 'R', percent }, WHY), tax = async () => (await cities.command(id, KEY, 'finances', {})).data.taxes.R, gather = async () => { cities.gulfs = GULF; pool.beside = () => false; await cities.gather(id); cities.gulfs = null; }, back = () => cities.act(id, 'restore', who, { n: cities.meta(id).current });
    /** A work that arrives when the save is made and the disk is still writing it. */
    const during = async close => { await set(5); const made = new Promise(ok => { gate = () => { gate = null; ok(); return wait(300); }; }), done = close(); await made; const r = await set(11); await done; return r; };
    it.each([['falls asleep', () => cities.sleep(id)], ['moves to another worker', gather], ['goes back to another version', back]])('what is answered while it %s is not lost', async (_, close) => { expect((await during(close)).ok).toBe(true); expect(await tax()).toBe(11); });
    it('in the very moment it falls asleep, finds it as it was left', async () => { await set(11); const done = cities.sleep(id); while (cities.of(id).state === 'awake') await new Promise(setImmediate); expect(pool.has(id)).toBe(true); /* its worker still holds it */ expect(await tax()).toBe(11); await done; expect(pool.has(id)).toBe(true); expect((await set(12)).ok).toBe(true); });
    it('when the disk refuses the save, the city stays where it was and goes on', async () => { await set(5); gate = () => { throw new Error('pieno'); }; expect(await gather().catch(e => e.message)).toBe('pieno'); gate = null; expect((await set(11)).ok).toBe(true); expect(await tax()).toBe(11); });
  });
  describe('a program that hangs up', () => {
    let id, line; beforeEach(async () => { house({ cities: { times: { idle: 300 }, limits: { tick: 50 } } }); id = await add(plain); line = new AbortController(); });
    it('while the city opens, moves nothing', async () => { const r = cities.command(id, KEY, 'advance', { days: 300 }, { signal: line.signal }); line.abort(); expect((await r).error.code).toBe('offline'); await until(() => !pool.has(id)); expect(cities.meta(id).card.days).toBe(0); });
    it('while it waits for an answer, does not keep the city awake', async () => { const p = (await cities.command(id, KEY, 'set_tax', { key: 'R', percent: 9 }, { ...WHY, propose: true })).data.proposal, r = cities.command(id, KEY, 'proposals', { id: p, wait: 55 }, { signal: line.signal }); await until(() => cities.of(id).asked === 1); await wait(100); line.abort(); await until(() => !pool.has(id)); expect((await r).ok).toBe(false); });
  });
  it('a mayor keeps only a few cities awake', async () => { house({ cities: { limits: { awakeEach: 2 } } }); const ids = []; for (let k = 0; k < 3; k++) ids.push(await add(plain)); await cities.wake(ids[0]); await cities.wake(ids[1]); expect(await cities.wake(ids[2]).catch(e => e.code)).toBe('awake_each'); });
  describe('somebody at the door of one city too many', () => {
    let ids, awake; beforeEach(async () => {
      house({ cities: { limits: { awakeEach: 2 } } }); ids = []; for (let k = 0; k < 3; k++) ids.push(await add(plain)); awake = () => [...cities.live.values()].filter(c => c.state === 'awake').map(c => c.id);
      await cities.wake(ids[0]); cities.of(ids[0]).heard -= 5000; await cities.wake(ids[1]);
    });
    it('the one left empty the longest goes to sleep, and there are never more than the limit', async () => { expect(await cities.makeRoom(ids[2])).toBe(true); await cities.wake(ids[2]); expect(awake().sort()).toEqual([ids[1], ids[2]].sort()); });
    it('one with people in it, or that runs by itself, is never the one', async () => { cities.of(ids[0]).lines.add({ ws: { close() {} } }); cities.of(ids[1]).runs = true; expect(await cities.makeRoom(ids[2])).toBe(false); expect(awake().sort()).toEqual([ids[0], ids[1]].sort()); expect(await cities.wake(ids[2]).catch(e => e.code)).toBe('awake_each'); cities.of(ids[0]).lines.clear(); });
  });
});

// What a city keeps when it closes and opens again: it moves to the worker of its gulf with people inside, it falls asleep, its engine falls, an old version is restored. And who has left it, or only looks at it.
import { describe, it, expect, vi, beforeAll, beforeEach, afterAll, afterEach } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { Game } from '../src/core/game.js';
import { DEPT_IDS } from '../src/core/council/departments.js';
import { fresh } from '../src/core/life/politics.js';
import { headlinesOf } from '../src/core/life/film.js';
import { cardOf } from '../server/card.mjs';
import { cleanAlone } from '../server/clock.mjs';
import { City } from '../server/city.mjs';
import { Pool } from '../server/pool.mjs';
import { Cities } from '../server/cities.mjs';
import { Vault } from '../server/vault.mjs';
import { unsqueeze } from '../bin/lib/ws.mjs';
import { town, plain } from './life-town.js';

vi.setConfig({ testTimeout: 60000, hookTimeout: 90000 }); vi.mock('../src/core/life/film.js', async load => ({ ...(await load()), ready: true }));
const wait = ms => new Promise(r => setTimeout(r, ms)), until = async (f, ms = 15000) => { const t = Date.now(); for (;;) { const v = await f(); if (v) return v; if (Date.now() - t > ms) throw new Error(`mai: ${f}`); await wait(10); } };
const ANNA = { id: 'login-anna', name: 'Anna' }, BRUNO = { id: 'login-bruno', name: 'Bruno' }, IVO = { id: 'login-ivo', name: 'Ivo' }, KEY = { id: 'kk1', name: 'programma', role: 'key', key: 'k1' }, WHY = { why: 'prova' };
/** A town two months from the vote, where a member can win: the founder has promised what nobody could do. */
const PLAN = [{ kind: 'tax', key: 'R', op: 'max', value: 8 }, { kind: 'law', key: 'vuoto_rendere', op: 'is', value: 1 }, { kind: 'fund', key: 'health', op: 'min', value: 110 }];
let base; beforeAll(() => { const g = town(), s = g.state; s.sandbox = false; s.funds = 90000; s.settings.autoBudget = true; s.settings.disasters = false; g.runDays(25); s.taxes.R = 14; s.politics = { ...fresh(s), next: s.totalDays + 55, seq: 30, programs: true, still: 40, promises: [1, 2, 3, 4].map(id => ({ id, metric: 'population', op: '>=', value: 1e8, due: s.totalDays + 55, state: 'open' })) }; base = plain(g.save()); });

describe('a city in its worker', () => {
  let dir, cities, pool, id, n = 0, log; beforeAll(() => { dir = mkdtempSync(join(tmpdir(), 'pg-moves-')); }); afterAll(() => rmSync(dir, { recursive: true, force: true }));
  const run = (name, input = {}, more = {}) => cities.command(id, KEY, name, input, { ...WHY, ...more }), ask = async percent => (await run('set_tax', { key: 'R', percent }, { propose: true })).data.proposal, list = async () => (await run('proposals')).data.waiting ?? (await run('proposals')).data;
  const start = () => { log = []; const vault = new Vault({ dir: join(dir, `casa-${n}`), log: t => log.push(t) }); vault.open(); pool = new Pool({ size: 1, log: t => log.push(t) }); cities = new Cities({ vault, pool, unpack: unsqueeze, ceiling: 3, log: t => log.push(t), times: { idle: 300 }, limits: { tick: 50 } }); };
  beforeEach(async () => { n++; start(); id = (await cities.add(ANNA, { gz: gzipSync(JSON.stringify(base)), card: cardOf(Game.load(base)) }, { visibility: 'invitati', members: { [BRUNO.id]: { name: BRUNO.name } }, keys: [{ id: 'k1', name: 'programma', by: ANNA.id, depts: DEPT_IDS, mode: 'agisce', ceiling: 1e6, until: Date.now() + 1e9 }] })).id; }); afterEach(() => cities.close());
  /** What gather does when the city has just joined a gulf that lives elsewhere. */
  const move = async () => { cities.gulfs = { of: () => 'golfo', brief: () => undefined, presence() {}, read() {}, told() {} }; const beside = vi.spyOn(pool, 'beside').mockReturnValue(false); try { await cities.gather(id); } finally { beside.mockRestore(); delete cities.gulfs; } };
  it('that moves keeps what was proposed, with its number, and an answer to it still counts', async () => { const p = await ask(9); await move(); expect(cities.of(id).state).toBe('awake'); expect(JSON.stringify(await list())).toContain(`"id":${p}`); expect((await run('withdraw_proposal', { id: p })).ok).toBe(true); });
  it('never gives the same number to two proposals: after a sleep', async () => { const p = await ask(9); await until(() => cities.of(id).state === 'asleep' && !pool.has(id)); expect(await ask(10)).toBeGreaterThan(p); });
  it('never gives the same number to two proposals: after the engine has fallen', async () => { await run('note', { text: 'uno' }); const p = await ask(9); pool.rooms[0].worker.terminate(); await until(() => log.some(t => /motore fermato/.test(t))); expect(await ask(10)).toBeGreaterThan(p); });
  it('an old version gives nobody the office he had later', async () => { const { current } = await cities.act(id, 'versions', ANNA, { name: 'Ieri' }); await cities.change(id, m => { m.office = { id: BRUNO.id, name: BRUNO.name, until: 9999 }; }); expect(cities.governs(id, BRUNO)).toBe(true); await cities.act(id, 'restore', ANNA, { n: current }); expect(cities.meta(id).office).toBeUndefined(); expect(cities.governs(id, BRUNO)).toBe(false); });
});

describe('a city by itself', () => {
  let c, out, now, META; const make = (more = {}) => { out = []; now = 0; META = { owner: ANNA.id, ownerName: 'Anna', members: { [BRUNO.id]: { name: 'Bruno' } }, seats: { strade: BRUNO.id }, ceilings: {}, keys: [], ceiling: 3, alone: cleanAlone({ mode: 'sempre', speed: 3, brake: false }), ...more }; c = new City({ id: 'c', game: Game.load(structuredClone(base)), meta: structuredClone(META), out: m => out.push(m), clock: () => now }); };
  /** ms: how long a turn lasts; a very short one does a single piece of the day. */
  const go = async (done, ms = 50) => { for (let k = 0; k < 20000 && !done(); k++) { now += 50; await c.turn(ms, now); } expect(done()).toBeTruthy(); }, order = async (actor, name, input) => { let r; c.order({ actor, name, input, reply: q => { r = q; } }); await go(() => r); return r; }; afterEach(() => c.dispose());
  /** The vote is a week away: the end of the month before it has already been. */
  const vote = async (before = () => {}) => { make(); expect((await order({ ...BRUNO, role: 'member' }, 'stand', { plan: PLAN })).ok).toBe(true); const p = () => c.game.state.politics; await go(() => p().next - c.game.state.totalDays <= 8); before(); await go(() => p().past?.length); return p(); };
  it('a member who stands can win', async () => { expect((await vote()).past[0].name).toBe('Bruno'); });
  it('who leaves in the last days is not elected: the town chooses among who is there', async () => { const p = await vote(() => c.setMeta({ ...structuredClone(META), members: {}, seats: {} })); expect(p.past[0].name).not.toBe('Bruno'); expect(p.office?.id).toBeUndefined(); });
  it('that closes half way through the last day of a month ends it, with the picture for the film', async () => {
    make(); await go(() => c.game.state.day === 30); await go(() => c.midday && c.monthEnd, .001); out.length = 0; let gone; c.finish().then(r => { gone = r; }); await go(() => gone); expect(c.midday).toBe(false); expect(out.filter(m => m.t === 'film').length).toBe(1); expect(gone.kept.props.seq).toBe(0);
  });
  it('a pause goes along with the city, for a while', () => { make({ kept: { props: { list: new Map(), ended: new Map(), over: [], seq: 4 }, pauses: [[BRUNO.id, 'Bruno'], [IVO.id, 'Ivo']] } }); expect([...c.time.pauses.keys()]).toEqual([BRUNO.id]); expect(c.props.seq).toBe(4); });
  it('says nothing in the film, which strangers see, of what is on the desk of the mayor', () => {
    make(); for (const [op, more] of [['open', {}], ['default', {}]]) { c.game.emit('matter', { op, id: 3, kind: 'private', urgency: 1, ...more }); c.game.emit('matter', { op, id: 4, kind: 'bridge', title: 'Il ponte vecchio', urgency: 1, ...more }); } const told = c.journal.list.filter(e => /ponte vecchio|riservata/.test(e.text)); expect(told.length).toBe(4); expect(headlinesOf(told)).toEqual([]); expect(headlinesOf([{ kind: 'life', text: 'Il ponte vecchio è stato chiuso' }]).length).toBe(1);
  });
  it('tells a visitor who governs and who is there by name: ids are what people enter with', async () => {
    make({ alone: undefined }); for (const [line, who, role] of [[1, ANNA, 'mayor'], [2, BRUNO, 'member'], [3, IVO, 'visitor']]) { c.join({ line, who, role, tab: `pagina-${line}-aaaa` }); c.hear({ t: 'seen', line }); } c.hear({ t: 'look', line: 1, x: 3, y: 3 }); c.hear({ t: 'clock', line: 2, pause: true }); for (let k = 0; k < 60; k++) { now += 50; await c.turn(50, now); }
    const all = out.filter(m => (m.t === 'to' && m.line === 3) || (m.t === 'cast' && m.group === 'visitors')).map(m => m.text).filter(Boolean).join('\n'); expect(all).toContain('"name":"Anna"'); expect(all).toContain('"name":"Bruno"'); expect(all).not.toContain(ANNA.id); expect(all).not.toContain(BRUNO.id);
  });
});

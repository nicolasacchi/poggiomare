// Political life on a real server: the vote of a city with two people and a program, who may do what after it (docs/VITA.md, 1.6 and 4.8), and a choice of the people refused at every door.
import { describe, it, expect, vi, beforeAll, afterAll } from 'vitest';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { townHall } from '../scripts/lib/town_hall.mjs';
import { remote } from '../bin/lib/client.mjs';
import { Mcp } from '../bin/lib/mcp.mjs';
import { SUBPROTOCOL } from '../src/net/city-protocol.js';
import { fresh } from '../src/core/life/politics.js';
import { town, plain } from './life-town.js';

vi.setConfig({ testTimeout: 60000, hookTimeout: 120000 });
const BIN = fileURLToPath(new URL('../bin/poggiomare.mjs', import.meta.url)), until = async (f, ms = 20000) => { const t = Date.now(); for (;;) { const v = await f(); if (v) return v; if (Date.now() - t > ms) throw new Error(`mai: ${f}`); await new Promise(r => setTimeout(r, 20)); } };
/** A town two months from the vote, where a member can win: the founder has promised what nobody could do. */
const eve = () => { const g = town(), s = g.state; s.sandbox = false; s.funds = 90000; s.settings.autoBudget = true; g.runDays(25); s.taxes.R = 14; s.politics = { ...fresh(s), next: s.totalDays + 55, seq: 30, programs: true, still: 40, promises: [1, 2, 3, 4].map(id => ({ id, metric: 'population', op: '>=', value: 1e8, due: s.totalDays + 55, state: 'open' })) }; return plain(g.save()); };
/** What this town misses: bins, a doctor, lower taxes. A programme about something else would lose to the rivals of the game. */
const PLAN = [{ kind: 'tax', key: 'R', op: 'max', value: 8 }, { kind: 'law', key: 'vuoto_rendere', op: 'is', value: 1 }, { kind: 'fund', key: 'health', op: 'min', value: 110 }];
/** A program with a key: call(name, input) at the door for programs. */
const program = (hall, key) => async (name, input = {}) => { const r = await fetch(`${hall.url}/api/commands/${name}`, { method: 'POST', headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' }, body: JSON.stringify({ why: 'Prova', ...input }) }); return r.json(); };
const cli = (hall, key, args) => new Promise(r => { const k = spawn(process.execPath, [BIN, ...args], { env: { ...process.env, POGGIOMARE_SERVER: hall.url, POGGIOMARE_KEY: key } }); let t = ''; k.stdout.on('data', d => { t += d; }); k.stderr.on('data', d => { t += d; }); k.on('close', code => r({ code, t })); k.stdin.end(); });
const politics = async (hall, call) => (await call('politics')).data;

describe('a member stands and wins', () => {
  let hall, bruno, anna, key, ids; beforeAll(async () => {
    hall = await townHall({ save: eve(), people: ['anna', 'bruno', 'carla'], seats: { strade: 'bruno' } }); ids = { anna: await hall.member('anna'), bruno: await hall.member('bruno'), carla: await hall.member('carla') };
    key = { bruno: await hall.key('bruno', { name: 'Aiuto di Bruno', mode: 'agisce', ceiling: 5000 }), anna: await hall.key('anna', { name: 'Aiuto di Anna', mode: 'agisce', ceiling: 5000 }) }; bruno = program(hall, key.bruno); anna = program(hall, key.anna);
  }); afterAll(() => hall?.close());
  it('a program stands because the founder lets it, with a programme that can be done', async () => { expect((await bruno('stand', { plan: [{ kind: 'tax', key: 'R', op: 'max', value: 99 }] })).ok).toBe(false); expect((await bruno('stand', { plan: PLAN })).ok).toBe(true); const p = await politics(hall, bruno); expect(p.candidates.find(c => c.program)).toMatchObject({ said: { text: 'Aiuto di Bruno' }, you: true }); // a name chosen by somebody is told apart from what the game says
     expect(p.candidates.find(c => c.program).programme[0]).toContain('8%'); expect((await bruno('set_politics', { on: false })).ok).toBe(false); });
  it('the vote comes while nobody looks, and is told to who comes back', async () => { let days = 0; while (days < 90) { const r = await anna('advance', { days: 30 }); expect(r.ok, JSON.stringify(r)).toBe(true); days += 30; } const p = await politics(hall, anna); expect(p.past.length).toBe(1); expect(p.governs).toMatchObject({ said: { text: 'Aiuto di Bruno' }, program: true }); expect(p.bound.map(q => q.by)).toEqual(['elezioni', 'elezioni', 'elezioni']); });
  it('accounts to who won, never what was voted; the founder keeps his city', async () => {
    expect((await bruno('set_tax', { key: 'C', percent: 9 })).ok).toBe(true); const no = await bruno('set_tax', { key: 'R', percent: 12 }); expect(no.ok).toBe(false); expect(no.error.message).toMatch(/hanno deciso le elezioni, fino a/);
    expect((await anna('set_tax', { key: 'C', percent: 11 })).ok).toBe(false); await expect(hall.act('bruno', 'seats', { seats: { piano: ids.bruno } })).rejects.toThrow(); expect((await hall.act('anna', 'seats', { seats: { verde: ids.carla } })).seats.verde).toBe(ids.carla);
  });
  it('the command line and a language model hear the same no', async () => { const r = await cli(hall, key.bruno, ['do', 'set_tax', 'key=R', 'percent=12', '--why', 'Prova']); expect(r.code).not.toBe(0); expect(r.t).toMatch(/hanno deciso le elezioni/); const back = remote({ url: hall.url, key: key.bruno }), q = await back.call('set_tax', { key: 'R', percent: 12, why: 'Prova' }); expect(q.error.message).toMatch(/hanno deciso le elezioni/); expect(typeof Mcp).toBe('function'); });
  it('survives a restart; the founder takes the city back by switching political life off', async () => {
    await hall.restart(); expect((await politics(hall, bruno)).governs.said.text).toBe('Aiuto di Bruno'); const page = await line(hall, 'anna'); expect((await page.order('set_politics', { programs: false })).ok).toBe(true); expect((await politics(hall, anna)).governs.program).toBeUndefined(); expect((await bruno('set_tax', { key: 'C', percent: 10 })).ok).toBe(false); expect((await anna('set_tax', { key: 'R', percent: 12 })).ok).toBe(false);
    expect((await page.order('set_politics', { on: false })).ok).toBe(true); expect((await anna('set_tax', { key: 'R', percent: 12 })).ok).toBe(true); page.close();
  });
});
/** The page of a person: orders on its own line. */
async function line(hall, user) {
  const got = [], ws = new WebSocket(hall.ws, { protocols: [SUBPROTOCOL], headers: hall.as(user) }); let n = 0; ws.onmessage = e => got.push(JSON.parse(e.data)); await new Promise((r, no) => { ws.onopen = r; ws.onerror = no; }); ws.send(JSON.stringify({ t: 'hello', v: 1, city: hall.id, tab: `pagina-${user}` })); await until(() => got.find(m => m.t === 'city'));
  return { order: async (name, input) => { const k = ++n; ws.send(JSON.stringify({ t: 'cmd', n: k, name, input })); return until(() => got.find(m => m.t === 'done' && m.n === k)); }, close: () => ws.close() };
}

describe('a person stands and wins; then he leaves', () => {
  let hall, a, b, id; beforeAll(async () => { hall = await townHall({ save: eve(), people: ['anna', 'bruno'], seats: { strade: 'bruno' } }); id = await hall.member('bruno'); a = await line(hall, 'anna'); b = await line(hall, 'bruno'); }); afterAll(async () => { a?.close(); b?.close(); await hall?.close(); });
  it('row by row', async () => {
    expect((await b.order('stand', { plan: PLAN })).ok).toBe(true); for (const k of [1, 2, 3]) { const r = await a.order('advance', { days: 30 }); expect(r.ok, `${k} ${JSON.stringify(r)}`).toBe(true); }
    expect((await b.order('politics', {})).data.governs.name).toBe('bruno'); // the name is the one of the person, not one he typed
    expect((await b.order('set_tax', { key: 'C', percent: 9 })).ok).toBe(true); expect((await a.order('set_tax', { key: 'C', percent: 8 })).ok).toBe(false); expect((await b.order('make_promise', { metric: 'approval', op: '>=', value: 95 })).ok).toBe(true); expect((await a.order('make_promise', { metric: 'leisure', op: '>=', value: 95 })).ok).toBe(false); expect((await b.order('set_politics', { on: false })).ok).toBe(false); await expect(hall.act('bruno', 'invite')).rejects.toThrow(); expect((await hall.act('anna', 'invite')).code).toBeTruthy(); expect((await hall.act('bruno', 'ceiling', { ceilings: { strade: 500 } })).ceilings).toMatchObject({ strade: 500 });
  });
  it('out of the city, out of the town hall', async () => { await hall.act('anna', 'seats', { forget: id }); expect((await a.order('set_tax', { key: 'C', percent: 8 })).ok).toBe(true); expect((await a.order('set_tax', { key: 'R', percent: 13 })).ok).toBe(false); });
});

// Whoever waits for an answer when the engine of a city falls: a page, a program, a program that waits for a proposal. Nobody is left hanging, nobody is told more than is known, and the page shows the city as it is.
import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { Game } from '../src/core/game.js';
import { DEPT_IDS } from '../src/core/council/departments.js';
import { CityClient } from '../src/net/city-client.js';
import { cardOf } from '../server/card.mjs';
import { Pool } from '../server/pool.mjs';
import { Cities } from '../server/cities.mjs';
import { Vault } from '../server/vault.mjs';
import { startAgents } from '../server/agents.mjs';
import { remote } from '../bin/lib/client.mjs';
import { Mcp } from '../bin/lib/mcp.mjs';
import { unsqueeze } from '../bin/lib/ws.mjs';

vi.setConfig({ testTimeout: 40000, hookTimeout: 60000 });
const wait = ms => new Promise(r => setTimeout(r, ms)), until = async (f, ms = 15000) => { const t = Date.now(); for (;;) { const v = await f(); if (v) return v; if (Date.now() - t > ms) throw new Error(`mai: ${f}`); await wait(10); } };
const soon = (p, ms = 12000) => Promise.race([p, wait(ms).then(() => 'nessuna risposta')]), from = f => JSON.stringify(new URL(f, import.meta.url).href), ANNA = { id: 'anna', name: 'Anna' }, KEY = { id: 'kk1', name: 'programma', role: 'key', key: 'k1' }, WHY = { why: 'prova' };
/** Two ends of a line without a network: `page` is what a browser gives, `server` what bin/lib/ws.mjs gives. */
function pipe() {
  const page = { readyState: 0, send: t => queueMicrotask(() => server.onmessage?.(t)), close: c => end(c) }, end = (code = 1000, why = '') => { if (page.readyState === 3) return; page.readyState = 3; queueMicrotask(() => { server.onclose?.(); page.onclose?.({ code, reason: why }); }); };
  const server = { waiting: 0, deflate: false, send: t => queueMicrotask(() => { if (page.readyState === 1) page.onmessage?.({ data: t }); }), close: end, drop: () => end(1006), ping() {} }; setTimeout(() => { if (page.readyState === 0) { page.readyState = 1; page.onopen?.(); } }, 0); return { page, server };
}

let dir, plain, n = 0, log, pool, cities, id, pages, agents;
beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), 'pg-crash-')); const g = Game.create({ size: 'small', seed: 'prova', era: 'mareggiata' }); g.state.settings.disasters = false; g.state.settings.autoBudget = true; plain = [gzipSync(JSON.stringify(g.save())), cardOf(g)];
  // a worker that falls, or a city that breaks, at the command «cade» or «rompe»; «piano» makes it slow to open
  writeFileSync(join(dir, 'cade.mjs'), `import { parentPort } from 'node:worker_threads'; import { City } from ${from('../server/city.mjs')}; const { hear, order } = City.prototype;
    const bad = (c, name) => { if (name === 'cade') process.exit(3); if (name === 'rompe') { c.ill(new Error('prova')); return true; } return false; };
    City.prototype.hear = function (m) { return m.t === 'cmd' && bad(this, m.name) ? undefined : hear.call(this, m); }; City.prototype.order = function (o) { return bad(this, o.name) ? undefined : order.call(this, o); };
    parentPort.on('message', m => { if (m.t === 'muori') process.exit(4); }); await import(${from('../server/worker.mjs')});`);
}); afterAll(() => rmSync(dir, { recursive: true, force: true }));
beforeEach(async () => {
  log = []; pages = []; agents = null; const vault = new Vault({ dir: join(dir, `casa-${++n}`), log: t => log.push(t) }); vault.open(); pool = new Pool({ size: 1, log: t => log.push(t), url: new URL(`file://${join(dir, 'cade.mjs')}`) }); cities = new Cities({ vault, pool, unpack: unsqueeze, ceiling: 3, log: t => log.push(t), times: { idle: 400 }, limits: { tick: 50 } });
  id = (await cities.add(ANNA, { gz: plain[0], card: plain[1] }, { keys: [{ id: 'k1', name: 'programma', by: 'anna', depts: DEPT_IDS, mode: 'agisce', ceiling: 1e6, until: Date.now() + 1e9 }] })).id;
}); afterEach(async () => { for (const p of pages) p.close(); await agents?.close(); await cities.close(); });

/** The client of the page, on a line of this server; got: every message about the city. */
const page = async () => { const got = [], c = new CityClient({ url: 'ws://prova', city: id, onMessage: m => got.push(m), random: () => 0, WebSocket: function () { const { page: p, server } = pipe(); cities.connect(server, ANNA); return p; } }); pages.push(c); c.got = got; c.open(); await until(() => c.online); return c; };
const fell = () => until(() => log.some(t => /motore fermato/.test(t))), says = r => r.error?.message ?? '';

describe.each([['the whole engine falls', 'cade'], ['an error of the game stops the city', 'rompe']])('when %s', (_, blow) => {
  it('a page is told of each command that it is not known whether it was done, and gets the city as it is', async () => {
    const c = await page(), first = c.got.find(m => m.t === 'city'), tax = c.command('set_tax', { key: 'R', percent: 12 }), look = c.ask('council'), last = c.command(blow); const [a, q, b] = await Promise.all([tax.answer, look, last.answer].map(p => soon(p)));
    for (const r of [a, b]) { expect(r.ok).toBe(false); expect(says(r)).toMatch(r.error.code === 'busy' ? /non è stato fatto/ : /non so se/); } expect(b.error.code).toBe('unsure'); expect(['offline', 'busy']).toContain(q.error.code); expect(c.waiting.size).toBe(0);
    const again = await until(() => c.got.filter(m => m.t === 'city')[1]); expect(again.epoch).not.toBe(first.epoch); expect(again.state.taxes.R).toBe(first.state.taxes.R); expect(c.online).toBe(true); expect(await soon(c.command('set_tax', { key: 'R', percent: 11 }).answer)).toMatchObject({ ok: true }); expect(cities.lines.size).toBe(1);
  });
  it('who was there reads that something may have been lost, and what', async () => { const c = await page(); expect((await soon(c.command('set_tax', { key: 'R', percent: 12 }).answer)).ok).toBe(true); await soon(c.command(blow).answer); await until(() => c.got.some(m => JSON.stringify(m).includes('può essere andato perso, e le proposte')), 6000); expect(c.online).toBe(true); });
  it('a data map on the screen goes on being told', async () => { const c = await page(); c.watch(['crime']); await until(() => c.got.some(m => m.t === 'm')); c.got.length = 0; await soon(c.command(blow).answer); await until(() => c.got.some(m => m.t === 'city')); await until(() => c.got.some(m => m.t === 'm' && m.layer === 'crime' && m.whole), 4000); });
  it('a program that gave a command, and one that waits for a proposal, are answered, and the city can sleep', async () => {
    const run = (name, input = {}, more = {}) => cities.command(id, KEY, name, input, { ...WHY, ...more }), { proposal } = (await run('set_tax', { key: 'R', percent: 9 }, { propose: true })).data, asked = run('proposals', { id: proposal, wait: 55 }); await until(() => cities.of(id).asked === 1); await wait(50);
    const all = await Promise.all([asked, run('set_tax', { key: 'R', percent: 12 }), run(blow)].map(p => soon(p))); for (const r of all) { expect(r.ok).toBe(false); expect(r.error.hint ?? says(r)).toMatch(r.error.code === 'busy' ? /non è stato fatto/ : /Non so se è stato eseguito/); } expect(cities.of(id).asked).toBe(0); await until(() => cities.of(id).state === 'asleep' && !pool.has(id)); expect(pool.waiting.size).toBe(0);
  });
  it('through the door of the programs and through MCP the answer is the same', async () => {
    agents = await startAgents({ cities, port: 0 }); const { key } = await cities.act(id, 'keys', ANNA, { create: { name: 'modello', depts: DEPT_IDS, mode: 'agisce', ceiling: 5000, days: 5 } }), back = remote({ url: `http://127.0.0.1:${agents.port}`, key }), mcp = new Mcp(back); mcp.old = '2025-11-25'; await back.call('status');
    const tell = [back.call('set_tax', { key: 'R', percent: 12, why: 'prova' }), mcp.handle({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'set_tax', arguments: { key: 'C', percent: 12, why: 'prova' } } })]; await until(() => cities.of(id).asked === 2 || [...pool.waiting.values()].length >= 2); cities.command(id, KEY, blow, {}, WHY); const [r, m] = await Promise.all(tell.map(p => soon(p)));
    if (r.ok) return; // done before the blow: also a true answer
    expect(r.error.hint ?? says(r)).toMatch(/Non so se|non è stato fatto/); if (m.result.isError) expect(m.result.content[0].text).toMatch(/Non so se|non è stato fatto/);
  });
});

describe('an engine that falls while the city is opening', () => {
  it('opens it once, and who was waiting enters', async () => {
    const opened = [], { open } = pool; pool.open = (...a) => { opened.push(a[0]); return open.apply(pool, a); }; const c = page(); await until(() => opened.length === 1); pool.rooms[0].post({ t: 'muori' }); const p = await soon(c); expect(p.online).toBe(true); await wait(300); expect(opened.length).toBe(2); expect(cities.of(id).state).toBe('awake'); expect(await soon(p.command('set_tax', { key: 'R', percent: 11 }).answer)).toMatchObject({ ok: true });
  });
});

describe('more messages than a line keeps while its city is closed', () => {
  it('are answered, not lost', async () => {
    const c = await page(), l = [...cities.lines.values()][0]; l.held = true; const all = Array.from({ length: 90 }, () => c.command('set_tax', { key: 'R', percent: 11 }).answer); await wait(50); l.free(); const r = await Promise.all(all.map(p => soon(p))); expect(r.filter(q => q === 'nessuna risposta')).toEqual([]); for (const q of r) expect(q.ok || q.error.code === 'busy').toBe(true); expect(r.some(q => q.ok)).toBe(true);
  });
});

describe('an input as deep as a well', () => {
  const deep = (n, v = 1) => { for (let k = 0; k < n; k++) v = [v]; return v; };
  it('is refused at the door of the programs, as at that of the pages, and leaves nothing behind', async () => {
    agents = await startAgents({ cities, port: 0, log: t => log.push(t) }); const { key } = await cities.act(id, 'keys', ANNA, { create: { name: 'modello', depts: DEPT_IDS, mode: 'agisce', ceiling: 5000, days: 5 } });
    for (const n of [9, 5000, 30000]) { const r = await fetch(`http://127.0.0.1:${agents.port}/api/commands/set_tax`, { method: 'POST', headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' }, body: `{"why":"prova","key":${'['.repeat(n)}${']'.repeat(n)},"percent":9}` }); expect(r.status).toBe(400); expect((await r.json()).error.code).toBe('invalid_input'); } expect(log.filter(t => /^errore/.test(t))).toEqual([]); expect(pool.waiting.size).toBe(0);
  });
  it('that no worker can be sent is forgotten', async () => { await cities.wake(id); const free = pool.waiting.size; await expect(pool.ask(id, { t: 'call', actor: KEY, name: 'note', input: deep(200000) })).rejects.toThrow(); expect(pool.waiting.size).toBe(free); });
});

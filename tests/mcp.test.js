// A language model's way in: the Model Context Protocol on standard input and output, against a real server, for the present revision and for clients that begin with a greeting.
import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from 'vitest';
import { spawn } from 'node:child_process';
import { PassThrough } from 'node:stream';
import { fileURLToPath } from 'node:url';
import { townHall } from '../scripts/lib/town_hall.mjs';
import { remote } from '../bin/lib/client.mjs';
import { serveStdio, Mcp } from '../bin/lib/mcp.mjs';
import { toolsOf, CityApi, GUIDE } from '../src/api/index.js';

vi.setConfig({ testTimeout: 60000, hookTimeout: 90000 });
const NS = 'io.modelcontextprotocol/', META = { [NS + 'protocolVersion']: '2026-07-28', [NS + 'clientInfo']: { name: 'prova', version: '1' }, [NS + 'clientCapabilities']: {} }, BIN = fileURLToPath(new URL('../bin/poggiomare.mjs', import.meta.url));
const reader = stream => { const lines = []; let t = ''; stream.on('data', d => { t += d; let i; while ((i = t.indexOf('\n')) >= 0) { lines.push(JSON.parse(t.slice(0, i))); t = t.slice(i + 1); } }); return lines; };
/** One conversation: ask(method, params) waits for its answer, say sends and goes on. */
const talk = (input, lines, meta) => { let id = 0; const say = m => input.write(JSON.stringify({ jsonrpc: '2.0', ...m }) + '\n'); return { lines, say, ask: async (method, params = {}) => { const k = ++id; say({ id: k, method, params: { ...params, ...(meta ? { _meta: meta } : {}) } }); return vi.waitFor(() => { const r = lines.find(m => m.id === k); if (!r) throw new Error(`${method}: nessuna risposta`); return r; }, { timeout: 30000, interval: 10 }); } }; };
const session = (backend, { meta = META, compact } = {}) => { const input = new PassThrough(), output = new PassThrough(), lines = reader(output), end = serveStdio(backend, { input, output, compact }); return { ...talk(input, lines, meta), close: async () => { input.end(); await end; } }; };
const call = async (s, name, args = {}) => (await s.ask('tools/call', { name, arguments: args })).result, data = r => JSON.parse(r.content[0].text);
let hall, back, key;
beforeAll(async () => { hall = await townHall({ people: ['anna', 'bruno'], seats: { strade: 'bruno' } }); key = await hall.key('anna', { name: 'Modello di Anna', mode: 'agisce', ceiling: 5000 }); back = remote({ url: hall.url, key }); }); afterAll(() => hall?.close());

describe('the program a client starts', () => {
  let k, s, noise; beforeAll(() => { noise = ''; k = spawn(process.execPath, [BIN, 'mcp', '--server', hall.url], { env: { ...process.env, POGGIOMARE_KEY: key } }); k.stderr.on('data', d => { noise += d; }); s = talk(k.stdin, reader(k.stdout), null); }); afterAll(() => { k.kill(); });
  it('greets as older clients want, gives the tools, plays, and leaves when the input ends', async () => {
    const hi = await s.ask('initialize', { protocolVersion: '2025-11-25', capabilities: {}, clientInfo: { name: 'prova', version: '1' } }); expect(hi.result).toMatchObject({ protocolVersion: '2025-11-25', serverInfo: { name: 'poggiomare' }, instructions: expect.stringContaining('why') }); s.say({ method: 'notifications/initialized' });
    const { commands } = await (await fetch(`${hall.url}/api/commands`, { headers: { authorization: `Bearer ${key}` } })).json(), tools = (await s.ask('tools/list')).result.tools; expect(tools.map(t => t.name)).toEqual(commands.map(c => c.name)); expect(tools).toEqual(toolsOf({ commands }));
    expect(tools.find(t => t.name === 'build').inputSchema.properties).toMatchObject({ why: { type: 'string' }, propose: { type: 'boolean' } }); expect((await call(s, 'status')).isError).toBe(false); expect(data(await call(s, 'set_tax', { key: 'C', percent: 9, why: 'Le botteghe soffrono' }))).toBeTruthy();
    const gone = new Promise(r => k.once('close', r)); k.stdin.end(); expect(await gone).toBe(0); expect(noise).toBe('');
  });
});

describe('the present revision', () => {
  let s; beforeEach(() => { s = session(back); }); afterEach(() => s.close());
  it('needs no greeting, only the data of the protocol', async () => {
    expect((await s.ask('server/discover')).result).toMatchObject({ resultType: 'complete', supportedVersions: expect.arrayContaining(['2026-07-28', '2025-11-25']) }); s.say({ id: 'a', method: 'tools/list', params: {} }); s.say({ id: 'b', method: 'tools/list', params: { _meta: { ...META, [NS + 'protocolVersion']: '1999-01-01' } } });
    await vi.waitFor(() => expect(s.lines.filter(m => typeof m.id === 'string').map(m => [m.id, m.error.code]).sort()).toEqual([['a', -32602], ['b', -32022]]));
  });
  it('a refusal is an answer with its remedy, and a proposal says that nothing has happened yet', async () => {
    const { sites } = data(await call(s, 'sites', { tool: 'b_p_garden', limit: 1 })), road = { tool: 'road', x0: sites[0].x0, y0: sites[0].y0, x1: sites[0].x0 + 1, y1: sites[0].y0, why: 'Una via' }, no = await call(s, 'build', road); expect(no.isError).toBe(true); expect(no.content[0].text).toMatch(/not_yours[\s\S]*propose/);
    const p = data(await call(s, 'build', { ...road, propose: true })); expect(p).toMatchObject({ pending: true, status: 'waiting', needs: ['strade'] }); expect(data(await call(s, 'proposals')).proposals.map(q => q.id)).toContain(p.proposal); expect((await call(s, 'withdraw_proposal', { id: p.proposal, why: 'Ho cambiato idea' })).isError).toBe(false);
    const nude = await call(s, 'set_tax', { key: 'C', percent: 9.5 }); expect(nude.isError).toBe(true); expect(nude.content[0].text).toContain('why');
  });
  it('reads the resources, and hears that the city has changed', async () => {
    const list = (await s.ask('resources/list')).result.resources.map(r => r.uri), read = await Promise.all(list.map(uri => s.ask('resources/read', { uri }))); expect(list).toHaveLength(5); expect(read[0].result.contents[0].text).toBe(GUIDE); for (const r of read) expect(r.result.contents[0].text.length).toBeGreaterThan(50);
    s.say({ id: 'segui', method: 'subscriptions/listen', params: { _meta: META, notifications: { resourceSubscriptions: ['poggiomare://stato', 'constructor'] } } }); await vi.waitFor(() => expect(s.lines.find(m => m.method === 'notifications/subscriptions/acknowledged').params.notifications).toEqual({ resourceSubscriptions: ['poggiomare://stato'] }));
    await vi.waitFor(async () => { await back.call('note', { text: 'Buongiorno' }); expect(s.lines.some(m => m.method === 'notifications/resources/updated' && m.params.uri === 'poggiomare://stato')).toBe(true); }, { timeout: 20000, interval: 300 });
  });
  it('a line that is not JSON does not stop it, and a tool that does not exist is said', async () => { const t = session(back); t.say('no'); expect((await t.ask('tools/call', { name: 'volare', arguments: {} })).error.code).toBe(-32602); expect((await t.ask('ballare')).error.code).toBe(-32601); await t.close(); expect(t.lines.some(m => m.error?.code === -32600)).toBe(true); });
  it('whoever cancels stops the days and hears no more of it', async () => {
    // Who looks has a key of his own: every key has its own purse of time on the server, and asking every moment with the one that moves the days would empty it.
    const eye = remote({ url: hall.url, key: await hall.key('anna', { name: 'Chi guarda', mode: 'guarda' }) }), day = async () => { for (;;) { const r = await eye.call('status'); if (r.ok) return r.data.date.total_days; expect(r.error.code).toBe('busy'); await new Promise(ok => setTimeout(ok, r.error.wait)); } }, start = await day(); s.say({ id: 'lungo', method: 'tools/call', params: { _meta: META, name: 'advance', arguments: { days: 720 } } });
    const seen = await vi.waitFor(async () => { const d = await day(); expect(d).toBeGreaterThan(start); return d; }, { interval: 20, timeout: 60000 }); s.say({ method: 'notifications/cancelled', params: { requestId: 'lungo' } });
    // The word travels, and a day that has begun comes to its end. As long as those days go on the server takes no others: when it takes one more, they are over. Left alone they would go on for more than a hundred.
    const more = await vi.waitFor(async () => { const r = await back.call('advance', { days: 1 }); expect(r.error).toBeUndefined(); return r.data.days; }, { interval: 20, timeout: 60000 }), end = await day(); await new Promise(r => setTimeout(r, 300)); expect(await day()).toBe(end); expect(end - more - seen).toBeLessThan(60); expect(s.lines.some(m => m.id === 'lungo')).toBe(false);
  }, 180000);
});

describe('few tools, for models with a short memory', () => {
  let s; beforeEach(() => { s = session(back, { compact: true }); }); afterEach(() => s.close());
  it('ten tools name all the commands, and the door opens the others', async () => {
    const { tools } = (await s.ask('tools/list')).result, text = JSON.stringify(tools); expect(tools).toHaveLength(10); expect(text.length).toBeLessThan(9200); for (const c of await back.commands()) expect(tools.some(t => t.name === c.name) || tools.at(-1).description.includes(`${c.name}(`), c.name).toBe(true);
    expect((await call(s, 'command', { name: 'set_tax', input: { key: 'C', percent: 8.5, why: 'Aiuto alle botteghe' } })).isError).toBe(false); expect((await call(s, 'command', { name: 'set_tax', why: 'Fuori dai campi', input: '{"key":"C","percent":9}' })).isError).toBe(false); const no = await call(s, 'command', { name: 'volare' }); expect(no.isError).toBe(true); expect(no.content[0].text).toContain('help');
  });
});

describe('a server that comes and goes', () => {
  let s, wrong; beforeEach(() => { s = session(remote({ url: 'http://127.0.0.1:9', key })); wrong = session(remote({ url: hall.url, key: `pgm_${'x'.repeat(22)}` })); }); afterEach(() => Promise.all([s.close(), wrong.close()]));
  it('the model reads what is missing', async () => { const r = await call(s, 'status'); expect(r.isError).toBe(true); expect(r.content[0].text).toMatch(/offline[\s\S]*--agents/); expect((await s.ask('tools/list')).error.code).toBe(-32603); const w = await call(wrong, 'status'); expect(w.content[0].text).toMatch(/unauthorized[\s\S]*altra chiave/); });
  it('goes on with the same connection when the server restarts', async () => { const t = session(back); expect((await call(t, 'status')).isError).toBe(false); await hall.restart(); expect((await call(t, 'status')).isError).toBe(false); await t.close(); });
});

describe('the protocol without a city', () => {
  let mcp, sent; beforeEach(() => { sent = []; mcp = new Mcp({ commands: async () => CityApi.describe(), call: async (n, i) => ({ ok: true, command: n, data: i }), onEvent: () => () => {} }); });
  it('follows only what exists, once', async () => { const wait = mcp.handle({ jsonrpc: '2.0', id: 1, method: 'subscriptions/listen', params: { _meta: META, notifications: { resourceSubscriptions: ['constructor', '__proto__', 5, 'poggiomare://stato', 'poggiomare://stato'] } } }, { send: q => sent.push(q) }); mcp.close(); await wait; expect(sent[0].params.notifications).toEqual({ resourceSubscriptions: ['poggiomare://stato'] }); });
});

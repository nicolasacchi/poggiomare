// The command line as a stranger meets it: names without «do», help and guide without a server, the small MCP list.
import { describe, it, expect, beforeAll, vi } from 'vitest';
import { execFile } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

vi.setConfig({ testTimeout: 60000, hookTimeout: 90000 });
const BIN = fileURLToPath(new URL('../bin/poggiomare.mjs', import.meta.url)); let dir, city, run;
beforeAll(async () => { dir = mkdtempSync(join(tmpdir(), 'pg-cli-')); city = join(dir, 'c.json'); run = (args, input = '') => new Promise(r => { const k = execFile(process.execPath, [BIN, ...args], { env: { ...process.env, XDG_RUNTIME_DIR: dir } }, (e, out, err) => r({ code: e ? e.code : 0, out, err })); k.stdin.end(input); }); await run(['do', 'new_game', 'size=small', 'seed=prova', '--city', city]); return () => rmSync(dir, { recursive: true, force: true }); });
describe('riga di comando', () => {
  it('ogni comando vale anche da solo, senza «do»', async () => { const r = await run(['finances', '--city', city, '--json']); expect(r.code).toBe(0); expect(JSON.parse(r.out)).toMatchObject({ ok: true, command: 'finances' }); });
  it('guida, aiuto e catalogo rispondono senza server e senza città', async () => { const all = await Promise.all([['guide'], ['help', 'who'], ['catalog', 'topic=scenarios']].map(a => run(a))); for (const r of all) { expect(r.code, r.err).toBe(0); expect(r.out.length).toBeGreaterThan(80); } });
  it('MCP con pochi strumenti', async () => { const line = (id, method, params) => JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n', r = await run(['mcp', '--compact', '--city', city], line(1, 'initialize', { protocolVersion: '2025-11-25', capabilities: {}, clientInfo: { name: 'prova', version: '1' } }) + line(2, 'tools/list', {})); const list = r.out.trim().split('\n').map(t => JSON.parse(t)).find(m => m.id === 2); expect(list.result.tools).toHaveLength(10); });
});

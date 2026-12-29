import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { spawnSync, spawn } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Disk } from '../server/disk.mjs';
import { SUBPROTOCOL } from '../src/net/city-protocol.js';
import { Board } from '../server/challenge.mjs';
import { townHall } from '../scripts/lib/town_hall.mjs';
import { remote } from '../bin/lib/client.mjs';
import { playersOf, runChallenge, tableOf } from '../scripts/challenge_run.mjs';
import { VERSION, challengeOf, codeOf, readCode } from '../src/core/life/challenge.js';

const NOW = new Date().toISOString().slice(0, 7), run = (t, args) => new Promise(done => { const p = spawn(process.execPath, ['bin/poggiomare.mjs', ...args], { env: { ...process.env, ...t } }); let out = '', err = ''; p.stdout.on('data', d => { out += d; }); p.stderr.on('data', d => { err += d; }); p.on('close', code => done({ code, out, err })); });

describe('a challenge on a real server', () => {
  let t, key, back; beforeAll(async () => { t = await townHall({ city: { challenge: NOW, late: true, attempt: 99, politics: true, sandbox: true, seed: 'mio' } }); key = await t.key('anna', { name: 'prova', mode: 'agisce', ceiling: 1e6, model: 'Regole 1' }); back = remote({ url: t.url, key }); }, 60000); afterAll(() => t?.close());
  it('month, attempt and lateness are said by the server', async () => { const { data: d } = await back.call('challenge', {}); expect(d).toMatchObject({ playing: true, month: NOW, attempt: 1, title: challengeOf(NOW).title }); expect(d.late).toBeUndefined(); });
  it('no vote, no free money, and no way to ask for a disaster', async () => { const p = await back.call('politics', {}), s = await back.call('status', {}); expect(p.data?.on ?? false).toBe(false); expect(s.data.sandbox ?? false).toBe(false); expect((await back.call('set_option', { option: 'disasters', value: false, why: 'prova' })).ok).toBe(false); });
  it('no older version of it', async () => { await expect(t.act('anna', 'keep', { name: 'prima' })).rejects.toThrow(/sfida|:/); });
  it('GET /api/challenge tells the month and the board, and refuses a month to come', async () => {
    const get = async q => { const r = await fetch(`${t.url}/api/challenge${q}`, { headers: { authorization: `Bearer ${key}` } }); return { s: r.status, b: await r.json() }; }, a = await get(''), old = await get('?month=2026-12');
    expect(a).toMatchObject({ s: 200, b: { ok: true, month: NOW, version: VERSION, list: [] } }); expect(a.b.challenge.goal.length).toBeGreaterThan(5); expect(old.s).toBe(200); for (const q of ['?month=2098-01', '?month=x', '?month=1999-01']) expect((await get(q)).s).toBe(400); expect((await fetch(`${t.url}/api/challenge`)).status).toBe(401);
  });
  it('the command line shows it, and says what a month looks like', async () => { const env = { POGGIOMARE_SERVER: t.url, POGGIOMARE_KEY: key }, a = await run(env, ['challenge']), j = await run(env, ['challenge', '--json']), x = await run(env, ['challenge', 'gennaio']); expect(a.code).toBe(0); expect(a.out).toContain(challengeOf(NOW).title); expect(a.out).toContain('Questa città gioca'); expect(JSON.parse(j.out).city.playing).toBe(true); expect(x.code).toBe(2); });
}, 90000);

/** The page of a person, that gives orders on its own line. */
async function line(hall, user) {
  const got = [], ws = new WebSocket(hall.ws, { protocols: [SUBPROTOCOL], headers: hall.as(user) }), until = async f => { for (let k = 0; k < 1500; k++) { const v = got.find(f); if (v) return v; await new Promise(r => setTimeout(r, 20)); } throw new Error('mai'); }; let n = 0; ws.onmessage = e => got.push(JSON.parse(e.data)); await new Promise((r, no) => { ws.onopen = r; ws.onerror = no; }); ws.send(JSON.stringify({ t: 'hello', v: 1, city: hall.id, tab: `pagina-${user}` })); await until(m => m.t === 'city');
  return { order: (name, input) => { const k = ++n; ws.send(JSON.stringify({ t: 'cmd', n: k, name, input })); return until(m => m.t === 'done' && m.n === k); }, close: () => ws.close() };
}
describe('a person and a program in the same city', () => {
  let t, back, key; const months = async n => { for (let k = 0; k < n; k++) { const r = await back.call('advance', { days: 360, why: 'passa il tempo' }); if (!r.ok) throw new Error(r.error.message); if (r.data.days_left && (await back.call('challenge', {})).data.done) break; } };
  beforeAll(async () => { t = await townHall({ city: { challenge: '2026-12' } }); const p = await line(t, 'anna'); await p.order('set_tax', { key: 'R', percent: 8 }); p.close(); key = await t.key('anna', { name: 'prova', mode: 'agisce', ceiling: 1e6, model: 'Regole 1' }); back = remote({ url: t.url, key }); await back.call('set_tax', { key: 'C', percent: 8, why: 'prova' }); for (let k = 0; k < 60 && !(await back.call('challenge', {})).data.done; k++) await months(1); }, 200000); afterAll(() => t?.close());
  it('the board says both, with the model that the owner has declared', async () => { const d = (await back.call('challenge', {})).data, r = await (await fetch(`${t.url}/api/challenge?month=2026-12`, { headers: { authorization: `Bearer ${key}` } })).json(); expect(d.done).toBeTruthy(); expect(r.list).toHaveLength(1); expect(r.list[0]).toMatchObject({ who: 'mixed', score: d.done.score }); expect(JSON.stringify(r.list[0])).toContain('Regole 1'); });
  it('a copy brought back is an ordinary city, and does not go on the board again', async () => { const { id } = await t.import('anna', await t.export()); expect(id).not.toBe(t.id); const r = await (await fetch(`${t.url}/api/challenge?month=2026-12`, { headers: { authorization: `Bearer ${key}` } })).json(); expect(r.list).toHaveLength(1); });
});

describe('the board', () => {
  let dir, open; const row = (n, more = {}) => ({ month: '2027-01', version: VERSION, city: `c${n}`, owner: 'io', score: 100 * n, won: n > 2, days: 900, who: 'people', name: 'Anna', attempt: 1, ...more });
  beforeEach(() => { dir = mkdtempSync(join(tmpdir(), 'pg-tabella-')); open = () => { const disk = new Disk({ dir, log() {} }); disk.open(v => v); return { disk, board: new Board({ disk, now: () => 5 }).open() }; }; }); afterEach(() => rmSync(dir, { recursive: true, force: true }));
  it('best first, mine marked, nobody else named by id', () => { const { board, disk } = open(); board.add(row(1)); board.add(row(3, { owner: 'altri', name: 'Bruno' })); const l = board.list({ month: '2027-01', version: VERSION, me: 'io' }); expect(l.map(r => [r.score, !!r.mine])).toEqual([[300, false], [100, true]]); expect(JSON.stringify(l)).not.toContain('altri'); disk.unlock(); });
  it('a crash in the middle of a write leaves the last good one', async () => { const a = open(); a.board.add(row(1)); await a.board.tail; a.board.add(row(2)); await a.board.tail; a.disk.unlock(); const f = a.disk.path('sfide.json'), t = readFileSync(f); writeFileSync(f, t.subarray(0, t.length >> 1)); const b = open(); expect(Array.isArray(b.board.rows)).toBe(true); b.board.add(row(3)); await b.board.tail; b.disk.unlock(); const c = open(); expect(c.board.rows.map(r => r.city)).toContain('c3'); c.disk.unlock(); });
});

describe('several programs on the same challenge', () => {
  let dir, players; beforeAll(() => { dir = mkdtempSync(join(tmpdir(), 'pg-gara-')); writeFileSync(join(dir, 'g.mjs'), "import { remote } from '" + new URL('../bin/lib/client.mjs', import.meta.url).href + "'; const b = remote({ url: process.env.POGGIOMARE_SERVER, key: process.env.POGGIOMARE_KEY }); if (process.env.POGGIOMARE_PASS) process.exit(9); if (process.argv[2] === 'tasse') await b.call('set_tax', { key: 'R', percent: 16, why: 'prova' }); await b.call('nessuno', {}); await b.call('advance', { days: 30, why: 'prova' });"); players = [{ name: 'Uno', command: `node ${join(dir, 'g.mjs')}`, model: 'finto 1' }, { name: 'Due', command: `node ${join(dir, 'g.mjs')} tasse` }]; }); afterAll(() => rmSync(dir, { recursive: true, force: true }));
  it('the same city for each, counted commands, a code for each result', async () => {
    const { month, rows } = await runChallenge({ players, month: '2026-12' }); expect(month).toBe('2026-12'); expect(rows.map(r => r.name)).toEqual(['Uno', 'Due']); for (const r of rows) expect(r).toMatchObject({ exit: 0, finished: true, stopped: false }); expect(rows.map(r => r.refused)).toEqual([1, 1]); expect(rows[1].commands).toBe(rows[0].commands + 1); expect(readCode(rows[0].code)).toMatchObject({ month, who: 'programs', model: 'finto 1', score: rows[0].score }); expect(rows[0].score).not.toBe(rows[1].score); expect(tableOf(rows).split('\n')).toHaveLength(3);
  }, 400000);
  it.each([['', /JSON/], ['[]', /giocatori/], ['[{"name":"a"}]', /command/], ['[{"name":"a","command":"x"},{"name":"a","command":"y"}]', /diversi/]])('the list %s is refused', (t, why) => { expect(() => playersOf(t)).toThrow(why); });
  it('several attempts are one line, with the middle one', () => { const t = tableOf([1, 2, 3].map(n => ({ name: 'A', attempt: n, score: n * 100, won: false, finished: true, days: 360, commands: 1, refused: 0, seconds: 61 }))); expect(t).toMatch(/Mediana/); expect(t).toMatch(/A\s+300\s+200/); });
  it('it explains itself', () => { const r = spawnSync(process.execPath, ['scripts/challenge_run.mjs'], { encoding: 'utf8' }); expect(r.status).toBe(2); expect(r.stderr).toMatch(/Uso/); });
});

// The command line as a stranger meets it, against a real server: what it says, how it ends, and that a key is never written where others can read it.
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdtempSync, rmSync, writeFileSync, chmodSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { townHall } from '../scripts/lib/town_hall.mjs';
import { whereTo, windowOf } from '../bin/lib/client.mjs';
import { listed } from '../server/commands.mjs';
import { GUIDE } from '../src/api/index.js';

vi.setConfig({ testTimeout: 60000, hookTimeout: 90000 });
const BIN = fileURLToPath(new URL('../bin/poggiomare.mjs', import.meta.url)), FAKE = `pgm_${'x'.repeat(22)}`, bare = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('POGGIOMARE')));
let dir, hall, keys, file, free, fake;
/** as: the name of a key; without it the program knows nothing. */
const run = (args, { as, stdin = '', env = {} } = {}) => new Promise(r => { const k = spawn(process.execPath, [BIN, ...args], { env: { ...bare, ...(as ? { POGGIOMARE_SERVER: hall.url, POGGIOMARE_KEY: keys[as] } : {}), ...env } }); let out = '', err = ''; k.stdout.on('data', d => { out += d; }); k.stderr.on('data', d => { err += d; }); k.on('close', code => r({ code, out, err, get json() { return JSON.parse(out); } })); k.stdin.on('error', () => {}); k.stdin.end(stdin); });
beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), 'pg-riga-')); hall = await townHall({ people: ['anna', 'bruno'], seats: { strade: 'bruno' } });
  keys = { anna: await hall.key('anna', { name: 'Consigliere di Anna', mode: 'agisce', ceiling: 5000 }), bruno: await hall.key('bruno', { name: 'Consigliere di Bruno', mode: 'agisce', ceiling: 5000 }), curioso: await hall.key('bruno', { name: 'Curioso di Bruno', mode: 'guarda' }) };
  free = (await (await fetch(`${hall.url}/api/commands/sites`, { method: 'POST', headers: { authorization: `Bearer ${keys.anna}`, 'content-type': 'application/json' }, body: '{"tool":"b_p_garden","limit":5}' })).json()).data.sites;
  file = join(dir, 'chiave.txt'); writeFileSync(file, `${keys.anna}\n`, { mode: 0o600 });
  fake = createServer((q, r) => { r.writeHead(302, { location: 'https://accesso.example.org/' }); r.end(); }); await new Promise(r => fake.listen(0, '127.0.0.1', r));
});
afterAll(async () => { await hall?.close(); fake?.close(); rmSync(dir, { recursive: true, force: true }); });

describe('without a server', () => {
  it('the guide, the help and the list of commands answer', async () => {
    const [guide, help, list, card, none] = await Promise.all([['guide'], ['--help'], ['commands'], ['help', 'who'], []].map(a => run(a))); expect(guide.out.trim()).toBe(GUIDE.trim()); expect(help.out).toContain('--key-file'); expect(list.out).toContain('set_tax'); expect(card.out).toContain('who - '); expect([guide, help, list, card, none].map(r => r.code)).toEqual([0, 0, 0, 0, 2]);
  });
  it('says what is missing, and how to have it', async () => {
    const [nothing, noKey, odd, nobody, login, serve] = await Promise.all([run(['status']), run(['status', '--server', 'http://127.0.0.1:9']), run(['status', '--server', 'http://127.0.0.1:9'], { env: { POGGIOMARE_KEY: 'ciao' } }), run(['status', '--server', 'http://127.0.0.1:9'], { env: { POGGIOMARE_KEY: FAKE } }), run(['status', '--server', `http://127.0.0.1:${fake.address().port}`], { env: { POGGIOMARE_KEY: FAKE } }), run(['serve'])]);
    expect([nothing, noKey, odd, nobody, login, serve].map(r => r.code)).toEqual([2, 2, 2, 3, 3, 2]); expect(nothing.err).toContain('--server'); expect(noKey.err).toContain('--key-file'); expect(odd.err).toContain('pgm_'); expect(nobody.err).toContain('--agents 8081'); expect(login.err).toMatch(/pagina di accesso.*SSH/); expect(serve.err).toContain('npm start');
  });
  it('a key on the command line is refused, and never repeated', async () => { for (const o of ['--key', '--token']) { const r = await run(['status', '--server', 'http://127.0.0.1:9', o, FAKE]); expect(r.code).toBe(2); expect(r.err).toContain('POGGIOMARE_KEY'); expect(r.err + r.out).not.toContain(FAKE); } });
});

describe('where and with which key', () => {
  it('options win over the environment, and the old names go on working', () => { const env = { POGGIOMARE_URL: 'http://127.0.0.1:1/', POGGIOMARE_TOKEN: FAKE }; expect(whereTo({}, env)).toEqual({ url: 'http://127.0.0.1:1', key: FAKE }); expect(whereTo({ server: 'http://127.0.0.1:2' }, { ...env, POGGIOMARE_SERVER: 'http://127.0.0.1:3' }).url).toBe('http://127.0.0.1:2'); expect(whereTo({ 'key-file': file }, env).key).toBe(keys.anna); });
  it('an address that carries a password, or is not one, is refused', () => { for (const server of ['ftp://a', 'ciao', 'http://a:b@127.0.0.1:1']) expect(() => whereTo({ server }, { POGGIOMARE_KEY: FAKE }), server).toThrow(/--server/); });
  it.skipIf(process.platform === 'win32')('warns when others can read the file', async () => { const open = join(dir, 'aperta.txt'); writeFileSync(open, keys.anna); chmodSync(open, 0o644); const r = await run(['status', '--key-file', open], { env: { POGGIOMARE_SERVER: hall.url } }), shut = await run(['status', '--server', hall.url, '--key-file', file]); expect(r.code).toBe(0); expect(r.err).toContain('chmod 600'); expect(shut).toMatchObject({ code: 0, err: '' }); });
  it('the window stays inside the land and holds the centre', () => { const land = { x0: -40, y0: 0, x1: 215, y1: 100 }; expect(windowOf({ land, centre: { x: 60, y: 50 } })).toEqual({ x0: -4, y0: 0, x1: 123, y1: 100 }); expect(windowOf({ land, centre: { x: 60, y: 50 } }, { x: 215, y: 5 })).toEqual({ x0: 88, y0: 0, x1: 215, y1: 100 }); });
});

describe('a councillor from the command line', () => {
  it('starts from its own departments', async () => {
    const [words, anna, bruno, list] = await Promise.all([run(['status'], { as: 'bruno' }), run(['status', '--json'], { as: 'anna' }), run(['status', '--json'], { as: 'bruno' }), run(['commands', '--json'], { as: 'anna' })]);
    expect(words.out).toContain('Trasporti'); expect(bruno.json.data).toMatchObject({ key: { mode: 'agisce' }, permissions: { left_this_month: 5000 } }); expect(JSON.stringify(bruno.json).length / 4).toBeLessThan(1500); expect(JSON.stringify(anna.json).length / 4).toBeLessThan(1500); expect(list.json.map(c => c.name)).toEqual(listed().map(c => c.name));
  });
  it('every ending has its own number', async () => {
    const at = { x0: free[0].x0, y0: free[0].y0 }, road = ['build', 'tool=road', `x0=${at.x0}`, `y0=${at.y0}`, `x1=${at.x0 + 1}`, `y1=${at.y0}`, '--why', 'Per la prova'];
    const [typo, unknown, look, yours, wide, impossible, none] = await Promise.all([run(['buidl'], { as: 'anna' }), run(['build', 'tool=raod', 'x0=1', 'y0=1', '--why', 'x'], { as: 'anna' }), run(['set_funding', 'department=transport', 'percent=90'], { as: 'curioso' }), run(road, { as: 'anna' }), run(['build', '{"tool":"level","x0":0,"y0":0,"x1":95,"y1":95}', '--why', 'x', '--json'], { as: 'anna' }), run(['building', 'id=999999'], { as: 'anna' }), run(['status'], { as: 'anna', env: { POGGIOMARE_KEY: FAKE } })]);
    expect(typo.err).toContain('build'); expect([typo.code, unknown.code, look.code, yours.code, impossible.code, none.code]).toEqual([2, 2, 8, 7, 1, 3]); expect(yours.err).toMatch(/--propose/); expect(none.err).toContain('non vale'); expect(wide.json.error.code).toBe('too_big'); expect(wide.code).toBe(10);
  });
  it('asks the department that decides, which answers; whoever comes late reads that it changed', async () => {
    const at = free[1], ask = await run(['build', '--json', '--propose', '--why', 'Una strada per il parco', 'tool=road', `x0=${at.x0}`, `y0=${at.y0}`, `x1=${at.x0 + 1}`, `y1=${at.y0}`], { as: 'anna' }); expect(ask.code).toBe(4); expect(ask.json).toMatchObject({ pending: true, data: { status: 'waiting', needs: ['strade'] } }); const id = ask.json.data.proposal;
    const seen = await run(['proposals', '--json'], { as: 'bruno' }), row = seen.json.data.proposals.find(p => p.id === id); expect(row).toMatchObject({ can_answer: true, needs: ['strade'] }); expect(JSON.stringify(row.said)).toContain('Una strada per il parco'); expect((await run(['proposals'], { as: 'bruno' })).out).toContain('Una strada per il parco');
    const late = await run(['answer_proposal', `id=${id}`, `rev=${row.rev + 7}`, 'yes=true', '--why', 'Va bene'], { as: 'bruno' }); expect(late.code).toBe(9); const yes = await run(['answer_proposal', `id=${id}`, `rev=${row.rev}`, 'yes=true', '--why', 'Va bene'], { as: 'bruno' }); expect(yes, yes.err).toMatchObject({ code: 0 }); expect((await run(['proposals', `id=${id}`, '--json'], { as: 'anna' })).out).toContain('done');
  });
  it('works in a row, and its own steps can be undone', async () => {
    const at = free[2], work = `build {"tool":"b_p_garden","x0":${at.x0},"y0":${at.y0},"why":"L'ombra che manca"}`, r = await run(['repl', '--json'], { as: 'anna', stdin: `# prova\n${work}\nstatus\nvolare\nundo --why 'Era una prova'\n` }), lines = r.out.trim().split('\n').map(l => JSON.parse(l)); expect(lines.map(l => [l.command, l.ok])).toEqual([['build', true], ['status', true], ['volare', false], ['undo', true]]); expect(r.code).toBe(0);
  });
  it('reads a list of works from a file or from standard input, and says when it is only half done', async () => {
    const at = free[3], jobs = JSON.stringify([{ tool: 'b_p_garden', x0: at.x0, y0: at.y0 }, { tool: 'b_p_garden', x0: at.x0, y0: at.y0 }]), list = join(dir, 'lavori.json'); writeFileSync(list, jobs);
    const dry = await run(['batch', list, '--dry-run', '--json', '--why', 'Prova'], { as: 'anna' }), real = await run(['batch', '-', '--on-error', 'continue', '--json', '--why', 'Un giardino'], { as: 'anna', stdin: jobs }); expect(dry.json.data).toMatchObject({ would_do: 1, of: 2 }); expect(real.json.data).toMatchObject({ done: 1, of: 2 }); expect(real.code).toBe(1); expect((await run(['batch', '-', '--json'], { as: 'anna', stdin: '[' })).json.error.code).toBe('invalid_input');
  });
  it('takes a list of works written there, and a plain word where a field may be of more than one kind', async () => {
    const at = free[4] ?? free[0], [list, trade, glued] = await Promise.all([run(['batch', JSON.stringify([{ tool: 'b_p_garden', x0: at.x0, y0: at.y0 }]), '--dry-run', '--json', '--why', 'Prova'], { as: 'anna' }), run(['set_district_rule', 'district=1', 'rule=trade', 'value=motori', '--why', 'Prova', '--json'], { as: 'anna' }), run(['help create_line'], { as: 'anna' })]);
    expect(list.json.data).toMatchObject({ dry_run: true, of: 1 }); expect(trade.json.error.message).not.toMatch(/JSON/); expect(glued.code).toBe(2); expect(glued.err).toContain('separati');
  });
  it('an option reaches the command that has it, and stops the one that has not', async () => {
    const [dry, deaf, days] = await Promise.all([run(['suggest_districts', '--dry-run', '--json'], { as: 'anna' }), run(['set_tax', 'key=R', 'percent=12', '--dry-run', '--why', 'Prova', '--json'], { as: 'anna' }), run(['advance', '5', '--dry-run'], { as: 'anna' })]);
    expect(dry.json.data).toMatchObject({ dry_run: true }); expect([deaf.code, days.code]).toEqual([2, 2]); expect(deaf.json.error.message).toMatch(/--dry-run.*non ho fatto nulla/); const now = await run(['finances', '--json'], { as: 'anna' }); expect(JSON.stringify(now.json.data)).not.toContain('"R":12');
  });
  it('draws the map, moves the days when nobody is there, and follows the logbook', async () => {
    const [map, live] = [await run(['map', '5', '20', '30', '40', '--layers', 'base,power'], { as: 'anna' }), run(['watch', '--count', '1', '--json'], { as: 'curioso' })]; expect(map.out).toContain('strada'); await vi.waitFor(async () => { await run(['note', 'text=Buongiorno a tutti'], { as: 'anna' }); expect(await Promise.race([live, new Promise(r => setTimeout(r, 50))])).toBeTruthy(); }, { timeout: 20000, interval: 200 });
    expect((await live).json).toMatchObject({ said: { by: 'Consigliere di Anna', text: 'Buongiorno a tutti' } }); const a = await run(['advance', '10', '--json'], { as: 'anna' }); expect(a.json.data.days).toBe(10); expect(a.code).toBe(0);
  });
});

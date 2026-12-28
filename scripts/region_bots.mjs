// Mayors without a window on a real server: their towns live there, trade, give, talk and lose the line; the server is killed several times; at the end every account is checked on the disk.
// node scripts/region_bots.mjs [--mayors 8] [--seconds 60] [--kills 4]
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, readFileSync, writeFileSync, mkdirSync, statSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { ledgerBalance, WORKS } from '../src/net/protocol.js';
import { Mayor, as, town, wait, until } from '../tests/gulf-fixture.js';

const { values: o } = parseArgs({ options: { mayors: { type: 'string', default: '8' }, seconds: { type: 'string', default: '60' }, kills: { type: 'string', default: '4' } } }), N = Math.max(2, Math.min(36, +o.mayors || 8)), LASTS = (+o.seconds || 60) * 1000, KILLS = Math.max(0, +o.kills || 0);
const pick = a => a[Math.floor(Math.random() * a.length)], root = mkdtempSync(join(tmpdir(), 'pg-bots-')), dir = join(root, 'dati'), dist = join(root, 'dist'); mkdirSync(dir); mkdirSync(dist); writeFileSync(join(dist, 'index.html'), 'prova');
const json = f => JSON.parse(readFileSync(f, 'utf8')).data, count = { ok: 0, refused: {}, lost: 0, drops: 0 }, lat = [], rss = [], faults = []; let child, port, up = true, G;
async function start() {
  child = spawn(process.execPath, [new URL('../tests/gulf-child.mjs', import.meta.url).pathname, JSON.stringify({ dir, dist })], { stdio: ['ignore', 'pipe', 'inherit'] });
  port = await new Promise((ok, no) => { let t = ''; child.stdout.on('data', d => { const m = /porta (\d+)/.exec(t += d); if (m) ok(+m[1]); }); child.once('exit', c => no(new Error(`il server è uscito con ${c}`))); });
}
const stop = async sig => { const gone = new Promise(r => child.once('exit', r)); child.kill(sig); return gone; };
const memory = () => { try { return +/VmRSS:\s+(\d+)/.exec(readFileSync(`/proc/${child.pid}/status`, 'utf8'))[1] / 1024; } catch { return null; } }, work = () => { try { const t = readFileSync(`/proc/${child.pid}/stat`, 'utf8').split(') ')[1].split(' '); return (+t[11] + +t[12]) * 10; } catch { return 0; } };

class Bot extends Mayor {
  constructor(k) { super(port, as(`bot${k}`)); Object.assign(this, { k, sure: new Map(), maybe: [] }); }
  async line() { this.l = await this.open(this.city); this.l.send({ t: 'clock', speed: 1 + this.k % 3 }); }
  /** A command of the town. A gift is written down as sure when the answer says so, as possible when the line fell before it. */
  async act(name, input) {
    const t = performance.now(), gift = name === 'region_give' && input.city, r = await this.l.do(name, input);
    if (r.ok) { count.ok++; lat.push(performance.now() - t); if (gift) this.sure.set(gift, (this.sure.get(gift) || 0) + input.amount); } else if (r.error?.code === 'offline') { count.lost++; if (gift) this.maybe.push([gift, input.amount]); } else { const c = r.error?.code; count.refused[c] = (count.refused[c] || 0) + 1; if (process.env.BOTS_LOG) console.error(name, JSON.stringify(input), r.error.message, r.error.hint || ''); } return r;
  }
  async life(end) {
    while (Date.now() < end) {
      if (!up) { await wait(50); continue; } if (!this.l || this.l.code) { this.port = port; try { await this.line(); } catch { await wait(200); continue; } }
      const r = await this.l.do('region'); if (!r.ok) { await wait(200); continue; } const { contracts = [], works = [] } = r.data, dice = Math.random(), to = pick(all.filter(b => b !== this)), side = all.find(b => b.k === (this.k ^ 1)) || to;
      if (dice < 0.45) await this.act('region_give', { city: to.city, amount: 1 + Math.floor(Math.random() * 90), note: 'auguri' });
      else if (dice < 0.6) { const w = works.find(q => !q.finished); if (w) await this.act('region_give', { work: w.work, amount: 50 }); else await this.act('region_work', { kind: pick(Object.keys(WORKS)) }); }
      else if (dice < 0.85) { const c = contracts.find(q => q.status === 'waiting_for_us'); if (c) await this.act('region_answer', { contract: c.contract, action: 'accept' }); else if (!contracts.some(q => q.status === 'waiting_for_them')) await this.act('region_offer', { city: side.city, goods: pick(['power', 'water']), direction: 'sell', amount: 20, price: 90, years: 1 }); }
      else if (dice < 0.93) await this.act('region_say', { text: 'Saluti dal paese' }); else if (dice < 0.96) { count.drops++; this.l.close(); }
      await wait(150 + Math.random() * 350);
    }
  }
}
let all = [];
try {
  await start(); all = Array.from({ length: N }, (_, k) => new Bot(k)); const W = Math.max(2, Math.ceil(Math.sqrt(N))), H = Math.max(2, Math.ceil(N / W)), first = all[0];
  for (const b of all) b.city = (await b.bring(town({ name: `Paese ${b.k}`, seed: b.k }))).id; G = (await first.do('gulf', { name: 'Golfo dei bot', w: W, h: H, op: 'bot-0001' })).id;
  for (const b of all) { if (b !== first) await b.do('gulf/accept', { code: (await first.do(`gulf/${G}/invite`, {})).code }); await b.do(`gulf/${G}/join`, { city: b.city, x: b.k % W, y: (b.k / W) | 0 }); await b.line(); }
  const t0 = Date.now(), end = t0 + LASTS; let c0 = work(), last = t0, cpu = 0; const probe = setInterval(() => { const m = memory(); if (m) rss.push(m); }, 1000), lives = Promise.all(all.map(b => b.life(end)));
  for (let k = 0; k < KILLS; k++) { await wait(LASTS / (KILLS + 1) * (0.5 + Math.random())); if (Date.now() > end - 3000) break; cpu += work() - c0; up = false; await stop('SIGKILL'); const r = json(join(dir, 'gulfs', `${G}.json`)).region; if (ledgerBalance(r)) faults.push(`dopo il colpo ${k + 1}: somma ${ledgerBalance(r)}`); await start(); c0 = work(); up = true; }
  await lives; cpu += work() - c0; clearInterval(probe); last = Date.now() - t0;
  for (const b of all) { b.port = port; if (!b.l || b.l.code) await b.line(); } // every town wakes up and reads its last lines
  const book = (r, id) => r.cities[id].book, now = () => json(join(dir, 'gulfs', `${G}.json`)).region; await until(async () => (await Promise.all(all.map(b => b.l.do('region')))).every(r => r.ok)); for (const b of all) b.close(); await wait(1000); const t1 = Date.now(), code = await stop('SIGTERM'), took = Date.now() - t1;
  const r = now(); if (ledgerBalance(r)) faults.push(`somma ${ledgerBalance(r)}`); let days = 0, given = 0;
  for (const b of all) {
    const m = json(join(dir, 'cities', b.city, 'meta.json')), s = JSON.parse(gunzipSync(readFileSync(join(dir, 'cities', b.city, `v-${m.current}.json.gz`)))).state, { id, n, sum } = book(r, b.city), mine = s.region?.books?.[id] || { n: 0, sum: 0 }; days += s.totalDays; if (mine.n !== n || mine.sum !== sum) faults.push(`${b.city}: la città conosce ${mine.n}/${mine.sum}, il golfo ${n}/${sum}`);
  }
  for (const b of all) for (const v of b.sure.values()) given += v;
  lat.sort((a, b) => a - b); const at = p => Math.round(lat[Math.floor((lat.length - 1) * p)] ?? 0);
  console.log(JSON.stringify({ mayors: N, seconds: Math.round(last / 1000), kills: KILLS, operations: count, given, answerMs: { median: at(0.5), p95: at(0.95), p99: at(0.99) }, memoryMB: { most: Math.round(Math.max(...rss)) }, cpu: +(cpu / last).toFixed(2), days, lines: Object.values(r.cities).reduce((t, c) => t + c.book.n, 0), contracts: r.contracts.length, works: r.works.length, gulfBytes: statSync(join(dir, 'gulfs', `${G}.json`)).size, exit: { code, ms: took }, faults }, null, 1));
  if (code !== 0 || !count.ok) faults.push('fine'); process.exitCode = faults.length ? 1 : 0;
} finally { for (const b of all) b.close(); if (child?.exitCode === null && !child.signalCode) await stop('SIGKILL'); rmSync(root, { recursive: true, force: true }); }
process.exit();

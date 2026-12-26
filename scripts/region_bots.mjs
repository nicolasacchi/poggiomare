// Mayors without a window on a real region server: they enter, trade, give, talk and lose the line; the server is killed once; at the end every account is checked.
// node scripts/region_bots.mjs [--mayors 8] [--seconds 60] [--no-kill] [--no-visits]
import { spawn, execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { Game } from '../src/core/game.js';
import { attachRegion, applyRegionView, takeEntries, snapshotOf } from '../src/core/region.js';
import { RegionClient, pack } from '../src/net/client.js';
import { ledgerBalance, linkState, WORKS } from '../src/net/protocol.js';

const { values: o } = parseArgs({ options: { mayors: { type: 'string', default: '8' }, seconds: { type: 'string', default: '60' }, 'no-kill': { type: 'boolean' }, 'no-visits': { type: 'boolean' } } }), N = Math.min(36, +o.mayors), LASTS = +o.seconds * 1000;
const wait = ms => new Promise(r => setTimeout(r, ms)), pick = a => a[Math.floor(Math.random() * a.length)], dir = mkdtempSync(join(tmpdir(), 'pg-bots-')), port = await new Promise(r => { const s = createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); });
let child, invite, rss = [], said = '';
async function start() { said = ''; child = spawn(process.execPath, ['server/index.mjs', '--port', String(port), '--data', dir], { env: { ...process.env, REGION_AUTH: 'local' }, stdio: ['ignore', 'pipe', 'inherit'] }); await new Promise((ok, no) => { child.stdout.on('data', d => { said += d; const m = /Invito +(\S+)\s*\n/.exec(said); if (m) { invite = m[1]; ok(); } }); child.once('exit', no); }); }
const memory = () => { try { return +/VmRSS:\s+(\d+)/.exec(readFileSync(`/proc/${child.pid}/status`, 'utf8'))[1] / 1024; } catch { return null; } };
await start(); const cpu0 = () => { const t = readFileSync(`/proc/${child.pid}/stat`, 'utf8').split(') ')[1].split(' '); return (+t[11] + +t[12]) * 10; };
const lat = [], count = { ok: 0, refused: {}, drops: 0, snaps: 0 }, W = Math.max(2, Math.ceil(Math.sqrt(N)));

class Bot {
  constructor(k) { this.k = k; this.city = `citta-bot${k}`; this.name = `Sindaco ${k}`; this.game = Game.create({ size: 'small', seed: `bot${k}`, era: 'oggi', name: `Paese ${k}` }); this.out = 0; this.in = new Map(); this.given = 0; }
  async enter() {
    const base = `http://127.0.0.1:${port}/`; const r = await (await fetch(base + 'region/enter', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ code: invite, name: this.name }) })).json(); if (!r.you) throw new Error(JSON.stringify(r)); const headers = { authorization: `Bearer ${r.pass}` }, kept = new Map();
    class Socket extends WebSocket { constructor(url, protocols) { super(url, { protocols, headers }); let shut = false; this.addEventListener('close', () => { shut = true; }); this.addEventListener('error', () => setTimeout(() => { if (!shut) this.onclose?.({ code: 1006 }); }, 50)); } } // some versions of Node do not say «close» when the line never opened
    const c = this.c = new RegionClient({ base, WebSocket: Socket, fetch: (u, q = {}) => fetch(u, { ...q, headers: { ...q.headers, ...headers } }), storage: { getItem: q => kept.get(q) ?? null, setItem: (q, v) => kept.set(q, v) } });
    c.subscribe((what, p) => { if (what === 'region' && p?.cities[this.city]) { if (!this.game.state.region) attachRegion(this.game, p, this.city); else applyRegionView(this.game, p); } else if (what === 'entries' && p.city === this.city && this.game.state.region) c.ack(this.city, takeEntries(this.game, p.entries)); });
    await c.probe(); c.open(); while (c.link !== 'online') await wait(20);
  }
  async op(op) { const t = performance.now(), r = await this.c.op(op); if (r.ok) { count.ok++; if (!this.shaky) lat.push(performance.now() - t); } else count.refused[r.error.code] = (count.refused[r.error.code] || 0) + 1; return r; }
  photo() { const s = snapshotOf(this.game); s.links = Object.fromEntries('NESW'.split('').map(d => [d, { road: true, rail: true, wire: true, pipe: true }])); s.power = { supply: 5000, demand: 1500 }; s.water = { supply: 5000, demand: 1500 }; s.waste = { capacity: 5000, produced: 1500 }; s.failing = []; count.snaps++; this.c.snap(this.city, s); } // empty towns have no roads to the border: the bot pretends, so that contracts can be tried
  async life(until) {
    let month = 0; while (Date.now() < until) {
      for (let d = 0; d < 30; d++) { this.game.runDays(1); if (d % 10 === 9) await wait(0); } this.photo(); if (month++ === 1 && !o['no-visits']) this.c.publish(this.city, await pack(this.game.save()));
      const R = this.c.region, others = R ? Object.values(R.cities).filter(q => !q.mine) : []; if (others.length) for (let k = 0; k < 2; k++) {
        const to = pick(others), dice = Math.random();
        if (dice < 0.4) { const amount = 1 + Math.floor(Math.random() * 90), p = this.op({ t: 'gift', from: this.city, to: to.id, amount, note: 'auguri' }).then(r => { if (r.ok) { this.out += amount; this.in.set(to.id, (this.in.get(to.id) || 0) + amount); } }); (this.open ??= []).push(p); if (Math.random() < 0.15) this.drop(); }
        else if (dice < 0.6) { const w = R.works.find(q => !q.finished); if (w) await this.op({ t: 'work_give', from: this.city, work: w.id, amount: 50 }); else await this.op({ t: 'work_start', from: this.city, kind: pick(Object.keys(WORKS)) }); }
        else if (dice < 0.8) { const near = others.filter(q => linkState(R, this.city, q.id, 'power').ok), mail = R.contracts.find(c => c.status === 'offer' && c.by !== this.city && [c.seller, c.buyer].includes(this.city)); if (mail) await this.op({ t: Math.random() < 0.8 ? 'accept' : 'decline', contract: mail.id }); else if (near.length) await this.op({ t: 'offer', from: this.city, to: pick(near).id, kind: pick(['power', 'water', 'waste']), dir: pick(['sell', 'buy']), amount: 60, price: 100, months: 24 }); }
        else if (dice < 0.9) await this.op({ t: 'say', text: `Saluti dal mese ${month}` });
      }
      await wait(300 + Math.random() * 500);
    } await Promise.all(this.open || []);
  }
  drop() { count.drops++; this.shaky = true; setTimeout(() => { this.shaky = false; }, 4000); this.c.ws?.close(); }
}

const bots = Array.from({ length: N }, (_, k) => new Bot(k + 1)), first = bots[0]; let code = 1;
try {
  for (const b of bots) await b.enter(); const made = (await first.op({ t: 'create', name: 'Golfo dei bot', w: Math.min(6, W), h: Math.min(6, W) })).made; for (const b of bots) { b.c.open(made); while (b.c.region?.id !== made) await wait(20); await b.op({ t: 'join', x: (b.k - 1) % W, y: Math.floor((b.k - 1) / W), city: { id: b.city, name: b.game.state.name } }); }
  console.error('tutti dentro'); const t0 = Date.now(), c0 = cpu0(), until = t0 + LASTS, probe = setInterval(() => { const m = memory(); if (m) rss.push(m); }, 1000); let busy = null;
  const killer = o['no-kill'] ? null : (async () => { await wait(LASTS / 2); busy = (cpu0() - c0) / (LASTS / 2); for (const b of bots) b.shaky = true; const gone = new Promise(r => child.once('exit', r)); child.kill('SIGKILL'); await gone; await start(); setTimeout(() => { for (const b of bots) b.shaky = false; }, 5000); })();
  await Promise.all(bots.map(b => b.life(until))); console.error('tempo finito'); await killer; clearInterval(probe); busy ??= (cpu0() - c0) / (Date.now() - t0);
  for (const b of bots) while (b.c.pending.length || b.c.link !== 'online' || !b.c.region) await wait(50); await wait(1500); // the last lines of the ledgers arrive
  console.error('conti'); const visits = []; for (const b of bots) for (const id in b.c.region.visits) if (id !== b.city && !visits.includes(id)) { const v = await b.c.visit(made, id); if (v.ok && Game.load(v.data)) visits.push(id); }
  const bytes = statSync(join(dir, 'regions', `${made}.json`)).size; for (const b of bots) b.c.close(); const ended = new Promise(r => child.once('exit', r)), t1 = Date.now(); child.kill('SIGTERM'); const exit = await ended, took = Date.now() - t1;
  const region = JSON.parse(readFileSync(join(dir, 'regions', `${made}.json`), 'utf8')).data.region, wrong = []; if (ledgerBalance(region) !== 0) wrong.push(`somma ${ledgerBalance(region)}`);
  for (const b of bots) {
    const book = region.cities[b.city].book, mine = b.game.state.region.books[book.id] || { n: 0, sum: 0 }, came = bots.reduce((t, q) => t + (q.in.get(b.city) || 0), 0), given = region.works.reduce((t, w) => t + (w.given[b.city] || 0), 0);
    if (mine.n !== book.n || mine.sum !== book.sum) wrong.push(`${b.city}: la città conosce ${mine.n}/${mine.sum}, il server ${book.n}/${book.sum}`); if (book.sum !== came - b.out - given) wrong.push(`${b.city}: libro ${book.sum}, operazioni confermate ${came - b.out - given}`);
  }
  lat.sort((a, b) => a - b); const q = p => +lat[Math.min(lat.length - 1, Math.floor(lat.length * p))].toFixed(1);
  console.log(JSON.stringify({ mayors: N, seconds: LASTS / 1000, ops: count, latency_ms: { n: lat.length, p50: q(.5), p95: q(.95), p99: q(.99), max: q(1) }, server_rss_mb: { first: Math.round(rss[0]), max: Math.round(Math.max(...rss)), last: Math.round(rss.at(-1)) }, server_cpu_share: +busy.toFixed(3), region_file_kb: Math.round(bytes / 1024), contracts: region.contracts.length, works: region.works.map(w => `${w.kind} ${w.paid}/${w.cost}`), entries: Object.values(region.cities).reduce((t, c) => t + c.book.n, 0), visits_opened: visits.length, killed: !o['no-kill'], exit: { code: exit, ms: took }, leftovers: readdirSync(join(dir, 'regions')).filter(f => f.endsWith('.tmp')).length, accounts: wrong.length ? wrong : 'tornano' }, null, 1)); code = wrong.length ? 1 : 0;
} catch (e) { console.error(e); } finally { if (child.exitCode === null) child.kill('SIGKILL'); rmSync(dir, { recursive: true, force: true }); }
process.exit(code);

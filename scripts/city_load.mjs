#!/usr/bin/env node
// How many cities a machine keeps at their pace. Starts a server of its own on a temporary folder, fills it with towns, opens one page for each, and gives real commands that the
// game accepts; then prints pace, latency, memory and processor.
//   node scripts/city_load.mjs [--cities 12] [--mix era96:2,demo96:1,demo128:1] [--speed 2] [--seconds 40] [--workers 2] [--rate 1] [--alone 0] [--stop]
//   towns: era64 era96 demo64 demo96 demo128 modern128 wide320 (a demo128 whose land has grown on every side) wide512 wide1024 (the same, that wide) full512 (built over a square of 490 tiles, on land 1024)
//   --rate: commands a second for each page   --alone: more cities that run with nobody looking   --stop: at the end stops the server and times the saving of them all   --json
import { fork } from 'node:child_process';
import { mkdtempSync, rmSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir, cpus, loadavg } from 'node:os';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { parseArgs } from 'node:util';
import { fileURLToPath } from 'node:url';
import { DAY_MS, SPEEDS } from '../src/core/constants.js';

const wait = ms => new Promise(r => setTimeout(r, ms)), at = (l, p) => (l.length ? l[Math.min(l.length - 1, Math.floor((l.length - 1) * p))] : null), r1 = v => (v === null ? null : Math.round(v * 10) / 10);
if (process.argv[2] === 'server') await serve(); else await drive();

async function serve() {
  const { startRegionServer } = await import('../server/app.mjs'), { Game } = await import('../src/core/game.js'), { buildDemoCity } = await import('../src/core/demo.js'), { cardOf } = await import('../server/card.mjs'), { wideTown } = await import('./lib/wide.mjs');
  const { dir, workers, towns } = JSON.parse(process.argv[3]), dist = join(dir, 'dist'); mkdirSync(dist); writeFileSync(join(dist, 'index.html'), 'prova');
  const demo = (size, year) => { const g = Game.create({ seed: 42, size, year, sandbox: true }); buildDemoCity(g); g.runDays(60); return g; }, make = { era64: () => Game.create({ seed: 5, size: 'small', era: 'litoranea', sandbox: true }), era96: () => Game.create({ seed: 5, size: 'medium', era: 'litoranea', sandbox: true }), demo64: () => demo('small', 1998), demo96: () => demo('medium', 1998), demo128: () => demo('large', 1998), modern128: () => demo('large', 2036), wide512: () => wideTown({ land: 512 }), wide1024: () => wideTown({ land: 1024 }), full512: () => wideTown({ land: 1024, built: 490 }), wide320: () => { const g = Game.open(demo('large', 1998)); for (let k = 0; k < 12; k++) g.horizon.grow(k % 4); return g; } }, kept = new Map();
  const s = await startRegionServer({ port: 0, dir: join(dir, 'data'), dist, workers, ceiling: 3, log: t => { if (/errore|fermato|non /.test(t)) console.error(t); }, limits: { http: { rate: 1e4, burst: 1e4 }, cities: { awakeEach: 1000, awake: 1000, each: 1000 } } }), ids = [];
  for (const { town, alone } of towns) { if (!Object.hasOwn(make, town)) throw new Error(`città sconosciuta: ${town} (${Object.keys(make).join(', ')})`); if (!kept.has(town)) { const g = make[town](); g.state.settings.autoBudget = true; g.state.settings.disasters = false; kept.set(town, [gzipSync(JSON.stringify(g.save())), cardOf(g)]); } const [gz, card] = kept.get(town), who = await user(s, ids.length), c = await s.cities.add(who, { gz, card }, alone ? { alone: { mode: 'sempre', days: 0, speed: alone, brake: false }, runs: true } : {}); ids.push({ id: c.id, town, pass: who.pass, alone }); }
  await s.cities.resume(); process.send({ url: s.url, ids }); let cpu = process.cpuUsage(), t0 = performance.now();
  process.on('message', async m => {
    if (m === 'mark') { cpu = process.cpuUsage(); t0 = performance.now(); await s.cities.pool.stats(); process.send({ marked: true }); }
    if (m === 'stats') { const u = process.cpuUsage(cpu), w = (await s.cities.pool.stats()).filter(Boolean); process.send({ stats: { cores: (u.user + u.system) / 1000 / (performance.now() - t0), rss: process.memoryUsage().rss, heaps: w.map(q => q.heap), silence: w.map(q => q.silence), cities: w.flatMap(q => q.cities), disk: { ...s.cities.vault.writes } } }); }
    if (m === 'stop') { const t = performance.now(); for (const c of s.cities.live.values()) c.touched ||= Date.now(); await s.close(); process.send({ stopped: performance.now() - t }, () => process.exit(0)); }
  });
}
async function user(s, k) { const r = await s.auth.enter({ headers: {}, socket: { remoteAddress: 'prova' } }, { code: s.invite, name: `Sindaco ${k}` }); return { ...r.you, pass: r.pass }; }

async function drive() {
  const { values: o } = parseArgs({ options: { cities: { type: 'string', default: '12' }, mix: { type: 'string', default: 'era96:2,demo96:1,demo128:1' }, speed: { type: 'string', default: '2' }, seconds: { type: 'string', default: '40' }, workers: { type: 'string', default: '2' }, rate: { type: 'string', default: '1' }, alone: { type: 'string', default: '0' }, stop: { type: 'boolean' }, json: { type: 'boolean' } } });
  const { Mirror } = await import('../src/net/city-stream.js'), { planCommand } = await import('../src/core/commands.js'), { SUBPROTOCOL, CITY_PROTOCOL } = await import('../src/net/city-protocol.js');
  const wheel = o.mix.split(',').flatMap(t => { const [k, n = 1] = t.split(':'); return Array(+n).fill(k); }), towns = Array.from({ length: +o.cities + +o.alone }, (_, i) => ({ town: wheel[i % wheel.length], alone: i >= +o.cities ? 1 : 0 })), dir = mkdtempSync(join(tmpdir(), 'pg-load-')), before = loadavg()[0];
  const child = fork(fileURLToPath(import.meta.url), ['server', JSON.stringify({ dir, workers: +o.workers, towns })], { stdio: ['ignore', 'inherit', 'inherit', 'ipc'] }), told = k => new Promise((ok, no) => { const f = m => { if (k in m) { child.off('message', f); ok(m[k]); } }; child.on('message', f); child.once('exit', c => no(new Error(`il server è uscito (${c})`))); });
  try {
    const ready = new Promise((ok, no) => { const f = m => { if (m.url) { child.off('message', f); ok(m); } }; child.on('message', f); child.once('exit', c => no(new Error(`il server è uscito (${c})`))); }), { url, ids } = await ready, pages = [];
    for (const c of ids.filter(q => !q.alone)) pages.push(await page(c));
    await wait(1500); for (const p of pages) p.say({ t: 'clock', speed: +o.speed }); await wait(6000); child.send('mark'); await told('marked');
    const start = new Map(pages.map(p => [p.id, p.day])), t0 = performance.now(); for (const p of pages) { p.rtt.length = 0; p.ok = p.no = p.bytes = 0; } await wait(+o.seconds * 1000);
    const secs = (performance.now() - t0) / 1000, got = told('stats'); child.send('stats'); const st = await got, rtt = pages.flatMap(p => p.rtt).sort((a, b) => a - b), pace = {}; for (const p of pages) (pace[p.town] ??= []).push((p.day - start.get(p.id)) / secs / (SPEEDS[+o.speed] * 1000 / DAY_MS));
    for (const p of pages) p.end(); const out = {
      machine: `${cpus().length} x ${cpus()[0].model.trim()}`, load_before: r1(before), workers: +o.workers, pages: pages.length, alone: +o.alone, speed: +o.speed, seconds: Math.round(secs), pace_percent: Object.fromEntries(Object.entries(pace).map(([k, l]) => [k, [Math.round(Math.min(...l) * 100), Math.round(l.reduce((a, b) => a + b) / l.length * 100)]])),
      commands: { accepted: pages.reduce((a, p) => a + p.ok, 0), refused: pages.reduce((a, p) => a + p.no, 0) }, answer_ms: { p50: r1(at(rtt, 0.5)), p95: r1(at(rtt, 0.95)), max: r1(at(rtt, 1)) }, cores: Math.round(st.cores * 100) / 100, rss_mb: Math.round(st.rss / 1048576), heaps_mb: st.heaps.map(h => Math.round(h / 1048576)), longest_silence_ms: st.silence.map(Math.round), kb_s_each: r1(pages.reduce((a, p) => a + p.bytes, 0) / 1024 / secs / Math.max(1, pages.length)), population: st.cities.reduce((a, c) => a + c.population, 0), disk: { writes: st.disk.n, mean_ms: r1(st.disk.ms / Math.max(1, st.disk.n)), worst_ms: r1(st.disk.worst) },
    };
    if (o.stop) { const f = told('stopped'); child.send('stop'); out.stop_s = Math.round((await f) / 100) / 10; }
    console.log(o.json ? JSON.stringify(out) : Object.entries(out).map(([k, v]) => `${k.padEnd(20)}${typeof v === 'object' ? JSON.stringify(v) : v}`).join('\n')); if (!o.json) console.log('\npace_percent: per ogni tipo di città [la più lenta, la media]; answer_ms: dal comando alla risposta; kb_s_each: testo aperto, prima della compressione');

    /** A page that looks at one city, holds its picture and gives commands the game accepts. */
    async function page({ id, town, pass }) {
      const p = { id, town, day: 0, rtt: [], ok: 0, no: 0, bytes: 0 }, sent = new Map(), ws = new WebSocket(`${url.replace('http', 'ws')}/region/ws`, { protocols: [SUBPROTOCOL], headers: { authorization: `Bearer ${pass}`, origin: url } }); let mirror, n = 0, seed = id.length * 7919 + ids.findIndex(q => q.id === id) * 104729; const dice = k => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return seed % k; };
      p.say = m => { if (ws.readyState === 1) ws.send(JSON.stringify(m)); }; const first = new Promise((ok, no) => { ws.onclose = e => { if (!p.over) { console.error(`linea chiusa: ${e.code} ${e.reason}`); no(new Error('linea chiusa')); } }; ws.onmessage = e => { p.bytes += e.data.length; const m = JSON.parse(e.data); if (m.t === 'city') { mirror = new Mirror(m); p.day = m.state.totalDays; ok(); } else if (m.t === 'f' || m.t === 'land') { mirror.apply(m); p.day = m.day; } else if (m.t === 'done') { p.rtt.push(performance.now() - sent.get(m.n)); sent.delete(m.n); if (m.ok) p.ok++; else p.no++; } }; });
      await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = () => no(new Error('nessuna risposta')); }); p.say({ t: 'hello', v: CITY_PROTOCOL, city: id, tab: `carico-${pages.length}-prova` }); await first;
      const order = () => { // a real plan, tried on the copy of the page as the interface does
        const w = mirror.world, g = { world: w, state: mirror.state, sim: null }; for (let k = 0; k < 60; k++) { const x = w.x0 + dice(w.w - 4), y = w.y0 + dice(w.h - 4), cmd = [{ tool: 'tree', x0: x, y0: y }, { tool: 'z_rl', x0: x, y0: y, x1: x + 2, y1: y + 2 }, { tool: 'road', x0: x, y0: y, x1: x + 3, y1: y }, { tool: 'pipe', x0: x, y0: y, x1: x, y1: y + 3 }, { tool: 'dezone', x0: x, y0: y, x1: x + 1, y1: y + 1 }][dice(5)]; try { if (planCommand(g, cmd).ok) { for (const c of ['x0', 'x1']) if (c in cmd) cmd[c] -= w.ox; for (const c of ['y0', 'y1']) if (c in cmd) cmd[c] -= w.oy; return cmd; } } catch { /* a tool that needs the engine */ } } return null;
      };
      const T = [setInterval(() => p.say({ t: 'seen', rev: mirror.rev }), 1000)]; p.say({ t: 'seen', rev: mirror.rev }); if (+o.rate) T.push(setInterval(() => { const input = order(); if (!input) return; sent.set(++n, performance.now()); p.say({ t: 'cmd', n, name: 'build', input }); }, 1000 / +o.rate)); p.end = () => { p.over = true; T.forEach(clearInterval); ws.close(); }; return p;
    }
  } finally { child.kill('SIGKILL'); rmSync(dir, { recursive: true, force: true }); }
}

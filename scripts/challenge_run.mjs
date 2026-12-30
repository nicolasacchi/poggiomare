// Several programs, the same challenge: for each it founds the city of the month, makes a key, starts the program and waits; at the end a table. It calls no model and knows no key of a provider: how a program thinks is its own business.
// usage: node scripts/challenge_run.mjs <players.json> [--month 2026-12] [--minutes 60] [--attempts 1] [--logs folder] [--json] [--no-finish]
//        node scripts/challenge_run.mjs <players.json> --server http://127.0.0.1:8080 --agents http://127.0.0.1:8081     cities on a server that is already running, to be seen from the page: POGGIOMARE_PASS holds the return code of the mayor
// players.json: [{ "name": "Prova A", "command": "node my-player.mjs", "model": "name and version, if it has one" }]. The command runs in this folder with POGGIOMARE_SERVER, POGGIOMARE_KEY and POGGIOMARE_MONTH in its environment.
// Without --server everything lives in a folder of its own that is removed at the end. Fair play: docs/llm.md.
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { createWriteStream, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { remote } from '../bin/lib/client.mjs';
import { left, monthName, challengeOf, codeOf } from '../src/core/life/challenge.js';

/** The list, checked, or an error that says what is wrong. */
export function playersOf(text) {
  let l; try { l = JSON.parse(text); } catch (e) { throw new Error(`l'elenco dei giocatori non è JSON: ${e.message}`); } if (!Array.isArray(l) || !l.length || l.length > 12) throw new Error('servono da 1 a 12 giocatori'); const seen = new Set();
  return l.map((p, k) => { const t = q => typeof q === 'string' && q.trim() ? q.trim() : null, name = t(p?.name), command = t(p?.command); if (!name || !command) throw new Error(`al giocatore ${k + 1} manca name o command`); if (name.length > 40 || seen.has(name)) throw new Error(`«${name.slice(0, 40)}»: i nomi sono diversi fra loro, al massimo 40 caratteri`); seen.add(name); return { name, command, ...(t(p.model) ? { model: t(p.model).slice(0, 40) } : {}) }; });
}
/** A door in front of the door for programs that only counts: { url, tally, close }. */
export async function counter(target) {
  const tally = { commands: 0, refused: 0 }, s = createServer(async (req, res) => {
    const gone = new AbortController(); res.on('close', () => gone.abort()); try {
      const parts = []; for await (const d of req) parts.push(d); const { host, connection, 'content-length': _, ...headers } = req.headers, r = await fetch(target + req.url, { method: req.method, headers, signal: gone.signal, ...(parts.length ? { body: Buffer.concat(parts) } : {}) }), type = r.headers.get('content-type') || 'application/json'; res.writeHead(r.status, { 'content-type': type });
      if (type.includes('event-stream')) { for await (const d of r.body) res.write(d); return res.end(); } const text = await r.text(); if (req.method === 'POST') { let ok = false; try { ok = JSON.parse(text).ok === true; } catch { /* counted as refused */ } tally.commands++; if (!ok) tally.refused++; } res.end(text);
    } catch { if (!res.headersSent) res.writeHead(502, { 'content-type': 'application/json' }); res.end('{"ok":false,"error":{"code":"offline","message":"Il server non risponde."}}'); }
  }); await new Promise(ok => s.listen(0, '127.0.0.1', ok)); return { url: `http://127.0.0.1:${s.address().port}`, tally, close: () => { s.closeAllConnections(); s.close(); } };
}
/** Starts a program and waits; after `minutes` it is asked to stop, then made to. { code, late } */
export function playOut(command, env, { minutes, log }) {
  return new Promise(done => { const out = log ? createWriteStream(log) : null, p = spawn(command, { shell: true, detached: process.platform !== 'win32', env, stdio: ['ignore', 'pipe', 'pipe'] }); let late = false, hard; for (const q of [p.stdout, p.stderr]) q.on('data', d => out?.write(d)); const kill = sig => { try { process.platform === 'win32' ? p.kill(sig) : process.kill(-p.pid, sig); } catch { /* already gone */ } };
    const t = setTimeout(() => { late = true; kill('SIGTERM'); hard = setTimeout(() => kill('SIGKILL'), 5000); }, minutes * 6e4), drop = () => { kill('SIGTERM'); process.exit(130); }, end = code => { process.off('SIGINT', drop); process.off('SIGTERM', drop); clearTimeout(t); clearTimeout(hard); out?.end(); done({ code, late }); }; process.once('SIGINT', drop); process.once('SIGTERM', drop); p.on('error', () => end(-1)); p.on('close', end); });
}
/** A server of its own, in a folder that goes away. */
async function ownServer() {
  const { startRegionServer } = await import('../server/app.mjs'), home = mkdtempSync(join(tmpdir(), 'pg-sfida-')), dir = join(home, 'dati'), dist = join(home, 'dist'); mkdirSync(dir); mkdirSync(dist); writeFileSync(join(dist, 'index.html'), ''); let s; try { s = await startRegionServer({ mode: 'local', port: 0, dir, dist, workers: 1, agentPort: 0, limits: { cities: { each: 200 } } }); s.cities.births = { take: () => true, tidy() {} }; /* here nobody else is founding */ } catch (e) { rmSync(home, { recursive: true, force: true }); throw e; }
  return { url: `http://127.0.0.1:${s.port}`, agents: `http://127.0.0.1:${s.agents.port}`, entry: s.auth.once(), close: async () => { await s.close(); rmSync(home, { recursive: true, force: true }); } };
}
/** The figures of a challenge, or a reason. A program that has asked for too much work leaves the server busy for a while: here one waits. */
async function calm(back, name, input = {}) { for (let k = 0; ; k++) { const r = await back.call(name, input); if (r.error?.code !== 'busy' || k >= 40) return r; await nap(5000); } }
const nap = ms => new Promise(r => setTimeout(r, ms));
/** players on the challenge of a month. Gives a row for every attempt. say: told what is going on. */
export async function runChallenge({ players, month, minutes = 60, attempts = 1, server, agents, pass, logs, finish = true, say = () => {}, env = process.env }) {
  const own = server ? null : await ownServer(), url = server?.replace(/\/+$/, '') || own.url, door = agents?.replace(/\/+$/, '') || own?.agents, { POGGIOMARE_PASS: _, ...clean } = env; let head = pass ? { authorization: `Bearer ${pass}` } : {};
  const ask = async (path, body) => { for (let k = 0; ; k++) { const r = await fetch(url + path, { method: body ? 'POST' : 'GET', headers: { ...head, origin: url, ...(body ? { 'content-type': 'application/json' } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) }), b = await r.json().catch(() => null); if (r.status === 429 && k < 20) { await nap(5000); continue; } if (!r.ok) throw new Error(b?.error?.text || `${path}: ${r.status}`); return { b, r }; } };
  try {
    if (own) { const { r } = await ask('/region/enter', { once: own.entry }); head = { cookie: r.headers.get('set-cookie').split(';')[0] }; } month ||= (await ask('/region/challenge')).b.month; const rows = [];
    for (let n = 1; n <= attempts; n++) for (const p of players) { // one at a time: nobody has to share the computer with a rival
      const t0 = Date.now(), { b: { id } } = await ask('/region/city', { challenge: month, name: challengeOf(month).options.name, mayor: p.name.slice(0, 32) }), key = (await ask(`/region/city/${id}/keys`, { create: { name: p.name, mode: 'agisce', ceiling: 1e8, days: 30, ...(p.model ? { model: p.model } : {}) } })).b.key, gate = await counter(door); say(`${p.name}${attempts > 1 ? `, tentativo ${n}` : ''}: comincia`);
      let end; try { end = await playOut(p.command, { ...clean, POGGIOMARE_SERVER: gate.url, POGGIOMARE_KEY: key, POGGIOMARE_MONTH: month }, { minutes, log: logs && join(logs, `${p.name.replace(/[^\p{L}\p{N}_-]+/gu, '-')}-${n}.txt`) }); } finally { gate.close(); } const seconds = Math.round((Date.now() - t0) / 1000), back = remote({ url: door, key }); let c = await calm(back, 'challenge'), alone = 0;
      while (finish && c.ok && c.data.playing && !c.data.done) { const days = Math.min(360, c.data.days_left || 30), r = await calm(back, 'advance', { days: Math.max(30, days), why: 'Il programma ha finito: passa il tempo che resta' }); if (!r.ok) { say(`${p.name}: ${r.error.message}`); break; } alone += r.data.days; c = await calm(back, 'challenge'); }
      if (!c.ok) throw new Error(`${p.name}: il punteggio non si legge. ${c.error?.message || ''}`); const d = c.data, row = { name: p.name, ...(p.model ? { model: p.model } : {}), attempt: n, score: d.score ?? 0, won: !!d.done?.won, finished: !!d.done, days: d.done?.day ?? (d.term_days ? d.term_days - d.days_left : 0), commands: gate.tally.commands, refused: gate.tally.refused, seconds, stopped: end.late, exit: end.code, alone, city: id }; if (d.done) row.code = codeOf({ month, version: d.version, score: d.done.score, won: d.done.won, days: d.done.day, who: 'programs', model: p.model, attempt: d.attempt, late: d.late }); rows.push(row); say(`${p.name}: ${row.score} punti`);
    } return { month, rows };
  } finally { await own?.close(); }
}
/** The comparison, best first; several attempts of the same player are one line with the best and the middle one. */
export function tableOf(rows) {
  const by = new Map(); for (const r of rows) by.has(r.name) ? by.get(r.name).push(r) : by.set(r.name, [r]); const nf = n => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.'), many = rows.some(r => r.attempt > 1);
  const lines = [...by.values()].map(l => { const s = [...l].sort((a, b) => b.score - a.score), b = s[0], mid = s[Math.floor((s.length - 1) / 2)].score; return { score: b.score, cells: [b.name, nf(b.score), ...(many ? [nf(mid)] : []), !b.finished ? 'a metà' : b.won ? 'sì' : 'no', left(b.days), nf(b.commands), nf(b.refused), `${Math.floor(b.seconds / 60)}:${String(b.seconds % 60).padStart(2, '0')}${b.stopped ? ' (fermato)' : ''}`, b.model || ''] }; }).sort((a, b) => b.score - a.score).map(q => q.cells);
  const all = [['Giocatore', 'Punti', ...(many ? ['Mediana'] : []), 'Vinta', 'Tempo in città', 'Comandi', 'Rifiutati', 'Durata', 'Modello dichiarato'], ...lines], w = all[0].map((_, k) => Math.max(...all.map(r => r[k].length))); return all.map(r => r.map((c, k) => (k === 0 || k === r.length - 1 ? c.padEnd(w[k]) : c.padStart(w[k]))).join('  ').trimEnd()).join('\n');
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { parseArgs } = await import('node:util'); let o, file; try { const r = parseArgs({ allowPositionals: true, options: { month: { type: 'string' }, minutes: { type: 'string' }, attempts: { type: 'string' }, server: { type: 'string' }, agents: { type: 'string' }, logs: { type: 'string' }, json: { type: 'boolean' }, 'no-finish': { type: 'boolean' } } }); o = r.values; file = r.positionals[0]; if (!file || r.positionals.length > 1) throw new Error('manca il file con i giocatori'); if (o.month && !challengeOf(o.month)) throw new Error(`il mese si scrive 2027-01, non «${o.month}»`); if (o.server && (!o.agents || !process.env.POGGIOMARE_PASS)) throw new Error('con --server servono anche --agents e il codice di ritorno in POGGIOMARE_PASS'); for (const k of ['minutes', 'attempts']) if (o[k] !== undefined && !(+o[k] > 0 && +o[k] <= 1440)) throw new Error(`--${k}: serve un numero`); } catch (e) { console.error(`${e.message}\nUso: node scripts/challenge_run.mjs giocatori.json [--month 2026-12] [--minutes 60] [--attempts 1] [--logs cartella] [--json] [--no-finish]`); process.exit(2); }
  try { const players = playersOf(readFileSync(file, 'utf8')), logs = o.logs && resolve(o.logs); if (logs) mkdirSync(logs, { recursive: true }); const r = await runChallenge({ players, month: o.month, minutes: +(o.minutes ?? 60), attempts: Math.floor(+(o.attempts ?? 1)), server: o.server, agents: o.agents, pass: process.env.POGGIOMARE_PASS, logs, finish: !o['no-finish'], say: t => console.error(t) }); console.log(o.json ? JSON.stringify(r) : `\nSfida di ${monthName(r.month)}: «${challengeOf(r.month).title}»\n\n${tableOf(r.rows)}`); } catch (e) { console.error(e.message); process.exitCode = 1; }
}

// A real server on this computer, for the tests and the trials of whoever plays from a program: a city with its people, and the keys they give. Everything passes from the doors of the server.
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { startRegionServer } from '../../server/app.mjs';

const SECRET = 'segreto-di-prova-lungo-abbastanza', ORIGIN = 'https://gioco.example.org';
/**
 * city: what the page asks for a new one ({ size, era, seed, … }), or a saved game to bring in. people: names, the mayor first. seats: { department: name }.
 * Returns { url, id, key(name, create), act(name, what, body), member(name), restart(), export(), close() }. url: the door for programs.
 */
export async function townHall({ city = { size: 'medium', era: 'mareggiata', seed: 'prova' }, save, people = ['anna'], seats = {}, limits = {}, log } = {}) {
  const home = mkdtempSync(join(tmpdir(), 'pg-municipio-')), dir = join(home, 'dati'), dist = join(home, 'dist'); mkdirSync(dir); mkdirSync(dist); writeFileSync(join(dist, 'index.html'), 'prova');
  const start = agentPort => startRegionServer({ mode: 'proxy', secret: SECRET, origins: [ORIGIN], port: 0, dir, dist, workers: 1, agentPort, agentHost: '127.0.0.1', limits: { http: { rate: 1000, burst: 1000 }, ...limits }, ...(log ? { log } : {}) }); let s = await start(0);
  const ask = async (who, path, body) => { const zip = Buffer.isBuffer(body), r = await fetch(`http://127.0.0.1:${s.port}${path}`, { method: body === undefined ? 'GET' : 'POST', headers: { 'x-region-proxy': SECRET, 'remote-user': who, 'remote-name': who, origin: ORIGIN, ...(body === undefined ? {} : { 'content-type': zip ? 'application/gzip' : 'application/json' }) }, body: body === undefined || zip ? body : JSON.stringify(body) }), b = await r.json(); if (!r.ok) throw new Error(`${path}: ${r.status} ${JSON.stringify(b)}`); return b; };
  const close = async () => { await s.close(); rmSync(home, { recursive: true, force: true }); };
  try {
    const [mayor, ...others] = people, { id } = save ? await ask(mayor, '/region/city/import', gzipSync(JSON.stringify(save))) : await ask(mayor, '/region/city', city), act = (who, what, body = {}) => ask(who, `/region/city/${id}/${what}`, body), member = async who => (await ask(who, '/region/me')).you.id;
    for (const p of others) await act(p, 'accept', { code: (await act(mayor, 'invite')).code }); if (Object.keys(seats).length) await act(mayor, 'seats', { seats: Object.fromEntries(await Promise.all(Object.entries(seats).map(async ([d, p]) => [d, await member(p)]))) });
    return { id, act, member, close, /** A save brought by somebody: a new city. */ import: (who, zip) => ask(who, '/region/city/import', gzipSync(typeof zip === 'string' ? zip : JSON.stringify(zip))), /** The city as its mayor takes it home. */ export: () => ask(mayor, `/region/city/${id}/export`), get url() { return `http://127.0.0.1:${s.agents.port}`; }, /** For the line of a page: where it is, and who is asking. */ get ws() { return `ws://127.0.0.1:${s.port}/region/ws`; }, as: who => ({ 'x-region-proxy': SECRET, 'remote-user': who, 'remote-name': who, origin: ORIGIN }), key: async (who, create) => (await act(who, 'keys', { create })).key, async restart() { const { port } = s.agents; await s.close(); s = await start(port); } };
  } catch (e) { await close(); throw e; }
}

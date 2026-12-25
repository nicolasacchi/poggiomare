// The commands of a city that lives elsewhere: the local server, reached with its address and its token.
import { readFileSync, rmSync, mkdirSync, lstatSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { CityApi } from '../../src/api/index.js';
import { writeSafely } from './headless.mjs';

/** Where a running server leaves its address for the other commands of the same user. Readable by the owner only. */
export const noteFile = () => join(process.env.XDG_RUNTIME_DIR || join(tmpdir(), `poggiomare-${process.getuid?.() ?? 'io'}`), 'poggiomare-server.json');
/** Only a folder that belongs to this user is trusted, since the shared temporary folder is open to everybody. */
const ours = () => { try { const s = lstatSync(dirname(noteFile())); return s.isDirectory() && (process.getuid === undefined || s.uid === process.getuid()); } catch { return false; } };
export const leaveNote = o => { mkdirSync(dirname(noteFile()), { recursive: true, mode: 0o700 }); if (ours()) writeSafely(noteFile(), JSON.stringify(o), 0o600); };
export const readNote = () => { if (!ours()) return null; try { const o = JSON.parse(readFileSync(noteFile(), 'utf8')); process.kill(o.pid, 0); return o; } catch { return null; } };
export const dropNote = pid => { if (readNote()?.pid === pid) rmSync(noteFile(), { force: true }); };
export class Offline extends Error { offline = true; }

/** find, when given, tells where the server is now: whoever stays connected for days must survive a server that was started again, with a new token. */
export function remote({ url, token, actor = 'cli', find }) {
  const head = who => ({ authorization: `Bearer ${token}`, 'x-poggiomare-client': encodeURIComponent(who || actor) }), look = () => { const n = find?.(); if (!n || (n.url === url && n.token === token)) return false; ({ url, token } = n); return true; };
  if (url) url = url.replace(/\/+$/, ''); else look();
  const once = async (path, o, who) => { try { return await fetch(url + path, { ...o, redirect: 'error', headers: { ...head(who), ...o.headers } }); } catch (e) { if (o.signal?.aborted) throw e; throw new Offline(`Nessun server risponde a ${url} (${e.cause?.code || e.message}). Avvialo con: node bin/poggiomare.mjs serve`); } };
  const get = async (path, o = {}, who) => {
    if (!url && !look()) throw new Offline('Nessun server avviato su questo computer. La persona lo avvia con: node bin/poggiomare.mjs serve');
    try { const r = await once(path, o, who); if (r.status !== 401 || !look()) return r; } catch (e) { if (!(e instanceof Offline) || !look()) throw e; } return once(path, o, who);
  };
  return {
    kind: 'http', get url() { return url; }, describe: () => CityApi.describe(),
    async call(name, input, who, { signal } = {}) {
      for (let turn = 0; ; turn++) {
        const r = await get(`/api/commands/${encodeURIComponent(name)}`, { method: 'POST', signal, headers: { 'content-type': 'application/json' }, body: JSON.stringify(input ?? {}) }, who), b = await r.json().catch(() => null);
        if (r.status === 429 && !b?.command && turn < 8) { await new Promise(q => setTimeout(q, 400 + turn * 300)); continue; } // the server asks to slow down
        if (r.status === 401) throw new Offline(b?.error?.message || 'Gettone non valido'); if (!b) throw new Offline(`Risposta incomprensibile dal server (${r.status})`); return { command: name, ...b };
      }
    },
    async status() { return (await get('/api/health')).json(); },
    /** Calls fn for every entry of the logbook until the signal says stop. */
    async watch(fn, signal) { const r = await get('/api/events', { signal }); if (!r.ok) throw new Offline((await r.json().catch(() => null))?.error?.message || `Errore ${r.status}`); let rest = ''; const d = new TextDecoder(); for await (const c of r.body) { rest += d.decode(c, { stream: true }); let i; while ((i = rest.indexOf('\n\n')) >= 0) { const t = rest.slice(0, i); rest = rest.slice(i + 2); if (t.startsWith('data: ')) fn(JSON.parse(t.slice(6))); } } },
    onEvent(fn) { const stop = new AbortController(); (async () => { while (!stop.signal.aborted) { try { await this.watch(fn, stop.signal); } catch { /* try again below */ } if (!stop.signal.aborted) await new Promise(r => setTimeout(r, 2000)); } })(); return () => stop.abort(); }, close() {},
  };
}

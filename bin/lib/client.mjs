// The commands of a city that lives on a server, reached through the door for programs with a key.
import { readFileSync, statSync } from 'node:fs';
import { Usage } from './args.mjs';

/** Nobody answers there, or the key opens nothing: there is no city to talk to. */
export class Offline extends Error { constructor(message, code = 'offline') { super(message); this.code = code; } offline = true; }
const KEY = /^pgm_[A-Za-z0-9_-]{22}$/, nap = (ms, signal) => new Promise(r => { const t = setTimeout(end, ms); function end() { clearTimeout(t); signal?.removeEventListener('abort', end); r(); } signal?.addEventListener('abort', end, { once: true }); });

/** Which server and which key, from the options and the environment. A key is never read from the command line: everybody on the computer can see it there. warn(text): something to put right. */
export function whereTo(o, env = process.env, warn = () => {}) {
  if (o.token !== undefined || o.key !== undefined) throw new Usage('Una chiave scritta qui si legge nell\'elenco dei processi del computer. Mettila in POGGIOMARE_KEY, oppure in un file indicato con --key-file.');
  const server = o.server ?? o.url ?? env.POGGIOMARE_SERVER ?? env.POGGIOMARE_URL; if (!server) throw new Usage('Quale server? Indicalo con --server http://127.0.0.1:8081 o in POGGIOMARE_SERVER. Per aprire la porta dei programmi: npm start -- --agents 8081 --key-file chiave.txt');
  let u; try { u = new URL(server); } catch { /* reported below */ } if (!u || !/^https?:$/.test(u.protocol) || u.username || u.password) throw new Usage('--server vuole un indirizzo come http://127.0.0.1:8081');
  const file = o['key-file'] ?? (env.POGGIOMARE_KEY || env.POGGIOMARE_TOKEN ? undefined : env.POGGIOMARE_KEY_FILE); let key = env.POGGIOMARE_KEY || env.POGGIOMARE_TOKEN;
  if (file !== undefined) { try { key = readFileSync(file, 'utf8').trim(); if (process.platform !== 'win32' && statSync(file).mode & 0o077) warn(`Attenzione: ${file} lo possono leggere anche altri utenti. Chiudilo con: chmod 600 ${file}`); } catch (e) { throw new Usage(`Non riesco a leggere la chiave in ${file}: ${e.code || e.message}`); } }
  if (!key) throw new Usage('Manca la chiave: mettila in POGGIOMARE_KEY, oppure indica un file con --key-file. La crea chi tiene un settore, dalla pagina del gioco.'); if (!KEY.test(key)) throw new Usage('Questa non è una chiave di Poggiomare: comincia con pgm_ ed è lunga 26 caratteri.');
  return { url: u.origin + u.pathname.replace(/\/+$/, ''), key };
}

/** The largest window the server looks at, around a place: near, or the middle of the city. */
export function windowOf({ land: l, centre }, near = centre) { const from = (at, a, b) => Math.max(a, Math.min(at - 64, b - 127)), x0 = from(near.x, l.x0, l.x1), y0 = from(near.y, l.y0, l.y1); return { x0, y0, x1: Math.min(l.x1, x0 + 127), y1: Math.min(l.y1, y0 + 127) }; }
/** Like back.call. On wide land problems and sites want a window: whoever has not given one gets that around `near`, or around the middle of the city, and reads it in `window`. */
export async function ask(back, name, input = {}, o) {
  const r = await back.call(name, input, o); if (!['problems', 'sites'].includes(name) || r.error?.code !== 'invalid_input' || !input || typeof input !== 'object' || ['x0', 'y0', 'x1', 'y1'].some(k => input[k] !== undefined)) return r;
  const s = await back.call('status', {}, o), l = s.data?.land; if (!l || l.x1 - l.x0 < 128 && l.y1 - l.y0 < 128) return r; const near = Number.isFinite(input.near?.x) && Number.isFinite(input.near?.y) ? input.near : undefined, window = windowOf(s.data, near), q = await back.call(name, { ...input, ...window }, o); return q.ok ? { ...q, data: { ...q.data, window } } : q;
}

/** patience: how long, in milliseconds, a command that found the server busy keeps trying. It is safe: a busy answer means that nothing has been done. */
export function remote({ url, key, patience = 20000 }) {
  let list = null; const get = async (path, o = {}) => {
    let r; try { r = await fetch(url + path, { ...o, redirect: 'manual', headers: { authorization: `Bearer ${key}`, ...o.headers } }); } catch (e) { if (o.signal?.aborted) throw e; throw new Offline(`Nessun server risponde a ${url} (${e.cause?.code || e.message}). La porta dei programmi è aperta? npm start -- --agents 8081 --key-file chiave.txt`); }
    if (r.status >= 300 && r.status < 400) { await r.body?.cancel(); throw new Offline(`A ${url} risponde una pagina di accesso, non la porta dei programmi. Un programma ci arriva dalla rete di casa, con una VPN o con un tunnel SSH: docs/llm.md spiega come.`); }
    if (r.status === 401) { await r.body?.cancel(); throw new Offline('La chiave non vale: è sbagliata, scaduta o fermata, oppure la città è chiusa agli ospiti. Se ne fa un\'altra dalla pagina del gioco.', 'unauthorized'); } return r;
  };
  const read = async r => { const b = await r.json().catch(() => null); if (!b || typeof b !== 'object') throw new Offline(`A ${url} non risponde un server di Poggiomare (${r.status}).`); return b; };
  return {
    url,
    /** The commands of this server, with their schemas: asked once. */
    async commands() { if (!list) { const b = await read(await get('/api/commands')); if (!Array.isArray(b.commands)) throw new Offline(`A ${url} non risponde un server di Poggiomare.`); list = b.commands; } return list; },
    /** The challenge of a month and its board; without one, that of now. */
    async challenge(month) { return read(await get(`/api/challenge${month ? `?month=${encodeURIComponent(month)}` : ''}`)); },
    async call(name, input, { signal } = {}) {
      const until = Date.now() + patience; for (;;) {
        const b = await read(await get(`/api/commands/${encodeURIComponent(name)}`, { method: 'POST', signal, headers: { 'content-type': 'application/json' }, body: JSON.stringify(input ?? {}) })), wait = b.error?.code === 'busy' && b.error.wait;
        if (!wait || signal?.aborted || Date.now() + wait > until) return { command: name, ...b }; await nap(Math.max(50, wait), signal); if (signal?.aborted) return { command: name, ...b };
      }
    },
    /** Calls fn for every line of the logbook until the signal says stop, or the server closes. */
    async watch(fn, signal, opened) { const r = await get('/api/events', { signal }); if (!r.ok) throw new Offline((await read(r)).error?.message || `Errore ${r.status}`); opened?.(); let rest = ''; const d = new TextDecoder(); for await (const c of r.body) { rest += d.decode(c, { stream: true }); let i; while ((i = rest.indexOf('\n\n')) >= 0) { const t = rest.slice(0, i); rest = rest.slice(i + 2); if (t.startsWith('data: ')) fn(JSON.parse(t.slice(6))); } } },
    /** The same for whoever stays for days: a server that restarts is found again. Returns the way to stop. */
    onEvent(fn) { const stop = new AbortController(); (async () => { while (!stop.signal.aborted) { try { await this.watch(fn, stop.signal); } catch { /* try again below */ } if (!stop.signal.aborted) await nap(2000, stop.signal); } })(); return () => stop.abort(); },
  };
}

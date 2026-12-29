// The addresses of the cities, all below region/. Whoever asks has already been recognised; every write needs the origin of our own page and a content type no form can send.
import { fileSlug } from './names.mjs';
import { Refused, NOBODY } from './cities.mjs';
import { ready } from '../src/core/life/index.js';
import { VERSION } from '../src/core/life/challenge.js';

const JSON_BODY = 16384, IMPORT_BODY = 20 << 20, WIDE_BODY = 96 << 20; // the second where the land may be wider than 2048
/** The body, or a refusal; nothing is kept beyond the ceiling. */
function body(req, most, within = 60000) {
  return new Promise((ok, bad) => {
    if (+req.headers['content-length'] > most) return bad(new Refused('too_big', 'Il file è troppo grande.', 413)); const parts = []; let n = 0; const late = setTimeout(() => bad(new Refused('slow', 'Richiesta troppo lenta.', 408)), within), end = (f, v) => { clearTimeout(late); f(v); };
    req.on('data', d => { if ((n += d.length) > most) { req.pause(); end(bad, new Refused('too_big', 'Il file è troppo grande.', 413)); } else parts.push(d); }); req.on('end', () => end(ok, Buffer.concat(parts))); for (const e of ['error', 'aborted']) req.on(e, () => end(bad, new Refused('form', 'Richiesta interrotta.', 400)));
  });
}
/** Answers true when the address was one of these. reply(status, value, headers); same: the request comes from our own page. */
export async function cityHttp(cities, req, res, path, who, { reply, same, headers }) {
  if (path !== '/region/cities' && path !== '/region/city' && path !== '/region/challenge' && !path.startsWith('/region/city/')) return false; const read = req.method === 'GET' || req.method === 'HEAD';
  const no = e => reply(e.status, { error: { code: e.code, text: e.message, ...(e.wait ? { wait: e.wait } : {}) } }, { ...(e.wait ? { 'retry-after': String(Math.ceil(e.wait / 1000)) } : {}), ...([408, 413].includes(e.status) || !read && !req.complete ? { connection: 'close' } : {}) });
  try {
    if (path === '/region/cities') { if (!read) throw new Refused('method', 'Usa GET', 405); reply(200, cities.list(who)); return true; }
    if (path === '/region/challenge') { if (!ready('challenge')) throw NOBODY(); if (!read) throw new Refused('method', 'Usa GET', 405); const q = new URL(req.url, 'http://x').searchParams, month = q.get('month') || cities.month(); reply(200, { month, version: VERSION, list: cities.board?.list({ month, version: VERSION, me: who.id }) ?? [] }); return true; } // the board of a month: docs/VITA.md, 6
    const [, , , id, action, ...rest] = path.split('/'); if (rest.length || (action !== undefined && !action)) throw NOBODY();
    if (read) {
      if (action === 'film') { const b = await cities.film(id, who); res.writeHead(200, { ...headers, 'content-type': 'application/octet-stream', 'content-length': b.length }); res.end(req.method === 'HEAD' ? undefined : b); return true; }
      if (action !== 'export') throw NOBODY(); const { gz, card } = await cities.export(id, who);
      res.writeHead(200, { ...headers, 'content-type': 'application/json; charset=utf-8', 'content-encoding': 'gzip', 'content-length': gz.length, 'content-disposition': `attachment; filename="${fileSlug(card.name)}-${Number(card.year) || 0}.json"` }); res.end(req.method === 'HEAD' ? undefined : gz); return true;
    }
    if (req.method !== 'POST') throw new Refused('method', 'Usa POST', 405); if (!same) throw new Refused('origin', 'Pagina non ammessa', 403); const type = String(req.headers['content-type'] || '').split(';', 1)[0].trim().toLowerCase();
    if (id === 'import' && action === undefined) { if (type !== 'application/gzip') throw new Refused('type', 'Serve content-type: application/gzip', 415); const gz = await body(req, cities.land > 2048 ? WIDE_BODY : IMPORT_BODY); reply(200, await cities.bring(who, gz)); return true; }
    if (type !== 'application/json') throw new Refused('type', 'Serve content-type: application/json', 415); let m; try { m = JSON.parse((await body(req, JSON_BODY, 15000)).toString('utf8') || '{}'); } catch (e) { throw e instanceof Refused ? e : new Refused('form', 'Richiesta non valida', 400); } if (!m || typeof m !== 'object' || Array.isArray(m)) throw new Refused('form', 'Richiesta non valida', 400);
    if (id === undefined) reply(200, await cities.found(who, m)); else if (action === undefined) throw NOBODY(); else reply(200, await cities.act(id, action, who, m)); return true;
  } catch (e) { if (!(e instanceof Refused)) throw e; no(e); return true; }
}

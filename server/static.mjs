// The built game, kept in memory: a request is looked up in a table, so no path can climb out of the folder.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, extname } from 'node:path';
import { gzipSync, brotliCompressSync, constants } from 'node:zlib';

const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.ogg': 'audio/ogg', '.mp3': 'audio/mpeg', '.wasm': 'application/wasm', '.txt': 'text/plain; charset=utf-8' };
const TEXT = /^(text\/|image\/svg|application\/(json|manifest))/, SMALLEST = 1024, BIGGEST = 64 << 20;
const FOREVER = 'public, max-age=31536000, immutable', ASK = 'no-cache';

/** The page is not shown inside the page of somebody else, who could make a player press what he does not see. The rest of the policy is in index.html. */
const FRAMED = { 'content-security-policy': "frame-ancestors 'self'", 'x-frame-options': 'SAMEORIGIN', 'referrer-policy': 'same-origin' };
/** Every plain file below dir; hidden files and links are left out. */
function walk(dir, base = '') {
  const out = [];
  for (const f of readdirSync(join(dir, base), { withFileTypes: true })) {
    if (f.name.startsWith('.')) continue; const name = base ? `${base}/${f.name}` : f.name;
    if (f.isDirectory()) out.push(...walk(dir, name)); else if (f.isFile()) { const s = statSync(join(dir, name)); out.push({ name, size: s.size, at: s.mtimeMs }); }
  }
  return out;
}
/** q=0 means refused; anything else is good enough. */
const takes = (header, coding) => String(header || '').toLowerCase().split(',').some(p => { const [n, ...o] = p.split(';').map(t => t.trim()); return n === coding && !o.some(t => /^q=0(\.0*)?$/.test(t)); });

/** watch: look again at the folder after a new build (at home); in the image nothing changes. */
export function statics(dir, { watch = false, log = () => {} } = {}) {
  let table = new Map(), mark = '', next = 0;
  function read(files) {
    const t = new Map(); let total = 0;
    for (const { name, size } of files) {
      if ((total += size) > BIGGEST) throw new Error('la cartella del gioco costruito è troppo grande');
      const raw = readFileSync(join(dir, name)), type = TYPES[extname(name).toLowerCase()] || 'application/octet-stream', bodies = { '': raw };
      if (TEXT.test(type) && raw.length >= SMALLEST) { bodies.gzip = gzipSync(raw, { level: 9 }); bodies.br = brotliCompressSync(raw, { params: { [constants.BROTLI_PARAM_QUALITY]: 9, [constants.BROTLI_PARAM_SIZE_HINT]: raw.length } }); }
      t.set('/' + name, { type, bodies, tag: createHash('sha256').update(raw).digest('base64url').slice(0, 20), cache: name.startsWith('assets/') ? FOREVER : ASK });
    }
    for (const [k, v] of [...t]) if (k.endsWith('/index.html')) t.set(k.slice(0, -10), v);
    return t;
  }
  function look() {
    if (table.size && (!watch || Date.now() < next)) return; next = Date.now() + 2000;
    try { const files = walk(dir), m = files.map(f => `${f.name}:${f.size}:${f.at}`).join('|'); if (m === mark || (table.size && !files.some(f => f.name === 'index.html'))) return; table = read(files); mark = m; } // halfway through a build the old one stays
    catch (e) { if (!table.size) log(`il gioco costruito non si legge (${e.code || e.message}): serve «npm run build»`); }
  }
  look();
  return {
    get ready() { return table.has('/'); }, get bytes() { let n = 0; for (const f of new Set(table.values())) for (const b of Object.values(f.bodies)) n += b.length; return n; },
    handle(req, res) {
      look(); const head = { 'x-content-type-options': 'nosniff' };
      const say = (code, text, more) => { const b = Buffer.from(text); res.writeHead(code, { ...head, 'content-type': 'text/plain; charset=utf-8', 'content-length': b.length, 'cache-control': ASK, ...more }); res.end(req.method === 'HEAD' ? undefined : b); };
      if (req.method !== 'GET' && req.method !== 'HEAD') return say(405, 'Metodo non ammesso', { allow: 'GET, HEAD' });
      let path; try { path = decodeURIComponent(req.url.split(/[?#]/, 1)[0]); } catch { return say(400, 'Indirizzo non valido'); }
      const f = table.get(path); if (!f) return say(404, path === '/' ? 'Il gioco non è ancora costruito: npm run build' : 'Non trovato');
      const coding = ['br', 'gzip'].find(c => f.bodies[c] && takes(req.headers['accept-encoding'], c)) || '', b = f.bodies[coding], etag = `"${f.tag}${coding && '-' + coding}"`;
      if (f.type.startsWith('text/html')) Object.assign(head, FRAMED); Object.assign(head, { 'cache-control': f.cache, etag, ...(f.bodies.gzip ? { vary: 'Accept-Encoding' } : {}) });
      const asked = req.headers['if-none-match']; if (asked && (asked.trim() === '*' || asked.split(',').some(t => t.trim().replace(/^W\//, '') === etag))) { res.writeHead(304, head); return res.end(); }
      res.writeHead(200, { ...head, 'content-type': f.type, 'content-length': b.length, ...(coding ? { 'content-encoding': coding } : {}) }); res.end(req.method === 'HEAD' ? undefined : b);
    },
  };
}

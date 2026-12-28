// Who is asking. The answer never comes from the content of a message.
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { hostname } from 'node:os';
import { isIP } from 'node:net';
import { Buckets } from './limits.mjs';

const ALPHABET = 'ABCDEFGHJKMNPQRSTVWXYZ23456789', COOKIE = 'poggiomare_regione', YEAR = 365 * 864e2, DAY = 864e5, USERS = 500, IDLE = 180 * DAY;
/** 16 letters and digits without look-alikes, about 78 bits. */
export const newCode = () => { let t = ''; while (t.length < 16) for (const b of randomBytes(24)) if (b < 240 && t.length < 16) t += ALPHABET[b % 30]; return t.match(/.{4}/g).join('-'); };
const hash = t => createHash('sha256').update(String(t)).digest(), same = (a, b) => timingSafeEqual(hash(a), hash(b)), bare = t => String(t).replace(/[\s-]/g, '').toUpperCase();
/** One line of visible text: no control, invisible or direction-changing characters. */
export const cleanName = t => (typeof t === 'string' ? t.normalize('NFC').replace(/[\p{C}\p{Zl}\p{Zp}]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 40).trim() : '');
/** Node reads headers as latin1; proxies write UTF-8. */
const utf8 = v => { try { return new TextDecoder('utf-8', { fatal: true }).decode(Buffer.from(v, 'latin1')); } catch { return v; } };
const fail = (status, code, text) => ({ status, error: { code, text } });

export class Auth {
  /** data: the part of server.json that is kept here; save(): writes it. */
  constructor({ mode, secret, origins = [], data, save, log = () => {}, now = Date.now }) {
    if (mode !== 'proxy' && mode !== 'local') throw new Error('REGION_AUTH deve essere proxy o local'); if (mode === 'proxy' && String(secret || '').length < 24) throw new Error('REGION_PROXY_SECRET manca o è più corto di 24 caratteri: con REGION_AUTH=proxy il server non parte');
    Object.assign(this, { mode, secret, data, save, log, now }); this.origins = new Set(origins.map(o => new URL(o).origin)); this.hosts = new Set([...this.origins].map(o => new URL(o).host.toLowerCase()));
    data.key ??= randomBytes(32).toString('base64url'); data.users ??= {}; if (mode === 'local') data.invite ??= newCode();
    this.passes = new Map(Object.entries(data.users).flatMap(([id, u]) => [u.pass, ...(u.also || [])].filter(Boolean).map(p => [p, id]))); this.tries = new Buckets(1 / 30, 10); this.allTries = new Buckets(1, 60, 1);
  }
  inner(user) { return 'm' + createHmac('sha256', this.data.key).update(`${this.mode}:${user}`).digest('hex').slice(0, 20); }

  /** → { id, name, ambient } or null. ambient: the browser adds the proof by itself, so the origin must be checked. */
  identify(req) {
    if (this.mode === 'proxy') {
      const one = n => { const v = req.headersDistinct[n]; return v?.length === 1 ? v[0] : null; }, given = one('x-region-proxy'); if (!given || !same(given, this.secret)) return null;
      const user = one('remote-user')?.trim(); if (!user || user.length > 200 || user.includes(',')) return null; // a comma would mean two names put together on the way
      const id = this.inner(utf8(user)), shown = [one('remote-name'), user].map(v => (v ? cleanName(utf8(v)) : '')).find(n => n && !n.includes('@')); return { id, name: shown || `Sindaco ${id.slice(1, 5)}`, ambient: true };
    }
    const cookie = String(req.headers.cookie || '').split(';').map(c => c.trim()).find(c => c.startsWith(COOKIE + '='))?.slice(COOKIE.length + 1), own = /^Bearer (\S{1,60})$/.exec(req.headers.authorization || '')?.[1] ?? String(req.headers['sec-websocket-protocol'] || '').split(',').map(t => t.trim()).find(t => t.startsWith('pass.'))?.slice(5), pass = own ?? cookie; if (!pass || pass.length > 60) return null;
    const id = this.passes.get(hash(bare(pass)).toString('base64url')), u = id && this.data.users[id]; if (!u) return null;
    if (this.now() - u.seen > DAY) { u.seen = this.now(); this.save().catch(() => {}); } return { id, name: u.name, ambient: own === undefined };
  }
  /** At home the page may be reached by address or by the name of the computer, but not through somebody else's name. */
  hostOk(req) {
    const h = String(req.headers.host || '').toLowerCase(); if (this.mode === 'proxy' || this.hosts.has(h)) return true; let name; try { name = new URL(`http://${h}`).hostname; } catch { return false; }
    const me = hostname().toLowerCase(); return !!isIP(name.replace(/^\[|\]$/g, '')) || name === 'localhost' || name === me || name === `${me}.local`;
  }
  originOk(req, who) {
    const o = req.headers.origin; if (o === undefined) return !!who && !who.ambient; if (this.origins.has(o)) return true; if (this.origins.size && this.mode === 'proxy') return false;
    try { return /^https?:/.test(o) && new URL(o).host.toLowerCase() === String(req.headers.host || '').toLowerCase(); } catch { return false; }
  }

  cookie(req, value, age) { return `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${age}${String(req.headers.origin).startsWith('https:') ? '; Secure' : ''}`; }
  /** For the person at this computer: the address that opens by itself carries a code that works once, for an hour. Asking for another cancels it. */
  once() { const code = randomBytes(16).toString('base64url'); this.single = { mark: hash(code), until: this.now() + 36e5 }; return code; }
  /** The person of the house, made the first time. Every browser gets a pass of its own, and none of them has to be written down. */
  async homeUser() {
    const { data } = this; let id = data.home; if (!id || !data.users[id]) { const taken = new Set(Object.values(data.users).map(u => u.name.toLowerCase())); let name = 'Sindaco', k = 1; while (taken.has(name.toLowerCase())) name = `Sindaco ${++k}`; id = this.inner(randomBytes(16).toString('hex')); data.users[id] = { name, pass: null, also: [], seen: this.now() }; data.home = id; await this.save(); this.log(`nuovo sindaco ${id}`); }
    return { id, name: data.users[id].name };
  }
  async enterOnce(req, code, wrong) {
    const s = this.single; if (typeof code !== 'string' || code.length > 60 || !s || s.until < this.now() || !timingSafeEqual(hash(code), s.mark)) return wrong(); this.single = null;
    const you = await this.homeUser(), u = this.data.users[you.id], pass = newCode(), mark = hash(bare(pass)).toString('base64url'); u.also = [...(u.also || []), mark]; for (const old of u.also.splice(0, u.also.length - 8)) this.passes.delete(old); this.passes.set(mark, you.id);
    try { await this.save(); } catch { return fail(503, 'disk', 'Il server non riesce a scrivere sul disco'); } return { status: 200, you, cookie: this.cookie(req, pass, YEAR) };
  }
  /** A first entry makes a mayor; with the return code the same mayor comes back from another browser. */
  async enter(req, m) {
    const from = req.socket.remoteAddress || '?', wrong = () => { this.tries.take(from); this.allTries.take(''); return fail(403, 'code', 'Codice non valido'); }, spent = b => b && b.left + (Date.now() - b.at) / 1000 * b.rate < 1;
    if (spent(this.tries.all.get(from)) || spent(this.allTries.all.get(''))) return fail(429, 'rate', 'Troppi tentativi: aspetta un minuto');
    if (m?.once !== undefined) return this.enterOnce(req, m.once, wrong);
    if (typeof m?.code !== 'string' || m.code.length > 60 || !same(bare(m.code), bare(this.data.invite))) return wrong();
    if (m.pass !== undefined) { const id = typeof m.pass === 'string' && m.pass.length <= 60 && this.passes.get(hash(bare(m.pass)).toString('base64url')); if (!id) return wrong(); const pass = bare(m.pass).match(/.{4}/g).join('-'); return { status: 200, you: { id, name: this.data.users[id].name }, pass, cookie: this.cookie(req, pass, YEAR) }; }
    const name = cleanName(m.name), key = n => n.normalize('NFKC').toLowerCase(); if (name.length < 2 || name.includes('@')) return fail(400, 'name', 'Scegli un nome di almeno due lettere, senza @');
    if (Object.values(this.data.users).some(u => key(u.name) === key(name))) return fail(409, 'taken', 'C’è già un sindaco con questo nome. Se sei tu, usa il codice di ritorno.');
    if (Object.keys(this.data.users).length >= USERS) return fail(409, 'full', 'Non ci sono più posti');
    const id = this.inner(randomBytes(16).toString('hex')), pass = newCode(), mark = hash(bare(pass)).toString('base64url'); this.data.users[id] = { name, pass: mark, seen: this.now() }; this.passes.set(mark, id);
    try { await this.save(); } catch { delete this.data.users[id]; this.passes.delete(mark); return fail(503, 'disk', 'Il server non riesce a scrivere sul disco'); }
    this.log(`nuovo sindaco ${id}`); return { status: 200, you: { id, name }, pass, cookie: this.cookie(req, pass, YEAR) };
  }
  /** Forgets who has not been seen for half a year and owns nothing. */
  async prune(owners) { let n = 0; for (const [id, u] of Object.entries(this.data.users)) if (!owners.has(id) && id !== this.data.home && this.now() - u.seen > IDLE) { delete this.data.users[id]; for (const p of [u.pass, ...(u.also || [])]) this.passes.delete(p); n++; } if (n) await this.save(); return n; }
}

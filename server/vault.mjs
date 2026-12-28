// The cities on disk. The main thread writes and reads whole files and never opens one: a save goes in and comes out as the bytes a worker made.
//   cities/<id>/v-<n>.json.gz   a save, written once and never again
//   cities/<id>/meta.json       who owns it, who may enter, which saves there are and which one is the city
// First the save, then meta.json that names it: a crash leaves the previous one valid. One file at a time, for all the cities together.
import { open, rm, readFile } from 'node:fs/promises';
import { mkdirSync, readFileSync, readdirSync, rmSync, statSync, renameSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { join } from 'node:path';
import { writeWhole, SAFE_ID, StoreError } from './store.mjs';

export const META = 'poggiomare-citta', META_VERSION = 1, AUTO = 3, DAILY = 7, NAMED = 10;
const DAY = 864e5, FILE = /^v-(\d{1,9})\.json\.gz$/, dayOf = t => Math.floor(t / DAY);
export const newId = () => randomBytes(12).toString('base64url').replace(/^[-_]/, 'c');

/** Which saves stay: the current one, those with a name, the last three, and the last of each of the seven past days. */
export function toKeep(versions, current, now) {
  const auto = versions.filter(v => !v.name).sort((a, b) => b.n - a.n), keep = new Set([current, ...versions.filter(v => v.name).map(v => v.n), ...auto.slice(0, AUTO).map(v => v.n)]), days = new Set();
  for (const v of auto) { const d = dayOf(v.at); if (dayOf(now) - d > DAILY || days.has(d)) continue; days.add(d); keep.add(v.n); }
  return versions.filter(v => keep.has(v.n));
}
const list = v => (Array.isArray(v) ? v : []), record = v => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
function checked(f, id) {
  if (f?.format !== META || !f.data || typeof f.data !== 'object') throw new Error('non è una città'); if (f.v > META_VERSION) throw new StoreError(`la città ${id} è stata scritta da una versione più nuova (${f.v})`);
  const d = f.data; if (typeof d.owner !== 'string') throw new Error('senza sindaco');
  return { ...d, id, members: record(d.members), invites: list(d.invites), keys: list(d.keys), versions: list(d.versions).filter(v => Number.isInteger(v?.n) && Number.isFinite(v.at)), card: record(d.card), visibility: ['privata', 'invitati', 'visitabile'].includes(d.visibility) ? d.visibility : 'privata' };
}

export class Vault {
  constructor({ dir, log = () => {}, now = Date.now, write = writeWhole }) { Object.assign(this, { dir, log, now, writeWhole: write }); this.metas = new Map(); this.tail = Promise.resolve(); this.stuck = null; this.writes = { n: 0, ms: 0, worst: 0 }; }
  path(...p) { return join(this.dir, 'cities', ...p); }
  /** Reads who is there; saves are not opened. Files nobody names were being written when the server fell. */
  open() {
    mkdirSync(this.path(), { recursive: true, mode: 0o700 });
    for (const d of readdirSync(this.path(), { withFileTypes: true })) {
      if (!d.isDirectory() || !SAFE_ID.test(d.name)) continue; const id = d.name, files = readdirSync(this.path(id)).map(f => [f, +FILE.exec(f)?.[1]]).filter(([, n]) => n > 0); let meta;
      try { meta = checked(JSON.parse(readFileSync(this.path(id, 'meta.json'), 'utf8')), id); } catch (e) {
        if (e instanceof StoreError) throw e; if (e.code && e.code !== 'ENOENT') throw new StoreError(`${id}/meta.json: ${e.code}`);
        if (e.code === 'ENOENT' && files.length < 2) { rmSync(this.path(id), { recursive: true, force: true }); continue; } // founded, but the answer never left
        this.log(`città ${id}: meta.json non si legge, resta da parte`); if (!e.code) renameSync(this.path(id, 'meta.json'), this.path(id, `meta.json.rovinato-${this.now()}`)); continue;
      }
      const there = new Map(files.map(([f, n]) => [n, statSync(this.path(id, f)).size])); meta.versions = meta.versions.filter(v => there.get(v.n) === v.bytes); if (!meta.versions.length) { this.log(`città ${id}: nessuna copia integra`); meta.lost = true; }
      if (!meta.versions.some(v => v.n === meta.current)) meta.current = Math.max(0, ...meta.versions.map(v => v.n)); meta.next = Math.max(0, ...there.keys(), meta.next ?? 0);
      for (const [f, n] of files) if (!meta.versions.some(v => v.n === n)) rmSync(this.path(id, f), { force: true }); this.metas.set(id, meta);
    }
    return this.metas;
  }
  /** One at a time, whoever asks. */
  queue(fn) { const run = this.tail.then(fn, fn); this.tail = run.catch(() => {}); return run; }
  async timed(fn) {
    const t = performance.now(); try { const r = await fn(); this.stuck = null; return r; } catch (e) { this.stuck ??= this.now(); this.log(`scrittura non riuscita: ${e.code || e.message}`); throw e; } finally { const ms = performance.now() - t; this.writes.n++; this.writes.ms += ms; this.writes.worst = Math.max(this.writes.worst, ms); }
  }
  text(meta) { const { id, lost, ...data } = meta; return JSON.stringify({ format: META, v: META_VERSION, data }); }
  /** Changes meta through fn and writes it; when the disk refuses, nothing has changed. */
  change(id, fn) { return this.queue(async () => { const old = this.metas.get(id); if (!old) throw new Error('città sconosciuta'); const meta = structuredClone(old), r = fn(meta); await this.timed(() => this.writeWhole(this.path(id, 'meta.json'), this.text(meta))); this.metas.set(id, meta); return r === undefined ? meta : r; }); }
  /** A new save, which becomes the city. more(meta) changes the rest of the record in the same write. */
  save(id, gz, { name, card, more } = {}) {
    return this.queue(async () => {
      const old = this.metas.get(id); if (!old) throw new Error('città sconosciuta'); const meta = structuredClone(old), n = meta.next = (meta.next || 0) + 1, file = this.path(id, `v-${n}.json.gz`);
      const v = { n, at: this.now(), bytes: gz.length, ...(card ? { date: [card.year, card.month, card.day], population: card.population } : {}), ...(name ? { name } : {}) };
      try { await this.timed(async () => { const h = await open(file, 'wx', 0o600); try { await h.writeFile(gz); await h.sync(); } finally { await h.close(); }
        meta.versions.push(v); meta.current = n; meta.versions = toKeep(meta.versions, n, v.at); if (card) meta.card = card; delete meta.lost; more?.(meta); await this.writeWhole(this.path(id, 'meta.json'), this.text(meta)); }); } catch (e) { old.next = n; await rm(file, { force: true }).catch(() => {}); throw e; }
      this.metas.set(id, meta); for (const q of old.versions) if (!meta.versions.some(k => k.n === q.n)) await rm(this.path(id, `v-${q.n}.json.gz`), { force: true }).catch(() => {}); return v;
    });
  }
  async create(meta, gz, card) { const { id } = meta; if (!SAFE_ID.test(id) || this.metas.has(id)) throw new Error('id non valido'); mkdirSync(this.path(id), { mode: 0o700 }); this.metas.set(id, checked({ format: META, v: META_VERSION, data: { ...meta, versions: [] } }, id)); try { await this.save(id, gz, { card }); } catch (e) { this.metas.delete(id); rmSync(this.path(id), { recursive: true, force: true }); throw e; } return this.metas.get(id); }
  read(id, n = this.metas.get(id)?.current) { const m = this.metas.get(id); if (!m?.versions.some(v => v.n === n)) return Promise.reject(new Error('copia sconosciuta')); return readFile(this.path(id, `v-${n}.json.gz`)); }
  remove(id) { return this.queue(async () => { await rm(this.path(id), { recursive: true, force: true }); this.metas.delete(id); }); }
}

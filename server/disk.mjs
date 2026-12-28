// What stays on disk, apart from the cities (vault.mjs). Every file is written beside the old one and then takes its place, after the disk has confirmed: a crash leaves the old or the new, never half.
//   server.json        key for the internal ids, invitation, people of the "local" mode
//   gulfs/<id>.json    one gulf: map, contracts, works, messages, ledger, invitations
import { open, rename, rm, copyFile, readdir } from 'node:fs/promises';
import { mkdirSync, readFileSync, writeFileSync, readdirSync, rmSync, rmdirSync, existsSync, renameSync } from 'node:fs';
import { join, dirname } from 'node:path';

export const FORMAT = 'poggiomare-regione', DATA_VERSION = 1;
const MIGRATE = {}; // MIGRATE[1] = data => data of version 2, and so on
export const SAFE_ID = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;
export class StoreError extends Error {}

async function flushFolder(dir) { let h; try { h = await open(dir, 'r'); await h.sync(); } catch { /* not every disk can */ } finally { await h?.close(); } }
let turn = 0;
export async function writeWhole(file, data) {
  const tmp = `${file}.${process.pid}-${++turn}.tmp`; let h;
  try { h = await open(tmp, 'wx', 0o600); await h.writeFile(data); await h.sync(); await h.close(); h = null; await rename(tmp, file); } catch (e) { await h?.close().catch(() => {}); await rm(tmp, { force: true }).catch(() => {}); throw e; }
  await flushFolder(dirname(file));
}

function parse(text, what) {
  const f = JSON.parse(text); if (f?.format !== FORMAT || f.kind !== what || !Number.isInteger(f.v) || !f.data || typeof f.data !== 'object') throw new Error('non è un file del server');
  if (f.v > DATA_VERSION) throw new StoreError(`dati scritti da una versione più nuova (${f.v}, qui si arriva a ${DATA_VERSION})`);
  let { v, data } = f; while (v < DATA_VERSION) data = MIGRATE[v++](data); return data;
}

export class Disk {
  constructor({ dir, log = () => {}, maxBytes = 8 << 20 }) { Object.assign(this, { dir, log, maxBytes }); }
  path(...p) { return join(this.dir, ...p); }

  /** Reads everything. check(data) cleans a gulf or throws. Throws a StoreError when going on could destroy good data. `spare`: the gulf comes from its second copy, which may be older. */
  open(check = d => d) {
    this.modern(); for (const d of ['', 'gulfs']) mkdirSync(this.path(d), { recursive: true, mode: 0o700 }); this.lock();
    try {
      this.sweep(this.dir); const gulfs = [], names = new Set(readdirSync(this.path('gulfs')).filter(f => /\.json(\.bak)?$/.test(f)).map(f => f.replace(/\.json(\.bak)?$/, '')));
      for (const id of names) if (SAFE_ID.test(id)) { const d = this.read(this.path('gulfs', `${id}.json`), 'golfo', check); if (d) gulfs.push(d); }
      const server = this.read(this.path('server.json'), 'server'); if (!server && gulfs.length) throw new StoreError('manca server.json, o non si legge: senza la sua chiave i sindaci perderebbero le città. Rimettilo da una copia.'); return { server, gulfs };
    } catch (e) { this.unlock(); throw e; }
  }
  /** The server of before kept the gulf in regions/ and copies of the cities in visits/. It is not converted, and nothing in it is touched. */
  modern() {
    for (const d of ['regions', 'visits']) if (existsSync(this.path(d))) {
      if (readdirSync(this.path(d)).length) throw new StoreError(`la cartella ${this.dir} è di una versione vecchia del server (contiene ${d}/) e questa non la sa leggere. Non ho toccato nulla: indica una cartella nuova con --data o REGION_DATA. Le città si riportano dal browser, o da un file esportato.`);
    } for (const d of ['regions', 'visits']) if (existsSync(this.path(d))) rmdirSync(this.path(d)); // empty ones were made by a server that never had a gulf
  }
  /** Two servers on the same folder would overwrite each other. In a container the number is always the same, so there it only helps against a second process beside it. */
  lock() {
    const f = this.path('lock'); let pid = 0; try { pid = +readFileSync(f, 'utf8'); } catch { /* free */ }
    if (pid && pid !== process.pid) { let alive = true; try { process.kill(pid, 0); } catch (e) { alive = e.code === 'EPERM'; } if (alive) try { alive = /node/.test(readFileSync(`/proc/${pid}/cmdline`, 'utf8')); } catch { /* not Linux: believe the number */ } if (alive) throw new StoreError(`un altro server (processo ${pid}) usa già ${this.dir}`); }
    writeFileSync(f, String(process.pid), { mode: 0o600 }); this.locked = true;
  }
  unlock() { if (this.locked) { rmSync(this.path('lock'), { force: true }); this.locked = false; } }
  sweep(dir) { for (const f of readdirSync(dir, { withFileTypes: true })) if (f.isDirectory()) this.sweep(join(dir, f.name)); else if (f.name.endsWith('.tmp')) rmSync(join(dir, f.name), { force: true }); }
  read(file, what, check = d => d) {
    for (const f of [file, `${file}.bak`]) {
      if (!existsSync(f)) continue; const spare = f !== file;
      try { const d = check(parse(readFileSync(f, 'utf8'), what), spare); if (spare) this.log(`${file}: usata la copia di riserva`); return d; } catch (e) { if (e instanceof StoreError || e.code) throw e instanceof StoreError ? e : new StoreError(`${f}: ${e.code}`); this.log(`${f} è rovinato: ${e.message.slice(0, 80)}`); try { renameSync(f, `${f}.rovinato-${Date.now()}`); } catch { /* it stays where it is */ } }
    }
    return null;
  }
  async write(file, what, data) {
    const text = JSON.stringify({ format: FORMAT, kind: what, v: DATA_VERSION, saved: new Date().toISOString(), data }); if (text.length > this.maxBytes) throw Object.assign(new Error('troppo grande'), { code: 'TOOBIG' });
    await writeWhole(file, text); return text.length;
  }
  saveServer(data) { return this.write(this.path('server.json'), 'server', data); }
  async saveGulf(id, data) { if (!SAFE_ID.test(id)) throw new Error('id non valido'); return this.write(this.path('gulfs', `${id}.json`), 'golfo', data); }
  async removeGulf(id) { if (SAFE_ID.test(id)) for (const f of [`${id}.json.bak`, `${id}.json`]) await rm(this.path('gulfs', f), { force: true }); }
  /** A second copy, made now and then: it helps only if the disk itself spoils a file. */
  async backup() {
    const files = [this.path('server.json'), ...(await readdir(this.path('gulfs'))).filter(f => f.endsWith('.json')).map(f => this.path('gulfs', f))];
    for (const f of files) try { const t = `${f}.bak.${process.pid}.tmp`; await copyFile(f, t); await rename(t, `${f}.bak`); } catch (e) { if (e.code !== 'ENOENT') this.log(`copia di riserva non riuscita: ${e.code}`); }
  }
}

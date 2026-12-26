// What stays on disk. Every file is written beside the old one and then takes its place, after the disk has confirmed: a crash leaves the old or the new, never half.
//   server.json            key for the internal ids, invitation, mayors of the "local" mode
//   regions/<id>.json      one region with its revision and the results already given
//   visits/<region>/<city>.gz   the last published copy of a city, compressed
import { open, rename, rm, mkdir, copyFile, readdir } from 'node:fs/promises';
import { mkdirSync, readFileSync, writeFileSync, readdirSync, statSync, rmSync, existsSync, renameSync } from 'node:fs';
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
  const f = JSON.parse(text); if (f?.format !== FORMAT || f.kind !== what || !Number.isInteger(f.v) || !f.data || typeof f.data !== 'object') throw new Error('non è un file della regione');
  if (f.v > DATA_VERSION) throw new StoreError(`dati scritti da una versione più nuova (${f.v}, qui si arriva a ${DATA_VERSION})`);
  let { v, data } = f; while (v < DATA_VERSION) data = MIGRATE[v++](data); return data;
}

export class Store {
  constructor({ dir, log = () => {}, maxRegionBytes = 4 << 20, maxVisitsBytes = 512 << 20 }) { Object.assign(this, { dir, log, maxRegionBytes, maxVisitsBytes }); this.visits = new Map(); this.visitBytes = 0; }
  path(...p) { return join(this.dir, ...p); }

  /** Reads everything. Throws a StoreError when going on could destroy good data. */
  open(check = d => d) {
    for (const d of ['', 'regions', 'visits']) mkdirSync(this.path(d), { recursive: true, mode: 0o700 });
    this.lock(); this.sweep(this.dir);
    const regions = [], names = new Set(readdirSync(this.path('regions')).filter(f => /\.json(\.bak)?$/.test(f)).map(f => f.replace(/\.json(\.bak)?$/, '')));
    for (const id of names) if (SAFE_ID.test(id)) { const d = this.read(this.path('regions', `${id}.json`), 'region', check); if (d) regions.push(d); }
    const server = this.read(this.path('server.json'), 'server'); if (!server && regions.length) throw new StoreError('manca server.json, o non si legge: senza la sua chiave i sindaci perderebbero le città. Rimettilo da una copia.');
    for (const r of readdirSync(this.path('visits'))) { let files; try { files = readdirSync(this.path('visits', r)); } catch { continue; } for (const f of files) if (f.endsWith('.gz')) { const s = statSync(this.path('visits', r, f)); this.count(`${r}/${f.slice(0, -3)}`, s.size, s.mtimeMs); } }
    return { server, regions };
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
      if (!existsSync(f)) continue;
      try { const d = check(parse(readFileSync(f, 'utf8'), what)); if (f !== file) { this.log(`${file}: usata la copia di riserva`); } return d; } catch (e) { if (e instanceof StoreError || e.code) throw e instanceof StoreError ? e : new StoreError(`${f}: ${e.code}`); this.log(`${f} è rovinato: ${e.message.slice(0, 80)}`); try { renameSync(f, `${f}.rovinato-${Date.now()}`); } catch { /* it stays where it is */ } }
    }
    return null;
  }
  async write(file, what, data) {
    const text = JSON.stringify({ format: FORMAT, kind: what, v: DATA_VERSION, saved: new Date().toISOString(), data }); if (text.length > this.maxRegionBytes) throw Object.assign(new Error('troppo grande'), { code: 'TOOBIG' });
    await writeWhole(file, text); return text.length;
  }
  saveServer(data) { return this.write(this.path('server.json'), 'server', data); }
  async saveRegion(id, data) { if (!SAFE_ID.test(id)) throw new Error('id non valido'); return this.write(this.path('regions', `${id}.json`), 'region', data); }
  /** A second copy, made now and then: it helps only if the disk itself spoils a file. */
  async backup() {
    const files = [this.path('server.json'), ...(await readdir(this.path('regions'))).filter(f => f.endsWith('.json')).map(f => this.path('regions', f))];
    for (const f of files) try { const t = `${f}.bak.${process.pid}.tmp`; await copyFile(f, t); await rename(t, `${f}.bak`); } catch (e) { if (e.code !== 'ENOENT') this.log(`copia di riserva non riuscita: ${e.code}`); }
  }
  async removeRegion(id) { if (!SAFE_ID.test(id)) return; for (const f of [`${id}.json`, `${id}.json.bak`]) await rm(this.path('regions', f), { force: true }); for (const k of [...this.visits.keys()]) if (k.startsWith(id + '/')) this.uncount(k); await rm(this.path('visits', id), { recursive: true, force: true }); }

  count(key, size, at) { this.uncount(key); this.visits.set(key, { size, at }); this.visitBytes += size; }
  uncount(key) { const v = this.visits.get(key); if (v) { this.visitBytes -= v.size; this.visits.delete(key); } }
  visitFile(region, city) { return SAFE_ID.test(region) && SAFE_ID.test(city) && this.visits.has(`${region}/${city}`) ? this.path('visits', region, `${city}.gz`) : null; }
  async saveVisit(region, city, data) {
    if (!SAFE_ID.test(region) || !SAFE_ID.test(city)) throw new Error('id non valido'); await mkdir(this.path('visits', region), { recursive: true, mode: 0o700 });
    await writeWhole(this.path('visits', region, `${city}.gz`), data); this.count(`${region}/${city}`, data.length, Date.now());
    while (this.visitBytes > this.maxVisitsBytes && this.visits.size > 1) { const [old] = [...this.visits].reduce((a, b) => (b[1].at < a[1].at ? b : a)); await this.dropVisit(...old.split('/')); this.log('spazio delle visite finito: tolta la copia più vecchia'); }
  }
  async dropVisit(region, city) { if (!SAFE_ID.test(region) || !SAFE_ID.test(city)) return; this.uncount(`${region}/${city}`); await rm(this.path('visits', region, `${city}.gz`), { force: true }); }
}

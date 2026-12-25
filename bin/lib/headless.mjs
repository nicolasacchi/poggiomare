// A city without a window: it lives in a file, or in a folder of saves.
import { readFileSync, writeFileSync, renameSync, mkdirSync, readdirSync, statSync, lstatSync, existsSync, realpathSync, rmSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { homedir } from 'node:os';
import { Game } from '../../src/core/game.js';
import { CityApi, ApiError, REGISTRY, slug, metaOf } from '../../src/api/index.js';
import { journalOf } from '../../src/api/journal.js';

export const savesFolder = () => resolve(process.env.POGGIOMARE_SAVES || join(process.env.XDG_DATA_HOME || join(homedir(), '.local', 'share'), 'poggiomare', 'saves'));
const ID = /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,59}$/, MAX = 60 << 20, KEEP = 100;
/** All or nothing: the old file stays until the new one is complete. A stray temporary file is removed, never written through. */
export const writeSafely = (file, text, mode) => { mkdirSync(dirname(file), { recursive: true }); const tmp = `${file}.${process.pid}.tmp`; try { rmSync(tmp, { force: true }); writeFileSync(tmp, text, { flag: 'wx', ...(mode ? { mode } : {}) }); renameSync(tmp, file); } catch (e) { rmSync(tmp, { force: true }); throw e; } };
/** Reads a city, or explains in words why it cannot. */
export function readCity(file) {
  let text; try { if (statSync(file).size > MAX) throw new Error('è troppo grande'); text = readFileSync(file, 'utf8'); } catch (e) { throw new Error(`Non riesco a leggere ${file}: ${e.code === 'ENOENT' ? 'il file non esiste' : e.code || e.message}`); }
  let data; try { data = JSON.parse(text); } catch { throw new Error(`${file} non è una città di Poggiomare (non è JSON valido)`); } // the reason would quote the content
  try { const g = Game.load(data); if (!g) throw new Error('vuoto'); return g; } catch (e) { throw new Error(`${file} non è una città di Poggiomare (${e.message})`); }
}
/** Saves by name inside one folder and nowhere else: a name is letters, digits and dashes, so it cannot climb out. */
export function folderHost({ folder, get, set, onSave = () => {} }) {
  const at = id => { if (!ID.test(id)) throw new Error('nome non valido'); return join(folder, `${id}.json`); }, plain = f => { try { return lstatSync(f).isFile(); } catch { return false; } }; // a link could point anywhere
  const names = () => { try { return readdirSync(folder).filter(f => f.endsWith('.json') && ID.test(f.slice(0, -5)) && plain(join(folder, f))); } catch { return []; } };
  return {
    kind: 'cartella', newGame(o) { const g = Game.create(o); set(g); return g; }, load(id) { const f = at(id); if (!plain(f)) return null; let g; try { g = readCity(f); } catch { throw new ApiError('refused', `Il salvataggio «${id}» è rovinato e non si può aprire.`, 'Scegline un altro fra quelli elencati da saves.'); } set(g); return g; },
    save(id = slug(get().state.name)) {
      const all = names(); if (all.length >= KEEP && !all.includes(`${id}.json`)) throw new ApiError('busy', `Ci sono già ${KEEP} salvataggi.`, 'Riusa uno dei nomi elencati da saves.');
      try { writeSafely(at(id), JSON.stringify(get().save())); } catch (e) { throw new ApiError('refused', `Il salvataggio non è riuscito (${e.code || 'errore del disco'}).`, 'La città non è cambiata. Chi gestisce il computer controlli spazio e permessi della cartella dei salvataggi.'); } onSave(id); return { id };
    },
    saves() { return names().map(f => ({ id: f.slice(0, -5), file: join(folder, f), at: statSync(join(folder, f)).mtime })).sort((a, b) => b.at - a.at).slice(0, 60).map(({ id, file, at }) => { let meta = {}; try { if (statSync(file).size < MAX) meta = metaOf(JSON.parse(readFileSync(file, 'utf8')).state); } catch { meta = { damaged: true }; } return { id, saved_at: at.toISOString(), ...meta }; }); },
  };
}
const wait = ms => new Promise(r => setTimeout(r, ms));
/** One writer at a time on a city file, also among processes. A lock left by a process that is gone is taken over. */
async function locked(file, fn, patience = 15000) {
  const lock = `${file}.lock`, t = Date.now(); mkdirSync(dirname(file), { recursive: true });
  for (;;) { try { writeFileSync(lock, String(process.pid), { flag: 'wx' }); break; } catch (e) { if (e.code !== 'EEXIST') throw e; } let alive = true; try { const p = +readFileSync(lock, 'utf8'); if (p) process.kill(p, 0); else if (Date.now() - statSync(lock).mtimeMs > 5000) alive = false; } catch (e) { alive = e.code === 'EPERM' || e.code === 'ENOENT'; } if (!alive) { rmSync(lock, { force: true }); continue; }
    if (Date.now() - t > patience) throw new ApiError('busy', 'Un altro programma sta lavorando sulla stessa città.', 'Riprova tra poco, oppure usate tutti lo stesso «serve --city».'); await wait(40); }
  try { return await fn(); } finally { rmSync(lock, { force: true }); }
}
/** The backend for commands that work on a file. Every change is written back, and what others have written meanwhile is read again first. */
export function headless({ file, actor = 'cli', folder = savesFolder(), keep = true, patience }) {
  if (file) { file = resolve(file); try { file = realpathSync(file); } catch { /* not there yet */ } } // the file a link points to, never the link
  const stamp = () => { try { const s = statSync(file); return `${s.ino}:${s.size}:${s.mtimeMs}`; } catch { return null; } }; let seen = file && stamp(), game = seen ? readCity(file) : null, off = null; const subs = new Set(), listen = () => { off?.(); off = game ? journalOf(game).subscribe(e => { for (const f of subs) f(e); }) : null; }; listen();
  let tail = Promise.resolve(); const queue = fn => { const run = tail.then(fn); tail = run.catch(() => {}); return run; };
  const set = g => { game = g; listen(); }, api = new CityApi(null, { actor, patience, getGame: () => game, host: folderHost({ folder, get: () => game, set }) });
  return {
    kind: 'file', get game() { return game; }, describe: () => CityApi.describe(), onEvent(f) { subs.add(f); return () => subs.delete(f); }, status: () => ({ mode: 'file', page: false, city: game ? game.state.name : null }), close() {},
    async call(name, input, who, o) {
      const c = typeof name === 'string' && Object.hasOwn(REGISTRY, name) ? REGISTRY[name] : null, act = async () => {
        const now = file ? stamp() : null; if (now && now !== seen) { try { set(readCity(file)); seen = now; } catch (e) { return { ok: false, command: name, error: { code: 'refused', message: 'Il file della città è cambiato e non si riesce a rileggere.', hint: e.message } }; } }
        const r = await (who ? api.as(who) : api).call(name, input, o); if (!(keep && file && game && c?.kind === 'write' && (r.ok || r.data))) return r;
        try { writeSafely(file, JSON.stringify(game.save())); seen = stamp(); } catch (e) { return { ok: false, command: name, error: { code: 'not_saved', message: `Fatto, ma il file della città non si può scrivere (${e.code || e.message}): la modifica andrà persa.`, hint: 'Chi gestisce il computer controlli spazio e permessi, poi ripeti il comando.' } }; } return r;
      };
      if (c?.immediate && api.room.running) return (who ? api.as(who) : api).call(name, input, o); // stops the advance that holds the file, which will save
      if (!file || !keep || c?.kind !== 'write') return act(); return queue(() => locked(file, act).catch(e => { if (e instanceof ApiError) return { ok: false, command: name, error: { code: e.code, message: e.message, hint: e.hint } }; throw e; }));
    },
  };
}

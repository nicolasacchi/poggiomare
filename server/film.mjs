// The file of the film of a city (docs/VITA.md, 7): cities/<id>/film.reel, beside the saves and never inside them. It is added to once a month of the calendar and read whole.
// What the records say is made and read by src/core/life/film.js: here they are bytes with a day.
//   file    'PGFILM1\n', then records one after the other      record   length u32, crc32 u32, day i32, whole u8, bytes (little endian; the crc covers day, whole and bytes)
// A record cut short by a crash is at the end, does not match its crc and is taken away at the next opening: it costs a month of film, never the city. For the same reason nothing here waits for the disk to confirm.
import { open, readFile, rm, truncate } from 'node:fs/promises';
import { crc32, deflateRaw, inflateRawSync, constants } from 'node:zlib';
import { promisify } from 'node:util';
import { writeWhole } from './disk.mjs';
import * as codec from '../src/core/life/film.js';
import { PLAIN, SQUEEZED, RECORD_BYTES } from '../src/core/life/film-codec.js';

export const HEAD = Buffer.from('PGFILM1\n'), PLATE = 13, FILM_BYTES = 2 << 20, FRAME_BYTES = 1 << 20;
/** One record, ready for the disk. */
export function plate({ day, whole, bytes }) { const b = Buffer.alloc(PLATE + bytes.length); b.writeUInt32LE(bytes.length, 0); b.writeInt32LE(day, 8); b[12] = whole ? 1 : 0; b.set(bytes, PLATE); b.writeUInt32LE(crc32(b.subarray(8)), 4); return b; }
const press = promisify(deflateRaw), breath = () => new Promise(r => setImmediate(r));
/** A record as it goes to the disk: SQUEEZED and then the raw deflate of the plain one. Whatever is not a plain record of film-codec.js, or would not get smaller, stays as it is. */
export async function squeeze(bytes) { if (bytes[0] !== PLAIN || bytes.length < 24) return bytes; const z = await press(bytes, { level: 7, strategy: constants.Z_DEFAULT_STRATEGY }); return z.length + 1 < bytes.length ? Buffer.concat([Buffer.from([SQUEEZED]), z]) : bytes; }
/** The other way round, or null for one that lies. */
export function unsqueeze(bytes) { if (bytes[0] !== SQUEEZED) return bytes; try { return inflateRawSync(bytes.subarray(1), { maxOutputLength: RECORD_BYTES }); } catch { return null; } }
/** The good records of a file, in order, and where they end. Works on whatever bytes: what does not fit is where reading stops. */
export function plates(buf) {
  const list = []; if (buf.length < HEAD.length || !buf.subarray(0, HEAD.length).equals(HEAD)) return { list, end: 0 }; let at = HEAD.length;
  while (at + PLATE <= buf.length) { const n = buf.readUInt32LE(at), end = at + PLATE + n; if (n > FRAME_BYTES || end > buf.length || crc32(buf.subarray(at + 8, end)) !== buf.readUInt32LE(at + 4)) break; const day = buf.readInt32LE(at + 8); if (list.length && day <= list.at(-1).day) break; list.push({ day, whole: buf[at + 12] === 1, at, bytes: buf.subarray(at + PLATE, end) }); at = end; }
  return { list, end: at };
}

export class Films {
  /** most: bytes of one film; thin(records, bytes): which to give up, see film.js. */
  constructor({ vault, log = () => {}, most = FILM_BYTES, thin = codec.thin }) { Object.assign(this, { vault, log, most, thin }); this.known = new Map(); }
  file(id) { return this.vault.path(id, 'film.reel'); }
  /** What is on the disk, brought back to the last good record. */
  async look(id) {
    const old = this.known.get(id); if (old) return old; let buf; try { buf = await readFile(this.file(id)); } catch (e) { if (e.code !== 'ENOENT') throw e; buf = Buffer.alloc(0); }
    const { list, end } = plates(buf); if (end < buf.length) { this.log(`città ${id}: film tagliato all'ultima ripresa buona`); if (end) await truncate(this.file(id), end); else await rm(this.file(id), { force: true }); }
    const k = { size: end, marks: list.map(({ day, at }) => ({ day, at })) }; this.known.set(id, k); return k;
  }
  /** Adds a record. A city that has gone back to an older version films again from there: what came after that day is dropped. */
  append(id, { day, whole, bytes }) {
    return this.vault.queue(async () => {
      if (!this.vault.metas.has(id) || !Number.isInteger(day) || !(bytes?.length > 0)) return; bytes = await squeeze(bytes); if (bytes.length > FRAME_BYTES) throw new Error('ripresa troppo grande'); const k = await this.look(id);
      try {
        const cut = k.marks.findIndex(m => m.day >= day); if (cut >= 0) { k.size = k.marks[cut].at; k.marks.length = cut; await truncate(this.file(id), k.size); }
        const p = plate({ day, whole, bytes }), h = await open(this.file(id), 'a', 0o600); try { if (!k.size) { await h.write(HEAD); k.size = HEAD.length; } await h.write(p); } finally { await h.close(); }
        k.marks.push({ day, at: k.size }); k.size += p.length; if (k.size > this.most) await this.shorten(id);
      } catch (e) { this.known.delete(id); throw e; }
    });
  }
  /** Makes room: the older the sparser (film.js), a level at a time and never holding the thread for more than a few milliseconds. */
  async shorten(id) {
    const { list } = plates(await readFile(this.file(id))), size = l => l.reduce((n, q) => n + PLATE + q.bytes.length, HEAD.length); let keep = this.thin === codec.thin ? await this.sparse(list, this.most * 0.75) : this.thin(list, this.most * 0.75);
    if (size(keep) > this.most) { while (keep.length && (size(keep) > this.most * 0.75 || !keep[0].whole)) keep = keep.slice(1); } // whoever thins did not manage: the oldest go, and the film starts from a whole picture
    await this.rewrite(id, keep);
  }
  async sparse(list, most) {
    let best = list, t = performance.now(), size = 0; const late = t + 8000; const rest = async () => { if (performance.now() - t > 6) { await breath(); t = performance.now(); } }, open = []; for (const q of list) { const bytes = unsqueeze(q.bytes); if ((size += bytes?.length ?? 0) > 96 << 20) return list; if (bytes) open.push({ day: q.day, whole: q.whole, bytes }); await rest(); } // a true film is a tenth of that
    for (const level of codec.SPARSE) {
      const it = codec.thinSteps(open, level); let r; do { r = it.next(); await rest(); if (performance.now() > late) return best; } while (!r.done); if (!r.value) return best; const l = []; let n = HEAD.length; for (const q of r.value) { const bytes = await squeeze(q.bytes); l.push({ ...q, bytes }); n += PLATE + bytes.length; await rest(); } best = l; if (n <= most) break;
    } return best;
  }
  async rewrite(id, list) { await writeWhole(this.file(id), Buffer.concat([HEAD, ...list.map(plate)])); this.known.delete(id); await this.look(id); }
  /** The whole film as bytes, or null when there is none. */
  read(id) { return this.vault.queue(async () => { const k = await this.look(id); if (!k.size) return null; return (await readFile(this.file(id))).subarray(0, k.size); }); }
  /** A film that arrives with a city: only its good records. False when there are none. */
  bring(id, buf) { return this.vault.queue(async () => { const { list } = plates(Buffer.from(buf)); let n = list.reduce((s, q) => s + PLATE + q.bytes.length, HEAD.length); while (list.length && (!list[0].whole || n > this.most)) n -= PLATE + list.shift().bytes.length; /* no film of ours is larger: the oldest go, without a thought */ if (!list.length || !this.vault.metas.has(id)) return false; await this.rewrite(id, list); return true; }); }
  /** Taken away, for good. With a deleted city the whole folder goes. */
  remove(id) { return this.vault.queue(async () => { this.known.delete(id); await rm(this.file(id), { force: true }); }); }
  forget(id) { this.known.delete(id); }
}

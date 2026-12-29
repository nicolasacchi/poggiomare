// The file of a film as the server gives it (server/film.mjs), opened in the page: the records one after the other, each unsqueezed by the browser. Whatever does not fit is where reading stops; how much
// is opened has a ceiling, whatever the bytes say.
import { SQUEEZED, RECORD_BYTES } from '../../core/life/film-codec.js';
const HEAD = 'PGFILM1\n', PLATE = 13, WHOLE_FILE = 96 << 20;

async function inflate(b, most) {
  const it = new Blob([b]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader(), parts = []; let n = 0; for (;;) { const { done, value } = await it.read(); if (done) break; n += value.length; if (n > most) { it.cancel().catch(() => {}); return null; } parts.push(value); }
  if (parts.length === 1) return parts[0]; const out = new Uint8Array(n); n = 0; for (const p of parts) { out.set(p, n); n += p.length; } return out;
}
/** [{ day, whole, bytes }], ready for reel(). say(0..1): how far it is. */
export async function openFilm(file, say = () => {}) {
  const v = new DataView(file.buffer, file.byteOffset, file.byteLength), raw = []; if (file.length < 8 || String.fromCharCode(...file.subarray(0, 8)) !== HEAD) return [];
  for (let at = 8; at + PLATE <= file.length;) { const n = v.getUint32(at, true), end = at + PLATE + n; if (end > file.length) break; raw.push({ day: v.getInt32(at + 8, true), whole: v.getUint8(at + 12) === 1, bytes: file.subarray(at + PLATE, end) }); at = end; }
  let left = WHOLE_FILE; const out = [], LOT = 24; for (let k = 0; k < raw.length && left > 0; k += LOT) {
    const lot = await Promise.all(raw.slice(k, k + LOT).map(async q => ({ ...q, bytes: q.bytes[0] === SQUEEZED ? await inflate(q.bytes.subarray(1), Math.min(left, RECORD_BYTES)).catch(() => null) : q.bytes }))); for (const q of lot) { left -= q.bytes?.length ?? 0; out.push({ ...q, bytes: q.bytes ?? new Uint8Array() }); } say(Math.min(1, (k + LOT) / raw.length));
  } return out;
}
export function base64(b) { let s = ''; for (let k = 0; k < b.length; k += 8190) s += btoa(String.fromCharCode(...b.subarray(k, k + 8190))); return s; }

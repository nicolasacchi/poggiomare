// The server side of a WebSocket (RFC 6455), only what a single trusted page needs: text messages, ping and close, with a ceiling on size.
// Compression (RFC 7692, permessage-deflate) only where accept() is told so, and always without memory of the messages before: one squeezed message serves every listener.
import { createHash } from 'node:crypto';
import { deflateRaw, deflateRawSync, inflateRawSync, constants as Z } from 'node:zlib';
const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
/** Whether what has just come ends with the goodbye of a client: a masked close frame of up to 125 bytes. */
const farewell = d => { for (let n = 0; n <= 125 && d.length >= n + 6; n++) { const at = d.length - n - 6; if (d[at] === 0x88 && d[at + 1] === (0x80 | n)) return true; } return false; };
const TAIL = Buffer.from([0, 0, 255, 255]), framed = new WeakMap(); // framed: a squeezed message is wrapped once for all its listeners
const frame = (op, data) => { const n = data.length, head = n < 126 ? Buffer.from([0x80 | op, n]) : n < 65536 ? Buffer.from([0x80 | op, 126, n >> 8, n & 255]) : Buffer.alloc(10); if (n >= 65536) { head[0] = 0x80 | op; head[1] = 127; head.writeBigUInt64BE(BigInt(n), 2); } return Buffer.concat([head, data]); };
export const wantsSocket = req => /(^|,\s*)websocket(,|$)/i.test(req.headers.upgrade || '') && req.headers['sec-websocket-version'] === '13' && /^[A-Za-z0-9+/]{22}==$/.test(req.headers['sec-websocket-key'] || '');

/** A text ready for sendCompressed() of any number of lines; it can be made in a worker. */
export function squeeze(text, level = 3) { const z = deflateRawSync(text, { level, finishFlush: Z.Z_SYNC_FLUSH }); return z.subarray(0, z.length - 4); }
/** The same beside the thread, for long texts. */
export const squeezeLater = (text, level = 3) => new Promise((ok, no) => deflateRaw(text, { level, finishFlush: Z.Z_SYNC_FLUSH }, (e, z) => (e ? no(e) : ok(z.subarray(0, z.length - 4)))));
/** Back to text, for a line that did not offer compression. Throws when it would be longer than max bytes, without opening more than that. */
export function unsqueeze(z, max = 500 << 20) { return inflateRawSync(Buffer.concat([z, TAIL]), { finishFlush: Z.Z_SYNC_FLUSH, maxOutputLength: max }).toString('utf8'); }
/** The answer to the compressions the other side offers, or null. An offer with a word we do not know, or that wants a smaller window than ours, is passed over as the standard asks. */
export function deflateAnswer(header) {
  for (const offer of String(header || '').slice(0, 2000).split(',')) {
    const [name, ...params] = offer.split(';').map(q => q.trim()); if (name !== 'permessage-deflate') continue; const seen = new Set(); let ok = true, full = false;
    for (const p of params) {
      const [k, v] = p.split('=').map(q => q.trim().replace(/^"(.*)"$/, '$1')); if (seen.has(k)) ok = false; seen.add(k);
      if (k === 'server_no_context_takeover' || k === 'client_no_context_takeover') ok &&= v === undefined; else if (k === 'client_max_window_bits') ok &&= v === undefined || /^([89]|1[0-5])$/.test(v); else if (k === 'server_max_window_bits') { ok &&= v === '15'; full = true; } else ok = false;
    }
    if (ok) return `permessage-deflate; server_no_context_takeover; client_no_context_takeover${full ? '; server_max_window_bits=15' : ''}`;
  }
  return null;
}

/** Completes the handshake and returns { send(text), ping(), close(code, reason), drop(), waiting, onmessage, onclose, onpong, onping, ondrain, deflate, sendCompressed(z) }.
 *  deflate: true asks for compression; ws.deflate says whether the other side takes it. Only then may sendCompressed(squeeze(text)) be used; send() always sends plain text.
 *  maxBytes is the ceiling of a message both as it arrives and once opened.
 *  waiting is how many bytes the other side has not taken yet; ondrain says that they are gone. */
export function accept(req, socket, head, { protocol, maxBytes = 8 << 20, deflate = false } = {}) {
  const agreed = deflate ? deflateAnswer(req.headers['sec-websocket-extensions']) : null;
  const key = createHash('sha1').update(req.headers['sec-websocket-key'] + GUID).digest('base64');
  socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${key}\r\n${agreed ? `Sec-WebSocket-Extensions: ${agreed}\r\n` : ''}${protocol ? `Sec-WebSocket-Protocol: ${protocol}\r\n` : ''}\r\n`); socket.setNoDelay(true); socket.setTimeout(0);
  let chunks = [], size = 0, parts = [], total = 0, open = true, closing = false; const ws = { deflate: !!agreed, onmessage() {}, onclose() {}, onpong() {}, onping() {}, ondrain() {}, get waiting() { return socket.writableLength; } };
  const gone = (code, reason) => { if (!open) return; open = false; ws.onclose(code, reason); };
  ws.send = text => { if (open && !closing) socket.write(frame(1, Buffer.from(text))); };
  ws.sendCompressed = z => { if (!agreed) throw new Error('compression was not agreed on this line'); if (!open || closing) return; let f = framed.get(z); if (!f) { f = frame(1, Buffer.isBuffer(z) ? z : Buffer.from(z.buffer, z.byteOffset, z.byteLength)); f[0] |= 0x40; framed.set(z, f); } socket.write(f); };
  ws.ping = () => { if (open && !closing) socket.write(frame(9, Buffer.alloc(0))); };
  /** Says goodbye and waits for the other side to say it too: shutting the line right behind the last messages makes some clients lose the reason. */
  ws.close = (code = 1000, reason = '', answered = false) => { if (!open || closing) return; closing = true; const r = Buffer.from(reason).subarray(0, 120), b = Buffer.alloc(2 + r.length); b.writeUInt16BE(code); r.copy(b, 2); socket.write(frame(8, b)); if (answered) socket.end(); setTimeout(() => socket.destroy(), 2000).unref(); gone(code, reason); };
  ws.drop = () => { socket.destroy(); gone(1006, ''); };
  const take = n => { const all = chunks.length === 1 ? chunks[0] : Buffer.concat(chunks), out = all.subarray(0, n), rest = all.subarray(n); chunks = rest.length ? [rest] : []; size -= n; return out; }; let need = null, packed = false;
  const read = () => {
    while (open && !closing) {
      if (!need) {
        if (size < 2) return; if (chunks.length > 1) chunks = [Buffer.concat(chunks)]; const b = chunks[0], op = b[0] & 15, fin = !!(b[0] & 128), l7 = b[1] & 127, more = l7 === 126 ? 2 : l7 === 127 ? 8 : 0;
        if (b[0] & 0x30 || (b[0] & 0x40 && (!agreed || op !== 1)) || !(b[1] & 128)) return ws.close(1002, 'cornice non valida'); if (op >= 8 && (!fin || l7 > 125)) return ws.close(1002, 'controllo non valido'); if (size < 2 + more + 4) return;
        const n = more === 2 ? b.readUInt16BE(2) : more === 8 ? Number(b.readBigUInt64BE(2)) : l7; if (n + total > maxBytes) return ws.close(1009, 'messaggio troppo grande'); const h = take(6 + more); need = { op, fin, n, zip: !!(b[0] & 0x40), mask: h.subarray(2 + more) };
      }
      if (size < need.n) return; const { op, fin, n, mask, zip } = need, data = Buffer.from(n ? take(n) : []); need = null; for (let i = 0; i < n; i++) data[i] ^= mask[i & 3];
      if (op === 8) { const code = n >= 2 ? data.readUInt16BE(0) : 1005; ws.close(code === 1005 ? 1000 : code, '', true); return; } if (op === 9) { ws.onping(); if (open && !closing && socket.writableLength < 65536) socket.write(frame(10, data)); continue; } if (op === 10) { ws.onpong(); continue; }
      if (op === 2 || (op === 1 && parts.length) || (op === 0 && !parts.length) || op > 2) return ws.close(1003, 'solo testo'); if (op === 1) packed = zip; parts.push(data); total += n; if (parts.length > 4096) return ws.close(1009, 'troppi frammenti');
      if (fin) { const all = Buffer.concat(parts); parts = []; total = 0; let t; if (!packed) t = all.toString('utf8'); else try { t = unsqueeze(all, maxBytes); } catch (e) { return e.code === 'ERR_BUFFER_TOO_LARGE' ? ws.close(1009, 'messaggio troppo grande') : ws.close(1007, 'compressione non valida'); } ws.onmessage(t); }
    }
  };
  socket.on('drain', () => { if (open) ws.ondrain(); });
  socket.on('data', d => { if (closing) { if (farewell(d)) socket.end(); return; } if (!open) return; chunks.push(d); size += d.length; if (size > maxBytes + 64) return ws.close(1009, 'messaggio troppo grande'); read(); }); socket.on('close', () => gone(1006, '')); socket.on('error', () => { socket.destroy(); gone(1006, ''); });
  if (head?.length) { chunks.push(head); size += head.length; setImmediate(read); }
  return ws;
}

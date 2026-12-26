// The server side of a WebSocket (RFC 6455), only what a single trusted page needs: text messages, ping and close, with a ceiling on size.
import { createHash } from 'node:crypto';
const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const frame = (op, data) => { const n = data.length, head = n < 126 ? Buffer.from([0x80 | op, n]) : n < 65536 ? Buffer.from([0x80 | op, 126, n >> 8, n & 255]) : Buffer.alloc(10); if (n >= 65536) { head[0] = 0x80 | op; head[1] = 127; head.writeBigUInt64BE(BigInt(n), 2); } return Buffer.concat([head, data]); };
export const wantsSocket = req => /(^|,\s*)websocket(,|$)/i.test(req.headers.upgrade || '') && req.headers['sec-websocket-version'] === '13' && /^[A-Za-z0-9+/]{22}==$/.test(req.headers['sec-websocket-key'] || '');

/** Completes the handshake and returns { send(text), ping(), close(code, reason), drop(), waiting, onmessage, onclose, onpong, onping, ondrain }.
 *  waiting is how many bytes the other side has not taken yet; ondrain says that they are gone. */
export function accept(req, socket, head, { protocol, maxBytes = 8 << 20 } = {}) {
  const key = createHash('sha1').update(req.headers['sec-websocket-key'] + GUID).digest('base64');
  socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${key}\r\n${protocol ? `Sec-WebSocket-Protocol: ${protocol}\r\n` : ''}\r\n`); socket.setNoDelay(true); socket.setTimeout(0);
  let chunks = [], size = 0, parts = [], total = 0, open = true, closing = false; const ws = { onmessage() {}, onclose() {}, onpong() {}, onping() {}, ondrain() {}, get waiting() { return socket.writableLength; } };
  const gone = (code, reason) => { if (!open) return; open = false; ws.onclose(code, reason); };
  ws.send = text => { if (open && !closing) socket.write(frame(1, Buffer.from(text))); }; ws.ping = () => { if (open && !closing) socket.write(frame(9, Buffer.alloc(0))); };
  ws.close = (code = 1000, reason = '') => { if (!open || closing) return; closing = true; const r = Buffer.from(reason).subarray(0, 120), b = Buffer.alloc(2 + r.length); b.writeUInt16BE(code); r.copy(b, 2); socket.end(frame(8, b)); setTimeout(() => socket.destroy(), 500).unref(); gone(code, reason); };
  ws.drop = () => { socket.destroy(); gone(1006, ''); };
  const take = n => { const all = chunks.length === 1 ? chunks[0] : Buffer.concat(chunks), out = all.subarray(0, n), rest = all.subarray(n); chunks = rest.length ? [rest] : []; size -= n; return out; }; let need = null;
  const read = () => {
    while (open && !closing) {
      if (!need) {
        if (size < 2) return; if (chunks.length > 1) chunks = [Buffer.concat(chunks)]; const b = chunks[0], op = b[0] & 15, fin = !!(b[0] & 128), l7 = b[1] & 127, more = l7 === 126 ? 2 : l7 === 127 ? 8 : 0;
        if (b[0] & 0x70 || !(b[1] & 128)) return ws.close(1002, 'cornice non valida'); if (op >= 8 && (!fin || l7 > 125)) return ws.close(1002, 'controllo non valido'); if (size < 2 + more + 4) return;
        const n = more === 2 ? b.readUInt16BE(2) : more === 8 ? Number(b.readBigUInt64BE(2)) : l7; if (n + total > maxBytes) return ws.close(1009, 'messaggio troppo grande'); const h = take(6 + more); need = { op, fin, n, mask: h.subarray(2 + more) };
      }
      if (size < need.n) return; const { op, fin, n, mask } = need, data = Buffer.from(n ? take(n) : []); need = null; for (let i = 0; i < n; i++) data[i] ^= mask[i & 3];
      if (op === 8) { const code = n >= 2 ? data.readUInt16BE(0) : 1005; ws.close(code === 1005 ? 1000 : code); return; } if (op === 9) { ws.onping(); if (open && !closing && socket.writableLength < 65536) socket.write(frame(10, data)); continue; } if (op === 10) { ws.onpong(); continue; }
      if (op === 2 || (op === 1 && parts.length) || (op === 0 && !parts.length) || op > 2) return ws.close(1003, 'solo testo'); parts.push(data); total += n; if (parts.length > 4096) return ws.close(1009, 'troppi frammenti');
      if (fin) { const t = Buffer.concat(parts).toString('utf8'); parts = []; total = 0; ws.onmessage(t); }
    }
  };
  socket.on('drain', () => { if (open) ws.ondrain(); });
  socket.on('data', d => { if (!open || closing) return; chunks.push(d); size += d.length; if (size > maxBytes + 64) return ws.close(1009, 'messaggio troppo grande'); read(); }); socket.on('close', () => gone(1006, '')); socket.on('error', () => { socket.destroy(); gone(1006, ''); });
  if (head?.length) { chunks.push(head); size += head.length; setImmediate(read); }
  return ws;
}

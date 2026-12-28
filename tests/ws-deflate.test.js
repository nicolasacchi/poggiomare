// Compression of the lines (RFC 7692): one squeezed message for every listener, plain text for who does not ask, and a ceiling that a bomb cannot get past. Acceptance test 13 of docs/COMUNE.md.
import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach } from 'vitest';
import { createServer } from 'node:http';
import { connect } from 'node:net';
import { randomBytes } from 'node:crypto';
import { deflateRawSync } from 'node:zlib';
import { accept, wantsSocket, squeeze, unsqueeze, deflateAnswer } from '../bin/lib/ws.mjs';

const CEILING = 64 * 1024, until = async (f, ms = 4000) => { const t = Date.now(); while (!f()) { if (Date.now() - t > ms) throw new Error('too long'); await new Promise(r => setTimeout(r, 5)); } return f(); };
/** A client that speaks frames by hand, to send what no browser would. */
class Raw {
  constructor(port, { ext } = {}) {
    this.buf = Buffer.alloc(0); this.closed = false; this.head = null; this.frames = [];
    const s = this.s = connect(port, '127.0.0.1', () => s.write(`GET / HTTP/1.1\r\nHost: x\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Version: 13\r\nSec-WebSocket-Key: ${randomBytes(16).toString('base64')}\r\n${ext ? `Sec-WebSocket-Extensions: ${ext}\r\n` : ''}\r\n`));
    s.on('data', d => { this.buf = Buffer.concat([this.buf, d]); this.read(); }); s.on('close', () => { this.closed = true; }); s.on('error', () => {});
  }
  read() {
    if (this.head === null) { const k = this.buf.indexOf('\r\n\r\n'); if (k < 0) return; this.head = this.buf.subarray(0, k).toString(); this.buf = this.buf.subarray(k + 4); }
    for (;;) { const b = this.buf; if (b.length < 2) return; let n = b[1] & 127, at = 2; if (n === 126) { if (b.length < 4) return; n = b.readUInt16BE(2); at = 4; } else if (n === 127) { if (b.length < 10) return; n = Number(b.readBigUInt64BE(2)); at = 10; } if (b.length < at + n) return; this.frames.push({ first: b[0], data: b.subarray(at, at + n) }); this.buf = b.subarray(at + n); }
  }
  send(first, data) { const n = data.length, m = randomBytes(4), h = n < 126 ? Buffer.from([first, 128 | n]) : n < 65536 ? Buffer.from([first, 128 | 126, n >> 8, n & 255]) : Buffer.alloc(10); if (n >= 65536) { h[0] = first; h[1] = 255; h.writeBigUInt64BE(BigInt(n), 2); } this.s.write(Buffer.concat([h, m, Buffer.from(data.map((v, i) => v ^ m[i & 3]))])); }
  get code() { const f = this.frames.find(q => (q.first & 15) === 8); return f ? f.data.readUInt16BE(0) : null; }
}
let server, port, lines, option;
beforeAll(async () => { server = createServer(); server.on('upgrade', (req, socket, head) => { if (!wantsSocket(req)) return socket.destroy(); const ws = accept(req, socket, head, { maxBytes: CEILING, ...option }); ws.got = []; ws.onmessage = t => ws.got.push(t); ws.onclose = (code, why) => { ws.ended = [code, why]; }; lines.push(ws); }); await new Promise(r => server.listen(0, '127.0.0.1', r)); port = server.address().port; });
afterAll(() => { server.closeAllConnections?.(); server.close(); });
beforeEach(() => { lines = []; option = { deflate: true }; });

describe('the offer', () => {
  it.each([
    ['permessage-deflate', true], ['permessage-deflate; client_max_window_bits', true], ['x-other, permessage-deflate; client_max_window_bits=12; server_no_context_takeover', true], ['permessage-deflate; server_max_window_bits=10, permessage-deflate', true],
    ['', false], [undefined, false], ['x-webkit-deflate-frame', false], ['permessage-deflate; server_max_window_bits=10', false], ['permessage-deflate; client_max_window_bits=7', false], ['permessage-deflate; unknown=1', false], ['permessage-deflate; client_no_context_takeover; client_no_context_takeover', false],
  ])('%s', (offer, yes) => { const a = deflateAnswer(offer); expect(!!a).toBe(yes); if (yes) expect(a).toMatch(/^permessage-deflate; server_no_context_takeover; client_no_context_takeover$/); });
  it('names the full window when it was asked for', () => { expect(deflateAnswer('permessage-deflate; server_max_window_bits=15')).toContain('server_max_window_bits=15'); });
});

describe('a real client', () => {
  let page, heard; let z; const text = JSON.stringify({ t: 'f', città: 'Poggiomare '.repeat(400) });
  beforeEach(async () => { heard = []; z = squeeze(text); page = new WebSocket(`ws://127.0.0.1:${port}/`); page.onmessage = e => heard.push(e.data); await new Promise((ok, no) => { page.onopen = ok; page.onerror = no; }); await until(() => lines.length); });
  afterEach(() => page.close());
  it('hears why the line closes, also right behind many messages', async () => { let end = null; page.onclose = e => { end = [e.code, e.reason]; }; for (let k = 0; k < 200; k++) lines[0].sendCompressed(z); lines[0].close(4004, 'non più qui'); await until(() => end); expect(end).toEqual([4004, 'non più qui']); expect(heard.length).toBe(200); });
  it('reads the same squeezed message as often as it comes, mixed with plain ones', async () => {
    expect(lines[0].deflate).toBe(true); expect(z.length).toBeLessThan(text.length / 20); lines[0].sendCompressed(z); lines[0].send('chiaro'); lines[0].sendCompressed(new Uint8Array(z)); lines[0].sendCompressed(z); await until(() => heard.length === 4); expect(heard).toEqual([text, 'chiaro', text, text]);
  });
  it('is understood when it squeezes in its turn', async () => { page.send(text); page.send('breve'); page.send(text); await until(() => lines[0].got.length === 3); expect(lines[0].got).toEqual([text, 'breve', text]); });
});

describe('who does not ask, and who was not offered', () => {
  let raw, z;
  beforeEach(() => { z = squeeze('a'.repeat(500)); });
  afterEach(() => raw.s.destroy());
  it('gets plain text and no word about compression', async () => {
    raw = new Raw(port); await until(() => lines.length && raw.head); expect(lines[0].deflate).toBe(false); expect(raw.head).not.toMatch(/extensions/i); expect(() => lines[0].sendCompressed(z)).toThrow(); lines[0].send(unsqueeze(z)); await until(() => raw.frames.length); expect([raw.frames[0].first, raw.frames[0].data.toString()]).toEqual([0x81, 'a'.repeat(500)]);
  });
  it('is refused when it squeezes all the same', async () => { raw = new Raw(port); await until(() => lines.length); raw.send(0xc1, z); await until(() => raw.code); expect(raw.code).toBe(1002); });
  it('stays as it always was for the servers that do not turn it on', async () => { option = {}; raw = new Raw(port, { ext: 'permessage-deflate' }); await until(() => lines.length && raw.head); expect(raw.head).not.toMatch(/extensions/i); expect(lines[0].deflate).toBe(false); });
});

describe('ceilings', () => {
  let raw, bomb, small, full, over, pieces;
  beforeAll(() => { const block = Buffer.alloc(1 << 20); const pack = mb => deflateRawSync(Buffer.concat(Array.from({ length: mb }, () => block)), { level: 9, finishFlush: 2 }).subarray(0, -4); bomb = pack(100); small = pack(60); full = squeeze('b'.repeat(CEILING)); over = squeeze('b'.repeat(CEILING + 1)); pieces = squeeze('pezzi '.repeat(100)); });
  beforeEach(async () => { raw = new Raw(port, { ext: 'permessage-deflate' }); await until(() => lines.length && raw.head); });
  afterEach(() => raw.s.destroy());
  it('a small message that opens to 60 MB closes the line without being opened', async () => {
    expect(small.length).toBeLessThan(CEILING); expect(bomb.length).toBeLessThan(CEILING * 2);
    const before = process.memoryUsage(), t = performance.now(); raw.send(0xc1, small); await until(() => lines[0].ended); const ms = performance.now() - t, after = process.memoryUsage();
    expect(lines[0].ended[0]).toBe(1009); expect(lines[0].got).toEqual([]); expect(ms).toBeLessThan(500); expect(after.arrayBuffers + after.external - before.arrayBuffers - before.external).toBeLessThan(8e6);
  });
  it('so does one that opens to 100 MB, in pieces because squeezed it is still longer than the ceiling', async () => { for (let k = 0; k < bomb.length; k += 20000) raw.send((k ? 0 : 0x41) | (k + 20000 >= bomb.length ? 0x80 : 0), bomb.subarray(k, k + 20000)); await until(() => lines[0].ended); expect(lines[0].ended[0]).toBe(1009); expect(lines[0].got).toEqual([]); });
  it('a hundred lines with a bomb each leave the memory as it was', async () => {
    const all = Array.from({ length: 100 }, () => new Raw(port, { ext: 'permessage-deflate' })); await until(() => lines.length === 101); globalThis.gc?.(); const before = process.memoryUsage().rss;
    for (const r of all) r.send(0xc1, small); await until(() => lines.slice(1).every(l => l.ended), 20000); const more = process.memoryUsage().rss - before; for (const r of all) r.s.destroy(); expect(more).toBeLessThan(120e6);
  });
  it('a message that opens to just the ceiling passes, one byte more does not', async () => { raw.send(0xc1, full); await until(() => lines[0].got.length); expect(lines[0].got[0].length).toBe(CEILING); raw.send(0xc1, over); await until(() => lines[0].ended); expect(lines[0].ended[0]).toBe(1009); });
  it.each([['rubbish', 0xc1, 1007], ['a squeezed control frame', 0xc9, 1002], ['a squeezed continuation', 0xc0, 1002], ['another reserved bit', 0xa1, 1002]])('%s closes the line', async (_, first, code) => { raw.send(first, Buffer.from([0xff, 0xfe, 0xfd, 1, 2])); await until(() => raw.code); expect(raw.code).toBe(code); });
  it('a squeezed message in pieces, with a ping in the middle, is put together', async () => { raw.send(0x41, pieces.subarray(0, 4)); raw.send(0x89, Buffer.from('p')); raw.send(0x80, pieces.subarray(4)); raw.send(0x81, Buffer.from('dopo')); await until(() => lines[0].got.length === 2 && raw.frames.length); expect(lines[0].got).toEqual(['pezzi '.repeat(100), 'dopo']); expect(raw.frames[0].first).toBe(0x8a); });
});

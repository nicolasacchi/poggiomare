// The film as a file (docs/VITA.md, 7): sizes, kind of video, the length written in a webm, what is written over the pictures, and the reading of a film in the page.
import { describe, it, expect, beforeEach } from 'vitest';
import { deflateRawSync } from 'node:zlib';
import { FORMATS, sizeOf, videoKind, withDuration, write, dateOf } from '../src/ui/life/film-video.js';
import { openFilm, base64 } from '../src/ui/life/film-file.js';
import { SQUEEZED, RECORD_BYTES } from '../src/core/life/film-codec.js';

const ascii = s => [...s].map(c => c.charCodeAt(0)), join = (...l) => Uint8Array.from(l.flat());
/** The head of a webm as MediaRecorder writes it: sizes of the segment not known. */
const info = extra => { const b = [0x2a, 0xd7, 0xb1, 0x83, 0x0f, 0x42, 0x40, ...extra]; return [0x15, 0x49, 0xa9, 0x66, 0x80 | b.length, ...b]; };
const webm = (extra = []) => join([0x1a, 0x45, 0xdf, 0xa3, 0x84, 1, 2, 3, 4], [0x18, 0x53, 0x80, 0x67, 1, 255, 255, 255, 255, 255, 255, 255], info(extra), [0x1f, 0x43, 0xb6, 0x75, 9, 9, 9]);
/** One plate of the file of a film. */
const plate = (day, whole, bytes) => { const b = new Uint8Array(13 + bytes.length), v = new DataView(b.buffer); v.setUint32(0, bytes.length, true); v.setInt32(8, day, true); v.setUint8(12, whole ? 1 : 0); b.set(bytes, 13); return [...b]; };
const squeezed = b => [SQUEEZED, ...deflateRawSync(Uint8Array.from(b))], HEAD = ascii('PGFILM1\n');
/** A sheet that remembers what is written on it. */
function sheet() {
  const said = [], grad = { addColorStop() {} }, c = new Proxy({ said, font: '10px x', globalAlpha: 1 }, { get: (o, k) => k in o ? o[k] : k === 'measureText' ? t => ({ width: t.length * parseFloat(/([\d.]+)px/.exec(o.font)[1]) * .5 }) : k === 'createLinearGradient' ? () => grad : k === 'fillText' ? (t, x) => { said.push({ t, x, w: c.measureText(t).width, align: o.textAlign }); } : () => {}, set: (o, k, v) => { o[k] = v; return true; } });
  return c;
}

describe('sizes and kinds', () => {
  it('every format has even sides and the right shape', () => { for (const id in FORMATS) for (const side of [720, 1080, 333]) { const { w, h } = sizeOf(id, side), f = FORMATS[id]; expect(w % 2 + h % 2).toBe(0); expect(Math.abs(Math.min(w, h) - side)).toBeLessThanOrEqual(1); expect(w / h).toBeCloseTo(f.w / f.h, 1); } expect(sizeOf('boh', 720)).toEqual(sizeOf('wide', 720)); });
  it('the first kind that the browser writes, or none', () => { class C { captureStream() {} } const R = f => Object.assign(function () {}, { isTypeSupported: f }); expect(videoKind(R(k => /vp8/.test(k)), C)).toMatch(/webm.*vp8/); expect(videoKind(R(() => true), C)).toMatch(/mp4/); expect(videoKind(R(() => false), C)).toBe(null); expect(videoKind(R(() => { throw new Error('no'); }), C)).toBe(null); expect(videoKind(undefined, C)).toBe(null); expect(videoKind(R(() => true), class {})).toBe(null); });
  it('a date without a month is only a year', () => { expect(dateOf({ year: 1950 })).toBe('1950'); expect(dateOf({ year: 1950, month: 0 })).toMatch(/\S+ 1950/); });
});

describe('the length of a webm', () => {
  let b; beforeEach(() => { b = webm(); });
  it('is written, in the unit of the file, and nothing else is lost', () => { const o = withDuration(b, 4200), at = o.findIndex((v, i) => v === 0x44 && o[i + 1] === 0x89 && o[i + 2] === 0x88); expect(at).toBeGreaterThan(0); expect(new DataView(o.buffer).getFloat64(at + 3)).toBe(4200); expect([...o.slice(0, 21)]).toEqual([...b.slice(0, 21)]); expect([...o.slice(-7)]).toEqual([...b.slice(-7)]); });
  it('one that has it already comes back as it was', () => { const o = webm([0x44, 0x89, 0x84, 0, 0, 0, 0]); expect(withDuration(o, 4200)).toBe(o); expect(withDuration(withDuration(b, 4200), 9).length).toBe(withDuration(b, 4200).length); });
  it('bytes that are something else, cut or spoiled never crash', () => { expect(withDuration(b, NaN)).toBe(b); expect(withDuration(Uint8Array.of(1, 2, 3), 5).length).toBe(3); for (let n = 0; n < b.length; n++) expect(withDuration(b.slice(0, n), 5)).toBeInstanceOf(Uint8Array); for (let i = 0; i < b.length; i++) for (const v of [0, 1, 128, 255]) { const o = b.slice(); o[i] = v; expect(withDuration(o, 5).length).toBeLessThanOrEqual(b.length + 19); } });
});

describe('what is written on the film', () => {
  let c, o; beforeEach(() => { c = sheet(); o = { name: 'Borgo di Santa Maria degli Aranci', year: 1950, month: 3, people: 12345, news: 'Inaugurata la nuova stazione fra la folla in festa, con la banda e tutto il quartiere venuto a vedere il primo treno', newsA: 1, title: 0, end: 0, from: 1900, to: 2030, share: .5, curve: [0, .2, .5, 1] }; });
  it('year, people and news, all inside the sheet in every format', () => { for (const id in FORMATS) { const { w, h } = sizeOf(id, 720); c.said.length = 0; write(c, w, h, o); const t = c.said.map(q => q.t).join('|'); expect(t).toMatch(/1950/); expect(t).toMatch(/12.345 abitanti/); for (const q of c.said) expect(q.x + (q.align === 'center' ? q.w / 2 : q.w), `${id} ${q.t}`).toBeLessThanOrEqual(w); } });
  it('title and end carry name and years; one inhabitant is one', () => { write(c, 1280, 720, { ...o, title: 1 }); expect(c.said.map(q => q.t).join(' ')).toMatch(/Borgo.*1900 – 2030/); c.said.length = 0; write(c, 1280, 720, { ...o, title: 0, end: 1 }); expect(c.said.map(q => q.t).join(' ')).toMatch(/12.345 abitanti/); c.said.length = 0; write(c, 1280, 720, { ...o, people: 1 }); expect(c.said.map(q => q.t)).toContain('1 abitante'); });
});

describe('the reading of a film in the page', () => {
  let a, b; beforeEach(() => { a = [7, 1, 2, 3]; b = Array.from({ length: 500 }, (_, i) => i % 7); });
  it('plain and squeezed records come out in order, and it says how far it is', async () => { const far = [], l = await openFilm(join(HEAD, plate(30, true, a), plate(60, false, squeezed(b))), k => far.push(k)); expect(l.map(q => [q.day, q.whole])).toEqual([[30, true], [60, false]]); expect([...l[0].bytes]).toEqual(a); expect([...l[1].bytes]).toEqual(b); expect(far.at(-1)).toBe(1); });
  it('something else, a cut file and spoiled bytes: what is good stays', async () => { expect(await openFilm(new Uint8Array(3))).toEqual([]); expect(await openFilm(join(ascii('ALTRO!!!'), plate(30, true, a)))).toEqual([]); const f = join(HEAD, plate(30, true, a), plate(60, false, squeezed(b))); expect((await openFilm(f.slice(0, -4))).length).toBe(1); const l = await openFilm(join(HEAD, plate(30, true, a), plate(60, false, [SQUEEZED, 255, 255, 255]))); expect(l.length).toBe(2); expect(l[1].bytes.length).toBe(0); });
  it('a record that swells beyond its ceiling is given up', async () => { const l = await openFilm(join(HEAD, plate(30, true, squeezed(new Uint8Array(RECORD_BYTES + 1000))))); expect(l[0].bytes.length).toBe(0); });
  it('base64 is the one everybody reads', () => { const r = Uint8Array.from({ length: 20000 }, (_, i) => i * 31 & 255); expect(base64(r)).toBe(Buffer.from(r).toString('base64')); expect(base64(new Uint8Array())).toBe(''); });
});

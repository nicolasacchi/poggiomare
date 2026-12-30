// The language of the film of a city (docs/VITA.md, 7): what a tile looks like in 16 bits, and records of what has changed, as plain bytes. No DOM, no Node, no game: src/core/life/film.js puts the
// game in, server/film.mjs squeezes and keeps, the page shows. Everything a record says of places is said in names, so the land may grow and move about in memory without the film noticing.
//
// record  0xF1, flags, day, year*12+month, people, x0, y0 (zigzag), w, h, sea level, then the parts whose flag is up, in this order:
//   HEADS     how many, and each text (length in bytes, utf8)
//   always    tiles: (skip, run, code u16) along the rows of the rectangle, counted from the one before; run 0 ends. A whole picture is the change from an empty land
//   GROUND    blocks of 16 x 16 corners: (skip + 1, kind, data); 0 ends
//   DISTRICT  runs (length, number u8) for the whole rectangle
//   LINES     how many, and each: mode, colour, length of the route, first tile and then moves
//   VOTE      year, share x 10, name
// Numbers are varints unless said. Readers trust nothing: every length is checked before it is used.

export const PLAIN = 0xF1, SQUEEZED = 0xF2;
export const WHOLE = 1, HEADS = 2, GROUND = 4, DISTRICT = 8, LINES = 16, VOTE = 32;
/** The widest film: 4 million tiles, 12 MB in memory. Beyond, the film follows the town (see frameOf in film.js). */
export const MOST_TILES = 1 << 22, FARTHEST = 1 << 15, RECORD_BYTES = 24 << 20;
/** What stands on a tile: bits 0-5. */
export const KIND = Object.freeze({
  VOID: 0, LAND: 1, TREES: 2, SEA: 3, FRESH: 4, STREET: 5, HIGHWAY: 6, RAIL: 7, TRAM: 8, WIRE: 9, ZONE: 12 /* + number of the zone, 1..8 */,
  RL: 21, RH: 22, CL: 23, CH: 24, IL: 25, IH: 26, PORT: 27, AIRPORT: 28, POWER: 29, WATER: 30, WASTE: 31, SERVICE: 32, TRANSPORT: 33, LEISURE: 34, HONOUR: 35, GREAT: 36, WIND: 37, SOLAR: 38, RUNWAY: 39,
  FIRE: 40, RUBBLE: 41, FLOOD: 42, LAVA: 43, TOXIC: 44,
});
export const isBuilding = k => k >= 21 && k <= 39, isWay = k => k >= 5 && k <= 8;
/** Bits 6-9: height of a building in these steps (world units); for a way the sides it goes on to (1 N, 2 E, 4 S, 8 W); for trees how thick; for open land what grows there (1..8, as in country-land.js; 0: nobody's). */
export const TALL = Object.freeze([.06, .15, .3, .45, .6, .8, 1, 1.25, 1.55, 1.9, 2.35, 2.9, 3.6, 4.5, 5.6, 7]);
export const tallOf = h => { let k = 0; while (k < 15 && h > (TALL[k] + TALL[k + 1]) / 2) k++; return k; };
/** One bit each: restored, or a bridge; left to itself, or a tunnel; the same building goes on to the west, to the north. Bits 14-15: the age it was built in. */
export const RESTORED = 1 << 10, FORLORN = 1 << 11, WEST = 1 << 12, NORTH = 1 << 13;
export const AGES = Object.freeze([1935, 1982, 2035]);
export const ageOf = year => (year < 1935 ? 0 : year < 1982 ? 1 : year < 2035 ? 2 : 3);

const enc = new TextEncoder(), dec = new TextDecoder('utf-8', { fatal: false });
export class Out {
  constructor(n = 1024) { this.b = new Uint8Array(n); this.p = 0; }
  room(n) { if (this.p + n > this.b.length) { const b = new Uint8Array(Math.max(this.b.length * 2, this.p + n)); b.set(this.b.subarray(0, this.p)); this.b = b; } }
  u8(v) { this.room(1); this.b[this.p++] = v; }
  u16(v) { this.room(2); this.b[this.p++] = v & 255; this.b[this.p++] = v >> 8; }
  int(v) { this.room(8); while (v > 127) { this.b[this.p++] = v % 128 | 128; v = Math.floor(v / 128); } this.b[this.p++] = v; }
  sign(v) { this.int(v < 0 ? -v * 2 - 1 : v * 2); }
  text(s) { const t = enc.encode(s); this.int(t.length); this.room(t.length); this.b.set(t, this.p); this.p += t.length; }
  end() { return this.b.slice(0, this.p); }
}
const bad = () => { throw new Error('ripresa illeggibile'); };
export class In {
  constructor(b) { this.b = b; this.p = 0; }
  u8() { if (this.p >= this.b.length) bad(); return this.b[this.p++]; }
  u16() { return this.u8() | this.u8() << 8; }
  int(most = 2 ** 40) { let v = 0, k = 1, c; do { c = this.u8(); v += (c & 127) * k; k *= 128; if (k > 2 ** 49) bad(); } while (c & 128); if (v > most) bad(); return v; }
  sign(most) { const v = this.int(most * 2 + 1); return v & 1 ? -(v + 1) / 2 : v / 2; }
  text(most) { const n = this.int(most); if (this.p + n > this.b.length) bad(); const s = dec.decode(this.b.subarray(this.p, this.p += n)); return s.replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, ' ').trim(); }
}

// ------------------------------------------------------------------------------------------------ writing
export function head(o, { flags, day, year, month, people, x0, y0, w, h, sea, heads }) {
  o.u8(PLAIN); o.u8(flags); o.int(day); o.int(year * 12 + month); o.int(Math.max(0, Math.round(people) || 0)); o.sign(x0); o.sign(y0); o.int(w); o.int(h); o.u8(sea);
  if (flags & HEADS) { o.int(heads.length); for (const t of heads) o.text(t); }
}
/** Tiles as they come, in order: put(k, code) for those that have changed; end() closes. */
export class Tiles {
  constructor(o) { this.o = o; this.next = 0; this.at = 0; this.n = 0; this.v = 0; }
  put(k, v) { if (this.n && k === this.at + this.n && v === this.v) { this.n++; return; } this.flush(); this.at = k; this.n = 1; this.v = v; }
  flush() { if (this.n) { this.o.int(this.at - this.next); this.o.int(this.n); this.o.u16(this.v); this.next = this.at + this.n; this.n = 0; } }
  end() { this.flush(); this.o.int(0); this.o.int(0); }
}
export const SIDE = 16;
/** The blocks of corners of a rectangle of tiles: how many across and down, and the first corner of one (names). They stand on the grid of the names. */
export const blocks = (x0, y0, w, h) => { const a = Math.floor(x0 / SIDE), b = Math.floor(y0 / SIDE); return { a, b, across: Math.floor((x0 + w) / SIDE) - a + 1, down: Math.floor((y0 + h) / SIDE) - b + 1 }; };
/** One block: bx, by its place in the grid; read(X, Y) a corner by name. */
export function block(o, x0, y0, w, h, G, bx, by, read) {
  const X0 = Math.max(x0, (G.a + bx) * SIDE), Y0 = Math.max(y0, (G.b + by) * SIDE), X1 = Math.min(x0 + w, (G.a + bx) * SIDE + SIDE - 1), Y1 = Math.min(y0 + h, (G.b + by) * SIDE + SIDE - 1); let flat = true, soft = true; const v0 = read(X0, Y0);
  for (let Y = Y0, up = v0; Y <= Y1; Y++) { let was = up; for (let X = X0; X <= X1; X++) { const v = read(X, Y); if (v !== v0) flat = false; if (Math.abs(v - was) > 1) soft = false; if (X === X0) up = v; was = v; } }
  o.u8(flat ? 0 : soft ? 1 : 2); o.u8(v0); if (flat) return;
  if (!soft) { for (let Y = Y0; Y <= Y1; Y++) for (let X = X0; X <= X1; X++) o.u8(read(X, Y)); return; }
  let q = 0, n = 0; for (let Y = Y0, up = v0; Y <= Y1; Y++) { let was = up; for (let X = X0; X <= X1; X++) { const v = read(X, Y); q = q * 3 + v - was + 1; if (++n === 5) { o.u8(q); q = n = 0; } if (X === X0) up = v; was = v; } } if (n) { while (n++ < 5) q *= 3; o.u8(q); }
}
export const MODES = ['bus', 'tram', 'metro'], MOST_LINES = 40, MOST_ROUTE = 6000, STEP = [[0, -1], [1, 0], [0, 1], [-1, 0]];
/** lines: [{ mode, color, route: [[X, Y], ...] }]. A move is direction + 4 x how many; 0 and a jump otherwise. */
export function routes(o, lines) {
  o.int(lines.length); for (const { mode, color, route } of lines) {
    o.u8(Math.max(0, MODES.indexOf(mode))); o.u8(color & 31); o.int(route.length); if (!route.length) continue; o.sign(route[0][0]); o.sign(route[0][1]);
    for (let k = 1; k < route.length;) { const d = STEP.findIndex(q => route[k][0] - route[k - 1][0] === q[0] && route[k][1] - route[k - 1][1] === q[1]); if (d < 0) { o.int(0); o.sign(route[k][0] - route[k - 1][0]); o.sign(route[k][1] - route[k - 1][1]); k++; continue; } let n = 1; while (k + n < route.length && route[k + n][0] - route[k + n - 1][0] === STEP[d][0] && route[k + n][1] - route[k + n - 1][1] === STEP[d][1]) n++; o.int(n * 4 + d); k += n; }
  }
}

// ------------------------------------------------------------------------------------------------ reading
export function readHead(r) {
  if (r.u8() !== PLAIN) bad(); const flags = r.u8(); if (flags & ~63) bad(); const day = r.int(4e6), ym = r.int(12e4), people = r.int(1e10), x0 = r.sign(FARTHEST), y0 = r.sign(FARTHEST), w = r.int(FARTHEST), h = r.int(FARTHEST), sea = r.u8(); if (!w || !h || w * h > MOST_TILES || sea > 64) bad();
  const heads = []; if (flags & HEADS) for (let k = r.int(3); k > 0; k--) heads.push([...r.text(400)].slice(0, 60).join('')); return { flags, day, year: Math.floor(ym / 12), month: ym % 12, people, x0, y0, w, h, sea, heads };
}
/**
 * The rest of a record. S: the state it changes ({ x0, y0, w, h, tiles, ground, district }, a rectangle that holds the one of the record), or null to look only whether it can be read.
 * touch(index in S, tiles in a row) is called for what changes. Returns { lines, vote } when the record has them, and how much work it was.
 */
export function readBody(r, H, S, touch) {
  const N = H.w * H.h, out = { work: 0 }, ox = S ? H.x0 - S.x0 : 0, oy = S ? H.y0 - S.y0 : 0; let at = 0;
  for (;;) {
    const skip = r.int(N), run = r.int(N), v = run ? r.u16() : 0; if (!run) { if (skip) bad(); break; } at += skip; if (at + run > N) bad(); out.work += run + 4;
    if (S) for (let i = at, n = run; n > 0;) { const x = i % H.w, c = Math.min(n, H.w - x), k = (((i / H.w) | 0) + oy) * S.w + x + ox; S.tiles.fill(v, k, k + c); touch?.(k, c); i += c; n -= c; } at += run;
  }
  if (H.flags & GROUND) {
    const G = blocks(H.x0, H.y0, H.w, H.h), most = G.across * G.down; let k = -1; for (;;) {
      const s = r.int(most); if (!s) break; k += s; if (k >= most) bad(); const bx = k % G.across, by = (k / G.across) | 0, X0 = Math.max(H.x0, (G.a + bx) * SIDE), Y0 = Math.max(H.y0, (G.b + by) * SIDE), X1 = Math.min(H.x0 + H.w, (G.a + bx) * SIDE + SIDE - 1), Y1 = Math.min(H.y0 + H.h, (G.b + by) * SIDE + SIDE - 1), kind = r.u8(), v0 = r.u8(); if (kind > 2 || v0 > 64) bad(); out.work += 256;
      const put = (X, Y, v) => { if (v < 0 || v > 64) bad(); if (S) S.ground[(Y - S.y0) * (S.w + 1) + X - S.x0] = v; };
      if (!kind) { if (S) for (let Y = Y0; Y <= Y1; Y++) for (let X = X0; X <= X1; X++) put(X, Y, v0); } else if (kind === 2) { for (let Y = Y0; Y <= Y1; Y++) for (let X = X0; X <= X1; X++) put(X, Y, r.u8()); }
      else { let q = 0, n = 0; const five = [0, 0, 0, 0, 0], next = () => { if (!n) { q = r.u8(); if (q > 242) bad(); for (let j = 4; j >= 0; j--) { five[j] = q % 3; q = (q / 3) | 0; } n = 5; } return five[5 - n--] - 1; }; for (let Y = Y0, up = v0; Y <= Y1; Y++) { let was = up; for (let X = X0; X <= X1; X++) { was += next(); put(X, Y, was); if (X === X0) up = was; } } }
      if (S) out.ground = true;
    }
  }
  if (H.flags & DISTRICT) { if (S) S.district ??= new Uint8Array(S.w * S.h); for (let i = 0; i < N;) { const run = r.int(N), v = r.u8(); if (!run || i + run > N) bad(); out.work += run + 4; if (S) for (let k = i, n = run; n > 0;) { const x = k % H.w, c = Math.min(n, H.w - x), q = (((k / H.w) | 0) + oy) * S.w + x + ox; S.district.fill(v, q, q + c); k += c; n -= c; } i += run; } out.district = true; }
  if (H.flags & LINES) {
    out.lines = []; for (let k = r.int(MOST_LINES); k > 0; k--) {
      const mode = MODES[r.u8()], color = r.u8() & 31, n = r.int(MOST_ROUTE), route = []; if (!mode) bad(); if (n) { let X = r.sign(FARTHEST), Y = r.sign(FARTHEST); route.push([X, Y]); while (route.length < n) { const m = r.int(MOST_ROUTE * 4 + 3); if (!m) { X += r.sign(FARTHEST); Y += r.sign(FARTHEST); route.push([X, Y]); continue; } if (m < 4 || route.length + (m >> 2) > n) bad(); for (let j = m >> 2; j > 0; j--) { X += STEP[m & 3][0]; Y += STEP[m & 3][1]; route.push([X, Y]); } } }
      out.work += n; out.lines.push({ mode, color, route });
    }
  }
  if (H.flags & VOTE) { const year = r.int(9999), share = r.int(1000) / 10; out.vote = { year, share, name: [...r.text(200)].slice(0, 40).join('') }; } return out;
}
/** Can this record be read to the end? Its head, or null. */
export function look(bytes) { try { const r = new In(bytes), H = readHead(r), { work, vote } = readBody(r, H, null); return Object.assign(H, { work, vote }); } catch { return null; } }

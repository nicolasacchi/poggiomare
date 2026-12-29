// The movement of the vehicles of a line, as figures: the whole turn cut in short stretches, each with the moment it begins. Where a vehicle is depends only on the clock, so all of them keep their distance without
// anyone remembering anything; only whoever is drawn can be held up by the cars in front. Nothing here draws: tests/lines-page.test.js runs it alone.
export const PACE = { bus: 0.95, tram: 0.95, metro: 1.7 }, STAY = 1.5, ROUND = 1.1; // tiles a second at the slowest calendar; seconds at a stop and to turn round
export const GO = 0, STAND = 1, BACK = 2;
/** Direction from tile a to the next one: 0 north, 1 east, 2 south, 3 west, as DIRS. */
export const heading = (n, a, b) => (b === a - n ? 0 : b === a + 1 ? 1 : b === a + n ? 2 : 3);
/**
 * route: tiles from the first stop to the last (with loop: back to the first). stops: a Set of tiles where it stops. cross(i): is it a crossing? There one stops, and turns round, just before.
 * { n, all, t0, i, d, e, a, b, kind, soft, of }: for each stretch when it begins, its tile, where it comes from and goes to (0..3), from what point of the tile to what point (0..1), what it does, 1 if it slows down, 2 if it starts, and for who stands the tile of the stop.
 */
export function circuit(size, whole, loop, stops, mode, cross = () => false) {
  let route = whole, first = whole[0], last = whole.at(-1); if (!loop) { if (route.length > 2 && cross(route.at(-1)) && !cross(route.at(-2)) && !stops.has(route.at(-2))) route = route.slice(0, -1); if (route.length > 2 && cross(route[0]) && !cross(route[1]) && !stops.has(route[1])) route = route.slice(1); }
  const m = route.length - 1; if (m < 1) return null; const L = [], v = PACE[mode], put = (i, d, e, a, b, kind, soft, time, of = -1) => L.push([i, d, e, a, b, kind, soft, time, of]);
  const trip = R => { // R: tiles one after the other; the first and the last are ends where it turns
    const hold = R.map(i => (stops.has(i) ? i : -1)); for (let k = 1; k < R.length - 1; k++) if (hold[k] >= 0 && cross(R[k]) && R[k + 1] !== R[k - 1] && hold[k - 1] < 0 && !cross(R[k - 1]) && (k > 1 || loop)) { hold[k - 1] = hold[k]; hold[k] = -1; }
    for (let k = 0; k < R.length; k++) {
      const i = R[k], round = loop && (k === R.length - 1); if (round) break; const from = k ? R[k - 1] : loop ? R[R.length - 2] : -1, to = k < R.length - 1 ? R[k + 1] : -1, d = from < 0 ? -1 : heading(size, from, i), e = to < 0 ? -1 : heading(size, i, to), stop = hold[k] >= 0, turn = d < 0 || e < 0 || e === ((d + 2) & 3);
      if (!stop && !turn) { put(i, d, e, 0, 1, GO, 0, 1 / v); continue; } if (d >= 0) put(i, d, turn ? d : e, 0, 0.5, GO, 1, 1 / v); if (e < 0) { break; } if (d < 0) { put(i, e, e, 0.5, 1, GO, 2, 1 / v); continue; }
      put(i, d, turn ? d : e, 0.5, 0.5, STAND, 0, STAY, hold[k]); if (turn) put(i, d, e, 0.5, 0.5, BACK, 0, ROUND); put(i, turn ? e : d, e, 0.5, 1, GO, 2, 1 / v);
    }
  };
  if (loop) trip(route); else { trip(route); const z = route[m], d = heading(size, route[m - 1], z); put(z, d, d, 0.5, 0.5, STAND, 0, STAY, last); put(z, d, (d + 2) & 3, 0.5, 0.5, BACK, 0, ROUND); trip([...route].reverse()); const a = route[0], e = heading(size, route[1], a); put(a, e, e, 0.5, 0.5, STAND, 0, STAY, first); put(a, e, (e + 2) & 3, 0.5, 0.5, BACK, 0, ROUND); }
  const n = L.length, c = { n, all: 0, t0: new Float32Array(n + 1), i: new Int32Array(n), d: new Uint8Array(n), e: new Uint8Array(n), a: new Float32Array(n), b: new Float32Array(n), kind: new Uint8Array(n), soft: new Uint8Array(n), of: new Int32Array(n) };
  L.forEach(([i, d, e, a, b, kind, soft, time, of], k) => { c.i[k] = i; c.d[k] = d; c.e[k] = e; c.a[k] = a; c.b[k] = b; c.kind[k] = kind; c.soft[k] = soft; c.of[k] = of; c.t0[k + 1] = c.t0[k] + time; }); c.all = c.t0[n]; return c;
}
/** The stretch at second s of the turn. */
export function stretch(c, s) { let a = 0, b = c.n - 1; const t = c.t0; while (a < b) { const m = (a + b + 1) >> 1; if (t[m] <= s) a = m; else b = m - 1; } return a; }
/** How far along stretch k, from a to b, slowing down before a stop and picking up after it. */
export function along(c, k, s) { const u = Math.max(0, Math.min(1, (s - c.t0[k]) / (c.t0[k + 1] - c.t0[k] || 1))), q = c.soft[k] === 1 ? 2 * u - u * u : c.soft[k] === 2 ? u * u : u; return c.a[k] + (c.b[k] - c.a[k]) * q; }
/** Where vehicle j of n is at second T: they are at the same distance from each other. */
export const second = (c, T, j, n) => { const s = (T + j * c.all / n) % c.all; return s < 0 ? s + c.all : s; };

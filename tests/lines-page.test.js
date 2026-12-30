// The lines as the page shows them: the movement of the vehicles, the map with angles of 45 degrees, the names, the drawing by hand, and what is said of a line (docs/VITA.md, 5.6 and 5.7).
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { Game } from '../src/core/game.js';
import { CityApi } from '../src/api/index.js';
import { along, circuit, second, stretch, BACK, STAND } from '../src/render/life/lines-run.js';
import { mapOf } from '../src/core/life/lines-map.js';
import { hubsOf, stopNames } from '../src/core/life/lines-names.js';
import { between, draft, fill } from '../src/core/life/lines-edit.js';
import { drawing, sheet } from '../src/ui/life/lines-paint.js';
import { onward } from '../src/ui/life/lines-draw.js';
import { judge } from '../src/core/life/lines-judge.js';
import { demo } from './land-town.js';

vi.setConfig({ testTimeout: 120000, hookTimeout: 180000 });
const N = 100, row = (a, b, y = 5) => Array.from({ length: Math.abs(b - a) + 1 }, (_, k) => y * N + a + k * Math.sign(b - a));
/** Every moment of a turn: [tile, what it does, how far along]. */
const ride = (c, step = 0.05) => { const out = []; for (let s = 0; s < c.all; s += step) { const k = stretch(c, s); out.push({ i: c.i[k], d: c.d[k], e: c.e[k], kind: c.kind[k], t: along(c, k, s), of: c.of[k] }); } return out; };
const HALF = [[0, -1], [1, 0], [0, 1], [-1, 0]];
/** Where the middle of the vehicle is; standing or turning it is in the middle of the tile. */
const place = p => { const D = HALF[p.t < 0.5 ? p.d : p.e], u = p.t - 0.5; return [p.i % N + 0.5 + D[0] * u, Math.floor(p.i / N) + 0.5 + D[1] * u]; };

describe('i mezzi in giro', () => {
  let straight, bend, round; beforeEach(() => { straight = circuit(N, row(10, 20), false, new Set([510, 515, 520]), 'bus'); bend = circuit(N, [...row(10, 14), 614, 714], false, new Set([510, 714]), 'tram'); round = circuit(N, [510, 511, 512, 612, 712, 711, 710, 610, 510], true, new Set([510, 712, 710]), 'bus'); });
  it('va e torna senza mai saltare', () => { for (const c of [straight, bend, round]) { const P = ride(c); for (let k = 1; k <= P.length; k++) { const a = place(P[k - 1]), b = place(P[k % P.length]); expect(Math.hypot(a[0] - b[0], a[1] - b[1])).toBeLessThan(0.25); } } });
  it('si ferma a ogni fermata, nei due sensi, e si gira solo ai capolinea', () => { const S = [...Array(straight.n).keys()], stands = S.filter(k => straight.kind[k] === STAND).map(k => straight.i[k]); expect(new Set(stands)).toEqual(new Set([510, 515, 520])); expect(stands.filter(i => i === 515)).toHaveLength(2); expect(new Set(S.filter(k => straight.kind[k] === BACK).map(k => straight.i[k]))).toEqual(new Set([510, 520])); });
  it('una circolare non torna mai indietro', () => { expect([...round.kind]).not.toContain(BACK); expect(new Set([...Array(round.n).keys()].filter(k => round.kind[k] === STAND).map(k => round.i[k]))).toEqual(new Set([510, 712, 710])); });
  it('tiene i mezzi alla stessa distanza', () => { const at = [0, 1, 2, 3].map(j => second(straight, 1234.5, j, 4)).sort((a, b) => a - b); for (let k = 1; k < 4; k++) expect(at[k] - at[k - 1]).toBeCloseTo(straight.all / 4, 2); expect(second(straight, -3, 0, 1)).toBeGreaterThanOrEqual(0); });
  it('a un incrocio si ferma prima, e la fermata resta quella', () => { const c = circuit(N, row(10, 20), false, new Set([510, 515, 520]), 'bus', i => i === 515), P = [...Array(c.n).keys()].filter(k => c.kind[k] === STAND && c.of[k] === 515); expect(P.map(k => c.i[k]).sort()).toEqual([514, 516]); });
  it('un percorso senza strada non gira', () => { expect(circuit(N, [510], false, new Set([510]), 'bus')).toBeNull(); });
});

const hit = (a, b) => a.x < b.x + b.w - 0.5 && b.x < a.x + a.w - 0.5 && a.y < b.y + b.h - 0.5 && b.y < a.y + a.h - 0.5;
describe('la mappa delle linee', () => {
  let g, list, m; beforeAll(async () => { g = demo('medium', 42); g.runDays(56); const api = new CityApi(g, { actor: 'prova' }); await api.call('suggest_lines', { mode: 'bus', count: 5 }); await api.call('suggest_lines', { mode: 'tram', count: 3 }); list = g.state.lines.list; m = mapOf(g.world, list); });
  it('ha tutte le linee, con un cartello leggibile ai due capi anche in bianco e nero', () => { expect(list.length).toBeGreaterThan(4); expect(m.lines.map(l => l.id).sort()).toEqual(list.map(l => l.id).sort()); for (const l of m.lines) { expect(l.sign.length).toBeGreaterThan(0); expect(m.signs.filter(s => s.id === l.id && s.text === l.sign)).toHaveLength(2); } expect(new Set(m.lines.map(l => l.sign)).size).toBe(m.lines.length); });
  it('ha solo angoli di quarantacinque gradi', () => { let good = 0, all = 0; for (const l of m.lines) for (let k = 1; k < l.points.length; k++) { const dx = l.points[k][0] - l.points[k - 1][0], dy = l.points[k][1] - l.points[k - 1][1], len = Math.hypot(dx, dy); if (len < 16) continue; all += len; const a = Math.atan2(dy, dx) / (Math.PI / 4); if (Math.abs(a - Math.round(a)) < 0.04) good += len; } expect(all).toBeGreaterThan(500); expect(good / all).toBeGreaterThan(0.97); });
  it('non copre mai un nome con un altro nome, un cartello o una linea', () => { const B = [...m.hubs.filter(h => h.label).map(h => h.label), ...m.signs]; for (let a = 0; a < B.length; a++) for (let b = a + 1; b < B.length; b++) expect(hit(B[a], B[b]), JSON.stringify([B[a], B[b]])).toBe(false); });
  it('dice il nome di ogni fermata: accanto, o in fondo con un numero', () => { expect(m.hubs.length).toBe(hubsOf(g.world, list).length); for (const h of m.hubs) expect(!!h.label || h.number > 0).toBe(true); expect(m.key.length).toBeLessThan(m.hubs.length * 0.15); });
  it('è sempre la stessa', () => { expect(JSON.stringify(mapOf(g.world, list).lines)).toBe(JSON.stringify(m.lines)); });
  it('non lascia entrare codice da un nome', () => { const bad = list.map((l, k) => (k ? l : { ...l, name: '<script>x</script>', stops: l.stops.map((q, j) => (j ? q : { ...q, name: '"><img src=x>' })) })), measure = t => t.length * 7; expect(drawing(g.world, bad, { measure }).svg).not.toMatch(/<img|<script/); expect(sheet(g.world, bad, { city: '<b>', year: 2015, measure, names: stopNames(g.world, bad) }).svg).not.toMatch(/<img|<script|<b>/); });
  it('fermate vicine di linee diverse sono un posto solo, quelle della stessa linea mai', () => { for (const h of hubsOf(g.world, list)) { const ids = h.at.map(q => q.l.id); expect(new Set(ids).size).toBe(ids.length); } });
  it('i nomi delle fermate non cambiano se si aggiunge una linea', () => { const few = stopNames(g.world, list.slice(0, 1)), all = stopNames(g.world, list); let same = 0; for (const [k, v] of few) if (all.get(k) === v) same++; expect(same / few.size).toBeGreaterThan(0.6); expect([...all.values()].every(v => v.length > 2)).toBe(true); });
});

describe('disegnare a mano', () => {
  let g, w, stops; beforeEach(() => { g = Game.create({ size: 'small', seed: 'prova', year: 1950, settle: false }); g.state.sandbox = true; const r = g.exec({ tool: 'road', x0: 10, y0: 56, x1: 40, y1: 56 }); if (!r.ok) throw new Error(r.error); g.refreshUtilities(); w = g.world; stops = [{ x: 12, y: 56 }, { x: 38, y: 56 }]; });
  it('mette fermate in mezzo, lungo la via e nell’ordine', () => { const r = fill(w, 'bus', stops, false); expect(r.added).toBeGreaterThan(2); expect(r.stops[0]).toMatchObject(stops[0]); expect(r.stops.at(-1)).toMatchObject(stops[1]); for (let k = 1; k < r.stops.length; k++) expect(r.stops[k].x).toBeGreaterThan(r.stops[k - 1].x + 2); expect(fill(w, 'bus', r.stops, false).added).toBe(0); });
  it('un tocco sulla via si mette fra le due fermate giuste', () => { const d = draft(g, { mode: 'bus', stops: [stops[0], { x: 24, y: 56 }, stops[1]] }); expect(between(w, d.line, d.route, 56 * w.size + 18)).toBe(1); expect(between(w, d.line, d.route, 56 * w.size + 30)).toBe(2); });
  it('con le frecce si passa al prossimo posto libero, mai fuori strada', () => { expect(onward(w, 'bus', 12, 56, 1, 0, new Set())).toEqual({ x: 13, y: 56 }); expect(onward(w, 'bus', 12, 56, 1, 0, new Set([56 * w.size + 13]))).toEqual({ x: 14, y: 56 }); expect(onward(w, 'bus', 12, 56, 0, 1, new Set())).toBeNull(); });
});

describe('come sta una linea', () => {
  let l; const health = (o, way) => judge({ year: 2015, ordinances: {}, funding: { transport: 100 } }, { buildings: new Map() }, o, way); beforeEach(() => { l = { mode: 'bus', fleet: { peak: 3 }, stops: [{ f: { on: 4 } }, { f: { on: 0 } }], f: { riders: 4, load: 0.2 } }; });
  it('dice prima quello che chiede una mano', () => { expect(health(l, null).code).toBe('broken'); expect(health({ ...l, still: true }, [1]).code).toBe('still'); expect(health({ ...l, fleet: { peak: 0 } }, [1]).code).toBe('idle'); expect(health({ ...l, f: undefined }, [1]).code).toBe('new'); expect(health({ ...l, f: { ...l.f, why: 'few_homes' } }, [1])).toMatchObject({ code: 'empty', why: 'few_homes', tone: 'bad' }); });
  it('un mese vuoto di una linea buona non passa per guasto: conta la media', () => { const way = Array.from({ length: 21 }, (_, k) => k), f = { riders: 4, mean: 900, n: 6, load: 0.6 }; expect(health({ ...l, f }, way)).toMatchObject({ code: 'good', tone: 'good' }); expect(health({ ...l, f: { ...f, riders: 900, mean: 4, load: 0.01 } }, way).code).toBe('empty'); });
});

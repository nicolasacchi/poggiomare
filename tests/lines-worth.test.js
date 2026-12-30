// Is a line worth drawing, and does the game tell the truth about it? The judgement on a line, what is expected of it, the lines the game proposes, and the remedies it has tried (docs/VITA.md, 5.5, 5.7 and 5.10).
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { CityApi } from '../src/api/index.js';
import { figures, judge, span } from '../src/core/life/lines-judge.js';
import { enough, levelOf, placesOf } from '../src/core/life/lines.js';
import { wayOf } from '../src/core/life/lines-ways.js';
import { REASONS } from '../src/core/life/lines-look.js';
import { reason } from '../src/core/life/lines.js';
import { copy, demo, text } from './land-town.js';

vi.setConfig({ testTimeout: 180000, hookTimeout: 240000 });
const client = g => { const api = new CityApi(g, { actor: 'prova' }); return { ok: async (n, i) => { const r = await api.call(n, i); expect(r.ok, JSON.stringify(r.error)).toBe(true); return r.data; }, no: async (n, i) => { const r = await api.call(n, i); expect(r.ok, n).toBe(false); return r.error; } }; };
const months = (g, k) => g.runDays(30 * k), lines = g => g.state.lines.list, code = (g, l) => judge(g.state, g.world, l, wayOf(g.world, l)).code, named = (g, S) => S.map(q => ({ x: q.x - g.world.ox, y: q.y - g.world.oy }));

describe('il giudizio su una linea', () => {
  const s = { year: 2015, ordinances: {}, funding: { transport: 100 } }, w = { buildings: new Map() }, way = Array.from({ length: 61 }, (_, k) => k); let l; const say = (o = {}, purse) => judge(s, w, { ...l, ...o, f: o.f === null ? undefined : { ...l.f, ...o.f } }, o.way === undefined ? way : o.way, purse);
  beforeEach(() => { l = { id: 1, mode: 'bus', name: 'Linea 1', fleet: { peak: 5, day: 3, night: 1 }, stops: Array.from({ length: 11 }, (_, k) => ({ id: k + 1, x: k * 6, y: 0 })), f: { riders: 900, mean: 900, n: 6, load: 0.5, cars: 700, wait: 6 } }; });
  it('dice prima quello che chiede una mano', () => { expect(say({ way: null })).toMatchObject({ code: 'broken', tone: 'bad' }); expect(say({ still: true }).code).toBe('still'); expect(say({ fleet: { peak: 0 } }).code).toBe('idle'); expect(say({ f: null }).code).toBe('new'); expect(say({ f: { load: 1.6 } })).toMatchObject({ code: 'full', tone: 'bad' }); });
  it('centodieci persone al giorno su cinque mezzi non «va bene»: dice quanta gente ci starebbe, perché, che cosa fare e quanto costa', () => {
    const J = say({ f: { riders: 60, mean: 110, load: 0.04, cars: 80, why: 'few_homes' } }); expect(J).toMatchObject({ code: 'empty', tone: 'bad', why: 'few_homes', reason: REASONS.few_homes[0], cure: REASONS.few_homes[1] });
    expect(J.text).toMatch(/110 persone al giorno, e ce ne starebbero [1-9]\.\d{3}/); expect(J.money).toMatch(/coprono il \d+% della spesa: la città ci mette ƒ/); expect(J.money).toMatch(/non ne vale la pena/);
  });
  it('perdere soldi non è per forza un male: lo dice, con le cifre', () => { const J = say(), q = figures(s, w, l, way); expect(J).toMatchObject({ code: 'good', tone: 'good' }); expect(q.gap).toBeGreaterThan(0); expect(J.money).toMatch(/È normale: di rado una linea si paga da sola/); expect(J.use).toMatch(/700 persone lasciano l’auto a casa/); });
  it('una linea che si paga lo dice, e con i mezzi di troppo dice quanti ne bastano', () => { expect(say({ f: { mean: 2600, load: 0.9 } }).money).toMatch(/^Si paga da sola/); const J = say({ fleet: { peak: 30, day: 10, night: 3 }, f: { load: 0.08, why: 'too_many' } }); expect(['thin', 'empty']).toContain(J.code); expect(J.cure).toMatch(/Ne bastano 5 nelle ore di punta invece di 30/); });
  it('chi è in visita non legge soldi', () => { const J = say({ f: { mean: 110, load: 0.04 } }, false); expect(J.money).toBeUndefined(); expect(JSON.stringify(J)).not.toMatch(/ƒ|spesa/); });
  it('una città salvata prima delle medie si legge dal suo ultimo mese; una linea cambiata aspetta i conti nuovi', () => { expect(say({ f: { mean: undefined, n: undefined, riders: 110, load: 0.04 } })).toMatchObject({ code: 'empty' }); expect(say({ f: { n: 0 } }).code).toBe('changed'); });
  describe('finché è giovane', () => {
    const f = { riders: 60, mean: 110, load: 0.04, why: 'few_homes' };
    it('dice che parte piano e cresce, e non la condanna', () => { expect(say({ f: null }).young).toMatch(/parte piano.*quattro quinti.*dopo sei mesi/); const J = say({ f: { ...f, n: 2 } }); expect(J).toMatchObject({ code: 'empty', young: expect.stringMatching(/^Ha 2 mesi/) }); expect(J.money).toMatch(/è presto per dire se ne vale la pena/); expect(J.money).not.toMatch(/toglila/); });
    it('ma a chi resterebbe vuota anche con il triplo della gente non dice di aspettare', () => { const J = say({ f: { ...f, mean: 12, load: 0.004, n: 2 } }); expect(J).toMatchObject({ code: 'empty' }); expect(J.young).toBeUndefined(); expect(J.money).toMatch(/cambiala, o toglila/); });
    it('dopo sei mesi non lo dice più, nemmeno se la si cambia', () => { expect(say({ f }).young).toBeUndefined(); const J = say({ f: { ...f, n: 2, grown: true } }); expect(J.young).toBeUndefined(); expect(J.money).toMatch(/non ne vale la pena/); });
  });
  it('i posti contano le ore di punta, e bastano i mezzi per non lasciare nessuno', () => { expect(placesOf(390)).toBe(1000); expect(enough(l, 60, 0.2)).toBe(4); expect(enough(l, 60, 1.6)).toBe(10); expect(levelOf(l, { mean: 3, load: 0 }, 300)).toBe('empty'); expect(span(0, 50)).toBe('meno di 50'); expect(span(400, 900)).toBe('400–900'); });
});

describe('linee che servono', () => {
  let town, twin, dry, free, some; const mean = { free: { car: 0, bus: 0, time: 0 }, twin: { car: 0, bus: 0, time: 0 } }; // the same town without lines and with those proposed, half a year later
  beforeAll(async () => { town = demo('medium', 42); months(town, 2); const before = text(town), api = client(town); dry = { bus: await api.ok('suggest_lines', { mode: 'bus', count: 4, dry_run: true }), tram: await api.ok('suggest_lines', { mode: 'tram', count: 4, dry_run: true }), same: text(town) === before }; free = copy(town); twin = copy(town); some = await client(twin).ok('suggest_lines', { mode: 'bus', count: 4 }); for (let m = 0; m < 6; m++) for (const [g, o] of [[free, mean.free], [twin, mean.twin]]) { months(g, 1); const S = g.state.transport.shares; o.car += S.car / 6; o.bus += S.bus / 6; o.time += g.state.averages.commute / 6; } });
  it('chiedere non cambia nulla, e la risposta è quella che poi si disegna', async () => { expect(dry.same).toBe(true); expect(some.lines.map(l => [l.stops, l.fleet, l.riders_expected])).toEqual(dry.bus.lines.map(l => [l.stops, l.fleet, l.riders_expected])); const was = text(twin), api = client(twin), [l] = lines(twin); await api.ok('lines', { id: l.id, advice: true }); await api.ok('preview_line', { mode: 'bus', stops: named(twin, l.stops) }); expect(text(twin)).toBe(was); });
  describe('chi dice di sì, anche se intanto passa un giorno', () => {
    const ask = { mode: 'bus', count: 3 }; let g, api, seen, month, made, again;
    beforeAll(async () => { g = copy(town); api = client(g); seen = await api.ok('suggest_lines', { ...ask, dry_run: true }); month = g.state.month; g.runDays(1); made = await api.ok('suggest_lines', ask); again = (await new CityApi(g, { actor: 'prova' }).call('suggest_lines', { ...ask, dry_run: true })).data?.lines || []; });
    it('ha le linee che ha visto', () => { expect(g.state.month).toBe(month); expect(made.lines.map(l => l.stops)).toEqual(seen.lines.map(l => l.stops)); });
    it('e chiedendo ancora non le rivede', () => { const old = made.lines.map(l => JSON.stringify(l.stops)); for (const l of again) expect(old).not.toContain(JSON.stringify(l.stops)); });
  });
  it('nessuna linea proposta resta vuota', () => { expect(some.count).toBeGreaterThan(1); for (const l of lines(twin)) { expect(l.f.n).toBe(6); expect(l.f.mean).toBeGreaterThan(200); expect(['good', 'full']).toContain(code(twin, l)); } });
  it('disegnarle conviene: più gente sui mezzi e meno auto, anche accanto ai tram di sempre', () => { const { free: a, twin: b } = mean; expect(b.car).toBeLessThan(a.car - 0.01); expect(b.bus).toBeGreaterThan(a.bus * 1.5); });
  it('la stima è un intervallo, e in tutto ci prende', () => { for (const l of some.lines) { expect(l.riders_low).toBeLessThan(l.riders_expected); expect(l.riders_high).toBeGreaterThan(l.riders_expected); } const real = lines(twin).reduce((s, l) => s + l.f.mean, 0), sum = k => some.lines.reduce((s, l) => s + l[k], 0); expect(real).toBeGreaterThan(sum('riders_low')); expect(real).toBeLessThan(sum('riders_high') * 1.15); });
  it('dove le linee porterebbero solo chi va già in tram lo dice, con i numeri, invece di venderle', () => { expect(dry.bus.advised).toBe(true); expect(dry.tram.advised).toBe(false); expect(dry.tram.outcome).toMatch(/Per ora non conviene: .* usa già i tram di sempre, che oggi portano [\d.]+ persone al giorno/); });
  it('la media è quella dei mesi, e cambiando la linea i conti ricominciano', async () => {
    const g = copy(twin), l = lines(g)[0], was = l.f.mean, api = client(g); months(g, 1); const now = lines(g)[0].f; expect(now.mean).toBeCloseTo(was + (now.riders - was) / 6, -1); const { load } = now; await api.ok('edit_line', { id: l.id, fleet: { peak: l.fleet.peak * 2 } });
    const q = lines(g)[0]; expect(q.f.n).toBe(0); expect(q.f.grown).toBe(true); expect(q.f.load).toBeCloseTo(load / 2, 1); expect((await api.ok('lines', { id: l.id })).verdict).toBe('changed'); months(g, 1); expect(lines(g)[0].f.n).toBe(2);
  });
  it('a una linea con pochi mezzi propone quelli che servono, e a una con troppi di toglierne', async () => {
    const g = copy(twin), api = client(g), [a, b] = lines(g), m = b.fleet.peak; await api.ok('edit_line', { id: a.id, fleet: { peak: 2, day: 1, night: 0 } }); await api.ok('edit_line', { id: b.id, fleet: { peak: 60, day: 40, night: 5 } }); months(g, 4); const tip = async l => (await api.ok('lines', { id: l.id, advice: true })), A = await tip(lines(g)[0]), B = await tip(lines(g)[1]);
    expect(A.verdict).toBe('full'); expect(A.advice[0]).toMatchObject({ kind: 'fleet', command: 'edit_line' }); expect(A.advice[0].input.fleet.peak).toBeGreaterThan(2); expect(A.advice[0].load).toBeLessThan(1); expect(['thin', 'empty']).toContain(B.verdict); expect(B.why).toBe('too_many'); const less = B.advice.find(q => q.kind === 'fleet'); expect(less.input.fleet.peak).toBeLessThan(m * 3); expect(less.city_pays).toBeLessThan(less.instead_of);
    await api.ok(less.command, less.input); expect(lines(g)[1].fleet.peak).toBe(less.input.fleet.peak);
  });
  it('chi abita vicino a una fermata è servito meglio', () => { const at = (g, q) => g.world.transit[(q.y + 1) * g.world.size + q.x]; for (const l of lines(twin)) for (const q of l.stops) expect(at(twin, q)).toBeGreaterThanOrEqual(at(free, q)); });
  it('senza case o senza strade rifiuta e dice perché', async () => { const g = copy(town); g.exec({ tool: 'bulldoze', x0: g.world.x0, y0: g.world.y0, x1: g.world.x1 - 1, y1: g.world.y1 - 1 }); g.refreshUtilities(); for (const mode of ['bus', 'tram', 'metro']) { const e = await client(g).no('suggest_lines', { mode }); expect(e.code).toBe('refused'); expect(e.message.length).toBeGreaterThan(30); } });
});

describe('in una città piccola', () => {
  let free, twin; const months6 = g => { const o = { car: 0, time: 0 }; for (let m = 0; m < 6; m++) { months(g, 1); o.car += g.state.transport.shares.car / 6; o.time += g.state.averages.commute / 6; } return o; };
  beforeAll(async () => { const g = demo('small', 12); months(g, 2); const two = copy(g); await client(two).ok('suggest_lines', { mode: 'bus', count: 4 }); free = months6(g); twin = months6(two); });
  it('con le linee giuste un’auto su dieci resta a casa, e si arriva prima', () => { expect(twin.car).toBeLessThan(free.car * 0.9); expect(twin.time).toBeLessThan(free.time); });
});

describe('perché una linea è vuota', () => {
  let g, base; beforeAll(() => { base = demo('small', 12); }); beforeEach(() => { g = copy(base); });
  const busy = () => { const D = new Map(), T = g.sim.traffic, w = g.world; for (const b of w.buildings.values()) if (b.people > 0) { const k = `${(b.x / 8) | 0},${(b.y / 8) | 0}`; D.set(k, (D.get(k) || 0) + b.people); } for (const j of T.jobs.keys()) if (T.jobs[j]) { const k = `${(j % w.size / 8) | 0},${((j / w.size) | 0) / 8 | 0}`; if (D.has(k)) D.set(k, D.get(k) + T.jobs[j]); } const [k] = [...D].sort((a, b) => b[1] - a[1])[0]; const [x, y] = k.split(',').map(v => +v * 8 + 4); return { x, y }; };
  it('le ragioni vanno da quella che non si cura coi soldi a quella che si cura', () => {
    const c = busy(), S = d => [0, 1, 2].map(k => ({ id: k + 1, x: c.x + k * d, y: c.y })), l = (o = {}) => ({ id: 1, mode: 'bus', stops: S(3), route: Array.from({ length: 20 }, (_, k) => k), fleet: { peak: 5 }, f: { riders: 5, mean: 5, n: 3, load: 0.05 }, ...o }), why = (q, turn = 20, L = [q]) => reason(g.sim, q, L, turn);
    expect(why(l({ stops: S(3).map(q => ({ ...q, x: g.world.x0, y: g.world.y0 })) }))).toMatch(/few_homes|no_jobs/); expect(why(l({ route: [1, 2, 3, 4, 5, 6] }))).toBe('short'); expect(why(l({ route: Array.from({ length: 60 }, (_, k) => k) }))).toBe('far_stops'); expect(why(l(), 200)).toBe('long_wait'); expect(why(l({ fare: 2 }))).toBe('too_dear'); const a = l(), b = { ...l({ id: 2 }), f: { riders: 90, mean: 90 } }; expect(why(a, 20, [a, b])).toBe('doubled');
  });
});

// Lines of bus, tram and metro (docs/VITA.md, 5): the way they run, who rides them, what they cost, and what happens to them when the city changes.
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { Game } from '../src/core/game.js';
import { CityApi } from '../src/api/index.js';
import { NET, UNDER } from '../src/core/constants.js';
import { clean, SHAPES } from '../src/core/life/index.js';
import { check, rode, routeOf, tollOf, ALL_TILES, LAYER } from '../src/core/life/lines.js';
import { fleetFor, holds, snap, stopAt, way, wayOf } from '../src/core/life/lines-ways.js';
import { LINE_COLORS, freshColor, signsOf } from '../src/core/life/lines-look.js';
import { draft } from '../src/core/life/lines-edit.js';
import { suggest } from '../src/core/life/lines-plan.js';
import { councilReport } from '../src/core/advisors.js';
import { seenAt } from '../src/core/life/lines-seen.js';
import { Trial, copies } from '../src/core/life/lines-try.js';
import { copy, demo, text } from './land-town.js';
import { again, aged, bridge } from './wear-town.js';

vi.setConfig({ testTimeout: 120000, hookTimeout: 180000 });
const plain = v => JSON.parse(JSON.stringify(v)), months = (g, k) => g.runDays(30 * k), total = (g, f) => g.state.lines.list.reduce((s, l) => s + f(l), 0), shares = g => ({ ...g.state.transport.shares });
/** A small empty land with a grid of streets, and the commands on it. Names and places are the same. */
function land(jobs) { const g = Game.create({ size: 'small', seed: 'prova', year: 1950, settle: false }); g.state.sandbox = true; for (const j of jobs) { const r = g.exec(j); if (!r.ok) throw new Error(`${JSON.stringify(j)} ${r.error}`); } g.refreshUtilities(); return { g, w: g.world, at: (x, y) => y * g.world.size + x }; }
const GRID = [{ tool: 'road', x0: 10, y0: 56, x1: 28, y1: 56 }, { tool: 'road', x0: 10, y0: 50, x1: 28, y1: 50 }, { tool: 'road', x0: 10, y0: 50, x1: 10, y1: 56 }, { tool: 'road', x0: 28, y0: 50, x1: 28, y1: 56 }];
const client = g => { const api = new CityApi(g, { actor: 'prova' }); return { ok: async (n, i) => { const r = await api.call(n, i); expect(r.ok, JSON.stringify(r.error)).toBe(true); return r.data; }, no: async (n, i) => { const r = await api.call(n, i); expect(r.ok, n).toBe(false); return r.error; } }; };

describe('il percorso', () => {
  let g, w, at; beforeEach(() => { ({ g, w, at } = land(GRID)); });
  it('va per la via più corta e con meno curve, sempre la stessa', () => {
    const a = routeOf(g, 'bus', [{ x: 12, y: 56 }, { x: 26, y: 56 }]); expect(a).toHaveLength(15); expect(a[0]).toBe(at(12, 56)); expect(a.at(-1)).toBe(at(26, 56)); expect(routeOf(g, 'bus', [{ x: 12, y: 56 }, { x: 26, y: 56 }])).toEqual(a);
    const round = routeOf(g, 'bus', [{ x: 12, y: 56 }, { x: 28, y: 53 }, { x: 14, y: 50 }], true); expect(round.at(-1)).toBe(round[0]); expect(new Set(round).size).toBe(round.length - 1);
  });
  it('dice null quando due fermate non si toccano, e non passa da superstrade o binari', () => { expect(routeOf(g, 'bus', [{ x: 12, y: 56 }, { x: 5, y: 5 }])).toBeNull(); expect(routeOf(g, 'tram', [{ x: 12, y: 56 }, { x: 26, y: 56 }])).toBeNull(); expect(routeOf(g, 'bus', [{ x: -4, y: 2 }, { x: 5, y: 5 }])).toBeNull(); });
  it('un dito vicino alla strada trova la strada, ma non due volte la stessa fermata', () => { expect(snap(w, 'bus', 15, 54)).toMatchObject({ x: 15, y: 56 }); expect(snap(w, 'bus', 15, 53, 2)).toBeNull(); expect(snap(w, 'bus', 15, 55, 3, new Set([at(15, 56)]))).not.toMatchObject({ x: 15, y: 56 }); });
  it('la metropolitana ferma solo alle stazioni', () => { for (let x = 12; x <= 26; x++) w.under[at(x, 53)] |= UNDER.METRO; expect(stopAt(w, 'metro', 14, 53).error).toMatch(/stazione/); });
  it('riconosce un percorso falso', () => {
    const l = { mode: 'bus', stops: [{ x: 12, y: 56 }, { x: 26, y: 56 }], route: routeOf(g, 'bus', [{ x: 12, y: 56 }, { x: 26, y: 56 }]) }; expect(holds(w, l)).toBe(true);
    for (const bad of [[at(12, 56), at(26, 56)], l.route.slice(0, -1), l.route.slice(1), [...l.route].reverse(), []]) expect(holds(w, { ...l, route: bad })).toBe(false);
  });
});

describe('il percorso con una misura', () => {
  let w, at, looks, free, tight, short, legs; const seen = f => { looks.mockClear(); const { route } = f(); return { route, looks: looks.mock.calls.length }; }, street = (x0, y0, x1, y1) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) w.net[at(x, y)] = NET.ROAD; };
  beforeAll(() => { ({ w, at } = land([])); for (let k = 0; k < 24; k++) street(4, 6 + k * 2, 58, 6 + k * 2); street(4, 6, 4, 52); street(58, 6, 58, 52); street(20, 56, 26, 56); looks = vi.spyOn(w, 'inb'); const near = [at(4, 6), at(20, 6)], bent = [at(4, 6), at(20, 6), at(30, 6)], away = [at(4, 6), at(24, 56)]; short = [seen(() => way(w, 'bus', near)), seen(() => way(w, 'bus', near, false, 16)), seen(() => way(w, 'bus', near, false, 15))]; legs = [way(w, 'bus', bent).route, way(w, 'bus', bent, false, 26).route, way(w, 'bus', bent, false, 25).route]; free = seen(() => way(w, 'bus', away)); tight = seen(() => way(w, 'bus', away, false, 60)); });
  it('dà la stessa via quando ci sta, e nessuna quando è più lunga', () => { expect(short[0].route).toHaveLength(17); expect(short[1].route).toEqual(short[0].route); expect(short[2].route).toBeUndefined(); expect(legs[0]).toHaveLength(27); expect(legs[1]).toEqual(legs[0]); expect(legs[2]).toBeUndefined(); });
  it('non gira tutta la città per una via che poi si butta', () => { expect(free.route).toBeUndefined(); expect(tight.route).toBeUndefined(); expect(tight.looks).toBeLessThan(free.looks / 5); });
});

describe('una linea come si vuole', () => {
  let g; const stops = [{ x: 12, y: 56 }, { x: 20, y: 56 }, { x: 26, y: 56 }]; beforeEach(() => { ({ g } = land(GRID)); });
  it('sceglie nome, colore e mezzi per un’attesa sotto gli otto minuti', () => { const d = draft(g, { mode: 'bus', stops }); expect(d.line).toMatchObject({ name: 'Linea 1', color: 0, mode: 'bus' }); expect(d.wait).toBeLessThan(8); expect(d.price).toBe(Math.round(d.yearly / 2)); });
  it('rifiuta con una frase', () => { for (const [i, re] of [[{ mode: 'bus', stops: [stops[0], stops[0]] }, /stesso posto/], [{ mode: 'bus', stops: [stops[0]] }, /due fermate/], [{ mode: 'bus', stops: stops.slice(0, 2), loop: true }, /tre fermate/], [{ mode: 'bus', stops: [stops[0], { x: 3, y: 3 }] }, /strada/], [{ mode: 'nave', stops }, /mezzo/], [{ mode: 'bus', stops, name: '\u200b' }, /vuoto/]]) expect(draft(g, i).error, JSON.stringify(i)).toMatch(re); });
  it('cambiando le fermate quelle rimaste tengono numero e nome', () => { const a = draft(g, { mode: 'bus', stops: stops.map((q, k) => ({ ...q, name: `F${k}` })) }).line, b = draft(g, { stops: [{ x: 14, y: 50 }, stops[2], stops[0]] }, { ...a, id: 3 }).line; expect(b.stops.map(q => [q.id, q.name])).toEqual([[4, undefined], [3, 'F2'], [1, 'F0']]); });
  it('i colori nuovi sono i più diversi, i segni non si ripetono', () => { const l = []; for (let k = 0; k < 40; k++) l.push({ id: k + 1, name: k % 3 ? `Linea ${k}` : 'Linea del mare', color: freshColor(l) }); expect(new Set(l.slice(0, 12).map(q => q.color)).size).toBe(12); expect(new Set(signsOf(l).values()).size).toBe(40); expect(LINE_COLORS).toHaveLength(32); });
  it('nessuna attesa rende gratis o impossibile salire', () => { expect(tollOf(0, 0, 0)).toBeGreaterThanOrEqual(-50); expect(tollOf(1e4, 10, 4)).toBeLessThanOrEqual(850); expect(fleetFor(1e6).peak).toBe(60); });
});

describe('una città con le sue linee', () => {
  let base, line, g, api;
  beforeAll(() => { base = demo('small', 12); base.state.sandbox = true; line = suggest(base, 'bus', 1)[0]; });
  beforeEach(() => { g = copy(base); api = client(g); });
  const names = l => l.map(q => ({ x: q.x - base.world.ox, y: q.y - base.world.oy })), create = (o = {}) => api.ok('create_line', { mode: 'bus', stops: names(line.stops), ...o });

  it('senza linee è quella di prima, e lo torna quando si toglie l’ultima', async () => {
    const same = copy(base), { id } = await create(); expect(Object.keys(same.save().state)).not.toContain('lines'); g.refreshUtilities(); const T = g.sim.traffic; let stops = 0; for (const m of T.board) if (m & 1 << LAYER.bus) stops++; expect(stops).toBe(line.stops.length); expect(T.layers).toBe(LAYER.bus + 1);
    await api.ok('delete_line', { id }); g.refreshUtilities(); same.refreshUtilities(); expect([...T.board]).toEqual([...same.sim.traffic.board]); expect([...T.mask]).toEqual([...same.sim.traffic.mask]); expect(T.tolled).toBe(false); expect(T.layers).toBe(9); expect(T.lane).toEqual(same.sim.traffic.lane); months(g, 1); months(same, 1); expect(shares(g)).toEqual(shares(same)); expect(g.state.population).toBe(same.state.population); expect(g.state.funds).toBe(same.state.funds);
  });
  it('dopo un annulla resta byte per byte quella di prima', async () => { const same = copy(base); await create(); expect(g.undo()).toBe(true); expect(g.state.lines).toBeUndefined(); g.refreshUtilities(); same.touchUtilities(); same.refreshUtilities(); for (const q of [g, same]) { q.sim.refreshBudget(); q.runDays(40); } expect(text(g)).toBe(text(same)); });
  describe('e il servizio di sempre', () => {
    /** The same workers, from the same doors, in the town as it was and in the one with lines: what the journey costs each of them, and on which layers it runs. */
    const trips = (q, k = 240) => { const T = q.sim.traffic, w = q.world, H = T.origins.map(id => w.buildings.get(id)).filter(Boolean).map(b => T.accessOf(b)).filter(i => i >= 0), out = []; for (let t = 0; t < k; t++) { const r = T.search(H[(t * 7919) % H.length], t % 3 > 0, 60 + (t * 131) % 640), on = new Set(); for (let at = r.end; at >= 0; at = T.par[at]) on.add((at / T.L) | 0); out.push({ cost: r.end < 0 ? 1e4 : r.cost, on }); } return out; };
    let same, before, after; beforeEach(async () => { same = copy(base); await create(); await api.ok('suggest_lines', { mode: 'tram', count: 2 }).catch(() => {}); for (const q of [same, g]) q.refreshUtilities(); before = trips(same); after = trips(g); });
    it('resta dappertutto: gli stessi posti dove salire, per gli stessi mezzi', () => { const a = g.sim.traffic, b = same.sim.traffic; let less = 0; for (let i = 0; i < b.mask.length; i++) if ((a.mask[i] & 511) !== b.mask[i] || (a.board[i] & 511) !== b.board[i]) less++; expect(less).toBe(0); });
    it('nessuno ci mette più di prima, e qualcuno meno', () => { let sooner = 0; for (let k = 0; k < before.length; k++) { expect(after[k].cost).toBeLessThanOrEqual(before[k].cost); if (after[k].cost < before[k].cost) sooner++; } expect(sooner).toBeGreaterThan(3); });
    it('chi non prende una linea fa la strada di prima allo stesso prezzo', () => { let k = 0; for (const [t, q] of after.entries()) if (![...q.on].some(m => m > 8)) { expect(q.cost).toBe(before[t].cost); k++; } expect(k).toBeGreaterThan(20); });
  });
  it('un viaggio cominciato sul servizio di sempre e finito su una linea è un biglietto solo', async () => {
    const { id } = await create(); g.refreshUtilities(); const T = g.sim.traffic, l = g.state.lines.list[0], at = i => T.loc(i), way = l.route.slice(0, 9), ride = (usual, own) => { const run = g.state.lines.run = {}; let p = -1; T.use.fill(0); for (const i of way.slice(0, usual)) { const q = 3 * T.L + at(i); T.par[q] = p; p = q; T.use[3]++; } for (const i of way.slice(usual - 1, usual - 1 + own)) { const q = LAYER.bus * T.L + at(i); T.par[q] = p; p = q; T.use[LAYER.bus]++; } rode(T, g.sim, p, 40); return run; };
    expect(ride(2, 6)[id]).toBe(40); const short = ride(6, 3); expect(short[id]).toBeUndefined(); expect(short[`${id}:t`]).toBe(40); // the ticket goes to who carries most; the place on board is taken all the same
  });
  it('i passeggeri delle linee sono una parte di quelli del mezzo, e i soldi si contano una volta', async () => {
    await api.ok('suggest_lines', { mode: 'bus', count: 4 }); await api.ok('edit_line', { id: 1, fare: 1.5 }); months(g, 2); const s = g.state, ok = s.transport.riders / Object.entries(s.transport.shares).reduce((a, [k, v]) => a + (['bus', 'tram', 'rail', 'metro', 'ferry'].includes(k) ? v : 0), 0), mode = s.transport.shares.bus * ok, sum = total(g, l => l.f.riders);
    expect(sum).toBeGreaterThan(mode * 0.3); expect(sum).toBeLessThanOrEqual(mode * 1.01 + 3); g.sim.refreshBudget();
    const proj = g.sim.proj, others = (s.transport.riders - sum) * 0.055, price = total(g, l => l.f.income) / total(g, l => l.f.riders * 0.055 * (l.fare ?? 1)); expect(Math.abs(proj.income.fares - total(g, l => l.f.income) - others * price)).toBeLessThanOrEqual(Math.max(4, proj.income.fares * 0.03)); expect(Math.abs(proj.expense.lines - total(g, l => l.f.cost))).toBeLessThanOrEqual(4);
  });
  it('più mezzi: meno attesa, più passeggeri, più spesa', async () => {
    const { id } = await create(), two = copy(g), more = client(two); await more.ok('edit_line', { id, fleet: { peak: 40, day: 10, night: 2 } }); let a = 0, b = 0; for (let m = 0; m < 6; m++) { months(g, 1); months(two, 1); a += total(g, l => l.f.riders); b += total(two, l => l.f.riders); }
    const [l] = g.state.lines.list, [q] = two.state.lines.list; expect(q.f.wait).toBeLessThan(l.f.wait); expect(b).toBeGreaterThan(a * 1.15); expect(q.f.cost).toBeGreaterThan(l.f.cost);
  });
  it('piena: si vede, qualcuno resta a terra, la gente si lamenta e se ne va', async () => {
    const { id } = await create({ fleet: { peak: 60, day: 0, night: 0 }, fare: 0 }); months(g, 2); const l = g.state.lines.list[0], riders = l.f.riders; expect(riders).toBeGreaterThan(40); l.fleet.peak = 1; l.f.load = 4; g.sim.traffic.stale(); const before = g.sim.traffic.tolls; g.sim.traffic.graph().next(); g.touchUtilities(); g.refreshUtilities();
    expect(Math.max(...g.sim.traffic.tolls)).toBeGreaterThan(Math.max(...before)); l.fleet.peak = 60; l.f = { riders, load: 3, why: 'full' }; for (const q of l.stops) q.f = { on: 100, off: 100, left: 66 }; expect(councilReport(g)[1].tips.some(t => /pieni/.test(t.text) && t.panel === 'lines')).toBe(true); expect((await api.ok('problems', { limit: 30 })).problems.find(p => p.id === `line_${id}`)?.fixes[0].command).toBe('edit_line');
  });
  it('tagliata la strada si ferma e lo dice; rimessa, riparte; l’annulla della linea funziona ancora', async () => {
    const { id } = await create({ name: 'Lungomare' }), l = () => g.state.lines.list.find(q => q.id === id), way = l().route.slice(), a = l().stops[0]; g.refreshUtilities(); const n = g.world.size, cut = { tool: 'bulldoze', x0: a.x, y0: a.y, x1: a.x, y1: a.y };
    expect(g.exec(cut).ok).toBe(true); g.refreshUtilities(); expect(l().f.why).toBe('broken'); expect(g.state.news.at(-1).headline).toMatch(/Lungomare/); expect(wayOf(g.world, l())).toBeNull(); expect((await api.ok('lines', { id })).running).toBe(false); expect(councilReport(g)[1].tips.some(t => /Lungomare/.test(t.text))).toBe(true);
    expect(g.undo()).toBe(true); g.refreshUtilities(); expect(l().f.why).toBeUndefined(); expect(l().route).toEqual(way); expect(way[0]).toBe(a.y * n + a.x); expect(g.undo()).toBe(true); expect(g.state.lines).toBeUndefined();
  });
  it('salvata a metà mese finisce il mese con le stesse cifre, e cambiando cornice pure', async () => {
    await api.ok('suggest_lines', { mode: 'bus', count: 3 }); g.runDays(17); const two = copy(g), three = copy(g, 1.5); for (const q of [g, two, three]) q.runDays(45); expect(plain(two.state.lines)).toEqual(plain(g.state.lines)); expect(text(two)).toBe(text(g)); const f = q => q.save().state.lines; expect(plain(f(three))).toEqual(plain(f(g))); expect(plain(clean(g.state.lines, SHAPES.lines, g.world))).toEqual(plain(g.state.lines));
  });
  it('«Fammi le linee» dà una rete sensata, sempre la stessa, in un solo passo di annulla', async () => {
    const dry = await api.ok('suggest_lines', { mode: 'bus', count: 4, dry_run: true }), d = await api.ok('suggest_lines', { mode: 'bus', count: 4 }); expect(dry.lines.map(l => l.stops)).toEqual(d.lines.map(l => l.stops)); expect(d.count).toBeGreaterThan(1); const L = g.state.lines.list;
    for (const l of L) { expect(holds(g.world, l)).toBe(true); expect(l.stops.length).toBeGreaterThan(2); let p = 0; for (const q of l.stops.slice(1)) { const k = l.route.indexOf(q.y * g.world.size + q.x, p + 1); expect(k - p).toBeGreaterThanOrEqual(4); expect(k - p).toBeLessThanOrEqual(8); p = k; } }
    for (const a of L) for (const b of L) if (a.id < b.id) expect(b.stops.filter(q => a.stops.some(o => Math.abs(o.x - q.x) + Math.abs(o.y - q.y) <= 3)).length).toBeLessThan(b.stops.length * 0.55); expect(g.undo()).toBe(true); expect(g.state.lines).toBeUndefined();
  });
  it('dice perché una linea è vuota, e la mappa la fa vedere', async () => {
    const { world: w } = g; let far = null; for (let y = w.y0 + 1; y < w.y1 - 1 && !far; y++) for (let x = w.x0; x < w.x1 - 11 && !far; x++) { let k = 0; while (k < 11 && !w.water[y * w.size + x + k] && !w.net[y * w.size + x + k] && !w.bld[y * w.size + x + k] && g.sim.traffic.door(y * w.size + x + k) < 0) k++; if (k === 11 && g.exec({ tool: 'road', x0: x, y0: y, x1: x + 10, y1: y }).ok) far = { x, y }; } expect(far).not.toBeNull();
    const { id } = await api.ok('create_line', { mode: 'bus', stops: [{ x: far.x - w.ox, y: far.y - w.oy }, { x: far.x + 10 - w.ox, y: far.y - w.oy }] }); g.state.day > 2 ? months(g, 2) : months(g, 1); expect(g.state.lines.list[0].f.why).toBe('few_homes'); const d = await api.ok('lines', { id }); expect(d.why_text.length).toBeGreaterThan(10); expect(d.cure.length).toBeGreaterThan(10); expect(seenAt(w, far.y * w.size + far.x)).toBe(2); expect((await api.ok('map', { layers: ['lines'], x0: far.x - w.ox, y0: far.y - w.oy, x1: far.x - w.ox + 10, y1: far.y - w.oy })).layers.lines.text).toMatch(/00-+00/);
  });
  it('la prima linea dice che il servizio di sempre resta, la seconda non lo ripete', async () => { expect((await create()).usual_service).toMatch(/^Dove non passano linee resta il servizio di sempre/); expect((await create({ name: 'Altra' })).usual_service).toBeUndefined(); });
  it('un salvataggio cattivo non la rompe', async () => {
    await create(); const o = JSON.parse(text(g)), S = o.state.lines, far = Array.from({ length: 6000 }, () => 5); S.list.push(...Array.from({ length: 60 }, (_, k) => ({ ...plain(S.list[0]), id: k + 2, route: far })), { id: 'x' }, null, { ...plain(S.list[0]), id: 99, stops: [] }); S.list[0].fleet = { peak: 1e9 }; S.run = { __proto__: { a: 1 }, '1': 'x', '1:0': 4, '1:1a': -4 }; S.seq = 1; o.state.lines.list[0].f = { riders: 1, why: 'constructor' };
    const q = Game.load(o); expect(q.state.lines.list.length).toBeLessThanOrEqual(40); expect(q.state.lines.list.reduce((s, l) => s + (l.route?.length || 0), 0)).toBeLessThanOrEqual(ALL_TILES); expect(q.state.lines.seq).toBeGreaterThan(Math.max(...q.state.lines.list.map(l => l.id))); q.runDays(62); councilReport(q); await client(q).ok('lines', {}); await client(q).ok('problems', {});
  });
  it('check non tocca una linea buona', async () => { await create(); const S = plain(g.state.lines); expect(check(plain(S), { world: g.world, state: g.state })).toEqual(S); });
});

describe('tram e metropolitana', () => {
  let base, g, api; beforeAll(() => { base = demo('large', 42); }); beforeEach(() => { g = copy(base); api = client(g); });
  for (const mode of ['tram', 'metro']) it(`${mode}: una rete proposta, gente a bordo, e gli autobus restano quelli di sempre`, async () => {
    const bit = LAYER[mode], d = await api.ok('suggest_lines', { mode, count: 3 }); expect(d.count).toBeGreaterThan(0); g.refreshUtilities(); const T = g.sim.traffic, L = g.state.lines.list; let bus = 0; for (const b of T.board) if (b & 8) bus++; expect(bus).toBeGreaterThan(100);
    for (const l of L) { expect(l.mode).toBe(mode); expect(holds(g.world, l)).toBe(true); for (const q of l.stops) expect(T.board[q.y * g.world.size + q.x] & (1 << bit)).toBeTruthy(); }
    months(g, 3); expect(total(g, l => l.f.riders)).toBeGreaterThan(100); expect(Math.abs(total(g, l => l.stops.reduce((s, q) => s + q.f.on - q.f.off, 0)))).toBeLessThanOrEqual(total(g, l => l.stops.length)); // who gets on gets off: each figure is rounded by itself
  });
});

describe('un ponte stanco', () => {
  let base, g, span, tiles; const bit = 1 << LAYER.bus, passes = T => tiles.filter(i => T.mask[i] & bit).length;
  beforeAll(async () => { base = aged(['wear']); base.state.sandbox = true; span = bridge(base); const w = base.world, ends = []; for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) { let { x, y } = span.at; while (w.net[y * w.size + x] & NET.BRIDGE) { x += dx; y += dy; } if (w.net[y * w.size + x] & NET.ROAD) ends.push({ x: x - w.ox, y: y - w.oy }); } await client(base).ok('create_line', { mode: 'bus', stops: ends }); });
  beforeEach(() => { g = again(base); tiles = g.state.lines.list[0].route.filter(i => g.world.net[i] & NET.BRIDGE); });
  const look = state => { g.state.wear.spans.find(s => s.id === span.id).state = state; g.sim.traffic.stale(); g.touchUtilities(); g.refreshUtilities(); return g.sim.traffic; };
  it('sano lo attraversa', () => { expect(tiles.length).toBeGreaterThan(1); expect(passes(look(undefined))).toBe(tiles.length); });
  for (const state of ['limit', 'shut']) it(`${state === 'limit' ? 'con il limite di peso' : 'chiuso'} ferma anche i mezzi della linea, e chi ne prova un’altra lo sa`, () => { expect(passes(look(state))).toBe(0); const T = new Trial(g); expect(passes(T.put(copies(g.state)).S)).toBe(0); });
});

describe('la terra che cresce e i limiti', () => {
  let g, api; beforeEach(() => { g = Game.widen(demo('small', 12), 512); api = client(g); });
  const stopsAt = () => g.save().state.lines.list.map(l => l.stops.map(q => [q.x, q.y]));
  it('su ogni lato le linee restano dove sono e continuano a girare', async () => {
    await api.ok('suggest_lines', { mode: 'bus', count: 2 }); g.refreshUtilities(); const w = () => g.world, where = () => g.state.lines.list.map(l => l.stops.map(q => [q.x - w().ox, q.y - w().oy])), before = where(), len = g.state.lines.list.map(l => l.route.length);
    for (const side of [0, 1, 2, 3]) { g.horizon.grow(side); g.refreshUtilities(); expect(where()).toEqual(before); for (const l of g.state.lines.list) expect(holds(g.world, l)).toBe(true); } expect(g.state.lines.list.map(l => l.route.length)).toEqual(len); months(g, 1); expect(g.state.lines.list.every(l => l.f && l.f.why !== 'broken')).toBe(true); expect(stopsAt()).toEqual(plain(copy(g).save().state.lines.list.map(l => l.stops.map(q => [q.x, q.y]))));
  });
  it('quaranta linee e non una di più', async () => {
    const { stops } = (await api.ok('suggest_lines', { mode: 'bus', count: 1, dry_run: true })).lines[0]; for (let k = 0; k < 40; k++) expect((await api.ok('create_line', { mode: 'bus', stops })).id).toBe(k + 1); expect((await api.no('create_line', { mode: 'bus', stops })).code).toBe('limit'); expect((await api.no('suggest_lines', { mode: 'bus', count: 2 })).code).toBe('limit'); months(g, 1); expect(g.state.lines.list).toHaveLength(40);
  });
});

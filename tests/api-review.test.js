// Every case here was a defect found by reviewing the control API: ways around the person's consent, answers that misled, work nobody could stop.
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { Game } from '../src/core/game.js';
import { CityApi, Guard, journalOf, openapi, statusFor } from '../src/api/index.js';
import { books, jobYearly } from '../src/api/running.js';
import { inputFrom, parse, words } from '../bin/lib/args.mjs';
import { cmdLine } from '../bin/lib/show.mjs';
import { TOOLS } from '../src/core/catalog.js';
import { distances } from '../src/api/sites.js';
import { NET } from '../src/core/constants.js';

vi.setConfig({ testTimeout: 60000, hookTimeout: 90000 });

const road = { tool: 'road', x0: 10, y0: 56, x1: 20, y1: 56 }, plant = { tool: 'b_pp_oil', x0: 24, y0: 53 };
const starter = [{ tool: 'road', x0: 10, y0: 56, x1: 28, y1: 56 }, { tool: 'z_rl', x0: 10, y0: 57, x1: 18, y1: 59 }, { tool: 'z_il', x0: 21, y0: 57, x1: 27, y1: 59 }, { tool: 'wire', x0: 18, y0: 59, x1: 21, y1: 59 }, plant, { tool: 'wire', x0: 25, y0: 55, x1: 25, y1: 57 }];
/** An empty city runs a year in half a second: here it takes its time, so that there is something left to stop. */
const slow = g => { const pump = g.pumpUtilities.bind(g); g.pumpUtilities = ms => { const t = performance.now() + 2; while (performance.now() < t); return pump(ms); }; };
let game, guard, api, room; beforeEach(() => { game = Game.create({ size: 'small', seed: 'prova', year: 1950, settle: false }); guard = new Guard({ level: 'act' }); api = new CityApi(game, { actor: 'aiuto', guard, live: true }); room = api.room; journalOf(game); });

describe('spese che si ripetono', () => {
  it('la stima è quella del bilancio del gioco', async () => { const y = jobYearly(game, plant), before = books(game).expense; expect(y).toBeGreaterThan(100); expect((await api.call('build', plant)).data.yearly_cost).toBe(Math.round(y)); expect(books(game).expense - before).toBeCloseTo(y, 6); game.sim.refreshBudget(); expect(game.sim.lastExpense).toBeCloseTo(books(game).expense, 6); });
  it('il limite conta la gestione, mese dopo mese', async () => { guard.limit = 700; expect((await api.call('build', plant)).ok).toBe(true); const y = guard.yearly(game.state); expect(y).toBeGreaterThan(100); await api.call('advance', { until: 'month' }); expect(guard.left(game.state)).toBeCloseTo(700 - y / 12, 3); });
  it('un posto che costa poco subito e molto ogni anno viene fermato', async () => { guard.limit = 575; const e = (await api.call('build', plant)).error; expect(e).toMatchObject({ code: 'limit', left: 575 }); expect(e.yearly_cost).toBeGreaterThan(100); expect(game.world.buildings.size).toBe(0); });
  it('fondi, prestiti e tasse abbassate pesano anche se non costano nulla oggi', async () => {
    await api.call('batch', { jobs: starter }); await api.call('advance', { days: 200 }); guard.ledger = []; guard.spent = 0; guard.limit = 1;
    expect((await api.call('take_loan', { amount: 5000 })).error.code).toBe('limit'); expect((await api.call('set_tax', { key: 'R', percent: 0 })).error.code).toBe('limit'); expect((await api.call('set_funding', { department: 'transport', percent: 120 })).ok).toBe(true); expect(guard.yearly(game.state)).toBeGreaterThan(0); expect(game.state.loans).toHaveLength(0); expect(game.state.taxes.R).toBe(10);
  });
  it('un prestito estinto e un lavoro annullato non pesano più, chiunque lo annulli', async () => { guard.limit = 50000; await api.call('take_loan', { amount: 1000 }); expect(guard.yearly(game.state)).toBeGreaterThan(50); await api.call('repay_loan', { index: 0 }); expect(guard.yearly(game.state)).toBe(0); await api.call('build', plant); expect(guard.yearly(game.state)).toBeGreaterThan(100); game.undo(); expect(guard.yearly(game.state)).toBe(0); });
  it('ciò che la persona approva non consuma il margine fisso', async () => { guard.level = 'suggest'; const { data } = await api.call('build', plant); expect(data.yearly_cost).toBeGreaterThan(100); expect(data.asks).toContain('24,53'); await room.decide(data.proposal, true); expect(guard.yearly(game.state)).toBe(0); expect(guard.spent).toBe(data.cost); });
  it('alzare le tasse non regala margine', async () => { await api.call('batch', { jobs: starter }); await api.call('advance', { days: 100 }); const y = guard.yearly(game.state); await api.call('set_tax', { key: 'R', percent: 20 }); expect(guard.yearly(game.state)).toBe(y); });
  it('demolire case costa le tasse di chi ci stava, disdire una vendita costa ciò che rendeva', async () => { await api.call('batch', { jobs: starter }); await api.call('advance', { days: 150 }); const all = { tool: 'bulldoze', x0: 10, y0: 57, x1: 18, y1: 59 }; expect((await api.call('preview', all)).data.yearly_cost).toBeGreaterThan(0); game.state.neighbors[1].deals.push({ kind: 'power', dir: 'sell', amount: 5, price: 240, until: 99999 }); guard.commit(game.state, 0); const y = guard.yearly(game.state); expect((await api.call('cancel_deal', { side: 1, index: 0 })).ok).toBe(true); expect(guard.yearly(game.state) - y).toBeCloseTo(240, 6); });
  it('una serie dà la stessa spesa annua, sommata lavoro per lavoro o tutta insieme', async () => { const dry = (await api.call('batch', { jobs: starter, dry_run: true })).data, { data } = await api.call('batch', { jobs: starter }); expect(data.yearly_cost).toBe(dry.yearly_cost); expect(guard.yearly(game.state)).toBeCloseTo(books(game).expense - books(Game.create({ size: 'small', seed: 'prova', year: 1950, settle: false })).expense, 4); });
  it('guardare i conti ipotetici non tocca quelli veri', () => { const before = JSON.stringify(game.save()); jobYearly(game, plant); books(game, { state: { loans: [{ remaining: 1, payment: 9 }] } }); expect(JSON.stringify(game.save())).toBe(before); });
});

describe('consenso', () => {
  beforeEach(() => slow(game));
  it('una proposta che intanto è rincarata va confermata di nuovo', async () => {
    game.takeLoan(500); game.takeLoan(9000); guard.level = 'suggest'; const { data } = await api.call('repay_loan', { index: 0 }); expect(data.asks).toContain('500'); game.repayLoan(0); const funds = game.state.funds, p = await room.decide(data.proposal, true);
    expect(p).toMatchObject({ status: 'waiting', cost: 9000 }); expect(p.why).toMatch(/conferma/); expect(game.state.funds).toBe(funds); expect((await room.decide(data.proposal, true)).status).toBe('done'); expect(game.state.loans).toHaveLength(0);
  });
  it('vale anche se cambia mentre il sì aspetta il suo turno', async () => {
    game.takeLoan(500); game.takeLoan(9000); guard.level = 'suggest'; const { data } = await api.call('repay_loan', { index: 0 }); guard.level = 'act'; const run = api.call('advance', { days: 720 }); await vi.waitFor(() => expect(game.state.totalDays).toBeGreaterThan(2));
    const yes = room.decide(data.proposal, true); game.repayLoan(0); room.halt('basta'); await run; expect(await yes).toMatchObject({ status: 'waiting' }); expect(game.state.loans).toHaveLength(1); expect(game.state.loans[0].amount).toBe(9000);
  });
  it('un comando in fila non cade su un\'altra città, né dopo che la persona ha spento', async () => {
    let now = game; const other = Game.create({ size: 'small', seed: 'altra', year: 1950, settle: false }), two = new CityApi(null, { getGame: () => now, guard, live: true }), run = two.call('advance', { days: 720 }), next = two.call('build', road); await vi.waitFor(() => expect(game.state.totalDays).toBeGreaterThan(2)); now = other; await run; expect((await next).error.code).toBe('refused'); expect([...other.world.net].some(Boolean)).toBe([...Game.create({ size: 'small', seed: 'altra', year: 1950, settle: false }).world.net].some(Boolean));
    guard.level = 'suggest'; const { data } = await api.call('build', road); guard.level = 'act'; const slowRun = api.call('advance', { days: 720 }); const yes = room.decide(data.proposal, true); guard.enabled = false; await slowRun; expect((await yes).status).toBe('failed'); expect(game.world.net[56 * 64 + 12]).toBe(0);
  });
  it('la persona legge che cosa verrebbe demolito', async () => { game.exec(plant); guard.level = 'suggest'; expect((await api.call('build', { tool: 'bulldoze', x0: 24, y0: 53, x1: 26, y1: 54 })).data.asks).toContain('Centralina diesel'); });
  it('provare una serie non chiede permessi', async () => { for (const level of ['look', 'suggest']) { guard.level = level; expect(await api.call('batch', { jobs: starter, dry_run: true })).toMatchObject({ ok: true, data: { would_do: starter.length } }); } expect(room.proposals).toHaveLength(0); expect(game.world.buildings.size).toBe(0); });
  it('accendere i disastri casuali è una scelta della persona', async () => { expect((await api.call('set_option', { option: 'disasters', value: true })).pending).toBe(true); expect((await api.call('set_option', { option: 'autoReplace', value: true })).pending).toBe(true); expect((await api.call('set_option', { option: 'autoReplace', value: false })).pending).toBeUndefined(); });
  it('i nomi che il pannello usa per la persona non si possono prendere', () => { for (const n of ['persona', 'Persona.', ' TU ', 'p\u200bersona', 'ｐｅｒｓｏｎａ', 'console', 'Gioco']) expect(api.as(n).actor, n).toBe('aiutante'); expect(api.as('Nicolò').actor).toBe('Nicolò'); expect(api.as('console', { local: true }).actor).toBe('console'); });
  it('togliere il permesso ferma il tempo già in corsa', async () => { const run = api.call('advance', { days: 700 }); await vi.waitFor(() => expect(game.state.totalDays).toBeGreaterThan(2)); guard.time = false; const { data } = await run; expect(data.days).toBeLessThan(700); expect(data.stopped_by).toMatch(/permessi/); });
  it('le proposte in attesa non vengono dimenticate', async () => { guard.level = 'suggest'; const first = (await api.call('build', road)).data.proposal; for (let k = 0; k < 70; k++) await room.decide((await api.call('undo')).data.proposal, false); expect((await api.call('proposals', { id: first })).data.status).toBe('waiting'); });
});

describe('lavoro che si può fermare', () => {
  beforeEach(() => slow(game));
  it('chi se ne va ferma il suo avanzamento e non lascia cose in fila', async () => { const a = new AbortController(), run = api.call('advance', { days: 700 }, { signal: a.signal }), next = api.call('build', road, { signal: a.signal }); await vi.waitFor(() => expect(game.state.totalDays).toBeGreaterThan(2)); a.abort(); expect((await run).data.days).toBeLessThan(700); expect((await next).error.code).toBe('cancelled'); expect(game.world.net[56 * 64 + 12]).toBe(0); });
  it('un avanzamento lungo risponde prima che chi chiama si stanchi, e dice quanto manca', async () => { room.patience = 60; await api.call('batch', { jobs: starter }); const { data } = await api.call('advance', { days: 720 }); expect(data.days + data.days_left).toBe(720); expect(data.days_left).toBeGreaterThan(0); expect(data.stopped_by).toMatch(/advance/); });
  it('un pennello smisurato viene rifiutato subito, anche in anteprima', async () => { const points = Array.from({ length: 400 }, (_, k) => [k % 2 ? 1023 : -512, k % 64]), t = performance.now(); for (const c of ['preview', 'build']) expect((await api.call(c, { tool: 'tree', points, radius: 8 })).error.code).toBe('invalid_input'); expect((await api.call('batch', { jobs: Array(200).fill({ tool: 'tree', x0: 0, y0: 0, x1: 63, y1: 63, radius: 8 }), dry_run: true })).error.code).toBe('invalid_input'); expect(performance.now() - t).toBeLessThan(3000); });
});

describe('risposte che non ingannano', () => {
  it('subito dopo aver costruito la mappa della corrente è già giusta', async () => { for (const live of [true, false]) { const a = new CityApi(Game.create({ size: 'small', seed: 'prova', year: 1950, settle: false }), { live }); await a.call('batch', { jobs: starter }); const l = (await a.call('map', { x0: 8, y0: 52, x1: 30, y1: 60, layers: ['power'] })).data.layers.power; expect(l.text).not.toContain('X'); expect(l.text).toContain('+'); } });
  it('due lettori fermi allo stesso evento in giorni diversi vedono ciascuno le sue differenze', async () => { await api.call('batch', { jobs: starter }); const a = (await api.call('status')).data.cursor, was = game.state.totalDays; journalOf(game).write = () => ({ seq: 0 }); await api.call('advance', { days: 90 }); const b = (await api.as('altro').call('status')).data.cursor; expect(b).not.toBe(a); const d = (await api.call('changes', { cursor: a })).data; expect(game.state.totalDays).toBe(was + 90); expect(d.figures.population.from).toBe(0); expect(d.figures.population.to).toBeGreaterThan(0); });
  it('le voci di spesa sommate danno la spesa annua dichiarata', async () => { await api.call('batch', { jobs: starter }); await api.call('advance', { days: 60 }); const f = (await api.call('finances')).data, sum = o => Object.values(o).reduce((a, q) => a + q.amount, 0); expect(Math.abs(sum(f.yearly_by_line.expense) - f.yearly_expense)).toBeLessThan(8); });
  it('una promessa nomina uno strumento che si può costruire', async () => { game.state.pledges.push({ kind: 'build', type: 'p_big', x: 20, y: 57, r: 12, due: 300, had: 0 }); const p = (await api.call('offers')).data.promises[0]; expect(TOOLS[p.tool]).toBeTruthy(); expect((await api.call('sites', { tool: p.tool, limit: 1 })).ok).toBe(true); });
  it('il primo buio ferma chi aspetta un evento, il buio che continua no', async () => {
    let day = 0; const step = game.sim.step.bind(game.sim); vi.spyOn(game.sim, 'step').mockImplementation(ms => { const r = step(ms), d = game.state.totalDays; if (d !== day && d % 30 === 5) game.sim.report('blackout', { pct: 20 }, 'bad'); day = d; return r; });
    const a = (await api.call('advance', { days: 100, until: 'event' })).data; expect(a.days).toBe(5); expect(a.stopped_by).toMatch(/evento: .*(20%|buio)/); expect((await api.call('advance', { days: 100, until: 'event' })).data.days).toBe(100);
  });
  it('il giornale non ripete ciò che è appena stato annunciato', () => { const J = journalOf(game), n = J.list.length; game.emit('modern', { kind: 'curtailed', title: 'Sole e vento buttati', text: 'Si sprecano 60 MWh.', tone: 'neutral' }); game.news({ headline: 'Sole e vento buttati', body: 'Si sprecano 60 MWh.' }); expect(J.list.slice(n).map(e => e.text)).toEqual(['Sole e vento buttati. Si sprecano 60 MWh.']); });
  describe('i rimedi di problems', () => {
    let fix, reach; beforeEach(async () => { await api.call('batch', { jobs: starter }); await api.call('advance', { days: 240 }); fix = async re => (await api.call('problems', { limit: 25 })).data.problems.find(p => re.test(p.title))?.fixes[0]; reach = () => distances(game.world, i => !!(game.world.net[i] & NET.ROAD)); });
    it('una zona nuova sta tutta entro tre caselle da una strada', async () => { const f = await fix(/case senza posto/), { x0, y0, x1, y1 } = f.input, d = reach(); for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) expect(d[y * 64 + x], `${x},${y}`).toBeLessThanOrEqual(3); expect((await api.call(f.command, f.input)).ok).toBe(true); });
    it('una strada chiusa dalle case gira intorno e arriva alla rete', async () => { game.exec({ tool: 'z_rl', x0: 10, y0: 60, x1: 18, y1: 62 }); const f = await fix(/lontane da ogni strada/); expect((await api.call(f.command, f.input)).ok).toBe(true); const d = distances(game.world, i => i === 56 * 64 + 12, i => !!(game.world.net[i] & NET.ROAD)); for (let i = 0; i < 64 * 64; i++) if (game.world.net[i] & NET.ROAD) expect(d[i], `${i % 64},${i >> 6}`).toBeGreaterThanOrEqual(0); });
  });
  it('ogni codice d\'errore ha uno stato HTTP e sta in OpenAPI', () => { const codes = openapi().components.schemas.Error.properties.code.enum, R = openapi().paths['/api/commands/build'].post.responses; for (const c of codes) if (!['unauthorized', 'forbidden'].includes(c)) expect(Object.keys(R), c).toContain(String(statusFor({ ok: false, error: { code: c } }))); });
});

describe('parole della riga di comando', () => {
  it('nessun campo arriva ai prototipi', () => { for (const w of ['constructor.prototype.preso=1', '__proto__.preso=1', 'a.constructor.preso=1', 'prototype=1']) expect(() => inputFrom([w], { properties: {} }), w).toThrow(/non valido/); expect({}.preso).toBeUndefined(); expect(() => parse(['--constructor', 'x'], { json: 'flag' })).toThrow(/sconosciuta/); expect(() => inputFrom(['near=3', 'near.x=4'], { properties: {} })).toThrow(/due volte/); });
});

describe('righe da copiare', () => {
  it('un rimedio si incolla nella shell e torna uguale', () => { const input = { tool: 'road', points: [[53, 79], [53, 80]], text: 'L\'arco', radius: 2 }, line = cmdLine({ command: 'build', input }); expect(line).toContain("points='[[53,79],[53,80]]'"); expect(inputFrom(words("points='[[53,79],[53,80]]' tool=road"), { properties: { points: { type: 'array' }, tool: { type: 'string' } } })).toEqual({ points: input.points, tool: 'road' }); });
  it('un campo che non esiste viene nominato, non scambiato per JSON rotto', async () => { const input = inputFrom(['query=parco'], { properties: { search: { type: 'string' } } }); expect(input).toEqual({ query: 'parco' }); expect((await api.call('catalog', input)).error.message).toMatch(/query: campo sconosciuto/); });
});

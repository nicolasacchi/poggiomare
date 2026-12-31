import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest';
import { Game } from '../src/core/game.js';
import { buildDemoCity } from '../src/core/scenarios.js';
import { TOOLS } from '../src/core/catalog.js';
import { CityApi, REGISTRY, validate, journalOf, GUIDE, openapi, toolsOf, mapText } from '../src/api/index.js';
import { readFileSync } from 'node:fs';
import { ANNA, TOWN, gulf, viewOf } from './region-fixture.js';
import { listed } from '../server/commands.mjs';
import { lifeCases } from './life-cases/index.js';
import { applyOp } from '../src/net/protocol.js';

vi.setConfig({ testTimeout: 60000, hookTimeout: 90000 }); // the machine may be busy with other work

const small = (o = {}) => Game.create({ size: 'small', seed: 'prova', year: 1950, settle: false, ...o });
const starter = [{ tool: 'road', x0: 10, y0: 56, x1: 28, y1: 56 }, { tool: 'z_rl', x0: 10, y0: 57, x1: 18, y1: 59 }, { tool: 'z_il', x0: 21, y0: 57, x1: 27, y1: 59 }, { tool: 'wire', x0: 18, y0: 59, x1: 21, y1: 59 }, { tool: 'z_cl', x0: 10, y0: 53, x1: 14, y1: 55 }, { tool: 'wire', x0: 12, y0: 55, x1: 12, y1: 57 }, { tool: 'b_pp_oil', x0: 24, y0: 53 }, { tool: 'wire', x0: 25, y0: 55, x1: 25, y1: 57 }];
let game, api, ok, no, sea;
/** A gulf kept in memory in the place of the server. The clock is just after the last photograph, so that the emergency is still fresh. */
const region = (o = {}) => { sea = gulf(); const now = Math.max(...Object.values(sea.cities).map(c => c.snapAt)) + 1000; api.room.host.region = () => { const view = viewOf(ANNA, sea); return { view, me: view.cities[TOWN.a], online: [TOWN.b], run: async op => { const r = applyOp(sea, op, ANNA, now); if (r.ok) sea = r.region; return r.ok ? { ok: true, made: r.made } : { ok: false, error: { code: r.error, text: 'No' } }; }, ...o }; }; };
beforeEach(() => {
  game = small(); api = new CityApi(game, { actor: 'prova' });
  ok = async (name, input) => { const r = await api.call(name, input); expect(r, `${name} ${JSON.stringify(input)}: ${JSON.stringify(r.error)}`).toMatchObject({ ok: true, command: name }); return r.data; };
  no = async (name, input) => { const r = await api.call(name, input); expect(r.ok, name).toBe(false); expect(r.error.message.length).toBeGreaterThan(5); return r.error; };
});

describe('registro dei comandi', () => {
  // one meaningful call for every command; [input, check, prepare]
  const CASES = {
    help: [{ command: 'build' }, d => expect(d.input.properties.tool.enum).toContain('road')], guide: [{}, d => expect(d.text).toBe(GUIDE)], status: [{}, d => expect(d).toMatchObject({ population: 0, size: 64, funds: 21000 })], problems: [{}, d => expect(d.problems[0].id).toBe('empty')],
    map: [{ x0: 0, y0: 50, x1: 20, y1: 60, layers: ['base', 'height'] }, d => expect(Object.keys(d.layers)).toEqual(['base', 'height'])], sites: [{ area: [13, 7] }, d => expect(d.sites.length).toBeGreaterThan(0)], tile: [{ x: 10, y: 53 }, d => expect(d.title.length).toBeGreaterThan(2)],
    building: [{ id: 1 }, d => expect(d.type).toBe('pp_oil'), () => ok('build', starter[6])], buildings: [{ group: 'public' }, d => expect(d.total).toBe(1), () => ok('build', starter[6])], finances: [{}, d => expect(d.taxes.R).toBe(10)], demand: [{}, d => expect(d.demand_percent.R).toBeGreaterThan(0)], people: [{}, d => expect(d.ages_by_5_years.length).toBeGreaterThan(10)], council: [{}, d => expect(d.advisors).toHaveLength(5)],
    neighbours: [{}, d => expect(d.neighbours).toHaveLength(4)], offers: [{}, d => expect(d.offers).toEqual([])], honours: [{}, d => expect(d.qualities).toHaveLength(12)], works: [{}, d => expect(d.paces.length).toBe(3)], scenario: [{}, d => expect(d.active).toBe(false)], modern: [{ section: 'corrente' }, d => { expect(d.themes[0].id).toBe('grid'); expect(d.by_hour.usual_day.demand).toHaveLength(24); }], who: [{ x: 20, y: 56 }, d => expect(d).toMatchObject({ street: 'strada', by_hour: expect.any(Array) }), () => ok('build', starter[0])], news: [{}, d => expect(d.items).toBeInstanceOf(Array)],
    history: [{ keys: ['population'], months: 12 }, d => expect(d.series.population.length).toBeGreaterThan(0), () => ok('advance', { days: 61 })], events: [{}, d => expect(d.events.at(-1).text).toMatch(/^Strada/), () => ok('build', starter[0])], changes: [() => ({ cursor: journalOf(game).cursor }), d => expect(d.reset).toBe(false)], catalog: [{ topic: 'tools', group: 'power' }, d => expect(d.items.some(t => t.tool === 'b_pp_oil')).toBe(true)], proposals: [{}, d => expect(d.proposals).toEqual([])], saves: [{}, d => expect(d.saves).toEqual([])],
    preview: [starter[0], d => { expect(d.possible).toBe(true); expect(game.state.funds).toBe(21000); }], build: [starter[0], d => { expect(d.changed).toBe(19); expect(game.state.funds).toBe(21000 - d.cost); }], batch: [{ jobs: starter }, d => expect(d).toMatchObject({ complete: true, done: starter.length })], undo: [{}, d => { expect(d.undone).toBe(1); expect(d.refund).toBeGreaterThan(0); expect(game.state.funds).toBe(21000); }, () => ok('build', starter[0])],
    dispatch: [{ unit: 'fire', x: 20, y: 56 }, d => expect(d.sent).toBe('fire'), async () => { await ok('batch', { jobs: starter }); const s = await ok('sites', { tool: 'b_s_fire', limit: 1 }); await ok('build', { tool: 'b_s_fire', x0: s.sites[0].x0, y0: s.sites[0].y0, turn: s.sites[0].turn }); await ok('trigger_disaster', { type: 'fire', x: 25, y: 53 }); }],
    advance: [{ days: 3 }, d => expect(d).toMatchObject({ days: 3, date: { day: 4 } })], speed: [{ value: 2 }, () => expect(game.state.speed).toBe(2)], set_tax: [{ key: 'C', percent: 8.5 }, () => expect(game.state.taxes.C).toBe(8.5)], set_funding: [{ department: 'school', percent: 90 }, () => expect(game.state.funding.school).toBe(90)], set_ordinance: [{ id: 'portinaie', active: true }, () => expect(game.state.ordinances.portinaie).toBe(true)],
    take_loan: [{ amount: 500 }, () => expect(game.state.funds).toBe(21500)], repay_loan: [{ index: 0 }, () => expect(game.state.loans).toHaveLength(0), () => ok('take_loan', { amount: 500 })],
    answer_offer: [{ id: 77, accept: false }, () => expect(game.state.offers).toHaveLength(0), () => { game.state.offers.push({ id: 77, kind: 'park', title: 'Una prova', text: 'Testo', expires: 90, data: {} }); }],
    sign_deal: [() => deal, () => expect(game.state.neighbors[deal.side].deals).toHaveLength(1), () => border()], cancel_deal: [() => ({ side: deal.side, index: 0 }), () => expect(game.state.neighbors[deal.side].deals).toHaveLength(0), async () => { await border(); await ok('sign_deal', deal); }],
    choose_honour: [{ proposal: 5, work: 'hw_teatro' }, d => { expect(d.tool).toBe('b_hw_teatro'); expect(game.state.unlocked).toContain('hw_teatro'); }, () => { game.state.honours.proposals.push({ id: 5, quality: 'mare', options: ['hw_teatro', 'hw_loggia', 'hw_officina'], day: 0 }); }],
    region: [{}, d => { expect(d.cities.find(c => c.city === TOWN.b)).toMatchObject({ border: 'E', can_trade: { power: { we_can_sell: expect.any(Number) } } }); expect(d.contracts[0].status).toBe('waiting_for_us'); }, () => region()], region_offer: [{ city: TOWN.b, goods: 'power', direction: 'sell', amount: 40, price: 160 }, d => expect(d.contract).toMatch(/^c\d+$/), () => region()], region_answer: [() => ({ contract: sea.contracts[0].id, action: 'accept' }), () => expect(sea.contracts[0].status).toBe('active'), () => region()],
    region_give: [{ work: 'fari', amount: 500 }, d => { expect(d.cost).toBe(500); expect(sea.works[0].given[TOWN.a]).toBe(500); }, () => region()], region_aid: [{ city: TOWN.c, unit: 'fire' }, d => expect(d.sent).toBe('fire'), () => region()], region_work: [{ kind: 'vena' }, () => expect(sea.works).toHaveLength(2), () => region()], region_say: [{ text: 'Buonasera' }, () => expect(sea.chat.at(-1).text).toBe('Buonasera'), () => region()],
    choose_work: null, set_work_pace: null, // proven below, on a city that has building sites
    trigger_disaster: [{ type: 'storm' }, () => expect(game.state.disasters.length).toBe(1)], set_option: [{ option: 'autoReplace', value: false }, () => expect(game.state.settings.autoReplace).toBe(false)], new_game: [{ name: 'Altra', size: 'small', seed: 'altra' }, d => { expect(d).toMatchObject({ city: 'Altra', population: 0 }); expect(api.game).not.toBe(game); }], start_scenario: [{ id: 'ginestra' }, d => expect(d.scenario).toBe('ginestra')],
    land: [{ action: 'found' }, d => expect(d.editor).toBe(false), async () => { await ok('new_game', { size: 'small', seed: 'x', editor: true }); await ok('land', { action: 'sea_level', level: 3 }); await ok('land', { action: 'regenerate', seed: 'y' }); }], save: [{ id: 'uno' }, d => expect(d.saved).toBe('uno')], load: [{ id: 'uno' }, () => expect(api.game).not.toBe(game), () => ok('save', { id: 'uno' })],
    ...lifeCases({ ok: (...a) => ok(...a), game: () => game }), // of docs/VITA.md: a file for each feature, in tests/life-cases
    note: [{ text: 'Ciao' }, () => expect(journalOf(game).list.at(-1)).toMatchObject({ kind: 'note', actor: 'prova', text: 'Ciao' })],
  };
  let deal = null; // a wire to the western edge opens the trade with that neighbour
  const border = async () => { await ok('batch', { jobs: [...starter, { tool: 'wire', x0: 0, y0: 54, x1: 10, y1: 54 }] }); await ok('advance', { days: 2 }); const n = (await ok('neighbours')).neighbours.find(q => q.can_sign.length); deal = { side: n.side, kind: n.can_sign[0].kind, direction: n.can_sign[0].direction }; };
  for (const name of Object.keys(CASES)) if (CASES[name]) it(`${name} funziona`, async () => { const [input, check, prepare] = CASES[name]; await prepare?.(); await check(await ok(name, typeof input === 'function' ? input() : input)); });
  it('ogni comando ha la sua prova', () => { expect(Object.keys(CASES).sort()).toEqual(Object.keys(REGISTRY).sort()); });
  it('ogni esempio pubblicato rispetta il suo schema', () => { for (const c of CityApi.describe()) if (c.example) expect(validate(c.input, c.example).errors, c.name).toEqual([]); });
  it('strumenti, mappe e uso si leggono dalle tabelle vive', () => { const d = CityApi.describe(['build'])[0]; for (const id of Object.keys(TOOLS)) if (id !== 'query' && !id.startsWith('dispatch_')) expect(d.input.properties.tool.enum).toContain(id); });
  it('OpenAPI e strumenti MCP nascono dagli stessi comandi', () => { const names = Object.keys(REGISTRY); expect(Object.keys(openapi().paths).filter(p => p.startsWith('/api/commands/')).map(p => p.slice(14))).toEqual(names); expect(toolsOf().map(t => t.name)).toEqual(names); for (const t of toolsOf()) { expect(t.inputSchema.type).toBe('object'); expect(JSON.stringify(t.inputSchema)).not.toContain('x-alias'); } });
  it('i documenti nominano ogni comando del server, e solo quelli', () => { const t = readFileSync('docs/API.md', 'utf8').split('<!-- comandi:')[1]; expect([...t.matchAll(/^#### `(\w+)`/gm)].map(m => m[1]).sort()).toEqual(listed().map(c => c.name).sort()); });
});

describe('grandi opere', () => {
  let city, a;
  beforeAll(() => { city = Game.create({ size: 'large', seed: 42, year: 2008, sandbox: true }); buildDemoCity(city); city.runDays(35); a = new CityApi(city, { actor: 'prova' }); }, 90000);
  it('ritmo e scelta passano dal gioco', async () => {
    const w = (await a.call('works')).data.sites, open = w.find(q => q.phase && !q.decide), ask = w.find(q => q.decide); expect(w.length).toBeGreaterThan(0);
    if (open) expect(await a.call('set_work_pace', { building: open.building, pace: 0 })).toMatchObject({ ok: true }); if (ask) expect(await a.call('choose_work', { building: ask.building, choice: 'b' })).toMatchObject({ ok: true }); expect(open || ask).toBeTruthy();
  });
  it('ogni risposta ha una misura contenuta anche in una grande città', async () => {
    for (const c of CityApi.describe()) if (c.kind === 'read') { const r = await a.call(c.name, c.name === 'changes' ? { cursor: 'aaaaa-0' } : c.name === 'sites' || c.name === 'tile' || c.name === 'building' || c.name === 'preview' ? c.example : {}); expect(JSON.stringify(r).length, c.name).toBeLessThan(26000); }
  });
  it('la mappa di una regione grande è riassunta e quella piccola è esatta', async () => {
    const all = (await a.call('map')).data, part = (await a.call('map', { x0: 40, y0: 40, x1: 79, y1: 69 })).data; expect(all.step).toBeGreaterThan(1); expect(part.step).toBe(1); const rows = part.layers.base.text.split('\n').filter(l => /^\s*\d+ /.test(l) && l.length > 40); expect(rows.filter(l => l.length === rows.at(-1).length)).toHaveLength(30); expect(mapText(part)).toContain('strada');
  });
  it('i posti proposti sono davvero costruibili e i rimedi passano l\'anteprima', async () => {
    for (const tool of ['b_s_school', 'b_w_pump', 'b_pp_wind', 'b_p_garden']) for (const s of (await a.call('sites', { tool })).data.sites) expect(city.preview({ tool, x0: s.x0, y0: s.y0, turn: s.turn }).ok).toBe(true);
    for (const p of (await a.call('problems', { limit: 30 })).data.problems) for (const f of p.fixes) { expect(Object.hasOwn(REGISTRY, f.command)).toBe(true); expect(validate(CityApi.describe([f.command])[0].input, f.input).errors, JSON.stringify(f)).toEqual([]); if (f.command === 'build') expect(city.preview(f.input).ok, `${p.id} ${JSON.stringify(f.input)}`).toBe(true); }
  });
});

describe('lavori in serie', () => {
  const bad = { tool: 'b_s_school', x0: 10, y0: 56 };
  it('none non tocca nulla se uno solo non va', async () => { const e = await no('batch', { jobs: [...starter, bad], on_error: 'none' }); expect(e.message).toContain(`lavoro ${starter.length + 1} di ${starter.length + 1}, `); expect(game.state.funds).toBe(21000); expect(game.world.buildings.size).toBe(0); });
  it('stop tiene il già fatto e dice dove si è fermato', async () => { const d = await ok('batch', { jobs: [starter[0], bad, starter[1]] }); expect(d).toMatchObject({ done: 1, complete: false, stopped_at: 1 }); });
  it('continue salta il rifiutato', async () => { expect(await ok('batch', { jobs: [starter[0], bad, starter[1]], on_error: 'continue' })).toMatchObject({ done: 2, of: 3 }); });
  it('la prova generale dà lo stesso costo dell\'esecuzione e non lascia traccia', async () => { const before = JSON.stringify(game.save()), t = await ok('batch', { jobs: starter, dry_run: true }); expect(JSON.stringify(game.save())).toBe(before); const r = await ok('batch', { jobs: starter }); expect(t.total_cost).toBe(r.total_cost); });
});

describe('dati sbagliati', () => {
  it('spiega come rimediare', async () => {
    expect((await no('buidl')).hint).toContain('build'); expect((await no('build', { tool: 'raod', x0: 1, y0: 1 })).message).toContain('road'); expect((await no('build', { tool: 'road', x: 1 })).message).toContain('x0'); expect((await no('build', { tool: 'road' })).message).toContain('x0'); expect((await no('sites', {})).hint).toContain('area'); expect((await no('map', { layers: ['boh'] })).hint).toContain('base'); expect((await no('tile', { x: 500, y: 1 })).hint).toContain('status.land'); expect((await no('load', { id: '../../etc/passwd' })).code).toBe('invalid_input'); expect((await no('screenshot')).code).toBe('unknown_command');
  });
  it('mille richieste a caso non lanciano mai, non rompono e non corrompono la città', async () => {
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {}); let seed = 12345; const rnd = n => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed % n; }, junk = [null, undefined, NaN, Infinity, -1, 0, 1e99, 3.5, '', 'x', '<b>', '__proto__', '\u202e\u0000', [], [[]], {}, { a: 1 }, true, 'road', 63, 64, 'z'.repeat(5000), [1, 2, 3], { x: 1 }, -0, '10'], names = Object.keys(REGISTRY).filter(n => !['new_game', 'start_scenario', 'load', 'advance'].includes(n));
    const from = (s, depth = 0) => { if (rnd(5) === 0 || depth > 4) return junk[rnd(junk.length)]; if (s.enum) return s.enum[rnd(s.enum.length)]; if (s.type === 'integer' || s.type === 'number') return (s.minimum ?? -5) + rnd((s.maximum ?? 70) - (s.minimum ?? -5) + 3); if (s.type === 'boolean') return !!rnd(2); if (s.type === 'string') return ['a', 'b1', 'nota'][rnd(3)]; if (s.type === 'array') return Array.from({ length: rnd(4) }, () => from(s.items, depth + 1)); if (s.type === 'object') { const o = {}; for (const k in s.properties) if (rnd(3) || s.required?.includes(k)) o[k] = from(s.properties[k], depth + 1); return o; } return junk[rnd(junk.length)]; };
    const schemas = Object.fromEntries(CityApi.describe(names).map(c => [c.name, c.input])); let good = 0; for (let k = 0; k < 1000; k++) { const n = names[rnd(names.length)], r = await api.call(n, from(schemas[n])); expect(r).toHaveProperty('ok'); if (r.ok) good++; else expect(r.error.code, `${n}: ${quiet.mock.calls.at(-1)}`).not.toBe('internal'); expect(Number.isFinite(game.state.funds)).toBe(true); }
    expect(good).toBeGreaterThan(100); for (const j of junk) expect((await api.call(j, j)).ok).toBe(false); expect({}.a).toBeUndefined(); expect(Game.load(JSON.parse(JSON.stringify(game.save()))).world.buildings.size).toBe(game.world.buildings.size); quiet.mockRestore();
  }, 90000);
  it('senza città lo dice, e le guide restano leggibili', async () => { const lone = new CityApi(null); expect((await lone.call('status')).error.code).toBe('no_city'); expect((await lone.call('guide')).ok).toBe(true); expect((await lone.call('new_game', { size: 'small' })).ok).toBe(true); expect((await lone.call('status')).ok).toBe(true); });
});

describe('tempo', () => {
  beforeEach(() => ok('batch', { jobs: starter }));
  it('si ferma a fine mese', async () => { expect(await ok('advance', { until: 'month' })).toMatchObject({ days: 30, stopped_by: 'fine del mese' }); });
  it('si ferma a un evento importante', async () => { const p = ok('advance', { days: 300, until: 'event' }); setTimeout(() => { journalOf(game).write('offer', 'Una proposta'); }, 0); const d = await p; expect(d.days).toBeLessThanOrEqual(300); expect(d.stopped_by).toMatch(/evento|giorni/); });
  it('si ferma quando la misura è raggiunta', async () => { const d = await ok('advance', { days: 400, condition: { metric: 'population', value: 20 } }); expect(d.condition_met).toBe(true); expect(d.days).toBeLessThan(400); expect(d.figures.population.to).toBeGreaterThanOrEqual(20); });
  it('changes racconta solo il nuovo', async () => { const { cursor } = await ok('status'); await ok('advance', { days: 90 }); const d = await ok('changes', { cursor }); expect(d.figures.population.to).toBeGreaterThan(d.figures.population.from); expect(Object.keys(d.built).length).toBeGreaterThan(0); expect((await ok('changes', { cursor: d.cursor })).events).toEqual([]); expect((await ok('changes', { cursor: 'zzzzz-4' })).reset).toBe(true); });
});

describe('il golfo comandato da fuori', () => {
  let guard, buying; 
  beforeEach(() => { guard = api.room.guard; region(); buying = i => api.call('region_offer', { city: TOWN.b, goods: 'power', direction: 'buy', ...i }); });
  it('senza un golfo risponde che non è disponibile', async () => { api.room.host.region = () => null; for (const [c, i] of [['region', {}], ['region_give', { city: TOWN.b, amount: 5 }]]) expect((await no(c, i)).code).toBe('unavailable'); });
  it('chi può solo guardare legge ma non dona', async () => { guard.level = 'look'; await ok('region', {}); expect((await no('region_give', { city: TOWN.b, amount: 5 })).code).toBe('not_allowed'); });
  it('chi deve chiedere lascia una proposta con il prezzo e una frase chiara', async () => { guard.level = 'suggest'; const r = await api.call('region_give', { city: TOWN.b, amount: 700, note: 'per il faro' }); expect(r).toMatchObject({ ok: true, pending: true, data: { cost: 700 } }); expect(r.data.asks).toContain('Montesale'); expect(sea.cities[TOWN.b].book.sum).toBe(-3000); await api.room.decide(r.data.proposal, true); expect(sea.cities[TOWN.b].book.sum).toBe(-2300); });
  it('doni e opere contano nel limite di spesa', async () => { guard.limit = 1000; await ok('region_give', { city: TOWN.b, amount: 600 }); expect((await no('region_give', { work: 'fari', amount: 600 })).code).toBe('limit'); await ok('region_give', { work: 'fari', amount: 400 }); });
  it('le rate di un contratto contano finché il contratto c\'è', async () => {
    guard.limit = 100; sea.contracts = []; sea.cities[TOWN.b].snap.power = { supply: 900, demand: 100 }; expect((await buying({ amount: 300, price: 1500 })).error.code).toBe('limit'); const r = await buying({ amount: 150, price: 900 }); expect(r.ok, JSON.stringify(r)).toBe(true); expect(guard.yearly(game.state)).toBe(900);
    await ok('region_answer', { contract: r.data.contract, action: 'withdraw' }); expect(guard.yearly(game.state)).toBe(0);
  });
  it('non dona più di quanto c\'è in cassa', async () => { expect((await no('region_give', { city: TOWN.b, amount: 40000 })).code).toBe('refused'); });
  it('parlare agli altri a nome della persona richiede sempre il suo sì', () => { expect(guard.verdict(REGISTRY.region_say, true, {})).toBe('ask'); });
  it('vuole una destinazione sola', async () => { expect((await no('region_give', { amount: 5 })).code).toBe('invalid_input'); expect((await no('region_give', { amount: 5, city: TOWN.b, work: 'fari' })).code).toBe('invalid_input'); });
});

// The command `guide` answers in Italian, docs/llm.md carries its translation. Words are free, the rest is not: line by line the same commands, fields and examples (what is in backticks) and the same figures, also those written in letters.
const FIGURES = {
  it: { due: 2, tre: 3, quattro: 4, cinque: 5, sette: 7, otto: 8, nove: 9, dieci: 10, dodici: 12, quindici: 15, venti: 20, "vent'": 20, trenta: 30, terzo: '1/3', quinto: '1/5', dodicesimo: '1/12' },
  en: { two: 2, both: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12, fifteen: 15, twenty: 20, thirty: 30, third: '1/3', fifth: '1/5', twelfth: '1/12' },
};
/** What a translation must keep of a line: { codes, figures }, each in order of name. «sei» is a number only before something that is counted: elsewhere it means "you are". */
function keptOf(line, lang) {
  const codes = line.match(/`[^`]*`/g) || [], words = line.replace(/`[^`]*`/g, ' ').toLowerCase().replace(/’/g, "'"), digits = (words.match(/(?<![\w.])-?\d+(?:[.,]\d+)*|\d+/g) || []).map(t => (lang === 'it' ? t.replace(/\./g, '').replace(',', '.') : t.replace(/,/g, '')));
  const said = (words.match(/vent'|\p{L}+/gu) || []).filter(w => Object.hasOwn(FIGURES[lang], w)).map(w => String(FIGURES[lang][w])), six = lang === 'it' ? (words.match(/(?<!\p{L})sei (?=parti|mesi|anni|giorni|caselle|settori|volte)/gu) || []).map(() => '6') : [];
  return { codes: codes.sort(), figures: [...digits, ...said, ...six].sort() };
}
/** [{ title, lines }]: the lines under each heading; the first part has no title. */
const partsOf = text => text.trim().split(/^## /m).map((t, i) => { const lines = t.split('\n').map(l => l.trim()).filter(Boolean); return { title: i ? lines.shift() : '', lines }; });
/** Everything in which the two texts do not say the same. it: the answer of the command; en: the whole document. */
function driftOf(it, en) {
  const guide = /<!-- guide -->([\s\S]*?)<!-- \/guide -->/.exec(en)?.[1]; if (!guide) return ['docs/llm.md has lost the marks around the guide']; const a = partsOf(it.trim().replace(/^# .*\n/, '')), b = partsOf(guide); if (a.length !== b.length) return [`${a.length} sections in the command, ${b.length} in the document`];
  return a.flatMap((p, i) => (p.lines.length !== b[i].lines.length ? [`${p.title} / ${b[i].title}: ${p.lines.length} lines, ${b[i].lines.length} in the document`] : p.lines.flatMap((l, k) => { const x = keptOf(l, 'it'), y = keptOf(b[i].lines[k], 'en'); return ['codes', 'figures'].filter(f => x[f].join('\n') !== y[f].join('\n')).map(f => `${b[i].title || 'beginning'}, line ${k + 1}, ${f}: [${x[f].join(' ')}] in the command, [${y[f].join(' ')}] in the document`); })));
}
describe('the guide in two languages', () => {
  let page; beforeAll(() => { page = readFileSync('docs/llm.md', 'utf8'); });
  it('the document has the commands, the examples and the figures of the command, line by line', () => { expect(driftOf(GUIDE, page)).toEqual([]); });
  it.each([
    ['a figure', '**3 caselle**', '**4 caselle**', '**3 tiles**', '**4 tiles**'], ['a large figure', '9.000 abitanti', '9.500 abitanti', '9,000 inhabitants', '9,500 inhabitants'], ['a figure in letters', 'dieci o quindici anni', 'dieci o venti anni', 'ten or fifteen years', 'ten or twenty years'],
    ['a command', '`suggest_districts` disegna', '`create_district` disegna', '`suggest_districts` draws', '`create_district` draws'], ['an example', '{"area":[25,13]}', '{"area":[25,14]}', '{"area":[25,13]}', '{"area":[25,14]}'], ['a line', '\n- Leggi `error.hint`', '\nLeggi\n- Leggi `error.hint`', '\n- Read `error.hint`', '\nRead\n- Read `error.hint`'],
    ['a section', '\n## Conti', '\nConti', '\n## Accounts', '\nAccounts'],
  ])('%s that changes in one of the two is found, whichever it is', (_, was, is, wasEn, isEn) => {
    const it2 = GUIDE.replace(was, is), en2 = page.replace(wasEn, isEn); expect(it2).not.toBe(GUIDE); expect(en2).not.toBe(page); expect(driftOf(it2, page)).not.toEqual([]); expect(driftOf(GUIDE, en2)).not.toEqual([]); if (_ !== 'a line' && _ !== 'a section') expect(driftOf(it2, en2)).toEqual([]);
  });
});

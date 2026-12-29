// The contemporary city seen through the commands: everything that was added must be reachable, and its troubles explained with a remedy that works.
import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest';
import { Game } from '../src/core/game.js';
import { TOOLS, BUILDINGS, ORDINANCES, OVERLAYS } from '../src/core/catalog.js';
import { MODERN_IDS, MODERN_ORDINANCES, MODERN_OVERLAYS } from '../src/core/modern/definitions.js';
import { CURES } from '../src/ui/modern/words.js';
import { CityApi, Guard, toolsOf, REGISTRY, GUIDE } from '../src/api/index.js';
import { hallsOf, burdenOf, todayProblems } from '../src/api/today.js';
import { Mcp } from '../bin/lib/mcp.mjs';
import { autoplay, actionsFrom, rules } from '../scripts/api_autoplayer.mjs';
import { town } from './modern-town.js';

vi.setConfig({ testTimeout: 60000, hookTimeout: 120000 });
const asker = g => { const api = new CityApi(g, { actor: 'prova' }); return async (n, i) => { const r = await api.call(n, i); expect(r, `${n} ${JSON.stringify(r.error)}`).toMatchObject({ ok: true }); return r.data; }; };
/** Every problem of the contemporary part, remedies included. */
const troubles = g => { const out = []; todayProblems(g, (id, severity, title, cause, fixes, where) => out.push({ id, severity, title, cause, fixes, where }), { build: (ids, why, o) => ({ command: 'build', ids, why, ...o }), pipe: b => ({ command: 'build', pipe: b.id }) }); return Object.fromEntries(out.map(p => [p.id, { ...p, fixes: p.fixes().filter(Boolean) }])); };

describe('tutto ciò che è contemporaneo si raggiunge dai comandi', () => {
  let game, ask, tools, laws, layers; beforeAll(async () => { game = town(2045, { build: ['m_datacenter', 'm_exchange'] }); ask = asker(game); tools = (await ask('catalog', { topic: 'tools', limit: 100 })).items; laws = (await ask('catalog', { topic: 'ordinances', limit: 100 })).items; layers = (await ask('catalog', { topic: 'layers', limit: 100 })).items; });
  it('ogni edificio nuovo è nel catalogo, accettato da build e da sites', () => { for (const id of MODERN_IDS) { const t = tools.find(q => q.tool === `b_${id}`); expect(t?.about, id).toBeTruthy(); expect(t.locked, id).toBeUndefined(); expect(REGISTRY.build.input().properties.tool.enum).toContain(`b_${id}`); expect(REGISTRY.sites.input().properties.tool.enum).toContain(`b_${id}`); if (BUILDINGS[id].reach) expect(t.reach).toBe(BUILDINGS[id].reach); } });
  it('ogni ordinanza nuova si legge con i suoi effetti nel tempo e si mette in vigore', async () => { for (const o of MODERN_ORDINANCES) { expect(laws.find(q => q.id === o.id)?.then, o.id).toBe(o.then); expect((await ask('set_ordinance', { id: o.id, active: true })).active).toBe(true); await ask('set_ordinance', { id: o.id, active: false }); } });
  it('ogni mappa nuova si legge come testo e si mostra', async () => { for (const id of Object.keys(MODERN_OVERLAYS)) { expect(layers.some(q => q.id === id), id).toBe(true); expect(OVERLAYS[id]).toBeTruthy(); expect((await ask('map', { x0: 10, y0: 10, x1: 30, y1: 30, layers: [id] })).layers[id]).toBeTruthy(); } });
  it('modern dà tutti i temi della finestra, le sezioni, le ore del giorno peggiore e la storia', async () => {
    const all = await ask('modern'); expect(all.themes.map(t => t.id)).toEqual(game.sim.modern.report().map(q => q.id)); const seen = []; for (const section of ['corrente', 'strade', 'rete', 'casa', 'clima']) seen.push(...(await ask('modern', { section, years: 5 })).themes.map(t => t.id)); expect(seen.sort()).toEqual(all.themes.map(t => t.id).sort());
    const g = await ask('modern', { section: 'corrente', years: 5 }); expect(g.by_hour.day_without_wind_or_sun.demand).toHaveLength(24); expect(g.by_year.year).toBeInstanceOf(Array);
  });
  it('i rimedi sono gli stessi della finestra, e ognuno è un comando valido', async () => { const known = Object.values(CURES).flat().map(a => a.building || a.tool || a.ordinance); expect(known.length).toBeGreaterThan(20); for (const t of (await ask('modern')).themes) for (const c of t.remedies || []) { expect(REGISTRY[c.command], c.command).toBeTruthy(); if (c.command === 'sites') expect(TOOLS[c.input.tool]).toBeTruthy(); else if (c.command === 'set_ordinance') expect(ORDINANCES.some(o => o.id === c.input.id)).toBe(true); } });
  it('who racconta una casa, una persona, la sua giornata e una strada', async () => {
    const { people } = await ask('who', { limit: 3 }), one = await ask('who', { citizen: people[0].citizen, hour: 12 }), house = await ask('who', { building: one.home.id }); expect(people.length).toBeGreaterThan(0); expect(one).toMatchObject({ name: people[0].name, now: { hour: 12 } }); expect(one.day.length).toBeGreaterThan(2); expect(house).toMatchObject({ kind: 'case' }); expect(house.families.length).toBeGreaterThan(0);
    const w = game.world, i = w.net.findIndex((v, k) => v & 1 && !w.bld[k]); expect((await ask('who', { x: i % w.size, y: (i / w.size) | 0 })).by_hour).toHaveLength(24);
  });
  it('who spiega gli errori', async () => { const api = new CityApi(game); expect((await api.call('who', { citizen: 'Mario' })).error.code).toBe('invalid_input'); expect((await api.call('who', { x: 4 })).error.code).toBe('invalid_input'); expect((await api.call('who', { building: 999999 })).error.code).toBe('not_found'); });
});

describe('i guai contemporanei sono spiegati, con un rimedio', () => {
  let game, m, st; beforeEach(() => { game = town(2030, { build: ['m_datacenter'] }); m = game.sim.modern; st = game.state.modern; game.state.population = Math.max(5000, game.state.population); });
  const hall = () => [...game.world.buildings.values()].find(b => b.type === 'm_datacenter');
  it('sala dati senza fibra né acqua: quanto lavora e che cosa manca', () => { const b = hall(); b.powered = true; b.watered = false; m.fields.fibre.fill(0); const [h] = hallsOf(game), p = troubles(game)[`data_hall_${b.id}`]; expect(h).toMatchObject({ works: 7, fibre: false, dry: true }); expect(p.cause).toMatch(/fibra.*acqua|acqua.*fibra/s); expect(p.fixes.map(f => f.ids?.[0] || (f.pipe && 'tubo'))).toEqual(expect.arrayContaining(['m_exchange', 'tubo'])); });
  it('calore sprecato: propone la casa del calore entro la distanza utile', () => { const b = hall(); b.powered = b.watered = true; m.fields.fibre.fill(255); for (const h of game.world.buildings.values()) if (h.type === 'm_heat') h.powered = false; const p = troubles(game)[`data_heat_${b.id}`]; expect(p.fixes[0]).toMatchObject({ ids: ['m_heat'], within: 13 }); });
  it('picco della sera: ora, ammanco e centrale che lavora sempre', () => { Object.assign(st.grid, { short: 40, shortHours: 3, peakHour: 20 }); Object.assign(game.state.power, { capacity: 900, demand: 500 }); const p = troubles(game).modern_grid; expect(p.title).toContain('20'); expect(p.cause).toContain('40'); expect(p.fixes.some(f => f.command === 'build')).toBe(true); });
  it('affitti, carbonio e rete assente dicono causa e conseguenza', () => { Object.assign(st.housing, { burden: 0.45, pressure: 0.7 }); Object.assign(st, { network: 0.6, fibreCover: 0.1, mobileCover: 0 }); Object.assign(st.carbon, { met: false, perHead: 6, target: 2 }); st.books.expense = [[700, 'Quote di carbonio da comprare']]; const p = troubles(game); expect(p.modern_rent.cause).toMatch(/45% del reddito/); expect(p.modern_carbon.title).toContain('700'); expect(p.modern_fibre.cause).toMatch(/imprese/); for (const id of ['modern_rent', 'modern_carbon', 'modern_fibre']) expect(p[id].fixes.length, id).toBeGreaterThan(0); });
  it('ciò che non fa danni resta in fondo', () => { st.grid.curtailed = 300; st.grid.short = 0; expect(troubles(game).modern_curtailed.severity).toBeLessThan(20); });
  it('prima di pagare dice che cosa manca alla città per farla lavorare', () => { Object.assign(game.state.power, { capacity: 100, demand: 90 }); Object.assign(game.state.water, { supply: 50, demand: 40 }); m.fields.fibre.fill(0); const t = burdenOf(game, 'b_m_datacenter', { x0: 3, y0: 3, w: 4, h: 3 }).join(' '); expect(t).toMatch(/60 MW/); expect(t).toMatch(/62 unità/); expect(t).toMatch(/fibra/); });
});

describe('seguire problems basta a governare', () => {
  let api, first; beforeEach(async () => { api = new CityApi(null, { actor: 'prova' }); await api.call('new_game', { size: 'small', seed: 'prova', year: 2012 }); first = (await api.call('problems', { limit: 1 })).data.problems[0]; });
  it('la terra vuota offre un primo rione completo, che si popola', async () => { expect(first).toMatchObject({ id: 'empty', fixes: [{ command: 'batch' }, {}, {}] }); expect((await api.call('batch', first.fixes[0].input)).data.complete).toBe(true); await api.call('advance', { days: 90 }); expect(api.game.state.population).toBeGreaterThan(100); });
  it('un posto non è offerto a due rimedi insieme', async () => { await api.call('batch', first.fixes[0].input); await api.call('advance', { days: 120 }); Object.assign(api.game.state.demand, { R: 1, C: 1, I: 1 }); const at = (await api.call('problems', { limit: 30 })).data.problems.filter(p => /^room_/.test(p.id)).map(p => p.fixes[0]).filter(f => f.command === 'build').map(f => `${f.input.x0},${f.input.y0}`); expect(at.length).toBeGreaterThan(1); expect(new Set(at).size).toBe(at.length); });
  it('senza soldi il rimedio resta scritto, con il suo prezzo', async () => { api.game.state.funds = 5; const r = (await api.call('sites', { tool: 'b_s_school', limit: 1 })).data; expect(r.sites[0]).toMatchObject({ affordable: false, cost: expect.any(Number) }); expect(r.note).toContain('5'); });
});

describe('conti e scenari hanno un passo successivo', () => {
  let game, list, by; beforeEach(() => { game = town(1995); game.state.sandbox = false; const api = new CityApi(game, { actor: 'prova' }); list = async () => (await api.call('problems', { limit: 30 })).data.problems; by = async id => (await list()).find(p => p.id === id); });
  it('dopo il commissario propone di rimettere i fondi, se i conti lo permettono', async () => { for (const d in game.state.funding) game.state.funding[d] = 75; game.state.funds = 9000; game.sim.proj.net = 5000; const p = await by('lean'); expect(p.fixes[0]).toMatchObject({ command: 'set_funding', input: { percent: 100 } }); game.sim.proj.net = -50; expect(await by('lean')).toBeUndefined(); });
  it('con la cassa in rosso ci sono ancora rimedi', async () => { game.state.funds = -300; game.state.monthsInRed = 2; const p = await by('red'); expect(p.cause).toContain('Voci maggiori'); expect(p.fixes.length).toBeGreaterThan(0); });
  it('un lamento del sondaggio e l\'avviso del consiglio sullo stesso tema sono una voce sola', async () => { const t = (await list()).map(p => p.title); expect(new Set(t).size).toBe(t.length); });
});
describe('uno scenario indica come avvicinarsi agli obiettivi', () => {
  let api; beforeEach(async () => { api = new CityApi(null, { actor: 'prova' }); });
  it.each([['ginestra', 'rubble'], ['lampara', 'b_pp_wind']])('%s', async (id, tool) => { await api.call('start_scenario', { id }); const p = (await api.call('problems', { limit: 30 })).data.problems.find(q => q.id === 'scenario'); const f = p.fixes.find(q => q.input.tool === tool); expect(f, JSON.stringify(p.fixes)).toBeTruthy(); expect((await api.call('build', f.input)).ok).toBe(true); });
  it('dove si vuole spegnere il fumo non propone centrali a combustibile', async () => { await api.call('start_scenario', { id: 'lampara' }); api.game.state.power.demand = api.game.state.power.capacity; const all = (await api.call('problems', { limit: 30 })).data.problems.flatMap(p => p.fixes).filter(f => /^b_pp_/.test(f.input.tool)); expect(all.length).toBeGreaterThan(0); expect(all.some(f => /coal|oil|gas/.test(f.input.tool))).toBe(false); });
});

describe('pochi strumenti per modelli con poca memoria', () => {
  let game, mcp, ask; beforeEach(() => { game = Game.create({ size: 'small', seed: 'prova', year: 1950, settle: false }); const api = new CityApi(game, { actor: 'mcp' }); mcp = new Mcp({ commands: async () => CityApi.describe(), call: (n, i) => api.call(n, i), onEvent: () => () => {} }, { compact: true }); mcp.old = '2025-11-25'; ask = (method, params) => mcp.handle({ jsonrpc: '2.0', id: 1, method, params }); });
  it('sta in un settimo dell\'elenco completo e nomina ogni comando', () => { const few = toolsOf({ compact: true }), text = JSON.stringify(few); expect(text.length).toBeLessThan(8000); expect(JSON.stringify(toolsOf()).length / text.length).toBeGreaterThan(6); for (const n of Object.keys(REGISTRY)) expect(few.some(t => t.name === n) || few.at(-1).description.includes(`${n}(`), n).toBe(true); });
  it('la porta esegue gli altri comandi con gli stessi controlli', async () => { expect((await ask('tools/list')).result.tools).toHaveLength(10); expect((await ask('tools/call', { name: 'command', arguments: { name: 'set_tax', input: { key: 'R', percent: 11 } } })).result.isError).toBe(false); expect(game.state.taxes.R).toBe(11); expect((await ask('tools/call', { name: 'command', arguments: { name: 'set_tax', input: { key: 'R' } } })).result.isError).toBe(true); });
  it('accetta input scritto come testo e spiega un nome sbagliato', async () => { await ask('tools/call', { name: 'command', arguments: { name: 'set_tax', input: '{"key":"C","percent":9}' } }); expect(game.state.taxes.C).toBe(9); const r = (await ask('tools/call', { name: 'command', arguments: { name: 'volare' } })).result; expect(r.isError).toBe(true); expect(r.content[0].text).toMatch(/help/); });
});

describe('il giocatore automatico', () => {
  let api, call; beforeEach(async () => { api = new CityApi(null, { actor: 'prova' }); call = vi.fn((n, i) => api.call(n, i)); await api.call('new_game', { size: 'small', seed: 'prova', year: 1950 }); });
  it('con le sue regole fonda e fa crescere un paese, senza rete', async () => { const net = vi.spyOn(globalThis, 'fetch'); const r = await autoplay(call, { decide: rules, turns: 14 }); expect(r.population).toBeGreaterThan(500); expect(r.funds).toBeGreaterThan(0); expect(net).not.toHaveBeenCalled(); net.mockRestore(); });
  it('legge la risposta di un modello fra altre parole e rimanda i rifiuti con il rimedio', async () => { const seen = [], mind = async t => { seen.push(t.results); return t.turn === 1 ? 'Ecco:\n```json\n{"say":"provo","actions":[{"name":"build","input":{"tool":"road","x0":900,"y0":0}}]}\n```' : { actions: [], stop: true }; }; const r = await autoplay(call, { decide: mind, turns: 5 }); expect(r).toMatchObject({ turns: 2, refused: 1, why: 'l\'ha deciso il giocatore' }); expect(seen[1][0]).toMatchObject({ ok: false, error: expect.any(String) }); });
  it('se chiede solo di guardare riceve le risposte prima che passi il tempo', async () => { const days = [], mind = async t => { days.push(t.observation.status.date.total_days); return days.length === 1 ? { actions: [{ name: 'sites', input: { area: [5, 5] } }] } : { stop: true, say: t.results[0].answer }; }; await autoplay(call, { decide: mind, turns: 3 }); expect(days[1]).toBe(days[0]); });
  it('si ferma dopo tre risposte inutilizzabili', async () => { const r = await autoplay(call, { decide: async () => 'non so', turns: 9 }); expect(r).toMatchObject({ turns: 3, why: 'tre risposte inutilizzabili di fila' }); });
  it('con una persona che approva, aspetta il suo sì invece di insistere', async () => { const live = new CityApi(api.game, { actor: 'prova', live: true, guard: new Guard({ level: 'suggest' }) }); live.room.onChange(w => { const p = live.room.proposals.find(q => q.status === 'waiting'); if (w === 'proposal' && p) setTimeout(() => live.room.decide(p.id, true), 5); }); const r = await autoplay((n, i) => live.call(n, i), { decide: async () => ({ actions: [] }), turns: 3, days: 5, patience: 10 }); expect(r).toMatchObject({ turns: 3, why: 'turni finiti' }); expect(r.date.total_days).toBeGreaterThan(5); });
  it('taglia le liste troppo lunghe', () => { expect(actionsFrom({ actions: Array.from({ length: 30 }, () => ({ name: 'note' })) }).actions).toHaveLength(8); });
});
it('la guida parla della città contemporanea', () => { for (const w of ['modern', 'who', 'b_m_datacenter', 'b_m_heat', '2025']) expect(GUIDE).toContain(w); });

// What a stranger with a key reads when something does not go as hoped: a refusal with a way out, what is owed and by when, why a lot stays empty; and the words of the command line.
import { describe, it, expect, beforeAll, beforeEach, afterAll, vi } from 'vitest';
import { Game } from '../src/core/game.js';
import { CityApi, GUIDE, validate } from '../src/api/index.js';
import { readFileSync } from 'node:fs';
import { listed } from '../server/commands.mjs';
import { settled } from '../server/agents.mjs';
import { DARK, hintFor } from '../src/api/hints.js';
import { pledgesOf } from '../src/api/pledges.js';
import { show, showError } from '../bin/lib/show.mjs';
import { townHall } from '../scripts/lib/town_hall.mjs';
import { remote } from '../bin/lib/client.mjs';

vi.setConfig({ testTimeout: 120000, hookTimeout: 120000 });

describe('a refusal shows the way out', () => {
  let api; beforeAll(() => { api = new CityApi(Game.create({ size: 'small', seed: 'prova', year: 1950, settle: false }), { actor: 'prova' }); });
  it.each([
    ['set_upkeep', { policy: 'normale' }], ['set_streets', { streets: 'calma' }], ['set_protection', { level: 40 }], ['set_margins', { aid: 'largo' }], ['set_legality', { controls: 'fitti' }], ['set_country', { land: 'tutelata' }], ['set_vocation', { vocation: 'motori' }],
    ['upkeep', {}], ['times', {}], ['margins', {}], ['vocation', {}],
  ])('%s of a part that is off says who turns it on, and names no command a key does not have', async (name, input) => { const r = await api.call(name, input); expect(r.ok).toBe(false); expect(r.error.hint).toBe(DARK); expect(r.error.hint).not.toContain('set_life'); });
  it('a tender where there are none is only to be taken away', async () => { const r = await api.call('build', { tool: 'b_s_clinic', x0: 20, y0: 20, tender: 'equa' }); expect(r.error.hint).toMatch(/togli tender/i); });
  it('what has no hint of its own sends to the card of its command, a place to tile', () => { expect(hintFor('Qualcosa di mai visto', 'set_option')).toContain('help {"command":"set_option"}'); expect(hintFor('Qualcosa di mai visto', 'build')).toMatch(/tile.*preview/); });
});

describe('the guide speaks of the game that is there', () => {
  // the command answers in Italian, docs/llm.md has the translation and the briefs of the departments: every example of both, with the places left open (…, N, R) filled in
  const TEXTS = { 'the command': () => GUIDE, 'docs/llm.md': () => readFileSync('docs/llm.md', 'utf8') }, fill = t => t.replace(/:[NR](?=[,}])/g, ':1').replace('…', 'build');
  let cards, examples; beforeAll(() => { cards = new Map(listed().map(c => [c.name, c])); examples = Object.fromEntries(Object.entries(TEXTS).map(([k, read]) => [k, [...read().matchAll(/`(\w+) (\{[^`]*\})`/g)].filter(m => !/^\{(campi in|fields in) JSON\}$/.test(m[2])).map(([, name, input]) => ({ name, input: fill(input) }))])); });
  it.each(Object.keys(TEXTS))('every example of %s is a command of the server with fields it accepts', where => { expect(examples[where].length).toBeGreaterThan(8); for (const { name, input } of examples[where]) { const card = cards.get(name); expect(card, name).toBeTruthy(); expect(validate(card.input, JSON.parse(input)).errors, `${name} ${input}`).toEqual([]); } });
  it('the document has all the examples of the command', () => { const has = examples['docs/llm.md'].map(e => `${e.name} ${e.input}`); for (const e of examples['the command']) expect(has).toContain(`${e.name} ${e.input}`); });
  it('every command it names is there, and all six parts are told', () => { for (const n of ['matters', 'answer_matter', 'upkeep', 'set_upkeep', 'times', 'set_protection', 'margins', 'set_margins', 'legality', 'set_legality', 'country', 'set_country', 'vocation', 'set_vocation', 'suggest_districts', 'set_district_rule', 'suggest_lines', 'lines', 'politics', 'stand', 'challenge', 'honours']) { expect(cards.has(n), n).toBe(true); expect(GUIDE, n).toContain(`\`${n}`); } expect(GUIDE).not.toContain('set_life'); });
});

describe('what is owed is in the first thing one reads', () => {
  let game, api; beforeEach(() => { game = Game.create({ size: 'small', seed: 'prova', year: 1950 }); api = new CityApi(game, { actor: 'prova' }); game.state.pledges = [{ kind: 'forest', due: 700, had: 90 }, { kind: 'build', type: 'p_big', x: 30, y: 30, r: 12, due: 60, had: 0 }]; });
  it('a promise to who came with a petition: the place, how near, how long', async () => {
    expect(pledgesOf(game).map(p => [p.kind, p.days_left])).toEqual([['build', 60 - game.state.totalDays], ['forest', 700 - game.state.totalDays]]); expect((await api.call('status')).data.promised[0]).toMatchObject({ text: 'Parco urbano', x: 30, y: 30, within: 12 });
    const p = (await api.call('problems', { limit: 30 })).data.problems.find(q => q.title.startsWith('Promesso')); expect(p.cause).toMatch(/entro 12 caselle da/); expect(p.fixes.length).toBeGreaterThan(0); for (const f of p.fixes.filter(q => q.command === 'build')) expect(Math.hypot(f.input.x0 - 30, f.input.y0 - 30)).toBeLessThan(14);
  });
  it('a challenge: the goal, where it is, how long is left', async () => { const month = '2026-12', mine = new CityApi(Game.create({ challenge: month }), { actor: 'prova' }), { challenge } = (await mine.call('status')).data; expect(challenge).toMatchObject({ month, months_held: 0, months_to_hold: 6 }); expect(challenge.goal).toBeTruthy(); expect(challenge.days_left).toBeGreaterThan(0); });
});

describe('a zone over steep ground', () => {
  let game, api, box; beforeAll(() => {
    game = Game.create({ size: 'small', seed: 'prova', year: 1950, settle: false }); api = new CityApi(game, { actor: 'prova' });
    for (let y = 2; y < 50 && !box; y++) for (let x = 2; x < 50 && !box; x++) { const q = { tool: 'z_rl', x0: x, y0: y, x1: x + 7, y1: y + 7 }, p = game.preview(q, { why: true }); if (p.ok && Object.keys(p.reasons || {}).some(k => /Pendenza/.test(k))) box = q; }
  });
  it('says how many tiles it skips and why, before and after', async () => {
    expect(box).toBeTruthy(); const before = (await api.call('preview', box)).data, dry = (await api.call('batch', { jobs: [box], dry_run: true })).data, after = (await api.call('build', box)).data; expect(dry.would_do).toBe(1); expect(before.left_out_hint).toBeTruthy(); expect(after.left_out).toEqual(before.left_out); expect(after.changed + Object.values(after.left_out).reduce((a, b) => a + b, 0)).toBe(64);
  });
});

describe('what the command line prints', () => {
  it('tables, sentences and points can be read, and nothing is undefined', () => {
    const t = show('margins', { ok: true, data: { why: ['Affitti alti.', 'Poco lavoro'], rows: [{ name: 'Nido', at: [3, 4] }, { name: 'Ostello', at: [5, 6] }], none: [], off: null } }); expect(t).toMatch(/Affitti alti\.?; Poco lavoro/); expect(t).toContain('at 3,4'); expect(t).toContain('none: (niente)'); expect(t).not.toMatch(/undefined|\[object/);
  });
  it('a lower tax is not told as a price', () => { const ask = (name, yearly) => show(name, { ok: true, pending: true, data: { proposal: 3, needs: ['sindaco'], asks: 'Tasse al 9%.', cost: 0, yearly_cost: yearly } }); expect(ask('set_tax', 393)).toMatch(/entrano 393 fiorini in meno/); expect(ask('set_funding', 393)).toMatch(/poi 393 l'anno/); expect(ask('set_tax', 393)).not.toContain('..'); });
  it('a list of works says first what counts, and what was there already is no failure', () => { const t = show('batch', { ok: true, data: { done: 1, of: 3, total_cost: 40, funds: 900, errors: [{ index: 0, tool: 'road', error: 'Qui è già costruito' }, { index: 2, tool: 'road', error: 'Un edificio blocca il percorso', hint: 'Cerca altrove' }], warnings: [] } }); expect(t).toMatch(/Fatti 1 lavori su 3/); expect(t).toContain('Già a posto: 0'); expect(t).toContain('blocca il percorso. Cerca altrove.'); });
  it('a refusal ends its sentences', () => { expect(showError({ error: { code: 'refused', message: 'Non si può', hint: 'Prova altrove' } })).toBe('Non si può. Prova altrove.'); });
});

describe('a building that touches nothing, in a list of works', () => {
  const WIRE = 'Per ora non tocca la rete elettrica: tira un filo (wire) fino a una zona, un edificio o un filo già servito.', PIPE = 'Non tocca nessuna tubatura: posa un tubo (pipe) dalla pompa alla rete.', END = 'problems propone il tratto.';
  const pump = { tool: 'b_w_pump', x0: 10, y0: 10 }, wire = { tool: 'wire', x0: 11, y0: 10, x1: 15, y1: 10 }, pipe = { tool: 'pipe', x0: 9, y0: 4, x1: 9, y1: 12 }, far = { tool: 'wire', x0: 40, y0: 40, x1: 44, y1: 40 }, say = (...jobs) => settled(jobs, [{ index: jobs.indexOf(pump), warning: `${WIRE} ${PIPE} ${END}` }]).map(q => q.warning);
  it('is said only of what no later work of the list brings', () => { expect(say(pump, far)).toEqual([`${WIRE} ${PIPE} ${END}`]); expect(say(pump, wire)).toEqual([`${PIPE} ${END}`]); expect(say(pump, wire, pipe)).toEqual([]); expect(say(wire, pipe, pump)).toEqual([`${WIRE} ${PIPE} ${END}`]); });
  it('a wire one tile away does not reach it', () => { expect(say(pump, { ...wire, x0: 12 })).toEqual([`${WIRE} ${PIPE} ${END}`]); });
  it('what else is said stays', () => { expect(settled([pump, wire], [{ index: 0, warning: `Campi: 4 caselle. ${WIRE} ${END}` }, { index: 1, warning: 'Saltate: 2 (pendenza).' }]).map(q => q.warning)).toEqual(['Campi: 4 caselle.', 'Saltate: 2 (pendenza).']); });
});

describe('at the door of the programs', () => {
  let hall, back; beforeAll(async () => { hall = await townHall({ city: { size: 'medium', era: 'mareggiata', seed: 'prova', systems: ['wear', 'vocation'] } }); back = remote({ url: hall.url, key: await hall.key('anna', { name: 'Consigliere', mode: 'agisce', ceiling: 5000 }) }); await back.call('advance', { days: 40, why: 'I mestieri si contano a fine mese' }); }); afterAll(() => hall?.close());
  it('what belongs to who governs is refused in words of the game, with what one can do instead', async () => { for (const r of [await back.call('make_promise', { metric: 'population', op: '>=', value: 5000, why: 'prova' }), await back.call('make_promise', { metric: 'population', op: '>=', value: 5000, why: 'prova', propose: true })]) { expect(r.error).toMatchObject({ code: 'not_allowed' }); expect(r.error.message).toMatch(/chi governa/); expect(r.error.hint).toContain('note'); expect(r.error.said).toBeUndefined(); } });
  it('politics says to a key what it can do, not what the mayor can', async () => { const { data } = await back.call('politics', {}); expect(data).toMatchObject({ on: true, can_promise: false, can_ask: false, can_stand: false }); expect(data.note).toContain('note'); });
  it('a whole card only for the vocation that counts; one by name in full', async () => { const all = (await back.call('vocation', {})).data, one = (await back.call('vocation', { vocation: 'mare' })).data; expect(all.vocations).toHaveLength(8); expect(all.vocations.filter(v => v.why).length).toBeLessThanOrEqual(1); expect(all.more).toContain('vocation'); expect(one.vocations.find(v => v.id === 'mare').why).toBeTruthy(); expect(JSON.stringify(all).length).toBeLessThan(5000); });
});

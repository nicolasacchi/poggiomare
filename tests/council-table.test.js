// The table of the departments against the real catalogue (acceptance test 4 of docs/COMUNE.md), what a plan takes away, and the plain ledger.
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { DEPARTMENTS, DEPT_IDS, COMMON_TOOLS, AUTHOR_LINES, COMMANDS, TABLES, concerns, taken, suggest, deptOfBuilding, deptOfOffer } from '../src/core/council/departments.js';
import { Ledger, monthOf } from '../src/core/council/ledger.js';
import { Council } from '../src/core/council/council.js';
import { TOOLS, BUILDINGS, ORDINANCES, OVERLAYS } from '../src/core/catalog.js';
import { LINE_NAMES } from '../src/core/sim/economy.js';
import { DEPTS } from '../src/core/sim/state.js';
import { NET } from '../src/core/constants.js';
import { planCommand } from '../src/core/commands.js';
import { REGISTRY } from '../src/api/registry.js';
import { GOODS } from '../src/net/protocol.js';
import { ruleOf } from '../src/core/life/index.js';
import { Game } from '../src/core/game.js';
import { buildDemoCity } from '../src/core/demo.js';

/** Kinds of offers are not exported by the game: read from the source, so that a new one is noticed. */
const src = readFileSync(new URL('../src/core/sim/offers.js', import.meta.url), 'utf8'), kinds = [...src.slice(src.indexOf('const KINDS'), src.indexOf('export function offerRescue')).matchAll(/^ {2}([a-z]+): \{/gm)].map(m => m[1]);
const LISTS = [['tools', Object.keys(TOOLS), COMMON_TOOLS], ['laws', ORDINANCES.map(o => o.id), []], ['funds', DEPTS, []], ['deals', [...GOODS], []], ['offers', kinds, ['deal', 'service']], ['lines', Object.keys(LINE_NAMES.expense), AUTHOR_LINES]];

describe('test 4: the table is complete', () => {
  it.each(LISTS)('%s: nothing left out, nothing twice, nothing unknown', (key, real, common) => { const held = [...DEPT_IDS.flatMap(d => DEPARTMENTS[d][key]), ...common]; expect(real.length).toBeGreaterThan(2); expect([...held].sort()).toEqual([...real].sort()); });
  it('every command has a rule, and every rule a command', () => { const life = Object.keys(REGISTRY).filter(k => ruleOf(k)); expect([...Object.keys(COMMANDS), ...life].sort()).toEqual(Object.keys(REGISTRY).sort()); for (const [k, r] of Object.entries(COMMANDS)) if (REGISTRY[k].kind === 'read') expect(['all', 'gone'], k).toContain(r); else expect(r === 'all' && k !== 'note', k).toBe(false); });
  it('every building has an owner, every first map exists, every petition finds who builds', () => { for (const k in BUILDINGS) expect(DEPT_IDS, k).toContain(deptOfBuilding(k)); for (const d of DEPT_IDS) for (const m of DEPARTMENTS[d].first) expect(OVERLAYS, m).toHaveProperty(m); expect(['s_clinic', 's_school', 's_police'].map(type => deptOfOffer({ kind: 'service', data: { type } }))).toEqual(['servizi', 'servizi', 'servizi']); expect(deptOfOffer({ kind: 'deal', data: { kind: 'waste' } })).toBe('acqua'); });
  it('for one to six people every department goes to one of them, and the mayor always builds something', () => { for (const n of [1, 2, 3, 4, 5, 6]) { const ids = Array.from({ length: n }, (_, k) => `p${k}`), s = suggest(ids); expect(Object.keys(s)).toEqual(DEPT_IDS); expect(new Set(Object.values(s))).toEqual(new Set(ids)); expect(s.sindaco).toBe('p0'); expect(TABLES[n].flat().length).toBe(7); expect(Object.values(s).filter(p => p === 'p0').length).toBeGreaterThan(1); } });
});

describe('whose things a plan takes away', () => {
  let game, find, plan; beforeAll(() => { game = Game.create({ seed: 42, size: 'medium', year: 1998, sandbox: true }); buildDemoCity(game); const w = game.world, n = w.size; plan = c => taken(game, planCommand(game, c)); find = f => { for (let i = 0; i < n * n; i++) if (f(i, w)) return { x: i % n, y: (i / n) | 0 }; }; });
  it('a road under the pickaxe is of Trasporti, a school of Servizi, houses of Urbanistica', () => {
    const at = find((i, w) => w.net[i] === NET.ROAD && !w.bld[i]), of = type => [...game.world.buildings.values()].find(b => type.test(b.type)); expect(plan({ tool: 'bulldoze', x0: at.x, y0: at.y }).depts).toEqual({ strade: 1 });
    for (const [type, dept] of [[/^s_school/, 'servizi'], [/^RL_/, 'piano'], [/^pp_/, 'energia']]) { const b = of(type); expect(plan({ tool: 'bulldoze', x0: b.x, y0: b.y }).depts[dept], dept).toBe(b.w * b.h); }
  });
  it('a road over empty zoned land counts its tiles; a wire does not touch the zoning', () => { const at = find((i, w) => w.zone[i] && !w.bld[i] && !w.net[i] && planCommand(game, { tool: 'road', x0: i % w.size, y0: (i / w.size) | 0 }).ok); expect(plan({ tool: 'road', x0: at.x, y0: at.y })).toEqual({ depts: {}, zoned: 1 }); expect(plan({ tool: 'wire', x0: at.x, y0: at.y }).zoned).toBe(0); });
  it('a wire under a new building is not a loss, under the pickaxe it is', () => { const at = find((i, w) => w.net[i] === NET.WIRE && !w.bld[i]); expect(plan({ tool: 'bulldoze', x0: at.x, y0: at.y }).depts.energia).toBe(1); const p = { draft: { removed: new Map(), cells: { net: new Map([[at.y * game.world.size + at.x, 0]]), bld: new Map([[at.y * game.world.size + at.x, 7]]) } } }; expect(taken(game, p).depts).toEqual({}); });
  it('a plan that fails gives the reason and never an empty yes; a name from nowhere is nobody\'s', () => { const c = concerns(game, 'build', { tool: 'road', x0: -9, y0: -9 }); expect(c.own).toBe('strade'); expect(c.error).toBeTruthy(); for (const n of ['toString', '__proto__', 'constructor', 'boh', 'load']) expect(concerns(game, n, {}), n).toBeNull(); });
  it('the goods of a contract of the gulf are those read on the server, not those of the message', () => { expect(concerns(game, 'region_answer', { contract: 'c1', goods: 'power' }, { goods: 'waste' }).own).toBe('acqua'); expect(concerns(game, 'region_answer', { contract: 'c1', goods: 'power' }, { goods: null }).error).toBeTruthy(); });
});

describe('the ledger', () => {
  let l; beforeEach(() => { l = new Ledger(); l.add('strade', { step: 3, cost: 100, month: 10 }); l.add('strade', { step: 3, yearly: 24, month: 10 }); l.add('strade', { cost: 50, yearly: 12, month: 10, until: 12 }); });
  it('counts the price once and a twelfth of what lasts every month', () => { expect(l.used('strade', 10)).toBe(153); expect(l.used('strade', 11)).toBe(3); expect(l.used('strade', 12)).toBe(2); });
  it('only the undo of the step takes it out, all or in part', () => { l.undo(99); expect(l.used('strade', 10)).toBe(153); l.undo(3, 40); expect(l.spent('strade', 10)).toBe(110); l.undo(3); expect(l.used('strade', 10)).toBe(51); });
  it('saved and read again it says the same, in few lines and without steps', () => { for (let k = 0; k < 900; k++) l.add('strade', { step: 10 + k, cost: 1, yearly: 1, month: 10 }); const text = JSON.stringify(l.save(10)), again = new Ledger(JSON.parse(text)); expect(text.length).toBeLessThan(300); expect(text).not.toContain('step'); for (const m of [10, 11, 12, 500]) expect(again.used('strade', m)).toBeCloseTo(l.used('strade', m), 1); });
  it('going back in time does not give money back', () => { expect(l.spent('strade', 4)).toBe(150); expect(monthOf({ year: 1950, month: 3 })).toBe(23403); });
  it('a stained record does no harm', () => { const bad = new Ledger({ strade: [{ cost: 'x', yearly: null, month: 1 }], x: 7 }); expect(bad.used('strade', 1)).toBe(0); expect(new Ledger(null).used('strade', 1)).toBe(0); });
});

describe('who holds what', () => {
  let c; beforeEach(() => { c = new Council({ owner: 'anna', ownerName: 'Anna', members: { bruno: { name: 'Bruno' }, carla: { name: 'Carla' } }, seats: { strade: 'bruno', acqua: 'bruno', verde: 'dario', boh: 'carla' }, keys: [{ id: 'k', name: 'robot', by: 'bruno', depts: ['strade', 'piano'], mode: 'propone' }] }); });
  it('what nobody holds, or somebody who has left, is the mayor\'s', () => { expect(c.seatsOf('bruno')).toEqual(['strade', 'acqua']); expect(c.seatsOf('carla')).toEqual([]); expect(c.seatsOf('dario')).toEqual([]); expect(c.holder('verde')).toEqual({ id: 'anna', name: 'Anna', free: true }); });
  it('a key can do what its maker can do now, and no more', () => { expect([...c.power({ key: 'k' })]).toEqual(['strade']); c.know({ owner: 'anna', members: { bruno: { name: 'Bruno' } }, seats: { piano: 'bruno' }, keys: [...c.keys.values()] }); expect([...c.power({ key: 'k' })]).toEqual(['piano']); c.know({ owner: 'anna', members: {}, keys: [...c.keys.values()] }); expect([...c.power({ key: 'k' })]).toEqual([]); expect([...c.power({ key: 'altra' })]).toEqual([]); });
});

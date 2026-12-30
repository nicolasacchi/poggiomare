import { describe, it, expect, beforeAll } from 'vitest';
import { Game } from '../src/core/game.js';
import { ERAS } from '../src/core/constants.js';
import { STEPS, planFor, measure, wayOf } from '../src/ui/tutorial.js';
import { whyCity } from '../src/ui/why.js';
import { describe as describeSave } from '../src/ui/store.js';
import { measured } from '../src/ui/dom.js';

const fresh = g => ({ ...measure(g), camera: 0, budget: false, asked: false });
describe('la guida nelle città già abitate', () => {
  let towns, bare;
  beforeAll(() => {
    towns = ERAS.map(e => ({ era: e.id, c0: fresh(Game.create({ seed: 42, size: 'small', era: e.id, year: e.year, settle: true, terrain: {} })) }));
    bare = fresh(Game.create({ seed: 42, size: 'small', year: 1949 }));
  }, 60000);
  it('nessuna lezione è già compiuta quando comincia', () => { for (const { era, c0 } of [...towns, { era: 'vuota', c0: bare }]) for (const s of planFor(c0)) expect(s.done(c0, c0), `${era} ${s.id}`).toBeFalsy(); });
  it('ogni paese riceve almeno cinque lezioni con testi compiuti', () => { for (const { era, c0 } of towns) { const l = planFor(c0); expect(l.length, era).toBeGreaterThanOrEqual(5); expect(l.map(s => s.id)).toContain('room'); for (const s of l) { expect(s.title(c0) + s.text(c0, c0) + (s.now?.(c0, c0) || '')).not.toMatch(/undefined|NaN|null/); const p = s.prog(c0, c0); expect(Number.isFinite(p), s.id).toBe(true); } } });
  it('la terra vuota insegna strada, case, lavoro, corrente e acqua', () => expect(planFor(bare).map(s => s.id)).toEqual(['camera', 'road', 'homes', 'work', 'power', 'people', 'water', 'ask', 'budget']));
  it('dopo la mareggiata si comincia dalle macerie', () => expect(planFor(towns.find(t => t.era === 'mareggiata').c0)[1].id).toBe('rubble'));
  it('la corrente non basta se metà delle zone è al buio, e lo dice', () => { const s = STEPS.find(q => q.id === 'power'), c = { ...bare, plants: 1, zoned: 40, powered: 20, dark: 0, short: false }; expect(s.done(c, bare)).toBe(false); expect(s.now(c, bare)).toMatch(/20 caselle su 40/); expect(s.done({ ...c, powered: 36 }, bare)).toBe(true); });
  it('ripresa a metà, la lezione della corrente torna se la strada tiene al buio una parte', () => { const c = { ...bare, roads: 13, r: 20, c: 4, i: 8, plants: 1, zoned: 32, powered: 12, dark: 0, short: false, cut: { street: { x: 1, y: 1 }, count: 9 } }, s = planFor(c).find(q => q.id === 'power'); expect(s.title(c)).toBe('Oltre la strada'); expect(s.text(c, c)).toMatch(/Linea elettrica/); expect(s.tools(c)).toEqual(['wire']); expect(planFor({ ...c, powered: 30 }).map(q => q.id)).not.toContain('power'); });
  it('guardarsi intorno conta la strada fatta, non i gesti', () => { const a = { x: 30, z: 30, d: 50, yaw: 0 }, b = { ...a, x: 33 }; expect(wayOf(a, a)).toBe(0); expect(wayOf(a, b) + wayOf(b, a)).toBeGreaterThan(1); expect(wayOf(a, { ...a, x: 36 })).toBeGreaterThan(1); });
  it('spiega i segni degli edifici vuoti, se ce ne sono', () => { const s = STEPS.find(q => q.id === 'ask'), many = { ...bare, empty: 40, emptyAt: { x: 3, y: 4 } }; expect(s.text(many)).toMatch(/abbandonati/); expect(s.now(many)).toMatch(/40 edifici/); expect(s.spot(many)).toEqual({ x: 3, y: 4 }); expect(s.text(bare)).not.toMatch(/abbandonati/); expect(s.now(bare)).toBe(''); });
  it('indica la pompa spenta', () => { const s = STEPS.find(q => q.id === 'water'); expect(s.now({ ...bare, pumps: 1, pumpsOff: 1 })).toMatch(/senza corrente/); });
});
describe('che cosa blocca la città', () => {
  let dark;
  beforeAll(() => { dark = Game.create({ seed: 42, size: 'small', era: 'lampare', year: 1908, settle: true, terrain: {} }); for (const b of dark.world.buildings.values()) b.powered = false; Object.assign(dark.state.power, { supply: 90, demand: 20, unserved: 12 }); });
  it('molti edifici al buio sono un problema grave, con il posto da vedere', () => { const q = whyCity(dark).items.find(i => i.id === 'loose'); expect(q.state).toBe('bad'); expect(q.at).toBeTruthy(); expect(q.act.tool).toBe('wire'); });
});
describe('cifre con la loro unità', () => {
  it('scrive denaro e percentuali come nel resto del gioco', () => { expect(measured(12345, 'ƒ')).toBe('ƒ\u00a012.345'); expect(measured(-5, 'ƒ')).toBe('−ƒ\u00a05'); expect(measured(41, '%')).toBe('41%'); expect(measured(1200, 'MW')).toBe('1.200\u00a0MW'); expect(measured(7, '')).toBe('7'); });
  it('un salvataggio con fondi illimitati lo ricorda', () => { expect(describeSave({ state: { sandbox: true } }).sandbox).toBe(true); expect(describeSave({ state: {} }).sandbox).toBe(false); });
});

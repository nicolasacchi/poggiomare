// Regression tests of the review of the whole game, contemporary part included.
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { Game, flatGame, addSea, inconsistency } from './world-fixtures.js';
import { buildDemoCity, demoCitySteps, placeNear } from '../src/core/scenarios.js';
import { ERAS } from '../src/core/constants.js';
import { BUILDINGS } from '../src/core/catalog.js';
import { MODERN_IDS } from '../src/core/modern/definitions.js';
import { quotaPrice } from '../src/core/modern/climate.js';
import { landfillMonths } from '../src/core/sim/waste.js';
import { facesSea, seaFront } from '../src/core/commands.js';
import { building } from '../src/core/world.js';

const again = g => Game.load(JSON.parse(JSON.stringify(g.save()))), all = g => [...g.world.buildings.values()];

describe('la città pronta del 2035', () => {
  let steps, whole, g, info, saved;
  beforeAll(() => {
    const make = () => { const q = Game.create({ size: 'small', seed: 42, year: 2035, sandbox: true, terrain: {} }); q.state.settings.disasters = false; return q; };
    steps = []; g = make(); const it = demoCitySteps(g); let r = it.next(); for (; !r.done; r = it.next()) steps.push(r.value); info = r.value;
    whole = make(); buildDemoCity(whole); saved = [g, whole].map(q => JSON.stringify(q.save().world)); g.runDays(40);
  }, 120000);
  it('nasce uguale a fette o tutta insieme', () => { expect(saved[0]).toBe(saved[1]); expect(info.buildings).toBeGreaterThan(200); });
  it('dice a che punto è, senza mai tornare indietro', () => { expect(steps.length).toBeGreaterThan(50); for (let k = 1; k < steps.length; k++) expect(steps[k].part).toBeGreaterThanOrEqual(steps[k - 1].part); expect(steps.at(-1).part).toBeLessThanOrEqual(1); expect(steps.every(s => s.text.length > 5)).toBe(true); });
  it('mostra gli edifici contemporanei accesi e senza buio in città', () => {
    const mine = all(g).filter(b => MODERN_IDS.includes(b.type)); expect(new Set(mine.map(b => b.type)).size).toBeGreaterThanOrEqual(15);
    expect(mine.filter(b => BUILDINGS[b.type].power < 0 && !b.powered).map(b => b.type)).toEqual([]); expect(g.state.power.shortage).toBeLessThan(.02); expect(inconsistency(g.world)).toBe(null);
  });
  it('ricorda il giorno senza vento né sole anche dopo un caricamento', () => { const q = again(g); expect(g.sim.modern.day.bad.peak).toBeGreaterThan(0); expect(q.sim.modern.day.bad.peak).toBe(g.sim.modern.day.bad.peak); expect(q.state.modern.grid.badHours).toEqual(g.state.modern.grid.badHours); });
  it('la guardia della rete rende qualcosa alle imprese, non solo sulla carta', () => {
    const push = law => { const q = again(g); q.setOrdinance('scudo_rete', law); q.runDays(31); return q.state.modern; }, off = push(false), on = push(true);
    expect(on.fx.demandC).toBeGreaterThan(off.fx.demandC + .004); expect(on.digital.attackRisk).toBeLessThan(off.digital.attackRisk * .5);
  });
  it('dà a chi abita un affitto uguale a quello della famiglia', () => {
    const D = g.sim.modern.detail; let seen = 0;
    for (const b of all(g)) { if (b.type[0] !== 'R' || !b.people || seen >= 60) continue; const f = D.families(b).next().value, c = D.citizen(f.people[0].id); if (!c || c.gone) continue; seen++; expect(c.rent).toBe(D.lease(b, f).due); }
    expect(seen).toBeGreaterThan(20);
  });
});

describe('una città grande riparte sempre uguale', () => {
  let g, q; beforeAll(() => { g = Game.create({ size: 'medium', seed: 7, year: 2036, sandbox: true, terrain: {} }); buildDemoCity(g); g.runDays(31); }, 120000);
  it.each([0, 1])('sfalsata di %i giorni, con corrente e acqua a turno', async k => {
    g.runDays(k); q = again(g); for (const c of [g, q]) c.runDays(37);
    expect(all(g).length).toBeGreaterThan(700); expect(q.save().state).toEqual(g.save().state); expect(q.save().world).toEqual(g.save().world);
  }, 60000);
  it('aggiorna corrente e acqua lo stesso giorno dopo un ordine di costruzione', () => {
    const b = all(g).find(o => /^pp_/.test(o.type)), before = g.state.power.capacity; g.removeBuilding(b.id); g.refreshUtilities(); expect(g.state.power.capacity).toBeLessThan(before);
  });
});

describe('le merci trovano la via più breve', () => {
  let g, T, costs; beforeAll(() => { costs = []; g = Game.create({ size: 'small', seed: 3, year: 1975, sandbox: true }); buildDemoCity(g); T = g.sim.traffic; g.sim.drain(T.graph()); g.sim.drain(T.gateways()); }, 60000);
  it('allo stesso costo della ricerca partita dalla porta', () => {
    let n = 0; for (const b of all(g)) { const a = T.accessOf(b); if (a < 0) continue; const way = T.wayOut(a), out = way.end >= 0 ? way.cost : -1; (n++, costs.push([a, out])); }
    expect(n).toBeGreaterThan(100); expect(costs.filter(c => c[1] >= 0).length).toBeGreaterThan(n * .9);
    const near = costs.filter(c => c[1] >= 0).sort((p, q) => p[1] - q[1]); expect(near[0][1]).toBeLessThan(near.at(-1)[1]);
    for (const [a, cost] of near.filter((_, k) => k % 9 === 0)) for (const j of [a - 1, a + 1, a - g.world.size, a + g.world.size]) { if (!(T.mask[j] & 2) || !(T.mask[a] & 2) || T.axis[a] || T.axis[j]) continue; const o = T.wayOut(j); expect(o.end).toBeGreaterThanOrEqual(0); expect(Math.abs(o.cost - cost)).toBeLessThan(120); }
  });
});

describe('sulla riva', () => {
  let g, w, def; beforeEach(() => { g = flatGame(); w = g.world; addSea(g, 40); g.state.funds = 1e6; g.state.year = 2040; def = Object.values(BUILDINGS).find(d => d.terrain === 'coast' && d.w !== d.h); });
  it('un edificio lungo guarda il mare con il fronte, se non lo si gira a mano', () => {
    let tried = 0; for (let y = 4; y < w.size - 6; y++) for (let x = 4; x < w.size - 6; x++) {
      if (!facesSea(w, def, x, y)) continue; const p = g.preview({ tool: 'b_' + def.id, x0: x, y0: y }); if (!p.ok) continue; tried++; expect(seaFront(w, x, y, p.w, p.h)).toBeGreaterThan(seaFront(w, x, y, p.h, p.w));
    } expect(tried).toBeGreaterThan(5);
  });
  it('chi cerca un posto ne trova uno con tutto il fronte sul mare', () => { const at = placeNear(g, def.id, w.size >> 1, w.size >> 1, w.size, { access: false }); expect(at).toBeTruthy(); const b = w.buildingAt(at.x, at.y); expect(seaFront(w, b.x, b.y, b.w, b.h)).toBeGreaterThanOrEqual(Math.max(b.w, b.h) - 1); });
});

describe('ogni epoca comincia con la luce accesa', () => {
  it.each(ERAS.map(e => [e.id, e.year]))('%s, %i', (era, year) => { for (const seed of [1, 6]) { const g = Game.create({ size: 'small', seed, year, era }); expect(g.state.power.shortage).toBeLessThan(.01); expect(all(g).filter(b => !b.powered && BUILDINGS[b.type]?.power < 0).length).toBe(0); } }, 60000);
});

describe('la discarica avverte prima di riempirsi', () => {
  it('conta i mesi che restano, al passo di questo mese', () => { expect(landfillMonths({ dumped: 10, storage: 1000, stored: 400 })).toBe(60); expect(landfillMonths({ dumped: 0, storage: 1000, stored: 400 })).toBe(null); expect(landfillMonths({ dumped: 5, storage: 100, stored: 120 })).toBe(0); });
  describe('nella città', () => {
    let g, heard; beforeEach(() => { g = Game.create({ size: 'small', seed: 4, year: 1960 }); g.state.settings.disasters = false; buildDemoCity(g); heard = []; const report = g.sim.report; g.sim.report = function (k, ...a) { heard.push(k); return report.call(this, k, ...a); }; for (const b of all(g)) if (b.type === 'g_landfill') { b.fill = .79; b.stored = (b.stored || 0); } }, 60000);
    it('dice prima «quasi piena» e poi «piena»', () => { for (let k = 0; k < 120 && !heard.includes('landfillFull'); k++) g.runDays(30); const a = heard.indexOf('landfillSoon'), b = heard.indexOf('landfillFull'); expect(b).toBeGreaterThan(-1); expect(a).toBeGreaterThan(-1); expect(a).toBeLessThan(b); }, 60000);
  });
});

describe('la nube tossica', () => {
  let days; beforeAll(() => { days = []; for (let seed = 1; seed <= 5; seed++) { const g = Game.create({ size: 'small', seed, year: 1975, sandbox: true }); g.state.settings.disasters = false; buildDemoCity(g); g.runDays(5); const n = g.world.size; g.triggerDisaster('toxic', n >> 1, n >> 1); let d = 0; while (d < 90 && g.state.disasters.some(q => q.type === 'toxic')) { g.runDays(1); d++; } days.push(d); } }, 120000);
  it('dura settimane, non secondi, e poi se ne va', () => { days.sort((a, b) => a - b); expect(days[2]).toBeGreaterThanOrEqual(18); expect(days.at(-1)).toBeLessThanOrEqual(61); });
});

describe('edifici e conti', () => {
  it('ogni edificio ha gli stessi campi nello stesso ordine, e il salvataggio tace quelli vuoti', () => { expect(Object.keys(building({ id: 2, commute: 3 }))).toEqual(Object.keys(building({ id: 1 }))); expect(JSON.stringify(building({ id: 1 }))).not.toContain('burn'); });
  it('la quota di carbonio rincara ma non cala mai', () => { let p = 0; for (let y = 2025; y <= 2100; y++) { expect(quotaPrice(y)).toBeGreaterThanOrEqual(p); p = quotaPrice(y); } expect(quotaPrice(2025)).toBe(26); });
});

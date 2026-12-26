// Defects found by whoever played the whole game before handing it over.
import { describe, it, expect, beforeEach } from 'vitest';
import { Game } from '../src/core/game.js';
import { HAZ } from '../src/core/constants.js';
import { CityApi, Guard } from '../src/api/index.js';
import { hintFor } from '../src/api/hints.js';
import { rescueTerms } from '../src/core/sim/economy.js';
import { offersMonth } from '../src/core/sim/offers.js';
import { goalLabel } from '../src/core/scenarios.js';

const town = () => Game.create({ size: 'small', seed: 'prova', year: 1950, era: 'mareggiata', settle: true });

describe('il piano di rientro e il limite di spesa', () => {
  let game, guard, api, offer;
  beforeEach(() => { game = town(); guard = new Guard({ level: 'act', limit: 1000 }); api = new CityApi(game, { actor: 'aiutante', guard }); game.state.funds = -90000; offer = game.sim.offerRescue(); });
  it('una rata più alta del margine viene fermata e il debito resta com\'era', async () => { guard.limit = 5; const r = await api.call('answer_offer', { id: offer.id, accept: true }); expect(r.error.code).toBe('limit'); expect(game.state.loans).toHaveLength(0); });
  it('accettato, pesa ogni mese finché si paga', async () => { const { payment } = rescueTerms(game.sim); expect((await api.call('answer_offer', { id: offer.id, accept: true })).ok).toBe(true); expect(guard.yearly(game.state)).toBe(payment); game.state.loans.length = 0; expect(guard.yearly(game.state)).toBe(0); });
  it('il foglio sulla scrivania segue il debito: si firma ciò che si legge', () => { const before = offer.text; game.state.funds = -150000; offersMonth(game.sim); expect(offer.text).not.toBe(before); expect(offer.text).toContain(rescueTerms(game.sim).amount.toLocaleString('it-IT')); });
});

describe('rifiuti che dicono dove guardare', () => {
  it.each([['Contratto inesistente.', 'neighbours'], ['Cantiere sconosciuto.', 'works'], ['Scelta sconosciuta.', 'works'], ['La proposta non c\'è più.', 'honours'], ['Prestito inesistente.', 'finances']])('%s', (error, command) => { expect(hintFor(error)).toContain(command); });
});

describe('salvataggi ritoccati a mano', () => {
  let data; beforeEach(() => { const g = town(); g.runDays(40); data = JSON.parse(JSON.stringify(g.save())); });
  it('un andamento dei mercati che non è un numero non rovina i conti', () => { data.sim.keep.cycles.officine = '<b>'; data.sim.keep.cycles.fonderie = {}; data.sim.keep.boosts = [{ sector: 'telai', amount: 'x', until: 1e9 }]; const g = Game.load(data); g.runDays(70); expect(Number.isFinite(g.state.funds)).toBe(true); expect(Object.values(g.sim.cycles).every(Number.isFinite)).toBe(true); });
  it.each(['cj', 'cl'])('una mappa del lavoro a metà (%s) si ricalcola', key => { data.sim.traffic[key] = null; const g = Game.load(data); expect(() => g.runDays(35)).not.toThrow(); });
});

describe('parole', () => { it('la percentuale non resta sola a capo', () => { expect(goalLabel({ metric: 'pollution', op: '<=', value: 5 })).toMatch(/ 5%$/); }); });

describe('acqua alta', () => {
  let terrain, world;
  beforeEach(async () => { const { Terrain } = await import('../src/render/terrain.js'); const g = Game.create({ size: 'small', seed: 'prova', year: 1950, settle: false }); world = g.world; world.water.fill(0); world.hazard.fill(0); for (let y = 20; y < 30; y++) for (let x = 20; x < 30; x++) world.hazard[y * world.size + x] = HAZ.FLOOD; terrain = Object.assign(Object.create(Terrain.prototype), { world }); });
  it('il bordo sfuma lungo la riva invece di seguire le caselle', () => { expect(terrain.floodAt(25, 25)[0]).toBeCloseTo(1); expect(terrain.floodAt(20, 25)[0]).toBeCloseTo(.5); expect(terrain.floodAt(20, 20)[0]).toBeCloseTo(.25); expect(terrain.floodAt(17, 25)[0]).toBe(0); });
  it('si disegna solo dove serve', () => { expect([terrain.floodNear(25, 25), terrain.floodNear(20, 25), terrain.floodNear(19, 25), terrain.floodNear(17, 25)]).toEqual([2, 1, 1, 0]); });
});

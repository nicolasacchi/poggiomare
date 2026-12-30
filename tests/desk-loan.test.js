// The card that borrows (docs/vita/E-usura.md, `bill`; docs/COMUNE.md, 2.7): a loan is a loan by whatever door it is asked. A program waits for a person, and what it costs each year is told and counted.
import { describe, it, expect, vi, beforeAll } from 'vitest';
import { City } from '../server/city.mjs';
import { Game } from '../src/core/game.js';
import { card } from '../src/core/life/desk.js';
import { pushOffer } from '../src/core/sim/offers.js';
import { people, ask, plain } from './gente-town.js';
vi.setConfig({ testTimeout: 120000, hookTimeout: 120000 });

const anna = { id: 'anna', name: 'Anna', role: 'mayor' }, robo = { id: 'kk', name: 'Robo', role: 'key', key: 'k' };
const META = { owner: 'anna', ownerName: 'Anna', members: {}, seats: {}, ceilings: {}, keys: [{ id: 'k', name: 'Robo', by: 'anna', depts: ['sindaco'], mode: 'agisce', ceiling: 100, until: Date.now() + 1e10 }], ceiling: 3 };
let base; beforeAll(() => { const g = people(['wear']); g.state.settings.disasters = false; g.runDays(31); base = plain(g.save()); });
function open() {
  let now = 0; const g = Game.load(structuredClone(base)); g.state.wear.sum.backlog = 9000; const m = ask(g, 'bill', { data: {} }), c = card(g).choices.find(q => q.id === 'prestito'), city = new City({ id: 'c1', game: g, meta: structuredClone(META), out() {}, clock: () => now, grow: false });
  const order = async (actor, name, input) => { let r; city.order({ actor, name, input, why: 'Prova', reply: q => { r = q; } }); for (let k = 0; k < 3000 && !r; k++) { now += 50; await city.turn(1e9, now); } return r; }; return { g, city, order, c, id: m.id };
}
const yearly = city => city.council.ledger.yearly('sindaco', city.game.state.year * 12 + city.game.state.month);

describe('the card that borrows', () => {
  let one, asked, other, yes, later; beforeAll(async () => { one = open(); asked = await one.order(robo, 'answer_matter', { id: one.id, choice: 'prestito' }); later = plain(one.g.state.loans); one.said = await one.order(anna, 'answer_proposal', { id: asked.data?.proposal, yes: true }); other = open(); yes = await other.order(anna, 'answer_matter', { id: other.id, choice: 'prestito' }); });
  it('tells what the loan costs each year: it is not free', () => { expect(one.c.yearly).toBeGreaterThan(300); expect(other.g.state.loans[0].payment).toBe(other.c.yearly); });
  it('a program that acts with the key of the mayor waits for a person, as with take_loan', () => { expect(asked).toMatchObject({ ok: true, pending: true, data: { yearly_cost: one.c.yearly } }); expect(later).toEqual([]); });
  it('with the yes of a person it is done', () => { expect(one.said.ok, JSON.stringify(one.said)).toBe(true); expect(one.g.state.loans.length).toBe(1); });
  it('the mayor borrows at once, and the instalments are in the books', () => { expect(yes.ok).toBe(true); expect(other.g.state.loans.length).toBe(1); expect(yearly(other.city)).toBe(other.c.yearly); });
  it('the other answers a program gives by itself', async () => { const q = open(), r = await q.order(robo, 'answer_matter', { id: q.id, choice: 'avanti' }); expect(r.ok).toBe(true); expect(r.pending).toBeUndefined(); q.city.dispose(); });
});

describe('the plan of the region, which is a loan too', () => {
  let town, id, asked, before, no, yes; beforeAll(async () => {
    town = open(); town.g.state.desk.open = null; town.g.state.funds = -20000; id = pushOffer(town.g.sim, 'rescue', { title: 'Piano', text: 'Piano' }, 330)?.id ?? town.g.state.offers.at(-1).id;
    asked = await town.order(robo, 'answer_offer', { id, accept: true }); before = plain(town.g.state.loans); yes = await town.order(anna, 'answer_proposal', { id: asked.data?.proposal, yes: true });
    const other = open(); other.g.state.desk.open = null; other.g.state.funds = -20000; pushOffer(other.g.sim, 'rescue', { title: 'Piano', text: 'Piano' }, 330); no = await other.order(robo, 'answer_offer', { id: other.g.state.offers.at(-1).id, accept: false });
  });
  it('a program that acts waits for a person', () => { expect(asked).toMatchObject({ ok: true, pending: true }); expect(before).toEqual([]); });
  it('with the yes of a person it is signed', () => { expect(yes.ok, JSON.stringify(yes)).toBe(true); expect(town.g.state.loans.length).toBe(1); });
  it('to say no it needs nobody', () => { expect(no.ok, JSON.stringify(no)).toBe(true); expect(no.pending).toBeUndefined(); });
});

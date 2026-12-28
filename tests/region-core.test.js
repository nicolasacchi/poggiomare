import { describe, it, expect, beforeEach, beforeAll } from 'vitest';
import { Game, flatGame } from './world-fixtures.js';
import { NET, UNDER } from '../src/core/constants.js';
import { SCENARIOS } from '../src/core/scenarios.js';
import { attachRegion, applyRegionView, takeEntries, detachRegion, snapshotOf, joinError, followRegion, lastRead, realSide, outletOf, handsAcross, addRegionFx } from '../src/core/region.js';
import { viewFor, entriesOf, cleanSnapshot, applySnap, ledgerBalance, WORKS, workCost } from '../src/net/protocol.js';
import { SimRng } from '../src/core/sim/util.js';
import { ANNA, BRUNO, Table, snapOf, all } from './region-fixtures.js';

const json = v => JSON.parse(JSON.stringify(v)), save = g => json(g.save());
const without = g => { const s = save(g); delete s.state.region; return s; };
/** A small living town whose streets, wires and pipes reach all four borders; current to spare unless told otherwise. */
function town({ plants = 1, seed = 3 } = {}) {
  const g = flatGame({ funds: 50000 }), w = g.world, n = w.size; g.state.name = 'Paese ' + seed;
  for (let k = 0; k < n; k++) { w.net[32 * n + k] |= NET.ROAD; w.net[k * n + 32] |= NET.ROAD; w.net[34 * n + k] |= NET.WIRE; w.net[k * n + 34] |= NET.WIRE; w.under[35 * n + k] |= UNDER.PIPE; w.under[k * n + 35] |= UNDER.PIPE; }
  w.net[32 * n + 34] |= NET.WIRE; w.net[34 * n + 32] |= NET.WIRE;
  for (let k = 0; k < plants; k++) g.addBuilding('pp_gas', 36 + k * 4, 35); for (let k = 0; k < 10; k++) g.addBuilding('RL_1', 4 + k * 2, 33, { level: 1, people: 20 }); for (let k = 0; k < 4; k++) g.addBuilding('w_pump', 36 + k, 33);
  g.addBuilding('s_fire', 28, 30); g.refreshUtilities(); g.runDays(2); return g;
}
/** Anna (west) and Bruno (east) with real games, and a hub that behaves like the server. */
class Pair extends Table {
  constructor(a = {}, b = {}) {
    super(); this.a = town(a); this.b = town({ ...b, seed: 4 }); this.a.state.name = 'Alba'; this.b.state.name = 'Borea'; this.do(ANNA, { t: 'create', region: 'pair-1', name: 'Due', w: 2, h: 2 });
    this.do(ANNA, { t: 'join', x: 0, y: 0, city: { id: 'city-a1', name: 'Alba' } }); this.do(BRUNO, { t: 'join', x: 1, y: 0, city: { id: 'city-b1', name: 'Borea' } });
    attachRegion(this.a, this.viewA, 'city-a1'); attachRegion(this.b, this.viewB, 'city-b1'); this.sync(); this.sync();
  }
  get viewA() { return json(viewFor(this.region, ANNA.id)); }
  get viewB() { return json(viewFor(this.region, BRUNO.id)); }
  tell(who, city, g) { this.now += 6000; const r = applySnap(this.region, city, { ...json(snapshotOf(g)), stay: { months: 12, earned: 1e6 } }, this.now); if (!r.ok) throw new Error(r.error); this.put(r); }
  see() { applyRegionView(this.a, this.viewA); applyRegionView(this.b, this.viewB); this.a.refreshUtilities(); this.b.refreshUtilities(); }
  sync() { this.tell(ANNA, 'city-a1', this.a); this.tell(BRUNO, 'city-b1', this.b); this.see(); }
  sign(op) { this.do(ANNA, { t: 'offer', from: 'city-a1', to: 'city-b1', kind: 'power', dir: 'sell', amount: 40, price: 160, months: 12, ...op }); const id = this.region.contracts.at(-1).id; this.do(BRUNO, { t: 'accept', contract: id }); this.see(); return id; }
  gift(amount, from = 'city-a1') { this.do(from === 'city-a1' ? ANNA : BRUNO, { t: 'gift', from, to: from === 'city-a1' ? 'city-b1' : 'city-a1', amount }); }
}

describe('fuori dal golfo non cambia nulla', () => {
  let alone, joined, left;
  beforeAll(() => {
    const make = () => { const g = Game.create({ size: 'small', year: 1990, seed: 21, era: null }); return g; }, t = new Table(); [alone, joined, left] = [make(), make(), make()];
    t.do(ANNA, { t: 'create', region: 'solo-1', name: 'Solo', w: 2, h: 2 }); t.do(ANNA, { t: 'join', x: 0, y: 0, city: { id: 'city-a1', name: 'Sola' } }); const v = viewFor(t.region, ANNA.id);
    attachRegion(joined, v, 'city-a1'); attachRegion(left, v, 'city-a1'); detachRegion(left); for (const g of [alone, joined, left]) g.runDays(200);
  }, 60000);
  it('una città mai entrata non ha tracce della rete', () => { expect('region' in alone.state).toBe(false); expect(alone.state.neighbors.every(n => !('own' in n.links))).toBe(true); });
  it('stesso seme, stessa città: sola, in un golfo vuoto, o uscita', () => { expect(without(joined)).toEqual(without(alone)); expect(without(left)).toEqual(without(alone)); });
  it('i ganci valgono zero', () => { const fx = { pollution: 0, tourism: 0 }; addRegionFx(alone.state, fx); expect(fx).toEqual({ pollution: 0, tourism: 0 }); expect(handsAcross(alone.state)).toBe(0); expect(outletOf(alone.state, 0, 1500)).toBe(Math.min(alone.state.neighbors[0].population * 0.05, 1500)); });
  it('nessuno scenario può entrare', () => { for (const s of SCENARIOS) expect(joinError({ state: { scenario: { id: s.id } } })).toBe('scenario'); expect(joinError({ state: { sandbox: true } })).toBe('sandbox'); });
});

describe('un vicino vero', () => {
  let p, was; beforeEach(() => { p = new Pair(); was = p.a.state.region.sides[1].was; });
  it('prende il posto di quello inventato, e lo restituisce', () => {
    expect(p.a.state.neighbors[1].name).toBe('Borea'); expect(p.b.state.neighbors[3].name).toBe('Alba'); expect(p.a.state.neighbors[1].population).toBe(p.b.state.population); p.a.runDays(65);
    p.do(BRUNO, { t: 'leave', city: 'city-b1' }); applyRegionView(p.a, p.viewA); expect(p.a.state.neighbors[1].name).toBe(was.name); expect(p.a.state.neighbors[1].population).toBeGreaterThan(was.population * 0.9); expect(realSide(p.a.state, 1)).toBe(null); expect(applyRegionView(p.b, p.viewB)).toMatchObject({ ok: false, error: 'no_city' }); expect(p.b.state.region.gone).toBe(true); expect(p.b.state.neighbors[3].name).not.toBe('Alba');
  });
  it('è collegato solo quando arrivano tutti e due', () => {
    const L = p.a.state.neighbors[1].links; expect(L.trade.road && L.wire && L.pipe).toBe(true); const w = p.b.world; w.net[34 * w.size] = 0; w.net[32 * w.size] = 0; p.b.touchUtilities(); p.b.refreshUtilities(); p.sync();
    expect(L.own).toMatchObject({ road: true, wire: true }); expect(L.trade.road).toBe(false); expect(L.wire).toBe(false); expect(p.a.sim.linkTile.road[1]).toBe(-1); expect(L.pipe).toBe(true);
  });
  it('tiene in vita i contratti vecchi fino alla scadenza, senza farne di nuovi', () => {
    p.do(BRUNO, { t: 'leave', city: 'city-b1' }); p.see(); expect(p.a.sim.signDeal(1, 'power', 'buy').ok).toBe(true); p.do(BRUNO, { t: 'join', x: 1, y: 0, city: { id: 'city-b1', name: 'Borea' } }); applyRegionView(p.a, p.viewA); p.a.refreshUtilities();
    expect(p.a.state.neighbors[1].links.wire).toBe(false); p.a.runDays(130); expect(p.a.state.neighbors[1].deals).toMatchObject([{ kind: 'power', dir: 'buy', ok: true, town: was.name }]); expect(p.a.sim.dealQuote(1, 'water', 'buy')).toMatchObject({ ok: false });
  });
  it('offre solo i posti che ha davvero', () => {
    const s = p.a.state, r = s.region.sides[1]; r.free = 3000; r.population = 2000; r.was.population = 4000; expect(outletOf(s, 1, 9999)).toBe(1530); r.free = 0; expect(outletOf(s, 1, 1500)).toBe(100); r.free = 1e6; expect(outletOf(s, 1, 1500)).toBe(1500); r.idle = 400; expect(handsAcross(s)).toBe(100); s.neighbors[1].links.trade = { road: false, rail: false }; expect(handsAcross(s)).toBe(0);
  });
  it('pesa pochissimo su aria e turismo', () => { const fx = { pollution: 0, tourism: 0 }; for (let i = 0; i < 4; i++) { p.a.state.region.sides[i] = { ...p.a.state.region.sides[1], tourism: 1e8, smoke: 255 }; p.a.state.neighbors[i].links.trade = { road: true, rail: true }; } addRegionFx(p.a.state, fx); expect(fx.pollution).toBeCloseTo(0.04); expect(fx.tourism).toBeCloseTo(0.06); });
  it('porta la notizia sul giornale', () => { expect(p.a.state.news.some(n => n.type === 'regionNear' && /Borea/.test(n.headline + n.body))).toBe(true); });
});

describe('contratti fra città vere', () => {
  let p, id; const deal = (g, s) => g.state.neighbors[s].deals.find(d => d.region);
  beforeEach(() => { p = new Pair({}, { plants: 0 }); });
  it('passano corrente e denaro nei libri di ciascuno', () => {
    const dark = p.b.state.power.unserved; expect(p.b.state.power.supply).toBe(0); id = p.sign(); expect(deal(p.a, 1)).toMatchObject({ dir: 'sell', region: id, ok: true }); expect(deal(p.b, 3)).toMatchObject({ dir: 'buy', ok: true }); expect(p.b.state.power.supply).toBe(40); expect(p.b.state.power.unserved).toBeLessThan(dark * 0.5);
    p.a.sim.refreshBudget(); p.b.sim.refreshBudget(); expect(p.a.sim.proj.income.deals).toBe(160); expect(p.b.sim.proj.expense.deals).toBe(160); expect(p.a.sim.cancelDeal(1, 0).ok).toBe(false);
  });
  it('si fermano da tutte e due le parti quando chi vende resta senza, poi cadono con la penale', () => {
    id = p.sign(); for (const b of [...p.a.world.buildings.values()]) if (b.type === 'pp_gas') p.a.removeBuilding(b.id); p.a.refreshUtilities(); expect(deal(p.a, 1).ok).toBe(false); expect(snapshotOf(p.a).failing).toEqual([id]); p.sync();
    expect(deal(p.b, 3)).toMatchObject({ ok: false, theirs: true }); expect(p.b.state.power.supply).toBe(0); expect(snapshotOf(p.b).failing).toEqual([]); p.a.sim.refreshBudget(); p.b.sim.refreshBudget(); expect(p.a.sim.proj.income.deals).toBe(0); expect(p.b.sim.proj.expense.deals).toBe(0);
    const before = p.b.state.funds; for (let k = 0; k < 2; k++) { p.a.runDays(30); p.sync(); } expect(p.region.contracts).toEqual([]); expect(deal(p.b, 3)).toBeUndefined(); expect(p.b.state.funds).toBe(before + 120); expect(ledgerBalance(p.region)).toBe(0);
  });
  it('riprendono quando la corrente torna', () => { p.sign(); const plant = [...p.a.world.buildings.values()].find(b => b.type === 'pp_gas'); p.a.removeBuilding(plant.id); p.a.refreshUtilities(); p.sync(); p.a.addBuilding('pp_gas', plant.x, plant.y); p.a.refreshUtilities(); p.sync(); expect(deal(p.a, 1).ok && deal(p.b, 3).ok).toBe(true); expect(p.b.state.power.supply).toBe(40); });
  it('hanno due calendari: chi corre finisce prima, l\'altro mantiene la fornitura', () => {
    p.sign(); p.a.runDays(370); p.sync(); expect(deal(p.a, 1)).toMatchObject({ months: 0, ok: true }); expect(deal(p.b, 3).months).toBe(12); p.b.runDays(370); p.sync(); expect(p.region.contracts).toEqual([]); expect(deal(p.a, 1)).toBeUndefined();
  }, 30000);
  it('non danno più di quello che resta dopo i vecchi impegni', () => { const s = snapshotOf(p.a); p.do(BRUNO, { t: 'leave', city: 'city-b1' }); p.see(); p.a.state.neighbors[0].deals.push({ kind: 'power', dir: 'sell', amount: 30, price: 90, months: 50, ok: true, broken: 0 }); expect(snapshotOf(p.a).power.supply).toBe(s.power.supply - 30); });
  it('sopravvivono a un caricamento senza rete', () => { id = p.sign(); const q = Game.load(save(p.b)); q.refreshUtilities(); expect(deal(q, 3)).toMatchObject({ region: id, ok: true }); expect(q.state.power.supply).toBe(40); expect(save(q).state.region).toEqual(p.b.state.region); q.runDays(40); expect(deal(q, 3).months).toBe(11); });
});

describe('il denaro arriva una volta sola', () => {
  let p, early; beforeEach(() => { p = new Pair(); early = save(p.b); });
  const lines = () => entriesOf(p.viewB, 'city-b1');
  it('parte da una cassa e arriva nell\'altra', () => { const [a, b] = [p.a.state.funds, p.b.state.funds]; p.gift(1200); p.see(); expect(p.a.state.funds).toBe(a - 1200); expect(p.b.state.funds).toBe(b + 1200); expect(lastRead(p.b)).toEqual({ 'pair-1': 1 }); });
  it('ripetuta, in disordine o a pezzi, la consegna vale uno', () => { const f = p.b.state.funds; for (const k of [10, 20, 30]) p.gift(k); const [x, y, z] = lines(); expect(takeEntries(p.b, [y])).toEqual([y.id]); expect(p.b.state.funds).toBe(f + 30); takeEntries(p.b, [z, x, z]); takeEntries(p.b, [x, y, z]); expect(p.b.state.funds).toBe(f + 60); });
  it('due finestre della stessa città contano ciascuna una volta', () => { const twin = Game.load(early), f = twin.state.funds; p.gift(700); p.see(); applyRegionView(twin, p.viewB); applyRegionView(twin, p.viewB); expect(twin.state.funds).toBe(f + 700); expect(p.b.state.funds).toBe(f + 700); });
  it('un salvataggio vecchio ritrova quello che non aveva', () => { const f = early.state.funds; p.gift(700); p.see(); p.gift(300, 'city-b1'); p.see(); const back = Game.load(early); expect(back.state.funds).toBe(f); expect(applyRegionView(back, p.viewB).ids).toHaveLength(2); expect(back.state.funds).toBe(f + 400); const again = Game.load(save(back)); applyRegionView(again, p.viewB); expect(again.state.funds).toBe(f + 400); });
  it('anche quando le righe vecchie sono state riassunte', () => { const f = early.state.funds; for (let k = 0; k < 130; k++) p.gift(10); p.see(); expect(p.b.state.funds).toBe(f + 1300); const back = Game.load(early); applyRegionView(back, p.viewB); expect(back.state.funds).toBe(f + 1300); });
  it('anche quando il salvataggio è di prima dell\'ingresso', () => { const g = town({ seed: 4 }), f = g.state.funds; p.gift(900); attachRegion(g, p.viewB, 'city-b1'); expect(g.state.funds).toBe(f + 900); });
  it('uscire e rientrare non la fa pagare due volte', () => { p.gift(500); p.see(); const f = p.b.state.funds; p.do(BRUNO, { t: 'leave', city: 'city-b1' }); p.see(); p.do(BRUNO, { t: 'join', x: 1, y: 1, city: { id: 'city-b1', name: 'Borea' } }); expect(attachRegion(p.b, p.viewB, 'city-b1').ok).toBe(true); expect(p.b.state.funds).toBe(f); p.gift(40); p.see(); expect(p.b.state.funds).toBe(f + 40); });
  it('le righe altrui, storte o di un altro golfo non toccano la cassa', () => { const f = p.b.state.funds; p.gift(500); const [e] = lines(); for (const q of [null, 7, {}, { ...e, city: 'city-a1' }, { ...e, book: 'other-9:city-b1:1' }, { ...e, amount: NaN }, { ...e, sum: 1.5 }]) expect(takeEntries(p.b, [q])).toEqual([]); expect(takeEntries(p.b, 'no')).toEqual([]); expect(p.b.state.funds).toBe(f); });
  it('uscita mentre il salvataggio non lo sapeva: al ritorno salda, e i vicini sono quelli di prima', () => {
    const f = early.state.funds; p.gift(700); p.do(BRUNO, { t: 'leave', city: 'city-b1' }); const pasts = [{ id: 'pair-1', entries: entriesOf(p.region, 'city-b1') }], g = Game.load(early); expect(followRegion(g, 'city-b1', null, pasts)).toBe(true); expect(g.state.funds).toBe(f + 700); expect(realSide(g.state, 3)).toBe(null); expect(followRegion(g, 'city-b1', null, pasts)).toBe(false); expect(g.state.funds).toBe(f + 700);
  });
  it('un salvataggio di prima dell\'ingresso salda anche il golfo già lasciato', () => { const g = town({ seed: 4 }), f = g.state.funds; p.gift(900); p.do(BRUNO, { t: 'leave', city: 'city-b1' }); followRegion(g, 'city-b1', null, [{ id: 'pair-1', entries: entriesOf(p.region, 'city-b1') }]); expect(g.state.funds).toBe(f + 900); expect(g.state.region.gone).toBe(true); });
  it('una serie a caso di doni, quote, finestre e caricamenti torna sempre al fiorino', () => {
    const rng = new SimRng(5), start = p.a.state.funds + p.b.state.funds, saves = [early]; p.do(ANNA, { t: 'work_start', from: 'city-a1', kind: 'vena' }); const work = p.region.works[0].id;
    for (let k = 0; k < 160; k++) {
      const q = rng.next(); if (q < 0.4) p.gift(1 + rng.int(200), rng.chance(0.5) ? 'city-a1' : 'city-b1'); else if (q < 0.5) p.do(BRUNO, { t: 'work_give', from: 'city-b1', work, amount: 1 + rng.int(90) });
      else if (q < 0.7) takeEntries(p.b, lines().filter(() => rng.chance(0.6))); else if (q < 0.8) saves.push(save(p.b)); else if (q < 0.92) { p.b = Game.load(saves[rng.int(saves.length)]); } else p.see();
    }
    p.see(); expect(p.a.state.funds + p.b.state.funds + p.region.works[0].paid).toBeCloseTo(start, 2); expect(ledgerBalance(p.region)).toBe(0);
  }, 60000);
});

describe('aiuti e opere', () => {
  let p; beforeEach(() => { p = new Pair(); });
  it('una squadra parte da una città e arriva nell\'altra, per venti giorni', () => {
    const cap = g => g.disasters.capacity('fire'), a = cap(p.a), b = cap(p.b); expect(p.b.triggerDisaster('fire', 10, 33)).toBeTruthy(); p.sync(); expect(p.region.cities['city-b1'].snap.emergency).toBe('fire'); p.do(ANNA, { t: 'aid', from: 'city-a1', to: 'city-b1', kind: 'fire' }); p.see();
    expect(cap(p.a)).toBe(a - 1); expect(cap(p.b)).toBe(b + 1); p.a.runDays(21); expect(cap(p.a)).toBe(a);
  });
  it('un aiuto ritrovato a pericolo passato non lascia squadre in giro', () => { const early = save(p.b); p.b.triggerDisaster('fire', 10, 33); p.sync(); p.do(ANNA, { t: 'aid', from: 'city-a1', to: 'city-b1', kind: 'fire' }); const g = Game.load(early), c = g.disasters.capacity('fire'); applyRegionView(g, p.viewB); expect(g.disasters.capacity('fire')).toBe(c); });
  it('un\'opera finita vale per tutti, anche dopo un caricamento', () => { p.do(ANNA, { t: 'work_start', from: 'city-a1', kind: 'vena' }); p.do(ANNA, { t: 'work_give', from: 'city-a1', work: p.region.works[0].id, amount: workCost('vena') }); p.see(); expect(p.b.sim.fx.water).toBeCloseTo(WORKS.vena.fx.water); const q = Game.load(save(p.b)); q.sim.monthlyFactors(true); expect(q.sim.fx.water).toBeCloseTo(WORKS.vena.fx.water); expect(p.b.state.news.some(n => n.type === 'regionWork')).toBe(true); expect(p.a.state.budget.ytd.expense.works).toBe(workCost('vena')); });
});

describe('fotografie e salvataggi', () => {
  let p; beforeEach(() => { p = new Pair(); });
  it('la fotografia è già pulita e non dice i fondi', () => { const s = json(snapshotOf(p.a)), { funds, stay, ...rest } = s; expect(funds).toBe(null); expect(cleanSnapshot(s)).toEqual(rest); expect(s.links.E).toEqual({ road: true, rail: false, wire: true, pipe: true }); expect(s.crews.fire).toBeGreaterThan(0); });
  it('vale anche per una città mai entrata', () => { expect(cleanSnapshot(json(snapshotOf(town())))).not.toBe(null); });
  it('ripulisce una memoria della rete rovinata e resta giocabile', () => {
    p.sign(); const base = save(p.a), junk = [null, 7, 'x', [], {}, NaN, { __proto__: null }, -5, 1e300, '<b>']; let kept = 0;
    const spots = []; (function walk(o, path) { for (const k in o) { spots.push([...path, k]); if (o[k] && typeof o[k] === 'object') walk(o[k], [...path, k]); } })(base.state.region, []);
    for (let k = 0; k < spots.length; k++) { const s = json(base); let o = s.state.region; for (const q of spots[k].slice(0, -1)) o = o[q]; o[spots[k].at(-1)] = junk[k % junk.length]; const g = Game.load(s); if (g.state.region && !g.state.region.gone) kept++; if (k % 6 === 0) { g.runDays(2); expect(Number.isFinite(g.state.funds)).toBe(true); expect(applyRegionView(g, p.viewA)).toHaveProperty('ok'); } expect(g.state.neighbors.every(n => typeof n.name === 'string' && n.name && n.deals.every(d => Number.isFinite(d.price)))).toBe(true); }
    expect(kept).toBeGreaterThan(5);
  }, 60000);
  it('senza la rete, i contratti della rete spariscono e i vicini tornano', () => { p.sign(); const s = save(p.a), was = s.state.region.sides[1].was.name; delete s.state.region; const g = Game.load(s); expect(g.state.neighbors[1].deals).toEqual([]); expect(g.state.neighbors[1].name).toBe(was); });
  it('due città vicine dello stesso sindaco si trattano come due città', () => { const t = new Table(), g = town(); t.do(ANNA, { t: 'create', region: 'mia-1', name: 'Mio', w: 2, h: 2 }); for (const [id, x] of [['city-a1', 0], ['city-a2', 1]]) { t.do(ANNA, { t: 'join', x, y: 0, city: { id, name: id } }); t.snap(ANNA, id); } attachRegion(g, viewFor(t.region, ANNA.id), 'city-a1'); g.refreshUtilities(); const f = g.state.funds; t.do(ANNA, { t: 'offer', from: 'city-a2', to: 'city-a1', kind: 'power', dir: 'sell', amount: 20, price: 80, months: 12 }); t.do(ANNA, { t: 'gift', from: 'city-a1', to: 'city-a2', amount: 100 }); applyRegionView(g, viewFor(t.region, ANNA.id)); expect(g.state.funds).toBe(f - 100); expect(g.state.neighbors[1].deals[0]).toMatchObject({ dir: 'buy', amount: 20 }); });
});

describe('acqua e rifiuti fra due partite vere', () => {
  let p, waterBefore;
  beforeEach(() => {
    p = new Pair(); const w = p.b.world; for (const b of [...w.buildings.values()]) if (b.type === 'w_pump') p.b.removeBuilding(b.id); p.a.addBuilding('g_landfill', 50, 28); p.b.refreshUtilities(); waterBefore = p.b.state.water.supply; p.a.runDays(35); p.b.runDays(35); p.sync(); p.sync();
  });
  it('l’acqua arriva nella città che la compra', () => { p.sign({ kind: 'water', amount: 40, price: 100 }); expect(p.b.state.water.supply).toBeCloseTo(waterBefore + 40, 0); expect(p.a.state.neighbors[1].deals[0]).toMatchObject({ kind: 'water', dir: 'sell', ok: true }); });
  it('chi accoglie i rifiuti incassa, chi li affida paga', () => {
    p.sign({ kind: 'waste', amount: 30, price: 120 }); p.a.runDays(32); p.b.runDays(32);
    expect(p.a.state.neighbors[1].deals[0]).toMatchObject({ kind: 'waste', dir: 'sell', ok: true }); expect(p.b.state.neighbors[3].deals[0]).toMatchObject({ kind: 'waste', dir: 'buy', ok: true }); expect(p.a.state.budget.current.income.deals).toBeGreaterThan(0); expect(p.b.state.budget.current.expense.deals).toBeGreaterThan(0);
  });
});

import { describe, it, expect, beforeAll } from 'vitest';
import { town, holes, wired } from './modern-town.js';
import { MODERN_IDS } from '../src/core/modern/definitions.js';
import { createModernState, FIELDS } from '../src/core/modern/index.js';
import { startOutage } from '../src/core/modern/digital.js';
import { homeIncome, rentFor } from '../src/core/modern/society.js';
import { Game } from '../src/core/game.js';
import { attach } from '../src/core/modern/attach.js';

const YEARS = [1949, 1975, 2000, 2015, 2030, 2050, 2075, 2100], NET = ['m_exchange', 'm_exchange', 'm_exchange', 'm_mast', 'm_mast'];
describe('dal 1949 al 2100', () => {
  const S = {}; beforeAll(() => { for (const y of YEARS) { const g = town(y); g.runDays(31); S[y] = { modern: JSON.parse(JSON.stringify(g.state.modern)), report: g.sim.modern.report(), shares: g.state.power, effects: g.sim.modern.effects() }; } }, 180000);
  const curve = k => YEARS.map(y => S[y].modern[k]);
  it('non mostra nulla di elettrico o digitale prima del tempo', () => { for (const y of [1949, 1975]) { const m = S[y].modern; expect([m.evShare, m.autoShare, m.roofSolar, m.heatPumps, m.fibreCover, m.remote, m.parcels.perDay, m.online]).toEqual([0, 0, 0, 0, 0, 0, 0, 0]); } });
  it('lascia intatta la domanda di corrente delle epoche antiche', () => { for (const y of [1949, 1975]) for (const k of ['R', 'C', 'I', 'S']) expect(S[y].modern.grid.load[k]).toBeCloseTo(1, 3); });
  it('fa crescere le adozioni senza tornare indietro', () => { for (const k of ['evShare', 'autoShare', 'roofSolar', 'heatPumps', 'ebusShare']) { const v = curve(k); for (let i = 1; i < v.length; i++) expect(v[i], `${k} ${YEARS[i]}`).toBeGreaterThanOrEqual(v[i - 1] - .01); expect(v.at(-1), k).toBeGreaterThan(.5); expect(v.at(-1), k).toBeLessThanOrEqual(1); } });
  it('fa scendere il carbonio a testa', () => { expect(S[2100].modern.carbon.perHead).toBeLessThan(S[2015].modern.carbon.perHead / 3); });
  it('tiene gli affitti in una fascia vivibile nella città di prova', () => { for (const y of YEARS) { expect(S[y].modern.housing.burden, y).toBeGreaterThan(.2); expect(S[y].modern.housing.burden, y).toBeLessThan(.45); } });
  it('resta nei conti: le voci nuove non superano un decimo delle entrate', () => { for (const y of YEARS) for (const side of ['income', 'expense']) expect(S[y].modern.books[side].reduce((a, r) => a + r[0], 0), `${side} ${y}`).toBeLessThan(2600); });
  it('non lascia buchi in numeri e testi', () => { for (const y of YEARS) { expect(holes(S[y].modern), y).toEqual([]); expect(holes(S[y].effects), y).toEqual([]); expect(holes(S[y].report.map(({ act, ...r }) => r)), y).toEqual([]); } });
  it('spiega ogni effetto con una causa', () => { for (const y of YEARS) for (const r of S[y].modern.reasons) expect(r.why.length).toBeGreaterThan(5); });
});
describe('cause ed effetti', () => {
  const S = {}; beforeAll(() => {
    S.bare = town(2032); S.net = town(2032, { build: NET }); S.plug = town(2032, { build: ['m_charge', 'm_charge', 'm_charge', 'm_charge'] }); S.data = town(2032, { build: [...NET, 'm_datacenter'] }); S.dataAlone = town(2032, { build: ['m_datacenter'] }); S.night = town(2032, { laws: ['ricarica_notte'] }); S.calm = town(2032, { laws: ['affitto_calmo'] }); S.keys = town(2032, { laws: ['chiavi_residenti'] }); S.shade = town(2032, { laws: ['viali_ombra'] }); S.guard = town(2032, { build: NET, laws: ['scudo_rete'] }); S.roofs = town(2032, { laws: ['tetti_lucenti', 'addio_caldaie'] });
  }, 240000);
  const M = k => S[k].state.modern;
  it('la fibra porta lavoro da casa e meno code', () => { expect(M('net').fibreCover).toBeGreaterThan(.4); expect(M('net').remote).toBeGreaterThan(M('bare').remote + .05); expect(M('net').fx.traffic).toBeLessThan(M('bare').fx.traffic); });
  it('i piazzali di ricarica fanno comprare più auto elettriche', () => { expect(M('plug').chargeCover).toBeGreaterThan(M('bare').chargeCover); expect(M('plug').evShare).toBeGreaterThan(M('bare').evShare); });
  it('la ricarica notturna abbassa la richiesta della sera', () => { expect(M('night').grid.load.R).toBeLessThan(M('bare').grid.load.R); });
  it('la sala dati rende solo se è collegata', () => { const rent = k => M(k).books.income.find(r => /sale dati/.test(r[1]))?.[0] || 0; expect(M('data').digital.capacity).toBeGreaterThan(M('dataAlone').digital.capacity); expect(rent('data')).toBeGreaterThan(rent('dataAlone')); });
  it('le leggi sulla casa toccano affitti e case a notte', () => { expect(M('calm').housing.rent).toBeLessThan(M('bare').housing.rent); expect(M('keys').housing.shortLets).toBeLessThan(M('bare').housing.shortLets * .5); });
  it('pannelli e pompe di calore si diffondono con gli aiuti', () => { expect(M('roofs').roofSolar).toBeGreaterThan(M('bare').roofSolar); expect(M('roofs').heatPumps).toBeGreaterThan(M('bare').heatPumps); });
  it('l\'ombra raffredda le strade', () => { const mean = g => { const f = g.sim.modern.fields.heat; let t = 0; for (const v of f) t += v; return t / f.length; }; expect(mean(S.shade)).toBeLessThan(mean(S.bare)); });
  it('la guardia della rete dimezza le intrusioni', () => { expect(M('guard').digital.attackRisk).toBeLessThan(M('net').digital.attackRisk * .5); });
  it('chi abita dove costa di più paga di più', () => { expect(rentFor(200, 1)).toBeGreaterThan(rentFor(80, 1)); expect(homeIncome(S.bare.sim.modern)).toBeGreaterThan(1); });
  it('consiglia solo ciò che oggi si può fare', () => { for (const r of S.bare.sim.modern.report()) if (r.act?.building) expect(MODERN_IDS.concat('pp_geo', 'pp_gas', 'pp_coal', 'g_recycle')).toContain(r.act.building); });
});
describe('guasti e intrusioni', () => {
  let g, seen, funds; beforeAll(() => { g = town(2032, { build: NET }); seen = []; g.on('modern', e => seen.push(e)); g.state.sandbox = false; g.state.funds = funds = 21000; startOutage(g.sim.modern, 'attack'); }, 60000);
  it('costano, durano e si annunciano', () => { expect(g.state.modern.digital.outage).toBeGreaterThan(0); expect(g.state.funds).toBeLessThan(funds); expect(seen.some(e => e.kind === 'attack' && /danni per/.test(e.text))).toBe(true); expect(holes(seen)).toEqual([]); });
});
describe('salvataggi', () => {
  let g, twin, old, broken, before; beforeAll(() => {
    g = town(2032, { build: NET }); g.runDays(47); const data = JSON.parse(JSON.stringify(g.save())); before = JSON.stringify(g.state.modern); twin = Game.load(JSON.parse(JSON.stringify(data))); attach(twin); g.runDays(0);
    const o = JSON.parse(JSON.stringify(data)); delete o.state.modern; old = Game.load(o); attach(old); const b = JSON.parse(JSON.stringify(data)); b.state.modern = { version: 9, evShare: 'x', grid: { hours: 'no', load: { R: 1e9 } }, housing: null, mem: { ease: -4, rng: {} }, reasons: [1, null], history: { ev: ['a'] }, digital: { outage: 1e7 } }; broken = Game.load(b); attach(broken); broken.runDays(40);
  }, 120000);
  it('riporta lo stato identico', () => { expect(JSON.stringify(twin.state.modern)).toBe(before); });
  it('continua come l\'originale dopo il caricamento', () => { g.runDays(60); twin.runDays(60); expect(JSON.stringify(twin.state.modern)).toBe(JSON.stringify(g.state.modern)); if (wired) expect(twin.state.funds).toBe(g.state.funds); });
  it('dà a una città vecchia un inizio graduale', () => { const m = old.state.modern; expect(m.version).toBe(1); expect(m.mem.ease).toBeLessThan(.05); expect(m.evShare).toBeGreaterThan(0); expect(holes(m)).toEqual([]); });
  it('ripara un salvataggio rovinato', () => { const m = broken.state.modern; expect(holes(m)).toEqual([]); expect(m.evShare).toBeLessThanOrEqual(1); expect(m.grid.hours).toHaveLength(24); expect(m.grid.load.R).toBeLessThanOrEqual(6); expect(m.digital.outage).toBeLessThanOrEqual(60); });
  it('ha la forma del contratto', () => { const s = createModernState(3); expect(Object.keys(s)).toEqual(expect.arrayContaining(['version', 'evShare', 'ebusShare', 'chargeCover', 'fibreCover', 'mobileCover', 'remote', 'autoShare', 'parcels', 'roofSolar', 'heatPumps', 'grid', 'carbon', 'housing', 'digital', 'heatwave'])); for (const k of FIELDS) expect(g.sim.modern.fields[k]).toBeInstanceOf(Uint8Array); });
});
describe('lavoro del mese', () => {
  let slow, count; beforeAll(() => {
    const g = town(2032, { size: 'large', build: NET }), m = g.sim.modern, cpu = () => { const u = process.threadCpuUsage(); return (u.user + u.system) / 1000; }, best = []; m.drain(m.month());
    for (let r = 0; r < 5; r++) { const it = m.month(); for (let k = 0, end = false; !end; k++) { const t = cpu(); end = it.next().done; const v = cpu() - t; best[k] = Math.min(best[k] ?? 1e9, v); } } slow = Math.max(...best); count = best.length;
  }, 240000);
  it('resta in fette corte anche in una città grande', () => { expect(count).toBeGreaterThan(20); expect(slow).toBeLessThan(6); });
});

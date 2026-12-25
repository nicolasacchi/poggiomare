import { describe, it, expect } from 'vitest';
import { wired } from './modern-town.js';
import { BUILDINGS, ORDINANCES } from '../src/core/catalog.js';
import { MODERN_IDS, MODERN_ORDINANCES, MODERN_INPUTS, TRAITS } from '../src/core/modern/definitions.js';
import { MODERN_LEVERS } from '../src/core/modern/levers.js';
import { dayBalance, SHAPE, windOut } from '../src/core/modern/energy.js';
import { carbonTarget } from '../src/core/modern/climate.js';
import { carsPerHead } from '../src/core/modern/mobility.js';

const CONTRACT = { m_exchange: [1, 1], m_mast: [1, 1], m_datacenter: [4, 3], m_datasea: [3, 1], m_charge: [2, 1], m_ebus: [3, 2], m_mobility: [1, 1], m_battery: [2, 2], pp_offshore: [3, 1], pp_smr: [3, 3], m_heat: [2, 2], m_hydrogen: [3, 2], m_shore: [2, 1], m_logistics: [4, 3], m_locker: [1, 1], m_startup: [2, 2], m_vertical: [2, 2], m_control: [2, 2], m_capture: [3, 3], m_droneport: [2, 2] };
describe('definizioni', () => {
  it('ha tutti gli edifici del contratto con la pianta giusta', () => { expect([...MODERN_IDS].sort()).toEqual(Object.keys(CONTRACT).sort()); for (const id in CONTRACT) expect([BUILDINGS[id].w, BUILDINGS[id].h], id).toEqual(CONTRACT[id]); });
  it('mette sulla costa solo ciò che tocca il mare', () => { for (const id of MODERN_IDS) expect(BUILDINGS[id].terrain === 'coast', id).toBe(['m_datasea', 'pp_offshore', 'm_shore'].includes(id)); });
  it('ricava prezzi sensati e anni successivi al primo uso reale', () => { for (const id of MODERN_IDS) { const d = BUILDINGS[id]; expect(d.cost, id).toBeGreaterThan(20); expect(d.cost, id).toBeLessThan(20000); expect(d.desc.length, id).toBeGreaterThan(30); expect(d.year, id).toBe(MODERN_INPUTS[id].since[0] + MODERN_INPUTS[id].since[1]); } });
  it('dà a ogni ordinanza un testo sugli effetti, un prezzo o un incasso e una promessa misurabile', () => { for (const o of MODERN_ORDINANCES) { expect(o.then.length, o.id).toBeGreaterThan(20); expect(!!o.cost || !!o.income, o.id).toBe(true); expect(ORDINANCES.filter(q => q.id === o.id).length, o.id).toBe(1); } expect(Object.keys(MODERN_LEVERS).sort()).toEqual(MODERN_ORDINANCES.map(o => o.id).sort()); });
  it('descrive tratti solo per edifici che esistono', () => { for (const id in TRAITS) expect(MODERN_IDS).toContain(id); });
  it('dice da solo se è collegato', () => { expect(typeof wired).toBe('boolean'); });
});
const day = (o = {}) => dayBalance({ need: { R: 200, C: 100, I: 60, S: 40, flat: 0 }, extra: { ev: 0, heat: 0, roof: 0 }, wind: 0, sun: 0, plants: [['pp_coal', 500]], imports: 0, bank: { mw: 0, mwh: 0 }, year: 2030, ...o });
const green = (mw = 0, o = {}) => day({ plants: [['pp_gas', 120]], wind: 60, sun: 130, bank: { mw, mwh: mw * 4 }, ...o });
const shortOf = r => r.typical.short.reduce((a, v) => a + v, 0);
describe('le ventiquattro ore', () => {
  it('lascia invariata una città di sole centrali a fiamma', () => { const r = day(); for (const k in r.load) expect(r.load[k]).toBeCloseTo(1, 9); });
  it('ha curve di media uno', () => { for (const k in SHAPE) expect(SHAPE[k].reduce((a, v) => a + v, 0), k).toBeCloseTo(24, 6); });
  it('non crea e non perde energia', () => { for (const r of [day(), green(), green(40), green(200, { extra: { ev: 30, heat: 20, roof: 40 }, flex: 30 })]) { const t = r.typical; for (let h = 0; h < 24; h++) { const given = t.W[h] + t.S[h] + t.R[h] + t.other[h] + t.imp[h] + t.bat[h] + t.short[h], asked = t.L[h] + t.charge[h]; expect(given).toBeGreaterThanOrEqual(asked - 1e-6); } const over = t.W.reduce((a, _, h) => a + t.W[h] + t.S[h] + t.R[h] + t.other[h] + t.imp[h] + t.bat[h] + t.short[h] - t.L[h] - t.charge[h], 0); expect(over).toBeCloseTo(t.curtailed + t.flexed, 4); } });
  it('restituisce con le batterie al massimo quanto ha caricato', () => { for (const mw of [20, 80, 300]) { const t = green(mw).typical, sum = a => a.reduce((x, y) => x + y, 0); expect(sum(t.bat)).toBeLessThanOrEqual(sum(t.charge) * .9 + 1e-6); expect(sum(t.bat)).toBeLessThanOrEqual(mw * 4 + 1e-6); } });
  it('copre meglio la sera con più accumulatori', () => { const base = shortOf(green(0)); expect(base).toBeGreaterThan(0); expect(shortOf(green(40))).toBeLessThan(base); expect(shortOf(green(160))).toBeLessThan(shortOf(green(40))); });
  it('spreca meno sole con gli accumulatori e con l\'idrogeno', () => { const o = { sun: 500 }; expect(green(100, o).typical.curtailed).toBeLessThan(green(0, o).typical.curtailed); expect(green(0, { ...o, flex: 60 }).typical.curtailed).toBeLessThan(green(0, o).typical.curtailed); });
  it('alza il picco con le auto elettriche e lo abbassa se caricano di notte', () => { const ev = { ev: 30, heat: 0, roof: 0 }, top = r => Math.max(...r.typical.L); expect(top(day({ extra: ev }))).toBeGreaterThan(top(day())); expect(top(day({ extra: ev, smart: .72 }))).toBeLessThan(top(day({ extra: ev }))); });
  it('va peggio in un giorno fermo e coperto', () => { const r = green(80); expect(Math.max(...r.bad.short)).toBeGreaterThan(Math.max(...r.typical.short)); expect(r.out.calm).toBeLessThanOrEqual(r.out.battery); });
  it('non dà alla sera la corrente dei tetti', () => { const r = day({ extra: { ev: 0, heat: 0, roof: 60 } }); expect(r.peakHour).toBeGreaterThan(17); expect(r.load.R).toBeCloseTo(1, 1); });
  it('regge una città vuota', () => { const r = day({ need: { R: 0, C: 0, I: 0, S: 0, flat: 0 }, plants: [] }); expect(r.load).toEqual({ R: 1, C: 1, I: 1, S: 1 }); expect(shortOf(r)).toBe(0); });
  it('trova al largo un vento più regolare che sul colle', () => { expect(windOut('pp_offshore', .1)).toBeGreaterThan(windOut('pp_wind', .1)); });
});
describe('curve degli anni', () => {
  it('non chiede tagli di carbonio che poi restituisce', () => { for (let y = 1999; y < 2120; y++) expect(carbonTarget(y)).toBeLessThanOrEqual(carbonTarget(y - 1)); });
  it('non dà auto a chi vive nel 1900', () => { expect(carsPerHead(1900)).toBe(0); expect(carsPerHead(2020)).toBeGreaterThan(.5); });
});

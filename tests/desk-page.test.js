// What the page says of the desk, of the switches and of «La cura della città» (docs/VITA2.md, 5 and 6): the pure part. The windows are tried by scripts/ui_desk.mjs.
import { describe, it, expect, beforeEach } from 'vitest';
import { chosen, lineOf, priceOf, heavy, dayName } from '../src/ui/life/desk.js';
import { ROWS, shown, toAnnounce, together } from '../src/ui/life/care.js';
import { toolsOf, GROUPS } from '../src/ui/catalogue.js';
import { foundingOf } from '../src/ui/title.js';
import { switchedOff } from '../src/core/commands.js';
import { KINDS, SYSTEM_NAMES, SYSTEM_TEXT, secret } from '../src/core/life/desk-kinds.js';
import { SYSTEMS } from '../src/core/life/shapes.js';
import { DEPARTMENTS } from '../src/core/council/departments.js';

const six = [...SYSTEMS];
describe('the founding', () => {
  it('sends all of them, none in a free game, nothing from the editor or when there is none', () => { expect(chosen({}, six)).toEqual(six); expect(chosen({ sandbox: true }, six)).toEqual([]); expect(chosen({ editor: true }, six)).toBeNull(); expect(chosen({}, [])).toBeNull(); });
  it('or what has been picked, in the order of the game', () => { expect(chosen({ systems: ['vocation', 'wear', 'boh'] }, six)).toEqual(['wear', 'vocation']); expect(chosen({ systems: [], sandbox: false }, six)).toEqual([]); });
  it('says it in a line', () => { expect([lineOf(six, six), lineOf(['wear'], six), lineOf(['wear', 'times'], six), lineOf([], six)]).toEqual(['completa', '1 parte su 6', '2 parti su 6', 'come una volta']); });
  it('goes with the rest of the form', () => { expect(foundingOf({ seed: 1, terrain: { coast: 'auto' }, settle: true, more: { systems: ['wear'] } }, { name: 'A' }).systems).toEqual(['wear']); });
});
describe('a card', () => {
  let s; beforeEach(() => { s = { year: 1951, month: 11, day: 20, funds: 1000 }; });
  it('has the price in the button', () => { expect(priceOf({ cost: 0 })).toBe('Gratis'); expect(priceOf({ cost: 1240, yearly_cost: 60 })).toMatch(/1\.240 e .*60 l’anno/); expect(priceOf({ cost: 0, yearly_cost: -50 })).toMatch(/^rende /); });
  it('does not call free what is paid only if it goes well', () => { expect(priceOf({ cost: 0, cost_if_it_goes_well: 1536 })).toMatch(/1\.536 se va bene$/); });
  it('asks again when it costs more than a tenth of what is in the bank', () => { expect([heavy({ cost: 100 }, s), heavy({ cost: 101 }, s), heavy({ cost: 0 }, s), heavy({ cost: 9e9 }, { ...s, sandbox: true }), heavy({ cost: 1 }, { ...s, funds: -5 })]).toEqual([false, true, false, false, true]); });
  it('says the day of its term, with the year when it is another one', () => { expect(dayName(s, 5)).toBe('25 dicembre'); expect(dayName(s, 30)).toBe('20 gennaio 1952'); });
  it('every kind has a name, a system, a department that exists and an urgency', () => { expect(Object.keys(KINDS).length).toBe(29); for (const [k, q] of Object.entries(KINDS)) { expect(q.name.length, k).toBeGreaterThan(5); expect(six, k).toContain(q.of); expect([1, 2, 3], k).toContain(q.urgency); if (q.dept) expect(DEPARTMENTS, k).toHaveProperty(q.dept); } expect(Object.keys(KINDS).filter(k => secret(k))).toEqual(['favour', 'voc_lead']); expect(secret('voc_lead', true)).toBe(false); expect(secret('favour', true)).toBe(true); });
});
describe('the care of the city', () => {
  let s; beforeEach(() => { s = { population: 100, times: {}, wear: {}, margins: {}, legality: {} }; });
  it('shows a row when it means something, and keeps it afterwards', () => { const ids = (...a) => shown(...a).map(r => r.id); expect(ids(s)).toEqual(['wear']); s.population = 700; expect(ids(s)).toEqual(['wear', 'times']); s.population = 1000; expect(ids(s)).toEqual(ROWS.map(r => r.id)); delete s.margins; expect(ids(s)).toEqual(['wear', 'times', 'legality']); s.population = 10; expect(ids(s, k => k === 'times')).toEqual(['wear', 'times']); });
  it('announces them one at a time', () => { const said = new Set(), next = () => { const r = toAnnounce(s, k => said.has(k)); if (r) said.add(r.id); return r?.id; }; expect(next()).toBeUndefined(); s.population = 1200; expect([next(), next(), next(), next()]).toEqual(['times', 'margins', 'legality', undefined]); });
  it('adds up what they cost', () => { expect(together([1000, 240], 17714)).toMatch(/1\.240 l’anno, il 7% delle entrate\.$/); expect(together([1], 1e6)).toMatch(/meno dell’1%/); expect(together([], 0)).toMatch(/0 l’anno\.$/); });
});
describe('a tool of a system', () => {
  it('is not there while its system is off', () => { const def = { system: 'wear' }, two = { system: ['margins', 'legality'] }; expect(switchedOff({}, def)).toBe('Fa parte di "Manutenzione", spento in questa città'); expect(switchedOff({ wear: {} }, def)).toBeNull(); expect(switchedOff({}, {})).toBeNull(); expect(switchedOff({ legality: {} }, two)).toBeNull(); expect(switchedOff({}, two)).toBeTruthy(); });
  it('the drawers of a city are those of always until one has tools', () => { for (const g of GROUPS) expect(toolsOf(g, {}).length).toBeLessThanOrEqual(toolsOf(g).length); });
  it('every system has a name and a sentence', () => { for (const k of six) { expect(SYSTEM_NAMES[k]).toBeTruthy(); expect(SYSTEM_TEXT[k]).toMatch(/\.$/); } });
});

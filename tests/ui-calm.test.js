// What a small town has no use for yet waits one tap away, and what appears is said once, together and late.
import { describe, it, expect, beforeEach } from 'vitest';
import { TOOLS } from '../src/core/catalog.js';
import { doorLater, mapLater, fold, headOpen, under, cleanFolds, LATE } from '../src/ui/calm.js';
import { GROUPS, SUBHEAD, toolsOf } from '../src/ui/catalogue.js';
import { sanitizeSettings } from '../src/ui/store.js';
import { news, YOUNG, ROWS } from '../src/ui/life/care.js';
import { heldWords } from '../src/ui/panels/opere.js';
import { courseWords, outOfTen, rentWords } from '../src/ui/life/margins.js';
import { STEPS, planFor } from '../src/ui/tutorial.js';
import { newName } from '../src/core/life/politics-words.js';
import { found } from '../src/core/life/politics-groups.js';
import { RNG } from '../src/core/rng.js';
import { toWhen, share, atDate } from '../src/core/sim/util.js';

const systems = () => ({ times: {}, wear: {}, margins: {}, legality: {}, country: {}, vocation: {} }), world = { signs: [] };
const town = (more = {}) => ({ year: 1949, population: 0, totalDays: 0, honours: { merits: 0, proposals: [] }, districts: { list: [] }, lines: { list: [] }, ...systems(), ...more });
const DOORS = ['scenario', 'signs', 'honours', 'works', 'gulf', 'care', 'country', 'education', 'industry', 'politics', 'districts', 'heritage', 'lines', 'vocation', 'film', 'keys'];
let young, big;
beforeEach(() => { young = town(); big = town({ year: 1980, population: 40000, totalDays: 9000, scenario: {}, honours: { merits: 5, proposals: [] }, vocation: { goal: 'mare' } }); });

describe('doors and maps of a small town', () => {
  it('on the first day everything that has nothing to say waits', () => { expect(DOORS.filter(d => !doorLater(d, young, world))).toEqual([]); });
  it('what is always useful never waits', () => { for (const d of ['budget', 'taxes', 'today', 'advisors', 'offers', 'datamap', 'news', 'population', 'settings', 'help', undefined, 'constructor']) expect(doorLater(d, young, world), d).toBe(false); });
  it('in a big town only what is empty waits', () => { expect(DOORS.filter(d => doorLater(d, big, world))).toEqual(['signs', 'keys']); });
  it('a thing that is used is at hand, whatever the size', () => { young.lines.list.push({}); young.districts.list.push({}); young.honours.proposals.push({}); expect(['lines', 'districts', 'honours', 'signs'].map(d => doorLater(d, young, { signs: [{}] }))).toEqual([false, false, false, false]); });
  it('what has been opened once stays', () => { expect(doorLater('lines', young, world, id => id === 'lines')).toBe(false); });
  it('a free game with everything open hides nothing', () => { young.sandbox = true; expect(doorLater('lines', young, world)).toBe(false); expect(mapLater('fibre', young, world)).toBe(false); });
  it('maps of machines that do not exist yet wait for their year', () => { expect([mapLater('fibre', big, world), mapLater('charge', big, world), mapLater('traffic', young, world), mapLater('power', young, world)]).toEqual([true, true, false, false]); big.year = 2030; expect([mapLater('fibre', big, world), mapLater('charge', big, world)]).toEqual([false, false]); });
  it('one alone is not worth a fold, and none is lost', () => { const l = ['a', 'b', 'c', 'd']; expect(fold(l, q => q === 'b')).toEqual({ near: l, far: [] }); expect(fold(l, q => 'bd'.includes(q))).toEqual({ near: ['a', 'c'], far: ['b', 'd'] }); });
});
describe('headings of the drawers', () => {
  const drawers = GROUPS.filter(g => ['service', 'leisure'].includes(g.id)); let all, open;
  beforeEach(() => { all = drawers.flatMap(g => toolsOf(g, young)); open = (head, s, more) => headOpen(head, under(head, all), s, more); });
  it('are closed in a young town and open later', () => { for (const k of LATE) { expect(SUBHEAD[k]).toBeTruthy(); expect(under(k, all).length, k).toBeGreaterThan(1); expect(open(k, young), k).toBe(false); expect(open(k, big), k).toBe(true); } expect(open('service', young)).toBe(true); });
  it('a thousand people in the first two years are not enough', () => { young.population = 3000; young.totalDays = 700; expect(open('hall', young)).toBe(false); young.totalDays = 720; expect(open('hall', young)).toBe(true); });
  it('people without a home open homes and care', () => { young.margins.street = 14; expect(LATE.filter(k => open(k, young))).toEqual(['care', 'lodge']); });
  it('the player has the last word, a tool in hand is always in sight', () => { expect(open('lodge', big, { chosen: false })).toBe(false); expect(open('lodge', young, { chosen: true })).toBe(true); expect(open('lodge', young, { tool: TOOLS.b_h_court, chosen: false })).toBe(true); });
  it('what comes out of the browser is only names with yes or no', () => { expect(cleanFolds({ 'head-care': true, x: 1, 'b c': true, 'menu-citta': false })).toEqual({ 'head-care': true, 'menu-citta': false }); expect(cleanFolds([true])).toEqual({}); expect(sanitizeSettings({ folds: null }).folds).toEqual({}); expect(sanitizeSettings({ folds: { 'door-lines': true } }).folds).toEqual({ 'door-lines': true }); });
});
describe('what has appeared in «La cura della città»', () => {
  let s, seen; beforeEach(() => { s = town({ population: 1200, totalDays: YOUNG }); seen = new Set(); });
  const say = () => news(s, id => seen.has(id));
  it('nothing in the first two years', () => { s.totalDays = YOUNG - 1; expect(say()).toBeNull(); });
  it('then all together, in one slip', () => { const q = say(); expect(q.ids).toEqual(['times', 'margins', 'legality']); for (const r of ROWS.filter(r => q.ids.includes(r.id))) expect(q.text).toContain(r.title); expect(q.text.length).toBeLessThan(100); q.ids.forEach(id => seen.add(id)); expect(say()).toBeNull(); });
  it('one alone has its own words', () => { s.population = 700; expect(say()).toEqual({ ids: ['times'], text: ROWS.find(r => r.id === 'times').news }); });
  it('no city, no news', () => expect(news(undefined, () => false)).toBeNull());
});
describe('words', () => {
  it('a praise that waits for its turn is not «24 months out of 19»', () => { expect(heldWords({ grade: 1.2, months: 24, need: 19 })).toMatch(/^Meritata/); expect(heldWords({ grade: 1.2, months: 5, need: 19 })).toBe('Tiene da 5 mesi su 19'); expect(heldWords({ grade: 1, months: 1, need: 19 })).toBe('Tiene da un mese su 19'); expect(heldWords({ grade: .5, months: 24, need: 19 })).toBe('Vacilla: 24 mesi su 19'); });
  it('streets that lose value with every home full are not emptying', () => { expect(courseWords({ course: 'si svuota' })).not.toMatch(/svuota/); expect(courseWords({ course: 'si svuota', empty_buildings: 3 })).toMatch(/svuota/); expect(courseWords({ course: 'sempre più caro' })).toMatch(/caro/); });
  it('two rivals share neither the first name nor the last', () => { const rng = new RNG('nomi'), taken = []; for (let k = 0; k < 9; k++) taken.push(newName(rng, taken)); for (const k of [0, 1]) expect(new Set(taken.map(n => n.split(' ')[k])).size).toBe(taken.length); });
  it('two committees never ask for the same building at the same time', () => { const sim = { state: { totalDays: 900 }, rng: new RNG('x') }, open = { id: 1, name: 'Genitori a piedi', cause: 'commute', state: 'open', born: 0, ask: { build: 's_school' } }; expect(found(sim, { seq: 2, groups: [open] }, { cause: 'school', at: { x: 1, y: 1 }, touched: 50, ask: { build: 's_school' } })).toBeNull(); });
  it('the rent of a street is told in people: its share of the pay is said once, by the house', () => { const say = (n, share) => rentWords({ people: 800, rent_too_heavy: n, rent_percent_of_low_income: share }); expect(say(97, 60)).toBe('Per 97 persone su 800 l’affitto è troppo: rischiano la casa.'); expect(say(1, 120)).toMatch(/non riesce a pagare l’affitto: una persona su 800/); expect(say(0, 33)).toMatch(/nessuno rischia/); for (const [n, share] of [[97, 60], [0, 33], [9, 120]]) expect(say(n, share)).not.toMatch(/cento|%/); });
  it('next to nobody, and nobody', () => { expect([outOfTen(0, 'bambino', 'x'), outOfTen(.03, 'anziano', 'x')]).toEqual(['nessuno', 'meno di un anziano su dieci']); });
  it('«ad agosto», «a marzo»', () => { expect(['agosto 1969', 'aprile', 'marzo 1968', 'ottobre'].map(toWhen)).toEqual(['ad agosto 1969', 'ad aprile', 'a marzo 1968', 'a ottobre']); });
  it('the guide asks to look at the city with empty hands', () => { expect(STEPS.find(q => q.id === 'ask').free).toBe(true); expect(planFor({ rubble: 0, roads: 0, r: 0, i: 0, c: 0, powered: 0, dark: 0, pumps: 0, pipes: 0 }).map(q => q.id)).toContain('ask'); });
});

describe('l’articolo davanti a una cifra', () => {
  const parts = [[81, 'l’81%'], [8.2, 'l’8%'], [11, 'l’11%'], [79.6, 'l’80%'], [7, 'il 7%'], [18, 'il 18%'], [0.2, 'lo 0%'], [100, 'il 100%']], days = [['11 marzo 2012', 'all’11 marzo 2012'], ['8 agosto 1979', 'all’8 agosto 1979'], ['1 aprile 1950', 'all’1 aprile 1950'], ['28 agosto 1979', 'al 28 agosto 1979']];
  it.each(parts)('%s si legge %s', (n, words) => expect(share(n)).toBe(words));
  it.each(days)('%s: %s', (day, words) => expect(atDate(day)).toBe(words));
});

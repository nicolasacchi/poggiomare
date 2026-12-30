// What the page says of «Casa e cura» and «Regole e controlli»: words, tools, maps, reasons and advisors. The windows are tried by scripts/ui_gente.mjs.
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { waysOf, choose, chosen, key, HOW } from '../src/ui/life/tender.js';
import { says as homes, outOfTen } from '../src/ui/life/margins.js';
import { says as rules } from '../src/ui/life/legality.js';
import { buildCmd } from '../src/ui/input.js';
import { TOOLS, BUILDINGS } from '../src/core/catalog.js';
import { GROUPS, toolsOf, headOf, SUBHEAD } from '../src/ui/catalogue.js';
import { whyHere } from '../src/ui/why.js';
import { councilReport } from '../src/core/advisors.js';
import { keyOf } from '../src/core/life/squares.js';
import { LIFE_OVERLAYS, mapOff } from '../src/core/life/overlays.js';
import { town, squares, paintIncomes, paintRules, rulesKey, largest, PURSE, RULES, GRIP, step } from '../src/render/life/margins-tint.js';
import { H } from '../src/core/life/legality.js';
import { people, again, gift } from './gente-town.js';

let base; beforeAll(() => { base = people(['margins', 'legality']); base.runDays(31); });
const state = more => ({ population: 9000, totalDays: 4000, year: 1950, month: 2, day: 3, margins: { street: 0, beds: 0, sum: { out: 0, strain: 0, left: 9, homes: {} } }, legality: { controls: 'normali', tender: 'equa', sum: { k: .5, grip: 0, houses: 0, slopes: 0 } }, ...more });

describe('the tender with the tool in hand', () => {
  let app, said; beforeEach(() => { said = []; const s = state(); app = { game: { state: s }, tool: TOOLS.b_s_college, input: { tender: null, pending: null, setPending(p) { this.pending = p; } }, palette: { open: false, chip() {}, render() {} }, audio: { play() {} }, say: t => said.push(t) }; });
  it('three ways for a large work, with price, opening and risk in a word', () => { const l = waysOf(app.game.state, app.tool), list = BUILDINGS.s_college.cost; expect(l.map(o => o.how)).toEqual(['ribasso', 'equa', 'rapida']); expect(l.map(o => o.cost)).toEqual(['ribasso', 'equa', 'rapida'].map(h => Math.round(list * H.tender[h].price))); expect(l[1].cost).toBe(list); expect(l[2].when).toBe(''); expect(l[0].when).toMatch(/^a[d]? /); for (const o of l) expect(o.risk).toMatch(/^(basso|medio|alto)$/); });
  it('none for a small one, for a zone, in a village or where the rules are off', () => { const s = app.game.state; for (const [q, t] of [[s, TOOLS.b_s_nursery], [s, TOOLS.zone_r1 ?? {}], [state({ population: 900 }), TOOLS.b_s_college], [state({ legality: undefined }), TOOLS.b_s_college], [null, TOOLS.b_s_college]]) expect(waysOf(q, t)).toBeNull(); });
  it('the standing way needs no word in the command; another one goes with it', () => { choose(app, 'ribasso'); expect(chosen(app)).toBe('ribasso'); expect(app.input.tender).toBe('ribasso'); expect(said[0]).toMatch(/^Al ribasso: .*rischio/); expect(buildCmd(app.tool, { x: 1, y: 2 }, { x: 1, y: 2 }, { tender: app.input.tender }).tender).toBe('ribasso'); choose(app, 'equa'); expect(app.input.tender).toBeNull(); expect(chosen(app)).toBe('equa'); expect(buildCmd(app.tool, { x: 1, y: 2 }, { x: 1, y: 2 }, { tender: app.input.tender })).not.toHaveProperty('tender'); });
  it('and changes the work that waits to be confirmed', () => { app.input.pending = { cmd: { tool: 'b_s_college', x0: 1 } }; choose(app, 'rapida'); expect(app.input.pending).toEqual({ tool: 'b_s_college', x0: 1, tender: 'rapida' }); });
  it('keys 1, 2, 3, only with a large work', () => { expect(key(app, { code: 'Digit3' })).toBe(true); expect(app.input.tender).toBe('rapida'); expect(key(app, { code: 'Digit4' })).toBe(false); app.tool = TOOLS.b_s_nursery; expect(key(app, { code: 'Digit1' })).toBe(false); });
  it('every way has a name', () => expect(Object.keys(HOW)).toEqual(Object.keys(H.tender)));
});
describe('the line that is always in sight', () => {
  it('homes', () => { const at = (m, q = {}) => homes(state({ margins: { street: 0, beds: 0, ...m, sum: { out: 0, strain: 0, left: 9, homes: {}, ...q } } })); expect(at({})).toBe('Tutti hanno un tetto sopra la testa.'); expect(at({}, { strain: .2 })).toMatch(/per 20 persone su cento/); expect(at({ street: 1 })).toMatch(/^Una persona senza casa/); expect(at({ street: 40, beds: 28 }, { out: 12 })).toBe('40 persone senza casa: 28 alla locanda, 12 fuori.'); expect(at({ street: 40, beds: 40 })).toMatch(/tutte hanno un letto/); expect(homes(state({ margins: {} }))).toMatch(/fine del mese/); });
  it('rules: public things only', () => { const at = (q, more = {}) => rules(state({ legality: { controls: 'normali', tender: 'equa', ...more, sum: { grip: 0, houses: 0, slopes: 0, ...q } } })); expect(at({})).toMatch(/^Tutto in regola/); expect(at({ houses: 1 })).toBe('Una casa senza licenza.'); expect(at({ houses: 14, slopes: 6, grip: .4 })).toMatch(/^14 case senza licenza, 6 su un pendio\. Ci sono botteghe/); expect(at({}, { known: [{ id: 1, price: 7373 }], traces: [{ gain: 5 }] })).toMatch(/^Tutto in regola/); });
  it('so many out of ten', () => { expect([outOfTen(1, 'bambino', 'tutti i bambini'), outOfTen(.42, 'bambino', 'x'), outOfTen(.1, 'bambino', 'x')]).toEqual(['tutti i bambini', '4 bambini su dieci', 'un bambino su dieci']); });
});
describe('tools and maps', () => {
  it('eleven buildings under three headings, two among the leisure, and none where the systems are off', () => { const all = GROUPS.flatMap(g => toolsOf(g, state())), l = all.filter(t => ['lodge', 'care', 'hall'].includes(headOf(t))); expect(l.length).toBe(11); for (const k of ['c_market', 'c_meeting']) expect(all.find(t => t.building === k).group).toBe('leisure'); for (const t of l) expect(SUBHEAD[headOf(t)]).toBeTruthy(); expect(GROUPS.flatMap(g => toolsOf(g, state({ margins: undefined, legality: undefined }))).filter(t => l.includes(t))).toEqual([]); });
  it('the town hall and the court belong to both', () => { const ids = s => GROUPS.flatMap(g => toolsOf(g, s)).map(t => t.building); for (const s of [state({ margins: undefined }), state({ legality: undefined })]) for (const b of ['c_hall', 'c_law']) expect(ids(s)).toContain(b); expect(ids(state({ margins: undefined }))).not.toContain('s_nursery'); });
  it('a map of a system that is off is not offered', () => { expect(Object.keys(LIFE_OVERLAYS)).toEqual(expect.arrayContaining(['incomes', 'legality'])); expect([mapOff(state({ margins: undefined }), 'incomes'), mapOff(state(), 'incomes'), mapOff(state({ legality: undefined }), 'legality'), mapOff({}, 'traffic')]).toEqual([true, false, true, false]); });
  it('incomes: each square has the colour of its largest part, with a pattern of its own', () => {
    town.game = base; const w = base.world, S = squares(w), a = [...S.by.values()].filter(q => q.people > 50)[0], [p, q] = a.key.split('_').map(Number), hex = PURSE[largest(a)][1], want = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)), seen = new Set(); let dots = 0, n = 0;
    for (let v = 0; v < 16; v++) for (let u = 0; u < 16; u++) { const x = p * 16 + w.ox + u, y = q * 16 + w.oy + v, out = [0, 0, 0, 0]; if (!w.inb(x, y) || w.water[y * w.size + x]) continue; paintIncomes(w, y * w.size + x, out); n++; if (Math.abs(out[0] - want[0] * .42) < 2) dots++; seen.add(out.map(Math.round).join()); } expect(n).toBeGreaterThan(20); expect(seen.size).toBeGreaterThan(1); expect([...seen].some(c => c.startsWith(want.join()))).toBe(true); expect(dots).toBeLessThanOrEqual(3); town.game = null;
  });
  it('rules: the blackmail only for whoever may know, in the colours and in the key', () => {
    const w = base.world, i = w.bld.findIndex((b, k) => !b && !w.water[k]), x = i % w.size, y = (i / w.size) | 0, a = [0, 0, 0, 0], b = [0, 0, 0, 0]; town.game = base; town.grip = null; expect(rulesKey.cat).toEqual(RULES); paintRules(w, i, a); town.grip = { [keyOf(w, x, y)]: 90 }; expect(rulesKey.cat).toEqual([...RULES, ...GRIP]); paintRules(w, i, b); expect(b).not.toEqual(a); town.grip = null; town.game = null; expect([0, 17, 18, 50, 72, 100].map(step)).toEqual([0, 0, 1, 2, 4, 4]);
  });
});
describe('reasons and advice', () => {
  let g; beforeEach(() => { g = again(base); });
  const ids = (x, y) => whyHere(g, x, y).items.map(r => r.id ?? r.k ?? r[0]), home = () => [...g.world.buildings.values()].find(b => b.level && b.people && BUILDINGS[b.type]?.sector !== 'C' && g.world.zone[b.y * g.world.size + b.x] < 4 && g.world.zone[b.y * g.world.size + b.x] > 0);
  it('why a place does not grow: no licence, a quarter that empties or runs', () => { const b = home(); g.state.margins.sum.falling = keyOf(g.world, b.x, b.y); expect(ids(b.x, b.y)).toContain('emptying'); g.changeBuilding(b, { illegal: true }); expect(ids(b.x, b.y)).toContain('nolicence'); });
  it('the advisors: who is without a home, the houses without a licence, the shops', () => { const s = g.state; Object.assign(s.margins, { street: 90, beds: 0 }); s.margins.sum.out = 90; Object.assign(s.legality.sum, { houses: 14, slopes: 6, grip: .5, leak: 240 }); const t = councilReport(g).flatMap(a => a.tips.map(q => q.text)).join('\n'); expect(t).toMatch(/90 persone sono senza casa/); expect(t).toMatch(/14 case senza licenza, 6 su un pendio/); expect(t).toMatch(/pagano chi le ricatta/); });
  it('and praise where there is room for all the children', () => { Object.assign(g.state.margins.sum, { nursery: 1, elders: .9, strain: 0 }); g.state.margins.street = 0; delete g.state.margins.away; expect(councilReport(g).flatMap(a => a.tips.map(q => q.text)).join('\n')).toMatch(/Nidi e /); });
});

// What the city must not tell (docs/vita/H-legalita.md, 7): two cities equal in everything but one secret, and all that each person receives by every door compared byte by byte. A search for words finds what one thought of;
// this finds also the figure from which the secret can be worked out.
import { describe, it, expect, vi, beforeAll } from 'vitest';
import { City } from '../server/city.mjs';
import { TABLE } from '../server/gate.mjs';
import { cardOf } from '../server/card.mjs';
import { Game } from '../src/core/game.js';
import { REGISTRY } from '../src/api/index.js';
import { CityStream } from '../src/net/city-stream.js';
import { councilReport } from '../src/core/advisors.js';
import { picture } from '../src/core/life/film.js';
import { snapshotOf } from '../src/core/region.js';
import { SYSTEMS } from '../src/core/life/shapes.js';
import { H, mayorOf, month as turn } from '../src/core/life/legality.js';
import { people, gift, ask, plain, drain } from './gente-town.js';
vi.setConfig({ testTimeout: 240000, hookTimeout: 240000 });

const WHO = { anna: { id: 'anna', name: 'Anna', role: 'mayor', line: 1 }, bea: { id: 'bea', name: 'Bea', role: 'member', line: 2 }, eva: { id: 'eva', name: 'Eva', role: 'member', line: 3 }, leo: { id: 'leo', name: 'Leo', role: 'member', line: 4 }, ivo: { id: 'ivo', name: 'Ivo', role: 'visitor', line: 5 }, prop: { id: 'kp', name: 'Robo p', role: 'key', key: 'p' }, acts: { id: 'kd', name: 'Robo d', role: 'key', key: 'd' } };
const key = (id, by, depts, mode, more) => ({ id, name: `Robo ${id}`, by, depts, mode, ceiling: 5000, until: Date.now() + 1e10, ...more });
// a head of department, a member with nothing, the holder of a district, a stranger, a program that proposes and one that acts for the holder
const META = { owner: 'anna', ownerName: 'Anna', members: { bea: { name: 'Bea' }, eva: { name: 'Eva' }, leo: { name: 'Leo' } }, seats: { servizi: 'bea', strade: 'leo' }, ceilings: {}, areas: { leo: { ids: [1], ceiling: 500 } }, keys: [key('p', 'anna', ['verde'], 'propone'), key('d', 'leo', [], 'agisce', { areas: [1] })], ceiling: 3 };
const OTHERS = ['bea', 'eva', 'leo', 'ivo', 'prop', 'acts'];

let base, sick; const twin = () => Game.load(structuredClone(base));
function open(g, meta = META) {
  let now = 0; const out = [], city = new City({ id: 'c1', game: g, meta: structuredClone(meta), out: m => out.push(m), clock: () => now, grow: false });
  const step = async ms => { for (const end = now + ms; now < end;) { now += 50; await city.turn(1e9, now); } };
  const order = async (actor, name, input = {}) => { let r; city.order({ actor, name, input, why: 'prova', reply: q => { r = q; } }); for (let k = 0; k < 4000 && !r; k++) { now += 25; await city.turn(1e9, now); } return r; };
  const heard = w => out.filter(m => (m.t === 'to' ? m.line === w.line : m.t === 'cast' && (m.lines ? m.lines.includes(w.line) : m.group === (w.role === 'visitor' ? 'visitors' : 'members')))).map(m => m.text).filter(Boolean).map(t => JSON.parse(t)); return { city, g, out, step, order, heard };
}
/** Everything the others receive of a city with this secret, after what is done in it and some days. */
async function told(secret, play, days = 0) {
  const g = twin(); secret?.(g); const c = open(g); for (const w of Object.values(WHO)) if (w.line) { c.city.join({ line: w.line, who: w, role: w.role, tab: `scheda-${w.line}-aaaa` }); c.city.hear({ t: 'seen', line: w.line }); } await c.step(600);
  await play?.(c); if (days) g.runDays(days); c.city.touch(); await c.step(1500); const all = {}; let n = 0;
  for (const name of OTHERS) {
    const w = WHO[name]; if (w.role !== 'visitor') for (const [k, q] of Object.entries({ ...REGISTRY, ...TABLE })) {
      if (['changes', 'digest', 'export', 'batch'].includes(k) || q.kind !== 'read' && !q.peek && k !== 'build') continue; const ask = q.kind === 'read' ? [q.example || {}] : [{ ...q.example, preview: true }]; if (k === 'map') for (const l of ['legality', 'wear', 'incomes', 'vocation', 'crime']) ask.push({ layers: [l] }); if (k === 'build') ask.push({ tool: 'b_s_hospital', x0: 20, y0: 20, preview: true });
      for (const i of ask) all[`${name}: ${k} ${JSON.stringify(i)}`] = await c.order(w, k, i);
    }
    if (w.line) for (const q of ['matters', 'council', 'works', 'honours', 'today', 'quotes', 'diagnosis']) { c.city.hear({ t: 'ask', line: w.line, n: ++n, q }); await c.step(200); all[`${name}: page ${q}`] = c.heard(w).findLast(m => m.t === 'answer' && m.n === n); }
    if (w.line) all[`${name}: stream`] = c.heard(w).filter(m => m.t !== 'answer');
  }
  const { funds, ...card } = cardOf(g); Object.assign(all, { film: Buffer.from(picture(g)).toString('base64'), card, gulf: snapshotOf(g), advisors: councilReport(g), logbook: c.city.journal.list, main: c.out.filter(m => !['to', 'cast', 'film'].includes(m.t)) }); c.city.dispose(); return plain(all);
}
/** Where two answers differ. What has the time of the clock or a random name of the session in it is left out. */
const apart = (a, b, at = '', o = []) => { if (a && b && typeof a === 'object' && typeof b === 'object') { for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) if (!['epoch', 'cursor'].includes(k)) apart(a[k], b[k], `${at}.${k}`, o); } else if (a !== b) o.push(`${at}: ${JSON.stringify(a)?.slice(0, 90)} | ${JSON.stringify(b)?.slice(0, 90)}`); return o; };
const letter = (gain = 900) => g => { ask(g, 'favour', { data: { gain } }); }, say = choice => async c => { const r = await c.order(WHO.anna, 'answer_matter', { id: c.g.state.desk.open.id, choice }); if (!r.ok) throw new Error(JSON.stringify(r)); };

beforeAll(() => { const g = people(SYSTEMS); g.state.settings.disasters = false; g.state.settings.autoBudget = true; const b = gift(g, 's_hospital'); g.runDays(35); sick = b.id; base = plain(g.save()); });

describe('two cities that differ in one secret', () => {
  const pairs = {
    'nothing at all (else the comparison is worth nothing)': [letter(), letter()],
    'how much the letter offers': [letter(900), letter(300)],
    'whether the private letter is of a firm that pays or of a company that looks for a home': [g => { g.state.vocation.goal = 'arte'; letter()(g); }, g => { g.state.vocation.goal = 'arte'; ask(g, 'voc_lead', { data: { v: 5, jobs: 300, a: 0, b: 1, name: 2 } }); }],
    'how bad a work is that nobody has found': [60, 3].map(flaw => g => { const b = g.world.buildings.get(sick); g.state.legality.works = [{ id: b.id, type: b.type, born: b.builtDay, at: { x: b.x, y: b.y }, day: g.state.totalDays - 20, how: 'ribasso', cost: 3000, flaw }]; }),
    'money taken by who governed before, and by who governs': [g => { g.state.legality.traces = [{ day: g.state.totalDays - 700, gain: 900, by: 'zeno' }, { day: g.state.totalDays - 100, gain: 800, by: mayorOf(g.state), bound: true }]; }, () => {}],
    'when the next blow comes': [3, 3000].map(d => g => { g.state.times.next = g.state.times.nextGuests = g.state.totalDays + d; }),
  };
  let found; beforeAll(async () => { found = {}; for (const [k, [a, b]] of Object.entries(pairs)) found[k] = apart(await told(a), await told(b)); });
  for (const k in pairs) it(k, () => { expect(found[k]).toEqual([]); });
});

describe('what the mayor answered to the letter', () => {
  let yes, no, later; beforeAll(async () => { [yes, no] = [await told(letter(), say('yes')), await told(letter(), say('no'))]; later = [await told(letter(), say('yes'), 40), await told(letter(), say('no'), 40)]; });
  it('the moment after, nobody can tell a yes from a no: not by the goodwill, nor by the accounts of the year', () => { expect(apart(yes, no)).toEqual([]); });
  it('in the months after, only the money that has really come is there: a twelfth at a time, in no forecast', () => {
    const f = later.map(q => q[`eva: finances ${JSON.stringify(REGISTRY.finances.example || {})}`].data); expect(f[0].funds - f[1].funds).toBe(75); expect(f[0].this_year_so_far.income.taxC.amount - f[1].this_year_so_far.income.taxC.amount).toBe(75);
    for (const k of ['yearly_income', 'yearly_balance', 'yearly_by_line', 'credit']) expect(f[0][k], k).toEqual(f[1][k]); expect(JSON.stringify(later)).not.toMatch(/"thanks"/);
  });
});

describe('what a stranger reads', () => {
  let guest, member; beforeAll(() => { const g = twin(); g.state.wear.sum.backlog = 717171; [guest, member] = ['visitors', undefined].map(audience => JSON.stringify(new CityStream(g, { epoch: 'e', ...(audience ? { audience } : {}) }).whole())); });
  it('not what the repairs left behind would cost: it is money', () => { expect(member).toContain('717171'); expect(guest).not.toMatch(/717171|"backlog"/); });
});

describe('a city given to another person', () => {
  const favours = async c => (await c.order({ ...WHO.anna, id: c.city.owner.id }, 'legality')).data.favours, NEW = { ...META, owner: 'bea', ownerName: 'Bea', members: { anna: { name: 'Anna' } }, seats: {}, areas: {}, keys: [] };
  let mine, asleep, awake, kept, fines; beforeAll(async () => {
    const start = () => { const g = twin(); letter()(g); return g; }, c = open(start()); await say('yes')(c); mine = await favours(c); const saved = c.city.save(); await c.step(3000); await saved; const save = plain(c.g.save());
    const same = open(Game.load(structuredClone(save))); kept = await favours(same); same.city.dispose(); const next = open(Game.load(structuredClone(save)), NEW); asleep = await favours(next); c.city.setMeta(structuredClone(NEW)); awake = await favours(c);
    fines = [c, next].map(({ g }) => { const L = g.state.legality, was = g.state.budget.ytd.expense.penalties || 0; for (let k = 0; k < 900 && L.traces.length; k++) { L.traces[0].day = g.state.totalDays - 10; drain(turn(g.sim)); } return (g.state.budget.ytd.expense.penalties || 0) - was; }); for (const q of [c, next]) q.city.dispose();
  });
  it('who took the money still reads of it, also after a sleep', () => { expect(mine).toMatchObject([{ gain: 900 }]); expect(kept).toMatchObject([{ gain: 900 }]); });
  it('who has the city now does not, whether it slept or not', () => { expect(awake).toEqual([]); expect(asleep).toEqual([]); });
  it('and pays half when it comes out: it was «la giunta di allora»', () => { expect(fines).toEqual([900 * H.fine / 2, 900 * H.fine / 2]); });
});

// A town that lasts: warnings and ways out before a mandate ends, a mood said on the map, searches that go where the streets go.
import { describe, it, expect, beforeEach, beforeAll } from 'vitest';
import { StubGame, smallTown } from './sim_stub.js';
import { town } from './modern-town.js';
import { DIFFICULTY, DAY_MS, SPEEDS, MAX_TAX, NET } from '../src/core/constants.js';
import { solvency, waysOut, mandateLeft, rescueTerms, closeMonth } from '../src/core/sim/economy.js';
import { offersMonth, pushOffer } from '../src/core/sim/offers.js';
import { councilReport } from '../src/core/advisors.js';
import { unrest, whyCity } from '../src/ui/why.js';
import { deeds } from '../src/ui/modern/words.js';
import { registerPanels } from '../src/ui/panels/index.js';
import { Game } from '../src/core/game.js';
import { Mayor } from '../scripts/mayor.mjs';

const [SOON, LAST] = DIFFICULTY.normal.patience, red = (g, k) => { for (let i = 0; i < k; i++) solvency(g.sim); };
const toasts = g => g.events('toast').map(t => t.text);

describe('debts: warnings and ways out', () => {
  let g; beforeEach(() => { g = new StubGame({ year: 1990 }); g.state.population = 4000; g.state.funds = -800; g.state.loanLimit = 3000; g.sim.proj.income = { taxR: 1200 }; g.sim.lastIncome = 1200; g.sim.lastExpense = 1500; });
  it('says from the first month what can be done', () => { red(g, 1); expect(toasts(g).at(-1)).toMatch(/commissario/); expect(toasts(g).at(-1)).toMatch(/banca presta fino a/); });
  it('goes on warning after the commissioner, up to the last month', () => { red(g, LAST - 1); const t = toasts(g); for (const k of ['Fra 12 mesi', 'Fra 6 mesi', 'Fra 3 mesi', 'Fra un mese']) expect(t.filter(q => q.startsWith(k)), k).toHaveLength(1); expect(g.state.over).toBeFalsy(); expect(g.state.news.some(n => n.type === 'lastCall')).toBe(true); });
  it('counts the months that are left', () => { expect(mandateLeft(g.sim)).toBe(LAST); red(g, SOON); expect(mandateLeft(g.sim)).toBe(LAST - SOON); g.state.funds = 10; expect(mandateLeft(g.sim)).toBe(null); });
  it('does not dissolve a council whose books are back in the black', () => { g.sim.lastExpense = 1100; red(g, LAST + 5); expect(g.state.over).toBeFalsy(); expect(toasts(g).some(t => /scioglie/.test(t))).toBe(false); g.sim.lastExpense = 1300; red(g, 1); expect(g.state.over).toBe(true); });
  it('warns before a debt so large that nobody waits', () => { red(g, SOON); g.state.funds = -16000; red(g, 2); expect(toasts(g).filter(t => /Debito fuori misura/.test(t))).toHaveLength(1); expect(g.state.over).toBeFalsy(); });
  it('names nothing that is not there', () => { g.state.loanLimit = 0; g.state.taxes.R = MAX_TAX; expect(waysOut(g.sim)).toEqual([]); red(g, LAST - 1); for (const t of toasts(g)) expect(t).not.toMatch(/undefined|NaN/); });
  it('lets the accounts adviser and the diagnosis count too', () => { red(g, SOON + 2); expect(councilReport(g).find(a => a.id === 'conti').tips.map(t => t.text).join(' ')).toMatch(new RegExp(`finisce fra ${LAST - SOON - 2} mesi`)); expect(whyCity(g).items.find(q => q.id === 'red').text).toMatch(new RegExp(`Fra ${LAST - SOON - 2} mesi`)); });
});

describe('the recovery plan of the region', () => {
  let g, offer; beforeEach(() => { g = new StubGame({ year: 1990 }); g.state.population = 4000; g.sim.lastIncome = 1200; g.sim.lastExpense = 1500; g.sim.takeLoan(2000); g.state.funds = -900; red(g, SOON); offer = g.state.offers.find(o => o.kind === 'rescue'); });
  it('comes with the commissioner', () => { expect(offer).toBeTruthy(); expect(offer.text).toMatch(/30 anni/); });
  it('turns the red and the old loans into one, and leaves money to start again', () => { const t = rescueTerms(g.sim); expect(g.sim.answerOffer(offer.id, true).ok).toBe(true); expect(g.state.loans).toHaveLength(1); expect(g.state.loans[0].remaining).toBe(t.amount); expect(g.state.funds).toBeGreaterThan(900); });
  it('is paid back in full', () => { g.sim.answerOffer(offer.id, true); g.sim.proj.income = { taxR: 9000 }; g.sim.proj.expense = {}; for (let k = 0; k < 372 && g.state.loans.length; k++) closeMonth(g.sim); expect(g.state.loans.reduce((a, l) => a + l.remaining, 0)).toBeLessThan(60); });
  it('is not offered twice in fifteen years', () => { g.sim.answerOffer(offer.id, true); g.state.funds = -900; g.state.monthsInRed = 0; g.state.commissioner = false; red(g, SOON); expect(g.state.offers.some(o => o.kind === 'rescue')).toBe(false); g.state.totalDays += 5401; g.state.monthsInRed = 0; g.state.commissioner = false; red(g, SOON); expect(g.state.offers.some(o => o.kind === 'rescue')).toBe(true); });
  it('leaves room for the other proposals and never comes by lot', () => { for (let k = 0; k < 120; k++) { g.state.totalDays += 30; offersMonth(g.sim); } expect(g.events('offer').filter(o => o.kind === 'rescue')).toHaveLength(1); });
});

describe('the last centuries', () => {
  let g, kinds; const LATE = ['eyes', 'nightshift', 'shore', 'elders', 'memory'];
  const run = (year, months) => { g = new StubGame({ year }); g.state.population = 9000; g.sim.coastShare = .2; for (let k = 0; k < 8; k++) g.addBuilding('RL_1', 20 + k, 20).people = 8; kinds = new Set(); for (let k = 0; k < months; k++) { g.state.totalDays += 30; offersMonth(g.sim); for (const o of [...g.state.offers]) { kinds.add(o.kind); const r = g.sim.answerOffer(o.id, k % 2 === 0); if (!r.ok) g.sim.answerOffer(o.id, false); } } };
  it('ask for things nobody asked before', () => { run(2100, 720); expect([...kinds]).toEqual(expect.arrayContaining(LATE)); });
  it('do not ask for them ahead of time', () => { run(1990, 360); for (const k of LATE) expect(kinds.has(k), k).toBe(false); });
  describe('when the till is full', () => {
    let kinds2; beforeEach(() => { g = new StubGame({ year: 2060 }); g.state.population = 9000; g.sim.lastIncome = 10000; g.state.neighbors[1].links.trade = { road: true }; g.state.funds = 60000; kinds2 = () => { const out = new Set(); for (let k = 0; k < 240; k++) { g.state.totalDays += 30; offersMonth(g.sim); for (const o of [...g.state.offers]) { out.add(o.kind); g.sim.answerOffer(o.id, false); } } return out; }; });
    it('people and neighbours ask what it is for', () => { const k = kinds2(); expect(k.has('rebate')).toBe(true); expect(k.has('gulf')).toBe(true); });
    it('and nobody does when it is not', () => { g.state.funds = 9000; const k = kinds2(); expect(k.has('rebate')).toBe(false); expect(k.has('gulf')).toBe(false); });
    it('helping a neighbour makes it grow', () => { const nb = g.state.neighbors[1], p = nb.population, o = pushOffer(g.sim, 'gulf', { title: 't', text: 't', data: { side: 1, cost: 2500 } }); expect(g.sim.answerOffer(o.id, true).ok).toBe(true); expect(nb.population).toBeGreaterThan(p * 1.08); expect(g.state.funds).toBe(57500); });
  });
  it('makes each late choice cost something either way', () => { run(2100, 1); const s = g.sim, o = pushOffer(s, 'eyes', { title: 't', text: 't', data: { gain: 500 } }), w = s.goodwill; s.answerOffer(o.id, true); expect(s.goodwill).toBeLessThan(w); const p = pushOffer(s, 'shore', { title: 't', text: 't', data: { cost: 1e9 } }); expect(s.answerOffer(p.id, true).ok).toBe(false); expect(s.answerOffer(p.id, false).ok).toBe(true); });
});

describe('a mood that falls is said on the map', () => {
  let g, app; beforeEach(() => {
    g = new StubGame({ year: 1990 }); g.state.population = 3000; g.state.speed = 1; g.state.totalDays = 400; g.state.history.approval = [68, 66, 63, 58, 53]; g.state.approval = 50; g.state.poll = { issues: [{ id: 'taxes', label: 'Tasse troppo alte', share: 60 }, { id: 'jobs', label: 'Disoccupazione', share: 20 }], trend: -2 };
    app = { hud: {}, on() {}, tutorial: {}, windows: { define() {}, defs: new Map() }, game: { canUndo: () => 0 } };
  });
  it('names what people complain about, and what helps', () => { const m = unrest(g); expect(m.title).toBe('Consenso in calo: tasse troppo alte'); expect(m.text).toMatch(/Era al 68%, ora è al 50%/); expect(m.text).toMatch(/disoccupazione/); expect(m.act.panel).toBe('taxes'); });
  it('keeps quiet while the mood holds', () => { g.state.approval = 66; expect(unrest(g)).toBe(null); g.state.approval = 50; g.state.history.approval = [51, 50, 52, 50, 50]; expect(unrest(g)).toBe(null); g.state.approval = 30; expect(unrest(g).title).toMatch(/^Città scontenta|^Consenso in calo/); g.state.population = 100; expect(unrest(g)).toBe(null); });
  it('is listed in the diagnosis of the town', () => { expect(whyCity(g).items.find(q => q.id === 'mood').title).toMatch(/tasse troppo alte/); });
});

describe('small things of the contemporary city', () => {
  let g, rows; const row = id => g.sim.modern.report().find(q => q.id === id);
  beforeAll(() => { g = town(2035, { build: ['m_exchange', 'm_datacenter'] }); g.runDays(31); rows = g.sim.modern.report(); }, 60000);
  let parcels, carbon, risk, ebus, buses, ebuses, ev; beforeEach(() => { const st = g.state.modern, S = g.sim.modern.S; if (parcels) { Object.assign(st, { parcels, carbon, ebusShare: ebus }); st.digital.attackRisk = risk; S.buses = buses; S.ebuses = ebuses; } parcels = st.parcels; carbon = st.carbon; ebus = st.ebusShare; risk = st.digital.attackRisk; ({ buses, ebuses } = S); });
  it('counts one van as one', () => { g.state.modern.parcels = { ...parcels, vans: 1 }; expect(row('parcels').text).toMatch(/^1 furgone in giro/); g.state.modern.parcels = { ...parcels, vans: 4 }; expect(row('parcels').text).toMatch(/^4 furgoni in giro/); });
  it('hides a risk of nothing', () => { g.state.modern.digital.attackRisk = 0; expect(row('data').text).not.toMatch(/intrusioni/); expect(row('data').text.length).toBeGreaterThan(5); g.state.modern.digital.attackRisk = 0.01; expect(row('data').text).toMatch(/Rischio di intrusioni: 12% l'anno/); });
  it.each([[2, 0, 0, /restano a gasolio/], [2, 0, .4, /si cambiano da soli/], [2, 1, .33, /da 2 rimesse a gasolio/], [1, 1, .5, /da una rimessa a gasolio/], [0, 1, 1, /tolgono fumo/], [0, 0, 0, /non c'è ancora una rimessa/]])('tells the buses as they are (%i, %i, %f)', (b, e, share, re) => { Object.assign(g.sim.modern.S, { buses: b, ebuses: e }); g.state.modern.ebusShare = share; expect(row('buses').text).toMatch(re); });
  it.each([['cars', /bonus_spina|m_charge|aria_quieta|m_ebus/], ['heating', /addio_caldaie|m_heat/], ['waste', /g_recycle/]])('starts the carbon cures from what weighs most (%s)', (part, re) => { g.state.modern.carbon = { ...carbon, met: false, parts: { power: 10, cars: 10, heating: 10, works: 10, waste: 10, [part]: 900 } }; const [first] = deeds(g, row('carbon'), 1); expect(first.law || first.tool).toMatch(re); });
  it('speaks of pupils when it speaks of schools', () => { const s = g.state, S = g.sim.services, keep = S.schoolRatio, cap = S.schoolCap; Object.assign(S, { schoolRatio: .5, schoolCap: s.population / 2 }); const t = councilReport(g).find(a => a.id === 'cura').tips.map(q => q.text).find(q => /ragazzi/.test(q)); Object.assign(S, { schoolRatio: keep, schoolCap: cap }); const [a, b] = t.match(/[\d.]+/g).map(v => +v.replaceAll('.', '')); expect(b).toBeLessThan(s.population * .4); expect(Math.abs(a - b / 2)).toBeLessThanOrEqual(1); });
  it('has no holes in any row', () => { for (const r of rows) expect(`${r.value} ${r.text}`).not.toMatch(/undefined|NaN|null/); });
});

describe('the day of a person', () => {
  let people; beforeAll(() => { const g = town(2032, { build: ['m_exchange', 'm_datacenter'] }), D = g.sim.modern.detail; people = []; for (const days of [1, 4]) { g.runDays(days); for (const b of g.world.buildings.values()) if (b.type[0] === 'R' && b.people) for (const f of D.families(b)) for (const p of f.people) { const a = D.person(b, p); people.push({ a, stops: D.day(b, p, a).stops, work: a.role === 'lavora' ? D.workplace(b, p, a) : null }); } } }, 60000);
  it('has a breakfast shorter than an hour', () => { for (const { stops, a } of people) for (const q of stops) if (q.label === 'Colazione') expect(q.to - q.from, `${a.job} ${stops.map(s => s.time + s.label)}`).toBeLessThanOrEqual(56); });
  it('runs forwards and fills the day', () => { for (const { stops } of people) { expect(stops[0].from).toBe(0); expect(stops.at(-1).to).toBe(1440); for (let k = 1; k < stops.length; k++) expect(stops[k].from).toBe(stops[k - 1].to); } });
  it.each([[/^(contabile|impiegat[ao]|avvocat[ao]|dattilograf[ao])$/, /^CH_/], [/^maestr[ao]$/, /^(s_school|gw_)/], [/^ricercat/, /^(s_college|gw_)/], [/^agente di polizia$/, /^s_(police|prison)/], [/^bibliotecari/, /^(s_library|hw_voci)/], [/^(infermier|medic)/, /^(s_hospital|s_clinic|gw_|hw_)/]])('puts %s where the trade is', (job, place) => { const L = people.filter(q => q.work && job.test(q.a.job)); expect(L.length).toBeGreaterThan(0); for (const q of L) expect(q.work.type, q.a.job).toMatch(place); });
});

describe('searches over the streets', () => {
  let g, T, cost; beforeEach(() => { g = smallTown({ year: 1990 }); g.months(14); T = g.sim.traffic; T.carCost = 10;
    // the same rules written out plainly: a slow search to compare with
    cost = (from, car) => { const { n, N, mask } = T, W = 0, R = 1, D = new Map([[from, 0]]), open = [from], w = g.world; if (car) { D.set(N + from, 35); open.push(N + from); }
      while (open.length) { open.sort((a, b) => D.get(b) - D.get(a)); const at = open.pop(), m = at >= N ? R : W, t = at - m * N, c = D.get(at), x = t % n; if (c > 1023) continue;
        const go = (to, k) => { if (c + k < (D.get(to) ?? 1e9)) { D.set(to, c + k); if (!open.includes(to)) open.push(to); } };
        if (m === R) go(t, 15); const j = w.traffic[t] / 255, step = m === R ? T.carCost * (1 + 2.6 * j * j) | 0 : 30;
        for (const [d, ok] of [[-1, x > 0], [1, x < n - 1], [-n, t >= n], [n, t < N - n]]) if (ok && mask[t + d] & (1 << (m === R ? 1 : 0))) go(at + d, step); }
      return D; }; });
  it('reaches the cheapest place of work', () => {
    const homes = [...g.world.buildings.values()].filter(b => /^R/.test(b.type)).map(b => T.accessOf(b)).filter(a => a >= 0).slice(0, 6); expect(homes.length).toBeGreaterThan(2);
    for (const a of homes) { const D = cost(a, true); let best = 1e9; for (let t = 0; t < T.N; t++) if (T.jobs[t] > 0 && T.left[t] > 0 && D.has(t)) best = Math.min(best, D.get(t)); const r = T.search(a, true, 0); if (best <= 1023) { expect(r.end).toBeGreaterThanOrEqual(0); expect(r.ext >= 0 || r.cost <= best).toBe(true); } }
  });
});

describe('a smooth clock', () => {
  let g, asked, frame; beforeEach(() => { g = town(2010); g.refreshUtilities(); g.state.speed = 2; g.dayCost = 12; asked = []; const step = g.sim.step.bind(g.sim); g.sim.step = ms => { asked.push(ms); return step(ms); }; frame = 16; });
  it.each([16, 50, 100])('shares out the work of a day among frames of %i ms', ms => { g.acc = DAY_MS; g.update(ms, 6); expect(asked[0]).toBeLessThanOrEqual(Math.max(1, 1.25 * 12 * ms * SPEEDS[2] / DAY_MS * (1 + ms * SPEEDS[2] / DAY_MS)) + .01); expect(asked[0]).toBeLessThanOrEqual(6); });
  it('spends everything it may when it is two days behind', () => { g.acc = DAY_MS * 3; g.update(frame, 6); expect(asked[0]).toBeGreaterThan(5.9 - 3); });
});

describe('a mayor in debt', () => {
  let g, start; beforeAll(() => { const t = town(1990); start = JSON.stringify(t.save()); }, 60000);
  beforeEach(() => { g = Game.load(JSON.parse(start)); g.state.sandbox = false; g.state.funds = -2500; for (const k of ['R', 'C', 'I']) g.setTax(k, 4); });
  it('who does nothing hears it at once, half way and when the commissioner comes', () => { const said = []; g.on('toast', t => said.push(t.text)); for (let k = 0; k < SOON + 1; k++) g.runDays(30); for (const re of [/da questo mese/, /da 6 mesi/, /^Arriva il commissario.*piano della regione/]) expect(said.filter(t => re.test(t)), String(re)).toHaveLength(1); }, 60000);
  it('who accepts the plan and governs comes back', () => { const m = new Mayor(g); for (let k = 0; k < 72; k++) { m.month(); g.runDays(30); } expect(g.state.over).toBeFalsy(); expect(g.state.funds).toBeGreaterThan(0); expect(g.state.commissioner).toBe(false); }, 60000);
});

describe('a quarter on the water', () => {
  let g, b; beforeEach(() => { // a street on the shore, a floating quarter two tiles off, works at the end of the street
    g = new StubGame({ year: 2060 }); const w = g.world, n = w.size; for (let y = 13; y < 40; y++) for (let x = 0; x < n; x++) w.water[y * n + x] = 1; g.road(4, 11, 40, 11);
    b = g.addBuilding('gw_deriva_4b', 10, 14); b.people = 900; for (let k = 0; k < 6; k++) g.addBuilding('IH_1', 24 + k * 2, 9); for (const q of g.world.buildings.values()) q.powered = true; g.sim.findLinks(); });
  const month = () => { const T = g.sim.traffic; g.sim.drain(T.begin()); for (let d = 0; d < 26; d++) g.sim.drain(T.daily()); g.sim.drain(T.commit()); };
  it('sends its people to work over the gangway', () => { month(); expect(g.sim.hasRoad(b)).toBe(true); expect((g.sim.traffic.accessOf(b) / g.world.size) | 0).toBe(11); expect(b.commute).toBeGreaterThan(.3); expect(whyCity(g).items.some(q => q.id === 'apart')).toBe(false); });
  it('says it when the street is gone', () => { for (let x = 0; x < 40; x++) g.world.net[11 * g.world.size + x] = 0; month(); expect(g.sim.hasRoad(b)).toBe(false); expect(b.commute).toBe(0); const q = whyCity(g).items.find(i => i.id === 'apart'); expect(q.state).toBe('bad'); expect(q.at).toEqual({ x: 10, y: 14 }); });
  it('does not count a bridge overhead as a street', () => { const w = g.world, n = w.size; for (let x = 0; x < n; x++) w.net[11 * n + x] = 0; for (let y = 12; y < 40; y++) w.net[y * n + 17] = NET.ROAD | NET.BRIDGE; month(); expect(g.sim.hasRoad(b)).toBe(false); });
});

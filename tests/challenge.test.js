import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { Game } from '../src/core/game.js';
import { CityApi } from '../src/api/index.js';
import { barred } from '../src/core/life/index.js';
import { VERSION, RULES, begun, challengeOf, codeOf, goalText, parts, readCode, running, shareText } from '../src/core/life/challenge.js';
import { PROBLEMS, wayOf } from '../src/core/life/challenge-month.js';
import { told, view } from '../src/core/life/challenge-view.js';

const months = (from, n) => Array.from({ length: n }, (_, k) => { const t = +from.slice(0, 4) * 12 + +from.slice(5) - 1 + k; return `${Math.floor(t / 12)}-${String(t % 12 + 1).padStart(2, '0')}`; });
const monthWith = problem => months('2027-01', 40).find(m => challengeOf(m).problem === problem);
const city = problem => { const g = Game.create({ challenge: monthWith(problem) }); g.state.settings.autoBudget = true; return g; };
const print = g => JSON.stringify(g.save());

describe('what a month asks', () => {
  const four = months('2026-12', 48).map(challengeOf);
  it('is the same every time it is asked, and nobody can change it', () => { const a = JSON.stringify(challengeOf('2027-05')); for (const m of months('2030-01', 250)) challengeOf(m); expect(JSON.stringify(challengeOf('2027-05'))).toBe(a); expect(Object.isFrozen(challengeOf('2027-05').goal)).toBe(true); });
  it('never the same trouble twice in a row, and every kind has its turn', () => { four.forEach((d, k) => { if (k) expect(d.problem).not.toBe(four[k - 1].problem); }); expect(new Set(four.map(d => d.problem)).size).toBe(Object.keys(PROBLEMS).length); expect(Object.keys(PROBLEMS).length).toBeGreaterThanOrEqual(8); });
  it('another map each time, within the limits of the contract', () => { expect(new Set(four.map(d => d.options.seed)).size).toBe(48); for (const d of four) { expect(d.term).toBeGreaterThanOrEqual(2880); expect(d.term).toBeLessThanOrEqual(5400); expect(['small', 'medium']).toContain(d.options.size); expect(d.version).toBe(VERSION); expect(told(d.month).goal).toBe(goalText(d)); } });
  it.each([undefined, null, 5, {}, '2027-13', '2027-1', '1999-01', '2100-01', '2027-01 ', '__proto__'])('there is no month %j', m => { expect(challengeOf(m)).toBeNull(); });
  it('all 48 can be opened, and nobody finds the goal already met', () => { for (const { month } of four) { const g = Game.create({ challenge: month }), v = view(g); expect(v.goal.reached && !(v.goal.need > g.state.population)).toBe(false); expect(g.state.sandbox).toBe(false); expect(g.state.politics).toBeUndefined(); } }, 240000);
});

describe('the city of a month', () => {
  let g; beforeEach(() => { g = city('flood'); });
  it('two machines have the same city, also after a year', () => { const h = city('flood'); expect(print(h)).toBe(print(g)); g.runDays(360); h.runDays(360); expect(print(h)).toBe(print(g)); }, 60000);
  it('nothing of what is asked beside the month counts', () => { const h = Game.create({ challenge: g.state.challenge.month, sandbox: true, seed: 'altro', size: 'large', year: 2200, difficulty: 'easy', politics: true }); expect([h.state.sandbox, h.state.seed, h.state.year, h.state.difficulty, h.state.politics]).toEqual([false, g.state.seed, g.state.year, g.state.difficulty, undefined]); });
  it('the clock starts with the first day', () => { expect(running(g.state)).toBe(false); g.runDays(1); expect(running(g.state)).toBe(true); });
  it('no door around the rules', () => { for (const [c, i] of [['trigger_disaster', { type: 'fire' }], ['set_option', { option: 'disasters', value: false }], ['land', {}], ['set_politics', { on: true }], ['region_offer', {}]]) expect(barred(g, c, i)).toMatch(/sfida/i); for (const [c, i] of [['set_option', { option: 'autoBudget', value: true }], ['take_loan', { amount: 1000 }], ['undo', {}]]) expect(barred(g, c, i)).toBeNull(); });
  it('the API says no with the reason', async () => { const r = await new CityApi(g).call('trigger_disaster', { type: 'fire' }); expect(r.ok).toBe(false); expect(r.error.message).toMatch(/sfida/); });
  it('a save of any day leads to the same score', () => { const end = c => { c.runDays(400); return JSON.stringify(c.state.challenge); }; g.runDays(75); const saves = [Game.load(JSON.parse(print(g)))]; g.runDays(17); const later = Game.load(JSON.parse(print(g))); saves[0].runDays(17); const a = end(g); expect(end(later)).toBe(a); expect(end(saves[0])).toBe(a); }, 60000);
  it('a save cannot say that the goal is another one', () => { const s = JSON.parse(print(g)); Object.assign(s.state.challenge, { goal: { metric: 'population', op: '>=', value: 1 }, term: 7200, problem: 'niente' }); s.state.challenge.marks = { from: -100, need: 0, n: 3, approval: 1e9, w0: 5 }; const c = Game.load(s).state.challenge; expect(c).toMatchObject({ goal: g.state.challenge.goal, term: g.state.challenge.term, problem: 'flood', marks: { from: 0, need: g.state.challenge.marks.need, approval: 3, w0: 1 } }); });
  it('a save of a month that does not exist is an ordinary city', () => { const s = JSON.parse(print(g)); s.state.challenge.month = '2099-12'; s.state.challenge.version = VERSION; expect(Game.load(s).state.challenge.month).toBe('2099-12'); s.state.challenge.month = '1999-12'; expect(Game.load(s).state.challenge).toBeUndefined(); });
});

describe('the end', () => {
  let g, c; const easy = () => { Object.assign(g.state.challenge, { version: VERSION - 1, goal: { metric: 'population', op: '>=', value: 1 } }); g.state.challenge.marks.need = 0; }; // a goal of an older version, that the town already has
  beforeEach(() => { g = city('flood'); c = g.state.challenge; });
  it('at the end of the term it is over, with its score, and does not move any more', () => { g.state.totalDays = c.term - 20; g.runDays(31); c = g.state.challenge; expect(c.done).toMatchObject({ won: false, score: c.score }); const was = JSON.stringify(c), news = g.state.news.filter(n => /sfida/i.test(n.headline)).length; expect(news).toBe(1); g.runDays(120); expect(JSON.stringify(g.state.challenge)).toBe(was); });
  it('the goal has to hold for six months in a row, then it is won', () => { easy(); g.runDays(30 * 5 + 1); expect(g.state.challenge).toMatchObject({ marks: { held: 5 } }); expect(g.state.challenge.done).toBeUndefined(); g.runDays(30); c = g.state.challenge; expect(c.done).toMatchObject({ won: true }); expect(c.score).toBeGreaterThan(1000); g.runDays(60); expect(g.state.challenge.done).toEqual(c.done); });
  it('one month without it, and the count starts again', () => { easy(); g.runDays(91); g.state.challenge.goal.value = 1e6; g.runDays(30); expect(g.state.challenge.marks.held).toBe(0); });
  it('a mandate that is over ends the challenge too', () => { g.runDays(29); g.state.funds = -9e6; for (let k = 0; k < 60 && !g.state.over; k++) g.runDays(30); expect(g.state.over).toBe(true); expect(g.state.challenge.done).toMatchObject({ won: false }); }, 60000);
});

describe('the score', () => {
  const slot = (more = {}) => ({ ...begun(challengeOf('2027-01')), ...more }), full = { n: 12, held: 0, approval: 12, solvency: 12, services: 12, ...Object.fromEntries(Array.from({ length: 12 }, (_, k) => [`w${k}`, 1])) };
  it('is the sum of its parts, in whole points', () => { const p = parts(slot({ marks: { ...full, w0: 0.4 } })); expect(p.way + p.time + p.approval + p.solvency + p.services).toBe(p.score); expect(p).toMatchObject({ way: 950, time: 0, approval: 120, solvency: 90, services: 90 }); });
  it('a rush of the last month is worth a twelfth', () => { expect(parts(slot({ marks: { n: 60, w3: 1 } })).way).toBe(83); });
  it('who wins is always ahead of who does not', () => { expect(parts(slot({ marks: { n: 12 } }), { won: true, day: 99999 }).score).toBe(1000); expect(parts(slot({ marks: { ...full, w0: 0 } })).way).toBeLessThan(1000); });
  it('time counts for who wins', () => { const s = slot(); expect(parts(s, { won: true, day: s.term - 720 }).time).toBe(80); expect(parts(s, { won: false, day: 0 }).time).toBe(0); });
  it('the way goes from where everybody starts', () => { const d = { from: 50, goal: { value: 10 } }; expect([wayOf(50, d), wayOf(30, d), wayOf(10, d), wayOf(0, d), wayOf(90, d)]).toEqual([0, 0.5, 1, 1, 0]); expect(RULES.hold).toBe(6); });
});

describe('five ways to cheat', () => {
  // the honest mayor only looks after the town; every cheat starts from the same day of the same town
  let base, honest; const from = () => Game.load(JSON.parse(base)), end = (g, months) => { for (let k = 0; k < months; k++) g.runDays(30); return g.state.challenge; };
  beforeAll(() => { const g = city('crime'); for (let k = 0; k < 20; k++) g.runDays(30); base = print(g); honest = end(from(), 14).score; }, 120000);
  it('a loan at the end does not help', () => { const g = from(); end(g, 12); const r = g.takeLoan(5000); expect(r?.ok ?? !!r).toBeTruthy(); expect(end(g, 2).score).toBeLessThanOrEqual(honest + 2); }, 60000);
  it('selling everything does not help', () => { const g = from(); for (const b of [...g.world.buildings.values()]) if (/^(s_|p_)/.test(b.type)) g.exec({ tool: 'bulldoze', x0: b.x, y0: b.y }); expect(end(g, 14).score).toBeLessThanOrEqual(honest); }, 60000);
  it('a town without people has no crime, and no merit', () => { const g = from(); for (const b of [...g.world.buildings.values()]) if (b.people > 0) g.exec({ tool: 'bulldoze', x0: b.x, y0: b.y, x1: b.x + b.w - 1, y1: b.y + b.h - 1 }); const c = end(g, 14); expect(c.done).toBeUndefined(); expect(c.score).toBeLessThan(honest); }, 60000);
  it('stopping all funds does not help', () => { const g = from(); for (const k in g.state.funding) g.setFunding(k, 0); expect(end(g, 14).score).toBeLessThan(honest); }, 60000);
  it('nobody votes, and nothing is bound', async () => { const g = from(); const r = await new CityApi(g).call('set_politics', { on: true }); expect(r.ok).toBe(false); expect(g.state.politics).toBeUndefined(); });
});

describe('the code to take away', () => {
  const r = { month: '2027-01', version: VERSION, score: 1437, won: true, days: 1980, who: 'mixed', model: 'Modello d’esempio 2', attempt: 3, late: true };
  it('goes and comes back', () => { expect(readCode(codeOf(r))).toEqual(r); const plain = { ...r, model: undefined, late: undefined, who: 'people', won: false }; expect(readCode(codeOf(plain))).toEqual({ month: '2027-01', version: VERSION, score: 1437, won: false, days: 1980, who: 'people', attempt: 3 }); });
  it('is found inside a message, in small letters too', () => { expect(readCode(shareText(r))).toEqual(r); expect(shareText(r).length).toBeLessThanOrEqual(400); expect(readCode(`ecco: ${codeOf(r).toLowerCase()} !`)).toEqual(r); });
  it('one wrong letter is seen', () => { const c = codeOf(r); for (let k = 4; k < c.length; k++) { const t = c.slice(0, k) + (c[k] === '7' ? '8' : '7') + c.slice(k + 1); expect(readCode(t)).toBeNull(); } });
  it.each([null, 5, '', 'PG1-', 'PG1-202701-1-1-V-1-P-1-0-00000000', 'x'.repeat(1e6), {}, '<img src=x onerror=1>'])('%s is no code', t => { expect(readCode(t)).toBeNull(); });
  it.each([{ score: -1 }, { score: 1.5 }, { score: NaN }, { month: '2027-13' }, { who: 'nessuno' }, { days: 1e9 }, { attempt: 'x' }])('no code for %j', q => { expect(codeOf({ ...r, ...q })).toBeNull(); });
  it('the name of a model cannot bring in other signs', () => { const t = readCode(codeOf({ ...r, model: 'a\u202e<b>\u0000\n' })); expect(t.model).toBe('a<b>'); });
});

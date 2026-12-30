// Whole histories with "Le persone ai margini" and "Legalità" on, or off: what an attentive mayor gets for his care, and what happens to one who never looks.
// usage: node scripts/gente_run.mjs [--to 60] [--systems margins,legality|none] [--style cura|ignora] [--every 10] [--json] small:1908:7 ...
//   --same 10: ten years by the automatic mayor, then the same town three times for --to years, with nobody building but what the care asks: without the systems, ignored, cared for.
//   --with times,wear,country,vocation: these are on in all three, also in the one «without», so that only the care of G and H differs. Nobody looks after them: their questions go by the default.
//   --nudge 7: a few florins more at the start. The same town, another history: how much of a difference is chance.
//   --tidy: the attentive mayor spends nothing on care while rubbish lies in the streets and the till is thin. --again: a landfill that did not fit is tried again after a year, not after eight (a rule of scripts/mayor.mjs). --apart: care builds on blocks of its own and not on those the automatic mayor opened for his hospital. See docs/vita/G-margini.md, 13.
//   cura: answers the questions with sense, builds what is missing when it can pay for it. ignora: never opens the window, every question goes by its default.
import { Game } from '../src/core/game.js';
import { BUILDINGS } from '../src/core/catalog.js';
import * as desk from '../src/core/life/desk.js';
import { Mayor } from './mayor.mjs';

const A = process.argv.slice(2), opt = (k, d) => { const i = A.indexOf('--' + k); if (i < 0) return d; const v = A[i + 1]; A.splice(i, 2); return v; }, flag = k => { const i = A.indexOf('--' + k); if (i >= 0) A.splice(i, 1); return i >= 0; };
const YEARS = +opt('to', 60), SYS = opt('systems', 'margins,legality').split(',').filter(k => k !== 'none'), STYLE = opt('style', 'cura'), EVERY = +opt('every', 10), SAME = +opt('same', 0), WITH = opt('with', '').split(',').filter(Boolean), NUDGE = +opt('nudge', 0), JSONL = flag('json'), PLAIN = flag('plain'), TIDY = flag('tidy'), AGAIN = flag('again'), APART = flag('apart');

/** What an attentive mayor answers: the first that he may, and can pay with something left. */
const CHOICES = { evictions: ['plan', 'pay'], dear: ['pact'], emptying: ['mend', 'green'], cemetery: ['wider', 'away'], winter: ['always', 'once'], flaw: ['fix'], houses: ['allow', 'down'], blackmail: ['shield', 'patrol'], favour: ['tell', 'no'] };
function care(g, m, T) {
  const s = g.state, M = s.margins, L = s.legality, spare = () => m.cash - 900, c = desk.card(g);
  if (c) for (const k of CHOICES[c.kind] || []) { const q = c.choices.find(o => o.id === k); if (q?.allowed && (q.price || 0) < Math.max(0, spare() * .4 + (q.price ? 0 : 1))) { if (g.sim && desk.answer(g, c.id, k).ok) { T.answers[k] = (T.answers[k] || 0) + 1; break; } } }
  if (L) { const rich = s.budget.current && sum(s.budget.current.income) - sum(s.budget.current.expense) > s.population * .03; L.controls = rich ? 'fitti' : 'normali'; L.safe = rich; L.books = rich; }
  if (!M || s.population < 1500 || s.month % 3) return; if (s.approval > 0) M.aid = spare() > 3000 && (M.street || 0) > s.population / 1000 ? 'largo' : 'normale'; // more help while the window says it in red
  const n = id => m.count(id), can = id => s.year >= (BUILDINGS[id].year || 0) && spare() > BUILDINGS[id].cost * 2 && net(s) > BUILDINGS[id].upkeep * 4, want = [];
  if (n('s_nursery') * 3600 < s.population * .9) want.push('s_nursery'); if (n('s_elders') * 12000 < s.population * .8) want.push('s_elders'); if ((M.sum?.homes?.asked || 0) > 60 && (M.sum?.share || 0) < .12 && !(M.sum?.homes?.free > 40)) want.push(s.population > 8000 ? 'h_block' : 'h_court');
  if ((M.sum?.left ?? 99) < 5) want.push('s_cemetery'); if ((M.street || 0) > 40 && n('s_hostel') * 80 < M.street * .8) want.push('s_hostel'); if ((M.street || 0) > 25 && n('s_desk') * 150 < M.street) want.push('s_desk'); if (s.population > 9000 && !n('c_hall')) want.push('c_hall'); if (s.population > 9000 && !n('c_law')) want.push('c_law');
  if (n('c_meeting') * 9000 < s.population) want.push('c_meeting'); if (n('c_market') * 14000 < s.population) want.push('c_market');
  for (const id of want) if (BUILDINGS[id] && can(id) && place(m, id)) { T.built[id] = (T.built[id] || 0) + 1; break; }
}
const sum = o => Object.values(o || {}).reduce((a, b) => a + b, 0), net = s => (s.budget.current ? sum(s.budget.current.income) - sum(s.budget.current.expense) : 0);
/** Blocks of its own, which the automatic mayor does not see: he keeps those he opened for his hospital and his schools. */
function apart(m, id) { const L = m.kept ??= []; for (const c of L) if (m.fits(id, c) && m.put(id, c)) return true; const c = BUILDINGS[id].w > 3 ? plot(m) : m.open('S'); if (!c) return false; c.slots = null; L.push(c); return !!m.put(id, c); }
function place(m, id) { if (APART) return apart(m, id); let cs = m.town.filter(c => c.slots); for (const c of cs.sort((a, b) => m.dist(a) - m.dist(b))) if (m.fits(id, c) && m.put(id, c)) return true; const c = BUILDINGS[id].w > 3 ? plot(m) : m.open('S'); return !!c && !!m.put(id, c); }
/** A whole block with nothing across it: the wires of the automatic mayor leave no room for a cemetery. */
function plot(m) { const c = m.frontier().sort((a, b) => a.relief - b.relief || m.dist(a) - m.dist(b))[0]; if (!c) return null; c.kind = 'S'; c.slots = true; m.town.push(c); m.streets(c); return c; }

if (SAME) {
  for (const name of A.length ? A : ['small:1908:7']) {
    const [size, start, seed, difficulty = 'normal'] = name.split(':'), g0 = Game.create({ seed: +seed, size, difficulty, terrain: {}, year: +start }), m0 = new Mayor(g0, {}); for (let k = 0; k < SAME * 12; k++) { m0.month(); g0.runDays(30); } g0.state.settings.disasters = false; g0.state.funds += NUDGE; const text = JSON.stringify(g0.save());
    for (const style of ['none', 'ignora', 'cura']) {
      const g = Game.load(JSON.parse(text)), s = g.state, m = new Mayor(g, {}), T = { answers: {}, built: {} }, F0 = s.funds, P0 = s.population; const on = [...WITH, ...(style === 'none' ? [] : ['margins', 'legality'])]; if (on.length) desk.founded(g, on); let app = 0, end = 0, net12 = 0; const N = YEARS * 12;
      for (let k = 0; k < N; k++) { if (style === 'cura') care(g, m, T); g.runDays(30); app += s.approval; if (k >= N - 24) { end += s.approval; net12 += net(s); } }
      console.log(JSON.stringify({ name, style, years: YEARS, people: [P0, s.population], funds: [Math.round(F0), Math.round(s.funds)], approval: +(app / N).toFixed(1), last2: +(end / 24).toFixed(1), net: Math.round(net12 / 24), nursery: s.margins?.sum?.nursery, street: s.margins && Math.round(s.margins.street), grip: s.legality?.sum?.grip, houses: s.legality?.sum?.houses, k: s.legality?.sum?.k, built: T.built, answers: T.answers }));
    }
  }
  process.exit(0);
}
for (const name of A.length ? A : ['small:1908:7']) {
  const [size, start, seed, difficulty = 'normal'] = name.split(':'), era = /^\d+$/.test(start) ? null : start, g = Game.create({ seed: +seed, size, difficulty, terrain: {}, ...(era ? { era, settle: true } : { year: +start }), systems: SYS }), s = g.state, m = new Mayor(g, {}), from = s.year; s.funds += NUDGE;
  const T = { answers: {}, built: {}, cards: {}, news: {}, app: 0, mon: 0, red: 0, dirty: 0, inc: 0, exp: 0 }; g.on?.('matter', e => { if (e.op === 'open') T.cards[e.kind === 'private' ? 'favour' : e.kind] = (T.cards[e.kind === 'private' ? 'favour' : e.kind] || 0) + 1; }); g.on?.('news', e => { const k = e?.type ?? e?.item?.type; if (/^(margins|legality)/.test(k || '')) T.news[k] = (T.news[k] || 0) + 1; }); let mark = from + EVERY, P = null;
  while (s.year < from + YEARS && !s.over) {
    if (AGAIN && m.vain?.g_landfill < s.year) delete m.vain.g_landfill; m.month(); if (STYLE === 'cura' && !(TIDY && s.waste.uncollected > s.waste.produced * .05 && s.funds < 3000)) care(g, m, T); g.runDays(30); T.mon++; T.app += s.approval; if (s.funds < 0) T.red++; if (g.sim.wasteRatio > .1) T.dirty++; if (s.month === 0) { T.inc += sum(s.budget.current?.income); T.exp += sum(s.budget.current?.expense); }
    if (s.year >= mark) { mark += EVERY; if (!JSONL) { const M = s.margins, L = s.legality; console.log(`${name} ${STYLE} ${s.year} pop ${s.population} ƒ${Math.round(s.funds)} gr ${Math.round(s.approval)} netto ${Math.round(net(s))} | street ${M?.street ?? '-'} out ${M?.sum?.out ?? '-'} strain ${M?.sum?.strain ?? '-'} own ${M?.sum?.own ?? '-'} asked ${M?.sum?.homes?.asked ?? '-'} nur ${M?.sum?.nursery ?? '-'} eld ${M?.sum?.elders ?? '-'} left ${M?.sum?.left ?? '-'} | k ${L?.sum?.k ?? '-'} grip ${L?.sum?.grip ?? '-'} max ${Math.max(0, ...Object.values(L?.grip || {}))} houses ${L?.sum?.houses ?? '-'}/${L?.sum?.slopes ?? '-'} works ${L?.works?.length ?? 0} known ${L?.known?.length ?? 0} tr ${L?.traces?.length ?? 0}`); } }
  }
  const cards = Object.values(T.cards).reduce((a, b) => a + b, 0), out = { name, style: STYLE, systems: SYS.join('+') || 'none', years: s.year - from, people: s.population, funds: Math.round(s.funds), approval: +(T.app / T.mon).toFixed(1), end: Math.round(s.approval), red: T.red, dirty: T.dirty, income: Math.round(T.inc), cards: +(cards / (s.year - from)).toFixed(2), kinds: T.cards, answers: T.answers, built: T.built, news: T.news, over: s.over || undefined, ms: +(g.sim.stats?.month || 0) };
  console.log(JSON.stringify(out));
}

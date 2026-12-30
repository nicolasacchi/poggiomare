// Is the challenge of a month possible, and is it one? It opens the months from a given one, leaves each to itself, and gives each to a mayor that plays by the rules; it fails when a goal is met by doing nothing or by nobody.
// usage: node scripts/challenge_months.mjs [first month = this one] [how many = 24] [--jobs 3] [--only debts,flood] [--full]
import { fork } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { Game } from '../src/core/game.js';
import { challengeOf, goalText, parts, valueOf } from '../src/core/life/challenge.js';
import { PROBLEMS } from '../src/core/life/challenge-month.js';
import { Mayor } from './mayor.mjs';
import { placeNear } from '../src/core/scenarios.js';

const A = process.argv.slice(2), opt = (k, d) => { const i = A.indexOf('--' + k); if (i < 0) return d; const v = A[i + 1]; A.splice(i, 2); return v; }, flag = k => { const i = A.indexOf('--' + k); if (i >= 0) A.splice(i, 1); return i >= 0; };
const JOBS = +opt('jobs', 3), ONE = opt('one', null), ONLY = opt('only', ''), FULL = flag('full'), self = fileURLToPath(import.meta.url);
const next = (m, k = 1) => { const t = +m.slice(0, 4) * 12 + +m.slice(5) - 1 + k; return `${Math.floor(t / 12)}-${String(t % 12 + 1).padStart(2, '0')}`; };
/** What a person would add to the everyday mayor, for each kind of trouble. */
const HELP = {
  debts: (g, m) => { const s = g.state, l = [...s.loans].sort((a, b) => a.remaining - b.remaining)[0]; if (!l) { m.o.thrift = 0; return; } m.o.thrift = s.population > s.challenge.marks.need * 1.15 ? l.remaining + 800 : 0; if (s.funds > l.remaining + 800) g.repayLoan(s.loans.indexOf(l)); },
  flood: g => { const w = g.world, n = w.size, far = [...w.buildings.values()].filter(b => b.people > 0 && !(w.fire[b.y * n + b.x] > 60 && w.health[b.y * n + b.x] > 60)).sort((a, b) => b.people - a.people)[0]; if (far && g.state.funds > 1500) placeNear(g, w.health[far.y * n + far.x] > 60 ? 's_fire' : 's_clinic', far.x, far.y, 8); },
  crime: g => { const n = [...g.world.buildings.values()].filter(b => b.type === 's_police').length, want = 1 + Math.floor(g.state.population / 5000); if (n < want && g.state.funds > 4000) { const l = [...g.world.buildings.values()].filter(b => b.people > 0).sort((a, b) => g.world.crime[b.y * g.world.size + b.x] - g.world.crime[a.y * g.world.size + a.x])[0]; if (l) placeNear(g, 's_police', l.x, l.y, 12); } },
};
export function play(month, { way = 'good', say = () => {}, each } = {}) {
  const g = Game.create({ challenge: month }), s = g.state, def = challengeOf(month), m = way === 'good' ? new Mayor(g, PROBLEMS[def.problem].how || {}) : null, seen = []; s.settings.autoBudget = true; let s0 = 0; for (const b of g.world.buildings.values()) s0 += b.people || 0; s0 = Math.round(s0); const start = valueOf(g, s.challenge); let first = null;
  while (!s.challenge.done && s.totalDays < def.term + 90) { m?.month(); if (m) HELP[def.problem]?.(g, m); each?.(g); g.runDays(30); const v = valueOf(g, s.challenge); first ??= v; if (s.totalDays % 360 === 0) seen.push(`${Math.round(v)}/${s.population}/${Math.round(s.funds)}`); if (s.over) say('  mandato finito'); }
  const c = s.challenge, p = parts(c, { won: !!c.done?.won, day: c.done?.day ?? s.totalDays }); return { month, way, problem: def.problem, goal: goalText(c), term: def.term / 360, size: def.options.size, hard: def.options.difficulty === 'hard', people: s0, start: Math.round(start), first: Math.round(first), last: Math.round(valueOf(g, c)), won: !!c.done?.won, days: c.done?.day, score: c.done?.score, p, seen, over: !!s.over };
}
const line = r => `${r.month} ${r.problem.padEnd(7)} ${r.size[0]}${r.hard ? '!' : ' '} ${r.goal} in ${r.term} anni | ${r.way}: ${r.people} ab., da ${r.start}→${r.first} a ${r.last}, ${r.won ? `VINTA in ${(r.days / 360).toFixed(1)} anni` : r.over ? 'FALLITA' : 'non vinta'}, ${r.score} punti (strada ${r.p.way}, tempo ${r.p.time}, gradimento ${r.p.approval}, conti ${r.p.solvency}, servizi ${r.p.services})`;
if (process.argv[1] === self) {
  if (ONE) { const [month, way] = ONE.split('/'), r = play(month, { way, say: console.log }); process.send?.(r); if (!process.send) { console.log(line(r)); if (FULL) console.log(r.seen.join(' ')); } process.exit(0); }
  const from = A[0] || new Date().toISOString().slice(0, 7), many = +(A[1] || 24), todo = Array.from({ length: many }, (_, k) => next(from, k)).filter(m => !ONLY || ONLY.split(',').includes(challengeOf(m).problem)).flatMap(m => ['none', 'good'].map(w => `${m}/${w}`)), all = []; let live = 0;
  await new Promise(done => { const go = () => { if (!todo.length) { if (!live) done(); return; } live++; const p = fork(self, ['--one', todo.shift()]); let r = null; p.on('message', q => { r = q; all.push(q); console.log(line(q)); if (FULL) console.log('   ', q.seen.join(' ')); }); p.on('exit', c => { if (!r) { console.log('CADUTA', c); all.push({ way: 'x' }); } live--; go(); }); }; for (let k = 0; k < JOBS; k++) go(); });
  const free = all.filter(r => r.way === 'none' && r.won), hard = all.filter(r => r.way === 'good' && !r.won), broken = all.filter(r => r.way === 'x'); console.log(`${many} mesi: vinti dal sindaco ${all.filter(r => r.way === 'good' && r.won).length}, vinti da soli ${free.length}, non vinti ${hard.map(r => `${r.month} ${r.problem}`).join(', ') || 'nessuno'}`); process.exit(free.length || hard.length || broken.length ? 1 : 0);
}

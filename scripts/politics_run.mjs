// How votes go: cities governed well, left to themselves, or squeezed, each for some terms. It is how the numbers of docs/VITA.md 4 were calibrated, and how to see what a change of the simulation does to them.
// usage: node scripts/politics_run.mjs [--terms 3] [--jobs 3] [--ways good,left,harsh] [--full] [size:era or year:seed ...]
//   good: scripts/mayor.mjs. left: the mayor of the first two years, then nobody. harsh: he builds as well, but homes pay 15% and services get four fifths. --full also prints areas, rivals and committees.
import { fork } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { Game } from '../src/core/game.js';
import { fresh } from '../src/core/life/politics.js';
import { choiceText } from '../src/core/life/politics-choices.js';
import { speech, calling } from '../src/core/life/politics-words.js';
import { askText } from '../src/core/life/politics-groups.js';
import { Mayor } from './mayor.mjs';

const A = process.argv.slice(2), opt = (k, d) => { const i = A.indexOf('--' + k); if (i < 0) return d; const v = A[i + 1]; A.splice(i, 2); return v; }, flag = k => { const i = A.indexOf('--' + k); if (i >= 0) A.splice(i, 1); return i >= 0; };
const TERMS = +opt('terms', 3), JOBS = +opt('jobs', 3), WAYS = opt('ways', 'good,left,harsh').split(','), FULL = flag('full'), ONE = opt('one', null);
export const TOWNS = ['small:lampare:7', 'small:lampare:21', 'small:1950:42', 'medium:lampare:5', 'medium:mareggiata:11', 'small:litoranea:9', 'medium:riscoperta:3', 'small:ritorno:4', 'small:1980:12', 'small:2015:8'];

export function reign(way, name, { terms = 3, say = () => {} } = {}) {
  const [size, start, seed] = name.split(':'), era = /^\d+$/.test(start) ? null : start, g = Game.create({ seed: +seed, size, difficulty: 'normal', terrain: {}, ...(era ? { era, settle: true } : { year: +start }) }), s = g.state, m = new Mayor(g), votes = []; s.politics = fresh(s); let seen = '', told = 0;
  g.on('news', n => { if (/^(Elezioni|Referendum|Nasce|Si vota)|comitato|Comitato/.test(n.headline)) say(`  ${n.date.month + 1}/${n.date.year} ${n.headline}. ${n.body}`); });
  while (votes.length < terms && !s.over && s.totalDays < terms * 1440 + 400) {
    if (way !== 'left' || s.totalDays < 720) m.month(); if (way === 'harsh') { for (const k of ['R', 'C', 'I']) if (s.taxes[k] !== 15) g.setTax(k, 15); for (const k in s.funding) if (s.funding[k] !== 80) g.setFunding(k, 80); }
    const before = s.politics.past?.length || 0, lean = s.approval; g.runDays(30); const p = s.politics;
    if (p.runners && p.polls && told !== p.next) { told = p.next; for (const r of p.runners.filter(q => !q.now)) { const t = speech(r, s); say(`  ${r.name}, ${calling(r)}: «${t.open} ${t.about} ${t.end}» ${r.plan.map(choiceText).join('; ')} [${r.poll}%]`); } for (const a of p.polls) say(`    ${a.name}: ${a.people} ab., umore ${a.mood}, guida ${a.lead}, ${a.why.join(' ')}`); }
    for (const q of p.groups || []) { const k = `${q.id}${q.state}`; if (!seen.includes(`|${k}|`)) { seen += `|${k}|`; say(`  gruppo ${q.name} (${q.cause}) ${q.state}, ${Math.round(q.signs)} firme: ${askText(q.ask, g.world ? g : {})}`); } }
    if ((p.past?.length || 0) > before) { const v = p.past.at(-1), n = p.night; votes.push({ year: v.year, won: !v.rival, share: v.share, mine: Math.round(1000 * n.areas.reduce((t, a) => t + a.votes[n.runners.findIndex(r => r.now)], 0) / Math.max(1, n.areas.reduce((t, a) => t + a.votes.reduce((x, y) => x + y, 0), 0))) / 10, turnout: v.turnout, approval: Math.round(lean), people: s.population }); say(`  ${JSON.stringify(n.areas.map(a => [a.name, a.people, a.votes]))}`); }
  } return { way, name, over: !!s.over, votes };
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (ONE) { const [way, name] = ONE.split('/'), r = reign(way, name, { terms: TERMS, say: FULL ? t => console.log(t) : undefined }); console.log(`${way} ${name}${r.over ? ' FINITA' : ''}: ${r.votes.map(v => `${v.year} ${v.won ? 'sì' : 'NO'} ${v.mine}% (umore ${v.approval}, ${v.people} ab., votanti ${v.turnout}%)`).join(' | ')}`); process.send?.(r); process.exit(0); }
  const towns = A.length ? A : TOWNS, todo = WAYS.flatMap(w => towns.map(t => `${w}/${t}`)), sum = {}, self = fileURLToPath(import.meta.url); let live = 0;
  await new Promise(done => { const next = () => { if (!todo.length) { if (!live) done(); return; } const one = todo.shift(); live++; let out = ''; const p = fork(self, ['--one', one, '--terms', TERMS, ...(FULL ? ['--full'] : [])], { stdio: ['ignore', 'pipe', 'pipe', 'ipc'] }); p.stdout.on('data', d => { out += d; }); p.stderr.on('data', d => { out += d; }); p.on('message', r => { const q = (sum[r.way] ??= { won: 0, of: 0, over: 0, by: [] }); q.of += r.votes.length; q.won += r.votes.filter(v => v.won).length; r.votes.forEach((v, k) => { const b = (q.by[k] ??= [0, 0]); b[1]++; if (v.won) b[0]++; }); if (r.over) q.over++; }); p.on('close', () => { console.log(out.trimEnd()); live--; next(); }); }; for (let k = 0; k < JOBS; k++) next(); });
  for (const w in sum) console.log(`${w}: confermato ${sum[w].won} volte su ${sum[w].of} (voto per voto: ${sum[w].by.map(b => b.join('/')).join(', ')})${sum[w].over ? `, ${sum[w].over} mandati finiti prima` : ''}`);
}

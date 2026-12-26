// Whole histories: the automatic mayor governs from the start to 2150 on several maps, seeds and years, at most --jobs at a time.
// usage: node scripts/long_games.mjs [--to 2150] [--jobs 6] [--every 10] [--full] [--opts '{"works":false}'] small:lampare:7 medium:riscoperta:3 small:1908:5:hard ...
//   --keep dir saves each town every ten years; --from file goes on from such a town (the case only gives the name).
//   a case is size:era or year:seed[:difficulty]. --full prints every checkpoint, otherwise one line for each game. Exits with 1 when a mandate ends early.
import { fork } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Game } from '../src/core/game.js';
import { Mayor, line } from './mayor.mjs';

const A = process.argv.slice(2), opt = (k, d) => { const i = A.indexOf('--' + k); if (i < 0) return d; const v = A[i + 1]; A.splice(i, 2); return v; }, flag = k => { const i = A.indexOf('--' + k); if (i >= 0) A.splice(i, 1); return i >= 0; };
const FULL = flag('full'), TO = +opt('to', 2150), JOBS = +opt('jobs', 6), EVERY = +opt('every', 10), OPTS = opt('opts', '{}'), ONE = opt('one', null), KEEP = opt('keep', ''), FROM = opt('from', '');
export const CASES = ['small:lampare:7', 'small:lampare:21', 'small:1908:42', 'medium:lampare:5', 'medium:mareggiata:11', 'small:litoranea:9', 'medium:riscoperta:3', 'small:ritorno:4', 'large:litoranea:2'];

/** Plays one whole history. watch(game, mayor) is called every month. */
export function play(name, { to = 2150, opts = {}, watch, from } = {}) {
  const [size, start, seed, difficulty = 'normal'] = name.split(':'), era = /^\d+$/.test(start) ? null : start;
  const g = from ? Game.load(from) : Game.create({ seed: +seed, size, difficulty, terrain: {}, ...(era ? { era, settle: true } : { year: +start }) }), m = new Mayor(g, opts), s = g.state;
  while (s.year < to && !s.over) { m.month(); watch?.(g, m); g.runDays(30); }
  return { g, m };
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (ONE) {
    const t0 = Date.now(), T = { red: 0, dark: 0, low: 100, peak: 0, news: {} }; let mark = 0, year = 0;
    const { g, m } = play(ONE, { to: TO, from: FROM ? JSON.parse(readFileSync(FROM, 'utf8')) : null, opts: JSON.parse(OPTS), watch(g, m) {
      const s = g.state; if (s.funds < 0) T.red++; if (s.power.shortage > 0.1) T.dark++; T.low = Math.min(T.low, s.approval); T.peak = Math.max(T.peak, s.population);
      if (KEEP && s.month === 0 && s.year % 10 === 0) writeFileSync(`${KEEP}/${ONE.replaceAll(':', '-')}-${s.year}.json`, JSON.stringify(g.save()));
      if (s.year >= mark && s.month === 11) { mark = (Math.floor(s.year / EVERY) + 1) * EVERY; if (FULL) { const e = Object.entries(s.budget.current.expense).sort((a, b) => b[1] - a[1]).slice(0, 9).map(([k, v]) => k + v).join(' '), i = Object.entries(s.budget.current.income).sort((a, b) => b[1] - a[1]).slice(0, 7).map(([k, v]) => k + v).join(' '); console.log(`${ONE} ${line(g)}\n      USC ${e}\n      ENT ${i} | debiti ${s.loans.length}`); } }
    } });
    const s = g.state; console.log(`${s.over ? 'FALLITA' : 'arrivata'} ${ONE} ${s.year} pop ${s.population} (max ${T.peak}) cassa ${Math.round(s.funds)} gradimento ${Math.round(s.approval)} (min ${Math.round(T.low)}) mesi in rosso ${T.red}, al buio ${T.dark}, ${Math.round((Date.now() - t0) / 1000)} s`);
    if (FULL && s.over) console.log(JSON.stringify(m.fail)); process.exit(0);
  }
  const todo = A.length ? A : CASES; let bad = 0, live = 0; const self = fileURLToPath(import.meta.url);
  await new Promise(done => { const next = () => { if (!todo.length) { if (!live) done(); return; } const name = todo.shift(); live++; let out = ''; const p = fork(self, ['--one', name, '--to', TO, '--every', EVERY, '--opts', OPTS, ...(KEEP ? ['--keep', KEEP] : []), ...(FROM ? ['--from', FROM] : []), ...(FULL ? ['--full'] : [])], { stdio: ['ignore', 'pipe', 'pipe', 'ipc'] }); p.stdout.on('data', d => { out += d; }); p.stderr.on('data', d => { out += d; }); p.on('close', code => { console.log(out.trimEnd()); if (code || /FALLITA/.test(out)) bad++; live--; next(); }); }; for (let k = 0; k < JOBS; k++) next(); });
  process.exit(bad ? 1 : 0);
}

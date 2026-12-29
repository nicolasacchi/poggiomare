// Throwaway: long games of the automatic mayor with the prototypes of E and F at work inside, for three kinds of mayor. Money, water, work and mood go back into the real simulation.
// usage: node scripts/proto-ef-run.mjs medium:mareggiata:11 [--to 2049] [--who care|default|ignore|none] [--sys EF] [--every 10]
import { play } from './long_games.mjs';
import { Wear } from './proto-wear.mjs';
const A = process.argv.slice(2), opt = (k, d) => { const i = A.indexOf('--' + k); return i < 0 ? d : A[i + 1]; }, name = A[0], who = opt('who', 'default'), sys = opt('sys', 'EF'), to = +opt('to', 2049), every = +opt('every', 10);
const { Times } = sys.includes('F') ? await import('./proto-times.mjs') : {};
let W, F, mark = 0, pay0 = 0, inc = 0, f0 = 0, red = 0, low = 100, cost = 0, months = 0, d0 = 0; const f = v => Math.round(v), rows = [], t0 = Date.now();
const { g } = play(name, { to, watch(g, m) {
  const s = g.state, sim = g.sim;
  if (!W && !F && who !== 'none') { if (sys.includes('E')) W = new Wear(g, { care: 'prevenire', default: 'normale', ignore: 'rimanda' }[who], { answer: who }); if (sys.includes('F')) F = new Times(g, who, W); g.on('day', () => { W?.day(); F?.day?.(); }); }
  const a = performance.now(), fx = s.modern.fx, add = (k, v) => { fx[k] = (fx[k] || 0) + v; };
  if (W) { const paid = W.paid, e = W.month(); add('water', e.water); add('traffic', e.traffic + e.slow * .5); add('transit', e.transit); add('health', e.health); add('approval', -e.worry * .22); for (const d of ['health', 'school', 'college', 'police', 'fire', 'culture']) sim.eff[d] *= e.eff; sim.charge('wear', W.paid - paid); }
  if (F) { const e = F.month(); for (const k in e.fx) add(k, e.fx[k]); sim.automation *= e.idle; sim.charge('times', e.cost); }
  cost += performance.now() - a; months++; if (s.funds < 0) red++; low = Math.min(low, s.approval); inc += sim.lastIncome / 12;
  if (s.year >= mark && s.month === 11) { mark = (Math.floor(s.year / every) + 1) * every; const p = W ? W.paid - pay0 : 0; rows.push(1);
    console.log(`${s.year} pop ${String(s.population).padStart(6)} cassa ${String(f(s.funds)).padStart(7)} gr ${f(s.approval)} dis ${f(s.unemployment)} via ${f(s.transport.avgCommute)} cong ${s.transport.congestion.toFixed(2)}` + (W ? ` | E ${W.avg.map(v => v === null ? '--' : f(v)).join('/')} arretrato ${f(W.backlog)} (${(W.backlog / sim.lastIncome * 100).toFixed(0)}%) spesa ${(100 * p / inc).toFixed(1)}% entrate cantieri ${W.jobs.length} perde ${(W.leak * 100).toFixed(0)}% allag ${W.floods - f0} feriti/1000 ${(W.hurt / s.population * 1000).toFixed(1)} sosta ${W.tight.toFixed(2)}/${W.rmax.toFixed(1)} ponti ${[...W.sp.values()].map(q => f(q.c)).join(',')}` : '') + (F ? ' | F ' + F.line() : '')); pay0 = W?.paid || 0; inc = 0; f0 = W?.floods || 0; }
} });
const s = g.state; console.log(`== ${name} ${who} ${s.over ? 'FALLITA' : 'arrivata'} ${s.year} pop ${s.population} cassa ${f(s.funds)} mesi in rosso ${red} gradimento min ${f(low)} | costo di calcolo ${(cost / months).toFixed(2)} ms al mese, partita ${f((Date.now() - t0) / months)} ms al mese${W ? ` | domande ${JSON.stringify(W.asked)} crolli ${W.log.join('; ')} allagamenti ${W.floods}` : ''}${F ? '\n' + F.log.join('\n') : ''}`);

// A council of programs: seven scripted councillors, one key for each department, govern a city on a real server for some years. They know only what a language model would know: the briefing, the problems,
// the proposals, the answers. The same city left alone is the measure. It tells how the city grew, how the councillors worked together and every refusal they met: that is where the interface has to improve.
// node scripts/council_bots.mjs [--years 5] [--seed prova] [--era mareggiata] [--size medium] [--log] [--alone no]
import { parseArgs } from 'node:util';
import { pathToFileURL } from 'node:url';
import { remote, ask } from '../bin/lib/client.mjs';
import { townHall } from './lib/town_hall.mjs';

const LOOKS = new Set(['people', 'map', 'sites', 'finances', 'neighbours', 'modern', 'guide', 'catalog', 'help', 'tile', 'building', 'works', 'honours', 'offers']);
/** One department: api is the door for programs, seen with its key. diary(text): what it says it is doing. */
export class Councillor {
  constructor(dept, api, { diary = () => {} } = {}) { Object.assign(this, { dept, api, diary, tried: new Map(), month: 0, tally: { calls: 0, done: 0, proposed: 0, yes: 0, no: 0, refused: {} } }); }
  async do(name, input = {}) {
    const r = await ask(this.api, name, input), T = this.tally; T.calls++; if (r.ok && !r.pending && input.why) T.done++; if (r.pending) T.proposed++;
    if (!r.ok) { const k = `${name} ${r.error.code}: ${r.error.message.replace(/-?\d[\d.]*/g, 'N').slice(0, 110)}`; T.refused[k] = (T.refused[k] || 0) + 1; this.diary(`${this.dept} ✗ ${name} ${JSON.stringify(input).slice(0, 160)}: ${r.error.message} ${r.error.hint || ''}`); } else if (input.why) this.diary(`${this.dept} ${r.pending ? '?' : '✓'} ${name} ${JSON.stringify(input).slice(0, 160)}`);
    return r;
  }
  /** One month of work: what waits for me, what is wrong in my field, and then my own plans. */
  async work() {
    this.month++; const r = await this.do('status'); if (!r.ok) return null; const s = this.s = r.data; if (s.over) return s; let purse = Math.min(s.funds - this.reserve(s), s.permissions.left_this_month ?? Infinity);
    for (const p of s.proposals.filter(q => q.can_answer)) { const yes = p.cost <= purse && p.yearly_cost <= Math.max(200, s.yearly_income * 0.1), a = await this.do('answer_proposal', { id: p.id, rev: p.rev, yes, why: yes ? 'Serve e ce lo possiamo permettere' : 'Adesso costa troppo' }); if (a.ok) { this.tally[yes ? 'yes' : 'no']++; if (yes) purse -= p.cost; } }
    for (const p of s.problems) {
      const f = p.fix; if (!f || LOOKS.has(f.command) || (f.cost || 0) > purse || (this.tried.get(p.id) || 0) > this.month) continue; if (!this.wise(p, f, s)) continue;
      const a = await this.do(f.command, { ...f.input, why: p.title || 'Un problema del mio settore' }), b = a.error?.code === 'not_yours' ? await this.do(f.command, { ...f.input, why: p.title, propose: true }) : a; this.tried.set(p.id, this.month + (b.ok ? 3 : 8)); if (b.ok && !b.pending) purse -= f.cost || 0;
    }
    await this.plan(s, purse); return s;
  }
  reserve(s) { return s.population < 300 ? 1500 : 1000; }
  /** Is it worth it now? A service opened too soon brings a small town into the red. */
  wise(p, f, s) { const net = s.yearly_income - s.yearly_expense; return p.severity >= 80 || net > -s.funds / 6 || !/^b_[sp]_/.test(f.input.tool || ''); }
  async plan() {}
}
/** Whoever draws the quarters asks for streets and wires in one proposal: the plan stays one thing, and it is carried out in one go when the others agree. */
class Piano extends Councillor {
  async plan(s, purse) {
    if (this.wait) { const r = await this.do('proposals', { id: this.wait }), st = r.data?.proposals?.[0]?.status; if (st === 'waiting') return; this.wait = null; }
    const D = s.demand_percent, use = ['R', 'I', 'C'].filter(k => D[k] > 10 && s.free_lots[k] < (k === 'R' ? 30 : 12)).sort((a, b) => D[b] - D[a])[0]; if (!use || purse < 700 || s.power.capacity < s.power.demand * 1.05) return;
    const r = await this.do('sites', { area: [13, 7], limit: 6 }), a = r.ok && r.data.sites.find(q => q.road_distance !== null && q.road_distance <= 2 && !q.steep_tiles && !this.tried.has(`${q.x0},${q.y0}`)); if (!a) return this.diary('piano: nessun posto per un isolato'); this.tried.set(`${a.x0},${a.y0}`, 1);
    const zone = { R: 'z_rl', C: 'z_cl', I: 'z_il' }[use], { x0, y0, x1, y1 } = a, jobs = [{ tool: 'road', x0, y0: y0 + 3, x1, y1: y0 + 3 }, { tool: zone, x0, y0, x1, y1: y0 + 2 }, { tool: zone, x0, y0: y0 + 4, x1, y1 }, { tool: 'wire', x0: x0 + 6, y0: y0 + 2, x1: x0 + 6, y1: y0 + 4 }];
    const b = await this.do('batch', { jobs, on_error: 'none', propose: true, why: `Un isolato nuovo: la domanda è ${D[use]} e i lotti liberi sono ${s.free_lots[use]}` }); if (b.pending) this.wait = b.data.proposal;
  }
}
/** The mayor's programme: taxes, what lies on the table, and the days. */
class Sindaco extends Councillor {
  wise(p, f, s) { return f.command !== 'answer_offer' || !f.input.accept || s.funds > 4000; }
  async plan(s) {
    if (this.month % 3) return; const f = (await this.do('finances')).data; if (!f) return; const net = f.yearly_balance, years = net < 0 ? s.funds / -net : 99, R = f.taxes.R, to = years < 4 && R < 12 ? R + 1 : net > s.yearly_expense * 0.4 && R > 9 ? R - 0.5 : null; if (to !== null) for (const key of ['R', 'C', 'I']) await this.do('set_tax', { key, percent: to, why: to > R ? 'I conti non reggono' : 'I conti vanno bene: meno tasse' });
  }
  pass(days = 30) { return this.do('advance', { days, until: 'month', why: 'Il consiglio ha finito, il mese può passare' }); }
}
const KINDS = { piano: Piano, sindaco: Sindaco };
export const PEOPLE = { sindaco: 'anna', piano: 'anna', servizi: 'anna', strade: 'bruno', energia: 'bruno', acqua: 'bruno', verde: 'carla' };
/** Keys, councillors, years. Returns what happened. solo: only the days go by. */
export async function council({ years = 6, city, solo = false, diary, log = () => {} } = {}) {
  const hall = await townHall({ city, people: ['anna', 'bruno', 'carla'], seats: Object.fromEntries(Object.entries(PEOPLE).filter(([, p]) => p !== 'anna')) });
  try {
    const team = []; for (const [d, p] of Object.entries(PEOPLE)) team.push(new (KINDS[d] || Councillor)(d, remote({ url: hall.url, key: await hall.key(p, { name: `consigliere ${d}`, depts: [d], mode: 'agisce', ceiling: d === 'energia' ? 6000 : 3000 }) }), { diary }));
    const mayor = team.find(c => c.dept === 'sindaco'), path = []; let s = (await mayor.do('status')).data; const first = s; path.push(s.population); await mayor.do('set_option', { option: 'autoBudget', value: true, why: 'Il bilancio di gennaio si approva da solo' });
    for (let m = 1; m <= years * 12 && !s.over; m++) {
      if (!solo) await Promise.all(team.map(c => c.work())); const go = await mayor.pass(); if (!go.ok) { log(`fermi: ${go.error.message}`); break; } if (m % 12 === 0 || m === years * 12) { s = (await mayor.do('status')).data; path.push(s.population); log(`${s.date.month}/${s.date.year}  abitanti ${s.population}  cassa ${s.funds}  saldo ${s.yearly_income - s.yearly_expense}  consenso ${s.approval}  domanda ${Object.values(s.demand_percent).join('/')}  lotti ${Object.values(s.free_lots).join('/')}  proposte aperte ${s.proposals.length}`); }
    }
    const left = {}; for (const c of team) { const q = (await c.do('status')).data; left[c.dept] = [...q.problems.map(p => `${p.severity} ${p.title}${p.fix ? '' : ' (senza rimedio)'}`), ...(q.more_problems ? [`altri ${q.more_problems}`] : [])]; }
    return { first: first.population, last: s.population, funds: s.funds, approval: s.approval, balance: s.yearly_income - s.yearly_expense, date: s.date, over: !!s.over, path, left, team: Object.fromEntries(team.map(c => [c.dept, c.tally])) };
  } finally { await hall.close(); }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { values: o } = parseArgs({ options: { years: { type: 'string', default: '5' }, seed: { type: 'string', default: 'prova' }, era: { type: 'string', default: 'mareggiata' }, size: { type: 'string', default: 'medium' }, log: { type: 'boolean' }, alone: { type: 'string', default: 'yes' } } }), city = { size: o.size, era: o.era, seed: o.seed }, years = +o.years, t = Date.now();
  const r = await council({ years, city, log: console.log, diary: o.log ? console.log : undefined }), idle = o.alone === 'no' ? null : await council({ years, city, solo: true }), T = Object.values(r.team), sum = k => T.reduce((a, q) => a + q[k], 0), refused = {}; for (const [d, q] of Object.entries(r.team)) for (const [k, n] of Object.entries(q.refused)) refused[`${d}: ${k}`] = n;
  console.log(`\nabitanti ${r.path.join(' > ')}${idle ? `   (senza consiglio ${idle.path.join(' > ')})` : ''}\ncomandi ${sum('calls')}, lavori ${sum('done')}, proposte ${sum('proposed')}, sì ${sum('yes')}, no ${sum('no')}; ${Math.round((Date.now() - t) / 1000)} s\nrifiuti ${Object.values(refused).reduce((a, n) => a + n, 0)}`); for (const [k, n] of Object.entries(refused).sort((a, b) => b[1] - a[1])) console.log(`  ${String(n).padStart(3)}  ${k}`);
  console.log('che cosa vedono alla fine'); for (const [d, l] of Object.entries(r.left)) console.log(`  ${d}: ${l.join('; ') || 'nulla'}`);
  process.exit(r.last > r.first && (!idle || r.last > idle.last) ? 0 : 1);
}

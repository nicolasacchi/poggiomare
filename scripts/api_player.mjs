// A mayor that knows nothing but the commands: it looks with the API, thinks a little and acts with the API, from an empty land to a healthy town.
// It proves that the observations are enough to govern. Usage: node scripts/api_player.mjs [--seed s] [--size small|medium|large] [--goal 2000] [--years 20] [--hold 6] [--url http://… --token …] [--quiet]
import { pathToFileURL } from 'node:url';

const S = 6; // a street every six tiles, blocks of five by five
/** call(name, input) -> { ok, data, error }. Returns what happened, with every command sent, so that the same game can be played again elsewhere. */
export async function playMayor(call, { goal = 2000, years = 20, hold = 6, start = { size: 'medium', seed: 'levante', year: 1950, name: 'Borgo Prova' }, log = () => {} } = {}) {
  const sent = [], refused = {}; let last = null;
  const act = async (name, input = {}) => { const r = await call(name, input); sent.push([name, input]); if (r.pending) throw new Error(`${name}: serve l'approvazione della persona`); if (!r.ok) { refused[r.error.message] = (refused[r.error.message] || 0) + 1; last = r.error; } return r; };
  const ask = async (name, input) => { const r = await call(name, input); if (!r.ok) throw new Error(`${name}: ${r.error.message} ${r.error.hint || ''}`); return r.data; };
  const must = async (name, input) => { const r = await act(name, input); if (!r.ok) throw new Error(`${name}: ${r.error.message} ${r.error.hint || ''}`); return r.data; };
  if (start) await must('new_game', { ...start, empty: true });

  // --- the plan: the widest gentle rectangle that takes a whole number of blocks
  let plan = null; for (const [c, r] of [[7, 5], [6, 5], [6, 4], [5, 4], [4, 4], [4, 3], [3, 3], [3, 2]]) { const q = await ask('sites', { area: [c * S + 1, r * S + 1], limit: 3 }), good = q.sites.filter(a => a.steep_tiles < 12).sort((a, b) => a.sloping_tiles - b.sloping_tiles)[0]; if (good) { plan = { ...good, c, r }; break; } }
  if (!plan) throw new Error('Nessun terreno adatto a un paese'); log(`terreno ${plan.c}x${plan.r} isolati da ${plan.x0},${plan.y0}`);
  const blocks = []; for (let r = 0; r < plan.r; r++) for (let c = 0; c < plan.c; c++) blocks.push({ c, r, x: plan.x0 + c * S + 1, y: plan.y0 + r * S + 1, use: null });
  const mid = { c: (plan.c - 1) / 2, r: (plan.r - 1) / 2 }, beside = (a, b) => Math.abs(a.c - b.c) + Math.abs(a.r - b.r) === 1, used = () => blocks.filter(b => b.use), away = (a, b) => Math.hypot(a.c - b.c, a.r - b.r);
  /** Streets around a block, what goes inside, a wire and a pipe to the blocks beside it. */
  const jobsFor = (b, tool) => {
    const { x, y } = b, J = [{ tool: 'road', x0: x - 1, y0: y - 1, x1: x + 5, y1: y - 1 }, { tool: 'road', x0: x - 1, y0: y + 5, x1: x + 5, y1: y + 5 }, { tool: 'road', x0: x - 1, y0: y - 1, x1: x - 1, y1: y + 5 }, { tool: 'road', x0: x + 5, y0: y - 1, x1: x + 5, y1: y + 5 }]; if (tool) J.push({ tool, x0: x, y0: y, x1: x + 4, y1: y + 4 });
    for (const o of used()) if (o !== b && beside(o, b)) { const v = o.c === b.c, ax = Math.min(o.x, b.x), ay = Math.min(o.y, b.y); J.push(v ? { tool: 'wire', x0: x + 2, y0: ay + 4, x1: x + 2, y1: ay + 6 } : { tool: 'wire', x0: ax + 4, y0: y + 2, x1: ax + 6, y1: y + 2 }, v ? { tool: 'pipe', x0: x + 2, y0: ay + 2, x1: x + 2, y1: ay + 8 } : { tool: 'pipe', x0: ax + 2, y0: y + 2, x1: ax + 8, y1: y + 2 }); }
    return J;
  };
  const open = async (b, use, tool) => { b.use = use; const jobs = jobsFor(b, tool), t = await ask('batch', { jobs, dry_run: true, on_error: 'continue' }), funds = (await ask('status')).funds; if (t.total_cost > funds * 0.8) { b.use = null; return false; } const r = await act('batch', { jobs, on_error: 'continue' }); return r.ok; };
  /** The next free block for a use: next to the town; workshops on the far side from the houses. */
  const next = use => { const U = used(), free = blocks.filter(b => !b.use && (!U.length || U.some(o => beside(o, b)))), homes = U.filter(b => b.use === 'R'), dirty = U.filter(b => b.use === 'I' || b.use === 'plant'); const v = b => (use === 'I' ? -Math.min(9, ...homes.map(h => away(h, b))) * 2 - b.c * 0.3 : use === 'R' ? -Math.min(4, ...dirty.map(d => away(d, b))) * 1.5 + away(b, mid) * 0.4 : away(b, mid)); return free.sort((a, b) => v(a) - v(b))[0]; };
  const TOOL = { R: 'z_rl', C: 'z_cl', I: 'z_il' };

  // --- the first settlement
  const corner = blocks[blocks.length - 1]; await open(corner, 'plant', null);
  { const plants = (await ask('catalog', { topic: 'tools', group: 'power', available: true, limit: 60 })).items.filter(t => t.power > 0 && !t.stores_only && !t.terrain && Math.max(...t.footprint) <= 5 && t.cost < 6000).sort((a, b) => a.cost + a.upkeep * 5 - b.cost - b.upkeep * 5); let p = null;
    for (const t of plants) { p = (await ask('sites', { tool: t.tool, x0: corner.x, y0: corner.y, x1: corner.x + 4, y1: corner.y + 4, limit: 1 })).sites[0]; if (p) { await must('build', { tool: t.tool, x0: p.x0, y0: p.y0, turn: p.turn }); break; } } if (!p) throw new Error('Nessuna centrale trova posto'); await act('build', { tool: 'z_il', x0: corner.x, y0: corner.y, x1: corner.x + 4, y1: corner.y + 4 }); }
  for (const use of ['I', 'C', 'R', 'R']) { const b = next(use); if (b) await open(b, use, TOOL[use]); }

  // --- month after month
  let cursor = (await ask('status')).cursor, months = 0, best = 0, good = 0, reached = null; const tried = new Map();
  for (; months < years * 12; months++) {
    const go = await must('advance', { days: 30, until: 'event' }), s = await ask('status'); best = Math.max(best, s.population); cursor = go.cursor;
    if (s.over) { log('il mandato è finito'); break; }
    if (months % 12 === 0) log(`${s.date.month}/${s.date.year} abitanti ${s.population}, cassa ${s.funds}, saldo ${s.yearly_income - s.yearly_expense}, consenso ${s.approval}, domanda ${JSON.stringify(s.demand_percent)}, isolati ${used().length}/${blocks.length}`);
    const healthy = s.funds > 0 && s.approval >= 45 && s.unemployment < 14 && s.power.unserved < 1; good = s.population >= goal && healthy ? good + 1 : 0; if (good > hold) { reached = s; break; } // it has to last
    // remedies, in the order the city gives them
    const list = (await ask('problems', { limit: 12 })).problems, reserve = s.population < 300 ? 1500 : 800; let spend = s.funds - reserve; const loss = s.yearly_expense - s.yearly_income + 200, runway = loss > 0 ? s.funds / loss : 99; // years of cash left if one more service is opened
    for (const p of list) {
      const wait = tried.get(p.id) || 0; if (wait > months || /^(room|cap|scenario|honour|choice|deficit|red|empty)/.test(p.id)) continue;
      if (p.id.startsWith('council') && (s.population < 700 || runway < 5)) continue; if (p.id.startsWith('poll') && runway < 4) continue;
      const f = p.fixes.find(q => ['build', 'dispatch', 'answer_offer', 'set_funding'].includes(q.command) && (q.cost || 0) <= (p.severity > 80 ? s.funds : spend) && (q.input.accept !== true || spend > 1500)); if (!f) continue;
      const r = await act(f.command, f.input); tried.set(p.id.replace(/_\d+$/, m => (p.id.startsWith('council') ? '' : m)), months + 2); tried.set(p.id, months + (r.ok ? 2 : 6)); if (r.ok) spend -= f.cost || 0; if (r.ok && p.severity <= 60) break;
    }
    // room for whoever wants to come, only while the books allow it
    for (const k of ['R', 'I', 'C'].sort((a, b) => s.demand_percent[b] - s.demand_percent[a])) if (s.demand_percent[k] > 8 && s.free_lots[k] < (k === 'R' ? 14 : 8) && spend > 700 && s.power.capacity > s.power.demand * 1.08) { const b = next(k); if (b && await open(b, k, TOOL[k])) { spend = (await ask('status')).funds - reserve; } }
    // the books
    const net = s.yearly_income - s.yearly_expense, years0 = net < 0 ? s.funds / -net : 99; if (months % 3 === 2) { const t = (await ask('finances')).taxes; if (years0 < 3 && t.R < 12.5) for (const key of ['R', 'C', 'I']) await act('set_tax', { key, percent: Math.min(12.5, t[key] + 1) }); else if (net > s.yearly_expense * 0.35 && t.R > 9) for (const key of ['R', 'C', 'I']) await act('set_tax', { key, percent: t[key] - 0.5 }); if (s.funds < 600 && net < 0 && s.population > 150) await act('take_loan', { amount: 1500 }); }
  }
  const end = await ask('status'), diary = await ask('changes', { cursor }); return { reached: !!reached, months, population: end.population, best, funds: end.funds, approval: end.approval, unemployment: end.unemployment, date: end.date, cursor: diary.cursor, commands: sent.length, refused, sent, last };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const A = process.argv.slice(2), get = (k, d) => { const i = A.indexOf(`--${k}`); return i < 0 ? d : A[i + 1]; }, quiet = A.includes('--quiet'); let call;
  if (get('url')) call = async (name, input) => { const r = await fetch(`${get('url')}/api/commands/${name}`, { method: 'POST', headers: { authorization: `Bearer ${get('token', process.env.POGGIOMARE_TOKEN)}`, 'content-type': 'application/json', 'x-poggiomare-client': 'sindaco-di-prova' }, body: JSON.stringify(input || {}) }); if (r.status === 429) { await new Promise(q => setTimeout(q, 1100)); return call(name, input); } return r.json(); };
  else { const { CityApi } = await import('../src/api/index.js'), api = new CityApi(null, { actor: 'sindaco di prova' }); call = (n, i) => api.call(n, i); }
  const t = performance.now(), r = await playMayor(call, { goal: +get('goal', 2000), years: +get('years', 20), hold: +get('hold', 6), start: { size: get('size', 'medium'), seed: get('seed', 'levante'), year: +get('year', 1950), name: 'Borgo Prova' }, log: quiet ? undefined : m => console.log(m) });
  delete r.sent; console.log(JSON.stringify({ ...r, seconds: Math.round((performance.now() - t) / 1000) }, null, 1)); process.exit(r.reached ? 0 : 1);
}

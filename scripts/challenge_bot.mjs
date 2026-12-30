// A player without a model, to try scripts/challenge_run.mjs: two or three simple styles that reach the city only through the door for programs, like anybody else.
// usage: POGGIOMARE_SERVER=… POGGIOMARE_KEY=… node scripts/challenge_bot.mjs [idle | fixer | builder] [--months N]
//   idle: lets the days go by. fixer: does what `problems` suggests, worst first. builder: the same, and opens a block of homes whenever they are wanted and there is money.
import { remote, whereTo, ask as first } from '../bin/lib/client.mjs';
const A = process.argv.slice(2), k = A.indexOf('--months'), months = k >= 0 ? +A.splice(k, 2)[1] : Infinity, style = A[0] || 'fixer', back = remote(whereTo({})), why = 'Regole semplici, nessun modello';
/** The server gives everybody so much work a minute: who has asked too much waits, it is not a mistake. */
const ask = async (...a) => { for (let k = 0; ; k++) { const r = await first(...a); if (r.error?.code !== 'busy' || k > 30) return r; await new Promise(ok => setTimeout(ok, 5000)); } };
const call = async (name, input = {}) => ask(back, name, name === 'advance' || !['build', 'batch', 'set_tax', 'set_option', 'take_loan'].includes(name) ? input : { ...input, why }); await call('set_option', { option: 'autoBudget', value: true }); const waiting = new Map();
for (let t = 0; t < months; t++) {
  const c = await call('challenge'); if (!c.ok || c.data.done) { console.log(c.ok ? `finita: ${c.data.score} punti` : c.error.message); break; }
  if (style !== 'idle') {
    const s = style === 'builder' ? await call('status') : {}, p = t % 2 ? {} : await call('problems'); let left = 8; for (const q of p.data?.problems || []) for (const f of (q.fixes || []).slice(0, 1)) { const key = JSON.stringify([f.command, f.input]); if (left <= 0 || waiting.get(key) > t) continue; left--; const r = await ask(back, f.command, { ...f.input, why }); waiting.set(key, t + (r.ok ? 2 : 8)); }
    if (style === 'builder' && s.data?.demand_percent && s.data.funds > 3000) { const D = s.data.demand_percent, [tool] = [['z_rl', D.R], ['z_il', D.I], ['z_cl', D.C]].sort((a, b) => (b[1] || 0) - (a[1] || 0))[0]; const at = await call('sites', { area: [7, 7] }), q = at.data?.sites?.[0]; if (q && !waiting.has(`${q.x0},${q.y0}`)) { waiting.set(`${q.x0},${q.y0}`, 1e9); const { x0: x, y0: y } = q; await call('batch', { on_error: 'continue', jobs: [{ command: 'build', input: { tool: 'road', x0: x, y0: y, x1: x + 6, y1: y } }, { command: 'build', input: { tool: 'road', x0: x, y0: y + 6, x1: x + 6, y1: y + 6 } }, { command: 'build', input: { tool, x0: x, y0: y + 1, x1: x + 6, y1: y + 5 } }] }); } }
  }
  const r = await call('advance', { days: 30, why }); if (!r.ok) { console.log(r.error.message); break; } if (r.data.days_left) await call('advance', { days: r.data.days_left, why });
}

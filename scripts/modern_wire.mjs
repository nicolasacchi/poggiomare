// Connects src/core/modern to the rest of the core. Every edit is an exact, small replacement: an edit already in place is skipped, one whose anchor is gone
// is reported and nothing is written. usage: node scripts/modern_wire.mjs [project folder=.] [--write]     (without --write it only checks)
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

/** [file, mark that proves the edit is there, text to find, text to put in its place] */
export const EDITS = [
  // --- catalogue
  ['src/core/model.js', 'MODERN_INPUTS', 'export const FLORIN_DAYS = 100,', 'import { MODERN_INPUTS } from \'./modern/definitions.js\';\nexport const FLORIN_DAYS = 100,'],
  ['src/core/model.js', '...MODERN_INPUTS', '\n};\n\n// --- lots built by private citizens', '\n  ...MODERN_INPUTS, // the contemporary city, see modern/definitions.js\n};\n\n// --- lots built by private citizens'],
  ['src/core/catalog.js', 'modern/definitions.js', 'import { GREAT,', 'import { modernBuildings, MODERN_ORDINANCES, MODERN_OVERLAYS } from \'./modern/definitions.js\';\nimport { GREAT,'],
  ['src/core/catalog.js', '...modernBuildings(B)', '  // --- honours: one each', '  ...modernBuildings(B),\n  // --- honours: one each'],
  ['src/core/catalog.js', '...MODERN_ORDINANCES', '\n];\nexport const DISASTERS', '\n  ...MODERN_ORDINANCES,\n];\nexport const DISASTERS'],
  ['src/core/catalog.js', '...MODERN_OVERLAYS', 'waste:\'Rifiuti\',\n};', 'waste:\'Rifiuti\',\n  ...MODERN_OVERLAYS,\n};'],
  // --- one place for every constant effect
  ['src/core/sim/shared.js', 'state.modern?.fx', '  for (const o of ORDINANCES) if (state.ordinances[o.id]', '  for (const k in state.modern?.fx) out[k] = (out[k] || 0) + state.modern.fx[k];\n  for (const o of ORDINANCES) if (state.ordinances[o.id]'],
  // --- electricity
  ['src/core/sim/power.js', 'modern?.output', '  return d.power * (b.legacy || 1) * Math.max(0, k);', '  return d.power * (b.legacy || 1) * Math.max(0, k) * (sim.modern?.output(b, w.wind) ?? 1);'],
  ['src/core/sim/power.js', 'modern?.load', '* climate * Math.max(0.3, 1 + sim.fx.power);', '* climate * Math.max(0.3, 1 + sim.fx.power) * (sim.modern?.load(b, d) ?? 1);'],
  ['src/core/sim/power.js', 'wave|tidal|offshore', '/^pp_(solar|wind|wave|tidal)$/', '/^pp_(solar|wind|wave|tidal|offshore)$/'],
  ['src/core/demo.js', 'eveningPeak(year)', 'let need = town.length * 16.5;', 'let need = town.length * 16.5 * eveningPeak(year);'],
  ['src/core/demo.js', 'modern/energy.js', 'import ', 'import { eveningPeak } from \'./modern/energy.js\';\nimport '],
  // --- the calendar
  ['src/core/sim/index.js', 'modern/index.js', 'import { weatherDay } from \'./weather.js\';', 'import { weatherDay } from \'./weather.js\';\nimport { Modern } from \'../modern/index.js\';'],
  ['src/core/sim/index.js', 'new Modern(', '    this.tasks = []; this.current = null;', '    this.modern = new Modern(this.game);\n    this.tasks = []; this.current = null;'],
  ['src/core/sim/index.js', 'this.modern.daily()', 'run(() => { weatherDay(this);', 'run(() => { weatherDay(this); this.modern.daily();'],
  ['src/core/sim/index.js', 'this.modern.month()', 'run(() => this.census());', 'run(() => this.census()); run(() => this.modern.month());'],
  ['src/core/sim/index.js', 'this.modern.settle(); this.drain(eco', 'this.drain(eco.projectTask(this)); eco.publishBudget(this); eco.rateCredit(this); this.census();', 'this.modern.settle(); this.drain(eco.projectTask(this)); eco.publishBudget(this); eco.rateCredit(this); this.census();'],
  ['src/core/sim/index.js', 'this.modern.settle(); this.monthlyFactors(true)', 'this.growth.refill(); this.refreshBudget();', 'this.growth.refill(); this.modern.settle(); this.monthlyFactors(true); this.refreshBudget();'],
  ['src/core/sim/index.js', 'this.modern.restore()', '    this.dirtyUtilities = false;\n  }\n}', '    this.dirtyUtilities = false; this.modern.restore();\n  }\n}'],
  // --- money
  ['src/core/sim/economy.js', 'MODERN_LINES', 'import { defOf } from \'./shared.js\';', 'import { defOf } from \'./shared.js\';\nimport { MODERN_LINES } from \'../modern/definitions.js\';'],
  ['src/core/sim/economy.js', '...MODERN_LINES.income', 'grants: \'Contributi\' }', 'grants: \'Contributi\', ...MODERN_LINES.income }'],
  ['src/core/sim/economy.js', '...MODERN_LINES.expense', 'construction: \'Costruzioni\' }', '...MODERN_LINES.expense, construction: \'Costruzioni\' }'],
  ['src/core/sim/economy.js', 'd.dept ||', 'const deptOf = d => d.service', 'const deptOf = d => d.dept || (d.service'],
  ['src/core/sim/economy.js', '}[d.cat]);', 'waste: \'waste\' }[d.cat];', 'waste: \'waste\' }[d.cat]);'],
  ['src/core/sim/economy.js', 'modern?.bookYear', '  inc.grants = regionalAid(state);', '  inc.grants = regionalAid(state); sim.modern?.bookYear(inc, exp);'],
  // --- opinions, smoke, noise, buses, praise
  ['src/core/sim/approval.js', 'MODERN_ISSUES', 'export const ISSUES = {', 'import { MODERN_ISSUES } from \'../modern/definitions.js\';\nexport const ISSUES = {\n  ...MODERN_ISSUES,'],
  ['src/core/sim/approval.js', 'modern?.worries', '  let total = 0; for (const k in w) total += w[k];', '  Object.assign(w, sim.modern?.worries());\n  let total = 0; for (const k in w) total += w[k];'],
  ['src/core/sim/fields.js', 'modern?.fumes', '[2100, 0.12]], year);', '[2100, 0.12]], year) * (state.modern?.fumes ?? 1);'],
  ['src/core/sim/fields.js', 'modern?.noise', 'if (t) v -= t * 0.06;', 'if (t) v -= t * 0.06 * (state.modern?.noise ?? 1);'],
  ['src/core/sim/traffic.js', 'm_ebus: BUS', 't_bus: BUS }', 't_bus: BUS, m_ebus: BUS }'],
  ['src/core/sim/honours.js', '\'pp_offshore\'', '\'pp_deep\', \'pp_fusion\'', '\'pp_deep\', \'pp_fusion\', \'pp_offshore\', \'m_battery\''],
  // --- the measured promise of every ordinance (tests/sim-balance.test.js asks for one each)
  ['scripts/sim_policy.mjs', 'MODERN_LEVERS', 'import { demandTask }', 'import { MODERN_LEVERS } from \'../src/core/modern/levers.js\';\nimport { demandTask }'],
  ['scripts/sim_policy.mjs', '...MODERN_LEVERS', 'festa_lampare: [[\'approval\', 1], [\'tourism\', 1]],', 'festa_lampare: [[\'approval\', 1], [\'tourism\', 1]], ...MODERN_LEVERS,'],
];
/** Applies the edits to a folder. Returns {applied, present, missing}; writes only when nothing is missing. */
export function wire(root = '.', write = false) {
  const text = {}, applied = [], present = [], missing = [];
  for (const [file, mark, find, put] of EDITS) {
    const p = join(root, file); let s; try { s = text[p] ??= readFileSync(p, 'utf8'); } catch { missing.push(`${file}: il file non c'è`); continue; }
    if (s.includes(mark)) { present.push(`${file}: ${mark}`); continue; }
    const at = s.indexOf(find); if (at < 0 || (find !== 'import ' && s.indexOf(find, at + 1) >= 0)) { missing.push(`${file}: ${at < 0 ? 'manca' : 'compare più volte'} «${find.trim().slice(0, 70)}» (per ${mark})`); continue; }
    text[p] = s.slice(0, at) + put + s.slice(at + find.length); applied.push(`${file}: ${mark}`);
  }
  if (write && !missing.length) for (const p in text) writeFileSync(p, text[p]);
  return { applied, present, missing };
}
if (process.argv[1]?.endsWith('modern_wire.mjs')) {
  const args = process.argv.slice(2), write = args.includes('--write'), r = wire(args.find(a => !a.startsWith('--')) || '.', write);
  console.log(`${write && !r.missing.length ? 'fatte' : 'da fare'}: ${r.applied.length}, già presenti: ${r.present.length}, impossibili: ${r.missing.length}`); for (const m of r.missing) console.log('  ' + m); if (r.missing.length) process.exitCode = 1;
}

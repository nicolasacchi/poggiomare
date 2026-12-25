// Connects src/ui/modern to the interface. Exact, small replacements: one already in place is skipped; if a point cannot be found it is named and nothing is written.
// usage: node scripts/ui-modern-wire.mjs [project folder=.] [--check | --write] [--api]     (default: check. --api adds the two edits of docs/INTEGRAZIONE-API.md)
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
const add = (file, mark, find, text, after = false) => [file, mark, find, after ? find + text : text + find];
/** [file, mark that proves the edit is there, text to find (once), text to put in its place] */
export const EDITS = [
  // --- drawings and colour scales
  add('src/ui/icons.js', 'modern/glyphs.js', "import { s } from './dom.js';", "\nimport { GLYPHS, BUILDING_ICON } from './modern/glyphs.js';", true),
  add('src/ui/icons.js', '...GLYPHS', 'const P = {', '\n  ...GLYPHS, // the contemporary city', true),
  add('src/ui/icons.js', '...BUILDING_ICON', 'const BLD_ICON = {', ' ...BUILDING_ICON,', true),
  add('src/ui/mapdraw.js', 'modern/glyphs.js', "import { NET } from '../core/constants.js';", "\nimport { MODERN_MAPS } from './modern/glyphs.js';", true),
  add('src/ui/mapdraw.js', '...MODERN_MAPS', 'export const MAP_META = {', '\n  ...MODERN_MAPS,', true),
  add('src/ui/panels/places.js', 'modern/glyphs.js', "import { icon, weatherIcon } from '../icons.js';", "\nimport { MAP_ICON } from '../modern/glyphs.js';", true),
  add('src/ui/panels/places.js', '...MAP_ICON', 'const OV_ICON = {', ' ...MAP_ICON,', true),
  // --- windows
  add('src/ui/panels/index.js', 'modern/index.js', "import { api } from '../bridge.js';", "import { today } from '../modern/index.js';\n"),
  add('src/ui/panels/index.js', 'today, system', 'system, help]) reg(app)', 'today, '),
  add('src/ui/panels/places.js', 'app.today?.inspect', "      const sg = G().world.signs.find(s => s.x === x && s.y === y)", "      const inside = app.today?.inspect(x, y, w); if (inside) b.append(inside);\n"),
  add('src/ui/panels/places.js', "['today', ", "['La città', [", "['today', 'Città di oggi', 'hourcity'], ", true),
  add('src/ui/hud.js', "['today', ", "['advisors', 'bubble', 'Consiglieri']", "['today', 'hourcity', 'Città di oggi (Y)', 'opt'], "),
  add('src/ui/app.js', "KeyY: W('today')", "KeyB: W('budget')", "KeyY: W('today'), "),
  add('src/ui/panels/help.js', "['Y', 'Città di oggi']", "['M', 'Mappe'],", " ['Y', 'Città di oggi'],", true),
  // --- ordinances with their drawing and what they do over time; reach of signals and sockets
  add('src/ui/panels/money.js', 'modern/glyphs.js', "import { sum, netYear, running, annuity } from '../economy.js';", "\nimport { icon } from '../icons.js';\nimport { lawIcon } from '../modern/glyphs.js';", true),
  ['src/ui/panels/money.js', 'lawIcon(o)', 'toggle({ label: o.name, desc: lock ? `Disponibile dal ${o.year}` : o.desc,', "toggle({ label: h('span', { class: 'law' }, icon(lawIcon(o), 24), o.name), desc: lock ? `Disponibile dal ${o.year}` : o.then ? `${o.desc} ${o.then}` : o.desc,"],
  add('src/ui/catalogue.js', 'b.reach', "if (b.capacity) f.push(['Capienza'", "if (b.reach) f.push(['Arriva a', `${b.reach} caselle`]); "),
  // --- handbook
  add('src/ui/guide.js', 'modern/words.js', "import { HONOUR_POP, LEVELS } from '../core/honours.js';", "\nimport { MODERN_TOPICS, MODERN_TOPIC_OF } from './modern/words.js';", true),
  add('src/ui/guide.js', '...MODERN_TOPICS', '\n];\nconst flat = ', '\n  ...MODERN_TOPICS,'),
  add('src/ui/guide.js', '...MODERN_TOPIC_OF', 'export const TOPIC_OF = {', ' ...MODERN_TOPIC_OF,', true),
  ['src/ui/guide.js', 'crimine, affitti e molto altro', 'crimine e altri dodici', 'crimine, affitti e molto altro'],
];
/** The two edits of docs/INTEGRAZIONE-API.md, only with --api. */
export const API_EDITS = [
  add('src/main.js', "import('./ui/remote.js')", "  if (['low', 'medium', 'high', 'auto'].includes(q.get('quality')))", "  import('./ui/remote.js').then(m => m.installRemote(app)).catch(e => console.warn('comando esterno non disponibile', e));\n"),
  add('src/ui/panels/places.js', "['remote', ", "['help', 'Manuale', 'help']", "['remote', 'Comando esterno', 'bubble'], "),
];
/** Returns {applied, present, missing}; writes only when nothing is missing. */
export function wire(root = '.', write = false, edits = EDITS) {
  const text = {}, applied = [], present = [], missing = [];
  for (const [file, mark, find, put] of edits) {
    const p = join(root, file); let s; try { s = text[p] ??= readFileSync(p, 'utf8'); } catch { missing.push(`${file}: il file non c'è`); continue; }
    if (s.includes(mark)) { present.push(`${file}: ${mark}`); continue; }
    const at = s.indexOf(find); if (at < 0 || s.indexOf(find, at + 1) >= 0) { missing.push(`${file}: ${at < 0 ? 'manca' : 'compare più volte'} «${find.trim().slice(0, 80)}» (per ${mark})`); continue; }
    text[p] = s.slice(0, at) + put + s.slice(at + find.length); applied.push(`${file}: ${mark}`);
  }
  if (write && !missing.length) for (const p in text) writeFileSync(p, text[p]);
  return { applied, present, missing };
}
if (process.argv[1]?.endsWith('ui-modern-wire.mjs')) {
  const args = process.argv.slice(2), write = args.includes('--write'), r = wire(args.find(a => !a.startsWith('--')) || '.', write, args.includes('--api') ? [...EDITS, ...API_EDITS] : EDITS);
  console.log(`${write && !r.missing.length ? 'fatte' : 'da fare'}: ${r.applied.length}, già presenti: ${r.present.length}, impossibili: ${r.missing.length}`); for (const m of r.missing) console.log('  ' + m); if (r.missing.length) process.exitCode = 1;
}

// The few edits that connect src/render/modern/ to the older drawing code, written down once.
//   node scripts/render_modern_wiring.mjs --check   says which are in place and which can be applied
//   node scripts/render_modern_wiring.mjs --apply   writes them (only the missing ones; running it twice changes nothing)
// The bench of the contemporary town (scripts/render_modern_server.mjs) applies them in memory, so it always shows the wired result.
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const top = s => ({ at: /^import .*\n/m, put: m => s + '\n' + m });
/** file, id = text that proves the edit is there, at = where, put = what the match becomes. */
export const WIRING = [
  { file: 'src/render/models.js', id: "from './modern/buildings.js'", ...top("import { MODERN_MODELS } from './modern/buildings.js';\nimport { stillParts } from './modern/still.js';") },
  { file: 'src/render/models.js', id: '...MODERN_MODELS', at: /const SPECIAL = \{/, put: m => m + ' ...MODERN_MODELS,' },
  { file: 'src/render/models.js', id: 'stillParts(b, type)', at: /  const q = b\.geometry\(\);/, put: m => '  if (still) stillParts(b, type);\n' + m },
  { file: 'src/render/models_move.js', id: "from './modern/vehicles.js'", ...top("import { MODERN_MOVE } from './modern/vehicles.js';") },
  { file: 'src/render/models_move.js', id: 'Object.assign(MOVE, MODERN_MOVE)', at: /export function moveGeometry/, put: m => 'Object.assign(MOVE, MODERN_MOVE);\n' + m },
  { file: 'src/render/sprites.js', id: "from './modern/vehicles.js'", ...top("import { MODERN_FOOT } from './modern/vehicles.js';") },
  { file: 'src/render/sprites.js', id: '...MODERN_FOOT', at: /const FOOT = \{/, put: m => m + ' ...MODERN_FOOT,' },
  { file: 'src/render/buildings.js', id: "from './modern/buildings.js'", ...top("import { MODERN_COAST } from './modern/buildings.js';") },
  { file: 'src/render/buildings.js', id: '...MODERN_COAST', at: /FACE_WATER = new Set\(\[/, put: m => m + '...MODERN_COAST, ' },
  { file: 'src/render/overlay.js', id: "from './modern/overlay.js'", ...top("import { MODERN_LEGENDS, modernField } from './modern/overlay.js';") },
  { file: 'src/render/overlay.js', id: '...MODERN_LEGENDS', at: /export const LEGENDS = \{/, put: m => m + ' ...MODERN_LEGENDS,' },
  { file: 'src/render/overlay.js', id: 'modernField(w, id)', at: /v = w\[l\.field\]\[i\]/, put: () => 'v = (l.modern ? modernField(w, id) : w[l.field])?.[i] ?? 0' },
  { file: 'src/render/traffic.js', id: 'this.modern?.vehicle(i)', at: /const hw = v & NET\.HIGHWAY; this\.cars\.push\(/, put: m => "const now = this.modern?.vehicle(i); if (now) { kind = now.kind; c = now.tint; } " + m },
  { file: 'src/render/traffic.js', id: 'now ? now.L :', at: /L: kind === 'bus' \?/, put: () => "L: now ? now.L : kind === 'bus' ?" },
  { file: 'src/render/traffic.js', id: '(now?.v ?? 1)', at: /v: \.75 \+ R\(\) \* \.35, lane/, put: () => 'v: (.75 + R() * .35) * (now?.v ?? 1), lane' },
  { file: 'src/render/traffic.js', id: 'this.modern?.ferry', at: /mv\.get\(kind, pick\(\[0xe58a3a, 0xc4452f, 0x3aa39b/, put: () => "mv.get(kind === 'ferry' ? this.modern?.ferry ?? kind : kind, pick([0xe58a3a, 0xc4452f, 0x3aa39b" },
  { file: 'src/render/view.js', id: "from './modern/index.js'", ...top("import { Modern } from './modern/index.js';") },
  { file: 'src/render/view.js', id: 'new Modern(this)', at: /this\.traffic = new Traffic\([^)]*\);/, put: m => m + ' this.modern = this.traffic.modern = new Modern(this);' },
  { file: 'src/render/view.js', id: 'this.modern.update(', at: /this\.traffic\.update\(dt, this\.rig, st\);/, put: m => m + ' this.modern.update(dt, this.rig, st);' },
  { file: 'src/render/view.js', id: "'Arredo le strade'", at: /( *)\{ label: 'Accendo le luci'/, put: m => "      { label: 'Arredo le strade', weight: 90, run: function* () { this.modern.look(); yield* this.modern.steps(); }.bind(this) },\n" + m },
  { file: 'src/render/view.js', id: 'this.modern.details.mesh', at: /\[\.\.\.this\.flora\.draws, this\.movers\.mesh/, put: m => m + ', this.modern.details.mesh' },
  { file: 'src/render/view.js', id: "'modern', 'icons'", at: /for \(const k of \['icons'/, put: () => "for (const k of ['modern', 'icons'" },
];
/** Returns { code, done, missing } for the text of one file. */
export function wire(file, code) { const done = [], missing = []; for (const e of WIRING) { if (e.file !== file || code.includes(e.id)) continue; let ok = false; code = code.replace(e.at, m => { ok = true; return e.put(m); }); (ok ? done : missing).push(e.id); } return { code, done, missing }; }
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), apply = process.argv.includes('--apply'); let bad = 0;
  for (const file of new Set(WIRING.map(e => e.file))) { const p = path.join(root, file), r = wire(file, fs.readFileSync(p, 'utf8')), all = WIRING.filter(e => e.file === file).length; console.log(`${file}: ${all - r.done.length - r.missing.length} in place, ${r.done.length} ${apply ? 'applied' : 'to apply'}${r.missing.length ? ', NOT FOUND: ' + r.missing.join(' | ') : ''}`); bad += r.missing.length; if (apply && r.done.length) fs.writeFileSync(p, r.code); }
  process.exitCode = bad ? 1 : 0;
}

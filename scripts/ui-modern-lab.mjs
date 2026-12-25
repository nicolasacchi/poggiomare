// A throw-away copy of the project with every wiring applied in the order of docs/INTEGRAZIONE-INTERFACCIA.md. The tree it starts from is only read.
// usage: node scripts/ui-modern-lab.mjs            prints the folder; remove it when done
import { cpSync, mkdtempSync, symlinkSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join, resolve, dirname, relative } from 'node:path'; import { fileURLToPath } from 'node:url'; import { execFileSync } from 'node:child_process';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..'), lab = mkdtempSync(join(tmpdir(), 'poggiomare-')), skip = new Set(['.git', 'dist', 'shots', 'node_modules']);
cpSync(root, lab, { recursive: true, filter: s => !skip.has(relative(root, s).split('/')[0]) }); symlinkSync(join(root, 'node_modules'), join(lab, 'node_modules'));
for (const a of [['scripts/modern_wire.mjs', '.', '--write'], ['scripts/render_modern_wiring.mjs', '--apply'], ['scripts/ui-modern-wire.mjs', '.', '--write', '--api'], ['scripts/model_table.mjs', '--write']]) console.error('$ node ' + a.join(' ') + '\n' + execFileSync('node', a, { cwd: lab, encoding: 'utf8' }).trim());
console.log(lab);

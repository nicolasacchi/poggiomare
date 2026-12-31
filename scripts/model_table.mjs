// Recomputes the catalogue from the economic model. Without arguments prints the table; --write puts it in DESIGN.md between its markers.
import { readFileSync, writeFileSync } from 'node:fs';
import { modelTable } from './lib/table.mjs';
const text = modelTable();
if (process.argv.includes('--write')) {
  const f = new URL('../DESIGN.md', import.meta.url), s = readFileSync(f, 'utf8'), a = '<!-- table:start -->', b = '<!-- table:end -->', i = s.indexOf(a), j = s.indexOf(b);
  if (i < 0 || j < i) throw new Error('DESIGN.md has lost the markers of the table');
  writeFileSync(f, s.slice(0, i + a.length) + '\n' + text + '\n' + s.slice(j)); console.log('DESIGN.md updated');
} else console.log(text);

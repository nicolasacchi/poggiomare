// Recomputes the catalogue from the economic model. Without arguments prints the table; --write puts it in DESIGN.md between its markers.
import { readFileSync, writeFileSync } from 'node:fs';
import { modelTable } from './lib/table.mjs';
const text = modelTable();
if (process.argv.includes('--write')) {
  const f = new URL('../DESIGN.md', import.meta.url), s = readFileSync(f, 'utf8'), a = '<!-- tabella:inizio -->', b = '<!-- tabella:fine -->', i = s.indexOf(a), j = s.indexOf(b);
  if (i < 0 || j < i) throw new Error('DESIGN.md non ha i segnaposto della tabella');
  writeFileSync(f, s.slice(0, i + a.length) + '\n' + text + '\n' + s.slice(j)); console.log('DESIGN.md aggiornato');
} else console.log(text);

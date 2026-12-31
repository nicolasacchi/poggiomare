// Rewrites the list of commands inside docs/API.md, between its two markers: which there are and what they take comes from the list the server gives to programs, the words from scripts/lib/api_english.mjs.
// Usage: node scripts/api_docs.mjs [--check | --marks]. --check: only says whether the file is up to date. --marks: the new fingerprints, to copy into api_english.mjs once a translation has been read again.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { listed } from '../server/commands.mjs';
import { ENGLISH, FEW, fieldsOf, staleMarks, troubles } from './lib/api_english.mjs';

const KIND = { integer: 'integer', number: 'number', string: 'text', boolean: 'true or false', array: 'list', object: 'object', null: 'null' };
const cell = t => String(t).replace(/\|/g, '\\|').replace(/\s+/g, ' ').trim(), kindOf = p => (p.enum ? (p.enum.length <= FEW ? p.enum.map(v => `\`${v}\``).join(' ') : 'name') : [p.type].flat().map(t => KIND[t]).join(', '));
/** One line of the table of a command. */
const row = (c, e) => ([k, p]) => `| \`${k}\`${c.input.required?.includes(k) ? ' (needed)' : ''} | ${cell(e.fields[k])} | ${cell(kindOf(p))}${p.minimum !== undefined && p.maximum !== undefined ? ` from ${p.minimum} to ${p.maximum}` : ''}${p.default !== undefined ? `, default ${cell(JSON.stringify(p.default))}` : ''} |`;
const card = (c, e, fields = fieldsOf(c)) => `#### \`${c.name}\` ${e.title}\n\n${e.description}${c.danger ? ' **Always waits for the yes of a person.**' : ''}\n${fields.length ? `\n| Field | What | Values |\n|---|---|---|\n${fields.map(row(c, e)).join('\n')}\n` : '\nNo fields.\n'}${c.example ? `\nExample: \`do ${c.name} '${JSON.stringify(c.example)}'\`\n` : ''}`;
export function commandList(commands = listed(), english = ENGLISH) {
  const part = kind => commands.filter(c => c.kind === kind).map(c => card(c, english[c.name])).join('\n'); return `### Observing\n\n${part('read')}\n### Acting\n\nEach of them also takes \`why\` and \`propose\`.\n\n${part('write')}`;
}
// tests/api-commands.test.js looks for the first words of START
export const START = '<!-- comandi: written by scripts/api_docs.mjs -->', END = '<!-- fine comandi -->', FILE = fileURLToPath(new URL('../docs/API.md', import.meta.url));
/** The document with the list as it is now. What is outside the markers is written by hand and stays. */
export function rewritten(old, list = commandList()) { const a = old.indexOf(START), b = old.indexOf(END); if (a < 0 || b < a) throw new Error(`docs/API.md has lost a marker: it needs ${START} and then ${END}`); return `${old.slice(0, a + START.length)}\n\n${list}\n${old.slice(b)}`; }

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (process.argv.includes('--marks')) { console.log(Object.entries(staleMarks(listed())).map(([k, v]) => `${k}: '${v}'`).join('\n') || 'Every fingerprint is up to date'); process.exit(0); }
  const bad = troubles(listed()); if (bad.length) { console.error(`docs/API.md has not been touched. First put this right in scripts/lib/api_english.mjs:\n${bad.map(t => `  ${t}`).join('\n')}`); process.exit(1); }
  const old = readFileSync(FILE, 'utf8'), now = rewritten(old); if (process.argv.includes('--check')) { console.log(old === now ? 'docs/API.md is up to date' : 'docs/API.md has to be written again: node scripts/api_docs.mjs'); process.exit(old === now ? 0 : 1); }
  writeFileSync(FILE, now); console.log(`${listed().length} commands written in docs/API.md`);
}

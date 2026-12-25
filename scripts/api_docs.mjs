// Rewrites the list of commands inside docs/API.md from the registry, between its two markers. Usage: node scripts/api_docs.mjs [--check]
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { CityApi } from '../src/api/index.js';
const cell = t => String(t).replace(/\|/g, '\\|').replace(/\s+/g, ' ').trim(), kindOf = p => (p.enum ? (p.enum.length <= 8 ? p.enum.map(v => `\`${v}\``).join(' ') : 'nome') : { integer: 'intero', number: 'numero', string: 'testo', boolean: 'sì o no', array: 'lista', object: 'oggetto' }[p.type] || '');
export function commandList() {
  const all = CityApi.describe(), part = (title, kind) => `### ${title}\n\n${all.filter(c => c.kind === kind).map(c => `#### \`${c.name}\` ${c.title}\n\n${c.description}${c.danger ? ' **Nella città di una persona chiede sempre la sua approvazione.**' : ''}\n${Object.keys(c.input.properties).length ? `\n| Campo | Che cosa | Valori |\n|---|---|---|\n${Object.entries(c.input.properties).map(([k, p]) => `| \`${k}\`${c.input.required?.includes(k) ? ' (serve)' : ''} | ${cell(p.description || '')} | ${cell(kindOf(p))}${p.minimum !== undefined && p.maximum !== undefined ? ` da ${p.minimum} a ${p.maximum}` : ''}${p.default !== undefined ? `, se manca ${cell(JSON.stringify(p.default))}` : ''} |`).join('\n')}\n` : '\nNessun campo.\n'}${c.example ? `\nEsempio: \`do ${c.name} '${JSON.stringify(c.example)}'\`\n` : ''}`).join('\n')}`;
  return `${part('Osservare', 'read')}\n${part('Agire', 'write')}`;
}
export const START = '<!-- comandi: scritto da scripts/api_docs.mjs -->', END = '<!-- fine comandi -->';
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const file = fileURLToPath(new URL('../docs/API.md', import.meta.url)), old = readFileSync(file, 'utf8'), now = `${old.slice(0, old.indexOf(START) + START.length)}\n\n${commandList()}\n${old.slice(old.indexOf(END))}`;
  if (process.argv.includes('--check')) { console.log(old === now ? 'docs/API.md è aggiornato' : 'docs/API.md va riscritto: node scripts/api_docs.mjs'); process.exit(old === now ? 0 : 1); } writeFileSync(file, now); console.log(`${CityApi.describe().length} comandi scritti in docs/API.md`);
}

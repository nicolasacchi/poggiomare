// Writes the table of edits of docs/INTEGRAZIONE-CITTA.md from scripts/modern_wire.mjs, so that the two never disagree. usage: node scripts/modern_doc.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { EDITS } from './modern_wire.mjs';
const P = 'docs/INTEGRAZIONE-CITTA.md', s = readFileSync(P, 'utf8'), A = '<!-- modifiche:inizio -->', Z = '<!-- modifiche:fine -->', by = new Map(); for (const e of EDITS) (by.get(e[0]) || by.set(e[0], []).get(e[0])).push(e);
let out = ''; for (const [f, list] of by) out += `\n### \`${f}\`\n` + list.map(([, , find, put]) => `\nCercare:\n\n~~~js\n${find.replace(/^\n+|\n+$/g, '')}\n~~~\n\nSostituire con:\n\n~~~js\n${put.replace(/^\n+|\n+$/g, '')}\n~~~\n`).join('');
writeFileSync(P, s.slice(0, s.indexOf(A) + A.length) + '\n' + out + '\n' + s.slice(s.indexOf(Z)));

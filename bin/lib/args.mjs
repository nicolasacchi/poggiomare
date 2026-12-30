// Command line words into options and typed input. Fields are written as name=value; the schema of the command says what a value should be.
export class Usage extends Error {}
/** spec: { name: 'text' | 'flag' | 'many' }. A double dash ends the options. */
export function parse(argv, spec) {
  const o = {}, rest = []; for (let i = 0; i < argv.length; i++) {
    const a = argv[i]; if (a === '--') { rest.push(...argv.slice(i + 1)); break; } if (a === '-h') { o.help = true; continue; } if (!a.startsWith('--')) { rest.push(a); continue; }
    const eq = a.indexOf('='), k = a.slice(2, eq < 0 ? undefined : eq), t = Object.hasOwn(spec, k) ? spec[k] : null; if (!t) throw new Usage(`Opzione sconosciuta: --${k}. Opzioni: ${Object.keys(spec).map(q => `--${q}`).join(' ')}`);
    if (t === 'flag') { if (eq >= 0) throw new Usage(`--${k} non vuole un valore`); o[k] = true; continue; } const v = eq >= 0 ? a.slice(eq + 1) : argv[++i]; if (v === undefined) throw new Usage(`--${k} vuole un valore`); if (t === 'many') (o[k] ||= []).push(v); else o[k] = v;
  } return { options: o, rest };
}
const NEVER = new Set(['__proto__', 'constructor', 'prototype']);
const typed = (s, v) => {
  if (!s) { try { return JSON.parse(v); } catch { return v; } } const t = s.type; if (t === 'integer' || t === 'number') return v.trim() !== '' && Number.isFinite(+v) ? +v : v; if (t === 'boolean') return { true: true, si: true, 'sì': true, 1: true, on: true, false: false, no: false, 0: false, off: false }[v.toLowerCase()] ?? v; if (t === 'string') return v;
  if (t === 'array' && !/^\s*\[/.test(v)) return v.split(',').filter(q => q !== '').map(q => typed(s.items, q)); try { return JSON.parse(v); } catch { if ((t === undefined || Array.isArray(t) && t.includes('string')) && !/^\s*[[{]/.test(v)) return v; /* a field of more than one kind: a word is a word */ throw new Usage(`Non capisco «${v.slice(0, 60)}»: qui serve JSON`); }
};
/** ['tool=road','x0=3'] or ['{"tool":…}'] -> object. near.x=3 reaches inside an object. */
export function inputFrom(words, schema) {
  if (words.length === 1 && /^\s*\{/.test(words[0])) { try { return JSON.parse(words[0]); } catch (e) { throw new Usage(`JSON non valido: ${e.message}`); } } const out = {};
  for (const w of words) { const i = w.indexOf('='); if (i < 1) throw new Usage(`Scrivi i campi come nome=valore, non «${w.slice(0, 60)}». Campi: ${Object.keys(schema.properties || {}).join(', ') || 'nessuno'}`); const path = w.slice(0, i).split('.'), v = w.slice(i + 1); if (path.some(k => NEVER.has(k)) || path.length > 3) throw new Usage(`Campo non valido: ${w.slice(0, i)}`); let at = out, s = schema; for (const k of path.slice(0, -1)) { s = s?.properties?.[k]; if (at[k] === undefined) at[k] = {}; at = at[k]; if (at === null || typeof at !== 'object') throw new Usage(`Campo dato due volte: ${k}`); } const k = path.at(-1); at[k] = typed(s?.properties?.[k], v); }
  return out;
}
/** Words of a line typed by hand, with quotes. */
export function words(line) { const out = []; let t = '', q = null, any = false; for (const c of line) { if (q) { if (c === q) q = null; else t += c; } else if ((c === '"' || c === "'") && !t.includes('{') && !t.includes('[')) { q = c; any = true; } else if (/\s/.test(c) && (any || !/^[^=]*=?[{[]/.test(t))) { if (t || any) out.push(t); t = ''; any = false; } else t += c; } if (q) throw new Usage('Virgolette non chiuse'); if (t || any) out.push(t.trim()); return out; }

// A small validator for the subset of JSON Schema 2020-12 the registry uses. Every message says how to put things right.
const kind = v => (v === null ? 'null' : Array.isArray(v) ? 'array' : Number.isInteger(v) ? 'integer' : typeof v);
const NAMES = { string: 'un testo', integer: 'un numero intero', number: 'un numero', boolean: 'true o false', array: 'una lista', object: 'un oggetto' };
const show = v => { let t; try { t = JSON.stringify(v); } catch { t = String(v); } return (t ?? 'undefined').slice(0, 60); };

/** Edit distance, capped: used only to guess what the caller meant. */
export function distance(a, b) {
  a = a.slice(0, 40); b = b.slice(0, 40); let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) { const next = [i]; for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] !== b[j - 1])); row = next; }
  return row[b.length];
}
/** The closest names among the known ones, at most `n`. */
export function closest(word, list, n = 3) {
  const w = String(word).toLowerCase();
  return list.map(k => { const q = String(k).toLowerCase(); return [q.includes(w) || w.includes(q) ? 0.5 : distance(w, q), k]; }).filter(([d, k]) => d <= Math.max(2, String(k).length * 0.5)).sort((p, q) => p[0] - q[0]).slice(0, n).map(q => q[1]);
}

/** Returns { value, errors:[{path, message}] }. The value is a copy with defaults filled in; the input is never touched. */
export function validate(schema, input) {
  const errors = []; let budget = 20000;
  const bad = (path, message) => { if (errors.length < 8) errors.push({ path: path || '(radice)', message }); };
  const walk = (s, v, path, depth) => {
    if (--budget < 0 || depth > 12) { if (budget === -1 || depth > 12) bad(path, 'troppi dati annidati: semplifica la richiesta'); return undefined; }
    if (v === undefined) return s.default === undefined ? undefined : structuredClone(s.default);
    const types = s.type ? [s.type].flat() : null, k = kind(v);
    if (types && !types.includes(k) && !(k === 'integer' && types.includes('number'))) { bad(path, `serve ${types.map(t => NAMES[t] || t).join(' oppure ')}, non ${show(v)}`); return undefined; }
    if (k === 'number' && !Number.isFinite(v)) { bad(path, 'serve un numero finito'); return undefined; }
    if (s.enum && !s.enum.includes(v)) { const near = closest(v, s.enum); bad(path, `${show(v)} non è ammesso qui. ${near.length ? `Forse intendevi ${near.join(', ')}?` : ''} ${s.enum.length <= 14 ? `Valori ammessi: ${s.enum.join(', ')}.` : 'L\'elenco completo è nel comando catalog.'}`.replace(/\s+/g, ' ')); return undefined; }
    if (typeof v === 'number') { if (s.minimum !== undefined && v < s.minimum) { bad(path, `minimo ${s.minimum}, ricevuto ${v}`); return undefined; } if (s.maximum !== undefined && v > s.maximum) { bad(path, `massimo ${s.maximum}, ricevuto ${v}`); return undefined; } }
    if (typeof v === 'string') { if (s.maxLength !== undefined && v.length > s.maxLength) { bad(path, `al massimo ${s.maxLength} caratteri, ricevuti ${v.length}`); return undefined; } if (s.minLength && v.length < s.minLength) { bad(path, 'non può essere vuoto'); return undefined; } if (s.pattern && !new RegExp(s.pattern, 'u').test(v)) { bad(path, `forma non valida${s.description ? `: ${s.description}` : ''}`); return undefined; } }
    if (k === 'array') {
      if (s.maxItems !== undefined && v.length > s.maxItems) { bad(path, `al massimo ${s.maxItems} elementi, ricevuti ${v.length}: dividi la richiesta`); return undefined; } if (s.minItems && v.length < s.minItems) { bad(path, `servono almeno ${s.minItems} elementi`); return undefined; }
      return s.items ? v.map((q, i) => walk(s.items, q === undefined ? null : q, `${path}[${i}]`, depth + 1)) : structuredClone(v);
    }
    if (k === 'object') {
      const P = s.properties || {}, out = {};
      if (s.additionalProperties === false) for (const key of Object.keys(v)) if (!Object.hasOwn(P, key)) { const near = closest(key, Object.keys(P)), alias = s['x-alias'] && Object.hasOwn(s['x-alias'], key) && s['x-alias'][key]; bad(path ? `${path}.${key}` : key, `campo sconosciuto. ${alias ? `Usa ${alias}.` : near.length ? `Forse intendevi ${near.join(', ')}?` : Object.keys(P).length ? `Campi ammessi: ${Object.keys(P).join(', ')}.` : 'Questo comando non ha campi.'}`); }
      for (const key of s.required || []) if (!Object.hasOwn(v, key) || v[key] === undefined) bad(path ? `${path}.${key}` : key, `manca. ${P[key]?.description || ''}`.trim());
      for (const key of Object.keys(P)) { const q = walk(P[key], Object.hasOwn(v, key) ? v[key] : undefined, path ? `${path}.${key}` : key, depth + 1); if (q !== undefined) out[key] = q; }
      return out;
    }
    return v;
  };
  const value = walk(schema, input === undefined ? {} : input, '', 0);
  return { value, errors };
}

/** Range of the name of a tile: the land can grow to every side, so names may be negative. */
export const TILE = [-1024, 1535];
// Shorthands that keep the registry readable.
export const obj = (properties = {}, required = [], alias) => ({ type: 'object', properties, ...(required.length ? { required } : {}), additionalProperties: false, ...(alias ? { 'x-alias': alias } : {}) });
export const int = (description, minimum, maximum, def) => ({ type: 'integer', description, ...(minimum === undefined ? {} : { minimum }), ...(maximum === undefined ? {} : { maximum }), ...(def === undefined ? {} : { default: def }) });
export const real = (description, minimum, maximum, def) => ({ ...int(description, minimum, maximum, def), type: 'number' });
export const str = (description, extra = {}) => ({ type: 'string', description, ...extra });
export const pick = (description, values, def) => ({ type: 'string', description, enum: values, ...(def === undefined ? {} : { default: def }) });
export const flag = (description, def) => ({ type: 'boolean', description, ...(def === undefined ? {} : { default: def }) });
export const list = (items, description, maxItems, extra = {}) => ({ type: 'array', description, items, maxItems, ...extra });
/** What travels outside: the private hints are left at home. */
export const publicSchema = s => JSON.parse(JSON.stringify(s, (k, v) => (k === 'x-alias' ? undefined : v)));

// Keys for programs, and what a program may read of what people write (docs/COMUNE.md, 2.11). A key is shown once and kept as a hash. It never carries a power of its own: at every command it can do
// what its departments allow among those its maker still holds (Council.power).
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { DEPT_IDS } from '../src/core/council/departments.js';
import { MODES } from '../src/core/council/council.js';
import { ready } from '../src/core/life/index.js';
import { cleanLine } from '../src/net/city-protocol.js';

export const DAY = 864e5, KEY_DAYS = 30, MOST_CEILING = 1e9;
export const mark = t => createHash('sha256').update(String(t)).digest('base64url');
export const same = (a, b) => typeof a === 'string' && typeof b === 'string' && a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b)), secret = () => randomBytes(16).toString('base64url');
export const isFlorins = v => Number.isFinite(v) && v >= 0 && v <= MOST_CEILING;

/** A new key from what the page asks, or a text that says what is wrong. held: departments its maker holds now; plots: districts entrusted to him, or true for whoever has them all (docs/VITA.md, 1.6). { key, kept }: the first is shown and forgotten, the second goes on disk. */
export function newKey({ depts, areas, model, mode = 'propone', ceiling, days = KEY_DAYS } = {}, { name, by, held, plots = [], now, most }) {
  if (!Number.isInteger(days) || days < 1 || days * DAY > most) return 'Una chiave vale da 1 a 180 giorni.'; if (!MODES.includes(mode)) return 'Scegli guarda, propone o agisce.';
  if (areas !== undefined && ready('districts')) {
    if (!Array.isArray(areas) || !areas.length || areas.length > 32 || !areas.every(d => Number.isInteger(d) && d > 0 && d < 256)) return 'Indica almeno un quartiere.'; if (plots !== true && areas.some(d => !plots.includes(d))) return 'Puoi affidare solo i quartieri che tieni tu.'; depts ??= [];
  } else areas = undefined; if (model !== undefined) { model = ready('challenge') && typeof model === 'string' ? cleanLine(model, 40) || undefined : undefined; }
  if (depts !== undefined && !(Array.isArray(depts) && (depts.length || areas) && depts.every(d => DEPT_IDS.includes(d)))) return 'Indica almeno un settore.'; const list = depts ? DEPT_IDS.filter(d => depts.includes(d)) : [...held]; if (!list.length && !areas) return 'Non hai settori da affidare.'; if (list.some(d => !held.includes(d))) return 'Puoi affidare solo i settori che tieni tu.';
  if (ceiling !== undefined && ceiling !== null && !isFlorins(ceiling)) return 'Il tetto è un numero di fiorini al mese.'; if (mode === 'agisce' && !isFlorins(ceiling)) return 'Per agire da sola una chiave ha bisogno di un tetto di spesa al mese.';
  const key = `pgm_${secret()}`; return { key, kept: { id: secret().slice(0, 8), mark: mark(key), by, name, depts: list, ...(areas ? { areas: [...new Set(areas)] } : {}), ...(model ? { model } : {}), mode, ...(isFlorins(ceiling) ? { ceiling: Math.round(ceiling) } : {}), at: now, until: now + days * DAY } };
}
/** A key as the rest of the server sees it. Those made before the departments have all of them, and may only propose. */
export const kept = ({ mark: _, ...k }) => ({ ...k, depts: Array.isArray(k.depts) ? k.depts : DEPT_IDS, mode: MODES.includes(k.mode) ? k.mode : 'propone' });
/** Who holds this key now, or null: wrong, expired, revoked, of who is no longer in the city, or of a city closed to guests, are all the same. role(meta, id): what a person is there. */
export function holderIn(metas, key, now, role) {
  if (typeof key !== 'string' || !/^pgm_[A-Za-z0-9_-]{22}$/.test(key)) return null; const k = mark(key); let found = null;
  for (const [id, m] of metas) for (const q of m.keys || []) if (same(q.mark, k)) { const r = role(m, q.by); found = q.until > now && (r === 'mayor' || r === 'member') ? { city: id, key: q.id, actor: { id: `k${q.id}`, name: q.name, role: 'key', key: q.id } } : null; } return found;
}

// ---- texts written by others, on their way to a program: never outside `said`
/** Where people write: { text: who }. Longer texts first, so that a name inside a message does not break it. */
export class Voices {
  constructor() { this.map = new Map(); }
  add(text, by) { const t = typeof text === 'string' ? text.trim() : ''; if (t.length > 1 && !this.map.has(t)) this.map.set(t, by || ''); return this; }
  /** Who wrote something of this text, or null. A short name counts only as a whole word. One word alone, inside a sentence of the game, stays there: it can order nothing, and a key called «acqua» would take every sentence about water. */
  in(text) { for (const [t, by] of this.map) { if (t.length <= 20 && !/[^\p{L}\p{N}_-]/u.test(t) && text.trim() !== t) continue; let i = text.indexOf(t); while (i >= 0) { if (t.length > 12 || !(/[\p{L}\p{N}]/u.test(text[i - 1] || ' ') || /[\p{L}\p{N}]/u.test(text[i + t.length] || ' '))) return { by }; i = text.indexOf(t, i + 1); } } return null; }
}
export const said = (by, text) => ({ ...(by ? { by: cleanLine(by, 60) } : {}), text: cleanLine(text, 240) });
/**
 * A copy of an answer in which every text that holds the words of somebody has moved into `said`: { by, text } beside the other fields, or a list of them when there is more than one, each with `of`, the field it was.
 * A name used as a field ( { "Marta": 3 } ) becomes a line of a list.
 */
export function apart(v, voices, depth = 0) {
  if (typeof v === 'string') { const w = voices.in(v); return w ? { said: said(w.by, v) } : v; } if (v === null || typeof v !== 'object' || depth > 14) return v; if (Array.isArray(v)) return v.map(q => apart(q, voices, depth + 1));
  const keys = Object.keys(v); if (keys.some(k => k !== 'said' && voices.in(k))) return keys.map(k => { const w = voices.in(k), q = apart(v[k], voices, depth + 1); return w ? { said: said(w.by, k), of: q } : { name: k, of: q }; });
  const out = {}, told = []; for (const k of keys) { const q = v[k]; if (k === 'said') { told.push(...(Array.isArray(q) ? q : [typeof q === 'string' ? said('', q) : q])); continue; } const w = typeof q === 'string' ? voices.in(q) : null; if (w) told.push({ of: k, ...said(w.by, q) }); else out[k] = apart(q, voices, depth + 1); }
  if (told.length) out.said = told.length === 1 ? told[0] : told; return out;
}
/** A line of the logbook: who did it, the reason he gave, and the message itself when it is one. */
export function lineApart({ actor, why, by, ...e }, voices, own) {
  const mine = actor === own; if (mine) return apart({ ...e, by_you: true }, voices); if (!actor) return apart(e, voices); const note = e.kind === 'note'; if (note) { const { text, ...rest } = e; return { ...apart(rest, voices), said: said(actor, text) }; }
  const line = apart(e, voices), text = [why, ...(line.said ? [line.said].flat().map(q => q.text) : [])].filter(Boolean).join(' - '); return { ...line, said: said(actor, text) };
}

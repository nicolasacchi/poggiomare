// The cities of before lived in the browser. Here they are brought to the server, one at a time and never deleted: each goes through the same door as an exported file, the server answers
// with the digest of what it has read, and only when it is the one computed here the city counts as brought over (docs/COMUNE.md, 3.3).
import { listSaves, getSave, wrapExport, FILM } from './store.js';
const MARKS = 'poggiomare.portate';

/** Pure: saves of the same city together, the newest first; cities by their newest save. list: what listSaves() gives, with `key`. */
export function groupSaves(list) {
  const m = new Map(); for (const r of [...list].sort((a, b) => b.saved - a.saved)) { if (!m.has(r.key)) m.set(r.key, []); m.get(r.key).push(r); } return [...m].map(([key, saves]) => ({ key, name: saves[0].meta.name, newest: saves[0], older: saves.slice(1) }));
}
/** Pure: what happened to a city since it was brought over. 'new' never, 'done' nothing, 'later' it went on afterwards in an old page. */
export const stateOf = (group, marks) => { const m = marks[group.key]; return !m ? 'new' : group.newest.saved > m.saved ? 'later' : 'done'; };
export function readMarks(store = globalThis.localStorage) { try { const o = JSON.parse(store.getItem(MARKS)); return o && typeof o === 'object' && !Array.isArray(o) ? o : {}; } catch { return {}; } }
const writeMark = (key, m, store = globalThis.localStorage) => { try { store.setItem(MARKS, JSON.stringify({ ...readMarks(store), [key]: m })); } catch { /* it will be offered again, and the server knows it already */ } };

export async function gzip(text) { return new Response(new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer(); }

/** Every old city of this browser: [{ key, name, newest, older, state }]. */
export async function oldCities() {
  const list = await listSaves(), marks = readMarks(); return groupSaves(list).map(g => ({ ...g, state: stateOf(g, marks) }));
}
const nap = ms => new Promise(r => setTimeout(r, ms));
/**
 * One city, already read: { ok, card, known } or { ok: false, text }. digest(data): the picture this page has of it. The server takes three cities a minute: when it says to wait, we wait and try again.
 * say(text): what is happening. The save itself is only read.
 */
export async function bringOne(server, data, { digest, say = () => {}, patience = 8, sleep = nap } = {}) {
  let mine; try { mine = await digest(data); } catch { return { ok: false, code: 'broken', text: 'Il file è rovinato o viene da una versione incompatibile.' }; }
  const gz = await gzip(data[FILM] ? wrapExport(data, data[FILM]) : JSON.stringify(data)); let r; for (let k = 0; ; k++) { r = await server.bring(gz); if (r.ok || !r.error.wait || k >= patience) break; say('Il server accetta tre città al minuto: aspetto il mio turno.'); await sleep(Math.min(30000, r.error.wait)); }
  if (!r.ok) return { ok: false, code: r.error.code, text: r.error.text }; if (r.data.digest !== mine) return { ok: false, code: 'digest', card: r.data, text: 'La copia arrivata sul server non è uguale a questa. La città resta anche qui.' };
  return { ok: true, card: r.data, known: !!r.data.known };
}
/** The saves of one city: the newest becomes the city. onlyNewest is what is offered; the older ones can be sent too, each as a city of its own. */
export async function bringGroup(server, group, { all = false, store, read = async id => (await getSave(id))?.data, ...more } = {}) {
  const out = []; for (const s of all ? [group.newest, ...group.older] : [group.newest]) { const data = await read(s.id); if (!data?.state) { out.push({ ok: false, code: 'broken', text: 'Questo salvataggio è rovinato e non si apre.', save: s }); continue; } const r = await bringOne(server, data, more); out.push({ ...r, save: s }); if (r.ok && s === group.newest) writeMark(group.key, { saved: s.saved, city: r.card.id }, store); if (!r.ok && ['away', 'expired', 'full'].includes(r.code)) break; }
  return out;
}

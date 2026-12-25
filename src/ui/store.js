// Persistence: IndexedDB for cities (in-memory fallback), localStorage for preferences.
import { cleanText, num } from './dom.js';
const DB = 'poggiomare', ST = 'cities';
export const MAX_IMPORT = 40 * 1024 * 1024;
export const DEFAULTS = {
  quality: 'auto', master: 0.8, music: 0.5, sfx: 0.7, ambience: 0.6, muted: false, uiScale: 1, reducedMotion: false, cvd: false, disasters: true,
  autosave: 6, edgePan: false, confirmBuild: 'touch', dayNight: 'auto', labels: true, news: true, tutorialDone: false, haptics: true, invertZoom: false,
};
const RANGES = { master: [0, 1], music: [0, 1], sfx: [0, 1], ambience: [0, 1], uiScale: [0.85, 2], autosave: [0, 24] };
const ENUMS = { quality: ['auto', 'low', 'medium', 'high'], confirmBuild: ['touch', 'dear', 'always', 'never'], dayNight: ['auto', 'day', 'sunset', 'night'] };
export function sanitizeSettings(raw) {
  const out = { ...DEFAULTS };
  if (raw && typeof raw === 'object') for (const k in DEFAULTS) {
    const v = raw[k]; if (typeof v !== typeof DEFAULTS[k]) continue;
    if (RANGES[k]) { if (Number.isFinite(v)) out[k] = Math.max(RANGES[k][0], Math.min(RANGES[k][1], v)); }
    else if (ENUMS[k]) { if (ENUMS[k].includes(v)) out[k] = v; } else out[k] = v;
  }
  return out;
}
export function loadSettings() {
  let raw = null; try { raw = JSON.parse(localStorage.getItem('poggiomare.settings')); } catch { /* unreadable: defaults */ }
  const st = sanitizeSettings(raw);
  if (!raw && matchMedia('(prefers-reduced-motion: reduce)').matches) st.reducedMotion = true;
  return st;
}
export function saveSettings(st) { try { localStorage.setItem('poggiomare.settings', JSON.stringify(st)); } catch { /* storage denied */ } }

const mem = new Map(); let dbp;
function db() {
  return dbp ||= new Promise(res => {
    try {
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(ST, { keyPath: 'id' });
      r.onsuccess = () => { const d = r.result; d.onclose = d.onversionchange = () => { dbp = null; try { d.close(); } catch { /* gone */ } }; res(d); }; r.onerror = () => res(null); r.onblocked = () => res(null);
    } catch { res(null); }
  });
}
async function tx(mode, fn, again = true) {
  const d = await db(); if (!d) return null;
  let t; try { t = d.transaction(ST, mode); } catch (e) { if (!again) throw e; dbp = null; return tx(mode, fn, false); } // phones drop the connection of a page left in the background
  return new Promise((res, rej) => {
    const r = fn(t.objectStore(ST)); if (mode === 'readwrite') t.commit?.(); // a page being closed has no time left to confirm it
    t.oncomplete = () => res(r.result); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error || new Error('Memoria piena'));
  });
}
export const isPersistent = async () => !!(await db());
export function describe(data) {
  const st = data?.state || data || {};
  return { name: cleanText(st.name || 'Città senza nome', 32), mayor: cleanText(st.mayor, 32), year: num(st.year), month: num(st.month), population: num(st.population), funds: num(st.funds), sandbox: !!st.sandbox };
}
/** Stable name of a city among its saves. */
export const cityKey = st => String(st?.cityId || `${st?.seed}-${fileSlug(st?.name)}`).replace(/[^a-zA-Z0-9-]/g, '').slice(0, 60);
/** Ids of the automatic copies beyond the newest ones (three for each of the last cities). list: newest first. */
export const stale = (list, keep = 12) => list.filter(r => r.auto).slice(keep).map(r => r.id);
export async function putSave(id, data, thumb = '', auto = false) {
  const rec = { id, auto, saved: Date.now(), thumb: safeThumb(thumb), meta: describe(data), data };
  if (await db()) await tx('readwrite', o => o.put(rec)); else mem.set(id, structuredClone(rec));
  return rec;
}
export async function listSaves() {
  const all = (await db()) ? await tx('readonly', o => o.getAll()) : [...mem.values()];
  return (all || []).map(({ data, ...m }) => m).sort((a, b) => b.saved - a.saved);
}
export async function getSave(id) { return (await db()) ? tx('readonly', o => o.get(id)) : mem.get(id); }
export async function deleteSave(id) { return (await db()) ? tx('readwrite', o => o.delete(id)) : mem.delete(id); }
export const safeThumb = t => (typeof t === 'string' && t.length < 400000 && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(t) ? t : '');

export const wrapExport = data => JSON.stringify({ format: 'poggiomare-city', version: 1, exported: new Date().toISOString(), city: data });
/** Validates an exported file and removes prototype-polluting keys. Throws an Italian message. */
export function parseImport(text) {
  if (text.length > MAX_IMPORT) throw new Error('Il file è troppo grande per essere una città.');
  let o; try { o = JSON.parse(text, (k, v) => (k === '__proto__' || k === 'constructor' || k === 'prototype' ? undefined : v)); } catch { throw new Error('Il file non è leggibile: non contiene dati validi.'); }
  if (!o || typeof o !== 'object') throw new Error('Il file non contiene una città.');
  const city = o.format === 'poggiomare-city' ? o.city : o;
  if (!city || typeof city !== 'object' || !city.state || typeof city.state !== 'object') throw new Error('Il file non è una città di Poggiomare.');
  city.state.name = cleanText(city.state.name || 'Città importata', 32); city.state.mayor = cleanText(city.state.mayor, 32);
  return city;
}
export function download(name, content, type = 'application/json') {
  const a = document.createElement('a');
  const url = content.startsWith?.('data:') ? content : URL.createObjectURL(new Blob([content], { type }));
  a.href = url; a.download = name; document.body.append(a); a.click(); a.remove();
  if (url !== content) setTimeout(() => URL.revokeObjectURL(url), 5000);
}
export const fileSlug = n => cleanText(n, 32).normalize('NFD').replace(/\p{M}+/gu, '').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'citta';

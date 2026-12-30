// What stays in the browser: preferences, the point of view of each city, and the cities of before, which are only read (bring.js takes them to the server).
import { cleanText, num } from './dom.js';
import { cleanFolds } from './calm.js';
const DB = 'poggiomare', ST = 'cities';
export const MAX_IMPORT = 480 * 1024 * 1024; // the server has its own limits; this one is what a page can read as one text
export const DEFAULTS = {
  quality: 'auto', master: 0.8, music: 0.5, sfx: 0.7, ambience: 0.6, muted: false, uiScale: 1, reducedMotion: false, cvd: false,
  edgePan: false, confirmBuild: 'touch', dayNight: 'auto', labels: true, news: true, tutorialDone: false, haptics: true, invertZoom: false, folds: {}, guide: '', mayor: '',
};
const RANGES = { master: [0, 1], music: [0, 1], sfx: [0, 1], ambience: [0, 1], uiScale: [0.85, 2] };
const ENUMS = { quality: ['auto', 'low', 'medium', 'high'], confirmBuild: ['touch', 'dear', 'always', 'never'], dayNight: ['auto', 'day', 'sunset', 'night'] };
export function sanitizeSettings(raw) {
  const out = { ...DEFAULTS };
  if (raw && typeof raw === 'object') for (const k in DEFAULTS) {
    const v = raw[k]; if (typeof v !== typeof DEFAULTS[k]) continue;
    if (RANGES[k]) { if (Number.isFinite(v)) out[k] = Math.max(RANGES[k][0], Math.min(RANGES[k][1], v)); }
    else if (k === 'folds') out[k] = cleanFolds(v); else if (k === 'mayor') out[k] = cleanText(v, 32);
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

const VIEWS = 'poggiomare.sguardi', KEPT = 40;
const views = () => { try { const o = JSON.parse(localStorage.getItem(VIEWS)); return Array.isArray(o) ? o.filter(q => Array.isArray(q) && typeof q[0] === 'string' && q[1] && typeof q[1] === 'object') : []; } catch { return []; } };
/** Where the eye was in a city, in names: { x, y, d, yaw, pitch } or null. */
export const loadView = id => views().find(q => q[0] === id)?.[1] || null;
export function saveView(id, v) { if (!id) return; try { localStorage.setItem(VIEWS, JSON.stringify([[id, v], ...views().filter(q => q[0] !== id)].slice(0, KEPT))); } catch { /* storage denied */ } }

let dbp;
/** The old store, opened only when it is there: a new player gets no empty one. */
function db() {
  return dbp ||= new Promise(res => {
    try {
      const r = indexedDB.open(DB, 1); r.onupgradeneeded = () => { r.transaction.abort(); };
      r.onsuccess = () => { const d = r.result; d.onclose = d.onversionchange = () => { dbp = null; try { d.close(); } catch { /* gone */ } }; res(d.objectStoreNames.contains(ST) ? d : null); }; r.onerror = e => { e.preventDefault?.(); res(null); }; r.onblocked = () => res(null);
    } catch { res(null); }
  });
}
async function read(fn, again = true) {
  const d = await db(); if (!d) return null; let t; try { t = d.transaction(ST, 'readonly'); } catch (e) { if (!again) throw e; dbp = null; return read(fn, false); } // phones drop the connection of a page left in the background
  return new Promise((res, rej) => { const r = fn(t.objectStore(ST)); t.oncomplete = () => res(r.result); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error || new Error('Lettura interrotta')); });
}
export function describe(data) {
  const st = data?.state || data || {};
  return { name: cleanText(st.name || 'Città senza nome', 32), mayor: cleanText(st.mayor, 32), year: num(st.year), month: num(st.month), population: num(st.population), funds: num(st.funds), sandbox: !!st.sandbox };
}
/** Stable name of a city among its saves. */
export const cityKey = st => String(st?.cityId || `${st?.seed}-${fileSlug(st?.name)}`).replace(/[^a-zA-Z0-9-]/g, '').slice(0, 60);
/** The saves of before, the newest first, without the cities themselves; `key` is the same for all the saves of a city. */
export async function listSaves() { const out = []; for (const { data, ...m } of (await read(o => o.getAll())) || []) if (data?.state) out.push({ ...m, key: cityKey(data.state) }); return out.sort((a, b) => b.saved - a.saved); }
export const getSave = id => read(o => o.get(id));
export const safeThumb = t => (typeof t === 'string' && t.length < 400000 && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(t) ? t : '');

/** Where a city just read from a file keeps the film that came with it (docs/VITA.md, 7): a symbol, so it never gets into a save. */
export const FILM = Symbol('film');
/** film: base64, only when asked. */
export const wrapExport = (data, film) => JSON.stringify({ format: 'poggiomare-city', version: 1, exported: new Date().toISOString(), city: data, ...(film ? { film } : {}) });
/** Validates an exported file and removes prototype-polluting keys. Throws an Italian message. */
export function parseImport(text) {
  if (text.length > MAX_IMPORT) throw new Error('Il file è troppo grande per essere una città.');
  let o; try { o = JSON.parse(text, (k, v) => (k === '__proto__' || k === 'constructor' || k === 'prototype' ? undefined : v)); } catch { throw new Error('Il file non è leggibile: non contiene dati validi.'); }
  if (!o || typeof o !== 'object') throw new Error('Il file non contiene una città.');
  const city = o.format === 'poggiomare-city' ? o.city : o;
  if (!city || typeof city !== 'object' || !city.state || typeof city.state !== 'object') throw new Error('Il file non è una città di Poggiomare.');
  if (city !== o && typeof o.film === 'string' && o.film.length < 6 << 20) city[FILM] = o.film;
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

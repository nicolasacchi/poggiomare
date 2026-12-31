// The heavy windows of "vita", seen from outside: the entry in the menu with its number, the key, the head of the sheet. The file of each is fetched when it is opened, when the tile that is looked at
// has something of it, or, for what speaks by itself (reminders, news, maps), when the town is drawn and the page is quiet. From then on its own install(app) answers in the place of this.
import { offered } from '../../core/life/desk.js';
import { part, whenQuiet } from '../late.js';
import { founding, options } from './politics-founding.js';

const RESTS = 30000, CARE = ['wear', 'times', 'margins', 'legality'];
/** Is there anything to take care of in this version of the game? */
export const cared = () => offered().some(k => CARE.includes(k));
/**
 * load   () => import(...) of a file with install(app)
 * door   app => what install(app) gives back, and besides
 *          heads  { id: head }            the windows, without what is written in them
 *          soon   state => bool           this city needs it without anybody asking
 *          here   (x, y, state) => bool   there may be something to say about this tile
 *          settings, accounts  () => bool  it has a section in «Calendario», a line in «Bilancio»
 */
export const late = (id, load, door) => ({ install(app) {
  if (!app.windows) return null; const W = app.windows, d = door(app); let real = null;
  const get = part(async () => { const m = await load(); if (!real) { real = m.install(app); app.life.put(id, real); } return real; });
  /** It is wanted by a sheet that is open: that one is written again when it is here. */
  const want = sheet => { if (!real) get().then(() => { const w = W.open.get(sheet); if (w?.def.refresh) W.render(w); else if (w) W.again(w); }, e => console.warn('parte non caricata', id, e)); return null; };
  const soon = g => { const still = () => !real && app.game === g; whenQuiet(app, still, () => { if (d.soon(g.state)) get().catch(() => setTimeout(() => still() && soon(g), RESTS)); else setTimeout(() => still() && soon(g), RESTS); }); };
  for (const [k, head] of Object.entries(d.heads)) W.define(k, { ...head, from: get });
  return { ...d, ...(d.here ? { inspect: (x, y) => (d.here(x, y, app.game.state) ? want('query') : null) } : {}), ...(d.settings ? { settings: () => (d.settings() ? want('clock') : null) } : {}), ...(d.accounts ? { accounts: () => (d.accounts() ? want('budget') : null) } : {}), city: g => { if (g && d.soon) soon(g); } };
} });

const S = app => app.game?.state, tile = (app, x, y) => { const w = app.game.world; return w.inb(x, y) ? y * w.size + x : -1; };
export const lines = late('lines', () => import('./lines.js'), app => ({
  heads: { lines: { title: 'Linee', icon: 'lines_net', width: 500, help: 'lines', live: 'month' }, linemap: { title: 'Mappa delle linee', icon: 'map', width: 920, help: 'lines', live: 'month' } },
  menu: [{ group: 'La città', id: 'lines', title: 'Linee', icon: 'lines_net' }], guests: ['lines', 'linemap'], keys: { 'shift+KeyL': () => app.windows.toggle('lines') },
  soon: s => s.lines?.list?.length > 0, here: (x, y, s) => s.lines?.list?.length > 0,
}));
export const politics = late('politics', () => import('./politics.js'), app => ({
  heads: { politics: { title: 'Vita politica', icon: 'politics_vote', width: 640, live: 'month', help: 'politics' } },
  menu: [{ group: 'La gente e i numeri', id: 'politics', title: 'Vita politica', icon: 'politics_vote', when: () => !S(app)?.challenge, badge: () => { const p = S(app)?.politics; return p?.on && app.governs ? (p.groups || []).filter(g => g.state === 'open' && !g.yes).length : 0; } }],
  guests: ['politics'], keys: { 'shift+KeyP': () => app.windows.toggle('politics') }, founding, options, settings: () => app.mayor && !S(app)?.challenge, soon: s => !!s.politics?.on,
}));
export const country = late('country', () => import('./country.js'), app => { const on = () => !!S(app)?.country; return {
  heads: { country: { title: 'Campagna e feste', icon: 'country', width: 520, help: 'country', live: 'month' } },
  menu: [{ group: 'La città', id: 'country', title: 'Campagna e feste', icon: 'country', when: on }], guests: ['country'], keys: { 'shift+KeyK': () => { if (on()) app.windows.toggle('country'); } },
  here: (x, y, s) => !!s.country && !!((app.game.world.farm?.[tile(app, x, y)] ?? 0) & 15),
}; });
export const vocation = late('vocation', () => import('./vocation.js'), app => { const on = () => !!S(app)?.vocation; return {
  heads: { vocation: { title: 'Vocazione', icon: 'vocation', width: 520, help: 'vocation', live: 'month' } },
  menu: [{ group: 'La città', id: 'vocation', title: 'Vocazione', icon: 'vocation', when: on }], guests: ['vocation'], keys: { 'shift+KeyO': () => { if (on()) app.windows.toggle('vocation'); } },
  here: (x, y, s) => !!s.vocation && !!app.game.world.buildingAt(x, y)?.trade,
}; });
export const care = late('care', () => import('./cares.js'), app => { const any = () => { const s = S(app); return !!s && CARE.some(k => s[k] !== undefined); }; return {
  heads: { care: { title: 'La cura della città', icon: 'leaf', width: 520, live: 'month' } },
  menu: [{ group: 'La città', id: 'care', title: 'La cura della città', icon: 'leaf', when: any }], keys: { 'shift+KeyB': () => { if (any()) app.windows.toggle('care'); } }, soon: any, here: any, accounts: () => !!S(app)?.times,
}; });

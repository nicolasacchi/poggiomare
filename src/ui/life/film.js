// D - Film della città (docs/VITA.md, 7), seen from outside: the entry, the key, the question at the end of a term, the section of «Calendario». The player is in film-player.js and its picture in render/life/film.js, fetched together.
import { h, btn, toggle } from '../dom.js';
import { icon } from '../icons.js';
import { fetched, part } from '../late.js';
import { download, fileSlug, wrapExport } from '../store.js';
import { base64 } from './film-file.js';

const PREFS = 'poggiomare.film';
export const prefs = () => { try { const o = JSON.parse(localStorage.getItem(PREFS)); return o && typeof o === 'object' ? o : {}; } catch { return {}; } };
export const keep = o => { try { localStorage.setItem(PREFS, JSON.stringify({ ...prefs(), ...o })); } catch { /* storage denied */ } };
const player = part(() => Promise.all([import('./film-player.js'), import('../../render/life/film.js')]).then(l => l[0]));
const free = app => app.playing && !app.editing && !!app.view && app.stage?.id !== 'film';
let coming = false;
async function openPlayer(app) {
  if (coming || !free(app)) return; coming = true; const { city } = app; let m; try { m = await fetched(app, 'film', player, () => openPlayer(app)); } finally { coming = false; } if (m && free(app) && app.city === city) m.openPlayer(app);
}

export function install(app) {
  const W = app.windows; let busy = false; W?.define('filmsave', { title: 'Salva il video', icon: 'filmsave', width: 460, cls: 'film-win', build(b, _, w) { const p = app.life?.film; p ? p.form(b, w) : b.append(h('p', { class: 'empty' }, 'Apri prima il film.')); } });
  /** The end of a term or of a challenge is the right moment, and once is enough. */
  const offer = () => { const id = app.city, l = prefs().offered || []; if (!id || app.visiting || l.includes(id)) return; keep({ offered: [id, ...l].slice(0, 40) }); setTimeout(() => { if (app.city === id && app.playing && !app.stage) app.toast({ text: 'Vuoi rivedere come è cresciuta la città?', tone: 'info', action: 'Guarda il film', onAction: () => openPlayer(app), ms: 14000 }); }, 1800); };
  const export_ = async () => { if (busy) return; busy = true; app.toast({ text: 'Preparo il file…', tone: 'info', slot: 'filmexport' }); try { const id = app.city, [c, f] = await Promise.all([app.server.export(id), app.server.film(id)]); if (!c.ok) throw new Error('city'); const o = JSON.parse(c.data), city = o?.format === 'poggiomare-city' ? o.city : o, reel = f.ok && f.data.length < 4 << 20 ? base64(f.data) : null; download(`${fileSlug(city.state?.name || app.game.state.name)}-con-film.json`, wrapExport(city, reel)); app.toast({ text: reel ? 'File salvato: dentro ci sono la città e il suo film.' : 'File salvato, ma senza film: non ce n’è ancora uno.', tone: 'good', slot: 'filmexport' }); } catch { app.toast({ text: 'Il file non è riuscito: riprova fra poco.', tone: 'warn', slot: 'filmexport' }); } finally { busy = false; } };
  return {
    menu: [{ group: 'La città', id: 'film', title: 'Film della città', icon: 'film', run: () => openPlayer(app), when: () => !app.editing }], guests: ['film', 'filmsave'], keys: { 'shift+KeyV': () => openPlayer(app) },
    // Who visits a city has no «Registri»: without a keyboard the window «Ispezione» is the only way to its film.
    inspect: () => (app.visiting ? h('div', { class: 'actions left' }, btn([icon('film', 20), 'Guarda il film della città'], () => openPlayer(app), '', { 'data-k': 'film-guest' })) : null),
    city: g => { if (g) { g.on?.('scenario', ({ status } = {}) => { if (status === 'won' || status === 'lost') offer(); }); g.on?.('challenge', q => { if (q?.status === 'over' || q?.ended) offer(); }); } },
    settings: () => {
      if (!app.mayor || app.visiting) return null; const card = app.server.card(app.city), on = card?.film !== false; const set = async (v, input) => { if (!v && !(await W.confirm({ title: 'Spegnere il film?', text: 'Le riprese fatte fin qui vengono cancellate e non si possono recuperare. Riaccendendolo si ricomincia da capo.', icon: 'film', ok: 'Spegni e cancella', cancel: 'Tieni il film' }))) { input.checked = true; return; } const r = await app.server.act(app.city, 'film', { on: v }); if (!r.ok) { input.checked = !v; app.toast({ text: r.error?.text || 'Non è riuscito: riprova fra poco.', tone: 'warn' }); return; } if (card) { if (v) delete card.film; else card.film = false; } app.toast({ text: v ? 'Da questo mese la città viene ripresa.' : 'Film spento e cancellato.', tone: 'info' }); };
      return h('div', { class: 'film-set' }, h('h3', { class: 'sec' }, 'Il film della città'), toggle({ label: 'Riprendi la città ogni mese', desc: 'Una ripresa alla fine di ogni mese: strade, case, terra, abitanti e titoli. Niente conti e niente nomi di chi gioca. La vede chi può vedere la città.', value: on, onChange: set }), h('div', { class: 'actions left' }, on && btn([icon('film', 20), 'Guarda il film'], () => openPlayer(app), '', { 'data-k': 'film-see' }), btn([icon('download', 20), 'Esporta la città con il film'], export_, '', { 'data-k': 'film-export' })));
    },
  };
}

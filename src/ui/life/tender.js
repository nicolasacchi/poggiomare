// H - The tender of a large work, chosen with the tool in hand (docs/vita/H-legalita.md, 8): three ways with their price, the day it opens and the risk in a word. The standing one is already chosen; nothing is asked.
// Keys 1, 2 and 3 choose while the tool is held. The choice lasts as long as the tool: the next time it is again the one of «Regole e controlli».
import { BUILDINGS } from '../../core/catalog.js';
import { byTender, offers, opening } from '../../core/life/legality.js';
import { h, money } from '../dom.js';
export const HOW = { ribasso: 'Al ribasso', equa: 'Gara equa', rapida: 'Rapida' };
/** Pure: the three ways for a tool in this city, or null where works are not given by tender. */
export function waysOf(state, tool) { const d = tool?.building && BUILDINGS[tool.building]; if (!d || !state || state.editor || !byTender(state, d)) return null; return offers(state, d).map(o => ({ ...o, cost: Math.round(d.cost * o.factor), when: o.opens ? opening(state, o.opens) : '' })); }
export const chosen = app => app.input?.tender ?? app.game.state.legality.tender;
export function choose(app, how) {
  const inp = app.input; inp.tender = how === app.game.state.legality.tender ? null : how; const c = inp.pending?.cmd; if (c) { const next = { ...c }; delete next.tender; if (inp.tender) next.tender = inp.tender; inp.setPending(next); } inp.dirtyHover = true; if (app.palette.open) app.palette.render(); app.palette.chip();
  const w = waysOf(app.game.state, app.tool)?.find(q => q.how === how); if (w) app.say(`${HOW[how]}: ${money(w.cost)}, ${w.when ? `apre ${w.when}` : 'apre subito'}, rischio ${w.risk}.`); app.audio.play('tap');
}
/** The three choices, for the drawer, the strip of the tool in hand and the bar that asks to confirm; null where there is nothing to choose. */
export function choices(app) {
  const s = app.game?.state, l = !app.editing && waysOf(s, app.tool); if (!l) return null; const on = chosen(app);
  return h('div', { class: 'tender', role: 'group', 'aria-label': 'Come dare il lavoro' }, l.map((o, k) => h('button', { type: 'button', 'data-how': o.how, 'aria-pressed': String(on === o.how), onclick: () => choose(app, o.how) }, h('kbd', { 'aria-hidden': 'true' }, String(k + 1)), h('b', null, HOW[o.how]), h('span', { class: 'cost' }, money(o.cost)), h('small', null, `${o.when ? `apre ${o.when}` : 'apre subito'}, rischio ${o.risk}`))));
}
/** Keys 1, 2, 3 with a large work in hand. */
export function key(app, e) { const k = ['Digit1', 'Digit2', 'Digit3'].indexOf(e.code); if (k < 0 || app.editing || app.visiting) return false; const l = waysOf(app.game?.state, app.tool); if (!l) return false; choose(app, l[k].how); return true; }

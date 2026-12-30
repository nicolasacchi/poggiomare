// G and H - what the two rows of «La cura della città» share: three levels with their price, a line with the building that helps, and answers of the server kept for a month of the city.
import './gente.css';
import { h, money, nextId } from '../dom.js';
import { icon } from '../icons.js';
import { TOOLS } from '../../core/catalog.js';
import { lockReason } from '../catalogue.js';

/** Three buttons side by side, each with its price a year; under them what the chosen one does. options: [{ id, label, price, text }]. */
export function levels({ label, options, value, onPick }) {
  const on = options.find(o => o.id === value), id = nextId('lv'); return h('div', { class: 'g-levels' }, h('div', { role: 'group', 'aria-label': label, 'aria-describedby': id }, options.map(o => h('button', { type: 'button', 'data-k': `lv-${o.id}`, 'aria-pressed': String(o.id === value), onclick: () => o.id !== value && onPick(o.id) }, h('b', null, o.label), h('small', null, o.price === undefined ? o.small : o.price > 0 ? `${money(o.price)} l’anno` : 'gratis')))), h('p', { class: 'q-note', id }, on?.text));
}
/** One thing the row watches over. more: buttons; tool: what would help, offered only when it can be built. */
export function line(app, { pic, title, text, tone, tool, label, more }) {
  const t = tool && TOOLS[tool], open = t && !lockReason(t, app.game); return h('li', { class: tone ? `is-${tone}` : '' }, icon(pic, 25), h('div', { class: 'grow' }, h('b', null, title), h('span', null, text)), open && h('button', { type: 'button', class: 'btn', 'data-k': `do-${tool}`, 'aria-label': `Costruisci: ${t.name}`, onclick: () => app.go({ tool }) }, label || t.name), more);
}
export const lines = l => h('ul', { class: 'g-lines' }, l);
/** The first of these tools that can be used now. */
export const first = (app, ...ids) => ids.find(id => TOOLS[id] && !lockReason(TOOLS[id], app.game)) ?? ids[0];
/** A button that goes to a place of the map. */
export const goTo = (app, k, x, y, what) => h('button', { type: 'button', class: 'ib', 'data-k': k, 'aria-label': `Vai: ${what}`, title: 'Vai', onclick: () => { app.jump(x, y); } }, icon('eye', 21));

/** An answer of the server that depends on who asks: asked when somebody looks, again when the month has changed or something was decided. seen(data): it has arrived. */
export class Asked {
  constructor(app, name, seen, input) { this.app = app; this.name = name; this.seen = seen; this.input = input; this.data = null; this.key = this.city = ''; }
  stale() { this.key = ''; }
  who() { return `${this.app.city ?? ''}|${[...(this.app.council?.seats ?? [])].sort().join()}|${JSON.stringify(this.input ?? {})}`; }
  /** Is somebody else asking, or for another town? */
  moved() { return !!this.city && this.who() !== this.city; }
  get() {
    const { app } = this, g = app.game; if (!g?.world || app.visiting) return null; const s = g.state, who = this.who(), key = `${who}|${s.year}|${s.month}`; if (who !== this.city) { this.data = null; this.city = who; }
    if (key !== this.key && g.online) { this.key = key; g.do(this.name, this.input ?? {}).then(r => { if (app.game !== g || this.key !== key) return; if (!r.ok) { this.key = r.error?.code === 'offline' ? '' : key; return; } this.data = r.data; this.seen?.(r.data); }); } return this.data;
  }
}

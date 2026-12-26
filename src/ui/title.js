// Title screen and new-city window. The background is a real generated territory drawn as a sea chart.
import { h, s, clear, slider, segmented, toggle, cleanText, money } from './dom.js';
import { SIZES, ERAS, DIFFICULTY } from '../core/constants.js';
import { World } from '../core/world.js';
import { generateTerrain } from '../core/terrain.js';
import { paintMap } from './mapdraw.js';
import { listSaves, getSave } from './store.js';
import { defineDemos } from './demos.js';
const NAMES_A = ['Poggio', 'Cala', 'Monte', 'Borgo', 'Punta', 'Colle', 'Riva', 'Pietra'], NAMES_B = ['maggiore', 'chiara', 'serena', 'dorata', 'alta', 'nuova', 'fiorita', 'solare'];
export const randomSeed = () => Math.floor(Math.random() * 1e9);
export const suggestName = seed => { const a = NAMES_A[seed % 8], b = NAMES_B[(seed >> 5) % 8], m = ['Poggio', 'Monte', 'Borgo', 'Colle'].includes(a); return `${a}${m ? b.replace(/(chiar|dorat|alt|nuov|fiorit)a$/, '$1o').replace(/^seren.$/, 'sereno') : b}`.replace('aa', 'a'); };
export function seedFrom(text) { const t = String(text).trim(); if (/^\d{1,9}$/.test(t)) return +t; let v = 2166136261; for (const c of t) v = Math.imul(v ^ c.codePointAt(0), 16777619); return (v >>> 0) % 1e9; }
export class Title {
  constructor(app) {
    this.app = app; const seed = randomSeed(); this.o = { seed, size: 'medium', era: ERAS[1].id, settle: true, difficulty: 'normal', name: '', mayor: '', sandbox: false, terrain: { hills: 0.5, water: 0.4, trees: 0.5, coast: 'auto', river: 1 } };
    this.sea = h('canvas', { class: 'sea', width: 1024, height: 1024, 'aria-hidden': 'true' }); const nav = this.nav = h('nav', { 'aria-label': 'Menu principale' });
    this.el = h('main', { id: 'title' }, this.sea, h('div', { class: 'grat' }), rose(), h('section', { class: 'cartouche' }, h('h1', null, 'Poggiomare'), h('p', { class: 'sub' }, 'Una città fra le colline e il golfo, da amministrare come si deve.'), nav)); app.ui.append(this.el); this.show();
    defineDemos(app); app.windows.define('new', { title: 'Nuova città', icon: 'compass', modal: true, sticky: true, width: 860, build: b => this.build(b) });
  }
  async show() { this.el.hidden = false; this.chart(); this.menu(null); try { const l = await listSaves(); this.menu(l[0]); } catch { /* list unavailable: the menu works without «Continua» */ } }
  hide() { this.el.hidden = true; }
  menu(last) {
    const W = this.app.windows, b = (t, f, c = '') => h('button', { type: 'button', class: 'btn ' + c, onclick: f }, t);
    clear(this.nav).append(...[last && b(`Continua: ${last.meta.name}, ${last.meta.year}`, async () => { try { await this.app.load((await getSave(last.id)).data); } catch (e) { console.warn(e); this.app.toast({ text: 'Questo salvataggio non si apre. Prova da «Città salvate».', tone: 'bad' }); } }, 'btn-main'), b('Nuova città', () => W.show('new'), last ? 'btn-sea' : 'btn-main'), h('div', { class: 'duo' }, b('Scenari', () => W.show('scenarios')), b('Città pronte', () => W.show('demos'))), b('Golfo in rete', () => W.show('gulf')), b('Città salvate e importazione', () => W.show('saves')), h('div', { class: 'duo' }, b('Impostazioni', () => W.show('settings')), b('Crediti', () => W.show('credits')))].filter(Boolean));
  }
  chart() { const w = new World(SIZES.large); generateTerrain(w, { hills: 0.7, water: 0.75, trees: 0.45, coast: 'W', river: 2 }, this.bgSeed ||= 7 + (Date.now() % 900)); paintMap(this.sea, w, { contours: true }); }
  build(b) {
    const o = this.o, app = this.app, cv = h('canvas', { width: 480, height: 480, role: 'img', 'aria-label': 'Anteprima del territorio' }), info = h('p', { 'aria-live': 'polite' }); let timer;
    const draw = () => { const w = new World(SIZES[o.size]); generateTerrain(w, o.terrain, o.seed); paintMap(cv, w, { contours: true }); let land = 0; for (const v of w.water) if (!v) land++; info.textContent = `${w.size}×${w.size} caselle, ${Math.round(land / w.water.length * 100)}% di terraferma.`; }, later = () => { clearTimeout(timer); timer = setTimeout(draw, 60); };
    const seed = h('input', { class: 'field', type: 'text', id: 'nseed', maxlength: 24, value: o.seed, onchange: () => { o.seed = seedFrom(seed.value); seed.value = o.seed; draw(); } }), name = h('input', { class: 'field', type: 'text', id: 'nname', maxlength: 32, autocomplete: 'off', value: o.name || suggestName(o.seed), oninput: () => { o.name = name.value; } }), mayor = h('input', { class: 'field', type: 'text', id: 'nmayor', maxlength: 32, autocomplete: 'off', value: o.mayor, placeholder: 'Il tuo nome', oninput: () => { o.mayor = mayor.value; } });
    const T = (k, label) => slider({ label, value: Math.round(o.terrain[k] * 100), step: 5, format: v => (v < 15 ? 'pochissimo' : v < 40 ? 'poco' : v < 65 ? 'medio' : v < 85 ? 'molto' : 'moltissimo'), onInput: v => { o.terrain[k] = v / 100; later(); } });
    const go = async editor => { if (this.going) return; this.going = true; try { await app.engine(); } catch { return; } finally { this.going = false; } app.audio.play('fanfare'); app.windows.close('new', false); await app.start({ ...o, terrain: { ...o.terrain }, name: cleanText(name.value, 32) || suggestName(o.seed), mayor: cleanText(mayor.value, 32) || 'Sindaco' }, { editor }); };
    b.append(h('form', { onsubmit: e => { e.preventDefault(); go(false); } }, h('div', { class: 'newgame' },
      h('div', { class: 'prev' }, cv, info, h('div', { class: 'form-row seed' }, h('label', { for: 'nseed' }, 'Codice del territorio'), seed, h('button', { type: 'button', class: 'btn', onclick: () => { const auto = !o.name || o.name === suggestName(o.seed); o.seed = randomSeed(); seed.value = o.seed; if (auto) { o.name = ''; name.value = suggestName(o.seed); } draw(); } }, 'Un altro'))),
      h('div', null, h('div', { class: 'form-row' }, h('label', { for: 'nname' }, 'Nome della città'), name), h('div', { class: 'form-row' }, h('label', { for: 'nmayor' }, 'Chi amministra'), mayor),
        segmented({ label: 'Mappa', value: o.size, options: [['small', 'Piccola'], ['medium', 'Media'], ['large', 'Grande']], onChange: v => { o.size = v; draw(); } }), h('fieldset', { class: 'eras' }, h('legend', null, 'Quando comincia'), ERAS.map(e => h('label', null, h('input', { type: 'radio', name: 'era', value: e.id, checked: e.id === o.era, onchange: () => { o.era = e.id; } }), h('span', { class: 'yr' }, String(e.year)), h('b', null, e.name), h('small', null, `${e.premise} ${e.note}`)))),
        toggle({ label: 'Terra vuota', desc: 'Si parte dall’anno scelto senza il primo abitato.', value: !o.settle, onChange: v => { o.settle = !v; } }), segmented({ label: 'Che mare ti aspetta', value: o.difficulty, options: Object.entries(DIFFICULTY).map(([k, d]) => [k, d.label]), onChange: v => { o.difficulty = v; diff(); } }), this.diffNote = h('p', null),
        T('hills', 'Colline'), T('water', 'Mare'), T('trees', 'Boschi'), segmented({ label: 'Costa', value: o.terrain.coast, options: [['auto', 'A caso'], ['N', 'Nord'], ['E', 'Est'], ['S', 'Sud'], ['W', 'Ovest'], ['island', 'Isola'], ['none', 'Nessuna']], onChange: v => { o.terrain.coast = v; draw(); } }), segmented({ label: 'Fiumi', value: o.terrain.river, options: [0, 1, 2, 3].map(v => [v, String(v)]), onChange: v => { o.terrain.river = v; draw(); } }),
        toggle({ label: 'Partita libera', desc: 'Fondi illimitati e tutto sbloccato.', value: o.sandbox, onChange: v => { o.sandbox = v; } }))),
      h('div', { class: 'actions sticky' }, h('button', { type: 'button', class: 'btn', onclick: () => go(true) }, 'Modella il terreno'), h('button', { type: 'submit', class: 'btn btn-main' }, 'Fonda la città'))));
    const diff = () => { const d = DIFFICULTY[o.difficulty]; this.diffNote.textContent = `Cassa di ${money(d.funds)}. ${d.note}`; }; diff(); draw();
  }
}
function rose() { const g = s('svg', { viewBox: '-110 -110 220 220', class: 'rose', 'aria-hidden': 'true' }); for (let i = 0; i < 16; i++) { const a = i * 22.5, L = i % 4 === 0 ? 92 : i % 2 === 0 ? 66 : 44, w = i % 4 === 0 ? 11 : 7; g.append(s('path', { d: `M0 0L${w} ${-w * 1.4}L0 ${-L}Z`, fill: '#fbf5e6', stroke: '#17324a', transform: `rotate(${a})` }), s('path', { d: `M0 0L${-w} ${-w * 1.4}L0 ${-L}Z`, fill: i % 4 === 0 ? '#b4472a' : '#17324a', stroke: '#17324a', transform: `rotate(${a})` })); } for (const r of [54, 100, 104]) g.append(s('circle', { r, fill: 'none', stroke: '#17324a', 'stroke-width': r === 104 ? 2.5 : 1 })); for (let a = 0; a < 360; a += 10) g.append(s('line', { y1: -100, y2: a % 30 ? -96 : -91, stroke: '#17324a', transform: `rotate(${a})` })); return g; }

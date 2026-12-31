// Title screen and new-city window. The background is a real generated territory drawn as a sea chart.
import { h, s, clear, slider, segmented, toggle, cleanText, money, fmt } from './dom.js';
import { SIZES, ERAS, DIFFICULTY } from '../core/constants.js';
import { World } from '../core/world.js';
import { generateTerrain } from '../core/terrain.js';
import { paintMap } from './mapdraw.js';
import { defineDemos } from './demos.js';
import { oldCities } from './bring.js';
import { nameFor } from './mayor.js';
import { MONTH_NAMES } from '../core/constants.js';
const NAMES_A = ['Poggio', 'Cala', 'Monte', 'Borgo', 'Punta', 'Colle', 'Riva', 'Pietra'], NAMES_B = ['maggiore', 'chiara', 'serena', 'dorata', 'alta', 'nuova', 'fiorita', 'solare'];
export const randomSeed = () => Math.floor(Math.random() * 1e9);
export const suggestName = seed => { const a = NAMES_A[seed % 8], b = NAMES_B[(seed >> 5) % 8], m = ['Poggio', 'Monte', 'Borgo', 'Colle'].includes(a); return `${a}${m ? b.replace(/(chiar|dorat|alt|nuov|fiorit)a$/, '$1o').replace(/^seren.$/, 'sereno') : b}`.replace('aa', 'a'); };
export function seedFrom(text) { const t = String(text).trim(); if (/^\d{1,9}$/.test(t)) return +t; let v = 2166136261; for (const c of t) v = Math.imul(v ^ c.codePointAt(0), 16777619); return (v >>> 0) % 1e9; }
/** Pure: what the window has gathered, in the words of POST region/city. */
export function foundingOf(o, { name, mayor, editor = false } = {}) {
  const { coast, ...terrain } = o.terrain; return { name, mayor, seed: String(o.seed), size: o.size, difficulty: o.difficulty, era: o.era, ...o.more, ...(o.settle ? {} : { empty: true }), ...(o.sandbox ? { sandbox: true } : {}), ...(editor ? { editor: true } : {}), terrain: { ...terrain, ...(coast === 'auto' ? {} : { coast }) } };
}
/** Pure: my cities, the one to go on with first: the last that was saved, unless it cannot be opened. */
export const inOrder = cities => [...cities].sort((a, b) => !!a.quarantine - !!b.quarantine || (b.saved || 0) - (a.saved || 0));
/** Pure: is the menu still waiting for the list of the cities? «Continua» comes first, and pushed the others down after they had been drawn. */
export const waits = (srv, asking, drawn) => srv.state === 'asking' && !srv.known || srv.state === 'ready' && !!asking && !drawn;
/** Pure: a card in one line. */
export const cardLine = c => `${MONTH_NAMES[(c.month || 1) - 1]} ${c.year}, ${fmt(c.population)} ${c.population === 1 ? 'abitante' : 'abitanti'}`;
/** Pure: the button of the window «Le tue città». Who has none finds there the cities open to visitors and the way in for a file. */
export const citiesDoor = (mine, open) => (mine > 1 ? `Le tue città (${mine})` : mine ? 'Le tue città' : open ? `Città da visitare (${open})` : 'Apri una città da un file');
/** Pure: what the door says to who is not in yet. stale: the address had a code that no longer opens; invited: it had an invitation, which waits. */
export const doorWords = ({ stale, invited } = {}) => [...(stale ? ['L’indirizzo che hai aperto vale una volta sola: è già stato usato, o è scaduto.'] : []), ...(invited ? ['Hai un invito: si apre appena entri.'] : []), 'Il codice d’ingresso te lo dà chi ha acceso il server.'];
export class Title {
  constructor(app) {
    this.app = app; const seed = randomSeed(); this.old = 0; this.o = { seed, size: 'medium', era: ERAS[1].id, settle: true, difficulty: 'normal', name: '', mayor: '', sandbox: false, terrain: { hills: 0.5, water: 0.4, trees: 0.5, coast: 'auto', river: 1 } };
    this.sea = h('canvas', { class: 'sea', width: 1024, height: 1024, 'aria-hidden': 'true' }); const nav = this.nav = h('nav', { 'aria-label': 'Menu principale' });
    this.el = h('main', { id: 'title' }, this.sea, h('div', { class: 'grat' }), rose(), h('section', { class: 'cartouche' }, h('h1', null, 'Poggiomare'), h('p', { class: 'sub' }, 'Una città fra le colline e il golfo, da amministrare come si deve.'), nav)); app.ui.append(this.el); app.server.subscribe(() => { if (!this.el.hidden) this.menu(); }); this.chart(); this.menu();
    defineDemos(app); app.windows.define('new', { title: 'Nuova città', icon: 'compass', modal: true, sticky: true, width: 860, build: (b, a, w) => this.build(b, a, w) });
  }
  show() { this.el.hidden = false; this.menu(); this.ask(); }
  hide() { this.el.hidden = true; }
  /** Asks the server who I am and what I have; meanwhile the menu shows what it knew, and nothing the first time. once: the code of the address. */
  async ask(once) { if (this.asking) return; this.asking = true; try { await this.app.server.start(once); this.old = (await oldCities().catch(() => [])).filter(g => g.state !== 'done').length; } finally { this.asking = false; } this.menu(); }
  menu() {
    const W = this.app.windows, srv = this.app.server, b = (t, f, c = '', k) => h('button', { type: 'button', class: 'btn ' + c, onclick: f, 'data-k': k }, t), key = document.activeElement?.dataset?.k; this.nav.dataset.state = srv.state; const drawn = this.drawn; this.drawn = false; const foot = h('div', { class: 'duo' }, b('Impostazioni', () => W.show('settings'), '', 'settings'), b('Crediti', () => W.show('credits'), '', 'credits')), wrap = (...k) => clear(this.nav).append(...k.flat().filter(Boolean));
    const say = (title, text, ...k) => wrap(h('div', { class: 'gate', role: 'status' }, h('b', null, title), h('p', null, text)), ...k, foot);
    if (srv.state === 'enter') { if (!this.nav.querySelector('.enter')) wrap(this.entrance(), foot); return; }
    if (waits(srv, this.asking, drawn)) return say('Cerco il server…', 'Le città vivono lì: un momento.');
    if (srv.state === 'away') return say('Il server non risponde', 'Per giocare serve il server. Se è a casa tua, controlla che sia acceso.', b('Riprova', () => this.again(), 'btn-main', 'again'));
    if (srv.state === 'none') return say('Per giocare serve il server', 'A questo indirizzo c’è solo la pagina. Nella cartella del gioco avvia «npm start» e apri l’indirizzo che compare.', b('Riprova', () => this.again(), 'btn-main', 'again'));
    if (srv.state === 'expired') return say('Il tuo accesso è scaduto', 'Rientra: le tue città sono dove le hai lasciate.', b('Rientra', () => this.app.status.enter(), 'btn-main', 'renew'));
    if (srv.state === 'outdated') return say('Il gioco è stato aggiornato', 'Questa pagina è più vecchia del server.', b('Ricarica la pagina', () => location.reload(), 'btn-main', 'reload'));
    this.drawn = true; const all = inOrder(srv.cities), last = all.find(c => !c.quarantine), guests = srv.invites.length; if (last || guests) this.app.ahead(); wrap(last && b([h('span', null, `Continua: ${last.name}`), h('small', null, cardLine(last))], () => this.app.open(last.id), 'btn-main', 'last'), all.length > 0 && b(citiesDoor(all.length), () => W.show('cities'), '', 'cities'), b('Nuova città', () => W.show('new'), last ? 'btn-sea' : 'btn-main', 'new'), !all.length && b(citiesDoor(0, srv.places.length), () => W.show('cities'), '', 'cities'), h('div', { class: 'duo' }, b('Scenari', () => W.show('scenarios'), '', 'scenarios'), b('Città pronte', () => W.show('demos'), '', 'demos')),
      h('div', { class: 'duo' }, b(guests ? `Inviti (${guests})` : 'Inviti', () => W.show('invites'), guests ? 'btn-sea' : '', 'invites'), b('Il golfo', () => W.show('gulf'), '', 'gulf')), !this.app.life && h('button', { type: 'button', class: 'btn btn-sea is-late', disabled: true, 'aria-hidden': 'true', tabindex: -1 }, h('span', null, 'Sfida del mese: il nome di quella di oggi'), h('small', null, 'Ancora')) /* its place is kept, so that nothing moves under the finger when it comes */, (this.app.life?.title() || []).map(t => b(t.small ? [h('span', null, t.title), h('small', null, t.small)] : t.title, t.run, 'btn-sea', t.id)), this.old > 0 && b('Porta le tue città sul server', () => W.show('bring'), 'btn-sea', 'bring'), foot); if (key) this.nav.querySelector(`[data-k="${CSS.escape(key)}"]`)?.focus({ preventScroll: true });
  }
  async again() { this.app.server.set('asking'); await this.ask(); }
  /** At home, from a computer that is not the server's: the invitation code and a name, or the return code. */
  entrance() {
    const srv = this.app.server, note = h('p', { class: 'note bad', role: 'alert', hidden: true }), f = (id, label, more) => h('label', { for: id }, label, h('input', { class: 'field', id, type: 'text', autocomplete: 'off', maxlength: 60, ...more })), code = f('ecode', 'Codice d’ingresso', { autocapitalize: 'characters' }), name = f('ename', 'Il tuo nome', { maxlength: 32 }), pass = f('epass', 'Codice di ritorno', { autocapitalize: 'characters' }); let back = false; pass.hidden = true;
    const val = l => l.lastChild.value.trim(), turn = h('button', { type: 'button', class: 'btn btn-link', onclick: () => { back = !back; name.hidden = back; pass.hidden = !back; turn.textContent = back ? 'È la prima volta' : 'Ho un codice di ritorno'; } }, 'Ho un codice di ritorno');
    return h('form', { class: 'enter', onsubmit: async e => { e.preventDefault(); note.hidden = true; const r = await srv.enter(back ? { code: val(code), pass: val(pass) } : { code: val(code), name: cleanText(val(name), 32) }); if (!r.ok) { note.textContent = r.error.text; note.hidden = false; return; } if (r.data.pass && !back) await this.app.windows.confirm({ title: `Benvenuto, ${r.data.you.name}`, text: `Il tuo codice di ritorno è ${r.data.pass}. Scrivilo: serve per rientrare da un altro browser.`, ok: 'L’ho scritto', cancel: 'Chiudi' }); await this.ask(); this.app.emit('entered'); } },
      h('p', { class: 'lead' }, 'Chi sei?'), ...doorWords(srv).map(t => h('p', null, t)), code, name, pass, note, h('button', { type: 'submit', class: 'btn btn-main' }, 'Entra'), turn);
  }
  chart() { const w = new World(SIZES.large); generateTerrain(w, { hills: 0.7, water: 0.75, trees: 0.45, coast: 'W', river: 2 }, this.bgSeed ||= 7 + (Date.now() % 900)); paintMap(this.sea, w, { contours: true }); }
  /** arg.done(id): called once the city is there (the gulf asks for one of its own). */
  build(b, arg, win) {
    const o = this.o, app = this.app, cv = h('canvas', { width: 480, height: 480, role: 'img', 'aria-label': 'Anteprima del territorio' }), info = h('p', { 'aria-live': 'polite' }); let timer;
    const draw = () => { const w = new World(SIZES[o.size]); generateTerrain(w, o.terrain, o.seed); paintMap(cv, w, { contours: true }); let land = 0; for (const v of w.water) if (!v) land++; info.textContent = `${w.size}×${w.size} caselle, ${Math.round(land / w.water.length * 100)}% di terraferma. È il punto di partenza: la terra si allarga da sola quando la città arriva ai bordi.`; }, later = () => { clearTimeout(timer); timer = setTimeout(draw, 60); };
    const seed = h('input', { class: 'field', type: 'text', id: 'nseed', maxlength: 24, value: o.seed, onchange: () => { o.seed = seedFrom(seed.value); seed.value = o.seed; draw(); } }), name = h('input', { class: 'field', type: 'text', id: 'nname', maxlength: 32, autocomplete: 'off', value: o.name || suggestName(o.seed), oninput: () => { o.name = name.value; } }), mayor = h('input', { class: 'field', type: 'text', id: 'nmayor', maxlength: 32, autocomplete: 'off', value: o.mayor || nameFor(app, o.seed), 'aria-describedby': 'nmayor-why', oninput: () => { o.mayor = mayor.value; } });
    const T = (k, label) => slider({ label, value: Math.round(o.terrain[k] * 100), step: 5, format: v => (v < 15 ? 'pochissimo' : v < 40 ? 'poco' : v < 65 ? 'quanto basta' : v < 85 ? 'molto' : 'moltissimo'), onInput: v => { o.terrain[k] = v / 100; later(); } });
    const go = async editor => { app.audio.play('fanfare'); const n = cleanText(name.value, 32) || suggestName(o.seed), options = foundingOf({ ...o, more: app.life?.options({ ...o, editor }) }, { name: n, mayor: cleanText(mayor.value, 32) || nameFor(app, o.seed), editor }); app.set('mayor', options.mayor); app.windows.close('new', false); if (await app.found(options, { tutorial: !editor, after: arg?.done })) { o.seed = randomSeed(); o.name = ''; } };
    b.append(h('form', { onsubmit: e => { e.preventDefault(); go(false); } }, h('div', { class: 'newgame' },
      h('div', { class: 'prev' }, cv, info, h('div', { class: 'form-row seed' }, h('label', { for: 'nseed' }, 'Codice del territorio'), seed, h('button', { type: 'button', class: 'btn', onclick: () => { const auto = !o.name || o.name === suggestName(o.seed); o.seed = randomSeed(); seed.value = o.seed; if (auto) { o.name = ''; name.value = suggestName(o.seed); } draw(); } }, 'Un altro'))),
      h('div', null, h('div', { class: 'form-row' }, h('label', { for: 'nname' }, 'Nome della città'), name), h('div', { class: 'form-row' }, h('label', { for: 'nmayor' }, 'Il tuo nome'), mayor, h('small', { id: 'nmayor-why', class: 'q-note' }, 'Lo leggerai sul giornale e sulla scheda del voto.')),
        segmented({ label: 'Mappa', value: o.size, options: [['small', 'Piccola'], ['medium', 'Media'], ['large', 'Grande']], onChange: v => { o.size = v; draw(); } }), h('fieldset', { class: 'eras' }, h('legend', null, 'Quando comincia'), ERAS.map(e => h('label', null, h('input', { type: 'radio', name: 'era', value: e.id, checked: e.id === o.era, onchange: () => { o.era = e.id; diff(); } }), h('span', { class: 'yr' }, String(e.year)), h('b', null, e.name), h('small', null, `${e.premise} ${e.note}`)))),
        toggle({ label: 'Terra vuota', desc: 'Si parte dall’anno scelto senza il primo abitato.', value: !o.settle, onChange: v => { o.settle = !v; diff(); } }), segmented({ label: 'Che mare ti aspetta', value: o.difficulty, options: Object.entries(DIFFICULTY).map(([k, d]) => [k, d.label]), onChange: v => { o.difficulty = v; diff(); } }), this.diffNote = h('p', null),
        T('hills', 'Colline'), T('water', 'Mare'), T('trees', 'Boschi'), segmented({ label: 'Costa', value: o.terrain.coast, options: [['auto', 'A caso'], ['N', 'Nord'], ['E', 'Est'], ['S', 'Sud'], ['W', 'Ovest'], ['island', 'Isola'], ['none', 'Nessuna']], onChange: v => { o.terrain.coast = v; draw(); } }), segmented({ label: 'Fiumi', value: o.terrain.river, options: [0, 1, 2, 3].map(v => [v, String(v)]), onChange: v => { o.terrain.river = v; draw(); } }),
        toggle({ label: 'Partita libera', desc: 'Fondi illimitati e tutto sbloccato.', value: o.sandbox, onChange: v => { o.sandbox = v; } }))),
      app.life?.founding(o, () => app.windows.render(win)),
      h('div', { class: 'actions sticky' }, h('button', { type: 'button', class: 'btn', onclick: () => go(true) }, 'Modella il terreno'), h('button', { type: 'submit', class: 'btn btn-main' }, 'Fonda la città'))));
    if (!app.life) app.windows.load().then(() => { if (app.life?.parts.length && app.windows.open.get('new') === win) app.windows.render(win); }, () => {}); // the registers were still on their way
    const diff = () => { const d = DIFFICULTY[o.difficulty], gift = (o.settle && ERAS.find(e => e.id === o.era)?.gift) || 0; this.diffNote.textContent = `Cassa di ${money(d.funds)}${gift ? `, più ${money(gift)} d’aiuto` : ''}. ${d.note}`; }; diff(); draw();
  }
}
function rose() { const g = s('svg', { viewBox: '-110 -110 220 220', class: 'rose', 'aria-hidden': 'true' }); for (let i = 0; i < 16; i++) { const a = i * 22.5, L = i % 4 === 0 ? 92 : i % 2 === 0 ? 66 : 44, w = i % 4 === 0 ? 11 : 7; g.append(s('path', { d: `M0 0L${w} ${-w * 1.4}L0 ${-L}Z`, fill: '#fbf5e6', stroke: '#17324a', transform: `rotate(${a})` }), s('path', { d: `M0 0L${-w} ${-w * 1.4}L0 ${-L}Z`, fill: i % 4 === 0 ? '#b4472a' : '#17324a', stroke: '#17324a', transform: `rotate(${a})` })); } for (const r of [54, 100, 104]) g.append(s('circle', { r, fill: 'none', stroke: '#17324a', 'stroke-width': r === 104 ? 2.5 : 1 })); for (let a = 0; a < 360; a += 10) g.append(s('line', { y1: -100, y2: a % 30 ? -96 : -91, stroke: '#17324a', transform: `rotate(${a})` })); return g; }

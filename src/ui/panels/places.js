// Inspect, data maps, disasters and dispatch, scenarios, offers, main index.
import { h, fmt, btn, money as ƒ } from '../dom.js';
import { icon } from '../icons.js';
import { DISASTERS, OVERLAYS } from '../../core/catalog.js';
import { MONTH_NAMES, DIFFICULTY } from '../../core/constants.js';
import { paintMap } from '../mapdraw.js';
import { legendBody } from '../hud.js';
import { api } from '../bridge.js';
const OV_ICON = { none: 'compass', zones: 'house', power: 'bolt', water: 'drop', traffic: 'road', pollution: 'mill', value: 'coins', crime: 'lock', police: 'shield', fire: 'flame', fireRisk: 'siren', health: 'cross', education: 'cap', density: 'people', growth: 'chart', transit: 'bus', waste: 'bin' };
const DIS_ICON = { fire: 'flame', flood: 'drop', tornado: 'storm', quake: 'level', storm: 'thunder', riot: 'people', plane: 'plane', toxic: 'cloud', meltdown: 'atom', volcano: 'raise', landslide: 'lower', blackout: 'bolt', meteor: 'star', crab: 'shell' };
export function places(app) {
  const W = app.windows, G = () => app.game, S = () => app.game.state;
  W.define('query', {
    title: 'Ispezione', icon: 'lens', width: 360, live: 'live', onClose: () => { if (!app.tool) app.view?.setCursor(null); },
    build(b, { x, y }, w) {
      const q = G().query(x, y); w.title.textContent = q.title; const bl = q.building; const im = bl && app.palette.thumb({ building: bl.type }); b.append(im ? h('img', { src: im, alt: '', style: { float: 'right', width: '92px', margin: '0 0 8px 12px' } }) : '', h('dl', { class: 'qrows' }, q.rows.map(r => [h('dt', null, r.label), h('dd', { class: r.tone ? 'tone-' + r.tone : '' }, r.value)])), (q.notes || []).map(n => h('p', { class: 'note' }, n.text ?? n)));
      const sg = G().world.signs.find(s => s.x === x && s.y === y); b.append(h('div', { class: 'actions left' }, btn(sg ? 'Modifica cartello' : 'Pianta cartello', () => app.commit({ tool: 'sign', x0: x, y0: y, x1: x, y1: y })), bl && !bl.grown && btn('Demolisci', async () => { const cmd = { tool: 'bulldoze', x0: x, y0: y, x1: x, y1: y }, p = G().preview(cmd); if (await W.confirm({ title: `Demolire ${q.title}?`, text: p.ok ? `Costa ${ƒ(p.cost)}.` : p.error, ok: 'Demolisci', danger: true })) { if (app.run(cmd)) W.close('query'); } })));
    },
  });
  W.define('datamap', {
    title: 'Mappe dei dati', icon: 'map', width: 640, live: 'overlay',
    build(b) {
      const cv = h('canvas', { class: 'bigmap', width: 512, height: 512, tabindex: 0, role: 'img', 'aria-label': `Mappa: ${OVERLAYS[app.overlay]}. Tocca per spostarti.` }); const p = () => { if (!cv.isConnected && cv.dataset.seen) return clearInterval(t); paintMap(cv, G().world, { mode: app.overlay }); app.hud.quad(cv, app.view, G().world.size); cv.dataset.seen = 1; }, t = setInterval(p, 1500); p(); app.hud.bindMini(cv); cv.addEventListener('pointerup', p);
      b.append(h('div', { class: 'newgame' }, h('div', { class: 'prev' }, cv, app.overlay !== 'none' && h('div', { style: { 'margin-top': '8px' } }, legendBody(app.overlay))), h('div', { class: 'menu-grid', role: 'group', 'aria-label': 'Dati da mostrare' }, Object.entries(OVERLAYS).map(([id, n]) => h('button', { type: 'button', 'data-k': 'ov-' + id, 'aria-pressed': String(app.overlay === id), style: app.overlay === id ? { background: 'var(--sea)', color: '#fff' } : null, onclick: () => app.setOverlay(id) }, icon(OV_ICON[id], 24), n)))));
    },
  });
  W.define('disasters', {
    title: 'Emergenze', icon: 'siren', width: 520, live: 'live',
    build(b) {
      const st = S(), act = st.disasters, u = st.units; b.append(act.length ? h('ul', { class: 'rows' }, act.map(d => h('li', null, icon(DIS_ICON[d.type] || 'siren', 28), h('div', { class: 'grow' }, h('b', null, DISASTERS[d.type]?.name || d.type), h('small', null, 'In corso')), Number.isFinite(d.x) && btn('Vai', () => app.jump(d.x, d.y), 'btn-sea')))) : h('p', { class: 'note ok' }, 'Nessuna emergenza in corso.'), h('h3', { class: 'sec' }, 'Soccorsi'), h('ul', { class: 'rows' }, [['police', 'Polizia', 'shield'], ['fire', 'Pompieri', 'flame'], ['medic', 'Protezione civile', 'cross']].map(([k, n, ic]) => { const m = api.maxUnits(G(), k); return h('li', null, icon(ic, 26), h('div', { class: 'grow' }, h('b', null, n), h('small', null, `${u[k].length} schierate${m != null ? ` su ${m}` : ''}`)), btn('Invia', () => { W.close('disasters'); app.setTool('dispatch_' + k); }, 'btn-sea', { disabled: m === 0 })); })), h('h3', { class: 'sec' }, 'Metti alla prova la città'), h('p', null, h('small', null, 'Scateni un’emergenza vera, con danni veri. Conviene salvare prima.')), h('div', { class: 'menu-grid' }, Object.entries(DISASTERS).map(([id, d]) => h('button', { type: 'button', 'data-k': 'd-' + id, onclick: async () => { if (!(await W.confirm({ title: d.name + '?', text: 'La città subirà danni reali e non si potrà annullare.', ok: 'Scatena', danger: true }))) return; W.close('disasters'); const r = G().triggerDisaster(id); if (r === false || r?.ok === false || r == null && !S().disasters.length && id !== 'blackout') app.toast({ text: r?.error || `${d.name}: qui e ora non può accadere.`, tone: 'warn' }); else if (!S().speed) app.setSpeed(1); } }, icon(DIS_ICON[id], 26), d.name))));
    },
  });
  const goals = sc => h('ul', { class: 'rows' }, (sc.goals || []).map(g => { const r = api.goal(G(), g); return h('li', null, icon(r.done ? 'check' : 'flag', 24), h('div', { class: 'grow' }, h('b', null, r.text), h('small', null, `Ora: ${fmt(r.value)}${r.unit ? ' ' + r.unit : ''}`), h('div', { class: 'meter t-ok', role: 'meter', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': Math.round(r.progress * 100), 'aria-label': r.text }, h('i', { style: { width: r.progress * 100 + '%' } })))); }));
  W.define('scenario', {
    title: 'Obiettivi', icon: 'flag', width: 500, live: 'live',
    build(b, _, w) {
      const sc = S().scenario; if (!sc) { b.append(h('p', { class: 'empty' }, 'Questa è una partita libera: gli obiettivi li scegli tu.')); return; } w.title.textContent = sc.name; const left = api.monthsLeft(G()), when = `${MONTH_NAMES[sc.deadline.month].toLowerCase()} ${sc.deadline.year}`;
      if (sc.status === 'won') b.append(h('p', { class: 'note ok' }, 'Scenario riuscito. La città resta tua: puoi continuare senza limiti.')); if (sc.status === 'lost') b.append(h('p', { class: 'note bad' }, 'Tempo scaduto. Puoi proseguire in libertà o ricominciare dal titolo.')); b.append(h('p', { class: 'lead' }, sc.brief), sc.status === 'active' && h('p', null, 'Scadenza: ', h('b', null, when), left > 24 ? `, fra ${Math.floor(left / 12)} anni.` : left === 1 ? ', manca un mese.' : `, mancano ${left} mesi.`), goals(sc), h('div', { class: 'actions' }, btn(sc.status === 'won' || sc.status === 'lost' ? 'Continua' : 'Al lavoro', () => { W.close('scenario'); if (!S().speed) app.setSpeed(1); }, 'btn-main')));
    },
  });
  W.define('scenarios', {
    title: 'Scenari', icon: 'flag', modal: true, width: 680,
    build(b) { b.append(h('div', { class: 'scen' }, api.scenarios().map(s => h('article', null, h('h3', null, s.name), h('p', null, s.brief), h('p', null, h('small', null, `Dal ${s.year}, ${s.years} anni di tempo, gestione ${DIFFICULTY[s.difficulty].label.toLowerCase()}`)), h('ul', null, s.goals.map(g => h('li', null, api.goalText(g)))), h('div', { class: 'actions' }, btn('Accetta l’incarico', () => { W.close('scenarios', false); app.start({ scenario: s.id, mayor: app.title.o.mayor || 'Sindaco' }); }, 'btn-main')))))); },
  });
  W.define('offers', {
    title: 'Proposte e petizioni', icon: 'scroll', width: 500, live: 'offer',
    build(b, _, w) {
      const l = S().offers; if (!l.length) { b.append(h('p', { class: 'empty' }, 'Sulla scrivania non c’è nulla in attesa.')); return; } const ans = (o, v) => { const r = G().answerOffer(o.id, v); if (r?.ok === false) { app.audio.play('error'); app.toast({ text: r.error, tone: 'warn' }); return; } app.audio.play(v ? 'coin' : 'paper'); app.hud.update(); if (W.open.has('offers')) W.render(w); }; for (const o of l) b.append(h('article', { class: 'advisor', style: { display: 'block' } }, h('h3', null, o.title), h('p', null, o.text), o.expires && h('small', null, `Risposta entro ${Math.max(1, o.expires - S().totalDays)} giorni.`), h('div', { class: 'actions' }, Number.isFinite(o.x) && btn('Vedi il luogo', () => app.jump(o.x, o.y)), btn(o.noLabel || 'Rifiuta', () => ans(o, false)), btn(o.yesLabel || 'Accetta', () => ans(o, true), 'btn-main'))));
    },
  });
  W.define('signs', { title: 'Cartelli', icon: 'sign', width: 400, build(b, _, w) { const l = G().world.signs; b.append(l.length ? h('ul', { class: 'rows' }, l.map(s => h('li', null, h('div', { class: 'grow' }, h('b', null, s.text)), btn('Vai', () => app.jump(s.x, s.y)), btn('Togli', () => { app.run({ tool: 'sign', x0: s.x, y0: s.y, x1: s.x, y1: s.y, text: '' }); W.render(w); })))) : h('p', { class: 'empty' }, 'Nessun cartello.'), btn('Pianta un cartello', () => { W.close('signs'); app.setTool('sign'); }, 'btn-main')); } });
  const M = [['budget', 'Bilancio', 'coins'], ['taxes', 'Tasse', 'percent'], ['loans', 'Prestiti', 'bank'], ['ordinances', 'Ordinanze', 'scroll'], ['population', 'Popolazione', 'people'], ['education', 'Istruzione', 'cap'], ['industry', 'Industrie', 'works'], ['neighbors', 'Vicini', 'deal'], ['datamap', 'Mappe dati', 'map'], ['graphs', 'Grafici', 'chart'], ['stats', 'Statistiche', 'table'], ['advisors', 'Consiglio', 'bubble'], ['news', 'Giornale', 'news'], ['offers', 'Proposte', 'poll'], ['approval', 'Consenso', 'poll'], ['achievements', 'Traguardi', 'cup'], ['disasters', 'Emergenze', 'siren'], ['scenario', 'Obiettivi', 'flag'], ['signs', 'Cartelli', 'sign'], ['saves', 'Salva e carica', 'save'], ['settings', 'Impostazioni', 'gear'], ['shortcuts', 'Comandi', 'help']];
  W.define('menu', { title: 'Registri', icon: 'menu', width: 520, build(b) { const n = S().offers.length; b.append(h('div', { class: 'menu-grid' }, M.map(([id, t, ic]) => h('button', { type: 'button', onclick: () => { W.close('menu', false); W.show(id); } }, icon(ic, 27), t, id === 'offers' && n ? ` (${n})` : '')), h('button', { type: 'button', onclick: () => { W.close('menu'); app.setPhoto(true); } }, icon('camera', 27), 'Foto'), h('button', { type: 'button', onclick: () => { W.close('menu'); app.settings.tutorialDone = false; app.tutorial.start(); } }, icon('compass', 27), 'Guida'), h('button', { type: 'button', onclick: () => { W.close('menu'); app.toTitle(); } }, icon('back', 27), 'Titolo'))); } });
}

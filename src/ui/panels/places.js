// Inspect, data maps, disasters and dispatch, scenarios, offers, main index.
import { h, fmt, btn, isPhone, money as ƒ } from '../dom.js';
import { icon, weatherIcon } from '../icons.js';
import { DISASTERS, OVERLAYS } from '../../core/catalog.js';
import { MONTH_NAMES, DIFFICULTY } from '../../core/constants.js';
import { paintMap } from '../mapdraw.js';
import { legendBody } from '../hud.js';
import { api } from '../bridge.js';
import { NO_CREW } from '../catalogue.js';
const OV_ICON = { none: 'compass', zones: 'house', power: 'bolt', water: 'drop', traffic: 'road', pollution: 'mill', value: 'coins', crime: 'lock', police: 'shield', fire: 'flame', fireRisk: 'siren', health: 'cross', education: 'cap', density: 'people', growth: 'chart', transit: 'bus', waste: 'bin' };
const DIS_ICON = { fire: 'flame', flood: 'drop', tornado: 'storm', quake: 'level', storm: 'thunder', riot: 'people', plane: 'plane', toxic: 'cloud', meltdown: 'atom', volcano: 'raise', landslide: 'lower', blackout: 'bolt', meteor: 'star', crab: 'shell' };
export function places(app) {
  const W = app.windows, G = () => app.game, S = () => app.game.state;
  W.define('query', {
    title: 'Ispezione', icon: 'lens', width: 372, live: 'live', onClose: () => { if (!app.tool || app.tool.id === 'query') app.view?.setCursor(null); },
    build(b, { x, y }, w) {
      const q = api.inspect(G(), x, y); if (!q) return; w.title.textContent = q.title; const bl = q.building, im = bl && app.palette.thumb({ building: bl.type }), all = w.more, F = all ? q.facts : q.facts.slice(0, im ? 5 : 6), T = t => (t ? 'tone-' + t : '');
      b.append(q.problems.map(t => h('p', { class: 'note bad' }, t)), h('div', { class: 'q-top' }, h('dl', { class: 'qrows' }, F.map(r => [h('dt', null, r.label), h('dd', { class: T(r.tone) }, r.value)])), im && h('img', { src: im, alt: '' })),
        q.cover.length > 0 && h('ul', { class: 'q-cover', 'aria-label': 'Servizi che arrivano qui' }, q.cover.map(c => h('li', { class: c.share < 15 ? 'off' : '', title: `${c.label}: copertura ${c.share}%` }, icon(c.icon, 20), h('span', null, c.label), h('b', null, c.share < 15 ? 'manca' : c.share + '%')))),
        q.place.length > 0 && h('ul', { class: 'q-place' }, q.place.map(r => h('li', null, h('span', null, r.label), h('div', { class: 'meter ' + ({ bad: 't-bad', good: 't-ok' }[r.tone] || 't-mid') }, h('i', { style: { width: r.share + '%' } })), h('b', { class: T(r.tone) }, r.word || r.share + '%')))),
        (all ? q.notes : q.notes.slice(0, 1)).map(n => h('p', { class: 'q-note' }, n)));
      const sg = G().world.signs.find(s => s.x === x && s.y === y), more = q.facts.length > F.length || q.notes.length > 1; b.append(h('div', { class: 'actions left' }, api.whyHere(G(), x, y) && btn('Perché non cresce?', () => { if (!isPhone()) { const p = w.el.getBoundingClientRect(), k = app.settings.uiScale || 1; W.pos.set('why', { x: p.left / k, y: p.top / k }); } W.close('query', false); W.show('why', { x, y }); app.view.setCursor({ tiles: [{ x, y, ok: true }], ok: true, tool: 'query' }); }, 'btn-sea', { 'data-k': 'why' }), (more || all) && btn(all ? 'Meno' : 'Altri dati', () => { w.more = !all; W.render(w); }, '', { 'data-k': 'more' }), btn(sg ? 'Modifica cartello' : 'Cartello', () => app.commit({ tool: 'sign', x0: x, y0: y, x1: x, y1: y }), '', { 'data-k': 'sign' }), bl && !bl.grown && btn('Demolisci', async () => { const cmd = { tool: 'bulldoze', x0: x, y0: y, x1: x, y1: y }, p = G().preview(cmd); if (await W.confirm({ title: `Demolire ${q.title}?`, text: p.ok ? `Costa ${ƒ(p.cost)}.` : p.error, ok: 'Demolisci', danger: true })) { if (app.run(cmd)) W.close('query'); } }, '', { 'data-k': 'raze' })));
    },
  });
  W.define('datamap', {
    title: 'Mappe dei dati', icon: 'map', width: 640, live: 'overlay',
    build(b) {
      const cv = h('canvas', { class: 'bigmap', width: 512, height: 512, tabindex: 0, role: 'img', 'aria-label': `Mappa: ${OVERLAYS[app.overlay]}. Tocca per spostarti.` }); const p = () => { if (!cv.isConnected && cv.dataset.seen) return clearInterval(t); paintMap(cv, G().world, { mode: app.overlay }); app.hud.quad(cv, app.view, G().world.size); cv.dataset.seen = 1; }, t = setInterval(p, 1500); p(); app.hud.bindMini(cv); cv.addEventListener('pointerup', p);
      b.append(h('div', { class: 'newgame' }, h('div', { class: 'prev' }, cv, app.overlay !== 'none' && h('div', { style: { 'margin-top': '8px' } }, legendBody(app.overlay))), h('div', { class: 'menu-grid', role: 'group', 'aria-label': 'Dati da mostrare' }, Object.entries(OVERLAYS).map(([id, n]) => h('button', { type: 'button', 'data-k': 'ov-' + id, 'aria-pressed': String(app.overlay === id), style: app.overlay === id ? { background: 'var(--sea)', color: '#fff' } : null, onclick: () => app.setOverlay(id) }, icon(OV_ICON[id], 24), n)))));
      if (isPhone() && app.overlay !== 'none') b.append(h('div', { class: 'actions sticky' }, btn('Guardala sulla città', () => W.close('datamap'), 'btn-main', { 'data-k': 'see' })));
    },
  });
  W.define('disasters', {
    title: 'Emergenze', icon: 'siren', width: 520, live: 'live',
    build(b) {
      const st = S(), act = st.disasters, u = st.units; b.append(act.length ? h('ul', { class: 'rows' }, act.map(d => h('li', null, icon(DIS_ICON[d.type] || 'siren', 28), h('div', { class: 'grow' }, h('b', null, DISASTERS[d.type]?.name || d.type), h('small', null, d.type === 'fire' || d.crowd == null ? 'In corso' : `In corso, ${fmt(d.crowd)} persone`)), Number.isFinite(d.x) && btn('Vai', () => app.jump(d.x, d.y), 'btn-sea')))) : h('p', { class: 'note ok' }, 'Nessuna emergenza in corso.'), h('h3', { class: 'sec' }, 'Soccorsi'), h('ul', { class: 'rows' }, [['police', 'Polizia', 'shield'], ['fire', 'Pompieri', 'flame'], ['medic', 'Protezione civile', 'cross']].map(([k, n, ic]) => { const m = api.maxUnits(G(), k); return h('li', null, icon(ic, 26), h('div', { class: 'grow' }, h('b', null, n), h('small', null, m === 0 ? NO_CREW[k] + '.' : `${fmt(u[k].length)} squadre schierate su ${fmt(m)}`)), btn('Invia', () => { W.close('disasters'); app.setTool('dispatch_' + k); }, 'btn-sea', { disabled: m === 0 || !G().disasters.hasEmergency() })); })), h('h3', { class: 'sec' }, 'Metti alla prova la città'), h('p', null, h('small', null, 'Scateni un’emergenza vera, con danni veri. Conviene salvare prima.')), h('div', { class: 'menu-grid' }, Object.entries(DISASTERS).map(([id, d]) => h('button', { type: 'button', 'data-k': 'd-' + id, onclick: async () => { if (!(await W.confirm({ title: d.name + '?', text: 'La città subirà danni reali e non si potrà annullare.', ok: 'Scatena', danger: true }))) return; W.close('disasters'); const r = G().triggerDisaster(id); if (r === false || r?.ok === false || r == null && !S().disasters.length && id !== 'blackout') app.toast({ text: r?.error || `${d.name}: qui e ora non può accadere.`, tone: 'warn' }); else if (!S().speed) app.setSpeed(1); } }, icon(DIS_ICON[id], 26), d.name))));
    },
  });
  const goals = sc => h('ul', { class: 'rows' }, (sc.goals || []).map(g => { const r = api.goal(G(), g); return h('li', null, icon(r.done ? 'check' : 'flag', 24), h('div', { class: 'grow' }, h('b', null, r.text), h('small', null, `Ora: ${fmt(r.value)}${r.unit ? ' ' + r.unit : ''}`), h('div', { class: 'meter t-ok', role: 'meter', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': Math.round(r.progress * 100), 'aria-label': r.text }, h('i', { style: { width: r.progress * 100 + '%' } })))); }));
  W.define('scenario', {
    title: 'Obiettivi', icon: 'flag', width: 500, live: 'live',
    build(b, _, w) {
      const sc = S().scenario; if (!sc) { b.append(h('p', { class: 'empty' }, 'Questa è una partita libera: gli obiettivi li scegli tu.')); return; } w.title.textContent = sc.name; const left = api.monthsLeft(G()), when = `${MONTH_NAMES[sc.deadline.month].toLowerCase()} ${sc.deadline.year}`;
      if (sc.status === 'won') b.append(h('p', { class: 'note ok' }, 'Scenario riuscito. La città resta tua: puoi continuare senza limiti.')); if (sc.status === 'lost') b.append(h('p', { class: 'note bad' }, 'Tempo scaduto. Puoi proseguire in libertà o ricominciare dal titolo.')); b.append(h('p', { class: 'lead' }, sc.brief), sc.status === 'active' && h('p', null, 'Scadenza: ', h('b', null, when), left > 24 ? `, fra ${Math.floor(left / 12)} anni.` : left === 1 ? ', manca un mese.' : `, mancano ${left} mesi.`), goals(sc), h('div', { class: 'actions sticky' }, btn(sc.status === 'won' || sc.status === 'lost' ? 'Continua' : 'Al lavoro', () => { W.close('scenario'); if (!S().speed) app.setSpeed(1); }, 'btn-main')));
    },
  });
  W.define('scenarios', {
    title: 'Scenari', icon: 'flag', modal: true, width: 680,
    build(b) { b.append(h('div', { class: 'scen' }, api.scenarios().map(s => h('article', null, h('h3', null, s.name), h('p', null, s.brief), h('p', null, h('small', null, `Dal ${s.year}, ${s.years} anni di tempo, gestione ${DIFFICULTY[s.difficulty].label.toLowerCase()}`)), h('ul', null, s.goals.map(g => h('li', null, api.goalText(g)))), h('div', { class: 'actions' }, btn('Accetta l’incarico', async () => { try { await app.engine(); } catch { return; } W.close('scenarios', false); app.start({ scenario: s.id, mayor: app.title.o.mayor || 'Sindaco' }); }, 'btn-main')))))); },
  });
  W.define('offers', {
    title: 'Proposte e petizioni', icon: 'scroll', width: 500, live: 'offer',
    build(b, _, w) {
      const l = S().offers; if (!l.length) { b.append(h('p', { class: 'empty' }, 'Sulla scrivania non c’è nulla in attesa.')); return; } const ans = (o, v) => { const r = G().answerOffer(o.id, v); if (r?.ok === false) { app.audio.play('error'); app.toast({ text: r.error, tone: 'warn' }); return; } app.audio.play(v ? 'coin' : 'paper'); app.hud.update(); if (W.open.has('offers')) W.render(w); }; for (const o of l) b.append(h('article', { class: 'advisor', style: { display: 'block' } }, h('h3', null, o.title), h('p', null, o.text), o.expires && h('small', null, `Risposta entro ${Math.max(1, o.expires - S().totalDays)} giorni.`), h('div', { class: 'actions' }, Number.isFinite(o.x) && btn('Vedi il luogo', () => app.jump(o.x, o.y)), btn(o.noLabel || 'Rifiuta', () => ans(o, false)), btn(o.yesLabel || 'Accetta', () => ans(o, true), 'btn-main'))));
    },
  });
  W.define('signs', { title: 'Cartelli', icon: 'sign', width: 400, build(b, _, w) { const l = G().world.signs; b.append(l.length ? h('ul', { class: 'rows' }, l.map(s => h('li', null, h('div', { class: 'grow' }, h('b', null, s.text)), btn('Vai', () => app.jump(s.x, s.y)), btn('Togli', () => { app.run({ tool: 'sign', x0: s.x, y0: s.y, x1: s.x, y1: s.y, text: '' }); W.render(w); })))) : h('p', { class: 'empty' }, 'Nessun cartello.'), btn('Pianta un cartello', () => { W.close('signs'); app.setTool('sign'); }, 'btn-main')); } });
  const M = [['I conti', [['budget', 'Bilancio', 'coins'], ['taxes', 'Tasse', 'percent'], ['loans', 'Prestiti', 'bank'], ['ordinances', 'Ordinanze', 'scroll']]], ['La città', [['advisors', 'Consiglio', 'bubble'], ['offers', 'Proposte', 'deal'], ['datamap', 'Mappe', 'map'], ['disasters', 'Emergenze', 'siren'], ['news', 'Giornale', 'news'], ['scenario', 'Obiettivi', 'flag'], ['neighbors', 'Vicini', 'road'], ['signs', 'Cartelli', 'sign']]],
    ['La gente e i numeri', [['population', 'Abitanti', 'people'], ['approval', 'Consenso', 'poll'], ['education', 'Istruzione', 'cap'], ['industry', 'Industrie', 'works'], ['graphs', 'Grafici', 'chart'], ['stats', 'Riepilogo', 'table'], ['achievements', 'Traguardi', 'cup']]], ['La partita', [['saves', 'Salva, apri', 'save'], ['settings', 'Opzioni', 'gear'], ['help', 'Manuale', 'help']]]];
  W.define('menu', { title: 'Registri', icon: 'menu', width: 560, build(b) {
    const n = S().offers.length, st = S(), wx = st.weather || {}, item = (t, ic, f, badge) => h('button', { type: 'button', onclick: f }, icon(ic, 25), t, badge && h('span', { class: 'badge' }, badge)), act = { photo: () => { W.close('menu'); app.setPhoto(true); }, guide: () => { W.close('menu'); app.settings.tutorialDone = false; app.tutorial.start(); }, title: () => { W.close('menu'); app.toTitle(); } };
    b.append(h('p', { class: 'menu-now' }, icon(weatherIcon(wx.type), 20), h('b', null, st.name), ` ${wx.label || ''}, ${Math.round(wx.temp ?? 0)}°, ${(wx.seasonLabel || '').toLowerCase()}`), M.map(([name, l]) => [h('h3', { class: 'sec' }, name), h('div', { class: 'menu-grid' }, l.map(([id, t, ic]) => item(t, ic, () => { W.close('menu', false); W.show(id); }, id === 'offers' && n ? String(n) : id === 'disasters' && st.disasters.length ? String(st.disasters.length) : null)), name === 'La partita' && [item('Foto', 'camera', act.photo), item('Primi passi', 'compass', act.guide), item('Titolo', 'back', act.title)])]));
  } });
}

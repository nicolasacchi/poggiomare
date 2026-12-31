// Who is inside: families, firms, streets, and one person followed for a day. Details come from sim.modern on request and are kept until something changes.
import { share } from '../../core/sim/util.js';
import { h, fmt, fmt1, btn, clamp, isPhone, waiting } from '../dom.js';
import { icon } from '../icons.js';
import { bars, SERIES } from '../charts.js';
import { NET } from '../../core/constants.js';
import { BUILDINGS } from '../../core/catalog.js';
import { isModern, nice } from './words.js';
import { flowChart, hourName } from './daychart.js';

const fl = v => `ƒ\u00a0${(+v || 0).toLocaleString('it-IT', { maximumFractionDigits: 2 })}`, clock = m => `${String((m / 60 | 0) % 24).padStart(2, '0')}:${String(m % 60 | 0).padStart(2, '0')}`;
const GRADE = { A: '#1b7358', B: '#3f7a35', C: '#6b6f12', D: '#8f6200', E: '#a4541a', F: '#a92f1f', G: '#7d1f2a' }, MOOD = { 'in crescita': 'good', 'in difficoltà': 'bad' };
const quote = l => l.length > 0 && h('ul', { class: 'ps-say' }, l.map(o => h('li', { class: o.tone === 'good' ? 'good' : 'bad' }, icon(o.tone === 'good' ? 'star' : 'bubble', 17), h('q', null, nice(o.text)))));
const VEHICLE = [['cars', 'Auto a motore', 0], ['electric', 'Auto elettriche', 2], ['driverless', 'Senza guidatore', 4], ['motorbikes', 'Moto', 5], ['vans', 'Furgoni', 3], ['lorries', 'Camion', 1], ['buses', 'Bus a gasolio', 1], ['electricBuses', 'Bus elettrici', 2], ['trams', 'Tram', 4], ['carts', 'Carri', 3], ['bikes', 'Biciclette', 2], ['scooters', 'Monopattini', 5]];
/** Pure: vehicles of a street from the most to the least frequent, without the absent ones. */
export const mixRows = mix => VEHICLE.map(([k, label, c]) => ({ label, value: mix[k] || 0, color: SERIES[c] })).filter(r => r.value > 0).sort((a, b) => b.value - a.value);

export function definePeople(app) {
  const W = app.windows, M = () => app.game?.sim?.modern; let memo = { key: '' };
  const told = (key, make) => { const g = app.game; if (g.sim.remote) return make(); const k = `${key}|${g.state.totalDays}|${g.state.cityId}`; if (memo.key !== k || memo.game !== g) memo = { key: k, game: g, v: make() }; return memo.v; };
  const energyChip = e => e?.class && h('li', null, h('small', null, 'Classe energetica'), h('b', null, h('i', { class: 'ps-class', style: { background: GRADE[e.class] } }, e.class), e.heating));
  const families = (d, w, back) => {
    const open = w.fam ||= new Set([0]), more = w.fams || 3;
    return [h('ul', { class: 'ps-list' }, d.families.slice(0, more).map((f, i) => { const on = open.has(i), n = f.tourists || f.people.length; return h('li', null, h('button', { type: 'button', class: 'ps-row', 'aria-expanded': String(on), 'data-k': 'f-' + i, onclick: () => { on ? open.delete(i) : open.add(i); W.render(w); } }, icon(f.tourists ? 'sun' : 'house', 22), h('span', null, h('b', null, f.name), h('small', null, f.tourists ? `${n} ospiti, ${fl(f.rent)} l’anno` : `${n} ${n === 1 ? 'persona' : 'persone'}, qui dal ${f.since}`)), icon(on ? 'minus' : 'plus', 17)),
      on && h('div', { class: 'ps-in' }, f.note && h('p', { class: 'q-note' }, f.note), f.people.map(p => h('button', { type: 'button', class: 'ps-who', 'data-k': 'w-' + p.id, 'aria-label': `${p.name}, ${p.age} anni, ${p.job}. Apri la giornata`, onclick: () => { W.close('query', false); W.show('citizen', { id: p.id, back }); } }, h('span', null, h('b', null, p.name), h('small', null, [`${p.age} anni`, p.job, p.work && p.mode !== 'home' ? `${p.work.name.toLowerCase()}, ${p.travel}` : p.travel].filter(Boolean).join(', '))), icon('eye', 18))), !f.tourists && h('p', { class: 'ps-money' }, `Affitto ${fl(f.rent)} l’anno`, f.burden ? h('span', { class: f.burden > .36 ? 'tone-bad' : '' }, `, ${share(f.burden * 100)} di quanto entra`) : ', nessuno stipendio', `. ${fmt(f.area)} m², ${fmt(f.kwh)} kWh l’anno.`))); })),
      d.families.length > more && btn('Altre famiglie', () => { w.fams = more + 9; W.render(w); }, 'btn-link', { 'data-k': 'fams' }), d.households > d.families.length && more >= d.families.length && h('p', { class: 'q-note' }, `Ecco ${d.families.length} case su ${fmt(d.households)}.`)];
  };
  const firms = (d, w) => { const more = w.fams || 4; return [h('ul', { class: 'ps-list' }, d.firms.slice(0, more).map(f => h('li', { class: 'ps-firm' }, icon(d.kind === 'officine' ? 'works' : 'shop', 22), h('span', null, h('b', null, f.name), h('small', null, [`${fmt(f.employees)} ${f.employees === 1 ? 'addetto' : 'addetti'}`, `dal ${f.since}`, f.fromHome > 0 && `${f.fromHome} da casa`, f.online > .05 && `${Math.round(f.online * 100)}% di vendite in rete`].filter(Boolean).join(', '))), h('span', { class: 'tone-pill ' + (MOOD[f.mood] || '') }, f.mood)))), d.firms.length > more && btn('Altre imprese', () => { w.fams = more + 8; W.render(w); }, 'btn-link', { 'data-k': 'fams' }), d.companies > d.firms.length && more >= d.firms.length && h('p', { class: 'q-note' }, `Ecco ${d.firms.length} imprese su ${fmt(d.companies)}.`)]; };
  const fold = (w, on, open, shut) => btn(on ? shut : open, () => { w.who = !on; W.render(w); if (!on) w.body.querySelector('.ps')?.scrollIntoView({ block: 'start', behavior: app.settings.reducedMotion ? 'auto' : 'smooth' }); }, on ? '' : 'btn-sea', { 'data-k': 'who', 'aria-expanded': String(on) });

  /** The part of the inspect window that tells who is there. Empty where nobody lives, works or drives. */
  function inspect(x, y, w) {
    const m = M(), g = app.game; if (!m || !g.world.inb(x, y)) return null; const at = `${x},${y}`; if (w.whoAt !== at) { w.whoAt = at; w.fam = null; w.fams = 0; w.flow = null; }
    const b = g.world.buildingAt(x, y), on = !!w.who, tall = v => { if (w.el.classList.contains('ps-tall') !== v) w.el.classList.toggle('ps-tall', v); }; tall(on); // written only when it changes: this runs every second
    if (!b) {
      const v = g.world.net[g.world.idx(x, y)]; if (!(v & (NET.ROAD | NET.HIGHWAY | NET.RAMP | NET.TRAM | NET.BIKE))) { tall(false); return null; } const r = told('r' + at, () => m.roadDetail(x, y)); if (!r) return null;
      if (!r.perDay) return h('section', { class: 'ps' }, h('p', null, 'Per ora non passa nessuno.'));
      return h('section', { class: 'ps', 'aria-label': 'Chi passa di qui' }, h('p', null, nice(r.summary)), fold(w, on, 'Chi passa di qui', 'Chiudi il traffico'), on && [h('h3', { class: 'sec' }, 'Ora per ora'), flowChart(r.hours, r.peakHour, `Mezzi all’ora: il massimo è ${fmt(r.peakFlow)} alle ${r.peakHour}.`, w.flow ||= {}), h('h3', { class: 'sec' }, 'Mezzi al giorno'), bars(mixRows(r.mix)), h('ul', { class: 'ps-chips' }, r.speed != null && h('li', null, h('small', null, 'Velocità'), h('b', null, `${fmt(r.speed)} km/h`)), h('li', null, h('small', null, 'Rumore'), h('b', { class: r.noise > 68 ? 'tone-bad' : '' }, `${fmt(r.noise)} dB`)), h('li', null, h('small', null, 'Ora di punta'), h('b', null, hourName(r.peakHour))))]);
    }
    const d = told(`b${b.id}|${Math.round(b.people || 0)}|${b.powered}|${b.watered}|${b.level}`, () => m.describe(b)); if (!d) return null;
    if (d.kind === 'vuoto') return h('section', { class: 'ps' }, h('p', null, nice(d.summary)));
    if (d.kind === 'servizio') return isModern(b.type) ? h('section', { class: 'ps', 'aria-label': 'Come lavora' }, d.summary && d.summary !== BUILDINGS[b.type]?.desc && h('p', null, nice(d.summary)), h('dl', { class: 'qrows' }, d.rows.filter(r => !/^(Addetti|Gestione)$/.test(r.label)).map(r => [h('dt', null, r.label), h('dd', { class: r.tone === 'neutral' ? '' : 'tone-' + r.tone }, r.value)]))) : d.opinions.length > 0 && h('section', { class: 'ps' }, quote(d.opinions.slice(0, 1)));
    const home = d.kind === 'case', some = home ? d.families.length : d.firms.length;
    return h('section', { class: 'ps', 'aria-label': home ? 'Chi ci abita' : 'Chi ci lavora' }, h('p', null, nice(d.summary)), quote(d.opinions.slice(0, on ? 5 : 1)), some > 0 && fold(w, on, home ? 'Chi ci abita' : 'Chi ci lavora', 'Chiudi l’elenco'),
      on && [h('ul', { class: 'ps-chips' }, energyChip(d.energy), home && h('li', null, h('small', null, 'Affitto medio'), h('b', { class: d.burden > .36 ? 'tone-bad' : '' }, `${fl(d.rent)} l’anno`)), d.energy.panels && h('li', null, h('small', null, 'Pannelli sul tetto'), h('b', null, `${fmt(d.energy.solar)} kWh`)), d.cars?.counted > 0 && h('li', null, h('small', null, d.residents > 60 ? 'In auto, fra le case elencate' : 'Vanno in auto'), h('b', null, `${d.cars.counted}${d.cars.electric ? `, ${d.cars.electric} con la spina` : ''}`))), home ? families(d, w, { x, y }) : firms(d, w)]);
  }

  // ---- a day with somebody
  const STEP = 15;
  /** Brings a point to the middle of the map left free by the sheet. */
  function look(w, x, y) {
    const v = app.view, r = w.el.getBoundingClientRect(), top = app.hud.vitals.getBoundingClientRect().bottom || 60, side = r.width < innerWidth * .9, left = isPhone() ? innerWidth - r.width : r.left; if (!v) return; // the sheet may still be sliding in: only its size can be trusted
    const to = side ? { x: left > innerWidth - left - r.width ? left / 2 : (left + r.width + innerWidth) / 2, y: innerHeight * .55 } : { x: innerWidth / 2, y: (top + Math.max(top + 40, innerHeight - r.height)) / 2 }, a = v.pick(to.x, to.y), c = v.pick(innerWidth / 2, innerHeight / 2), dist = Math.min(v.rig?.goal.d ?? 30, 34), k = a && c ? dist / (v.rig?.cur.d || dist) : 0; // measured at the height of now, used at the height of arrival
    v.focus(x + .5 + (k ? (c.x - a.x) * k : 0), y + .5 + (k ? (c.y - a.y) * k : 0), { animate: !app.settings.reducedMotion, dist });
  }
  function go(w, min, { hold = false } = {}) {
    w.min = clamp(Math.round(min), 0, 1439); const q = M()?.detail.where(w.person, w.min / 60); if (!q || q.gone) return; w.now = q; const x = Math.round(q.x), y = Math.round(q.y);
    if (w.clock) { w.clock.textContent = clock(w.min); const t = `${nice(q.label)}${q.mode ? `, verso ${/^(casa)$/.test(q.towards) ? 'casa' : (q.towards || '').toLowerCase()}` : q.place === 'casa' ? '' : `, ${q.place.toLowerCase()}`}`; if (w.doing.textContent !== t) w.doing.textContent = t; if (document.activeElement !== w.range || !w.range.matches(':active')) w.range.value = w.min; w.range.style.setProperty('--fill', w.min / 1439 * 100 + '%'); w.range.setAttribute('aria-valuetext', `${clock(w.min)}, ${q.label}`); w.stops.forEach((li, i) => li.classList.toggle('on', w.min >= w.person.day[i].from && w.min < w.person.day[i].to)); }
    if (hold || w.key === `${x},${y}|${w.free}`) return; w.key = `${x},${y}|${w.free}`; app.view?.setCursor({ tiles: [{ x, y, ok: true }], ok: true, tool: 'query' }); if (!w.free) look(w, x, y); light(w);
  }
  /** The light of the map follows the clock of the card, unless the player keeps a fixed hour. */
  function light(w) { if (w.play || w.lit) { if (app.settings.dayNight === 'auto') { app.view?.setTimeOfDay(w.min / 60); w.lit = true; } } }
  const button = w => { w.run.replaceChildren(icon(w.play ? 'pause' : 'play', 20), w.play ? 'Ferma' : 'Segui la giornata'); w.run.setAttribute('aria-pressed', String(!!w.play)); };
  const play = (w, on) => { if (on && w.min >= 1425) w.min = 0; w.play = on; if (on) { w.free = false; w.key = ''; w.back.hidden = true; } button(w); go(w, w.min); };
  W.define('citizen', {
    title: 'Una giornata', icon: 'person', width: 352, live: 'live', help: 'm_people',
    onClose(w) { w.off?.(); if (w.lit) app.applySettings(false); if (!app.tool || app.tool.id === 'query') app.view?.setCursor(null); },
    whole: w => !w.person || w.person.gone, // nothing to follow yet
    /** Once a second: a quarter of an hour goes by, an hour while asleep. Nothing runs while the card is closed. */
    refresh(w) { const p = w.person; if (!p || p.gone || !w.play) return; const q = w.now, asleep = /^(Dorme|Al lavoro|A lezione)/.test(q?.label || ''), still = !q?.mode && q?.to - q?.from > 90, t = Math.min(w.min + (asleep ? 60 : still ? 30 : STEP), asleep ? Math.max(w.min + STEP, q.to) : 1440); if (t >= 1440) { go(w, 1439); play(w, false); app.say('Giornata finita'); return; } go(w, t); },
    build(b, a, w) {
      const p = w.person = a && M()?.citizen(a.id); w.key = ''; w.clock = null; w.stops = []; w.off ||= app.on('camera', k => { if ((k === 'pan' || k === 'pinch') && !w.free && w.back) { w.free = true; w.back.hidden = false; } }); const back = a?.back && btn([icon('back', 17), a.back === 'today' ? 'Città di oggi' : 'Torna alla casa'], () => { W.close('citizen', false); a.back === 'today' ? W.show('today', { tab: 'gente' }) : app.query(a.back.x, a.back.y); }, 'btn-link', { 'data-k': 'back' });
      if (!p && app.game.sim.remote && !app.game.sim.knows('person:' + a?.id)) { w.title.textContent = 'Una giornata'; b.append(back, waiting()); return; }
      if (!p || p.gone) { w.title.textContent = 'Ha traslocato'; b.append(back, h('p', { class: 'empty' }, p?.text || 'Non trovo più questa persona.')); return; }
      w.title.textContent = p.name; if (w.id2 !== p.id) { w.id2 = p.id; w.min = p.day.find(q => q.from > 300)?.from ?? 420; w.play = false; w.free = false; }
      w.clock = h('b', { class: 'ct-clock' }); w.doing = h('span'); w.run = h('button', { type: 'button', class: 'btn btn-main ct-run', 'data-k': 'run', onclick: () => play(w, !w.play) }); w.back = h('button', { type: 'button', class: 'btn', hidden: !w.free, 'data-k': 'cam', onclick: () => { w.free = false; w.key = ''; w.back.hidden = true; go(w, w.min); } }, icon('eye', 18), 'Ritrova');
      const hop = d => { const D = p.day, i = D.findIndex(q => w.min >= q.from && w.min < q.to), j = clamp(i + d, 0, D.length - 1); play(w, false); go(w, D[j].from); }, ib = (ic, l, d) => h('button', { type: 'button', class: 'ib', 'aria-label': l, title: l, 'data-k': 'hop' + d, onclick: () => hop(d) }, icon(ic, 20)), next = ib('back', 'Tappa successiva', 1); next.classList.add('flip');
      w.range = h('input', { type: 'range', min: 0, max: 1439, step: 15, 'aria-label': 'Ora del giorno', 'data-k': 'range', oninput: () => { if (w.play) play(w, false); go(w, +w.range.value); } });
      b.append(h('div', { class: 'ct-now' }, w.clock, w.doing), w.range, h('div', { class: 'ct-bar' }, ib('back', 'Tappa precedente', -1), w.run, next, w.back), h('p', { class: 'ct-text' }, nice(p.text)), quote(p.opinions.slice(0, 2)));
      const all = !!w.all; b.append(btn(all ? 'Chiudi le tappe' : 'Tutte le tappe', () => { w.all = !all; W.render(w); }, 'btn-link', { 'data-k': 'all', 'aria-expanded': String(all) }));
      if (all) { const ol = h('ol', { class: 'ct-day' }, p.day.map((q, i) => { const li = h('li', null, h('button', { type: 'button', 'data-k': 's-' + i, onclick: () => { play(w, false); go(w, q.from); } }, h('b', null, q.time), h('span', null, nice(q.label)))); w.stops.push(li); return li; })); b.append(ol); }
      b.append(h('ul', { class: 'ps-chips' }, p.commute && p.commute.mode !== 'home' && h('li', null, h('small', null, 'Viaggio'), h('b', null, `${p.commute.minutes} minuti, ${fmt1(p.commute.distance / 1000)} km`)), h('li', null, h('small', null, 'Corrente'), h('b', null, `${fmt(p.kwh)} kWh l’anno`))), p.family.length > 0 && [h('h3', { class: 'sec' }, 'In famiglia'), h('div', { class: 'ps-in' }, p.family.map(q => h('button', { type: 'button', class: 'ps-who', 'data-k': 'k-' + q.id, onclick: () => W.show('citizen', { ...a, id: q.id }) }, h('span', null, h('b', null, q.name), h('small', null, `${q.age} anni`)), icon('eye', 18))))], h('div', { class: 'actions left' }, back, btn('Vedi la casa', () => app.query(p.home.x, p.home.y), 'btn-link', { 'data-k': 'home' })));
      button(w); requestAnimationFrame(() => { if (W.open.get('citizen') === w && w.person === p) { w.key = ''; go(w, w.min); } }); go(w, w.min, { hold: true });
    },
  });
  return { inspect };
}

// B - Sfida del mese: door on the title page, page of a month with its results, window of the score in the city, result to take away (docs/VITA.md, 6.6). Nothing here hurries anybody: the time of a challenge is that of the city.
import './challenge.css';
import { h, btn, fmt, waiting, isPhone } from '../dom.js';
import { nameFor } from '../mayor.js';
import { icon } from '../icons.js';
import { meter } from '../charts.js';
import { paintMap } from '../mapdraw.js';
import { World } from '../../core/world.js';
import { SIZES } from '../../core/constants.js';
import { generateTerrain, normalizeTerrainOpts } from '../../core/terrain.js';
import { challengeOf, codeOf, left, monthName, readCode, shareText, PLAYED, RULES_TEXT, VERSION } from '../../core/life/challenge.js';
import { told, view } from '../../core/life/challenge-view.js';

const OLDEST = '2026-12', cap = t => t[0].toUpperCase() + t.slice(1), points = n => `${fmt(n)} ${n === 1 ? 'punto' : 'punti'}`;
/** Pure: the challenge in a pin. «0%, obiettivo 11%» read like a road just begun, when it was crime, at most, and not yet measured. measured: a month has been counted. */
export function pinWords(v, measured, phone) {
  if (v.done) return `Sfida finita: ${points(v.score)}`; const g = v.goal, aim = `${g.op === '<=' ? 'al massimo' : 'almeno'} ${g.target}`, short = !measured ? aim : g.reached && v.too_few ? `${g.shown}, ma servono ${fmt(g.need)} abitanti` : `oggi ${g.shown}, ${aim}`;
  return phone ? short[0].toUpperCase() + short.slice(1) : `Sfida: ${short}. ${points(v.score)}, ${v.left}`;
}
/** The month on the calendar of the world, as the server counts it. */
export const monthNow = (d = new Date()) => `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
/** Pure: whole days left in a month, 0 once it is over. */
export const daysLeft = (month, now = Date.now()) => Math.max(0, Math.ceil((Date.UTC(+month.slice(0, 4), +month.slice(5), 1) - now) / 864e5));
/** Pure: the months that can still be played, this one first. */
export function monthsBack(now, most = 24) { const l = []; let y = +now.slice(0, 4), m = +now.slice(5); while (l.length < most) { const t = `${y}-${String(m).padStart(2, '0')}`; if (l.length && t < OLDEST) break; l.push(t); if (!--m) { m = 12; y--; } } return l; }
/** Pure: the result of a finished city; row: what the server knows of it (who has played, which model). */
export const resultOf = (c, row) => c?.done && { month: c.month, version: c.version, score: c.done.score, won: c.done.won, days: c.done.day, attempt: c.attempt || 1, ...(c.late ? { late: true } : {}), who: row?.who || 'people', ...(row?.models?.length ? { model: row.models.join(', ').slice(0, 40) } : {}) };

export function install(app) {
  const W = app.windows, S = () => app.game?.state, srv = app.server; let now = monthNow(), boards = new Map(), ended = null, busy = false;
  const board = async (month, again) => { if (boards.has(month) && !again) return boards.get(month); const r = await srv.board(month); if (!r.ok) return null; boards.set(month, r.data); return r.data; };
  const copy = async (text, el) => { let ok = false; try { await navigator.clipboard.writeText(text); ok = true; } catch { el.focus(); el.select(); try { ok = document.execCommand('copy'); } catch { /* the text is selected: the keyboard can copy it */ } } app.toast(ok ? { text: 'Copiato.', tone: 'good' } : { text: 'Il testo è selezionato: copialo con la tastiera.', tone: 'info' }); };
  const about = r => [r.won ? `vinta in ${left(r.days)}` : 'non vinta', PLAYED[r.who], ...(r.models?.length ? [`dichiarato da chi ha fatto la chiave: ${r.models.join(', ')}`] : r.model ? [`dichiarato: ${r.model}`] : []), r.attempt > 1 ? `tentativo ${r.attempt}` : 'primo tentativo'].join(', ');
  const rows = list => h('ol', { class: 'cg-board' }, list.map((r, k) => h('li', { class: r.mine ? 'mine' : '' }, h('b', { class: 'cg-pos' }, String(k + 1)), h('div', { class: 'grow' }, h('b', null, r.name, r.mine ? ' (tu)' : ''), h('small', null, cap(about(r)) + '.')), h('b', { class: 'cg-score' }, fmt(r.score))))), rules = () => h('ul', { class: 'cg-rules' }, RULES_TEXT.map(t => h('li', null, t)));
  /** The land of the month, before anybody has built on it here. */
  const chart = month => { const d = challengeOf(month), el = h('canvas', { width: 360, height: 360, role: 'img', 'aria-label': 'La terra della sfida, vista dall’alto' }), w = new World(SIZES[d.options.size]); generateTerrain(w, normalizeTerrainOpts(d.options.terrain), d.options.seed); paintMap(el, w, { px: 360 }); return el; };
  const facts = d => h('dl', { class: 'cg-facts' }, [['Obiettivo', d.goal], ['Tempo', `${d.years} anni, dal ${d.year}`], ['Difficoltà', d.hard ? 'Maestrale: nessun aiuto dalla regione' : 'Brezza, la via di mezzo']].map(([a, b]) => h('div', null, h('dt', null, a), h('dd', null, b))));

  // ---- page of a month
  const start = async (month, w) => {
    if (busy) return; const open = srv.cities.filter(c => c.challenge?.month === month && !c.challenge.done); if (open.length && !(await W.confirm({ title: 'Ricominciare da capo?', text: `Hai già ${open.length === 1 ? 'una partita' : `${open.length} partite`} in corso per questo mese. Quella nuova conta come un altro tentativo, e si legge accanto al risultato.`, ok: 'Ricomincia', cancel: 'Indietro' }))) return;
    busy = true; app.audio.play('fanfare'); W.close('challenge_month', false); try { await app.found({ challenge: month, name: challengeOf(month).options.name, mayor: nameFor(app, month) }, { tutorial: false }); } finally { busy = false; }
  };
  W?.define('challenge_month', {
    title: 'Sfida del mese', icon: 'challenge_month', modal: true, sticky: true, width: 760, help: 'challenge',
    async build(b, arg, w) {
      if (arg?.month) { w.month = arg.month; w.arg = null; } const month = w.month ||= now, d = told(month), days = daysLeft(month); if (!d) return b.append(h('p', { class: 'note' }, 'Questa sfida non c’è.')); const place = h('div', { class: 'cg-results' }, waiting()), playing = srv.cities.filter(c => c.challenge?.month === month && !c.challenge.done).sort((p, q) => (q.saved || 0) - (p.saved || 0))[0];
      const months = monthsBack(now); b.append(months.length > 1 && h('div', { class: 'form-row' }, h('label', { for: 'cg-month' }, 'Mese'), h('select', { class: 'field', id: 'cg-month', 'data-k': 'month', onchange: e => { w.month = e.target.value; W.render(w); } }, months.map(m => h('option', { value: m, selected: m === month }, cap(monthName(m)))))),
        h('div', { class: 'cg-top' }, h('div', { class: 'cg-map' }, chart(month)), h('div', null, h('small', null, `${cap(d.name)}. ${days ? `${days === 1 ? 'Manca un giorno' : `Mancano ${days} giorni`} alla fine del mese.` : 'Mese finito: si può giocare, ma il risultato sta a parte.'}`), h('h3', { class: 'cg-title' }, d.title), h('p', null, d.problem), facts(d))),
        h('div', { class: 'actions' }, playing && btn(`Continua: ${playing.name}`, () => { W.close('challenge_month', false); app.open(playing.id); }, 'btn-main', { 'data-k': 'go-on' }), btn(playing ? 'Ricomincia' : 'Comincia la sfida', () => start(month, w), playing ? '' : 'btn-main', { 'data-k': 'start' })),
        h('h3', { class: 'sec' }, 'Risultati su questo server'), place, h('details', { class: 'cg-more' }, h('summary', { 'data-k': 'rules' }, 'Come si gioca e come si contano i punti'), rules()), compare(month));
      const r = await board(month, true); if (w.month !== month || !place.isConnected) return; if (!r) return place.replaceChildren(h('p', { class: 'note' }, 'I risultati non arrivano: il server non risponde.')); const list = r.list.filter(q => !q.late), late = r.list.filter(q => q.late); place.replaceChildren(...[list.length ? rows(list) : h('p', { class: 'empty' }, late.length ? 'Nessun risultato dentro il mese.' : 'Nessuno l’ha ancora finita. Il primo posto è libero.'), late.length > 0 && h('h4', { class: 'cg-late' }, 'Giocate dopo la fine del mese'), late.length > 0 && rows(late)].filter(Boolean));
    },
  });
  /** A code from somewhere else, read here and nowhere kept. */
  const compare = month => {
    const say = h('div', { role: 'status' }), field = h('textarea', { class: 'field', id: 'cg-code', rows: 2, maxlength: 400, 'data-k': 'code', placeholder: 'PG1-…', autocomplete: 'off', spellcheck: false });
    return h('details', { class: 'cg-more' }, h('summary', { 'data-k': 'compare' }, 'Hai un codice da un altro server?'), h('label', { for: 'cg-code' }, 'Incolla qui il codice, o tutto il messaggio'), field, h('div', { class: 'actions' }, btn('Leggi', () => { const r = readCode(field.value); say.replaceChildren(r ? h('div', { class: 'note' }, h('b', null, `${points(r.score)}, sfida di ${monthName(r.month)}. `), cap(about(r)) + '. ', r.late ? 'Giocata fuori dal mese. ' : '', r.version !== VERSION ? 'È di un’altra versione del gioco: i punti non si confrontano con questi.' : r.month !== month ? 'È di un altro mese.' : '') : h('p', { class: 'note bad' }, 'Questo codice non torna: controlla di averlo copiato tutto.')); }, '', { 'data-k': 'read' })), say, h('p', { class: 'q-note' }, 'Il controllo nel codice serve contro gli errori di copiatura, non contro chi bara.'));
  };

  // ---- in the city
  const bars = v => { const P = v.points; return h('ul', { class: 'cg-points' }, [['Strada verso l’obiettivo', P.way, 1000, 'Media degli ultimi dodici mesi'], ['Gradimento', P.approval, 120, 'Media di tutto il periodo'], ['Conti', P.solvency, 90, 'Cassa meno debiti, fino a un anno di entrate'], ['Servizi', P.services, 90, 'Chi ha vicino medici, scuola, polizia e pompieri'], ...(v.done ? [['Tempo risparmiato', P.time, null, v.done.won ? '40 punti l’anno' : 'Conta solo per chi vince']] : [])].map(([t, n, most, note]) => h('li', null, h('div', { class: 'cg-row' }, h('b', null, t), h('span', null, most ? `${fmt(n)} su ${fmt(most)}` : fmt(n))), most ? meter(n, most, { invert: true, label: t }) : null, h('small', null, note)))); };
  const held = v => h('div', { class: 'cg-held', role: 'img', 'aria-label': `Obiettivo tenuto da ${v.months_held} mesi su ${v.months_to_hold}` }, Array.from({ length: v.months_to_hold }, (_, k) => h('i', { class: k < v.months_held ? 'on' : '' })));
  const result = v => {
    const place = h('div', null, waiting()), fill = async () => { const l = (await board(v.month, true))?.list || [], row = l.find(r => r.city === app.city), r = resultOf(S()?.challenge, row); if (!r || !place.isConnected) return; const same = l.filter(q => !q.late === !v.late), pos = row ? same.indexOf(row) + 1 : 0, text = h('textarea', { class: 'field cg-text', readonly: true, rows: isPhone() ? 7 : 5, 'aria-label': 'Testo da copiare' }); text.value = shareText(r) || ''; place.replaceChildren(...[pos > 0 && h('p', null, h('b', null, `${pos}º posto su ${same.length} `), `fra ${v.late ? 'chi ha giocato dopo' : 'i risultati del mese'} su questo server.`), h('p', null, cap(about(r)) + '.'), text, h('div', { class: 'actions' }, btn('Tutti i risultati', () => W.show('challenge_month', { month: v.month }), '', { 'data-k': 'all' }), btn('Solo il codice', () => copy(codeOf(r), text), '', { 'data-k': 'copy-code' }), btn('Copia il testo', () => copy(text.value, text), 'btn-main', { 'data-k': 'copy' })), h('p', { class: 'q-note' }, 'Nel testo non c’è il tuo nome. Non parte da solo: lo incolli tu dove vuoi.')].filter(Boolean)); };
    fill(); return place;
  };
  W?.define('challenge', {
    title: 'Sfida', icon: 'challenge_month', width: 540, live: 'month', help: 'challenge',
    build(b) {
      const v = app.game && view(app.game); if (!v) return; const D = v.done;
      if (D) b.append(h('div', { class: `cg-end ${D.won ? 'won' : ''}` }, icon(D.won ? 'laurel' : 'challenge_month', 58), h('div', null, h('small', null, `${v.title}, ${monthName(v.month)}`), h('h3', null, D.won ? 'Sfida vinta' : 'Sfida finita'), h('p', { class: 'cg-big' }, points(D.score)))), !D.won && h('p', null, 'L’obiettivo non c’è, ma la strada fatta conta. La città resta tua.')); else b.append(h('small', null, `${cap(monthName(v.month))}, tentativo ${v.attempt}${v.late ? ', fuori dal mese' : ''}`), h('h3', { class: 'cg-title' }, v.title), v.problem && h('p', null, v.problem));
      b.append(h('div', { class: 'cg-goal' }, h('b', null, v.goal.text), h('div', { class: 'cg-row' }, h('span', null, D ? 'Alla fine' : 'Questo mese'), h('b', { class: 'cg-now' }, v.goal.shown)), !D && [held(v), h('small', null, v.months_held ? `Tenuto da ${v.months_held} ${v.months_held === 1 ? 'mese' : 'mesi'}: ne servono ${v.months_to_hold} di fila.` : `Quando ci arrivi, tienilo per ${v.months_to_hold} mesi di fila.`)], v.too_few && !D && h('p', { class: 'note warn' }, v.too_few.replace("'", '’'))));
      if (D) b.append(result(v)); b.append(h('h3', { class: 'sec' }, D ? 'Da dove vengono i punti' : 'Il punteggio di oggi'), !D && h('div', { class: 'cg-row' }, h('p', { class: 'cg-big' }, points(v.score)), h('p', null, `Restano ${v.left}`)), bars(v), h('details', { class: 'cg-more' }, h('summary', { 'data-k': 'rules' }, 'Tutte le regole'), rules()));
    },
  });
  const watch = () => { const d = S()?.challenge?.done; if (!d || ended === d.day) return; ended = d.day; app.audio.play(d.won ? 'fanfare' : 'bell'); const show = () => W.show('challenge'); if (app.visiting || W.modal || app.stage || app.tool && app.tool.id !== 'query') app.toast({ slot: 'challenge', text: `${d.won ? 'Sfida vinta' : 'Il tempo della sfida è finito'}: ${points(d.score)}.`, tone: d.won ? 'good' : 'info', action: 'Guarda', onAction: show, ms: 20000 }); else show(); };

  return {
    menu: [{ group: 'La partita', id: 'challenge', title: 'Sfida del mese', icon: 'challenge_month', when: () => !!S()?.challenge }], guests: ['challenge'],
    title() {
      const d = told(now); if (!boards.has(now)) { boards.set(now, { list: [] }); srv.board().then(r => { if (!r.ok) return; now = r.data.month; boards.set(now, r.data); if (!app.playing) app.title.menu(); }); }
      const l = boards.get(now)?.list.filter(r => !r.late) || [], mine = l.find(r => r.mine), n = daysLeft(now); return [{ id: 'challenge', title: `Sfida del mese: ${d.title}`, small: [n === 1 ? 'Ultimo giorno' : `Ancora ${n} giorni`, l[0] && `il migliore ${fmt(l[0].score)}`, mine && `tu ${fmt(mine.score)}`].filter(Boolean).join(', '), run: () => W.show('challenge_month', { month: now }) }];
    },
    city(g) {
      if (!g) { app.hud.addPin('challenge', null); boards = new Map(); ended = null; return; } const c = g.state.challenge; if (!c) return void app.hud.addPin('challenge', null); ended = c.done?.day ?? null; app.off?.push(g.on('month', () => setTimeout(watch, 0)), g.on('news', () => setTimeout(watch, 0)));
      let key = null, v = null; app.hud.addPin('challenge', () => { const s = g.state; if (!s.challenge) return null; const k = `${s.year}/${s.month}/${s.challenge.score}/${!!s.challenge.done}`; if (k !== key) { key = k; v = view(g); } return { icon: 'challenge_month', text: pinWords(v, s.challenge.marks?.n > 0, isPhone()), title: `${v.goal.text}. ${points(v.score)}, ${v.left || 'finita'}`, act: () => W.show('challenge') }; });
    },
  };
}

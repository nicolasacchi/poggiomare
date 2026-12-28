// Population, education, industries, neighbours, graphs, advisors, newspaper, poll, achievements, statistics.
import { h, fmt, fmt1, money as ƒ, pct, compact, btn, segmented, isPhone, waiting } from '../dom.js';
import { icon } from '../icons.js';
import { lineChart, bars, meter, dataTable, SERIES } from '../charts.js';
import { portrait } from '../portraits.js';
import { tabset, statBox, market } from './money.js';
import { TOOLS, OVERLAYS } from '../../core/catalog.js';
import { INDUSTRY_SECTORS, MONTH_NAMES } from '../../core/constants.js';
import { SECTOR_NAMES } from '../../core/sim/state.js';
import { api, linkStates } from '../bridge.js';
export const SERIES_INFO = {
  population: ['Abitanti', compact], approval: ['Consenso', pct], funds: ['Cassa', v => 'ƒ ' + compact(v)], income: ['Entrate', v => 'ƒ ' + compact(v)], expense: ['Uscite', v => 'ƒ ' + compact(v)], demandR: ['Domanda di case', fmt1], demandC: ['Domanda di botteghe', fmt1], demandI: ['Domanda di officine', fmt1], jobsC: ['Impieghi nel commercio', compact], jobsI: ['Impieghi nell’industria', compact], unemployment: ['Disoccupazione', pct], pollution: ['Inquinamento', fmt], crime: ['Criminalità', fmt], value: ['Valore dei terreni', fmt], traffic: ['Traffico', fmt], power: ['Energia prodotta', compact], powerDemand: ['Energia richiesta', compact], water: ['Acqua', compact], waste: ['Rifiuti', compact], eq: ['Istruzione', fmt], health: ['Salute', fmt], transit: ['Trasporto pubblico', fmt], tourism: ['Turismo', compact], cityValue: ['Valore della città', v => 'ƒ ' + compact(v)],
};
const FAMILY = [['Popolazione', ['population', 'jobsC', 'jobsI', 'tourism']], ['Conti', ['income', 'expense', 'funds', 'cityValue']], ['Domanda', ['demandR', 'demandC', 'demandI']], ['Qualità', ['approval', 'unemployment', 'eq', 'health']], ['Ambiente', ['pollution', 'crime', 'traffic', 'value', 'transit']], ['Utenze', ['power', 'powerDemand', 'water', 'waste']]];
const RANGE = [[24, '2 anni'], [120, '10 anni'], [600, '50 anni'], [0, 'Tutto']];
export const monthLabel = (st, back) => { const t = st.year * 12 + st.month - back; return `${MONTH_NAMES[((t % 12) + 12) % 12].slice(0, 3).toLowerCase()} ${Math.floor(t / 12)}`; };
const plus = v => (v > 0 ? '+' : v < 0 ? '−' : '') + fmt(Math.abs(v)), dirName = { N: 'a nord', E: 'a est', S: 'a sud', W: 'a ovest' }, KIND = { power: ['Energia', 'MW'], water: ['Acqua', 'unità'], waste: ['Rifiuti', 't al mese'] };
// Waste travels the other way: whoever «buys» the service gets rid of it.
export const dealName = (dir, kind) => kind === 'waste' ? (dir === 'sell' ? 'Accogli i loro rifiuti' : 'Affida i tuoi rifiuti') : `${dir === 'sell' ? 'Vendi' : 'Compra'} ${KIND[kind][0].toLowerCase()}`;
export function city(app) {
  const W = app.windows, G = () => app.game, S = () => app.game.state, hist = k => S().history?.[k] || [];
  W.define('population', {
    title: 'Popolazione', icon: 'people', width: 520, live: 'month',
    build(b) {
      const st = S(), tot = st.ages.reduce((a, c) => a + c, 0) || 1, mx = Math.max(1, ...st.ages), grp = (a, z) => st.ages.slice(a, z).reduce((x, c) => x + c, 0) / tot * 100;
      b.append(statBox([['Abitanti', fmt(st.population)], ['Vita media', fmt1(st.lifeExpectancy) + ' anni'], ['Disoccupati', pct(st.unemployment), st.unemployment > 12 && 'bad'], ['Nati meno morti, l’anno', plus((st.births || 0) - (st.deaths || 0))], ['Arrivi meno partenze, al mese', plus(st.migration || 0)], ['In età da lavoro', pct(grp(4, 13))]]));
      if (!st.population) { b.append(h('p', { class: 'empty' }, 'Ancora nessun abitante. Servono zone per case con strada e corrente.'), btn('Perché non cresce?', () => W.show('help', { tab: 'why' }), 'btn-sea')); return; }
      b.append(h('h3', { class: 'sec' }, 'Piramide delle età'), h('ul', { class: 'pyr' }, st.ages.map((v, i) => h('li', null, h('span', null, i === 19 ? '95+' : `${i * 5}–${i * 5 + 4}`), h('i', { style: { width: v / mx * 100 + '%', background: i < 4 ? '#1f8f72' : i < 13 ? '#1a6fa8' : '#b9850a' } }), h('span', null, fmt(v)))).reverse()), h('ul', { class: 'cats' }, [['Giovani', '#1f8f72', grp(0, 4)], ['Adulti', '#1a6fa8', grp(4, 13)], ['Anziani', '#b9850a', grp(13, 20)]].map(([n, c, v]) => h('li', null, h('i', { class: 'sw', style: { '--c': c } }), `${n} ${pct(v)}`))), h('div', { class: 'actions left' }, btn('Istruzione e salute', () => W.show('education')), btn('Andamento', () => W.show('graphs', { fam: 0 }))));
    },
  });
  W.define('education', {
    title: 'Istruzione e salute', icon: 'cap', width: 480, live: 'month',
    build(b) {
      const st = S(), w = G().world, cnt = { school: 0, college: 0, culture: 0, health: 0 }, cap = { school: 0, college: 0, health: 0 }; for (const o of w.buildings.values()) { const d = api.def(o.type); if (d?.service in cnt) { cnt[d.service]++; if (d.service in cap) cap[d.service] += d.capacity || 0; } } const kids = st.ages.slice(1, 4).reduce((a, c) => a + c, 0), stud = st.ages.slice(3, 5).reduce((a, c) => a + c, 0) * 0.5, need = (n, c, t) => h('div', { class: 'need' }, h('p', null, h('b', null, t), h('br'), h('small', null, `${fmt(n)} utenti per ${fmt(c)} posti`)), meter(n, c, { label: t }));
      b.append(statBox([['Indice di istruzione', fmt(st.eq), st.eq < 60 && 'warn'], ['Vita media', fmt1(st.lifeExpectancy) + ' anni'], ['Copertura sanitaria', pct((st.averages?.health || 0) / 2.55)], ['Copertura scolastica', pct((st.averages?.education || 0) / 2.55)]]), h('p', { class: 'note' }, 'Cento è il livello di una città moderna ben istruita. Le industrie avanzate cercano lavoratori preparati.'), h('h3', { class: 'sec' }, 'Posti e utenti'), need(kids, cap.school, `Scuole (${cnt.school})`), need(stud, cap.college, `Università (${cnt.college})`), need(st.population, cap.health, `Ospedali e ambulatori (${cnt.health})`), h('p', null, `Biblioteche e musei: ${cnt.culture}. Tengono allenata la mente degli adulti.`), h('h3', { class: 'sec' }, 'Andamento dell’istruzione'), chart(['eq'], 240), h('div', { class: 'actions left' }, btn('Mappa scuole', () => { app.map('education'); }), btn('Mappa sanità', () => { app.map('health'); })));
    },
  });
  W.define('industry', {
    title: 'Domanda e industrie', icon: 'works', width: 560, live: 'month',
    build(b) {
      const st = S(), D = [['R', 'Case'], ['C', 'Botteghe e uffici'], ['I', 'Officine e fabbriche']], tot = INDUSTRY_SECTORS.reduce((a, k) => a + st.industries[k].size, 0); b.append(h('h3', { class: 'sec' }, 'Domanda di nuove zone'), h('ul', { class: 'rows' }, D.map(([k, n]) => { const v = st.demand[k], c = st.caps?.[k]; return h('li', null, h('div', { class: 'grow' }, h('b', null, n), c?.limit ? h('small', null, `${fmt(c.used)} su un tetto di ${fmt(c.limit)}${c.used > c.limit * 0.9 ? '. ' + { R: 'Servono svago e verde.', C: 'Serve un aeroporto o più collegamenti.', I: 'Serve un porto o più collegamenti.' }[k] : ''}`) : null), h('b', { class: v > 0.12 ? 'tone-good' : v < -0.12 ? 'tone-bad' : '' }, v > 0.5 ? 'Forte' : v > 0.12 ? 'Discreta' : v > -0.12 ? 'Ferma' : 'In calo', ` ${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(Math.round(v * 100))}%`)); })), h('h3', { class: 'sec' }, 'Comparti industriali'));
      b.append(tot ? bars([...INDUSTRY_SECTORS].sort((x, y) => st.industries[y].size - st.industries[x].size).map(k => ({ label: SECTOR_NAMES[k], value: st.industries[k].size }))) : h('p', { class: 'empty' }, 'Nessuna industria al lavoro.'), dataTable(['Mestiere', 'Addetti', 'Mercato', 'Tassa'], INDUSTRY_SECTORS.map(k => { const q = st.industries[k]; return [SECTOR_NAMES[k], fmt(q.size), market(q.demand), pct(q.tax ?? st.taxes.industries[k])]; }), 'Dati del mese'), h('div', { class: 'actions left' }, btn('Modifica le tasse', () => W.show('taxes')), btn('Perché non cresce?', () => W.show('help', { tab: 'why' }))));
    },
  });
  W.define('neighbors', {
    title: 'Vicini e contratti', icon: 'deal', width: 560, live: 'month',
    build(b, _, w) {
      const st = S(); b.append(h('p', null, 'Porta strade, binari, linee o tubature fino al bordo della mappa. Una strada deve partire da un quartiere, una ferrovia da una stazione.')); st.neighbors.forEach((n, i) => {
        const L = linkStates(n.links); b.append(h('h3', { class: 'sec' }, `${n.name}, ${dirName[n.side] || ''}`), h('p', null, `${fmt(n.population)} abitanti. `, L.map(l => h('span', { class: 'tone-pill ' + ({ yes: 'good', idle: 'warn' }[l.state] || ''), style: { 'margin-right': '5px' } }, `${l.name}: ${l.word}`))), L.filter(l => l.hint).map(l => h('p', { class: 'note warn' }, l.hint, l.kind === 'rail' && [' ', btn('Stazione', () => app.go({ tool: 'b_t_rail' }), 'btn-link', { 'data-k': 'st-' + i })])));
        if (n.deals.length) b.append(h('ul', { class: 'rows' }, n.deals.map((d, j) => h('li', null, h('div', { class: 'grow' }, h('b', null, `${dealName(d.dir, d.kind)}: ${fmt(d.amount)} ${KIND[d.kind][1]}`), h('small', { class: d.ok ? '' : 'tone-bad' }, `${d.dir === 'sell' ? 'Incassi' : 'Paghi'} ${ƒ(d.price)} l’anno, ancora ${Math.ceil(d.months / 12)} anni${d.ok ? '' : '. Contratto non rispettato'}`)), d.region ? btn('Nel golfo', () => W.show('gulf', { tab: 'deals' })) : btn('Disdici', async () => { if (await W.confirm({ title: 'Disdire il contratto?', text: `La penale prevista è circa ${ƒ(d.price * Math.min(1, d.months / 60))}.`, ok: 'Disdici', danger: true })) { await app.act('cancel_deal', { side: i, index: j }, { cue: 'coin' }); if (W.open.get('neighbors') === w) W.render(w); } })))));
        const opts = []; let late = false; for (const kind of ['power', 'water', 'waste']) for (const dir of ['buy', 'sell']) { const q = api.quote(G(), i, kind, dir); if (!q) late = true; if (q?.ok) opts.push(h('li', null, h('div', { class: 'grow' }, h('b', null, `${dealName(dir, kind)}: ${fmt(q.amount)} ${KIND[kind][1]}`), h('small', null, `${dir === 'sell' ? 'Incassi' : 'Paghi'} ${ƒ(q.price)} l’anno per ${Math.round(q.months / 12)} anni`)), btn('Firma', async () => { await app.act('sign_deal', { side: i, kind, direction: dir }, { cue: 'coin' }); if (W.open.get('neighbors') === w) W.render(w); }, 'btn-sea'))); } if (late) b.append(waiting('Chiedo le offerte…')); else if (opts.length) b.append(h('ul', { class: 'rows' }, opts)); else if (st.region?.sides?.[i]) b.append(h('p', null, h('small', null, `Qui governa ${st.region.sides[i].mayor}: `), btn('Apri il golfo', () => W.show('gulf', { lot: st.region.sides[i].city }), 'btn-link', { 'data-k': 'gulf-' + i }))); else if (!n.deals.length) b.append(h('p', null, h('small', null, L.some(l => l.state === 'yes') ? 'Per ora nessuna proposta: servono domanda o avanzi da scambiare.' : L.some(l => l.state === 'idle') ? 'Nessun contratto finché il collegamento non serve la città.' : 'Nessun collegamento, quindi nessun contratto possibile.')));
      });
    },
  });
  const chart = (keys, n, height) => { // drawn as wide as these narrow sheets, so that its figures stay readable
    const st = S(), series = keys.map((k, i) => ({ name: SERIES_INFO[k][0], data: n ? hist(k).slice(-n) : hist(k), color: SERIES[i], slot: i })), len = Math.max(0, ...series.map(s => s.data.length)); return lineChart({ series, height, width: isPhone() ? 352 : 436, labelAt: i => monthLabel(st, len - 1 - i), format: SERIES_INFO[keys[0]]?.[1] || compact, title: 'Grafico: ' + series.map(s => s.name).join(', ') }); };
  const gs = { fam: 0, on: new Set(['population']), range: 120, table: false };
  W.define('graphs', {
    title: 'Grafici storici', icon: 'chart', width: 720, live: 'month',
    build(b, arg, w) {
      if (arg?.fam != null) { gs.fam = arg.fam; gs.on = new Set([FAMILY[arg.fam][1][0]]); w.arg = null; } const keys = FAMILY[gs.fam][1], on = keys.filter(k => gs.on.has(k)), re = () => W.render(w);
      // One axis only: series of different units become separate stacked charts.
      const units = new Map(); for (const k of on) { const big = Math.max(1, ...hist(k).map(Math.abs)), f = SERIES_INFO[k][1], key = [...units.keys()].find(q => q.f === f && Math.max(q.big, big) / Math.min(q.big, big) < 40); if (key) units.get(key).push(k); else units.set({ f, big }, [k]); }
      b.append(tabset(FAMILY.map(([n], i) => [String(i), n]), String(gs.fam), i => { gs.fam = +i; gs.on = new Set(FAMILY[i][1].slice(0, 1)); re(); }), h('div', { class: 'checks', role: 'group', 'aria-label': 'Serie' }, keys.map((k, i) => h('button', { type: 'button', 'data-k': 's-' + k, 'aria-pressed': String(gs.on.has(k)), onclick: () => { gs.on.has(k) ? gs.on.delete(k) : gs.on.add(k); re(); } }, h('i', { class: 'sw', style: { '--c': SERIES[i] } }), SERIES_INFO[k][0]))), h('div', { style: { height: '10px' } }), segmented({ label: 'Periodo', value: gs.range, options: RANGE, onChange: v => { gs.range = v; re(); } }));
      if (!on.length) b.append(h('p', { class: 'empty' }, 'Scegli almeno una serie.')); const lots = units.size > 1; for (const g of units.values()) { const st = S(), series = g.map(k => ({ name: SERIES_INFO[k][0], data: gs.range ? hist(k).slice(-gs.range) : hist(k), color: SERIES[keys.indexOf(k)], slot: keys.indexOf(k) })), len = Math.max(0, ...series.map(s => s.data.length)); if (lots) b.append(h('h3', { class: 'sec' }, series.map(s => s.name).join(', '))); b.append(lineChart({ series, height: lots ? 170 : 270, labelAt: i => monthLabel(st, len - 1 - i), format: SERIES_INFO[g[0]][1], title: 'Andamento: ' + series.map(s => s.name).join(', ') })); }
      b.append(btn(gs.table ? 'Nascondi la tabella' : 'Mostra i numeri', () => { gs.table = !gs.table; re(); })); if (gs.table && on.length) { const n = Math.max(...on.map(k => hist(k).length)), take = Math.min(24, n); b.append(dataTable(['Mese', ...on.map(k => SERIES_INFO[k][0])], Array.from({ length: take }, (_, i) => [monthLabel(S(), i), ...on.map(k => SERIES_INFO[k][1](hist(k)[hist(k).length - 1 - i] ?? 0))]), 'Ultimi 24 mesi')); }
    },
  });
  W.define('advisors', {
    title: 'I consiglieri', icon: 'bubble', width: 560, live: 'month',
    build(b) {
      const all = api.advice(G()); if (!all) return void b.append(waiting('Il consiglio si riunisce…')); for (const a of all) { const t = a.mood > 0 ? ['good', 'Soddisfatto'] : a.mood < 0 ? ['bad', 'Allarmato'] : ['warn', 'Attento'], woman = /[^o]a$/.test(a.name.split(' ')[a.name.startsWith('Dott') ? 1 : 0]);
        b.append(h('article', { class: 'advisor' }, portrait(a.portrait, a.mood, 84, a.name), h('div', null, h('h3', null, a.name), h('small', null, a.role + ' '), h('span', { class: 'tone-pill ' + t[0] }, woman ? t[1].replace(/o$/, 'a') : t[1]), h('p', { class: 'lead' }, a.headline), a.tips.filter(l => l.text !== a.headline).map(l => h('p', null, l.text)), h('div', { class: 'actions left' }, links(a.tips)))));
      }
    },
  });
  const links = tips => { const seen = new Set(); return tips.map(l => { const k = l.panel || l.overlay || l.tool; if (!k || seen.has(k)) return null; seen.add(k); return l.panel ? btn('Apri ' + (W.defs.get(l.panel)?.title || 'il registro').toLowerCase(), () => W.show(l.panel)) : l.overlay ? btn('Mappa: ' + OVERLAYS[l.overlay].toLowerCase(), () => app.map(l.overlay)) : btn(TOOLS[l.tool]?.name || 'Costruisci', () => app.setTool(l.tool)); }); };
  W.define('news', {
    title: 'Giornale cittadino', icon: 'news', width: 600, live: 'edition',
    build(b) {
      const st = S(), ed = st.edition, art = ed?.articles?.length ? ed.articles : [...st.news].reverse().slice(0, 6), date = d => typeof d === 'string' ? d : d?.year ? `${d.day ?? 1} ${MONTH_NAMES[d.month ?? 0].toLowerCase()} ${d.year}` : `${MONTH_NAMES[st.month].toLowerCase()} ${st.year}`; const more = [...st.news].reverse().filter(n => !art.includes(n)).slice(0, 25);
      b.append(h('div', { class: 'gazette' }, h('header', { class: 'masthead' }, h('h3', null, ed?.name || 'Il giornale'), h('span', null, h('i', null, ed?.dateLabel || date()), h('i', null, `${st.name}, numero ${fmt(ed?.number || 1)}`))), art.length ? art.map(n => h('article', null, h('h4', null, n.headline), h('p', null, n.body), Number.isFinite(n.x) && btn('Vai sul posto', () => app.jump(n.x, n.y)))) : h('p', { class: 'empty' }, 'La prima edizione esce a fine mese.')), more.length > 0 && h('details', null, h('summary', null, 'Notizie precedenti'), h('ul', { class: 'rows' }, more.map(n => h('li', null, h('div', { class: 'grow' }, h('b', null, n.headline), h('small', null, date(n.date))))))));
    },
  });
  W.define('approval', {
    title: 'Consenso', icon: 'poll', width: 460, live: 'month',
    build(b) {
      const st = S(), is = st.poll?.issues || [], tr = st.poll?.trend || 0; b.append(statBox([['Approva il tuo lavoro', st.population ? pct(st.approval) : 'Nessun abitante', !st.population ? '' : st.approval < 40 ? 'bad' : st.approval > 65 ? 'good' : ''], ['Tendenza', tr > 0.5 ? 'In salita' : tr < -0.5 ? 'In discesa' : 'Stabile', tr < -0.5 ? 'bad' : '']]), h('h3', { class: 'sec' }, 'I problemi più sentiti'), is.length ? bars(is.map(q => ({ label: q.label, value: q.share })), { format: pct, color: SERIES[1], max: 100 }) : h('p', { class: 'empty' }, st.population ? 'Nessun problema spicca sugli altri.' : 'Non c’è ancora nessuno da intervistare.'), h('h3', { class: 'sec' }, 'Andamento'), chart(['approval'], 120, 180));
    },
  });
  W.define('achievements', {
    title: 'Traguardi', icon: 'cup', width: 520, live: 'month',
    build(b) {
      const st = S(), all = api.achievements(G()), got = new Set(st.achievements.map(a => a.id ?? a)); b.append(h('p', { class: 'note' }, `${got.size} su ${all.length || got.size} raggiunti.`), h('ul', { class: 'rows' }, all.map(a => h('li', { style: { opacity: got.has(a.id) ? 1 : 0.72 } }, icon(got.has(a.id) ? 'cup' : 'lock', 28), h('div', { class: 'grow' }, h('b', null, a.name), h('small', null, a.desc || a.text || '')), got.has(a.id) && h('span', { class: 'tone-pill good' }, 'Raggiunto')))), h('div', { class: 'actions left' }, btn('Lodi al paese', () => W.show('honours')), btn('Grandi opere', () => W.show('works'))));
    },
  });
  W.define('stats', {
    title: 'Stato della città', icon: 'table', width: 560, live: 'live',
    build(b) {
      const st = S(), w = st.weather || {}, wd = G().world, T = st.transport || {}, sh = T.shares || {}, M = { car: 'Auto', walk: 'A piedi', bike: 'Bici', bus: 'Bus', tram: 'Tram', rail: 'Treno', metro: 'Metro', ferry: 'Traghetto' }, tot = Object.values(sh).reduce((a, c) => a + c, 0) || 1; let ab = 0, dark = 0; for (const o of wd.buildings.values()) { if (o.abandoned) ab++; else if (o.powered === false) dark++; }
      const util = (n, u, unit) => h('li', null, h('div', { class: 'grow' }, h('b', null, n), h('small', null, `${fmt(u.demand ?? u.produced)} ${unit} su ${fmt(u.supply ?? u.capacity)}${u.unserved ? `, mancano ${fmt(u.unserved)}` : ''}`), meter(u.demand ?? u.produced ?? 0, u.supply ?? u.capacity ?? 0, { label: n })));
      b.append(statBox([['Amministra', st.mayor], ['Fondata nel', String(st.startYear ?? '')], ['Valore della città', Math.abs(st.cityValue) > 9999999 ? 'ƒ\u00a0' + compact(st.cityValue) : ƒ(st.cityValue)], ['Edifici', fmt(wd.buildings.size)], ['Abbandonati', fmt(ab), ab > 5 && 'bad'], ['Senza corrente', fmt(dark), dark > 0 && 'bad'], ['Turisti l’anno', fmt(st.tourism)], ['Tempo', `${w.label || ''}, ${Math.round(w.temp ?? 0)}°`], ['Stagione', w.seasonLabel || '']]), h('h3', { class: 'sec' }, 'Utenze'), h('ul', { class: 'rows' }, util('Energia', st.power, 'MW'), util('Acqua', st.water, 'unità'), util('Rifiuti', st.waste, 't al mese')), h('h3', { class: 'sec' }, 'Come si muove la gente'), T.riders != null || tot > 1 || Object.values(sh).some(Boolean) ? bars(Object.entries(sh).filter(([, v]) => v > 0).sort((x, y) => y[1] - x[1]).map(([k, v]) => ({ label: M[k] || k, value: v / tot * 100 })), { format: pct, max: 100 }) : h('p', { class: 'empty' }, 'Nessuno spostamento registrato.'), h('p', null, tot > 1 || T.avgCommute ? `Tragitto medio ${fmt1(T.avgCommute || 0)} minuti. Congestione ${pct((T.congestion || 0) * 100)}.` : ''), h('div', { class: 'actions left' }, btn('Grafici', () => W.show('graphs')), btn('Mappe', () => W.show('datamap'))));
    },
  });
}

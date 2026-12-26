// The contemporary city for whoever plays from a program: the figures, causes and remedies of the window «Città di oggi», ready to be called.
// What a figure can be cured with, and what the coming years bring, is one list shared with that window: the two can never give different advice.
import { BUILDINGS, TOOLS, ORDINANCES } from '../core/catalog.js';
import { NET, UNDER } from '../core/constants.js';
import { hourRows } from '../core/modern/energy.js';
import { TRAITS } from '../core/modern/definitions.js';
import { defOf } from '../core/sim/shared.js';
import { fmt, florins } from '../core/sim/util.js';
import { TABS, MAP_OF, coming, deeds, effectsOf } from '../ui/modern/words.js';

export const SERVED = 60, HEAT_REUSE = 13, REUSED = ['m_datacenter', 'm_datasea'];
export const SECTIONS = TABS.filter(t => t.group).map(t => t.id);
const r0 = v => Math.round(v || 0), r1 = v => Math.round((v || 0) * 10) / 10, pct = v => Math.round((v || 0) * 100), plain = t => String(t ?? '').replaceAll('’', '\'');
const tabOf = group => TABS.find(t => t.group === group)?.id;
export const rowsOf = game => { try { return game.sim.modern?.report?.() || []; } catch { return []; } };
/** Money of the contemporary city in a year: {income:[[florins, why]], expense:[…]}. */
export const booksOf = s => s.modern?.books || { income: [], expense: [] };
const paid = (s, re) => booksOf(s).expense.reduce((a, [v, why]) => a + (re.test(why) ? v : 0), 0);
/** What helps a figure and can be done today: commands without a place, which sites or problems will find. */
export const curesOf = (game, row, count = 3) => deeds(game, row, count).map(d => (d.kind === 'law' ? { command: 'set_ordinance', input: { id: d.law, active: true }, name: plain(d.name), yearly: d.yearly, does: plain(d.hint) } : TOOLS[d.tool].mode === 'place' ? { command: 'sites', input: { tool: d.tool }, name: plain(d.name), cost: d.cost, does: plain(d.hint) } : { command: 'build', needs: 'x0, y0, x1, y1', input: { tool: d.tool }, name: plain(d.name), cost_per_tile: d.cost }));

// ---- the command modern
const hoursOf = rows => Object.fromEntries(['demand', 'wind', 'sun', 'other', 'battery', 'import', 'short'].filter(k => rows[0] && k in rows[0]).map(k => [k, rows.map(q => r0(q[k]))]).filter(([k, v]) => k === 'demand' || v.some(q => q)));
export function todayOf(game, { section, years } = {}) {
  const s = game.state, m = game.sim.modern, st = s.modern; if (!m || !st) return { available: false, note: 'Questa città non ha ancora i dati della vita contemporanea.' };
  const g = st.grid, D = st.digital, rows = rowsOf(game).filter(q => !section || tabOf(q.group) === section), money = booksOf(s), list = l => l.map(([value, why]) => ({ why, yearly: r0(value) }));
  const out = { year: s.year, ...(section ? { section } : {}), themes: rows.map(q => { const cures = q.tone === 'good' ? [] : curesOf(game, q, section ? 4 : 2); return { id: q.id, section: tabOf(q.group), title: q.title, value: q.value, tone: q.tone, text: q.text, ...(MAP_OF[q.id] ? { map: MAP_OF[q.id] } : {}), ...(cures.length ? { remedies: cures } : {}) }; }) };
  if (!section) return { ...out, money: { income: list(money.income), expense: list(money.expense) }, coming: SECTIONS.flatMap(t => coming(t, s.year, 2)).sort((a, b) => a.year - b.year).slice(0, 5).map(q => ({ year: q.year, what: plain(q.title), kind: q.kind })), more: `Una sezione alla volta dà anche ore, effetti e cifre: section=${SECTIONS.join(', ')}.` };
  out.effects = effectsOf(m, section).map(e => ({ on: plain(e.label), why: plain(e.why), ...(e.florins !== undefined ? { yearly: r0(e.florins) } : { percent: e.value }), good: e.good }));
  if (section === 'corrente') { const bad = m.day?.bad; out.grid = { peak_hour: g.peakHour, short_mw: g.short, short_hours: g.shortHours, short_mw_on_a_bad_day: g.badShort, wasted_mwh_a_day: g.curtailed, stored_mwh: g.stored, storage_mwh: g.capacity, clean_percent: pct(g.clean), at_the_peak_percent: { sun: pct(g.out.sun), wind: pct(g.out.wind), battery: pct(g.out.battery) } }; out.by_hour = { usual_day: hoursOf(g.hours || []), ...(bad ? { day_without_wind_or_sun: hoursOf(hourRows(bad)) } : {}), unit: 'MW, una cifra per ogni ora da 0 a 23' }; }
  if (section === 'strade') out.figures = { electric_cars_percent: pct(st.evShare), charging_cover_percent: pct(st.chargeCover), driverless_percent: pct(st.autoShare), electric_buses_percent: pct(st.ebusShare), parcels_a_day: st.parcels.perDay, vans: st.parcels.vans };
  if (section === 'rete') { out.figures = { homes_with_fibre_percent: pct(st.fibreCover), homes_with_mobile_percent: pct(st.mobileCover), remote_work_percent: pct(st.remote), machines_mw: { asked: D.load, in_town: D.capacity, rented_out: r1(Math.max(0, D.used - D.load)), rented_far_away: D.away }, days_without_network: D.outage }; out.data_halls = hallsOf(game).map(h => ({ building: h.b.id, x: h.b.x, y: h.b.y, works_at_percent: h.works, lacks: h.lacks, heat_goes_to_homes: h.reused })); }
  if (section === 'casa') out.figures = { rent_a_year: st.housing.rent, percent_of_income: pct(st.housing.burden), homes_let_to_tourists_percent: pct(st.housing.shortLets), over_65_percent: pct(st.elderly) };
  if (section === 'clima') out.figures = { tonnes_a_head: st.carbon.perHead, allowed: st.carbon.target, tonnes_by_source: Object.fromEntries(Object.entries(st.carbon.parts || {}).map(([k, v]) => [k, r1(v)])), homes_on_heat_network_percent: pct(st.warmed), heatwave: r1(st.heatwave) };
  if (years) { const H = st.history, k = -years; out.by_year = Object.fromEntries(Object.entries(H).map(([n, v]) => [n, v.slice(k)])); }
  out.coming = coming(section, s.year, 4).map(q => ({ year: q.year, what: plain(q.title), kind: q.kind, ...(q.id ? { id: q.id } : {}), about: plain(q.text) })); return out;
}
/** For a person at a terminal. */
export function todayText(d) {
  if (d.available === false) return d.note; const col = v => String(v).padStart(5);
  const rows = o => Object.entries(o).map(([k, v]) => `  ${({ demand: 'richiesta', wind: 'vento', sun: 'sole', other: 'centrali', battery: 'batterie', import: 'dai vicini', short: 'manca' }[k] || k).padEnd(11)}${v.filter((_, h) => h % 2 === 0).map(col).join('')}`).join('\n');
  const L = [`La città nel ${d.year}${d.section ? `, sezione ${d.section}` : ''}`]; for (const t of d.themes) { L.push(`${{ bad: '!', good: '+' }[t.tone] || ' '} ${t.title}: ${t.value}`, `    ${t.text}`); for (const c of t.remedies || []) L.push(`    > ${c.name}${c.cost ? `, ${fmt(c.cost)} fiorini` : ''}${c.yearly ? `, ${fmt(Math.abs(c.yearly))} l'anno ${c.yearly < 0 ? 'di spesa' : 'di entrata'}` : ''}: do ${c.command} ${c.input.tool ? `tool=${c.input.tool}` : `id=${c.input.id} active=true`}`); }
  if (d.money && (d.money.income.length || d.money.expense.length)) L.push('Conti di oggi, in un anno', ...d.money.income.map(q => `  +${fmt(q.yearly)}  ${q.why}`), ...d.money.expense.map(q => `  -${fmt(q.yearly)}  ${q.why}`));
  if (d.effects?.length) L.push('Effetti', ...d.effects.map(e => `  ${e.on} ${e.percent !== undefined ? `${e.percent > 0 ? '+' : ''}${String(e.percent).replace('.', ',')}%` : `${e.yearly > 0 ? '+' : ''}${fmt(e.yearly)} fiorini`}  ${e.why}`));
  if (d.by_hour) { L.push(`Ora         ${Array.from({ length: 12 }, (_, h) => col(h * 2)).join('')}   (MW)`, 'Giorno normale', rows(d.by_hour.usual_day)); if (d.by_hour.day_without_wind_or_sun) L.push('Giorno senza vento né sole', rows(d.by_hour.day_without_wind_or_sun)); }
  const tree = (o, pad = '  ') => Object.entries(o).map(([k, v]) => (v && typeof v === 'object' && !Array.isArray(v) ? `${pad}${k}:\n${tree(v, pad + '  ')}` : `${pad}${k}: ${Array.isArray(v) ? v.join(' ') : v}`)).join('\n');
  if (d.figures) L.push('Cifre', tree(d.figures)); for (const h of d.data_halls || []) L.push(`Sala dati ${h.building} (${h.x},${h.y}): lavora al ${h.works_at_percent}%${h.lacks.length ? `, manca ${h.lacks.join(' e ')}` : ''}${h.heat_goes_to_homes ? ', il calore va alle case' : ''}`);
  if (d.by_year) L.push('Anno per anno', tree(d.by_year)); if (d.coming?.length) L.push('In arrivo', ...d.coming.map(c => `  ${c.year}  ${c.what}${c.id ? ` (${c.id})` : ''}`)); if (d.more) L.push(d.more); return L.join('\n');
}

// ---- halls full of machines
/** Each data hall: how much of it works, what it lacks, whether a house of heat takes its warmth. */
export function hallsOf(game) {
  const w = game.world, n = w.size, F = game.sim.modern?.fields, out = []; if (!F) return out;
  for (const b of w.buildings.values()) { if (!REUSED.includes(b.type) || b.abandoned) continue; const d = defOf(b.type), fibre = F.fibre[b.y * n + b.x] >= SERVED, dry = d.water < 0 && !b.watered, lacks = [!b.powered && 'la corrente', !fibre && 'la fibra', dry && 'l\'acqua'].filter(Boolean);
    const reused = [...w.buildings.values()].some(h => h.type === 'm_heat' && h.powered && !h.abandoned && near(h, b) <= HEAT_REUSE); out.push({ b, d, fibre, dry, lacks, reused, works: b.powered ? Math.round(100 * (fibre ? 1 : 0.15) * (dry ? 0.45 : 1)) : 0 }); }
  return out;
}
const near = (a, b) => Math.hypot(a.x + a.w / 2 - b.x - b.w / 2, a.y + a.h / 2 - b.y - b.h / 2);

// ---- what goes wrong, for problems.js. build(ids, why, extra) finds a place; pipe(b) joins a building to the water.
export function todayProblems(game, add, { build, pipe }) {
  const s = game.state, st = s.modern, m = game.sim.modern; if (!m || !st || s.over) return; const g = st.grid, D = st.digital, C = st.carbon, H = st.housing, pop = s.population, rows = new Map(rowsOf(game).map(q => [q.id, q])), said = new Set();
  const map = id => ({ command: 'map', input: { layers: ['base', id] }, why: 'vedere dove' }), more = section => ({ command: 'modern', input: { section }, why: 'leggere cause, ore e cifre' });
  /** The remedies of the window, each with a place already tried. */
  const cure = (id, count = 2) => curesOf(game, rows.get(id) || { id }, count).map(c => (c.command === 'sites' ? build([c.input.tool.slice(2)], c.does) : c.command === 'set_ordinance' ? { command: c.command, input: c.input, why: `${c.name}: ${c.does}${c.yearly ? ` (${c.yearly < 0 ? 'costa' : 'rende'} ${florins(Math.abs(c.yearly))} l'anno)` : ''}` } : null));
  // data halls: they pay for what they compute, and compute only with cables, water and power
  const halls = hallsOf(game); for (const h of halls) { const { b, d } = h, at = { x: b.x, y: b.y }; if (!h.lacks.length) continue; const full = TRAITS[b.type].compute * 13;
    add(`data_hall_${b.id}`, 66, `${d.name}: lavora al ${h.works}%`, `Manca ${h.lacks.join(' e ')}. ${h.fibre ? '' : 'Senza fibra lavora al 15%. '}${h.dry ? 'Senza acqua per raffreddarsi lavora al 45%. ' : ''}Al completo può rendere fino a ${florins(full)} l'anno di affitti, ma consuma corrente comunque.`, () => [!h.fibre && build(['m_exchange'], 'i cavi arrivano a circa 18 caselle', { near: at }), h.dry && (pipe(b) || build(['w_pump'], 'altra acqua: la sala dati ne beve quanto un rione')), more('rete')], at); }
  const warm = halls.filter(h => h.works && !h.reused); if (warm.length && pop > 400 && !(BUILDINGS.m_heat.year > s.year)) { const { b } = warm[0]; add(`data_heat_${b.id}`, 18, 'Il calore della sala dati si perde', `Una casa del calore entro ${HEAT_REUSE} caselle lo porta nelle case, e consuma metà corrente.`, () => [build(['m_heat'], 'calore di recupero per le case intorno', { near: { x: b.x, y: b.y }, within: HEAT_REUSE }), !s.ordinances.calore_reso && s.year >= 2022 && { command: 'set_ordinance', input: { id: 'calore_reso', active: true }, why: 'le sale dati bevono la metà dell\'acqua; pagano l\'8% in meno' }], { x: b.x, y: b.y }); }
  if (D.outage > 0) { said.add('data'); add('modern_data', 46, `Rete ferma per ${D.outage} giorni`, `${D.cause === 'attack' ? 'Un\'intrusione ha bloccato gli archivi' : 'Un guasto'}: lavoro da casa, uffici e pagamenti aspettano. Danni per ${florins(D.lost || 0)}. Passa da sola; si può evitare la prossima.`, () => cure('data')); }
  if (pop < 400) return;
  // the hour in which the margin is thinnest
  const top = Math.max(1, ...(g.hours || []).map(h => h.demand)); said.add('grid'); if (g.short > 1 && s.power.demand <= s.power.capacity) add('modern_grid', 46 + 20 * Math.min(1, g.short / top * 5), `Alle ${g.peakHour} la corrente non basta`, `Mancano ${fmt(g.short)} MW per ${g.shortHours} ore, anche se nel resto del giorno avanza. ${rows.get('grid')?.text.split('. ').slice(1).join('. ') || ''}`.trim(), () => [...cure('grid'), s.ordinances.ricarica_notte || s.year < 2019 || st.evShare < 0.05 ? null : { command: 'set_ordinance', input: { id: 'ricarica_notte', active: true }, why: 'le auto elettriche si caricano dopo mezzanotte' }, more('corrente')]);
  else if (g.badShort > Math.max(3, top * 0.04) && g.short <= 1) add('modern_bad_day', 26 + 14 * Math.min(1, g.badShort / top * 2), 'Un giorno senza vento lascerebbe al buio', `Oggi la corrente basta. Con nuvole e senza vento, alle ${g.peakHour} mancherebbero ${fmt(g.badShort)} MW su ${fmt(top)}.`, () => [...cure('grid', 1), more('corrente')]);
  said.add('curtailed'); if (g.curtailed > 100) add('modern_curtailed', 14, `Si buttano ${fmt(g.curtailed)} MWh al giorno`, 'A mezzogiorno sole e vento danno più di quanto si usi. Non fa danni: è un\'occasione, se c\'è dove metterla.', () => [...cure('curtailed'), more('corrente')]);
  if (st.network > 0.3) add('modern_fibre', 28 + 14 * st.network, `Pochi sono in rete: fibra nel ${pct(st.fibreCover)}% delle case`, `Cellulare nel ${pct(st.mobileCover)}%. Senza rete le imprese scelgono altri posti, nessuno lavora da casa e il consenso scende.`, () => [s.modern.fibreCover < 0.7 && build(['m_exchange'], 'cavi per le case intorno'), st.mobileCover < 0.7 && build(['m_mast'], 'copertura mobile'), map('fibre')]); said.add('fibre');
  if (H.burden > 0.36) add('modern_rent', 30 + 24 * Math.min(1, H.pressure), 'Affitti troppo alti', `Una casa media costa il ${pct(H.burden)}% del reddito: oltre il 36% la gente rinuncia a venire e si lamenta. ${H.shortLets > 0.05 ? `Il ${pct(H.shortLets)}% degli alloggi va ai turisti. ` : ''}Altre zone per case fanno scendere i prezzi, i tetti agli affitti li fermano.`, () => [...cure('rent', 3), map('rent')]); said.add('rent');
  const fine = r0(paid(s, /Quote di carbonio/)), big = Object.entries(C.parts || {}).sort((a, b) => b[1] - a[1])[0]?.[0]; if (!C.met && s.year >= 1998 && C.perHead) add('modern_carbon', fine > 0 ? 26 + 30 * Math.min(1, fine / Math.max(1, game.sim.lastIncome) * 8) : 12, fine ? `Quote di carbonio: ${florins(fine)} l'anno` : 'Troppo carbonio a testa', `${String(r1(C.perHead)).replace('.', ',')} tonnellate a testa contro ${String(r1(C.target)).replace('.', ',')} ammesse${big ? `; pesano di più ${{ power: 'le centrali', cars: 'le auto', heating: 'le caldaie', works: 'le officine', waste: 'i rifiuti' }[big] || big}` : ''}. ${s.year < 2025 ? 'Dal 2025 chi supera il tetto paga.' : 'Sotto il tetto la regione paga un premio invece di chiedere soldi.'}`, () => [...(big === 'cars' ? cure('ev', 2) : []), ...cure('carbon', big === 'cars' ? 1 : 3), more('clima')]); said.add('carbon');
  for (const q of rows.values()) if (q.tone === 'bad' && !said.has(q.id)) add(`modern_${q.id}`, q.id === 'heat' ? 40 : 34, `${q.title}: ${q.value}`, q.text, () => [...cure(q.id), more(tabOf(q.group))]);
}
/** A sentence for the water problem when it is the machines that drink. */
export function thirstyMachines(game) { const M = game.sim.modern, v = M?.S?.dataWater || 0, law = game.state.ordinances.calore_reso; if (!(v > 0) || v < game.state.water.demand * 0.1) return ''; return ` Le sale dati ne bevono ${fmt(v * (law ? 0.45 : 1))}${law || game.state.year < 2022 ? '' : '; l\'ordinanza calore_reso le farebbe bere acqua di recupero'}.`; }

// ---- before and after building
/** What a new building will ask of the city that the city cannot give: said before the money is spent. */
export function burdenOf(game, tool, at) {
  const d = BUILDINGS[TOOLS[tool]?.building]; if (!d || game.state.editor) return []; const s = game.state, P = s.power, W = s.water, out = [], w = game.world, n = w.size;
  if (d.power <= -10 && P.demand - d.power > P.capacity) out.push(`Consuma ${-d.power} MW e ne restano liberi ${fmt(Math.max(0, P.capacity - P.demand))}: prima serve altra corrente.`);
  if (d.water <= -10) { const spare = W.supply - W.demand; if (spare < -d.water) out.push(`Beve ${-d.water} unità d'acqua e ne restano libere ${fmt(Math.max(0, spare))}: prima serve un'altra pompa.`); if (at) { let piped = false; for (let y = at.y0 - 3; y < at.y0 + at.h + 3 && !piped; y++) for (let x = at.x0 - 3; x < at.x0 + at.w + 3; x++) if (w.inb(x, y) && w.under[w.idx(x, y)] & UNDER.PIPE) piped = true; if (!piped) out.push('Qui non arriva nessuna tubatura: servono entro tre caselle.'); } }
  if (at && REUSED.includes(d.id) && !(game.sim.modern?.fields?.fibre[at.y0 * n + at.x0] >= SERVED)) out.push('Qui non arriva la fibra: lavorerebbe al 15%. Prima costruisci accanto una centrale della fibra (b_m_exchange).');
  return out;
}

// ---- people and firms: the command who
const short = o => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null && !(Array.isArray(v) && !v.length)));
const says = l => (l || []).slice(0, 4).map(o => ({ about: o.cause, tone: o.tone, text: o.text }));
const person = p => short({ citizen: p.id, name: p.name, age: p.age, job: p.job, travels: p.travel, works_at: p.work?.name });
export function whoOf(ctx, { x, y, building, citizen, hour, limit }) {
  const { game, w } = ctx, M = game.sim.modern; if (!M) ctx.refuse('Questa città non ha ancora i dati della vita contemporanea.');
  if (citizen !== undefined) {
    const c = M.citizen(citizen); if (!c) ctx.fail('invalid_input', 'Questo non è un abitante.', 'Il codice si trova con who senza campi, o su una casa: è fatto di quattro numeri, come 12.0.0.0.'); if (c.gone) return { citizen, gone: true, text: c.text };
    const out = { citizen: c.id, text: c.text, name: c.name, age: c.age, job: c.job, home: c.home, family: (c.family || []).map(q => ({ citizen: q.id, name: q.name, age: q.age })), rent_a_year: c.rent, has_fibre: !!c.online, commute: c.commute, day: (c.day || []).map(q => short({ at: q.time, does: q.label, place: q.place, x: q.x, y: q.y })), says: says(c.opinions) };
    if (hour !== undefined) { const q = M.detail.where(c, hour); out.now = short({ hour, does: q?.label, x: r1(q?.x), y: r1(q?.y), towards: q?.towards }); } return out;
  }
  if (x === undefined !== (y === undefined)) ctx.fail('invalid_input', 'Le coordinate vanno a coppia: x con y.');
  if (building === undefined && x === undefined) { const people = M.detail.sample(limit).map(p => ({ ...person(p), x: p.x, y: p.y })); return { people, note: people.length ? 'Chiedi who con citizen per la giornata di una persona, o con building per una casa, una bottega o un servizio.' : 'Non abita ancora nessuno.' }; }
  if (building !== undefined) { if (!w.buildings.has(building)) ctx.fail('not_found', `L'edificio ${building} non esiste (più).`, 'Cercalo con buildings.'); } else if (!w.inb(x, y)) ctx.refuse('Fuori dalla mappa');
  const b = building !== undefined ? w.buildings.get(building) : w.buildingAt(x, y); if (!b) { const r = w.net[w.idx(x, y)] & (NET.ROAD | NET.HIGHWAY | NET.RAMP | NET.TRAM | NET.BIKE) ? M.roadDetail(x, y) : null; if (!r) return { x, y, note: 'Qui non abita e non passa nessuno.' }; return { x, y, street: r.kind, text: r.summary, vehicles_a_day: r.perDay, by_kind: Object.fromEntries(Object.entries(r.mix).filter(([, v]) => v)), by_hour: r.hours, peak_hour: r.peakHour, speed_kmh: r.speed, jam_percent: pct(r.jam), noise_db: r.noise, electric_percent: pct(r.electricShare) }; }
  const d = M.describe(b), out = { building: d.id, type: d.type, name: d.name, x: d.x, y: d.y, built: d.year, kind: d.kind, text: d.summary };
  if (d.kind === 'case') Object.assign(out, { residents: d.residents, homes: d.households, rent_a_year: d.rent, rent_percent_of_income: pct(d.burden), travel: d.travel, families: d.families.slice(0, limit).map(f => short({ name: f.name, since: f.since, tourists: f.tourists, rent: f.rent, income: f.income, people: f.people.map(person) })) });
  else if (d.firms) Object.assign(out, { workers: d.workers, room_for: d.capacity, companies: d.companies, firms: d.firms.slice(0, limit).map(f => short({ name: f.name, trade: f.trade, employees: f.employees, since: f.since, from_home: f.fromHome || undefined, online_percent: f.online ? pct(f.online) : undefined, mood: f.mood })) });
  else if (d.rows) out.facts = Object.fromEntries(d.rows.map(q => [q.label, q.value])); if (d.energy) out.energy = short(d.energy); out.says = says(d.opinions); return out;
}

// C - Linee (docs/VITA.md, 5).
import { obj, int, real, pick, flag, list } from '../schema.js';
import { look, act, NAME, TILE_AT } from './common.js';
import { called } from '../names.js';
import { LINE_MODES, MOST_LINES, MOST_STOPS } from '../../core/life/shapes.js';
import { depotOf, few, reason, roomOf, runs, timesOf, usualOf } from '../../core/life/lines.js';
import { MODE_WORD, costOf, waitOf, wayOf } from '../../core/life/lines-ways.js';
import { LINE_COLORS, REASONS, freshColor, freshName, signsOf } from '../../core/life/lines-look.js';
import { demand, expected, placed, suggest, unserved } from '../../core/life/lines-plan.js';
import { draft, join } from '../../core/life/lines-edit.js';
import { stopNames } from '../../core/life/lines-names.js';

const blank = () => ({ seq: 1, list: [] }), r1 = v => Math.round(v * 10) / 10, OF = { bus: 'di autobus', tram: 'di tram', metro: 'di metropolitana' };
const find = (ctx, id) => ctx.s.lines?.list.find(l => l.id === id) || ctx.fail('not_found', `Non c’è nessuna linea con il numero ${id}.`, 'I numeri sono in lines.');
const paid = ctx => (ctx.s.funding.transport ?? 100) / 100;
/** The line as asked, or the refusal with the stop that is wrong. */
function make(ctx, input, old) {
  const d = draft(ctx.game, input, old); if (!d.error) return d; const S = input.stops || old?.stops || [], say = k => `${S[k].name ? `«${S[k].name}» ` : ''}(${called(ctx.w, S[k].x, S[k].y)})`;
  if (d.from !== undefined) ctx.fail('refused', `La fermata ${d.from + 1} ${say(d.from)} e la ${d.to + 1} ${say(d.to)} non si possono unire: fra loro ${{ bus: 'non c’è una strada continua', tram: 'non ci sono binari del tram continui', metro: 'non c’è una galleria continua' }[old?.mode ?? input.mode]}.`, 'Costruisci il pezzo che manca con build, oppure scegli un’altra fermata.', { blocked_stops: [d.from + 1, d.to + 1] });
  ctx.fail(/al massimo|Ci sono già/.test(d.error) ? 'limit' : 'refused', d.stop === undefined ? `${d.error}.` : `Fermata ${d.stop + 1} ${say(d.stop)}: ${d.error[0].toLowerCase()}${d.error.slice(1)}.`, 'Guarda map con il livello base: le fermate vanno su una strada, sui binari del tram o a una stazione della metropolitana.', d.stop === undefined ? undefined : { wrong_stop: d.stop + 1 });
}
/** Only the corners of a way: enough to draw it. */
function corners(w, route) { const n = w.size, out = []; for (let k = 0; k < route.length; k++) if (!k || k === route.length - 1 || route[k] - route[k - 1] !== route[k + 1] - route[k]) out.push([route[k] % n, (route[k] / n) | 0]); return out; }
const minutes = v => (v >= 1e4 ? null : r1(v));
/** A line in words and numbers. */
function tell(ctx, l, sign, full, names) {
  const route = wayOf(ctx.w, l), t = timesOf(l, route), broken = !route, f = l.f || {}, why = broken ? 'broken' : f.why === 'broken' ? undefined : f.why, R = why && REASONS[why], now = broken || l.still ? 0 : costOf(l.mode, l.fleet) * paid(ctx);
  return {
    id: l.id, mode: l.mode, name: l.name, sign, color: l.color, color_name: LINE_COLORS[l.color][0], running: !broken && runs(l), ...(l.still ? { still: true } : {}), ...(l.loop ? { loop: true } : {}), ...(route && l.route && route !== l.route ? { detour: true } : {}), fleet: l.fleet, fare: l.fare ?? 1, turn_minutes: broken ? null : r1(t.turn), wait_minutes: broken ? null : minutes(t.wait), length: route ? route.length - 1 : 0, ...(l.mode === 'bus' ? { depot: depotOf(ctx.w, l) } : {}), yearly_cost: Math.round(now),
    last_month: l.f ? { riders: f.riders, usual_boardings: broken || l.still ? 0 : usualOf(l, t.turn, depotOf(ctx.w, l)), load: f.load ?? 0, income: f.income ?? 0, cost: f.cost ?? 0 } : null, ...(R ? { why, why_text: R[0], cure: R[1] } : {}),
    stops: l.stops.map(q => ({ id: q.id, name: names.get(`${l.id}:${q.id}`), x: q.x, y: q.y, ...(q.f ? { on: q.f.on, off: q.f.off, ...(q.f.left ? { left_behind: q.f.left } : {}) } : {}) })), ...(full && route ? { points: corners(ctx.w, route) } : {}),
  };
}
const free = (ctx, mode) => (ctx.s.lines?.list.some(l => l.mode === mode) ? undefined : `È la prima linea ${OF[mode]}: da adesso ${mode === 'bus' ? 'gli autobus servono' : mode === 'tram' ? 'i tram servono' : 'la metropolitana serve'} solo le linee disegnate, non più tutta la rete.`);
const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;
/** What is expected, said as an estimate: from who lives and works near the stops today, less who already has a line. */
function hope(ctx, d, old) { const { w, s, sim } = ctx, D = demand(sim), left = unserved(D, w, (s.lines?.list || []).filter(l => l !== old && l.mode === d.line.mode)); return Math.round(expected(D, { mode: d.line.mode, stops: placed(w, d.line.stops, d.route), length: d.route.length - 1, loop: d.line.loop, wait: d.wait, fare: d.line.fare ?? 1 }, left).riders); }
const brief = (ctx, d) => ({ length: d.route.length - 1, turn_minutes: r1(d.turn), wait_minutes: minutes(d.wait), fleet: d.line.fleet, fare: d.line.fare ?? 1, cost: d.price, yearly_cost: Math.round(d.yearly * paid(ctx)) });
const plans = (ctx, i) => { const l = suggest(ctx.game, i.mode, i.count ?? 4); for (const q of l) q.yearly = costOf(i.mode, q.fleet); return l; };
const tag = q => `${q.x},${q.y}`;
const WHAT = { stops: 'le fermate', name: 'il nome', color: 'il colore', loop: 'il giro', fleet: 'i mezzi', fare: 'il biglietto' };
const changes = (i, old) => { const l = Object.keys(WHAT).filter(k => i[k] !== undefined).map(k => (k === 'name' ? `si chiama «${i.name}»` : WHAT[k])); if (i.still !== undefined && !!i.still !== !!old?.still) l.push(i.still ? 'si ferma' : 'riparte'); return l.join(', ') || 'nessun cambiamento'; };
const LINE = () => int('Numero della linea', 1, 1e6), STOPS = () => list(obj({ x: TILE_AT('Colonna'), y: TILE_AT('Riga'), name: NAME('Nome della fermata') }, ['x', 'y']), 'Fermate, nell\'ordine', MOST_STOPS, { minItems: 2 });
const DETAILS = () => ({ name: NAME('Nome della linea'), color: int('Colore, dalla tavolozza delle linee', 0, 31), loop: flag('Circolare: dall\'ultima fermata torna alla prima'), still: flag('Ferma: resta disegnata, non parte'), fleet: obj(Object.fromEntries([['peak', 'nelle ore di punta'], ['day', 'di giorno'], ['night', 'di notte']].map(([k, d]) => [k, int(`Mezzi ${d}`, 0, 60)]))), fare: real('Biglietto, in volte quello solito', 0, 4) });
export const LINES = [
  look('lines', 'Le linee', 'Linee di autobus, tram e metropolitana: passeggeri, affollamento, attesa, incasso e costo, fermata per fermata con id, e perché una linea resta vuota.', () => obj({ id: LINE() }), (ctx, i) => {
    const all = ctx.s.lines?.list || [], signs = signsOf(all), names = stopNames(ctx.w, all); if (i.id !== undefined) return tell(ctx, find(ctx, i.id), signs.get(i.id), true, names);
    const T = ctx.s.transport; return { count: all.length, most: MOST_LINES, modes: Object.fromEntries(LINE_MODES.map(m => { const L = all.filter(l => l.mode === m); return [m, { lines: L.length, share_of_trips: r1((T.shares[m] || 0) * 100), serves: L.length ? 'solo le sue linee' : 'tutta la rete, come sempre' }]; })), lines: all.map(l => tell(ctx, l, signs.get(l.id), false, names)) };
  }),
  look('preview_line', 'Prova una linea', 'Dice se le fermate si possono unire, per dove passa, quanto dura il giro e quanto costa all\'anno, senza creare nulla.', () => obj({ mode: pick('Mezzo', LINE_MODES), stops: STOPS(), id: int('Se è una linea che c\'è già: il suo numero', 1, 1e6), ...DETAILS() }, ['mode', 'stops']), (ctx, i) => {
    const old = i.id === undefined ? null : find(ctx, i.id), d = make(ctx, i, old), first = free(ctx, d.line.mode), riders = hope(ctx, d, old), poor = riders < few(d.line, roomOf(d.line, d.turn, depotOf(ctx.w, d.line))), why = poor ? reason(ctx.sim, d.line, (ctx.s.lines?.list || []).filter(l => l !== old), d.wait) : null; return { ok: true, ...brief(ctx, d), riders_expected: riders, ...(why ? { why, why_text: REASONS[why][0], cure: REASONS[why][1] } : {}), note: 'I passeggeri sono una stima: chi abita e lavora oggi vicino alle fermate, meno chi ha già una linea.', ...(first ? { warning: first } : {}), stops: d.line.stops.map(({ x, y }) => ({ x, y })), points: corners(ctx.w, d.route) };
  }, { example: { mode: 'bus', stops: [{ x: 10, y: 12 }, { x: 24, y: 12 }] } }),
  act('create_line', 'Nuova linea', 'Crea una linea su strade, binari o gallerie che ci sono già. Dalla prima linea di un mezzo, quel mezzo serve solo le sue linee.', () => obj({ mode: pick('Mezzo', LINE_MODES), stops: STOPS(), ...DETAILS() }, ['mode', 'stops']), (ctx, i) => {
    const d = make(ctx, i), first = free(ctx, i.mode); let id = 0; const q = d.line.stops[0]; ctx.live('lines', s => { join(s, d.line, ctx.s.day); id = d.line.id; }, { blank, cost: d.price, yearly: Math.round(d.yearly * paid(ctx)), text: `Nuova linea ${OF[i.mode]}: ${d.line.name}`, x: q.x, y: q.y });
    return { id, name: d.line.name, color: d.line.color, ...brief(ctx, d), stops: d.line.stops.map(p => ({ id: p.id, x: p.x, y: p.y })), ...(first ? { warning: first } : {}) };
  }, { price: (ctx, i) => { const d = make(ctx, i); return { cost: d.price, yearly: d.yearly * paid(ctx) }; }, say: (i, ctx) => `Creare ${i.name ? `la linea «${i.name}»` : 'una linea'} ${OF[i.mode]} con ${i.stops.length} fermate, da ${tag(i.stops[0])} a ${tag(i.stops.at(-1))}`, example: { mode: 'bus', stops: [{ x: 10, y: 12 }, { x: 24, y: 12 }], name: 'Linea del mare' } }),
  act('edit_line', 'Cambia una linea', 'Cambia fermate, nome, colore, mezzi, orario o biglietto di una linea.', () => obj({ id: LINE(), stops: STOPS(), ...DETAILS() }, ['id']), (ctx, i) => {
    const old = find(ctx, i.id), d = make(ctx, i, old), q = d.line.stops[0]; if (JSON.stringify(d.line) === JSON.stringify(old)) ctx.fail('refused', 'La linea è già così.', 'Guarda lines con il suo id.');
    ctx.live('lines', s => { s.list[s.list.findIndex(l => l.id === i.id)] = d.line; }, { cost: d.price, yearly: Math.round(d.more * paid(ctx)), text: `${old.name}: ${changes(i, old)}`, x: q.x, y: q.y }); return { id: i.id, name: d.line.name, ...brief(ctx, d), stops: d.line.stops.map(p => ({ id: p.id, x: p.x, y: p.y })) };
  }, { price: (ctx, i) => { const d = make(ctx, i, find(ctx, i.id)); return { cost: d.price, yearly: d.more * paid(ctx) }; }, say: (i, ctx) => { const l = ctx.s.lines?.list.find(q => q.id === i.id); return `Cambiare ${l ? `«${l.name}»` : `la linea ${i.id}`}: ${changes(i, l)}`; }, example: { id: 1, fleet: { peak: 6, day: 4, night: 1 } } }),
  act('delete_line', 'Togli una linea', 'Toglie una linea. Tolta l\'ultima di un mezzo, quel mezzo torna a servire tutta la rete.', () => obj({ id: LINE() }, ['id']), (ctx, i) => {
    const l = find(ctx, i.id), last = ctx.s.lines.list.filter(q => q.mode === l.mode).length === 1; ctx.live('lines', s => { s.list.splice(s.list.findIndex(q => q.id === i.id), 1); }, { yearly: 0, text: `Tolta: ${l.name}`, x: l.stops[0]?.x, y: l.stops[0]?.y });
    return { id: i.id, name: l.name, ...(last ? { note: `Era l’ultima linea ${OF[l.mode]}: ${l.mode === 'bus' ? 'gli autobus tornano' : l.mode === 'tram' ? 'i tram tornano' : 'la metropolitana torna'} a servire tutta la rete.` } : {}) };
  }, { say: (i, ctx) => { const l = ctx.s.lines?.list.find(q => q.id === i.id); return `Togliere ${l ? `«${l.name}»` : `la linea ${i.id}`}`; }, example: { id: 1 } }),
  act('suggest_lines', 'Fammi le linee', 'Disegna le linee che servono, dai tragitti di chi lavora. dry_run le descrive soltanto; quelle che ci sono già non si toccano.', () => obj({ mode: pick('Mezzo', LINE_MODES), count: int('Quante al massimo', 1, 12, 4), dry_run: flag('Solo descriverle', false) }, ['mode']), (ctx, i) => {
    if ((ctx.s.lines?.list.length || 0) >= MOST_LINES) ctx.fail('limit', `Ci sono già ${MOST_LINES} linee: sono il massimo.`, 'Togline una che porta poca gente con delete_line.'); const L = plans(ctx, i); if (!L.length) ctx.fail('refused', { bus: 'Oggi una linea di autobus resterebbe vuota: poca gente vicino alle strade, o ce n’è già una per tutti.', tram: 'Non trovo dove far passare un tram che serva: i binari sono pochi, lontani da casa e lavoro, o hanno già la loro linea.', metro: 'Per la metropolitana servono almeno due stazioni unite da una galleria e gente che le usi: non ne trovo altre.' }[i.mode], 'Costruisci altre vie o fai crescere i quartieri, poi riprova.');
    const cost = Math.round(L.reduce((s, q) => s + q.yearly, 0) / 2), yearly = Math.round(L.reduce((s, q) => s + q.yearly, 0) * paid(ctx)), first = free(ctx, i.mode), names = [], ids = [], shadow = [...(ctx.s.lines?.list || [])];
    const made = L.map(q => { const l = { id: 0, mode: i.mode, name: freshName(shadow), color: freshColor(shadow), stops: q.stops.map((p, k) => ({ ...p, id: k + 1 })), route: q.route, fleet: q.fleet }; shadow.push(l); names.push(l.name); return l; });
    if (!i.dry_run) ctx.live('lines', s => { for (const l of made) { join(s, l, ctx.s.day); ids.push(l.id); } }, { blank, cost, yearly, text: `${count(L.length, 'linea', 'linee')} ${OF[i.mode]} dai tragitti di chi lavora`, x: L[0].stops[0].x, y: L[0].stops[0].y });
    return { count: L.length, created: !i.dry_run, cost, yearly_cost: yearly, ...(first ? { warning: first } : {}), lines: L.map((q, k) => ({ ...(ids[k] ? { id: ids[k] } : {}), name: names[k], riders_expected: q.riders, wait_minutes: r1(q.wait), length: q.route.length - 1, fleet: q.fleet, yearly_cost: Math.round(q.yearly * paid(ctx)), stops: q.stops.map(({ x, y }) => ({ x, y })) })) };
  }, { price: (ctx, i) => { const y = plans(ctx, i).reduce((s, q) => s + q.yearly, 0); return { cost: y / 2, yearly: y * paid(ctx) }; }, say: i => `Disegnare fino a ${count(i.count ?? 4, 'linea', 'linee')} ${OF[i.mode]} dai tragitti di chi lavora`, peek: i => i.dry_run, example: { mode: 'bus', count: 3 } }),
];

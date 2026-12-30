// C - Linee (docs/VITA.md, 5).
import { obj, int, real, pick, flag, list } from '../schema.js';
import { look, act, NAME, TILE_AT } from './common.js';
import { called } from '../names.js';
import { dec, fmt } from '../../core/sim/util.js';
import { LINE_MODES, MOST_LINES, MOST_STOPS } from '../../core/life/shapes.js';
import { depotOf, levelOf, daily, incomeOf, reason, runs, timesOf } from '../../core/life/lines.js';
import { MODE_WORD, costOf, holds, waitOf, wayOf } from '../../core/life/lines-ways.js';
import { LINE_COLORS, REASONS, freshColor, freshName, signsOf } from '../../core/life/lines-look.js';
import { advise, plan } from '../../core/life/lines-plan.js';
import { tryLine } from '../../core/life/lines-try.js';
import { about, figures, judge } from '../../core/life/lines-judge.js';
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
const round = v => about(v), minutes = v => (v >= 1e4 ? null : r1(v));
/** A line in words and numbers. */
function tell(ctx, l, sign, full, names) {
  const route = wayOf(ctx.w, l), t = timesOf(l, route), broken = !route, f = l.f || {}, J = judge(ctx.s, ctx.w, l, route), g = figures(ctx.s, ctx.w, l, route), R = J.why && REASONS[J.why], now = broken || l.still ? 0 : costOf(l.mode, l.fleet) * paid(ctx);
  return {
    id: l.id, mode: l.mode, name: l.name, sign, color: l.color, color_name: LINE_COLORS[l.color][0], running: !broken && runs(l), ...(l.still ? { still: true } : {}), ...(l.loop ? { loop: true } : {}), ...(route && l.route && route !== l.route ? { detour: true } : {}), fleet: l.fleet, fare: l.fare ?? 1, turn_minutes: broken ? null : r1(t.turn), wait_minutes: broken ? null : minutes(t.wait), length: route ? route.length - 1 : 0, ...(l.mode === 'bus' ? { depot: depotOf(ctx.w, l) } : {}), yearly_cost: Math.round(now),
    last_month: l.f ? { riders: f.riders, income: f.income ?? 0, cost: f.cost ?? 0 } : null, usual: !l.f || J.code === 'new' ? null : { months: g.months, riders: Math.round(g.riders), places: g.places, load: f.load ?? 0, cars_left_home: Math.round(g.cars), income: Math.round(g.income), cost: Math.round(g.cost), city_pays: Math.round(g.gap) },
    verdict: J.code, verdict_text: `${[J.text, J.reason].filter(Boolean).join('. ')}.`, ...(J.money ? { money_text: J.money } : {}), ...(R ? { why: J.why, why_text: R[0], cure: J.cure ?? R[1] } : {}),
    stops: l.stops.map(q => ({ id: q.id, name: names.get(`${l.id}:${q.id}`), x: q.x, y: q.y, ...(q.f ? { on: q.f.on, off: q.f.off, ...(q.f.left ? { left_behind: q.f.left } : {}) } : {}) })), ...(full && route ? { points: corners(ctx.w, route) } : {}),
  };
}
/** Who rides a mode today, all its network together. */
const riding = (s, mode) => { const T = s.transport, all = ['bus', 'tram', 'rail', 'metro', 'ferry'].reduce((a, k) => a + (T.shares[k] || 0), 0); return all > 0 ? (T.riders || 0) * (T.shares[mode] || 0) / all : 0; };
const free = (ctx, mode) => { if (ctx.s.lines?.list.some(l => l.mode === mode)) return undefined; const n = round(riding(ctx.s, mode)); return `È la prima linea ${OF[mode]}: da adesso ${mode === 'bus' ? 'gli autobus servono' : mode === 'tram' ? 'i tram servono' : 'la metropolitana serve'} solo le linee disegnate, non più tutta la rete${n >= 20 ? `, che oggi porta circa ${fmt(n)} persone al giorno` : ''}.`; };
const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;
/** What is expected: the workers who live near the stops followed through the city as it would be, some hundreds of them (lines-try.js). Between low and high is where the mean of some months falls nine times in ten. */
function hope(ctx, d, old) {
  const line = { ...d.line, route: d.route, f: undefined }, r = tryLine(ctx.game, line, old), code = levelOf(line, { mean: r.riders, load: r.load }, r.room), why = code === 'good' ? null : code === 'full' ? 'full' : reason(ctx.sim, { ...line, f: { mean: r.riders } }, (ctx.s.lines?.list || []).filter(l => l !== old), d.turn);
  return { riders_expected: Math.round(r.riders), riders_low: r.low, riders_high: r.high, cars_left_home: Math.round(r.cars), load: Math.round(r.load * 100) / 100, income: Math.round(incomeOf(ctx.s, r.riders, line.fare ?? 1)), verdict: code, ...(why ? { why, why_text: REASONS[why][0], cure: REASONS[why][1] } : {}) };
}
const brief = (ctx, d) => ({ length: d.route.length - 1, turn_minutes: r1(d.turn), wait_minutes: minutes(d.wait), fleet: d.line.fleet, fare: d.line.fare ?? 1, cost: d.price, yearly_cost: Math.round(d.yearly * paid(ctx)) });
/** The lines proposed, or the refusal with the reason. */
const WHY = {
  no_way: { bus: 'Non trovo strade abbastanza lunghe fra le case e il lavoro per farci passare un autobus.', tram: 'Non trovo dove far passare un tram: servono binari lunghi almeno una dozzina di caselle, vicini a case e lavoro.', metro: 'Per la metropolitana servono almeno due stazioni in funzione, unite da una galleria e lontane una dozzina di caselle: qui non ce ne sono altre.' },
  no_flow: { bus: 'Ho provato, ma ogni linea di autobus viaggerebbe quasi vuota: in auto, a piedi o con i mezzi che ci sono già la gente arriva prima.', tram: 'Ho provato, ma su questi binari un’altra linea di tram viaggerebbe quasi vuota: chi abita qui arriva prima in altro modo.', metro: 'Ho provato, ma un’altra linea di metropolitana viaggerebbe quasi vuota: intorno alle stazioni c’è poca gente, o arriva prima in altro modo.' },
};
/** The last proposal made in a city: who says yes gets the lines that were shown, and the work is done once. Asked again it is worked out again, unless nothing has happened since; it goes with the month, or when a line or a street of it has changed. */
const shown = new WeakMap();
function plans(ctx, i) {
  const { s, w, game } = ctx, most = i.count ?? 4, same = JSON.stringify([i.mode, most, s.year, s.month, w.size, w.ox, w.oy, (s.lines?.list || []).map(l => [l.id, l.still, l.fare, l.fleet, l.stops.map(q => [q.x, q.y])])]), now = JSON.stringify([s.day, s.population, w.buildings.size, game.undoStack?.at(-1)?.seq, game.undoStack?.length, game.sim.traffic?.tripNo, s.funding.transport, ctx.sim.eff.transport, incomeOf(s, 1000, 1)]), old = shown.get(game);
  if (old?.same === same && (i.dry_run ? old.now === now : old.P.lines.every(q => holds(w, { mode: i.mode, stops: q.stops, route: q.route })))) return old.P; const P = plan(game, i.mode, most); for (const q of P.lines) q.yearly = costOf(i.mode, q.fleet); shown.set(game, { same, now, P }); return P;
}
const people = n => `${fmt(round(n))} persone al giorno`;
/** What changes for the whole city, when it is worth saying. */
function outcome(p, mode, first, want) {
  const { today: a, then: b } = p, who = { bus: 'gli autobus', tram: 'i tram', metro: 'la metropolitana' }[mode], many = mode !== 'metro', cars = Math.round(a.cars - b.cars), time = r1(a.minutes - b.minutes), more = `${cars > 20 ? `Circa ${fmt(round(cars))} viaggi in auto in meno al giorno` : cars < -20 ? `Circa ${fmt(round(-cars))} viaggi in auto in più al giorno` : 'Il traffico resta com’è'}${Math.abs(time) >= 0.2 ? `, e il viaggio di chi lavora dura in media ${Math.abs(time) === 1 ? 'un minuto' : `${dec(Math.abs(time))} minuti`} in ${time > 0 ? 'meno' : 'più'}` : ''}.`;
  if (p.why === 'worse') return `Per ora non conviene: oggi ${who}, ${many ? 'liberi' : 'libera'} su tutta la rete, ${many ? 'portano' : 'porta'} ${people(a.riders)}, e con ${p.lines.length === 1 ? 'questa linea' : 'queste linee'} ${many ? 'ne porterebbero' : 'ne porterebbe'} ${fmt(round(b.riders))}. ${more} ${p.lines.length >= want && want < 12 ? 'Prova con più linee, o lascia' : 'Per ora lascia'} tutto com’è.`;
  return `${first && a.riders >= 20 ? `Oggi ${who}, ${many ? 'liberi' : 'libera'} su tutta la rete, ${many ? 'portano' : 'porta'} ${people(a.riders)}: con ${p.lines.length === 1 ? 'questa linea' : 'queste linee'} ${many ? 'sarebbero' : 'sarebbe'} circa ${fmt(round(b.riders))}. ` : ''}${more}`;
}
const tag = q => `${q.x},${q.y}`;
const WHAT = { stops: 'le fermate', name: 'il nome', color: 'il colore', loop: 'il giro', fleet: 'i mezzi', fare: 'il biglietto' };
const changes = (i, old) => { const l = Object.keys(WHAT).filter(k => i[k] !== undefined).map(k => (k === 'name' ? `si chiama «${i.name}»` : WHAT[k])); if (i.still !== undefined && !!i.still !== !!old?.still) l.push(i.still ? 'si ferma' : 'riparte'); return l.join(', ') || 'nessun cambiamento'; };
/** A remedy that has been tried, with what it would bring. */
const tip = (ctx, l, q) => ({ kind: q.kind, command: q.kind === 'delete' ? 'delete_line' : 'edit_line', input: { id: l.id, ...q.input }, ...(q.kind === 'delete' ? {} : { riders_expected: Math.round(q.riders), riders_low: q.low, riders_high: q.high, load: Math.round(q.load * 100) / 100 }), city_pays: Math.round(q.gap), instead_of: Math.round(q.was) });
/** The figures of a line that has just been changed: its means begin again, and the same people are spread over the vehicles it has now. */
function renewed(old, line) {
  const { why, ...f } = old.f || {}, a = old.fleet?.peak || 0, b = line.fleet?.peak || 0; if (f.load === undefined || daily(old) === 0 && !f.n) return old.f; return { ...f, mean: daily(old), n: 0, load: a && b ? Math.round(Math.min(10, f.load * a / b) * 100) / 100 : f.load, ...(why && why !== 'full' ? { why } : {}) };
}
const LINE = () => int('Numero della linea', 1, 1e6), STOPS = () => list(obj({ x: TILE_AT('Colonna'), y: TILE_AT('Riga'), name: NAME('Nome della fermata') }, ['x', 'y']), 'Fermate, nell\'ordine', MOST_STOPS, { minItems: 2 });
const DETAILS = () => ({ name: NAME('Nome della linea'), color: int('Colore, dalla tavolozza delle linee', 0, 31), loop: flag('Circolare: dall\'ultima fermata torna alla prima'), still: flag('Ferma: resta disegnata, non parte'), fleet: obj(Object.fromEntries([['peak', 'nelle ore di punta'], ['day', 'di giorno'], ['night', 'di notte']].map(([k, d]) => [k, int(`Mezzi ${d}`, 0, 60)]))), fare: real('Biglietto, in volte quello solito', 0, 4) });
export const LINES = [
  look('lines', 'Le linee', 'Linee di autobus, tram e metropolitana: passeggeri, affollamento, attesa, incasso e costo, fermata per fermata con id, e perché una linea resta vuota. Con id e advice prova dei rimedi e dice quanto valgono.', () => obj({ id: LINE(), advice: flag('Con id: prova che cosa la migliorerebbe', false) }), (ctx, i) => {
    const all = ctx.s.lines?.list || [], signs = signsOf(all), names = stopNames(ctx.w, all); if (i.id !== undefined) { const l = find(ctx, i.id); return { ...tell(ctx, l, signs.get(i.id), true, names), ...(i.advice ? { advice: advise(ctx.game, l).map(q => tip(ctx, l, q)) } : {}) }; }
    const T = ctx.s.transport; return { count: all.length, most: MOST_LINES, modes: Object.fromEntries(LINE_MODES.map(m => { const L = all.filter(l => l.mode === m); return [m, { lines: L.length, share_of_trips: r1((T.shares[m] || 0) * 100), serves: L.length ? 'solo le sue linee' : 'tutta la rete, come sempre' }]; })), lines: all.map(l => tell(ctx, l, signs.get(l.id), false, names)) };
  }),
  look('preview_line', 'Prova una linea', 'Dice se le fermate si possono unire, per dove passa, quanto dura il giro e quanto costa all\'anno, senza creare nulla.', () => obj({ mode: pick('Mezzo', LINE_MODES), stops: STOPS(), id: int('Se è una linea che c\'è già: il suo numero', 1, 1e6), ...DETAILS() }, ['mode', 'stops']), (ctx, i) => {
    const old = i.id === undefined ? null : find(ctx, i.id), d = make(ctx, i, old), first = free(ctx, d.line.mode), r = hope(ctx, d, old); return { ok: true, ...brief(ctx, d), ...r, note: 'I passeggeri sono una stima, su qualche centinaio di lavoratori che abitano vicino alle fermate: la media di sei mesi cade quasi sempre fra riders_low e riders_high, un mese da solo può scostarsi di più.', ...(first ? { warning: first } : {}), stops: d.line.stops.map(({ x, y }) => ({ x, y })), points: corners(ctx.w, d.route) };
  }, { example: { mode: 'bus', stops: [{ x: 10, y: 12 }, { x: 24, y: 12 }] } }),
  act('create_line', 'Nuova linea', 'Crea una linea su strade, binari o gallerie che ci sono già. Dalla prima linea di un mezzo, quel mezzo serve solo le sue linee.', () => obj({ mode: pick('Mezzo', LINE_MODES), stops: STOPS(), ...DETAILS() }, ['mode', 'stops']), (ctx, i) => {
    const d = make(ctx, i), first = free(ctx, i.mode); let id = 0; const q = d.line.stops[0]; ctx.live('lines', s => { join(s, d.line, ctx.s.day); id = d.line.id; }, { blank, cost: d.price, yearly: Math.round(d.yearly * paid(ctx)), text: `Nuova linea ${OF[i.mode]}: ${d.line.name}`, x: q.x, y: q.y });
    return { id, name: d.line.name, color: d.line.color, ...brief(ctx, d), stops: d.line.stops.map(p => ({ id: p.id, x: p.x, y: p.y })), ...(first ? { warning: first } : {}) };
  }, { price: (ctx, i) => { const d = make(ctx, i); return { cost: d.price, yearly: d.yearly * paid(ctx) }; }, say: (i, ctx) => `Creare ${i.name ? `la linea «${i.name}»` : 'una linea'} ${OF[i.mode]} con ${i.stops.length} fermate, da ${tag(i.stops[0])} a ${tag(i.stops.at(-1))}`, example: { mode: 'bus', stops: [{ x: 10, y: 12 }, { x: 24, y: 12 }], name: 'Linea del mare' } }),
  act('edit_line', 'Cambia una linea', 'Cambia fermate, nome, colore, mezzi, orario o biglietto di una linea.', () => obj({ id: LINE(), stops: STOPS(), ...DETAILS() }, ['id']), (ctx, i) => {
    const old = find(ctx, i.id), d = make(ctx, i, old), q = d.line.stops[0]; if (JSON.stringify(d.line) === JSON.stringify(old)) ctx.fail('refused', 'La linea è già così.', 'Guarda lines con il suo id.');
    if (['stops', 'loop', 'fleet', 'fare'].some(k => i[k] !== undefined)) d.line.f = renewed(old, d.line); ctx.live('lines', s => { s.list[s.list.findIndex(l => l.id === i.id)] = d.line; }, { cost: d.price, yearly: Math.round(d.more * paid(ctx)), text: `${old.name}: ${changes(i, old)}`, x: q.x, y: q.y }); return { id: i.id, name: d.line.name, ...brief(ctx, d), stops: d.line.stops.map(p => ({ id: p.id, x: p.x, y: p.y })) };
  }, { price: (ctx, i) => { const d = make(ctx, i, find(ctx, i.id)); return { cost: d.price, yearly: d.more * paid(ctx) }; }, say: (i, ctx) => { const l = ctx.s.lines?.list.find(q => q.id === i.id); return `Cambiare ${l ? `«${l.name}»` : `la linea ${i.id}`}: ${changes(i, l)}`; }, example: { id: 1, fleet: { peak: 6, day: 4, night: 1 } } }),
  act('delete_line', 'Togli una linea', 'Toglie una linea. Tolta l\'ultima di un mezzo, quel mezzo torna a servire tutta la rete.', () => obj({ id: LINE() }, ['id']), (ctx, i) => {
    const l = find(ctx, i.id), last = ctx.s.lines.list.filter(q => q.mode === l.mode).length === 1; ctx.live('lines', s => { s.list.splice(s.list.findIndex(q => q.id === i.id), 1); }, { yearly: 0, text: `Tolta: ${l.name}`, x: l.stops[0]?.x, y: l.stops[0]?.y });
    return { id: i.id, name: l.name, ...(last ? { note: `Era l’ultima linea ${OF[l.mode]}: ${l.mode === 'bus' ? 'gli autobus tornano' : l.mode === 'tram' ? 'i tram tornano' : 'la metropolitana torna'} a servire tutta la rete.` } : {}) };
  }, { say: (i, ctx) => { const l = ctx.s.lines?.list.find(q => q.id === i.id); return `Togliere ${l ? `«${l.name}»` : `la linea ${i.id}`}`; }, example: { id: 1 } }),
  act('suggest_lines', 'Fammi le linee', 'Disegna le linee che servono, dai tragitti di chi lavora. dry_run le descrive soltanto; quelle che ci sono già non si toccano.', () => obj({ mode: pick('Mezzo', LINE_MODES), count: int('Quante al massimo', 1, 12, 4), dry_run: flag('Solo descriverle', false) }, ['mode']), (ctx, i) => {
    if ((ctx.s.lines?.list.length || 0) >= MOST_LINES) ctx.fail('limit', `Ci sono già ${MOST_LINES} linee: sono il massimo.`, 'Togline una che porta poca gente con delete_line.'); const P = plans(ctx, i), L = P.lines, first = free(ctx, i.mode), want = i.count ?? 4; if (!L.length) ctx.fail('refused', WHY[P.why === 'no_way' ? 'no_way' : 'no_flow'][i.mode], 'Fai crescere i quartieri lungo una via, o costruisci strade e binari fra case e lavoro, poi riprova.');
    const cost = Math.round(L.reduce((s, q) => s + q.yearly, 0) / 2), yearly = Math.round(L.reduce((s, q) => s + q.yearly, 0) * paid(ctx)), names = [], ids = [], shadow = [...(ctx.s.lines?.list || [])];
    const made = L.map(q => { const l = { id: 0, mode: i.mode, name: freshName(shadow), color: freshColor(shadow), stops: q.stops.map((p, k) => ({ ...p, id: k + 1 })), route: q.route.slice(), fleet: { ...q.fleet } }; shadow.push(l); names.push(l.name); return l; });
    if (!i.dry_run) ctx.live('lines', s => { for (const l of made) { join(s, l, ctx.s.day); ids.push(l.id); } }, { blank, cost, yearly, text: `${count(L.length, 'linea', 'linee')} ${OF[i.mode]} dai tragitti di chi lavora`, x: L[0].stops[0].x, y: L[0].stops[0].y });
    const income = q => Math.round(incomeOf(ctx.s, q.riders, 1));
    return { count: L.length, created: !i.dry_run, cost, yearly_cost: yearly, yearly_income: L.reduce((s, q) => s + income(q), 0), ...(first ? { warning: first } : {}), advised: P.why !== 'worse', outcome: outcome(P, i.mode, !!first, want), ...(L.length < want ? { fewer: `Ne propongo ${L.length} e non ${want}: non ne trovo altre che avrebbero abbastanza gente.` } : {}),
      lines: L.map((q, k) => ({ ...(ids[k] ? { id: ids[k] } : {}), name: names[k], riders_expected: q.riders, riders_low: q.low, riders_high: q.high, cars_left_home: q.cars, load: Math.round(q.load * 100) / 100, wait_minutes: r1(q.wait), length: q.route.length - 1, fleet: q.fleet, yearly_cost: Math.round(q.yearly * paid(ctx)), yearly_income: income(q), stops: q.stops.map(({ x, y }) => ({ x, y })) })) };
  }, { price: (ctx, i) => { const y = plans(ctx, i).lines.reduce((s, q) => s + q.yearly, 0); return { cost: y / 2, yearly: y * paid(ctx) }; }, say: i => `Disegnare fino a ${count(i.count ?? 4, 'linea', 'linee')} ${OF[i.mode]} dai tragitti di chi lavora`, peek: i => i.dry_run, example: { mode: 'bus', count: 3 } }),
];

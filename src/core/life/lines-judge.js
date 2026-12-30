// What is said of a line, to whoever asks: the window, the inspection, the commands, the council. One judgement for all, from the means of the last months: how many ride it against how many it has room for, what it costs
// against what its tickets bring, how many cars it leaves at home. It never says that all is well of a line that travels empty (docs/VITA.md, 5.7).
import { florins, fmt } from '../sim/util.js';
import { REASONS } from './lines-look.js';
import { costOf } from './lines-ways.js';
import { daily, depotOf, enough, incomeOf, levelOf, placesOf, roomOf, runs, timesOf } from './lines.js';

const people = n => (Math.round(n) === 1 ? '1 persona' : `${fmt(n)} persone`), part = v => (v < 0.01 ? 'quasi niente' : `il ${Math.round(v * 100)}%`);
/** To the nearest number that is true: the model does not know whether they are 412 or 409. */
export const about = v => { const s = v < 20 ? 1 : v < 200 ? 5 : v < 1000 ? 10 : 50; return Math.round(v / s) * s; };
/** «300–600», or «meno di 50». */
export const span = (low, high, to = '–') => (low < 1 ? `meno di ${fmt(high)}` : `${fmt(low)}${to}${fmt(high)}`);
/** The figures of a line on an ordinary day: riders, places, load, cars, and in a year income, cost and what the city adds. purse: without it (a visitor) no money is told. */
export function figures(s, w, l, route, purse = true) {
  const f = l.f || {}, t = timesOf(l, route), goes = !!route && runs(l), room = goes ? roomOf(l, t.turn, depotOf(w, l)) : 0, riders = goes ? daily(l) : 0, o = { riders, places: placesOf(room), room, load: goes ? f.load || 0 : 0, cars: goes ? f.cars ?? 0 : 0, turn: t.turn, wait: t.wait, months: f.n || 0 };
  if (purse) { o.income = incomeOf(s, riders, l.fare ?? 1); o.cost = route && !l.still ? costOf(l.mode, l.fleet) * (s.funding?.transport ?? 100) / 100 : 0; o.gap = o.cost - o.income; } return o;
}
/** What is said while a line is young, or undefined: it starts with about four fifths of the people expected and grows slowly (docs/VITA.md, 5.10), and its mean is made of six months. A line that is changed later does not become young again. */
export const youth = l => { const n = l.f?.n || 0; return l.f?.grown || n >= 6 ? undefined : `${n > 0 ? `Ha ${n === 1 ? 'un mese' : `${n} mesi`}: una` : 'Una'} linea nuova parte piano, di solito con circa quattro quinti della gente prevista, e cresce con il tempo. Giudicala dopo sei mesi.`; };
/** No line measured grew more than this after its first month: who would be nearly empty even so is not told to wait. */
const GROWS = 3;
/** { code, tone, text, cure?, money?, use?, young? }. code: broken still idle new changed full empty thin good; why: the reason, when it is empty or thin. */
export function judge(s, w, l, route, purse = true) {
  if (!route) return { code: 'broken', why: 'broken', tone: 'bad', text: `${REASONS.broken[0]}: i mezzi non partono`, cure: REASONS.broken[1] }; if (l.still) return { code: 'still', tone: 'off', text: 'Ferma: i mezzi sono in rimessa' };
  if (!(l.fleet?.peak > 0)) return { code: 'idle', tone: 'warn', text: 'Nelle ore di punta non ha mezzi', cure: 'Quasi tutti viaggiano fra le 7 e le 9: dalle almeno un mezzo a quell’ora.' };
  if (!l.f || l.f.mean === undefined && (l.f.load === undefined || l.f.n === 0)) return { code: 'new', tone: 'new', text: 'Appena nata: i primi conti alla fine del mese', young: youth(l) };
  if (l.f.n === 0) return { code: 'changed', tone: 'new', text: 'Cambiata da poco: i conti nuovi alla fine del mese' };
  const q = figures(s, w, l, route, purse), code = levelOf(l, { ...l.f, mean: q.riders }, q.room), why = code === 'full' ? 'full' : code === 'good' ? undefined : REASONS[l.f.why] && !['full', 'broken'].includes(l.f.why) ? l.f.why : 'faster_by_car', R = REASONS[why], few = `${people(about(q.riders))} al giorno, e ce ne starebbero ${fmt(about(q.places))}`, hopeless = code === 'empty' && levelOf(l, { ...l.f, mean: q.riders * GROWS, load: q.load * GROWS }, q.room) === 'empty', young = hopeless ? undefined : youth(l), out = { code, ...(why ? { why } : {}), ...(young ? { young } : {}) };
  if (code === 'full') { const n = Math.min(60, Math.max(l.fleet.peak + 1, Math.ceil(l.fleet.peak * q.load / 0.8))); Object.assign(out, { tone: 'bad', text: R[0], cure: l.fleet.peak >= 60 ? 'Ha già tutti i mezzi che può avere: disegna una seconda linea accanto, o alza il biglietto.' : `Nelle ore di punta ne servono almeno ${n} invece di ${l.fleet.peak}, o una seconda linea accanto.` }); }
  else if (code === 'good') Object.assign(out, { tone: 'good', text: q.load > 0.8 ? 'Va bene, quasi piena' : q.load < 0.3 ? 'Va bene: porta la gente che basta, e c’è posto per altra' : 'Va bene' });
  else Object.assign(out, { tone: code === 'empty' ? 'bad' : 'warn', text: `${code === 'empty' ? 'Quasi vuota' : 'Mezza vuota'}: ${few}`, reason: R[0], cure: why === 'too_many' ? `Ne bastano ${enough(l, q.turn, q.load)} nelle ore di punta invece di ${l.fleet.peak}: togline.` : R[1] });
  if (q.cars >= 20) out.use = `Ogni giorno circa ${people(about(q.cars))} lasciano l’auto a casa per prenderla.`;
  if (!purse) return out; const gap = Math.round(q.gap), got = q.cost > 0 ? q.income / q.cost : 0;
  out.money = q.cost <= 0 ? '' : gap <= 0 ? `Si paga da sola: i biglietti rendono ${florins(q.income)} l’anno e i mezzi ne costano ${fmt(q.cost)}.` : `I biglietti coprono ${part(got)} della spesa: la città ci mette ${florins(gap)} l’anno. ${young && code !== 'good' && code !== 'full' ? 'Ma è presto per dire se ne vale la pena.' : code === 'empty' ? 'Per così poca gente non ne vale la pena: cambiala, o toglila.' : code === 'thin' ? 'È cara per la gente che porta.' : 'È normale: di rado una linea si paga da sola, e in cambio toglie traffico dalle strade.'}`;
  return out;
}

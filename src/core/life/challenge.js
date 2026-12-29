// B - Sfida del mese (docs/VITA.md, 6). What the month asks is in challenge-month.js; here are its rules, the score, the end, and the code to take away. The city keeps it in state.challenge.
import { clamp, clamp01, fmt } from '../sim/util.js';
import { METRICS, goalLabel } from '../scenarios.js';
import { clean } from './shape.js';
import { SHAPES } from './shapes.js';
import { RESIDENT } from './challenge-people.js';
import { VERSION, challengeOf, setupChallenge, wayOf } from './challenge-month.js';

export { VERSION, challengeOf, setupChallenge };
export const ready = false;
export const commands = { challenge: { dept: 'all' } };
/** How it is counted (6.3). Calibrated with scripts/challenge_months.mjs. */
export const RULES = { way: 1000, year: 40, approval: 120, solvency: 90, services: 90, hold: 6, mean: 12 };
/** The slot of a new challenge city. now: the figure of the goal on the first day. */
export function begun(def, { late = false, attempt = 1, now } = {}) { return { month: def.month, version: def.version, problem: def.problem, goal: { ...def.goal }, term: def.term, attempt, ...(late ? { late: true } : {}), score: 0, marks: { from: def.from, need: def.need, ...(Number.isFinite(now) ? { now } : {}), n: 0, held: 0, approval: 0, solvency: 0, services: 0 } }; }
/** Has the clock of this challenge started? From then on no older version and no second try of the same city. */
export const running = state => !!state.challenge && state.totalDays > 0;
/** A clean town where nobody lives is no goal: below the people it needs, the way counts in proportion. */
const still = (state, c) => (c.marks?.need ? clamp01(state.population / c.marks.need) : 1);
const reached = (g, v) => (g.op === '>=' ? v >= g.value : v <= g.value);

/** What the score is made of today: { way, time, approval, solvency, services, score }, in whole points. won: the way is whole and what is left of the term counts. */
export function parts(c, { won = false, day = 0 } = {}) {
  const m = c.marks || {}, n = Math.max(1, m.n || 0); let mean = 0; for (let k = 0; k < RULES.mean; k++) mean += m[`w${k}`] || 0; const p = { way: Math.round(RULES.way * (won ? 1 : mean / RULES.mean)), time: won ? Math.round(Math.max(0, c.term - day) / 360 * RULES.year) : 0, approval: Math.round(RULES.approval * (m.approval || 0) / n), solvency: Math.round(RULES.solvency * (m.solvency || 0) / n), services: Math.round(RULES.services * (m.services || 0) / n) }; return { ...p, score: p.way + p.time + p.approval + p.solvency + p.services };
}
/** The figure of the goal now. */
export const valueOf = (game, c) => METRICS[c.goal.metric]?.get(game) ?? 0;
export const goalText = c => { const need = c.marks?.need ?? c.need; return (METRICS[c.goal.metric] ? goalLabel(c.goal) : 'Obiettivo di una versione passata') + (need ? `, con ${fmt(need)} abitanti o più` : ''); };

// ---- hooks (1.7)
/** A save says which month it is; what that month asks is not taken from the save, while the version is that of this game. */
export function check(slot) {
  if (slot.version !== VERSION) return slot; const def = challengeOf(slot.month); if (!def) return undefined; const m = slot.marks ??= {}; Object.assign(slot, { problem: def.problem, goal: { ...def.goal }, term: def.term, attempt: slot.attempt ?? 1, score: Math.max(0, slot.score || 0) }); Object.assign(m, { from: def.from, need: def.need, n: Math.max(0, Math.round(m.n || 0)), held: Math.max(0, Math.round(m.held || 0)) });
  for (const k of ['approval', 'solvency', 'services']) m[k] = clamp(m[k] || 0, 0, m.n); for (let k = 0; k < RULES.mean; k++) if (`w${k}` in m) m[`w${k}`] = clamp01(m[`w${k}`]); return slot;
}
const NO = { trigger_disaster: 'In una sfida i guai arrivano da soli: provocarli non si può.', land: 'In una sfida la terra è quella del mese, uguale per tutti.', set_politics: 'In una sfida non si vota.' };
export function barred(game, command, input) {
  const c = game.state.challenge; if (!c) return null; if (Object.hasOwn(NO, command)) return NO[command]; if (/^region_/.test(command)) return 'In una sfida si gioca da soli: niente golfo.';
  return command === 'set_option' && (input?.option ?? input?.key ?? input?.name) === 'disasters' ? 'In una sfida i disastri restano accesi per tutti.' : null;
}
/** After the poll of the month: figures of the score, and the end. */
export function* verdict(sim) { const { state, world } = sim; if (state.challenge.done) return; yield* monthOf(sim); const v = clean(state.challenge, SHAPES.challenge, world), good = v && check(v); if (good) state.challenge = good; else delete state.challenge; /* what is saved is what would be read back */ }
function* monthOf(sim) {
  const { game, state } = sim, c = state.challenge; const m = c.marks ??= {}; for (const q of ['n', 'held', 'approval', 'solvency', 'services']) m[q] ??= 0; const k = (m.n || 0) % RULES.mean, value = valueOf(game, c), here = still(state, c), def = { from: m.from, goal: c.goal }; yield; m.now = Math.round(value * 100) / 100; /* a page does not have every field of the city: it reads the figure here */
  m[`w${k}`] = Math.round(wayOf(value, def) * here * 1e4) / 1e4; m.n++; m.held = reached(c.goal, value) && here >= 1 ? (m.held || 0) + 1 : 0;
  let owed = 0; for (const l of state.loans || []) owed += l.remaining || 0; const year = Math.max(500, sim.lastIncome || 0); // no reward above a year of income
  m.approval += clamp01((state.approval - 35) / 45); m.solvency += clamp01((state.funds - owed) / year); m.services += yield* served(sim); for (const q of ['approval', 'solvency', 'services']) m[q] = Math.round(m[q] * 1e4) / 1e4;
  const won = !state.over && m.held >= RULES.hold, day = state.totalDays, end = won || state.over || day >= c.term; c.score = parts(c, { won, day }).score; if (!end) return; c.done = { day, score: c.score, won };
  game.news(won ? { headline: 'La sfida è vinta', body: `${goalText(c)}: fatto, con ${left(c.term - day)} d’anticipo. Il punteggio è ${fmt(c.score)}. Da qui in poi la città è tua: giocala quanto vuoi.`, tone: 'good', type: 'challenge' } : { headline: state.over ? 'La sfida finisce qui' : 'Il tempo della sfida è finito', body: `${goalText(c)}: siamo arrivati a ${fmt(value)}. Il punteggio è ${fmt(c.score)}.${state.over ? '' : ' La città resta tua, se vuoi continuare.'}`, tone: 'info', type: 'challenge' });
  game.emit('life', { of: 'challenge' });
}
/** How much of the town lives within reach of doctors, school, police and fire: the mean of the four, 0..1. */
function* served(sim) {
  const { world: w, state } = sim, n = w.size; let all = 0, sum = 0, seen = 0; if (state.population <= 0) return 0; for (const b of w.buildings.values()) { if (++seen % 500 === 0) yield; if (!(b.people > 0) || !RESIDENT(b)) continue; const i = b.y * n + b.x; all += b.people; sum += b.people * ((w.health[i] > 60) + (w.education[i] > 60) + (w.police[i] > 60) + (w.fire[i] > 60)) / 4; } return all ? sum / all : 0;
}
/** «3 anni e 2 mesi». */
export function left(days) { const m = Math.max(0, Math.floor(days / 30)), y = Math.floor(m / 12), r = m % 12, a = y && `${y} ${y === 1 ? 'anno' : 'anni'}`, b = r && `${r} ${r === 1 ? 'mese' : 'mesi'}`; return [a, b].filter(Boolean).join(' e ') || 'pochi giorni'; }

// ---- the code to take away (6.4)
const crc = t => { let c = ~0; for (let i = 0; i < t.length; i++) { c ^= t.charCodeAt(i); for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xEDB88320 : c >>> 1; } return ((~c) >>> 0).toString(16).padStart(8, '0').toUpperCase(); };
const WHO = { people: 'P', programs: 'M', mixed: 'I' }, OHW = { P: 'people', M: 'programs', I: 'mixed' }, whole = (v, max) => Number.isInteger(v) && v >= 0 && v <= max;
const pack = t => [...new TextEncoder().encode(t)].map(b => b.toString(16).padStart(2, '0')).join('').toUpperCase(), unpack = h => { try { return new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(h.match(/../g) || [], q => parseInt(q, 16))); } catch { return null; } };
/** result: { month, version, score, won, days, who, model?, attempt, late? } -> 'PG1-…', or null for a result that is not one. No name and no address goes in it. */
export function codeOf(result) {
  const { month, version, score, won, days, who, model, attempt = 1, late } = result || {}; if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month) || !whole(version, 9999) || !whole(score, 99999) || !whole(days, 99999) || !Object.hasOwn(WHO, who) || !whole(attempt, 999999)) return null;
  const t = `PG1-${month.replace('-', '')}-${version}-${score}-${won ? 'V' : 'N'}${late ? 'T' : ''}-${days}-${WHO[who]}-${attempt}-${model ? pack(String(model).slice(0, 40)) : '0'}`; return `${t}-${crc(t)}`;
}
/** Finds the code in what has been pasted and gives the result back; null for anything else. The check is against mistakes, not against liars. */
export function readCode(text) {
  if (typeof text !== 'string') return null; const m = /PG1-(\d{4})(0[1-9]|1[0-2])-(\d{1,4})-(\d{1,5})-([VN])(T?)-(\d{1,5})-([PMI])-(\d{1,6})-(0|(?:[0-9A-F]{2}){1,160})-([0-9A-F]{8})(?![0-9A-F])/.exec(text.slice(0, 400).toUpperCase()); if (!m) return null; const t = m[0].slice(0, -9); if (crc(t) !== m[11]) return null;
  const model = m[10] === '0' ? undefined : unpack(m[10])?.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u2069\ufeff]/g, '').slice(0, 40); return { month: `${m[1]}-${m[2]}`, version: +m[3], score: +m[4], won: m[5] === 'V', days: +m[7], who: OHW[m[8]], attempt: +m[9], ...(m[6] ? { late: true } : {}), ...(model ? { model } : {}) };
}
const MONTHS = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];
export const monthName = month => `${MONTHS[+month.slice(5) - 1]} ${month.slice(0, 4)}`;
export const PLAYED = { people: 'giocata da persone', programs: 'giocata da un programma', mixed: 'giocata da persone e programmi insieme' };
/** A few words to paste in a chat, with the code at the end. At most 400 characters. */
export function shareText(result) {
  const def = challengeOf(result.month), code = codeOf(result); if (!code) return null; const t = `Poggiomare, sfida di ${monthName(result.month)}${def ? `: «${def.title}»` : ''}. ${result.won ? `Vinta in ${left(result.days)}` : 'Non vinta'}, ${fmt(result.score)} punti, ${PLAYED[result.who]}${result.model ? ` (dichiarato: ${String(result.model).slice(0, 40)})` : ''}, tentativo ${result.attempt || 1}${result.late ? ', fuori dal mese' : ''}.`; return `${t.slice(0, 399 - code.length)}\n${code}`;
}
/** What everybody has to know before starting, in one place for the page, the window and the API. */
export const RULES_TEXT = [
  'La terra, il paese e l’obiettivo sono uguali per tutti: li decide il mese, non il server.',
  'L’obiettivo va tenuto per sei mesi di fila. Allora la sfida è vinta e il punteggio si ferma.',
  'Punti: fino a 1.000 per la strada fatta verso l’obiettivo, contata come media degli ultimi dodici mesi; 40 per ogni anno d’anticipo, se vinci; fino a 300 per come hai governato in tutto il periodo, fra gradimento (120), conti (90) e servizi (90).',
  'Nei conti pesano i debiti, e oltre un anno di entrate la cassa non dà altri punti: un prestito all’ultimo mese non serve.',
  'Quando l’obiettivo chiede anche un numero di abitanti, sotto quel numero vale solo in proporzione: una città svuotata ha l’aria pulita, ma non vince.',
  'Non si torna a una versione vecchia, non si entra nel golfo, non si provocano né si spengono i disastri, non si vota. «Annulla» funziona come sempre.',
];

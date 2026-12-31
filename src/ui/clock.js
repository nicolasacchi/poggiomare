// Pure: the words of the calendar. Who has stopped it, and what the city does when nobody is there.
import { fmt } from './dom.js';
/** Pure: how fast the days go now. clock: what the server says; its `running` is the true speed, also when the city goes by itself while the mayor had left it still. speed: the one the mayor chose. */
export const paceOf = (clock, speed) => (!clock || clock.running === undefined ? speed || 0 : clock.running ? speed || Number(clock.running) : 0);
export const LINES = { expired: 'Il tuo accesso è scaduto.', outdated: 'Il gioco è stato aggiornato.', crowded: 'Hai questa città aperta in troppe schede: qui la linea è chiusa.', gone: 'La città non c’è più, o non è più aperta per te.', closed: 'La linea è chiusa.' };
export const UNITS = { giorni: 1, mesi: 30, anni: 360 }, MOST = 72000, SPEEDS = ['ferma', 'lenta', 'normale', 'veloce'];
/** Days as people would say them: 720 → '2 anni', 90 → '3 mesi', 45 → '45 giorni'. */
export function spell(days) { const [n, one, many] = days >= 360 && days % 360 === 0 ? [days / 360, 'anno', 'anni'] : days >= 30 && days % 30 === 0 ? [days / 30, 'mese', 'mesi'] : [days, 'giorno', 'giorni']; return `${fmt(n)} ${n === 1 ? one : many}`; }
/** The same in round figures, for a long time that has gone by: 12215 → '33 anni e 11 mesi'. */
export function about(days) { const y = Math.floor(days / 360), m = Math.floor(days % 360 / 30); return y ? spell(y * 360) + (m ? ` e ${spell(m * 30)}` : '') : m ? spell(m * 30) : spell(days); }
/** Days as a number and a unit, for the two fields of the choice. */
export const split = days => (days >= 360 && days % 360 === 0 ? [days / 360, 'anni'] : days >= 30 && days % 30 === 0 ? [days / 30, 'mesi'] : [Math.max(1, days || 1), 'giorni']);
/** Days from the two fields, or null when they make no sense. */
export function daysOf(n, unit) { const v = Number(n) * UNITS[unit]; return Number.isInteger(v) && v > 0 && v <= MOST ? v : null; }
/** What happens when everybody leaves, in one line. */
export function aloneText(a) {
  if (!a || a.mode === 'pausa') return 'Quando non c’è nessuno la città resta in pausa.'; const how = `a velocità ${SPEEDS[a.speed] || SPEEDS[1]}${a.brake === false ? '' : ', e si ferma se succede qualcosa di serio'}`;
  return a.mode === 'termine' ? `Quando non c’è nessuno va avanti per ${spell(a.days)}, ${how}.` : `Quando non c’è nessuno va avanti finché non la fermi, ${how}.`;
}
/** What stops the clock now, when it is not the speed: { text, act } or null. Own pauses need no words: the button says it. */
export function pauseNote(clock, you, app) {
  if (!clock || clock.running) return null; const others = (clock.pauses || []).filter(p => p.id !== you?.id), mine = (clock.pauses || []).length > others.length;
  if (others.length) return { text: `In pausa: ${others[0].name}${others.length > 1 ? ` e altri ${others.length - 1}` : ''}`, act: you?.mayor ? ['Riprendi', () => app.setSpeed(app.lastSpeed || 1)] : null };
  if (clock.why && ['disco', 'chiusura'].includes(clock.why)) return { text: clock.why === 'disco' ? 'Il server non riesce a salvare: calendario fermo' : 'Il server si riavvia', act: null };
  return !mine && !clock.speed && !you?.mayor ? { text: 'Il sindaco ha fermato il calendario', act: null } : null;
}
/** The city while nobody was there: rows for the summary. b: people.back. */
export function backLines(b) {
  const out = [], sign = v => (v > 0 ? '+' : v < 0 ? '−' : ''); out.push(['Tempo passato', b.days ? about(b.days) : 'nessun giorno']); if (b.population) out.push(['Abitanti', `${sign(b.population)}${fmt(Math.abs(b.population))}`, b.population > 0 ? 'good' : 'bad']); if (b.funds) out.push(['Cassa', `${sign(b.funds)}ƒ\u00a0${fmt(Math.abs(b.funds))}`, b.funds > 0 ? 'good' : 'bad']); return out;
}

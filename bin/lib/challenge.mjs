// The challenge of the month in a terminal.
import { left } from '../../src/core/life/challenge.js';
const nf = n => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.'), WHO = { people: 'persone', programs: 'programmi', mixed: 'insieme' }, plain = t => String(t ?? '').replace(/[\u0000-\u001f\u007f-\u009f]/g, '');
/** r: answer of GET /api/challenge; city: data of the command challenge, when the city can be asked. */
export function challengeText(r, city) {
  const c = r.challenge, l = [`Sfida di ${c.name}: «${c.title}»`, c.problem, `Obiettivo: ${c.goal}. Tempo: ${c.years} anni, dal ${c.year}.`, '']; if (city?.playing) l.push(`Questa città gioca la sfida di ${city.month}, tentativo ${city.attempt}${city.late ? ', fuori dal mese' : ''}.`, city.done ? `Finita: ${city.done.won ? 'vinta' : 'non vinta'}, ${nf(city.done.score)} punti.` : `Adesso: ${city.goal.shown}, tenuto da ${city.months_held === 1 ? 'un mese' : `${city.months_held} mesi`} su ${city.months_to_hold}. Restano ${city.left}. Punteggio di oggi: ${nf(city.score)}.`, '');
  const row = q => `  ${nf(q.score).padStart(6)}  ${q.won ? 'vinta' : 'no   '}  ${left(q.days).padEnd(17)} ${WHO[q.who].padEnd(10)} t.${String(q.attempt).padEnd(3)} ${plain(q.said?.text)}${q.said?.models ? ` (dichiarato: ${plain(q.said.models.join(', '))})` : ''}`, now = r.list.filter(q => !q.late), late = r.list.filter(q => q.late); if (!r.list.length) l.push('Nessun risultato su questo server.'); if (now.length) l.push('Risultati del mese', ...now.map(row)); if (late.length) l.push('Giocate dopo', ...late.map(row)); return l.join('\n');
}

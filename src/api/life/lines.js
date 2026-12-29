// C - Linee (docs/VITA.md, 5).
import { obj, int, real, pick, flag, list } from '../schema.js';
import { look, act, NAME, TILE_AT } from './common.js';
import { LINE_MODES, MOST_STOPS } from '../../core/life/shapes.js';

const LINE = () => int('Numero della linea', 1, 1e6), STOPS = () => list(obj({ x: TILE_AT('Colonna'), y: TILE_AT('Riga'), name: NAME('Nome della fermata') }, ['x', 'y']), 'Fermate, nell\'ordine', MOST_STOPS, { minItems: 2 });
const DETAILS = () => ({ name: NAME('Nome della linea'), color: int('Colore, dalla tavolozza delle linee', 0, 31), loop: flag('Circolare: dall\'ultima fermata torna alla prima'), still: flag('Ferma: resta disegnata, non parte'), fleet: obj(Object.fromEntries([['peak', 'nelle ore di punta'], ['day', 'di giorno'], ['night', 'di notte']].map(([k, d]) => [k, int(`Mezzi ${d}`, 0, 60)]))), fare: real('Biglietto, in volte quello solito', 0, 4) });
export const LINES = [
  look('lines', 'Le linee', 'Linee di autobus, tram e metropolitana: passeggeri, affollamento, attesa, incasso e costo, fermata per fermata con id, e perché una linea resta vuota.', () => obj({ id: LINE() }), null),
  look('preview_line', 'Prova una linea', 'Dice se le fermate si possono unire, per dove passa, quanto dura il giro e quanto costa all\'anno, senza creare nulla.', () => obj({ mode: pick('Mezzo', LINE_MODES), stops: STOPS(), ...DETAILS() }, ['mode', 'stops']), null, { example: { mode: 'bus', stops: [{ x: 10, y: 12 }, { x: 24, y: 12 }] } }),
  act('create_line', 'Nuova linea', 'Crea una linea su strade, binari o gallerie che ci sono già. Dalla prima linea di un mezzo, quel mezzo serve solo le sue linee.', () => obj({ mode: pick('Mezzo', LINE_MODES), stops: STOPS(), ...DETAILS() }, ['mode', 'stops']), null, { example: { mode: 'bus', stops: [{ x: 10, y: 12 }, { x: 24, y: 12 }], name: 'Linea del mare' } }),
  act('edit_line', 'Cambia una linea', 'Cambia fermate, nome, colore, mezzi, orario o biglietto di una linea.', () => obj({ id: LINE(), stops: STOPS(), ...DETAILS() }, ['id']), null, { example: { id: 1, fleet: { peak: 6, day: 4, night: 1 } } }),
  act('delete_line', 'Togli una linea', 'Toglie una linea. Tolta l\'ultima di un mezzo, quel mezzo torna a servire tutta la rete.', () => obj({ id: LINE() }, ['id']), null, { example: { id: 1 } }),
  act('suggest_lines', 'Fammi le linee', 'Disegna le linee che servono, dai tragitti di chi lavora. dry_run le descrive soltanto; quelle che ci sono già non si toccano.', () => obj({ mode: pick('Mezzo', LINE_MODES), count: int('Quante al massimo', 1, 12, 4), dry_run: flag('Solo descriverle', false) }, ['mode']), null, { peek: i => i.dry_run, example: { mode: 'bus', dry_run: true } }),
];

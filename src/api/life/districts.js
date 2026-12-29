// A - Quartieri (docs/VITA.md, 2).
import { obj, int, pick, flag, list } from '../schema.js';
import { look, act, ground, DISTRICT, NAME } from './common.js';
import { RULE_DEPT } from '../../core/life/districts.js';

const COLOR = () => int('Colore, dalla tavolozza dei quartieri', 0, 31);
export const DISTRICTS = [
  look('districts', 'I quartieri', 'I quartieri della città: numero, nome, regole in vigore e conti (abitanti, lavoro, valore, umore, traffico, entrate e spese). Con id uno solo, con i motivi del suo umore.', () => obj({ id: DISTRICT('Numero del quartiere') }), null),
  act('create_district', 'Nuovo quartiere', 'Crea un quartiere, vuoto o già disegnato sulle caselle indicate. Le caselle di un altro quartiere passano a questo.', () => obj({ name: NAME('Nome'), color: COLOR(), ...ground() }, ['name']), null, { example: { name: 'Porto Vecchio', x0: 10, y0: 10, x1: 30, y1: 24 } }),
  act('edit_district', 'Nome e colore di un quartiere', 'Cambia nome o colore di un quartiere.', () => obj({ district: DISTRICT('Numero del quartiere'), name: NAME('Nome nuovo'), color: COLOR() }, ['district']), null, { example: { district: 1, name: 'La Marina' } }),
  act('paint_district', 'Disegna un quartiere', 'Aggiunge caselle a un quartiere, con un rettangolo o a mano libera. erase le toglie: restano senza quartiere.', () => obj({ district: DISTRICT('Numero del quartiere'), ...ground(), erase: flag('true per togliere le caselle', false) }, ['district']), null, { example: { district: 1, x0: 10, y0: 10, x1: 20, y1: 14 } }),
  act('merge_districts', 'Unisci due quartieri', 'Le caselle di from passano a into, che tiene nome e regole; from sparisce.', () => obj({ from: DISTRICT('Quartiere che sparisce'), into: DISTRICT('Quartiere che resta') }, ['from', 'into']), null, { example: { from: 2, into: 1 } }),
  act('delete_district', 'Togli un quartiere', 'Toglie un quartiere e le sue regole. Non demolisce nulla.', () => obj({ district: DISTRICT('Numero del quartiere') }, ['district']), null, { example: { district: 2 } }),
  act('suggest_districts', 'Proponi i quartieri', 'Divide la città in quartieri secondo strade, acque e centri. dry_run li descrive soltanto; quelli che ci sono già non si toccano.', () => obj({ count: int('Quanti, circa', 2, 32, 6), dry_run: flag('Solo descriverli', false) }), null, { peek: i => i.dry_run, example: { count: 6, dry_run: true } }),
  act('set_district_rule', 'Una regola per un quartiere', 'Cambia una regola in un quartiere. value null la toglie: vale di nuovo quella della città. tax_r, tax_c e tax_i sono punti in più o in meno; height è l\'altezza massima (1-5); calm limita il traffico di passaggio; rentals è la quota massima di case ai turisti; historic protegge gli edifici.', () => obj({ district: DISTRICT('Numero del quartiere'), rule: pick('Regola', Object.keys(RULE_DEPT)), value: { type: ['integer', 'boolean', 'string', 'null'], description: 'Valore, o null per togliere la regola', maxLength: 24 } }, ['district', 'rule', 'value']), null, { example: { district: 1, rule: 'height', value: 3 } }),
];

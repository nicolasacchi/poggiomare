// The commands a program finds here, with their schemas: those of the game that make sense in a city on a server, those of the table (gate.mjs), and what may be written beside the fields.
import { CityApi } from '../src/api/index.js';
import { publicSchema, int, str, flag, TILE } from '../src/api/schema.js';
import { offered, TABLE } from './gate.mjs';

/** Written beside the fields of a command that acts, never among them. */
const BESIDE = { why: str('Perché lo fai, in una frase: le persone la leggono nel registro. Obbligatorio per una chiave in «agisce»', { maxLength: 240 }), propose: flag('true: chiedilo a chi decide, invece di essere rifiutato quando riguarda un altro settore') };
const AREA = Object.fromEntries(Object.entries({ x0: 'Colonna più a ovest', y0: 'Riga più a nord', x1: 'Colonna più a est', y1: 'Riga più a sud' }).map(([k, d]) => [k, int(d, ...TILE)]));
const withMore = c => ({ ...c, input: { ...c.input, properties: { ...c.input.properties, ...(c.name === 'problems' ? AREA : {}), ...(c.kind === 'write' ? BESIDE : {}) } }, ...(c.name === 'problems' || c.name === 'sites' ? { description: `${c.description} Su una terra più larga di 128 caselle serve una finestra x0, y0, x1, y1 di al massimo 128x128; la risposta si rifà una volta al mese del calendario.` } : {}) });
/** The honest answer when the engine of a city falls, or the city is taken away, with a command in the middle. */
export const HALFWAY = 'Il motore della città è ripartito a metà del comando.', halfway = name => ({ ok: false, command: name, error: { code: 'offline', message: HALFWAY, hint: 'Non so se è stato eseguito: controlla con changes.' } });
let all = null;
export const listed = () => (all ??= [...CityApi.describe().filter(c => offered(c.name)), ...Object.values(TABLE).map(c => ({ name: c.name, title: c.title, description: c.desc, kind: c.kind, danger: false, input: publicSchema(c.input), ...(c.example ? { example: c.example } : {}) }))].map(withMore));

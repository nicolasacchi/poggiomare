// Who may do what. authorize() is the only place that says yes, and it is called in the turn that executes the command.
// At this stage only the owner acts; the departments of docs/COMUNE.md, section 2.6, will be steps 4 to 9 of the same function.
import { TOOLS } from '../src/core/catalog.js';
import { REGISTRY, ApiError, validate, closest } from '../src/api/index.js';
import { LIMITS } from '../src/net/city-protocol.js';

/** Commands that need a page in front of them, or that belong outside a city. */
const NOT_HERE = { focus: 'camera', overlay: 'camera', screenshot: 'camera', new_game: 'outside', start_scenario: 'outside', load: 'outside', save: 'outside', saves: 'outside' };
/** Never given to a key, nor to a member. */
const MAYOR = new Set(['speed', 'land']);
/** What a key may see in the list of commands. */
export const offered = name => !Object.hasOwn(NOT_HERE, name) && !MAYOR.has(name);
const refuse = (code, message, hint, extra) => { throw new ApiError(code, message, hint, extra); };

const span = (a, b) => Math.abs((b ?? a ?? 0) - (a ?? 0)) + 1;
/** Tiles a job may touch, measured on what is asked, before any work: [tiles, ceiling]. */
export function sizeOf(c) {
  const t = TOOLS[c.tool], brush = t.mode === 'brush', P = c.points; let len = Math.max(span(c.x0, c.x1), span(c.y0, c.y1));
  if (P) { let l = 1; for (let k = 1; k < P.length; k++) l += Math.max(Math.abs(P[k][0] - P[k - 1][0]), Math.abs(P[k][1] - P[k - 1][1])); len = Math.max(len, l); }
  if (brush) return [len * (2 * (c.radius || 0) + 1) ** 2, c.tool === 'raise' || c.tool === 'lower' ? LIMITS.terrainStroke : LIMITS.stroke];
  if (t.mode === 'rect') return [Math.max(len, span(c.x0, c.x1) * span(c.y0, c.y1)), c.tool === 'level' ? LIMITS.level : LIMITS.rectangle];
  return [len, LIMITS.stroke];
}
function within(job) {
  const [n, most] = sizeOf(job); if (n > most) refuse('too_big', `Il lavoro è troppo grande: ${n} caselle, al massimo ${most}.`, 'Dividilo in parti più piccole, o usa un raggio minore.'); return n;
}

/**
 * actor: { id, name, role: 'mayor' | 'member' | 'visitor', key? }, made by the server and never by a message. Returns { command, value } or throws an ApiError.
 * A batch passes here once as a whole, and then once for each of its jobs as `build`.
 */
export function authorize(actor, name, input) {
  if (!actor?.id || !['mayor', 'member', 'visitor'].includes(actor.role)) refuse('not_allowed', 'Non fai parte di questa città.');
  const command = typeof name === 'string' && Object.hasOwn(REGISTRY, name) ? REGISTRY[name] : null;
  if (!command) { const near = closest(name, Object.keys(REGISTRY)); refuse('unknown_command', 'Questo comando non esiste.', near.length ? `Forse intendevi ${near.join(', ')}?` : 'L\'elenco dei comandi si ottiene con help.'); }
  if (Object.hasOwn(NOT_HERE, name)) refuse('unavailable', NOT_HERE[name] === 'camera' ? 'Qui questa funzione non c\'è: la città vive sul server, senza una telecamera.' : 'La città vive sul server, che la salva da solo.', NOT_HERE[name] === 'camera' ? undefined : 'Città nuove, scenari e versioni si aprono dalla pagina del gioco.');
  const schema = typeof command.input === 'function' ? command.input() : command.input, { value, errors } = validate(schema, input);
  if (errors.length) refuse('invalid_input', `Dati non validi: ${errors.map(e => `${e.path}: ${e.message}`).join('; ')}`, command.example ? `Esempio valido: ${JSON.stringify(command.example)}` : undefined, { problems: errors });
  if (name === 'build' || name === 'preview') within(value);
  if (name === 'batch') { let all = 0; for (const j of value.jobs) all += within(j); if (all > LIMITS.stroke * 4) refuse('too_big', 'La serie di lavori è troppo grande.', 'Dividila in più serie.'); }
  if (actor.role === 'visitor') refuse('not_allowed', 'Sei in visita: qui puoi guardare, non cambiare.');
  if (command.kind === 'read' || command.peek?.(value)) return { command, value };
  if (actor.role !== 'mayor') refuse('not_allowed', 'Per ora decide solo chi ha fondato la città.', 'Presto si potranno dividere i settori.'); // the table of departments will answer here
  if (actor.key && MAYOR.has(name)) refuse('not_allowed', 'Questo lo decide solo il sindaco, dalla pagina del gioco.', name === 'speed' ? 'Per far passare i giorni usa advance.' : undefined);
  return { command, value };
}

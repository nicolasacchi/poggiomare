// Who may do what. authorize() is the only place that says yes, and it is called in the turn that executes the command (docs/COMUNE.md, 2.6). The table of the departments is src/core/council/departments.js,
// who holds them now is in the council of the city. It answers with what may be done at once, with what has to be asked to others first, or with a refusal that says who can help.
import { TOOLS } from '../src/core/catalog.js';
import { florins } from '../src/core/sim/util.js';
import { REGISTRY, ApiError, Guard, validate, closest } from '../src/api/index.js';
import { obj, int, flag } from '../src/api/schema.js';
import { placeIn } from '../src/api/names.js';
import { concernOf } from '../src/api/region.js';
import { hintFor } from '../src/api/hints.js';
import { DEPARTMENTS, concerns, touched } from '../src/core/council/departments.js';
import { Council, purseOf, plotOf } from '../src/core/council/council.js';
import { barred, ruleOf } from '../src/core/life/index.js';
import { monthOf } from '../src/core/council/ledger.js';
import { LIMITS } from '../src/net/city-protocol.js';

/** Commands that belong outside a city. */
const NOT_HERE = new Set(['new_game', 'start_scenario', 'load', 'save', 'saves']);
/** The mayor's, whatever the seats, and never given to a key. The land is of the owner; the pace of the days, of whoever governs too. */
const MAYOR = new Set(['speed', 'land']);
/** Commands that exist only around a table: they are carried out by the city itself (city.mjs). */
export const TABLE = {
  answer_proposal: { name: 'answer_proposal', title: 'Rispondi a una proposta di altri', desc: 'Dice sì o no a una proposta che riguarda i tuoi settori (elenco: proposals). Con il sì il lavoro parte a nome di chi l\'ha chiesto e pesa sulla spesa del tuo settore. Quello che è pericoloso lo decide sempre una persona.', kind: 'write', input: obj({ id: int('Numero della proposta', 1), yes: flag('true per accettare'), rev: int('Il rev letto in proposals: se nel frattempo è cambiata non succede nulla', 1) }, ['id', 'yes']), example: { id: 1, yes: true } },
  withdraw_proposal: { name: 'withdraw_proposal', title: 'Ritira una mia proposta', desc: 'Ritira una proposta fatta da chi chiama e ancora in attesa.', kind: 'write', input: obj({ id: int('Numero della proposta', 1) }, ['id']), example: { id: 1 } },
  departments: { name: 'departments', title: 'Chi si occupa di che cosa', desc: 'I settori della città, chi li tiene, quanto hanno speso questo mese e quanto hanno aggiunto alla spesa di ogni anno, i tetti del sindaco. mine dice quali puoi decidere adesso.', kind: 'read', input: obj() },
};
/** What a key may see in the list of commands. */
export const offered = name => !NOT_HERE.has(name) && !MAYOR.has(name) && ruleOf(name)?.dept !== 'owner';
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
 * actor: { id, name, role: 'mayor' | 'member' | 'visitor' | 'key', key? }, made by the server and never by a message; key: the id of the key. A command and its input as they came.
 * city: { game, council, region?, propose?, grant?, why? }. propose: the actor asks the others instead of deciding; grant(department): this very moment somebody who holds it agrees (proposals.mjs).
 * Returns { command, value, own, pays, zoned, needs }: needs, when not empty, are the departments that must agree first, and then nothing may be executed. Throws an ApiError for a refusal.
 * A batch passes here once as a whole, and then once for each of its jobs as `build`, when that job runs.
 */
export function authorize(actor, name, input, { game, council, region, propose = false, grant, why } = {}) {
  if (!actor?.id || !['mayor', 'member', 'visitor', 'key'].includes(actor.role) || (actor.role === 'key') !== !!actor.key) refuse('not_allowed', 'Non fai parte di questa città.');
  const command = typeof name === 'string' && Object.hasOwn(REGISTRY, name) ? REGISTRY[name] : null;
  if (!command) { const near = closest(name, [...Object.keys(REGISTRY), ...Object.keys(TABLE)]); refuse('unknown_command', 'Questo comando non esiste.', near.length ? `Forse intendevi ${near.join(', ')}?` : 'L\'elenco dei comandi si ottiene con help.'); }
  if (NOT_HERE.has(name)) refuse('unavailable', 'La città vive sul server, che la salva da solo.', 'Città nuove, scenari e versioni si aprono dalla pagina del gioco.');
  const value = checked(command, input);
  if (name === 'build' || name === 'preview') within(value);
  if ((name === 'paint_district' || name === 'create_district') && (value.points || value.x0 !== undefined)) within({ ...value, tool: value.points ? 'tree' : 'z_rl' }); // a stroke or a rectangle, as large as any other
  if (name === 'batch') { let all = 0; for (const j of value.jobs) all += within(j); if (all > LIMITS.stroke * 4) refuse('too_big', 'La serie di lavori è troppo grande.', 'Dividila in più serie.'); }
  if (actor.role === 'visitor') refuse('not_allowed', 'Sei in visita: qui puoi guardare, non cambiare.'); const free = { command, value, own: null, pays: null, zoned: 0, needs: [] };
  council ??= new Council(actor.role === 'mayor' ? { owner: actor.id, ownerName: actor.name } : {}); const key = actor.key ? council.key(actor) : null; if (actor.key ? !key : !council.isIn(actor.id)) refuse('not_allowed', 'Non fai parte di questa città.');
  if (game) council.sit(game.state); if (command.kind === 'read' || command.peek?.(value)) return free;
  if (MAYOR.has(name)) { if (actor.key || actor.id !== council.owner.id && !(name === 'speed' && council.governs(actor))) refuse('not_allowed', 'Questo lo decide solo il sindaco, dalla pagina del gioco.', name === 'speed' ? (actor.key ? 'Per far passare i giorni usa advance.' : 'Se hai un settore puoi mettere in pausa.') : undefined); return free; }
  if (name === 'advance') { if (key ? key.mode !== 'agisce' : actor.id !== council.owner.id && !council.governs(actor)) refuse('not_allowed', 'I giorni li fa passare il sindaco.', key ? 'Una chiave può farlo solo in «agisce», quando in città non c\'è nessuno.' : undefined); return free; }
  const power = council.power(actor), first = [...power][0], land = game ? council.areasOf(actor, game.state) : new Set(), mayBe = ruleOf(name)?.dept; if (!power.size && !land.size && (key || actor.id !== council.owner.id) /* after a lost vote the founder may be left without one: he still asks */ && mayBe !== 'person' && mayBe !== 'owner' && (!grant || key)) refuse('not_allowed', key ? 'Questa chiave non ha più nessun settore.' : 'Non hai ancora un settore.', key ? 'Chi l\'ha creata non li tiene più.' : 'Li affida il sindaco, in «Chi si occupa di che cosa». Intanto puoi guardare tutto.');
  if (key?.mode === 'guarda') refuse('not_allowed', 'Questa chiave può guardare, non agire.', 'Chi l\'ha creata può farne un\'altra.');
  if (name === 'note') return free; if (key?.mode === 'propone' && name === 'undo') refuse('not_allowed', 'Questa chiave può solo proporre.', 'Per togliere una tua proposta usa withdraw_proposal.');
  if (key?.mode === 'agisce' && !grant && !(typeof why === 'string' && why.trim())) refuse('invalid_input', 'Manca il perché.', 'Aggiungi why, accanto agli altri campi: una frase che le persone leggeranno nel registro.');
  if (name === 'undo') return { ...free, pays: first ?? null };

  if (name === 'batch' && !propose && !grant && key?.mode !== 'propone') return free; // each of its jobs will be asked about when its turn comes

  // whose business it is, and what it takes away from the others
  const place = game ? placeIn(game.world, name, value) : value, c = game ? concerns(game, name, place, concernOf(region, name, value)) : { own: null, depts: {}, zoned: 0 }; if (!c) refuse('not_allowed', 'Di questo non si occupa nessun settore: non si può fare.');
  if (c.who) return personal(c.who, name, { actor, council, game, key, propose, free, place });
  if (c.error && !c.own) refuse('refused', c.error, hintFor(c.error)); if (c.wider?.some(d => council.entrusted(d))) c.depts.sindaco = 1; // more land for whoever holds that district: not for Urbanistica alone, or it could give itself the city
  // land entrusted to a person is looked at only where the departments held are not enough: what they already allow is not taken from the ceiling of that land
  const short = !power.size || (c.all ? [...c.all] : c.own ? [c.own] : []).concat(Object.keys(c.depts)).some(d => !power.has(d)) || !!c.zoned && !power.has('piano'), plot = short && inside(game, land, name, c), mine = d => plot || power.has(d) || !!grant?.(d), need = new Set(), foreign = (c.all ? [...c.all] : c.own ? [c.own] : []).filter(d => !mine(d));
  for (const d of foreign) need.add(d); const sealed = ruleOf(name)?.sealed?.(game, place); if (sealed && (foreign.length || propose || key?.mode === 'propone')) refuse('not_allowed', 'Una domanda riservata: la legge e risponde solo chi ne ha il diritto, e non si può proporre.');
  if (foreign.length && !propose && key?.mode !== 'propone') theirs(council, foreign);
  if (c.error) refuse('refused', c.error, hintFor(c.error)); // the plan cannot be done: the reason of the game, and nothing else
  if (c.plan?.action && 'sign' in c.plan.action) { const { x, y } = c.plan.action, w = game.world, old = w.signs.find(q => q.x === x && q.y === y), by = old && council.authorOf(x - w.ox, y - w.oy, old.text); if (!power.size && !plot && !grant) refuse('not_allowed', 'Qui non è uno dei tuoi quartieri.'); if (old && by?.id !== actor.id && (actor.key || actor.id !== council.owner.id)) refuse('not_allowed', by ? `Questo cartello è di ${by.name}.` : 'Questo cartello non è tuo.', 'Lo può cambiare o togliere chi l\'ha scritto, oppure il sindaco.'); }
  for (const d in c.depts) if (!mine(d)) need.add(d); const pays = c.own || first || Object.keys(c.depts)[0] || 'piano'; let zoned = 0; if (!power.size && !plot && !need.size && !c.own && !grant) need.add(pays); // the tools of everybody, outside one's districts
  if (c.zoned && !mine('piano')) { if (council.zoneLeft(pays, game.state) < c.zoned) need.add('piano'); else zoned = c.zoned; }
  const danger = !!(command.danger || command.risky?.(value) || name === 'take_loan' || rescued(game, name, value) || ruleOf(name)?.danger?.(game, place)); if (key && !grant && (key.mode === 'propone' || danger)) { need.add(c.own || first || pays); if (key.mode === 'propone' && c.all) for (const d of c.all) need.add(d); /* a series that begins with the work of others: its own works want a yes as well */ } else if (propose && !grant && !need.size) need.add(c.own || first || pays);
  const reason = barred(game, name, place); if (reason) refuse('refused', reason);
  return { command, value, own: c.own, pays, zoned, needs: [...need], danger: danger && !!key, from: c.own && power.has(c.own) ? c.own : first ?? pays, ...(plot ? { plot: true } : {}) };
}
/** Yes to the plan of the region: a loan of many years, by another door. */
const rescued = (game, name, v) => name === 'answer_offer' && v.accept === true && !!game?.state.offers?.some(o => o.id === v.id && o.kind === 'rescue');
/** Does all that a command touches lie in the districts entrusted to who asks? What cannot be told tile by tile never does. Districts themselves are drawn by Urbanistica: only their rules are given with them. */
function inside(game, land, name, c) {
  if (!land.size) return false; if (c.areas) return c.areas.length > 0 && c.areas.every(d => land.has(d)); const tiles = c.plan ? (c.error ? null : touched(game, c.plan)) : c.tiles; if (!tiles) return false; const { district } = game.world; if (!district) return false;
  let any = false; for (const i of tiles) { if (!land.has(district[i])) return false; any = true; } return any;
}
/** Commands that are not of a department. 'office': whoever governs now. 'owner': only the owner, never a program. 'person': any member; a program when the owner has allowed programs to stand. */
function personal(who, name, { actor, council, game, key, propose, free, place }) {
  if (who === 'owner' && (key || actor.id !== council.owner.id)) refuse('not_allowed', 'Questo lo decide solo chi ha fondato la città, dalla pagina del gioco.');
  if (who === 'office' && !council.governs(actor)) refuse('not_allowed', `Questo lo decide ${council.mayor.name}, che governa ora la città.`); if (who === 'person' && key && !game.state.politics?.programs) refuse('not_allowed', 'In questa città i programmi non possono candidarsi.', 'Lo può permettere chi ha fondato la città.');
  if (key && key.mode !== 'agisce' || propose) refuse('not_allowed', 'Questo non si può proporre: lo decide di persona chi ne ha il diritto.'); const reason = barred(game, name, place); if (reason) refuse('refused', reason); return free;
}
function checked(command, input) {
  const schema = typeof command.input === 'function' ? command.input() : command.input, { value, errors } = validate(schema, input);
  if (errors.length) refuse('invalid_input', `Dati non validi: ${errors.map(e => `${e.path}: ${e.message}`).join('; ')}`, command.example ? `Esempio valido: ${JSON.stringify(command.example)}` : undefined, { problems: errors }); return value;
}
/** The commands of the table have a schema too. */
export const tableInput = (name, input) => checked(TABLE[name], input);
/** «Le strade le traccia Trasporti. Vuoi proporla?» Who holds it now is beside the words, in `who`: a program must not find names inside our sentences. */
export function theirs(council, depts) { const who = council.help(depts); refuse('not_yours', `${who.map(h => DEPARTMENTS[h.dept].says).join(' ')} Vuoi proporla?`, 'Lo stesso comando con propose: true lo chiede a chi decide.', { who, may_propose: true }); }

/**
 * The monthly ceilings of a command, in place of the single one of a guard: that of the department that pays and that of the key. It writes in the ledger of the council, in plain numbers.
 * open() before each command says who pays: [{ name, ceiling?, label }].
 */
export class Purse extends Guard {
  constructor(council) { super({ level: 'act' }); this.council = council; this.open([]); }
  open(accounts, { command, sandbox = false } = {}) { this.pay = accounts; this.command = command; this.off = sandbox; }
  left(s) { const m = monthOf(s); let least = null; for (const { name, ceiling } of this.pay) if (ceiling !== undefined) least = Math.min(least ?? Infinity, Math.max(0, ceiling - this.council.ledger.used(name, m))); return least; }
  afford(s, cost, yearly = 0) {
    const need = Math.max(0, cost || 0) + yearly / 12, m = monthOf(s); if (s.sandbox || !(need > 0)) return;
    for (const { name, ceiling, label } of this.pay) if (ceiling !== undefined) {
      const left = Math.max(0, ceiling - this.council.ledger.used(name, m)); if (need <= left + 1e-6) continue; const run = yearly >= 1 ? ` e poi ${florins(yearly)} l'anno, cioè ${florins(yearly / 12)} al mese` : '';
      throw new ApiError('limit', `Costa ${florins(cost || 0)}${run}, ma il tetto ${label} lascia ${florins(Math.floor(left))} questo mese.`, 'Aspetta il mese prossimo, scegli qualcosa di più piccolo, o chiedi al sindaco di alzarlo.', { cost, ...(yearly ? { yearly_cost: Math.round(yearly) } : {}), left: Math.floor(left), limit: ceiling });
    }
  }
  note(s, e) { if (!s.sandbox) for (const { name } of this.pay) this.council.ledger.add(name, { month: monthOf(s), ...e }); }
  spend(s, cost, step) { if (cost > 0) this.note(s, { cost, step }); } // what comes back with an undo is taken out by the step (Council.undone)
  /** Whatever follows a thing of the game is read now, once, as a number. */
  commit(s, yearly, { cuts = 0, key, step } = {}) {
    const v = (typeof yearly === 'function' ? yearly() : yearly || 0) + (cuts || 0); if (!v) return; const loan = this.command === 'take_loan' || this.command === 'answer_matter' && s.loans.at(-1)?.payment === v ? 240 : this.command === 'answer_offer' ? (s.loans.at(-1)?.payment === v ? s.loans.at(-1).years * 12 : 120) : ['sign_deal', 'region_offer', 'region_answer'].includes(this.command) ? 120 : 0;
    this.note(s, { yearly: v, step, key, ...(loan ? { until: monthOf(s) + loan } : {}) });
  }
  report(s) { const m = monthOf(s), key = this.pay.find(p => p.name[0] === '#') || this.pay[0], left = this.left(s), L = this.council.ledger; return { level: 'act', meaning: key?.label ? `Spesa ${key.label}` : 'Settori della città', enabled: true, paused: false, monthly_limit: key?.ceiling ?? null, spent_this_month: key ? Math.round(L.spent(key.name, m)) : 0, running_costs_added_per_year: key ? Math.round(L.yearly(key.name, m)) : 0, left_this_month: left === null ? null : Math.floor(left), may_advance_time: true }; }
}
/** Who pays for a command: the department, or the land entrusted when it is that which allows it (never both: the ceiling of a department is of who holds it); and, when it is a program that decides, its key. */
export function payers(council, dept, actor, plot) {
  const out = dept && !plot ? [{ name: dept, ceiling: council.ceilings[dept], label: `di ${DEPARTMENTS[dept].name}` }] : [], k = actor?.key && council.key(actor); if (k) out.push({ name: purseOf(k.id), ceiling: k.ceiling, label: 'della chiave' });
  const person = k ? k.by : actor?.id, grant = plot && council.areas.get(person); if (grant) out.push({ name: plotOf(person), ceiling: grant.ceiling, label: 'per i suoi quartieri' }); return out;
}

// The mayor's desk and the switches of the six systems (docs/VITA2.md, 2 and 5). Written: the builders only add their questions to src/core/life/<system>.js.
import { obj, int, str, pick, flag } from '../schema.js';
import { look, act } from './common.js';
import { SYSTEMS } from '../../core/life/shapes.js';
import { SYSTEM_NAMES, SYSTEM_TEXT, KINDS, secret } from '../../core/life/desk-kinds.js';
import * as desk from '../../core/life/desk.js';
import { DARK } from '../hints.js';
import { DEPARTMENTS } from '../../core/council/departments.js';

const URGENCY = [null, 'una scelta', 'meglio presto', 'adesso'], SEALED = 'Una domanda riservata: la legge e risponde solo chi ne ha il diritto.';
/** Does who asks hold this department? In a city with one person, always. */
const may = (ctx, dept) => !ctx.guard.holds || ctx.guard.holds.has(dept);
const date = (s, day) => { const d = s.year * 360 + s.month * 30 + s.day - 1 + day - s.totalDays; return `${d % 30 + 1}/${Math.floor(d / 30) % 12 + 1}/${Math.floor(d / 360)}`; };
const round = v => Math.round(v || 0);
function openCard(ctx) {
  const c = desk.card(ctx.game); if (!c) return null; const mine = may(ctx, c.dept), head = { id: c.id, urgency: URGENCY[c.urgency], urgency_level: c.urgency, until: date(ctx.s, c.until), days_left: c.left };
  if (c.private && !mine) return { ...head, private: true, title: SEALED };
  return { ...head, kind: c.kind, system: c.of, department: c.dept, department_name: DEPARTMENTS[c.dept]?.name, you_may_answer: mine, title: c.title, text: c.text, ...(c.at ? { x: c.at.x, y: c.at.y } : {}), choices: c.choices.map(q => ({ id: q.id, label: q.label, cost: round(q.price), yearly_cost: round(q.yearly), ...(q.later ? { cost_if_it_goes_well: round(q.later) } : {}), then: q.then, allowed: q.allowed, ...(q.allowed ? {} : { why: q.why }) })), if_nobody_answers: c.choices.find(q => q.id === c.def)?.id };
}
/** The open card for a command that answers it, or a refusal. */
function asked(ctx, { id, choice }) {
  const m = ctx.s.desk?.open, sealed = m?.id === id && secret(m.kind) && !may(ctx, desk.deptOf(ctx.game, m)); if (sealed) ctx.fail('not_allowed', SEALED); const r = ctx.game.answerMatter(id, choice, { preview: true }); if (!r.ok) ctx.refuse(r.error); return r;
}
export const DESK = [
  look('matters', 'La domanda sulla scrivania', 'La domanda che la città fa adesso al municipio: testo, scelte con il prezzo, che cosa succede se nessuno risponde e quanti giorni restano. Dice anche quante altre aspettano, le ultime risposte e quali parti della città sono accese. Una domanda per volta.', () => obj({ past: int('Quante delle ultime risposte. Se manca, a una chiave cinque', 0, 24) }), (ctx, i) => {
    const { s } = ctx, d = s.desk, on = SYSTEMS.filter(k => s[k] !== undefined); if (!d) return { open: null, waiting: 0, systems: [], note: `In questa città la scrivania e le sei parti della vita (${SYSTEMS.map(k => SYSTEM_NAMES[k]).join(', ')}) sono spente. ${DARK}` };
    return { open: openCard(ctx), waiting: d.queue?.length || 0, offers: desk.offers(s).length, last: (d.past || []).slice(-24).reverse().slice(0, i.past ?? (ctx.host?.who?.().program ? 5 : 24)).map(p => ({ id: p.id, ...(secret(p.kind, true) && !may(ctx, KINDS[p.kind].dept) ? { private: true } : { kind: p.kind, title: KINDS[p.kind]?.name, choice: p.choice, label: p.label }), date: date(s, p.day), answered: p.by === 'person', ...(p.who && !(secret(p.kind, true) && !may(ctx, KINDS[p.kind].dept)) ? { who: p.who } : {}) })), saving: !!d.thrift?.on, systems: on.map(id => ({ id, name: SYSTEM_NAMES[id] })) };
  }),
  act('answer_matter', 'Rispondi alla domanda sulla scrivania', 'Risponde alla domanda aperta (matters) con una delle sue scelte. Vale la prima risposta e non si torna indietro. preview dice solo quanto costa.', () => obj({ id: int('Numero della domanda', 1, 1e6), choice: str('Scelta, come in matters', { maxLength: 24 }), preview: flag('Solo dire quanto costa', false) }, ['id', 'choice']), (ctx, i) => {
    const q = asked(ctx, i), row = { choice: q.choice.id, label: q.choice.label, cost: q.cost, yearly_cost: round(q.yearly), then: q.choice.then }; if (i.preview) return { preview: true, ...row };
    ctx.must(ctx.sign(() => ctx.game.answerMatter(i.id, i.choice, { who: ctx.actor }), { cost: q.cost, yearly: q.yearly || 0 })); return { done: true, ...row, funds: Math.round(ctx.s.funds) };
  }, { peek: i => !!i.preview, example: { id: 1, choice: 'mend' }, price: (ctx, i) => { const q = asked(ctx, i); return { cost: q.cost, yearly: q.yearly || 0 }; }, say: (i, ctx) => { const m = ctx.s.desk?.open; if (m?.id !== i.id) return 'Rispondere a una domanda che non è più sulla scrivania'; if (secret(m.kind)) return 'Rispondere alla domanda riservata sulla scrivania'; const c = desk.card(ctx.game); return `Rispondere «${c?.choices.find(q => q.id === i.choice)?.label ?? i.choice}»: ${c?.title ?? 'domanda sulla scrivania'}`; } }),
  act('set_life', 'Accendi o spegni una parte della città', `Solo chi ha fondato la città, un cambio al mese, mai in una sfida: ${SYSTEMS.map(k => `${k} ${SYSTEM_NAMES[k]}`).join(', ')}. preview dice che cosa se ne va.`, () => obj({ system: pick('Quale', [...SYSTEMS]), on: flag('true per accendere'), preview: flag('Solo dire che cosa cambia', false) }, ['system', 'on']), (ctx, { system, on, preview }) => {
    const why = desk.stuck(ctx.s, system, on), name = SYSTEM_NAMES[system]; if (preview) return { preview: true, system, name, about: SYSTEM_TEXT[system], possible: !why, ...(why ? { why } : {}), ...(on ? { note: 'Per i primi due anni non fa domande.' } : { leaves: ctx.s[system] === undefined ? [] : desk.leaving(ctx.game, system) }) };
    ctx.must(ctx.sign(() => ctx.game.setLife(system, on))); ctx.journal.write('life', `${name}: ${on ? 'accesa' : 'spenta'} in questa città`, { actor: ctx.actor }); return { done: true, system, on };
  }, { peek: i => !!i.preview, example: { system: 'wear', on: true }, say: ({ system, on }) => `${on ? 'Accendere' : 'Spegnere'} «${SYSTEM_NAMES[system]}» in questa città` }),
];
/** For status, and for whoever makes the time pass: what is open now. matters gives the choices. */
export function deskBrief(game) {
  const s = game.state, m = s.desk?.open; if (!s.desk) return {}; if (!m) return { desk: { open: null } }; const hidden = secret(m.kind), title = hidden ? 'Una lettera riservata per il sindaco' : desk.card(game)?.title;
  return { desk: { open: hidden ? 'private' : m.kind, id: m.id, ...(title ? { title } : {}), until: date(s, m.until), days_left: Math.max(0, m.until - s.totalDays) } };
}
/** For problems: the open question with the answers that can be given. */
export function deskProblem(game, add) {
  const c = desk.card(game); if (!c) return; if (c.private) { add('matter', 40 + c.urgency * 14, 'Una lettera riservata aspetta il sindaco', `Restano ${c.left} giorni.`, () => []); return; }
  add('matter', [0, 40, 62, 90][c.urgency], `Sulla scrivania: ${c.title}`, `${c.text} Restano ${c.left} giorni.`, () => c.choices.filter(q => q.allowed).map(q => ({ command: 'answer_matter', input: { id: c.id, choice: q.id }, why: q.label, ...(q.price ? { cost: round(q.price) } : {}) })), c.at);
}

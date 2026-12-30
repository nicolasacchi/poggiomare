// B - Elezioni (docs/VITA.md, 4). State in state.politics; who may give each command is said here and decided by the gate of the server.
// The parts: politics-areas (who votes), politics-vote (how), politics-choices (about what), politics-groups (committees), politics-measures (promises), politics-words (rivals and what they say).
import { dayOf, at, elide, toWhen } from '../sim/util.js';
import { MONTH_NAMES } from '../constants.js';
import { breaks, boundText, choiceText, holds, impose, lawOf, same, unfit } from './politics-choices.js';
import { areasOf } from './politics-areas.js';
import { campaign, count, poll, yes } from './politics-vote.js';
import { ACTIVE, ANSWER, CALL, WORK, around, asChoice, birth, causes, done, found, lacking, look, memory, rules } from './politics-groups.js';
import * as desk from './desk.js';
import { SHAPES } from './shapes.js';
import { clean } from './shape.js';
import { reached, valueOf } from './politics-measures.js';

export const ready = true;
/** office: whoever governs now (Council.mayor). owner: only the owner of the city. person: any member, and a program when state.politics.programs allows it. */
export const commands = {
  politics: { dept: 'all' },
  set_politics: { dept: 'owner' }, make_promise: { dept: 'office' }, drop_promise: { dept: 'office' }, answer_group: { dept: 'office' }, call_referendum: { dept: 'office' }, stand: { dept: 'person' }, stand_down: { dept: 'person' },
};
/** Days between two votes; before the vote: when the campaign begins, until when one may stand, promise, call a referendum. */
export const TERM = 1440, SEASON = 360, LAST_CALL = 30, LAST_PROMISE = 180, LAST_ASK = 90, ASK_WAIT = 60, ASK_REST = 360, MOST_BINDS = 6, FEWEST = 120;
/** The slot of a new city whose founder has chosen political life, or undefined. Game.create asks only with { politics: true }: the page and the server say it for new normal cities, never for scenarios and free money. */
export function founded(game, options) { return options?.politics ? fresh(game.state) : undefined; }
export const fresh = state => ({ on: true, next: state.totalDays + TERM, seq: 1 });

/** Who governs now: { id?, name, rival? }, or null when it is the owner. A program governs only while the owner lets programs stand (ids of programs begin with k, those of people never do). */
export const officeOf = state => { const p = state.politics; return p?.on && p.office && p.office.until > state.totalDays && (p.programs || p.office.id?.[0] !== 'k') ? p.office : null; };
/** The calendar date of a total day: { day, month, year }. */
export function dateOf(state, total) { const d = dayOf(state.year, state.month, state.day) + total - state.totalDays; return { day: d % 30 + 1, month: Math.floor(d / 30) % 12, year: Math.floor(d / 360) }; }
export const whenText = (state, total) => { const d = dateOf(state, total); return `${MONTH_NAMES[d.month].toLowerCase()} ${d.year}`; };
/** Has political life a say in this city today? */
const alive = state => !!state.politics?.on && !state.challenge && !state.over;
/** Why political life cannot be switched on here, or null. */
export const unfitCity = state => (state.challenge ? 'In una sfida non si vota.' : state.scenario ? 'Negli scenari non si vota: comanda la storia.' : state.sandbox ? 'Con i fondi illimitati non si vota: nessuna scelta costerebbe nulla.' : null);
/** Political life goes off: who had won goes home, nothing is bound any more. What has been stays written. */
export function quiet(p) { p.on = false; for (const k of ['office', 'binds', 'runners', 'questions', 'groups', 'polls', 'promises', 'sour', 'eyes', 'term', 'still', 'spent']) delete p[k]; }
/** Whoever is no longer of the city leaves the list, and the office: the founder governs again, inside the programme that was voted. here(id): is he still of the city? The server asks at the end of each month. */
export function onlyThose(state, here) {
  const p = state.politics; if (!p?.on) return; if (p.runners?.some(r => r.who && !r.now && !here(r.who))) p.runners = p.runners.filter(r => !r.who || r.now || here(r.who)); if (!p.office?.id || here(p.office.id)) return;
  delete p.office; const r = p.runners?.find(q => q.now); if (r) { delete r.who; delete r.program; r.name = state.mayor; p.runners = p.runners.filter(q => q === r || !q.owner); }
}

// ---- hooks (1.7)
/** A slot that comes from outside: what does not exist in this game goes, and dates cannot be further than a term. */
export function check(p, { state }) {
  const far = state.totalDays + TERM; if (p.next > far) p.next = far; if (!p.on) { quiet(p); return p; } const real = c => !unfit(state, { op: c.kind === 'law' ? 'is' : 'max', ...c });
  if (p.office && p.office.until > far) p.office.until = far; if (p.binds) { p.binds = p.binds.filter(b => b.until <= far + 60 && real(b)).slice(0, MOST_BINDS); if (!p.binds.length) delete p.binds; }
  if (p.questions) p.questions = p.questions.filter(q => q.state !== 'called' || real(q) && q.day <= far); if (p.runners && !p.programs) p.runners = p.runners.filter(r => !r.program && r.who?.[0] !== 'k'); if (p.runners?.filter(r => r.now).length > 1) delete p.runners;
  let top = 0; for (const k of ['binds', 'runners', 'promises', 'groups', 'questions']) for (const q of p[k] || []) top = Math.max(top, q.id); if (p.seq <= top) p.seq = Math.min(1e6 - 1, top + 1); if (p.seq > 9e5) p.seq = Math.min(p.seq, 1e6 - 1); return p;
}
/** Why this command cannot be given now, in Italian, or null. input: in places. Pure: the page asks the same to grey out a control. */
export function barred(game, command, input) {
  const s = game.state, p = s.politics; if (!p?.on) return null; for (const b of p.binds || []) if (b.until > s.totalDays && breaks(s, b, command, input)) return `${boundText(b)}: l'${b.by === 'vote' ? 'hanno deciso le elezioni' : 'ha deciso un referendum'}, fino ${toWhen(whenText(s, b.until))}.`; return null;
}
/** Words not kept weigh in the poll for some months, everywhere. */
export function worries(sim, w) { const p = sim.state.politics; if (p?.on && p.sour > 0.2) w.promises = Math.min(0.9, p.sour * 0.16); }

const news = (sim, o) => sim.game.news(o), low = t => t.replace(/^./, c => c.toLowerCase());
/** After the poll of the month: votes, promises, committees. */
export function* verdict(sim) { if (!alive(sim.state)) return; yield* monthOf(sim); tidy(sim.state, sim.world); }
/** What has been written goes through the shape: the slot in play is then exactly what a save gives back, letter by letter, and no figure can be out of range. */
export function tidy(state, world) { state.politics = clean(state.politics, SHAPES.politics, world) ?? fresh(state); }
function* monthOf(sim) {
  const { state, game } = sim, p = state.politics, today = state.totalDays + 1; // the day that begins now
  if (p.sour) { p.sour *= 0.92; if (p.sour < 0.2) delete p.sour; } if (p.binds) { p.binds = p.binds.filter(b => b.until > today); if (!p.binds.length) delete p.binds; }
  hands(state, p); for (const q of p.promises || []) q.now = valueOf(game, q.metric);
  let areas = null; const map = function* () { return areas ??= yield* areasOf(sim); };
  yield* groups(sim, p, today, map);
  for (const q of p.questions || []) if (q.state === 'called' && q.day <= today) { const A = yield* map(); answer(sim, p, q, A, today); }
  if (p.questions?.some(q => q.state !== 'called' && q.day < today - ASK_REST)) p.questions = p.questions.filter(q => q.state === 'called' || q.day >= today - ASK_REST);
  if (state.population < FEWEST) { if (today >= p.next) { p.next = today + SEASON; delete p.runners; delete p.polls; } return; } // a hamlet has nobody to choose: it is asked again next year
  if (today >= p.next) { const A = yield* map(); vote(sim, p, A, today); return; }
  if (today >= p.next - SEASON) {
    const A = yield* map(); if (!A.list.length) return; if (!p.runners?.some(r => r.now)) { const others = (p.runners || []).filter(r => r.who && r.who !== officeOf(state)?.id); p.runners = campaign(sim, p, A, officeOf(state), others); announce(sim, p); } yield; poll(state, p, A);
  }
}
/** Has the town hall done any work this month? A few coins do not count: a fiftieth of what comes in does. */
function hands(state, p) {
  const B = state.budget, spent = B.ytd.expense.construction || 0, was = p.spent || 0, done = spent >= was ? spent - was : spent, income = Object.values(B.current.income).reduce((a, b) => a + b, 0) / 12; p.spent = Math.max(0, spent);
  if (done >= Math.max(20, income * 0.02)) p.still = 0; else p.still = Math.min(1e4, (p.still || 0) + 1); if (!p.still) delete p.still; if (!p.spent) delete p.spent;
}
function announce(sim, p) { const l = p.runners.filter(r => !r.now), names = l.map(r => r.name); news(sim, { headline: `Si vota ${at(dateOf(sim.state, p.next).year).replace('al ', 'nel ').replace("all'", "nell'").replace('allo', 'nello')}: si presenta${l.length === 1 ? '' : 'no'} ${names.slice(0, -1).join(', ')}${names.length > 1 ? ' e ' : ''}${names.at(-1)}`, body: `Manca un anno. Da oggi ci sono i sondaggi, quartiere per quartiere, con i motivi. Chi governa può ancora promettere fino ${toWhen(whenText(sim.state, p.next - LAST_PROMISE))}.` }); }

// ---------------------------------------------------------------- committees
function* groups(sim, p, today, map) {
  const { state } = sim, was = p.eyes, now = yield* look(sim, was?.next ?? 1e9); p.eyes = memory(now); const fallen = was && !state.disasters.length ? null : false; let hot = [];
  if (was) hot = yield* causes(sim, was, now); const razed = fallen === null && hot.some(c => c.cause === 'demolition');
  for (const g of p.groups || []) {
    if (g.state !== 'open') continue; const near = g.at ? around(sim, g.at.x, g.at.y) : 0; g.signs = Math.min(Math.max(g.signs, Math.round(near * 0.7)), Math.round(g.signs + near * (g.yes ? 0.01 : 0.05) + 1)); yield;
    if (g.ask?.tool && was && (g.ask.tool === 'highway' ? now.high > was.high : g.ask.tool === 'z_air' ? now.air > was.air : g.ask.tool === 'bulldoze' ? razed : false) && g.yes) g.broken = true;
    const tool = !!g.ask?.tool, over = today >= g.until, ok = tool ? !!g.yes && done(sim, g, { over, broken: g.broken }) : done(sim, g); // to leave something alone is worth only if somebody has promised it
    if (ok) { g.state = 'met'; sim.goodwill += 2; news(sim, { headline: `${g.name}: richiesta esaudita`, body: 'Smontano il banchetto delle firme e lasciano un vassoio di dolci in municipio. Al voto se ne ricorderanno.', tone: 'good', ...place(g) }); }
    else if (over || g.yes && g.broken) refuse(sim, p, g, today);
  }
  const quarter = today % 90 < 30; for (const c of hot) { const g = desk.asCard(sim, () => found(sim, p, c)); if (g) news(sim, birth(g, sim)); } if (!was) return; if (!hot.length) { const c = lacking(sim), g = c && desk.asCard(sim, () => found(sim, p, c)); if (g) news(sim, birth(g, sim)); }
  if (quarter && state.districts) { const r = rules(sim); if (r && !(p.groups || []).some(g => g.ask?.district === r.district && g.ask.rule === r.rule)) { const A = yield* map(), a = A.list.find(q => q.id === r.district); if (a && a.people >= 60 && a.mood < 55) { const g = desk.asCard(sim, () => found(sim, p, { cause: 'rule', at: { x: a.x, y: a.y }, touched: a.people, ask: { district: r.district, rule: r.rule } })); if (g) news(sim, birth(g, sim)); } } }
}
const place = g => (g.at ? { x: g.at.x, y: g.at.y } : {});
/** The answer was no, or none, or a yes that was not kept. */
export function refuse(sim, p, g, today = sim.state.totalDays) {
  const { state } = sim; g.state = 'refused'; if (g.yes) { p.sour = Math.min(20, (p.sour || 0) + 1.5); return news(sim, { headline: `${g.name}: «Ci avevate detto di sì»`, body: 'Il termine è passato e non è cambiato nulla. È una promessa non mantenuta, e lo sanno in tutta la città.', tone: 'bad', ...place(g) }); }
  const c = asChoice(g.ask), late = p.next - today <= LAST_ASK; if (c && g.signs > state.population * CALL && !late && !unfit(state, c) && !holds(state, c) && !(p.questions || []).some(q => q.state === 'called') && room(p)) { p.questions = [...(p.questions || []), { id: p.seq++, ...c, day: today + ASK_WAIT, by: 'group', group: g.id, state: 'called' }].slice(-8); return news(sim, { headline: `Referendum: ${choiceText(c)}`, body: `Il ${low(g.name)} ha raccolto ${Math.round(g.signs)} firme, più dell'${CALL * 100}% degli abitanti. Si vota fra due mesi.`, ...place(g) }); }
  return news(sim, { headline: `${g.name}: nessuna risposta buona`, body: 'Ripiegano gli striscioni, ma non se ne vanno contenti. Da quelle parti peserà al prossimo voto.', tone: 'bad', ...place(g) });
}
/** Is there room for one more thing decided by the people? */
export const room = p => (p.binds || []).length < MOST_BINDS;

// ---------------------------------------------------------------- referendum
export function answer(sim, p, q, A, today) {
  const { state, game } = sim, c = { kind: q.kind, key: q.key, op: q.op || 'is', value: q.value }, text = choiceText(c); q.yes = yes(sim, p, c, A, q.by === 'mayor'); q.state = q.yes > 50 ? 'passed' : 'failed'; if (q.by === 'mayor') sim.goodwill += q.state === 'passed' ? 1.5 : -1.5;
  if (q.state === 'passed' && !unfit(state, c)) { p.binds = [...(p.binds || []).filter(b => !same(b, c)), { id: p.seq++, ...c, until: p.next, by: 'referendum' }].slice(-MOST_BINDS); game.decree(() => impose(game, c)); }
  news(sim, { type: 'vote', headline: `Referendum: ${q.state === 'passed' ? 'passa' : 'non passa'}, sì ${at(Math.round(q.yes))}%`, body: `${text}. ${q.state === 'passed' ? `Vale fino ${toWhen(whenText(state, p.next))}.` : 'Tutto resta com\'è, e per un anno non se ne riparla.'}` });
}

// ---------------------------------------------------------------- the vote
export function vote(sim, p, A, today) {
  const { state, game } = sim, was = officeOf(state); if (!A.list.length) { p.next = today + SEASON; return; } if (!p.runners?.some(r => r.now)) p.runners = campaign(sim, p, A, was, (p.runners || []).filter(r => r.who && r.who !== was?.id));
  for (const q of p.promises || []) { q.now = valueOf(game, q.metric); if (q.state === 'open' || !q.state) q.state = reached(q, q.now) ? 'kept' : 'broken'; }
  const c = count(state, p, A), l = p.runners, w = l[c.won], share = c.total ? Math.round(1000 * c.sum[c.won] / c.total) / 10 : 100, went = c.people ? Math.min(100, Math.round(1000 * c.total / c.people) / 10) : 0, broken = (p.promises || []).filter(q => q.state === 'broken').length;
  p.night = { day: state.totalDays, won: c.won, turnout: went, runners: l.map(r => ({ name: r.name, ...(r.now ? { now: true } : {}), ...(r.program ? { program: true } : {}), ...(r.trait ? { trait: r.trait } : {}), ...(r.plan ? { plan: r.plan } : {}) })), areas: c.areas.map(a => ({ name: a.name, people: a.people, why: a.why, votes: a.votes, at: { x: a.x, y: a.y } })), ...(p.promises?.length ? { promises: p.promises.map(q => ({ metric: q.metric, op: q.op, value: q.value, state: q.state })) } : {}) };
  p.next = Math.max(p.next + TERM, today + SEASON); p.past = [...(p.past || []), { year: state.year, name: w.name, share, turnout: went, ...(!w.now && !w.who ? { rival: true } : {}) }].slice(-40); if (broken) p.sour = Math.min(20, (p.sour || 0) + broken * 1.5);
  delete p.binds; let tied = [];
  if (w.now) { p.term = Math.min(1e4, (p.term || 0) + 1); if (was && !was.rival) p.office = { ...p.office, until: p.next }; else delete p.office; }
  else {
    delete p.term; tied = (w.plan || []).filter(x => !unfit(state, { op: 'is', ...x })).slice(0, 3).map(x => ({ id: p.seq++, ...x, op: x.op || 'is', until: p.next, by: 'vote' })); if (tied.length) p.binds = tied;
    if (!w.who) p.office = { name: w.name, until: p.next, rival: true }; else if (w.owner) delete p.office; else p.office = { id: w.who, name: w.name, until: p.next }; game.decree(() => { for (const b of tied) impose(game, b); }); state.approval = Math.round((state.approval + 60) / 2 * 10) / 10;
  }
  for (const k of ['runners', 'polls', 'promises']) delete p[k]; if (p.groups) { p.groups = p.groups.filter(g => g.state === 'open'); if (!p.groups.length) delete p.groups; } if (p.questions) { p.questions = p.questions.filter(q => q.state === 'called'); if (!p.questions.length) delete p.questions; }
  if (p.seq > 5e5) p.seq = 1 + Math.max(0, ...[...(p.binds || []), ...(p.groups || []), ...(p.questions || [])].map(q => q.id));
  const pct = `${elide(Math.round(share)).replace(/^(il |l'|lo )/, '')}%`; news(sim, { type: 'vote', tone: w.now ? 'good' : 'neutral', headline: w.now ? `Elezioni: ${w.name} resta al governo, ${pct}` : `Elezioni: vince ${w.name}, ${pct}`, body: w.now ? `Confermato dal voto. Ha votato ${elide(Math.round(went))}% della città.` : `${tied.length ? `Vincola: ${tied.map(b => low(choiceText(b))).join('; ')}. ` : ''}${w.who ? 'Da oggi governa: conti, tetti e proposte passano da qui.' : 'Il sindaco resta alla scrivania, dentro quel programma.'}` });
}
export { ACTIVE, ANSWER, WORK };

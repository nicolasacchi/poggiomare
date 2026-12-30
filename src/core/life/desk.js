// The mayor's desk and the switches of the second group (docs/VITA2.md, 2 and 5). One question at a time for the whole city, whoever asks it: the six systems put their matters here, the old proposals
// (src/core/sim/offers.js) and the committees of politics ask whether there is room. State in state.desk, which exists as long as one of the six systems does. Finished: builders only use it.
//
//   put(sim, m)        a system asks something: { kind, at?, data?, note?, urgency? }. false: not now, and nothing is kept
//   free(sim)          is there room for a new proposal, a committee, an offer of a company?      calm(sim)   nothing urgent open or waiting: a blow may come
//   lean(sim)          the city is saving: every setting works as its cheapest                   thank(sim, v)   goodwill given or taken by one of the six
//   answered in the file of the system:   kinds[kind] = { card(game, m), answer(sim, m, choice), valid?(sim, m), needs?: ['at', 'cost'], dept?(game, m), urgency?, rest? }
import { FEATURES, changed, laid, bareBuildings } from './index.js';
import { SYSTEMS, SHAPES } from './shapes.js';
import { KINDS, TERMS, secret } from './desk-kinds.js';
import { clean } from './shape.js';
import { cleanLabel } from './words.js';
import { clamp } from '../sim/util.js';

export const ready = true;
export const commands = {
  matters: { dept: 'all' }, set_life: { dept: 'owner' },
  // sealed: what is for one office only is answered by it or by nobody: a proposal would show everybody the choice and its price
  answer_matter: { dept: (game, i) => { const m = open(game.state); return m && m.id === i.id ? deptOf(game, m) || 'sindaco' : 'sindaco'; }, sealed: (game, i) => { const m = open(game.state); return !!m && m.id === i.id && secret(m.kind); }, danger: (game, i) => { const m = open(game.state); return m?.id === i.id && !!card(game, m)?.choices.find(q => q.id === i.choice)?.loan; } }, // danger: with a loan, a program waits for a person
};
const YEAR = 360, MONTH = 30, YOUNG = 720, VOTE = 30, BUSY = 5, FULL = 12, SOON = 30, KEPT = 24, NAMES = 48, WAIT = 6, FEWEST_RED = 2, ENOUGH_BLACK = 6, STAND = [-12, 10];
/** Row of the budget that pays for what a system asks. */
const ROW = { times: 'times', wear: 'wear', margins: 'margins', legality: 'legality', country: 'country', vocation: 'vocation' };
export { SYSTEMS, KINDS };

// ------------------------------------------------------------------------------------------------ what is there
const open = state => state.desk?.open ?? null, day = sim => sim.state.totalDays;
/** Is one of the six on? */
export const running = state => state.desk !== undefined;
/** The rules of a kind: the common table, with what its system says of its own. null: nobody asks this any more. */
export function kindOf(name) { const base = Object.hasOwn(KINDS, name) ? KINDS[name] : null, of = base?.of ?? SYSTEMS.find(k => Object.hasOwn(FEATURES[k].kinds || {}, name)), K = of && FEATURES[of].kinds; if (!K || !Object.hasOwn(K, name)) return null; return { rest: 0, urgency: 1, ...base, ...K[name], of }; }
/** Does the question still make sense? What it is about may go at any moment of the day, and with the calendar stopped nobody clears the desk: asked before every use of `card` and `dept`. */
const stands = (sim, m) => { const K = kindOf(m.kind); return !!K && sim.state[K.of] !== undefined && whole(K, m) && (!K.valid || K.valid(sim, m) !== false); };
/** Has the matter all that its kind reads (`needs`)? A save may have lost it. */
const whole = (K, m) => (K.needs || []).every(k => (k === 'at' ? !!m.at : k === 'note' ? !!m.note : m.data !== undefined && Object.hasOwn(m.data, k)));
/** The department that answers. */
export function deptOf(game, m) { const K = kindOf(m.kind), d = K?.dept; return typeof d !== 'function' ? d ?? 'sindaco' : stands(game.sim, m) ? d(game, m) : 'sindaco'; }
export const matterRule = (game, id) => commands.answer_matter.dept(game, { id });
/** Only who may answer reads what it is about. */
export const isPrivate = m => secret(m.kind);
/** Committees that wait for a yes or a no. The one place where the desk looks at politics. */
export const committees = state => (state.politics?.groups || []).filter(g => (g.state ?? 'open') === 'open' && !g.yes);
/** The old proposals on the table. With a desk one at a time, the help of the region before the others, and none beside a card: the others wait and lose no day. */
export function offers(state) { const l = state.offers || []; if (!state.desk) return l; if (open(state)) return []; const o = l.find(q => q.kind === 'rescue') ?? l[0]; return o ? [o] : []; }
/** How many things wait for an answer now: the sign in the bar. */
export const waiting = state => (open(state) ? 1 : 0) + offers(state).length;
/** Days to the end of the open card. */
export const daysLeft = (state, m = open(state)) => (m ? Math.max(0, m.until - state.totalDays) : 0);

export function free(sim) { const { state } = sim, d = state.desk; if (!d) return true; return !d.open && !d.queue?.length && !state.offers.length && !committees(state).length && day(sim) - (d.last ?? -1e6) >= TERMS.gap[1]; }
export function calm(sim) { const d = sim.state.desk; return !d || ![d.open, ...(d.queue || [])].some(m => m && m.urgency > 1); }
/** A card of any sort has been laid: it counts for the pause and for the year. */
export function noted(sim) { const d = sim.state.desk, t = day(sim); if (!d) return; d.last = t; (d.asked ??= []).push(t); while (d.asked.length > 12) d.asked.shift(); }
/** For everything that asks outside the desk (old proposals, committees of politics): make() gives birth to it and returns it, or nothing. With a desk only when there is room, and it counts as a card; without, as always. */
export function asCard(sim, make) { if (!free(sim)) return null; const r = make(); if (r) noted(sim); return r ?? null; }
/** Days since a system asked something, 1e6 if never: J wants 180 between two of its own. */
export function since(sim, of) { const d = sim.state.desk, t = day(sim); let last = -1e6; for (const m of [d?.open, ...(d?.queue || [])]) if (m?.of === of) return 0; for (const k in d?.rest || {}) if (kindOf(k)?.of === of) last = Math.max(last, d.rest[k].day); return last < 0 ? 1e6 : t - last; }
/** In the thirty days before a vote, and while people are voting, nobody asks what can wait. */
function voting(state) { const p = state.politics; if (!p?.on) return false; const left = p.next - state.totalDays; return left >= 0 && left <= VOTE || (p.questions || []).some(q => q.state === 'called'); }

// ------------------------------------------------------------------------------------------------ to ask
/** Years a kind rests before it can come back, with what was left without an answer. A month at least, also for what has no rest of its own: ten tired bridges are not ten cards in a row. */
function resting(sim, name, K) { const r = sim.state.desk.rest?.[name]; if (!r) return false; return day(sim) - r.day < Math.max(SOON, (r.years ?? K.rest) * YEAR * (sim.state.difficulty === 'easy' ? 1.5 : 1) * Math.min(4, 2 ** r.blank)); }
/** The first to go when there is no room: the least urgent, and of those the newest. */
const lowest = q => q.reduce((a, o) => (o.urgency < a.urgency || o.urgency === a.urgency && (o.born > a.born || o.born === a.born && o.id > a.id) ? o : a));
/** A card nobody can answer, or a silence that costs money, is a mistake of who wrote it: better seen the first time it is asked. */
function sound(kind, c) { const l = c?.choices, d = Array.isArray(l) && l.find(q => q.id === c.def); if (!c?.title || !c.text || !d || l.length > 4 || new Set(l.map(q => q.id)).size !== l.length || l.some(q => (q.price ?? 0) < 0 || !Number.isFinite(q.price ?? 0)) || d.price > 0 || d.allowed === false) throw new Error(`the card ${kind} is not sound: up to four choices, each with its id, a default among them that is allowed and free`); }
/** m: { kind, at: { x, y } in places, data: { name: whole number }, note }. The urgency is that of the kind unless the matter says another. */
export function put(sim, m) {
  const { state } = sim, d = state.desk, K = kindOf(m.kind); if (!d || !K || state[K.of] === undefined || state.over) return false; const t = day(sim), urgency = m.urgency ?? K.urgency, q = d.queue ??= [];
  if (d.open?.kind === m.kind || q.some(o => o.kind === m.kind) || resting(sim, m.kind, K)) return false;
  if (urgency < 3 && (t < YOUNG || t - (d.since?.[K.of] ?? 0) < YOUNG)) return false;
  const low = q.length >= WAIT ? lowest(q) : null; if (low && low.urgency >= urgency) return false;
  const made = clean({ id: d.next, kind: m.kind, of: K.of, born: t, until: 0, urgency, at: m.at, data: m.data, note: m.note }, SHAPES.desk.may.open, sim.world); if (!made) throw new Error(`the matter ${m.kind} does not fit its shape`);
  if (!whole(K, made)) throw new Error(`the matter ${m.kind} lacks what it needs: ${K.needs}`); if (K.valid && K.valid(sim, made) === false) return false; sound(m.kind, K.card(sim.game, made)); if (low) q.splice(q.indexOf(low), 1);
  d.next = d.next >= 999999 ? 1 : d.next + 1; q.push(made); return true;
}

// ------------------------------------------------------------------------------------------------ the step of the day
/** The last thing of the day: what is over closes with its default, what makes no sense any more goes, the next one is laid. Then the settings are read again if something has answered. */
export function daily(sim) {
  const { state } = sim, d = state.desk; if (!d || state.over) return; const t = day(sim), q = d.queue ??= [], moved = new Set();
  if (d.open && !stands(sim, d.open)) { const m = d.open; delete d.open; rest(sim, m, null, 0); tell(sim, 'gone', m); }
  if (d.open && d.open.until <= t) { moved.add(d.open.of); byDefault(sim, d.open); }
  for (const m of q.slice()) if (!q.includes(m)) continue; else if (!stands(sim, m)) q.splice(q.indexOf(m), 1); else if (t - m.born >= TERMS.wait[m.urgency]) { moved.add(m.of); byDefault(sim, m, true); }
  const next = q.slice().sort((a, b) => b.urgency - a.urgency || a.born - b.born || a.id - b.id).find(m => may(sim, m));
  if (next) {
    q.splice(q.indexOf(next), 1); if (d.open) stepBack(sim); // what can wait steps back, and its days begin again
    d.open = next; next.until = t + TERMS.open[next.urgency]; noted(sim); tell(sim, 'open', next);
  } else if (d.open && d.open.urgency < 3 && state.offers.some(o => o.kind === 'rescue')) stepBack(sim); // the help of the region comes before everything
  const seen = offers(state); for (const o of state.offers) if (!seen.includes(o)) o.expires++;
  if (moved.size) changed(sim.game, [...SYSTEMS.filter(k => moved.has(k)), 'desk']);
}
/** The open card back in the queue, which never holds more than its shape: a longer one would be cut by the save, and the city opened again would be another. */
function stepBack(sim) { const d = sim.state.desk, q = d.queue; q.push({ ...d.open, until: 0, born: day(sim) }); delete d.open; while (q.length > WAIT) q.splice(q.indexOf(lowest(q)), 1); }
/** May this one be laid today? Twelve cards in a year are the most, whatever happens: the thirteenth waits its days and goes as it says. */
function may(sim, m) {
  const { state } = sim, d = state.desk, t = day(sim), year = (d.asked || []).filter(a => t - a < YEAR).length; if (year >= FULL) return false; if (m.urgency === 3) return !d.open || d.open.urgency < 3;
  if (d.open || state.offers.length || committees(state).length || voting(state) || t - (d.last ?? -1e6) < TERMS.gap[m.urgency]) return false; return m.urgency === 2 || year < BUSY;
}
function byDefault(sim, m, unseen = false) {
  const K = kindOf(m.kind), card = K.card(sim.game, m), c = card.choices.find(q => q.id === card.def) ?? card.choices[0]; close(sim, m); K.answer(sim, m, c.id, { byDefault: true });
  past(sim, m, c, 'default'); rest(sim, m, true); tell(sim, 'default', m, { choice: c.id, label: c.label, then: c.then, title: card.title, unseen });
}
function close(sim, m) { const d = sim.state.desk; if (d.open?.id === m.id) delete d.open; else { const k = d.queue.findIndex(q => q.id === m.id); if (k >= 0) d.queue.splice(k, 1); } } // in place: the step of the day is walking through it
function past(sim, m, c, by, who) { const l = sim.state.desk.past ??= []; l.push({ id: m.id, kind: m.kind, day: day(sim), choice: c.id, by, ...(who ? { who: cleanLabel(who, 40) } : {}), label: cleanLabel(c.label, 60) }); while (l.length > KEPT) l.shift(); }
/** blank: true after a silence, false after an answer, null when nobody could answer. */
function rest(sim, m, blank, years) {
  const d = sim.state.desk, r = d.rest ??= {}, t = day(sim); r[m.kind] = { day: t, blank: blank === false ? 0 : Math.min(3, (r[m.kind]?.blank || 0) + (blank ? 1 : 0)), ...(years === undefined ? {} : { years: clamp(years, 0, 100) }) };
  const names = Object.keys(r); if (names.length > NAMES) delete r[names.reduce((a, k) => (r[k].day < r[a].day ? k : a))];
}
/** For the logbook, the brake of the server and the page. A private matter is told without its title. */
function tell(sim, op, m, more = {}) { const { title, label, then, choice, ...rest } = more, hide = secret(m.kind, op !== 'open' && op !== 'gone'); sim.game.emit('matter', { op, id: m.id, kind: hide ? 'private' : m.kind, of: hide ? undefined : m.of, urgency: m.urgency, until: m.until, ...(hide ? {} : { title: title ?? titleOf(sim.game, m), label, then, choice, ...(m.at ? { x: m.at.x, y: m.at.y } : {}) }), ...rest }); }
const titleOf = (game, m) => { const K = kindOf(m.kind); return K && stands(game.sim, m) ? K.card(game, m).title : K?.name; };

// ------------------------------------------------------------------------------------------------ the card, the answer
/** The open card in full: { id, kind, of, urgency, until, left, dept, at, title, text, choices, def }, or null, also when what it was about is gone. Only for who may read it (isPrivate). */
export function card(game, m = open(game.state)) { if (!m || !stands(game.sim, m)) return null; const K = kindOf(m.kind), c = K.card(game, m); return { id: m.id, kind: m.kind, of: m.of, urgency: m.urgency, until: m.until, left: daysLeft(game.state, m), dept: deptOf(game, m), private: isPrivate(m), ...(m.at ? { at: { ...m.at } } : {}), title: c.title, text: c.text, def: c.def, choices: c.choices.map(q => ({ price: 0, yearly: 0, allowed: true, ...q })) }; }
/** Answers the open card. preview: only says what it costs. who: the name of who answers, for who comes second. There is no way back. */
export function answer(game, id, choice, { preview = false, who } = {}) {
  const { state, sim } = game, d = state.desk, m = open(state), no = error => ({ ok: false, error }); if (state.over) return no('La partita è finita');
  if (!m || m.id !== id) { const p = (d?.past || []).findLast(q => q.id === id); return no(p ? (p.by === 'person' ? `Ha già risposto ${p.who || 'qualcuno della città'}.` : 'Il termine è passato: è andata come diceva la carta.') : d?.queue?.some(q => q.id === id) ? 'Questa domanda aspetta ancora il suo turno.' : 'Questa domanda non è più sulla scrivania.'); }
  const K = kindOf(m.kind); if (!stands(sim, m)) return no('Questa domanda non ha più senso: la città è cambiata.');
  const c = card(game).choices.find(q => q.id === choice); if (!c) return no('Questa risposta non c’è tra le scelte.'); if (!c.allowed) return no(c.why || 'Questa risposta adesso non si può dare.');
  const cost = state.sandbox || state.editor ? 0 : Math.round(c.price || 0); if (cost > 0 && cost > state.funds) return no('Fondi insufficienti'); if (preview) return { ok: true, cost, yearly: c.yearly, choice: c, preview: true };
  const title = titleOf(game, m), r = K.answer(sim, m, choice, { byDefault: false }); if (typeof r === 'string') return no(r);
  if (cost) sim.charge(ROW[m.of], cost); close(sim, m); past(sim, m, c, 'person', who); rest(sim, m, false, r?.rest); changed(game, [m.of, 'desk']); tell(sim, 'answered', m, { choice: c.id, label: c.label, title }); return { ok: true, cost, yearly: c.yearly, choice: c };
}

// ------------------------------------------------------------------------------------------------ money short, goodwill
/** «In economia»: two months in the red and every setting works as its cheapest; six in the black and all is as it was chosen. Systems read this, never the red themselves. */
export const lean = sim => !!sim.state.desk?.thrift?.on;
/** Once a month, after the accounts of the month are closed. */
export function* month(sim) {
  const { state } = sim, t = state.desk.thrift ??= { on: false, red: 0, black: 0 }, red = !state.sandbox && state.funds < 0, was = t.on; t.red = red ? Math.min(999, t.red + 1) : 0; t.black = red ? 0 : Math.min(999, t.black + 1);
  t.on = was ? t.black < ENOUGH_BLACK : t.red >= FEWEST_RED; if (t.on === was) return; if (t.on) t.since = state.totalDays; else delete t.since; changed(sim.game, [...SYSTEMS.filter(k => state[k] !== undefined), 'desk']); /* every setting is read again, streets included */ news(sim, t.on ? 'lean' : 'leanOver', {}, t.on ? 'bad' : 'good');
}
/** A line in the paper that does not touch the chance of the city: Newspaper draws its words with sim.rng, and with a system on the weather must stay that of the seed. */
export function news(sim, type, data, tone) { const s = sim.rng.s; try { return sim.report(type, data, tone); } finally { sim.rng.s = s; } }
/** Goodwill from one of the six. What still stands of it is kept between -12 and +10: what goes over is lost. */
export function thank(sim, v) { const d = sim.state.desk; if (!d || !v) return 0; const now = d.thanks || 0, to = clamp(now + v, Math.min(now, STAND[0]), Math.max(now, STAND[1])), given = to - now; d.thanks = to; sim.goodwill += given; return given; }
/** After the poll, where all goodwill fades. */
export function polled(sim) { const d = sim.state.desk; if (d?.thanks) d.thanks = sim.state.population > 0 && Math.abs(d.thanks) > 1e-6 ? d.thanks * 0.94 : 0; }

// ------------------------------------------------------------------------------------------------ switches
/** The six a city may have now: those that are ready. */
export const offered = () => SYSTEMS.filter(k => FEATURES[k].ready);
function start(game, k, later) {
  const S = game.state, slot = clean(FEATURES[k].begin(game, { later }), SHAPES[k], game.world); if (slot === undefined) throw new Error(`the first slot of ${k} does not fit its shape`);
  S[k] = slot; const d = S.desk ??= { next: 1 }; (d.since ??= {})[k] = S.totalDays; if (k === 'country') laid(game, true);
}
/** For Game.create: the systems of a new city. */
export function founded(game, list) { if (Array.isArray(list)) for (const k of SYSTEMS) if (list.includes(k) && FEATURES[k].ready) start(game, k, false); }
/** Why this switch cannot be touched now, in Italian, or null. */
export function stuck(state, system, on) {
  if (!SYSTEMS.includes(system) || !FEATURES[system].ready) return 'Questa parte della città non c’è.'; if (state.over) return 'La partita è finita'; if (state.challenge) return 'In una sfida le regole sono uguali per tutti: qui non si accende e non si spegne niente.'; if (state.editor) return 'Nell’editor del terreno la città non c’è ancora.';
  if ((state[system] !== undefined) === !!on) return on ? 'È già acceso.' : 'È già spento.'; const t = state.desk?.turned, left = t === undefined ? 0 : MONTH - (state.totalDays - t); return left > 0 ? `Un cambio al mese: il prossimo tra ${left === 1 ? 'un giorno' : `${left} giorni`}.` : null;
}
/** What goes when a system is switched off, in sentences. */
export function leaving(game, system) { const d = game.state.desk, l = [...(FEATURES[system].leaving?.(game) || [])], n = [d?.open, ...(d?.queue || [])].filter(m => m?.of === system).length; if (n) l.push(n === 1 ? 'La domanda che aspetta risposta sparisce dalla scrivania.' : `Le ${n} domande che aspettano spariscono dalla scrivania.`); l.push('Gli edifici già costruiti restano, le voci del bilancio e i dati raccolti se ne vanno.'); return l; }
/** Switches a system on or off in a city that lives. No undo. */
export function turn(game, system, on) {
  const S = game.state, why = stuck(S, system, on); if (why) return { ok: false, error: why };
  if (on) start(game, system, true); else {
    FEATURES[system].end?.(game); delete S[system]; bareBuildings(game); if (system === 'country') laid(game, false); const d = S.desk;
    if (!SYSTEMS.some(k => S[k] !== undefined)) delete S.desk; else { if (d.open?.of === system) delete d.open; d.queue = (d.queue || []).filter(m => m.of !== system); delete d.since?.[system]; for (const k in d.rest || {}) if ((KINDS[k]?.of ?? kindOf(k)?.of ?? system) === system) delete d.rest[k]; }
  }
  if (S.desk) S.desk.turned = S.totalDays; changed(game, system); return { ok: true };
}

// ------------------------------------------------------------------------------------------------ save
/** Called for a save, after the slots of the six: a matter of a system that is not there goes. Whether there should be a desk at all is decided by cleanLife. */
export function check(d, { state }) {
  const mine = m => { const K = kindOf(m.kind); return state[m.of] !== undefined && (Object.hasOwn(KINDS, m.kind) ? KINDS[m.kind].of === m.of : !!K && K.of === m.of) && (!K || whole(K, m)); }, t = state.totalDays; let top = 0; if (d.open && (!mine(d.open) || d.open.until > t + TERMS.open[d.open.urgency])) delete d.open;
  if (d.queue) d.queue = d.queue.filter(m => mine(m) && m.id !== d.open?.id && m.born <= t); for (const m of [d.open, ...(d.queue || []), ...(d.past || [])]) if (m) top = Math.max(top, m.id); if (d.next <= top) d.next = Math.min(999999, top + 1);
  if (d.asked) d.asked = d.asked.filter(a => a <= t); if (d.last > t) delete d.last; if (d.turned > t) delete d.turned; for (const k in d.rest || {}) if (d.rest[k].day > t) delete d.rest[k]; for (const k in d.since || {}) if (state[k] === undefined || d.since[k] > t) delete d.since[k]; return d;
}

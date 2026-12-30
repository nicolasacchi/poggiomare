// B - Elezioni: political life told in full, for the window and for the command `politics` alike: both read this, so they can never say two different things. Pure; the page calls it on what it has.
import { ISSUES } from '../sim/approval.js';
import { METRICS } from '../scenarios.js';
import { dateOf, officeOf, whenText, unfitCity, SEASON, LAST_CALL, LAST_PROMISE, LAST_ASK, ASK_REST } from './politics.js';
import { choiceText } from './politics-choices.js';
import { record } from './politics-vote.js';
import { calling, speech, CAUSE } from './politics-words.js';
import { askText } from './politics-groups.js';
import { MEASURES, amount, bold, known, least, open, promiseText, reached, valueOf } from './politics-measures.js';

const words = l => (l || []).map(id => ISSUES[id] || id);
/** me: { id, governs, owner } of who is looking, when it is known. guest: the city is only visited, and its accounts are not known. measures: also what may be promised, which reads the whole map. */
export function view(game, { me = null, measures = false, guest = !!game.visit } = {}) {
  const { state: s } = game, p = s.politics, today = s.totalDays; if (!p) return { on: false, used: false, ...(unfitCity(s) ? { why: unfitCity(s) } : {}) };
  const past = (p.past || []).slice().reverse().map(q => ({ year: q.year, name: q.name, share: q.share, turnout: q.turnout, confirmed: !q.rival, ...(q.rival ? { rival: true } : {}) })); if (!p.on) return { on: false, used: true, past, ...(unfitCity(s) ? { why: unfitCity(s) } : {}) };
  const office = officeOf(s), left = Math.max(0, p.next - today), date = dateOf(s, p.next), season = left <= SEASON, runners = (p.runners || []).slice().sort((a, b) => !!b.now - !!a.now || (b.poll || 0) - (a.poll || 0) || a.id - b.id), name = id => runners.find(r => r.id === id)?.name, r = record(p);
  const mine = runners.find(q => me && (q.who === me.id || q.owner && me.owner)), open3 = (p.promises || []).filter(q => q.state === 'open').length;
  return {
    on: true, programs: !!p.programs, governs: office && !office.rival ? { name: office.name, ...(office.id?.[0] === 'k' ? { program: true } : {}) } : { name: s.mayor }, ...(office?.rival ? { programme_of: office.name } : {}),
    next: { days: left, month: date.month + 1, year: date.year, text: whenText(s, p.next) }, polls_from: season ? null : whenText(s, p.next - SEASON),
    city_reasons: (s.poll?.issues || []).slice(0, 5).map(q => q.label || ISSUES[q.id]),
    areas: (p.polls || []).map(a => ({ name: a.name, people: Math.round(a.people || 0), mood: Math.round(a.mood), ahead: name(a.lead) || null, share: a.share, for_you: !!runners.find(q => q.id === a.lead)?.now, reasons: words(a.why), ...(a.at ? { x: a.at.x, y: a.at.y } : {}) })),
    candidates: runners.map(q => { const t = q.now || q.who ? null : speech(q, s, guest); return { name: q.name, ...(q.trait ? { trait: q.trait } : {}), ...(q.now ? { governs: true } : {}), ...(q.program ? { program: true } : {}), ...(q === mine ? { you: true } : {}), ...(calling(q) ? { who: calling(q) } : {}), poll: q.poll ?? null, ...(t ? { says: `${t.open} ${t.about} ${t.end}`, still_true: t.still } : {}), programme: (q.plan || []).map(choiceText) }; }), margin: 3,
    promises: (p.promises || []).map(q => { const now = q.now ?? q.start ?? 0, ok = reached(q, now), way = Math.abs(q.value - (q.start ?? now)), gone = Math.abs(now - (q.start ?? now)); return { id: q.id, text: promiseText(q), state: q.state, today: amount(q.metric, now), start: amount(q.metric, q.start ?? now), done: ok, way: ok ? 1 : (q.op === '>=' ? now < (q.start ?? now) : now > (q.start ?? now)) || !way ? 0 : Math.min(0.99, Math.round(gone / way * 100) / 100) }; }),
    can_promise: open3 < 3 && left > LAST_PROMISE, promise_until: whenText(s, p.next - LAST_PROMISE), can_stand: left > LAST_CALL, stand_until: whenText(s, p.next - LAST_CALL),
    groups: (p.groups || []).slice().sort((a, b) => (b.state === 'open') - (a.state === 'open') || b.id - a.id).map(g => ({ id: g.id, name: g.name, about: CAUSE[g.cause] || g.cause, asks: askText(g.ask || {}, { world: game.world }), signatures: Math.round(g.signs), state: g.state, promised: !!g.yes, days: Math.max(0, g.until - today), until: whenText(s, g.until), policy: !!g.ask?.kind, ...(g.ask?.build ? { build: g.ask.build } : {}), ...(g.at ? { x: g.at.x, y: g.at.y } : {}) })),
    referendums: (p.questions || []).map(q => ({ id: q.id, text: choiceText({ op: 'is', ...q }), by: q.by === 'group' ? (p.groups || []).find(g => g.id === q.group)?.name || 'un comitato' : 'chi governa', state: q.state, when: whenText(s, q.day), days: Math.max(0, q.day - today), ...(q.yes !== undefined ? { yes: q.yes } : {}) })),
    can_ask: left > LAST_ASK && !(p.questions || []).some(q => q.state === 'called' || q.by === 'mayor' && q.day > today - ASK_REST),
    bound: (p.binds || []).filter(b => b.until > today).map(b => ({ id: b.id, text: choiceText(b), by: b.by === 'vote' ? 'elezioni' : 'referendum', until: whenText(s, b.until) })),
    record: { kept: r.kept, broken: r.broken + r.dropped + r.word, long_in_office: r.worn, still: r.still, ...(p.still > 12 ? { still_months: p.still } : {}), asked: r.asked }, past,
    ...(measures ? { measures: Object.keys(MEASURES).filter(k => known(game, k)).map(k => { const v = valueOf(game, k); return open(k, v) ? { metric: k, name: METRICS[k].label, today: v, shown: amount(k, v), op: MEASURES[k].way, serious_from: least(k, v), bold: bold(k, v) } : null; }).filter(Boolean) } : {}),
  };
}

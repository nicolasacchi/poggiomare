// B - Elezioni: how a part of the city leans, how it votes, what a poll says. One way of counting for the poll, the vote and the referendum (docs/VITA.md, 4.2, 4.4, 4.5).
import { clamp } from '../sim/util.js';
import { appeal, offers, relief, priceOf, programme } from './politics-choices.js';
import { newName, newTrait, TRAITS } from './politics-words.js';

/** Calibrated with scripts/politics_run.mjs; the results are in docs/VITA.md 4.9. */
export const TUNE = { centre: 58.5, slope: 44, low: 0.08, high: 0.92, kept: 4, broken: 7, dropped: 3.5, met: 6, refused: 4, crowd: 9, term: 2, worn: 8, still: 0.6, asleep: 14, wait: 12, useful: 2.5 };
/** What is remembered of who governs, the same everywhere: { kept, broken, dropped, word, term } in points. word: a yes given to a committee and not kept. still: a town hall that has opened no work for more than a year. */
export function record(p) {
  const l = p.promises || [], n = s => l.filter(q => q.state === s).length, word = (p.groups || []).filter(g => g.state === 'refused' && g.yes).length, asked = (p.questions || []).filter(q => q.by === 'mayor' && q.state === 'passed').length;
  return { kept: n('kept') * TUNE.kept, broken: -n('broken') * TUNE.broken, dropped: -n('dropped') * TUNE.dropped, word: -word * TUNE.broken, asked: Math.min(1, asked) * 2, worn: -Math.min(TUNE.worn, (p.term || 0) * TUNE.term), still: -Math.min(TUNE.asleep, Math.max(0, (p.still || 0) - TUNE.wait) * TUNE.still) };
}
/** Points of who governs in an area: the mood of its people, what is remembered everywhere, and the committees that live there. */
export function leanOf(p, area, at, r = record(p)) {
  let v = area.mood; for (const k in r) v += r[k]; let near = 0; for (const g of p.groups || []) { if (!g.at || at(g.at.x, g.at.y) !== area.id) continue; if (g.state === 'met') near += TUNE.met; else if (g.state === 'refused' && !g.yes) near -= TUNE.refused; } return v + clamp(near, -TUNE.crowd, TUNE.crowd);
}
export const turnout = mood => clamp(0.5 + 0.35 * Math.abs(mood - 50) / 35, 0.5, 0.85);
/** Reasons that belong to a department: a member who stands answers for the one he holds. */
const OF_DEPT = { piano: ['homes', 'rent', 'rules', 'heritage'], strade: ['traffic', 'commute', 'lines'], energia: ['power', 'network'], acqua: ['water', 'waste'], servizi: ['health', 'school', 'crime', 'fire', 'disaster'], verde: ['leisure', 'pollution', 'heat'], sindaco: ['taxes', 'jobs', 'strikes'] };
/** How much of the votes against who governs go to this candidate, in parts. The power gathers them around whoever has the most to say there: people do not like to waste a vote. */
function pull(state, r, area) {
  let v = 0.35 + Math.max(0, appeal(state, r.plan || [], area.why)); for (const d of r.depts || []) { const mine = OF_DEPT[d]; if (!mine) continue; v *= mine.some(id => area.why.slice(0, 3).includes(id)) ? 0.75 : 1.2; } return v ** TUNE.useful;
}
/** Shares of an area, one for each runner, that sum to 1. The one with `now` governs. */
export function shares(state, p, area, at, r) {
  const l = p.runners, k = l.findIndex(q => q.now), lean = leanOf(p, area, at, r), mine = k < 0 ? 0 : l.length === 1 ? 1 : clamp(0.5 + (lean - TUNE.centre) / TUNE.slope, TUNE.low, TUNE.high), w = l.map((q, i) => (i === k ? 0 : pull(state, q, area))), all = w.reduce((a, b) => a + b, 0); return l.map((_, i) => (i === k ? mine : (1 - mine) * w[i] / all));
}
/** Whole votes: the largest remainders take what is left, so that the sum is the number of those who went. */
function whole(total, parts) { const v = parts.map(s => Math.floor(total * s)), left = parts.map((s, k) => [total * s - v[k], k]).sort((a, b) => b[0] - a[0] || a[1] - b[1]); let k = total - v.reduce((a, b) => a + b, 0); for (const [, i] of left) { if (k-- <= 0) break; v[i]++; } return v; }
/** The count: { areas: [{ id, name, people, x, y, why, votes: [one for each runner] }], sum: [votes], total, people, won: index }. A tie goes to who governs. */
export function count(state, p, { list, at }) {
  const r = record(p), areas = list.map(a => ({ id: a.id, name: a.name, people: a.people, x: a.x, y: a.y, why: a.why, votes: whole(Math.round(a.people * turnout(a.mood)), shares(state, p, a, at, r)) })), sum = p.runners.map((_, k) => areas.reduce((t, a) => t + a.votes[k], 0)); let won = Math.max(0, p.runners.findIndex(q => q.now)); sum.forEach((v, k) => { if (v > sum[won]) won = k; });
  return { areas, sum, total: sum.reduce((a, b) => a + b, 0), people: list.reduce((t, a) => t + a.people, 0), won };
}
/** What the poll says of each area; the error of the season is in `tilt` of who governs, the same for every area and every month. */
export function poll(state, p, { list, at }) {
  const r = record(p), k = p.runners.findIndex(q => q.now), off = (p.runners[k]?.tilt || 0) / 100; let all = 0; const sum = p.runners.map(() => 0), polls = list.slice(0, 64).map(a => {
    const s = shares(state, p, a, at, r); if (k >= 0 && s.length > 1) { const mine = clamp(s[k] + off, 0.03, 0.97), f = (1 - mine) / Math.max(1e-9, 1 - s[k]); s.forEach((v, i) => { s[i] = i === k ? mine : v * f; }); } const m = Math.round(a.people * turnout(a.mood)); all += m; s.forEach((v, i) => { sum[i] += v * m; });
    let lead = Math.max(0, k); s.forEach((v, i) => { if (v > s[lead]) lead = i; }); return { area: a.id, name: a.name, people: a.people, mood: a.mood, why: a.why, lead: p.runners[lead].id, share: Math.round(s[lead] * 100), at: { x: a.x, y: a.y } };
  }); p.polls = polls; p.runners.forEach((q, i) => { q.poll = all ? Math.round(1000 * sum[i] / all) / 10 : undefined; if (q.poll === undefined) delete q.poll; });
}
/** The yes of the city to a choice, 0..100. mayor: did who governs ask for it? People look at what it does for their reasons, at what it costs the town, and a little at who is asking. */
export function yes(sim, p, c, { list }, mayor) {
  const { state } = sim, dear = clamp(priceOf(sim, c) / Math.max(500, sim.lastIncome) * 4, -0.4, 0.5), poor = state.funds < 0 ? 1.6 : 1, lift = (relief(state, c).taxes || 0) * 14; let all = 0, sum = 0;
  for (const a of list) { const m = Math.round(a.people * turnout(a.mood) * 0.8), v = clamp(50 + 34 * appeal(state, [c], a.why) + lift - 24 * dear * poor + (mayor ? (a.mood - 50) * 0.3 : (50 - a.mood) * 0.2 + 6), 4, 96); all += m; sum += v * m; } return all ? Math.round(sum / all * 10) / 10 : 0;
}


/** A year before the vote: who governs, and two or three who want his place, each for a reason that is there today. office: who governs, if not the owner. others: members who are already standing: they come before the rivals of the game. */
export function campaign(sim, p, { list }, office, others = []) {
  const { state, rng } = sim, tilt = Math.round((rng.next() * 6 - 3) * 10) / 10, me = { id: p.seq++, name: office && !office.rival ? office.name : state.mayor, now: true, tilt, ...(office?.id ? { who: office.id, ...(office.id[0] === 'k' ? { program: true } : {}) } : {}) };
  const ways = offers(state).map(c => relief(state, c)), able = id => id !== 'promises' && ways.some(r => r[id] > 0.2); // nobody stands for a thing he could do nothing about
  const city = (state.poll?.issues || []).filter(q => able(q.id)).map(q => ({ id: q.id, w: q.weight })), worst = [...list].sort((a, b) => a.mood - b.mood || b.people - a.people)[0], about = [];
  if (city[0]) about.push({ id: city[0].id }); const local = worst?.why.find(id => id !== about[0]?.id && able(id)); if (local) about.push({ id: local, place: worst.name }); for (const q of city.slice(1)) if (!about.some(a => a.id === q.id)) about.push({ id: q.id }); while (about.length < 2) about.push({ id: null });
  const many = state.population >= 12000 && about.length > 2 ? 3 : 2, seats = Math.min(many, 5 - others.length), taken = [me.name, ...others.map(r => r.name)], traits = [], plans = [], out = [me, ...others], weights = Object.fromEntries(city.map(q => [q.id, q.w]));
  about.slice(0, Math.max(0, seats)).forEach((a, k) => {
    const back = k === 0 && office?.rival ? office : null, trait = back?.trait && TRAITS[back.trait] ? back.trait : newTrait(rng, a.id, traits), name = back ? back.name : newName(rng, taken); taken.push(name); traits.push(trait); // who won last time asks for it again
    const mine = { ...weights }; if (a.id) mine[a.id] = Math.max(1, ...Object.values(weights)) * 1.3; const plan = programme(sim, mine, { leaning: TRAITS[trait].cares, draw: () => rng.next(), avoid: plans }); plans.push(...plan); out.push({ id: p.seq++, name, trait, ...(a.id ? { about: a.id } : {}), ...(a.place ? { place: a.place } : {}), plan });
  }); return out;
}

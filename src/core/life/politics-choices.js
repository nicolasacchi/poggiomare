// B - Elezioni: the choices a programme, a committee or a referendum may be about (a tax, a law, the funds of a service), what each does for the reasons people complain of, and how it binds the city.
// A choice is { kind: 'tax'|'law'|'fund', key, op: 'max'|'min'|'is', value }. Only reads the state, except `impose`.
import { MAX_TAX, INDUSTRY_SECTORS } from '../constants.js';
import { ORDINANCES } from '../catalog.js';
import { DEPTS, DEPT_NAMES } from '../sim/state.js';
import { clamp, elide, dec } from '../sim/util.js';

export const TAXED = { R: 'sulle case', C: 'sulle botteghe', I: 'sulle officine' }, RULE_OF = { tax_r: 'R', tax_c: 'C', tax_i: 'I' };
/** A serious choice stays in here: under it the city could not live until the next vote. */
export const TAX_RANGE = [5, 16], FUND_RANGE = [80, 120];
const LAWS = new Map(ORDINANCES.map(o => [o.id, o])), half = v => Math.round(v * 2) / 2, pc = v => `${elide(Math.floor(v)).replace(String(Math.floor(v)), dec(v))}%`;
export const lawOf = id => LAWS.get(id);
export const same = (a, b) => a.kind === b.kind && a.key === b.key;

/** The choice in words, to stand in a list. */
export function choiceText({ kind, key, op, value }) {
  if (kind === 'tax') return `Tasse ${TAXED[key] || key}: ${op === 'max' ? 'non oltre' : op === 'min' ? 'almeno' : 'ferme a'} ${op === 'is' ? `${dec(value)}%` : pc(value)}`;
  if (kind === 'law') return `«${LAWS.get(key)?.name || key}» ${value ? 'in vigore' : 'ritirata'}`;
  return `Fondi, ${DEPT_NAMES[key] || key}: ${op === 'max' ? 'non oltre' : op === 'min' ? 'almeno' : 'fermi a'} ${op === 'is' ? `${value}%` : pc(value)}`;
}
/** Which side of a figure the people would hold: a tax lower than today's becomes the most, a higher one the least; so with funds. */
export const limitOf = (s, { kind, key, value }) => (kind === 'law' ? 'is' : kind === 'tax' ? (value > s.taxes[key] ? 'min' : 'max') : value < (s.funding[key] ?? 100) ? 'max' : 'min');
/** Why it cannot be put in a programme or asked to the people, or null. */
export function unfit(state, { kind, key, op, value }) {
  if (!Number.isFinite(value)) return 'Manca il valore.';
  if (kind === 'tax') { if (!Object.hasOwn(TAXED, key)) return 'Le tasse di un voto sono R case, C botteghe, I officine.'; if (value < TAX_RANGE[0] || value > TAX_RANGE[1] || half(value) !== value) return `Una tassa da mettere ai voti sta fra ${TAX_RANGE[0]}% e ${TAX_RANGE[1]}%, a mezzi punti.`; return null; }
  if (kind === 'law') { const o = LAWS.get(key); if (!o) return 'Questa ordinanza non esiste.'; if (value !== 0 && value !== 1) return 'Per un\'ordinanza il valore è 1 (in vigore) o 0 (ritirata).'; if ((o.year || 0) > state.year) return `«${o.name}» è disponibile dal ${o.year}.`; if (op && op !== 'is') return 'Un\'ordinanza è in vigore o no: il limite è is.'; return null; }
  if (kind === 'fund') { if (!DEPTS.includes(key)) return 'Questo settore non ha fondi suoi.'; if (!Number.isInteger(value) || value < FUND_RANGE[0] || value > FUND_RANGE[1]) return `I fondi da mettere ai voti stanno fra ${FUND_RANGE[0]}% e ${FUND_RANGE[1]}%.`; return null; } return 'Scelta sconosciuta.';
}
const keys = key => (key === 'I' ? INDUSTRY_SECTORS : [key]), rateOf = (state, k) => (Object.hasOwn(TAXED, k) ? state.taxes[k] : state.taxes.industries[k]);
/** The most a district adds to this tax. */
const extra = (state, key) => (state.districts?.list || []).reduce((m, d) => Math.max(m, d.rules?.[`tax_${key.toLowerCase()}`] || 0), 0);
/** Is the city already as this choice wants? */
export function holds(state, { kind, key, op, value }) {
  const ok = v => (op === 'max' ? v <= value : op === 'min' ? v >= value : v === value);
  if (kind === 'tax') return keys(key).every(k => ok(rateOf(state, k))) && (op !== 'max' || Math.max(...keys(key).map(k => rateOf(state, k))) + extra(state, key) <= value); if (kind === 'law') return !!state.ordinances[key] === !!value; return ok(state.funding[key] ?? 100);
}
/** The city becomes so, with the engine of the commands. Call it inside game.decree. */
export function impose(game, c) {
  const { state: s } = game, { kind, key, op, value } = c; if (holds(s, c) || unfit(s, c)) return false; const to = v => (op === 'max' ? Math.min(v, value) : op === 'min' ? Math.max(v, value) : value);
  if (kind === 'law') return game.setOrdinance(key, !!value); if (kind === 'fund') return game.setFunding(key, to(s.funding[key] ?? 100));
  if (key !== 'I') { if (to(s.taxes[key]) !== s.taxes[key]) game.setTax(key, to(s.taxes[key])); } else { const l = INDUSTRY_SECTORS.map(k => s.taxes.industries[k]); if (l.every(v => v === l[0])) { if (to(l[0]) !== l[0]) game.setTax('I', to(l[0])); } else for (const k of INDUSTRY_SECTORS) if (to(s.taxes.industries[k]) !== s.taxes.industries[k]) game.setTax(k, to(s.taxes.industries[k])); }
  if (op === 'max') { const rule = `tax_${key.toLowerCase()}`, most = Math.floor(value - Math.max(...keys(key).map(k => rateOf(s, k)))); for (const d of s.districts?.list || []) if (d.rules?.[rule] > most) { if (most > 0) d.rules[rule] = most; else delete d.rules[rule]; } } return true;
}
/** Would this command break the bind? Only looks at the commands of 4.6. */
export function breaks(state, b, command, input) {
  if (!input || typeof input !== 'object') return false; const bad = v => Number.isFinite(v) && (b.op === 'max' ? v > b.value : b.op === 'min' ? v < b.value : v !== b.value);
  if (command === 'set_ordinance') return b.kind === 'law' && input.id === b.key && !!input.active !== !!b.value;
  if (command === 'set_funding') return b.kind === 'fund' && input.department === b.key && bad(input.percent);
  if (command === 'set_tax') return b.kind === 'tax' && (input.key === b.key || b.key === 'I' && INDUSTRY_SECTORS.includes(input.key)) && Number.isFinite(input.percent) && bad(half(input.percent) + (b.op === 'max' ? extra(state, b.key) : 0));
  if (command === 'set_district_rule') return b.kind === 'tax' && b.op !== 'min' && RULE_OF[input.rule] === b.key && Number.isFinite(input.value) && input.value > 0 && Math.max(...keys(b.key).map(k => rateOf(state, k))) + input.value > b.value;
  if (command === 'call_referendum') return same(b, input); return false;
}
/** The refusal in words: what is bound, without who decided it. */
export function boundText(b) {
  if (b.kind === 'law') return `«${LAWS.get(b.key)?.name || b.key}» ${b.value ? 'resta in vigore' : 'non può tornare'}`; const lim = b.op === 'max' ? 'non possono superare' : b.op === 'min' ? 'non possono scendere sotto' : 'restano a', v = b.op === 'is' ? `${dec(b.value)}%` : pc(b.value);
  return `${b.kind === 'tax' ? `Le tasse ${TAXED[b.key] || b.key}` : `I fondi, ${DEPT_NAMES[b.key] || b.key},`} ${lim} ${v}`;
}

// ------------------------------------------------------------------------------------------------ what a choice does for people
/** Effect of a law -> reasons it eases, with how much of it counts as one. The sign says which way is good. */
const EASES = { traffic: [['traffic', -0.06], ['commute', -0.12]], transit: [['commute', 0.18], ['traffic', 0.4]], health: [['health', 0.06]], crime: [['crime', -0.07]], pollution: [['pollution', -0.15]], fire: [['fire', -0.2], ['disaster', -0.4]], quake: [['disaster', -0.42]], education: [['school', 0.06]], waste: [['waste', -0.24]], water: [['water', -0.14]], power: [['power', -0.12]], tourism: [['jobs', 0.3]], demandI: [['jobs', 0.045]], demandC: [['jobs', 0.05]], demandR: [['homes', 0.035], ['rent', 0.05]], approval: [['leisure', 0.04]] };
/** What the laws of today do besides their figures. */
const ALSO = { affitto_calmo: { rent: 0.9 }, case_comune: { rent: 0.8, homes: 0.6 }, chiavi_residenti: { rent: 0.6 }, scudo_rete: { network: 0.8 }, viali_ombra: { heat: 0.9 }, tetti_vivi: { heat: 0.4 }, tetti_lucenti: { power: 0.6 }, bonus_spina: { power: 0.3, pollution: 0.3 }, aria_quieta: { pollution: 0.8 }, addio_caldaie: { pollution: 0.6 }, casa_ufficio: { commute: 0.6 }, navette_sole: { lines: 0.4 }, biglietto_unico: { lines: 0.3 } };
const FUNDS = { police: { crime: 0.9 }, fire: { fire: 0.9, disaster: 0.3 }, health: { health: 0.9 }, school: { school: 0.9 }, college: { school: 0.5, jobs: 0.2 }, culture: { leisure: 0.6, school: 0.2 }, transport: { commute: 0.7, traffic: 0.6, lines: 0.8 }, parks: { leisure: 0.9, heat: 0.2 } };
/** Reasons of ISSUES -> how much this choice, starting from the city of now, does for them: -1..1 each. */
export function relief(state, { kind, key, op, value }) {
  const out = {}, add = (k, v) => { if (v) out[k] = clamp((out[k] || 0) + v, -1, 1); };
  if (kind === 'tax') { const now = state.taxes[key], d = op === 'max' ? Math.max(0, now - value) : op === 'min' ? Math.min(0, now - value) : now - value; add('taxes', key === 'R' ? d / 2.5 : d / 8); if (key !== 'R') add('jobs', d / 4); else add('rent', d / 8); return out; }
  if (kind === 'fund') { const now = state.funding[key] ?? 100, d = op === 'min' ? Math.max(0, value - now) : op === 'max' ? Math.min(0, value - now) : value - now; for (const k in FUNDS[key]) add(k, FUNDS[key][k] * clamp(d / 12, -1, 1)); if (state.strikes?.[key]) add('strikes', d > 0 ? 1 : 0); return out; }
  const o = LAWS.get(key); if (!o || !!state.ordinances[key] === !!value) return out; const way = value ? 1 : -1; for (const f in o.fx) for (const [k, one] of EASES[f] || []) add(k, way * clamp(o.fx[f] / one, -1, 1)); for (const k in ALSO[key]) add(k, way * ALSO[key][k]); add('taxes', way * (key === 'case_vuote' ? -0.6 : key === 'canone_banchi' ? -0.4 : -(o.cost || 0) / 160)); return out;
}
/** Florins a year: what the city pays (or no longer earns) for this choice. */
export function priceOf(sim, { kind, key, op, value }) {
  const { state } = sim, pop = state.population;
  if (kind === 'law') { const o = LAWS.get(key); return !o || !!state.ordinances[key] === !!value ? 0 : (value ? 1 : -1) * ((o.cost || 0) - (o.income || 0)) * pop / 1000; }
  if (kind === 'fund') { const now = state.funding[key] ?? 100, to = op === 'max' ? Math.min(now, value) : op === 'min' ? Math.max(now, value) : value; return (sim.proj?.expense?.[key] || 0) * (to - now) / Math.max(1, now); }
  const now = state.taxes[key], to = op === 'max' ? Math.min(now, value) : op === 'min' ? Math.max(now, value) : value; return (sim.proj?.income?.[`tax${key}`] || 0) * (now - to) / Math.max(1, now);
}
/** How much a programme speaks to these reasons, the heaviest first: 0 nothing, 1 all of it. */
const WEIGHT = [1, 0.8, 0.6, 0.45, 0.35];
export function appeal(state, plan, why) { let sum = 0, all = 0; const r = plan.map(c => relief(state, c)); why.slice(0, 5).forEach((id, k) => { all += WEIGHT[k]; sum += WEIGHT[k] * clamp(r.reduce((t, q) => t + (q[id] || 0), 0), -1, 1); }); return all ? clamp(sum / all, -1, 1) : clamp(r.reduce((t, q) => t + (q.taxes || 0), 0) * 0.3, -1, 1); }

/** Every choice that could be offered in this city today and would change something for the better of somebody. */
export function offers(state) {
  const out = []; for (const key of ['R', 'C', 'I']) { const now = state.taxes[key]; for (const cut of [1.5, 3]) { const value = Math.max(key === 'R' ? 7 : 6, half(now - cut)); if (value < now) out.push({ kind: 'tax', key, op: 'max', value }); } }
  for (const o of ORDINANCES) if ((o.year || 0) <= state.year) out.push({ kind: 'law', key: o.id, op: 'is', value: state.ordinances[o.id] ? 0 : 1 });
  for (const key of DEPTS) { const now = state.funding[key] ?? 100; if (now < 100) out.push({ kind: 'fund', key, op: 'min', value: 100 }); if (now < 110) out.push({ kind: 'fund', key, op: 'min', value: 110 }); } return out;
}
/**
 * A programme for the reasons { id: weight }: 2 or 3 choices, the ones that do most for them, that the city can pay (no more than `share` of what comes in, all together). leaning: reasons its author cares for.
 * draw(): 0..1, so that two rivals with the same worries do not write the same page.
 */
export function programme(sim, reasons, { leaning = [], draw = () => 0.5, avoid = [], share = 0.07 } = {}) {
  const { state } = sim, left = { ...reasons }, top = Math.max(0.2, ...Object.values(left)); for (const id of leaning) left[id] = Math.max(left[id] || 0, top * 0.35); const all = offers(state).filter(c => !avoid.some(a => same(a, c) && a.value === c.value)).map(c => ({ c, r: relief(state, c), cost: priceOf(sim, c), luck: draw() * 0.12 * top })), purse = Math.max(400, sim.lastIncome * share), plan = []; let spent = 0;
  while (plan.length < 3) {
    let best = null, bs = plan.length < 2 ? -1e9 : 0.16 * top; for (const q of all) { if (plan.some(p => same(p, q.c)) || spent + q.cost > purse) continue; let v = q.luck - Math.max(0, q.cost) / purse * 0.18 * top; for (const id in q.r) v += q.r[id] * (left[id] || (q.r[id] < 0 ? 0.12 * top : 0)); if (plan.filter(p => p.kind === q.c.kind).length === 2) v -= 0.2 * top; if (v > bs) { bs = v; best = q; } }
    if (!best) break; plan.push(best.c); spent += Math.max(0, best.cost); for (const id in best.r) if (best.r[id] > 0 && left[id]) left[id] *= 1 - 0.7 * best.r[id];
  } return plan;
}

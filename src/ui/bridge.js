// Single place where the interface adapts to the exact shape of the core modules.
import { buildingDef } from '../core/catalog.js';
import { SCENARIOS, METRICS, goalLabel, monthsLeft } from '../core/scenarios.js';
import { ACHIEVEMENTS } from '../core/sim/milestones.js';
import { lockReason, careOf } from './catalogue.js';
import { whyHere, whyCity, unrest } from './why.js';
import { mandateLeft } from '../core/sim/economy.js';
const ALIAS = { 'Gestione annua': 'Mantenimento', 'Produzione': 'Potenza', 'Impieghi': 'Addetti', 'Lavoratori': 'Posti di lavoro', 'Portata': 'Acqua prodotta' }, cap = t => t.charAt(0).toUpperCase() + t.slice(1), florin = t => t.replace(/^([\d.]+) ƒ/, (_, n) => 'ƒ\u00a0' + n);
const COVER = { Polizia: 'shield', Pompieri: 'flame', Sanità: 'cross', Istruzione: 'cap' }, PLACE = ['Valore del terreno', 'Inquinamento', 'Criminalità', 'Traffico', 'Rischio incendi'];
/** Everything the inspect window shows, from the two descriptions of the core: problems first, then facts, then the place.
 *  {title, building, problems[], facts[{label,value,tone}], place[{label,share,word,tone}], cover[{label,icon,share}], notes[]} */
export function inspect(g, x, y) {
  const q = g.query(x, y); if (!q) return null; let d = { rows: [], notes: [] }; try { d = g.sim?.describe?.(x, y) || d; } catch (e) { console.warn('descrizione non disponibile', e); }
  const facts = [], place = [], cover = [], seen = new Set(), problems = [], notes = [], w = g.world, i = w.idx(x, y), share = v => (/^\d+%$/.test(v) ? parseInt(v, 10) : null), words = new Map(d.rows.map(r => [r.label, r]));
  const tones = { neutral: undefined }, add = r => { const label = ALIAS[r.label] || r.label; if (seen.has(label)) return; seen.add(label); facts.push({ label, value: florin(cap(String(r.value))), tone: r.tone in tones ? undefined : r.tone }); };
  const developed = !!q.building || w.zone[i] > 0;
  const edge = q.rows.findIndex(r => r.label === 'Confine'), near = edge >= 0 && g.state.neighbors?.find(nb => q.rows[edge].value.startsWith(nb.name)), idle = near ? linkStates(near.links).filter(l => l.state === 'idle' && q.rows[edge].value.includes({ road: 'strada', rail: 'ferrovia' }[l.kind])) : [];
  if (idle.length) { q.rows[edge] = { label: 'Confine', value: `${near.name}, ${idle.map(l => l.name.toLowerCase()).join(' e ')} non ancora utile`, tone: 'warn' }; for (const l of idle) notes.push(l.hint); }
  for (const r of q.rows) {
    const n = share(r.value); if (r.label in COVER && n != null) { if (developed) cover.push({ label: r.label, icon: COVER[r.label], share: n }); seen.add(r.label); }
    else if (PLACE.includes(r.label) && n != null) { place.push({ label: r.label, share: n, word: words.get(r.label)?.value, tone: r.tone in tones ? undefined : r.tone }); seen.add(r.label); }
    else add(r);
  }
  for (const r of d.rows) if (!PLACE.includes(r.label)) add(r);
  for (const n of d.notes || []) { const t = n.text ?? n; (/^(Problema|Per crescere|Serve|Edificio abb)/.test(t) ? problems : notes).push(t.replace(/^Problema: (.)/, (_, c) => c.toUpperCase())); }
  for (const n of q.notes || []) { const t = n.text ?? n; if (/^Senza corrente/.test(t)) problems.push(t); else notes.push(t); }
  const care = careOf(q.building && buildingDef(q.building.type)); if (care) add({ label: 'Cure', value: care, tone: 'neutral' });
  const order = ['Emergenza', 'Stato', 'Residenti', 'Posti di lavoro', 'Livello', 'Cure', 'Qualità del posto', 'Viaggio al lavoro', 'Potenza', 'Acqua prodotta', 'Corrente', 'Acqua', 'Riserva', 'Riempimento'], at = l => { const k = order.indexOf(l); return k < 0 ? 99 : k; };
  const flat = t => t.toLowerCase().replace(/[^a-zà-ù]/g, ''), uniq = l => l.filter((t, i) => l.findIndex(q => flat(q) === flat(t)) === i), told = uniq(problems), rest = uniq(notes).filter(t => !told.some(q => flat(t).endsWith(flat(q))));
  facts.sort((a, b) => at(a.label) - at(b.label)); place.sort((a, b) => PLACE.indexOf(a.label) - PLACE.indexOf(b.label)); return { x, y, title: q.title, building: q.building, problems: told, facts, place, cover, notes: rest };
}
const WAY = { road: ['Strada', 'La strada arriva al confine ma non porta a nessun edificio: prolungala fino a un quartiere.'], rail: ['Ferrovia', 'I binari arrivano al confine, ma i treni vogliono una stazione: costruiscila accanto a quei binari.'], wire: ['Elettricità'], pipe: ['Acquedotto'] };
/** Pure: how each way out of town stands. state: 'no' | 'idle' (it reaches the border and serves nobody) | 'yes'. */
export const linkStates = links => Object.entries(WAY).map(([kind, [name, hint]]) => { const state = !links?.[kind] ? 'no' : hint && links.trade && !links.trade[kind] ? 'idle' : 'yes'; return { kind, name, state, word: { no: 'no', idle: 'non ancora collegata alla città', yes: 'sì' }[state], hint: state === 'idle' ? hint : null }; });
export const api = {
  inspect, whyHere, whyCity, unrest, mandateLeft,
  def: buildingDef, lock: lockReason, scenarios: () => SCENARIOS, monthsLeft, goalText: goalLabel,
  /** Live goal: measured now, not only at month end. progress 0..1, for both "at least" and "at most" goals. */
  goal(g, q) {
    const value = METRICS[q.metric] ? METRICS[q.metric].get(g) : q.current, done = q.op === '<=' ? value <= q.value : value >= q.value;
    return { text: q.label || goalLabel(q), value, target: q.value, unit: q.unit || METRICS[q.metric]?.unit || '', done, progress: done ? 1 : q.op === '<=' ? Math.max(0, q.value / Math.max(1e-9, value)) : Math.max(0, Math.min(1, value / (q.value || 1))) };
  },
  achievements: () => ACHIEVEMENTS,
  /** Five council members: {portrait,name,role,mood,headline,tips[]} */
  advice: g => g.sim.council(),
  quote: (g, side, kind, dir) => g.sim.dealQuote(side, kind, dir), signDeal: (g, side, kind, dir) => g.sim.signDeal(side, kind, dir), cancelDeal: (g, side, i) => g.sim.cancelDeal(side, i), maxUnits: (g, kind) => g.disasters.capacity(kind),
};

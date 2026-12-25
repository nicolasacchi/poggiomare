// Petitions, invitations and proposals that arrive on the mayor's desk. Every accepted promise has consequences.
import { INDUSTRY_SECTORS } from '../constants.js';
import { defOf } from './shared.js';
import { SECTOR_NAMES } from './state.js';
import { SECTOR_INFO } from './industry.js';
import { dealQuote, signDeal } from './economy.js';
import { clamp, florins, fmt } from './util.js';

const spot = (sim, sector) => { const l = sim.tmpList; l.length = 0; for (const b of sim.world.buildings.values()) if (defOf(b.type)?.sector === sector && !b.abandoned) l.push(b); return l.length ? sim.rng.pick(l) : null; };
const count = (sim, type) => { let c = 0; for (const b of sim.world.buildings.values()) if (b.type === type) c++; return c; };
const near = (sim, type, x, y, r) => { for (const b of sim.world.buildings.values()) if (b.type === type && Math.hypot(b.x - x, b.y - y) <= r) return true; return false; };

// make(sim) -> {title,text,x?,y?,data} | null ; yes/no apply the answer.
const KINDS = {
  deal: {
    weight: 5, make(sim) {
      const all = []; for (let s = 0; s < 4; s++) for (const k of ['power', 'water', 'waste']) for (const d of ['sell', 'buy']) { const S = sim.state[k]; if (d === 'buy' && !(k === 'waste' ? S.uncollected > 5 : S.unserved > 1)) continue; const q = dealQuote(sim, s, k, d); if (q.ok) all.push(q); }
      if (!all.length) return null; const q = sim.rng.pick(all), town = sim.state.neighbors[q.side].name, what = { power: 'corrente', water: 'acqua', waste: 'rifiuti' }[q.kind];
      const text = q.kind === 'waste' ? (q.dir === 'sell' ? `${town} vorrebbe affidarci ${q.amount} t di rifiuti al mese e pagherebbe ${florins(q.price)} l'anno.` : `${town} può smaltire ${q.amount} t al mese dei nostri rifiuti per ${florins(q.price)} l'anno.`)
        : q.dir === 'sell' ? `${town} ha sete delle nostre riserve: ${q.amount} ${q.unit} per ${florins(q.price)} l'anno, contratto decennale. Se non consegniamo, scatta la penale.` : `${town} offre ${q.amount} ${q.unit} per ${florins(q.price)} l'anno, contratto decennale.`;
      return { title: `Contratto con ${town}: ${what}`, text, data: q };
    }, yes(sim, o) { const { side, kind, dir } = o.data, q = dealQuote(sim, side, kind, dir); if (!q.ok) return q; return signDeal(sim, side, kind, dir, { ...o.data, ok: true }); },
  },
  park: {
    weight: 3, make(sim) { const b = sim.state.population > 400 && spot(sim, 'R'); return b ? { title: 'Una petizione per il verde', text: 'Le famiglie del quartiere chiedono un parco urbano entro dodici caselle da qui. Se prometti, hai un anno di tempo.', x: b.x, y: b.y, data: { type: 'p_big', r: 12 } } : null; },
    yes(sim, o) { promise(sim, o, 'p_big', 12); }, no(sim) { sim.goodwill -= 2; },
  },
  service: {
    weight: 3, make(sim) {
      const p = sim.state.population; if (p < 900) return null; const b = spot(sim, 'R'); if (!b) return null; const i = b.y * sim.n + b.x, w = sim.world;
      const pick = w.health[i] < 40 ? ['s_clinic', 'un ambulatorio', 9] : w.education[i] < 40 ? ['s_school', 'una scuola', 13] : w.police[i] < 30 && w.crime[i] > 40 ? ['s_police', 'una stazione di polizia', 13] : null;
      return pick ? { title: `Il quartiere chiede ${pick[1]}`, text: `Le firme raccolte sono ${fmt(80 + p * 0.03)}: qui manca ${pick[1]} a distanza ragionevole (entro ${pick[2]} caselle). Promettere vuol dire costruire entro un anno.`, x: b.x, y: b.y, data: { type: pick[0], r: pick[2] } } : null;
    }, yes(sim, o) { promise(sim, o, o.data.type, o.data.r); }, no(sim) { sim.goodwill -= 2.5; },
  },
  employer: {
    weight: 3, make(sim) {
      const s = sim.state; if (s.population < 1500) return null; const good = INDUSTRY_SECTORS.filter(k => s.industries[k].demand > 0.9 && s.eq >= SECTOR_INFO[k].skill - 12); if (!good.length) return null;
      const sector = sim.rng.pick(good), cost = Math.round(clamp(s.population * 0.12, 300, 9000) / 50) * 50;
      return { title: `Un'azienda guarda da noi: ${SECTOR_NAMES[sector]}`, text: `Chiede ${florins(cost)} per allacciamenti e capannoni pronti. In cambio il settore ${SECTOR_NAMES[sector].toLowerCase()} crescerebbe più in fretta per tre anni.`, data: { sector, cost } };
    }, yes(sim, o) { if (!sim.state.sandbox && sim.state.funds < o.data.cost) return { ok: false, error: 'Non ci sono fondi a sufficienza.' }; sim.charge('admin', o.data.cost); sim.boosts.push({ sector: o.data.sector, amount: 0.45, until: sim.state.totalDays + 1080 }); },
  },
  film: {
    weight: 2, make(sim) { const s = sim.state; return s.year >= 1925 && s.population > 1200 ? { title: 'Una troupe vuole girare qui', text: `Pagano ${florins(200 + s.population * 0.03)} per tre settimane di riprese in centro. I residenti sopporteranno qualche deviazione.`, data: { gain: Math.round(200 + s.population * 0.03) } } : null; },
    yes(sim, o) { sim.earn('grants', o.data.gain); sim.goodwill -= 1.5; sim.state.tourism = Math.round(sim.state.tourism * 1.08 + 20); },
  },
  regatta: {
    weight: 2, make(sim) { const s = sim.state; return sim.coastShare > 0.03 && s.population > 2000 ? { title: 'La regata delle lampare', text: `I circoli velici propongono una regata notturna con barche illuminate. Costa ${florins(150 + s.population * 0.02)}, porta visitatori e buonumore.`, data: { cost: Math.round(150 + s.population * 0.02) } } : null; },
    yes(sim, o) { sim.charge('culture', o.data.cost); sim.goodwill += 5; sim.state.tourism = Math.round(sim.state.tourism * 1.15 + 60); },
  },
  warehouse: {
    weight: 2, make(sim) { const s = sim.state; return s.population > 3000 && s.averages.police > 0 ? { title: 'Magazzini fuori orario', text: `Un consorzio offre ${florins(500 + s.population * 0.08)} per tenere aperti i depositi di notte senza controlli. La polizia storce il naso.`, data: { gain: Math.round(500 + s.population * 0.08) } } : null; },
    yes(sim, o) { sim.earn('grants', o.data.gain); sim.crimeWave = Math.min(0.5, sim.crimeWave + 0.22); }, no(sim) { sim.goodwill += 1.5; },
  },
  forest: {
    weight: 2, make(sim) { const s = sim.state; if (s.population < 800) return null; let t = 0; for (let i = 0; i < sim.world.trees.length; i += 7) if (sim.world.trees[i]) t++; return t * 7 > sim.n * sim.n * 0.08 ? { title: 'Contributo per i boschi', text: `La regione versa ${florins(300 + t * 3)} l'anno per due anni se i boschi attuali restano in piedi.`, data: { trees: t, gain: Math.round(300 + t * 3) } } : null; },
    yes(sim, o) { sim.state.pledges.push({ kind: 'forest', trees: o.data.trees, gain: o.data.gain, due: sim.state.totalDays + 360, left: 2 }); },
  },
};
function promise(sim, o, type, r) { sim.state.pledges.push({ kind: 'build', type, x: o.x, y: o.y, r, due: sim.state.totalDays + 360, had: count(sim, type) }); sim.goodwill += 1.5; }

export function offersMonth(sim) {
  const { state, rng } = sim;
  for (let i = state.offers.length - 1; i >= 0; i--) if (state.offers[i].expires <= state.totalDays) state.offers.splice(i, 1);
  for (let i = state.pledges.length - 1; i >= 0; i--) {
    const p = state.pledges[i];
    if (p.kind === 'build') {
      if (near(sim, p.type, p.x, p.y, p.r)) { state.pledges.splice(i, 1); sim.goodwill += 7; sim.report('promiseKept', { x: p.x, y: p.y, name: defOf(p.type).name }, 'good'); }
      else if (state.totalDays >= p.due) { state.pledges.splice(i, 1); sim.goodwill -= 10; sim.report('promiseBroken', { x: p.x, y: p.y, name: defOf(p.type).name }, 'bad'); }
    } else if (state.totalDays >= p.due) {
      let t = 0; for (let k = 0; k < sim.world.trees.length; k += 7) if (sim.world.trees[k]) t++;
      if (t >= p.trees * 0.95) { sim.earn('grants', p.gain); p.due += 360; if (--p.left <= 0) state.pledges.splice(i, 1); } else { state.pledges.splice(i, 1); sim.report('forestLost', {}, 'bad'); }
    }
  }
  if (state.population < 150 || state.offers.length >= 3 || !rng.chance(0.2)) return;
  const live = Object.keys(KINDS).filter(k => !state.offers.some(o => o.kind === k) && (sim.lastOffer[k] ?? -9999) < state.totalDays - 540);
  let sum = 0; for (const k of live) sum += KINDS[k].weight; let r = rng.next() * sum;
  for (const k of live) if ((r -= KINDS[k].weight) <= 0) { const o = KINDS[k].make(sim); if (o) { sim.lastOffer[k] = state.totalDays; pushOffer(sim, k, o); } break; }
}
export function pushOffer(sim, kind, o, days = 90) {
  const { state, game } = sim, offer = { id: ++sim.offerSeq, kind, title: o.title, text: o.text, x: o.x, y: o.y, data: o.data || {}, expires: state.totalDays + days, date: { year: state.year, month: state.month, day: state.day } };
  state.offers.push(offer); game.emit('offer', offer); return offer;
}
// Reserved for the research campus: prestige and jobs, with a small standing risk.
KINDS.research = {
  weight: 0, make: () => null,
  yes(sim) { sim.unlock('r_research'); sim.earn('grants', 5000); }, no(sim) { sim.goodwill += 3; sim.researchAsk = sim.state.totalDays + 1800; },
};
export function answerOffer(sim, id, accept) {
  const { state } = sim, i = state.offers.findIndex(o => o.id === id);
  if (i < 0) return { ok: false, error: 'La proposta non è più valida.' };
  const o = state.offers[i], K = KINDS[o.kind], r = accept ? K.yes?.(sim, o) : K.no?.(sim, o);
  if (r && r.ok === false) return r;
  state.offers.splice(i, 1); sim.report(accept ? 'offerYes' : 'offerNo', { title: o.title }, 'neutral');
  return { ok: true };
}

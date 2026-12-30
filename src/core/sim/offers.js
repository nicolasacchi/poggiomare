// Petitions, invitations and proposals that arrive on the mayor's desk. Every accepted promise has consequences.
import { INDUSTRY_SECTORS } from '../constants.js';
import { defOf } from './shared.js';
import { SECTOR_NAMES } from './state.js';
import { SECTOR_INFO } from './industry.js';
import { dealQuote, signDeal, rescueTerms, acceptRescue } from './economy.js';
import { clamp, florins, fmt } from './util.js';
import { realSide } from '../region.js';
import { asCard, noted, offers } from '../life/desk.js';

/** One tile in seven of the first land, counted when it has trees: what the country around brings along is nobody's merit. */
const woods = ({ world: w }) => { let t = 0; const F = w.first; for (let k = 0; k < F * F; k += 7) if (w.trees[(w.oy + (k / F | 0)) * w.size + w.ox + k % F]) t++; return t; };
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
        : q.dir === 'sell' ? `${town} vuole comprare da noi ${q.amount} ${q.unit} per ${florins(q.price)} l'anno, contratto decennale. Se non consegniamo, scatta la penale.` : `${town} offre ${q.amount} ${q.unit} per ${florins(q.price)} l'anno, contratto decennale.`;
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
      const pick = w.health[i] < 40 ? ['s_clinic', 'un ambulatorio', 9] : w.education[i] < 40 ? ['s_school', 'una scuola', 13] : w.police[i] < 30 && w.crime[i] > 40 ? ['s_police', 'un posto di polizia', 13] : null;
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
    weight: 2, make(sim) { const s = sim.state; return sim.coastShare > 0.03 && s.population > 2000 && !s.country?.event ? { title: 'La regata delle lampare', text: `I circoli velici propongono una regata notturna con barche illuminate. Costa ${florins(150 + s.population * 0.02)}, porta visitatori e buonumore.`, data: { cost: Math.round(150 + s.population * 0.02) } } : null; },
    yes(sim, o) { sim.charge('culture', o.data.cost); sim.goodwill += 5; sim.state.tourism = Math.round(sim.state.tourism * 1.15 + 60); },
  },
  warehouse: {
    weight: 2, make(sim) { const s = sim.state; return s.population > 3000 && s.averages.police > 0 ? { title: 'Magazzini fuori orario', text: `Un consorzio offre ${florins(500 + s.population * 0.08)} per tenere aperti i depositi di notte senza controlli. La polizia storce il naso.`, data: { gain: Math.round(500 + s.population * 0.08) } } : null; },
    yes(sim, o) { sim.earn('grants', o.data.gain); sim.crimeWave = Math.min(0.5, sim.crimeWave + 0.22); }, no(sim) { sim.goodwill += 1.5; },
  },
  rescue: { weight: 0, make: () => null, yes: sim => acceptRescue(sim) },
  // --- a full till is a question too: people and neighbours ask what it is for
  rebate: {
    weight: 4, make(sim) { const s = sim.state, inc = sim.lastIncome || 0, cost = Math.round(inc * 0.35 / 50) * 50; return s.population > 3000 && s.funds > inc * 3 && s.funds > 20000 ? { title: 'Cassa piena, tasche vuote', text: `Il comune ha da parte ${florins(s.funds)}, più di tre anni di entrate. I cittadini chiedono indietro ${florins(cost)}, divisi per famiglia. Chi rifiuta deve spiegare che cosa aspetta a spenderli.`, data: { cost } } : null; },
    yes(sim, o) { if (sim.state.funds < o.data.cost) return { ok: false, error: 'Non ci sono fondi a sufficienza.' }; sim.charge('living', o.data.cost); sim.goodwill += 7; }, no(sim) { sim.goodwill -= 4; },
  },
  gulf: {
    weight: 3, make(sim) { const s = sim.state, inc = sim.lastIncome || 0, near = s.neighbors.map((nb, k) => k).filter(k => !realSide(s, k) && s.neighbors[k].population < 200000 && (s.neighbors[k].links.trade?.road || s.neighbors[k].links.trade?.rail)); if (!near.length || s.population < 3000 || s.funds < inc * 2 || s.funds < 15000) return null; const side = sim.rng.pick(near), nb = s.neighbors[side], cost = Math.round(inc * 0.25 / 50) * 50; return { title: `${nb.name} chiede una mano`, text: `Per rifare scuole e acquedotto servono ${florins(cost)}. Un vicino che cresce compra di più, vende di più e dà lavoro a chi abita qui: in pochi anni avrebbe un dodicesimo di abitanti in più.`, data: { side, cost } }; },
    yes(sim, o) { const nb = sim.state.neighbors[o.data.side]; if (!nb || realSide(sim.state, o.data.side)) return { ok: false, error: 'La proposta non è più valida.' }; if (!sim.state.sandbox && sim.state.funds < o.data.cost) return { ok: false, error: 'Non ci sono fondi a sufficienza.' }; sim.charge('admin', o.data.cost); nb.population = Math.round(nb.population * 1.085); sim.goodwill += 1; },
  },
  // --- the second half of the twenty-first century and after: other things are asked of a town, and each has its price
  eyes: {
    weight: 3, make(sim) { const s = sim.state, gain = Math.round(400 + s.population * 0.07); return s.year >= 2040 && s.population > 2000 ? { title: 'Vogliono comprare i passi della gente', text: `Una compagnia offre ${florins(gain)} per sapere, ora per ora, chi passa in ogni strada. Nomi esclusi, giura. Chi abita qui la prenderebbe male.`, data: { gain } } : null; },
    yes(sim, o) { sim.earn('grants', o.data.gain); sim.goodwill -= 6; }, no(sim) { sim.goodwill += 1.5; },
  },
  nightshift: {
    weight: 3, make(sim) {
      const s = sim.state; if (s.year < 2048 || s.population < 2500) return null; const good = INDUSTRY_SECTORS.filter(k => s.industries[k].demand > 0.6); if (!good.length) return null; const sector = sim.rng.pick(good), name = SECTOR_NAMES[sector].toLowerCase();
      return { title: 'Capannoni che lavorano da soli', text: `Un gruppo chiede il permesso di produrre giorno e notte, quasi senza persone, nel settore ${name}. Il settore crescerebbe per quattro anni; i sindacati ricordano che le macchine non pagano l'affitto.`, data: { sector } };
    }, yes(sim, o) { sim.boosts.push({ sector: o.data.sector, amount: 0.6, until: sim.state.totalDays + 1440 }); sim.goodwill -= 4; }, no(sim) { sim.goodwill += 1; },
  },
  shore: {
    weight: 3, make(sim) { const s = sim.state, cost = Math.round((600 + s.population * 0.09) / 50) * 50; return s.year >= 2055 && s.population > 2000 && sim.coastShare > 0.03 ? { title: 'Una spiaggia da rifare', text: `Le mareggiate hanno portato via la sabbia. Riportarla costa ${florins(cost)}: tornano i bagnanti e chi vive sul mare ringrazia. Se si lascia perdere, l'estate sarà magra.`, data: { cost } } : null; },
    yes(sim, o) { if (!sim.state.sandbox && sim.state.funds < o.data.cost) return { ok: false, error: 'Non ci sono fondi a sufficienza.' }; sim.charge('culture', o.data.cost); sim.goodwill += 5; sim.state.tourism = Math.round(sim.state.tourism * 1.2 + 80); }, no(sim) { sim.goodwill -= 2; sim.state.tourism = Math.round(sim.state.tourism * 0.85); },
  },
  elders: {
    weight: 3, make(sim) { const s = sim.state, b = s.year >= 2050 && s.population > 1500 && spot(sim, 'R'); return b && !near(sim, 's_clinic', b.x, b.y, 7) ? { title: 'Il condominio dei nonni', text: 'In questo isolato quasi tutti hanno più di settant\'anni e il medico è lontano. Chiedono un ambulatorio entro sette caselle. Promettere vuol dire costruirlo entro un anno.', x: b.x, y: b.y, data: { type: 's_clinic', r: 7 } } : null; },
    yes(sim, o) { promise(sim, o, 's_clinic', 7); }, no(sim) { sim.goodwill -= 2.5; },
  },
  memory: {
    weight: 2, make(sim) { const s = sim.state, b = s.year >= 2065 && s.population > 3000 && spot(sim, 'R'); return b && !near(sim, 's_library', b.x, b.y, 12) ? { title: 'Chi ricorda com\'era', text: 'Nel quartiere si raccolgono fotografie, ricette e registrazioni di un secolo. Serve una biblioteca entro dodici caselle prima che finisca tutto in cantina. Se prometti, hai un anno di tempo.', x: b.x, y: b.y, data: { type: 's_library', r: 12 } } : null; },
    yes(sim, o) { promise(sim, o, 's_library', 12); }, no(sim) { sim.goodwill -= 1.5; },
  },
  forest: {
    weight: 2, make(sim) { const s = sim.state; if (s.population < 800) return null; const t = woods(sim); return t * 7 > sim.world.first ** 2 * 0.08 ? { title: 'Contributo per i boschi', text: `La regione versa ${florins(300 + t * 3)} l'anno per due anni se i boschi attuali restano in piedi.`, data: { trees: t, gain: Math.round(300 + t * 3) } } : null; },
    yes(sim, o) { sim.state.pledges.push({ kind: 'forest', trees: o.data.trees, gain: o.data.gain, due: sim.state.totalDays + 360, left: 2 }); },
  },
};
/** The region offers to take over the debts of a town under a commissioner (economy.js, solvency). It waits longer than any other proposal. */
export function offerRescue(sim) {
  if (sim.state.offers.some(o => o.kind === 'rescue')) return null;
  noted(sim); return pushOffer(sim, 'rescue', { title: 'La regione propone un piano di rientro', text: rescueText(rescueTerms(sim)) }, 330);
}
const rescueText = t => `Copre il rosso e i vecchi prestiti con uno solo di ${florins(t.amount)} al ${t.rate}%, da restituire in ${t.years} anni: ${florins(t.payment)} l'anno${t.before ? ` invece di ${florins(t.before)}` : ''}. Si ottiene una volta ogni quindici anni e la gente non la prenderà bene. Resta da rimettere in pari la gestione.`;
function promise(sim, o, type, r) { sim.state.pledges.push({ kind: 'build', type, x: o.x, y: o.y, r, due: sim.state.totalDays + 360, had: count(sim, type) }); sim.goodwill += 1.5; }

export function offersMonth(sim) {
  const { state, rng } = sim;
  for (let i = state.offers.length - 1; i >= 0; i--) if (state.offers[i].expires <= state.totalDays) state.offers.splice(i, 1);
  for (const o of state.offers) if (o.kind === 'rescue') o.text = rescueText(rescueTerms(sim)); // the plan follows the debt: what is read is what is signed
  for (let i = state.pledges.length - 1; i >= 0; i--) {
    const p = state.pledges[i];
    if (p.kind === 'build') {
      if (near(sim, p.type, p.x, p.y, p.r) || count(sim, p.type) > p.had && near(sim, p.type, p.x, p.y, p.r + 3)) { state.pledges.splice(i, 1); sim.goodwill += 7; sim.report('promiseKept', { x: p.x, y: p.y, name: defOf(p.type).name }, 'good'); }
      else if (state.totalDays >= p.due) { state.pledges.splice(i, 1); sim.goodwill -= 10; sim.report('promiseBroken', { x: p.x, y: p.y, name: defOf(p.type).name }, 'bad'); }
    } else if (state.totalDays >= p.due) {
      const t = woods(sim);
      if (t >= p.trees * 0.95) { sim.earn('grants', p.gain); p.due += 360; if (--p.left <= 0) state.pledges.splice(i, 1); } else { state.pledges.splice(i, 1); sim.report('forestLost', {}, 'bad'); }
    }
  }
  if (state.population < 150 || state.offers.filter(o => o.kind !== 'rescue').length >= 3 || !rng.chance(0.2)) return;
  const live = Object.keys(KINDS).filter(k => KINDS[k].weight && !state.offers.some(o => o.kind === k) && (sim.lastOffer[k] ?? -9999) < state.totalDays - 540);
  let sum = 0; for (const k of live) sum += KINDS[k].weight; let r = rng.next() * sum;
  for (const k of live) if ((r -= KINDS[k].weight) <= 0) { asCard(sim, () => { const o = KINDS[k].make(sim); if (!o) return null; sim.lastOffer[k] = state.totalDays; return pushOffer(sim, k, o); }); break; }
}
export function pushOffer(sim, kind, o, days = 90) {
  const { state, game } = sim, offer = { id: ++sim.offerSeq, kind, title: o.title, text: o.text, x: o.x, y: o.y, data: o.data || {}, expires: state.totalDays + days, date: { year: state.year, month: state.month, day: state.day } };
  state.offers.push(offer); game.emit('offer', offer); return offer;
}
export function answerOffer(sim, id, accept) {
  const { state } = sim, i = state.offers.findIndex(o => o.id === id);
  if (i < 0) return { ok: false, error: 'La proposta non è più valida.' };
  const o = state.offers[i], K = KINDS[o.kind]; if (!offers(state).includes(o)) return { ok: false, error: 'Prima c’è una domanda più urgente sulla scrivania: questa proposta aspetta e non perde giorni.' }; const r = accept ? K.yes?.(sim, o) : K.no?.(sim, o);
  if (r && r.ok === false) return r;
  state.offers.splice(i, 1); sim.report(accept ? 'offerYes' : 'offerNo', { title: o.title }, 'neutral');
  return { ok: true };
}

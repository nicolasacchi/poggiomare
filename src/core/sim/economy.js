// Municipal accounts: monthly cash flow, per-line yearly projection, credit rating, loans, neighbour contracts, receivership.
import { INDUSTRY_SECTORS, NET, UNDER } from '../constants.js';
import { ORDINANCES } from '../catalog.js';
import { DEPTS } from './state.js';
import { defOf } from './shared.js';
import { clamp, clamp01, curve, florins, dec } from './util.js';

// Keys of budget.*.income / expense with their Italian labels, in display order.
export const BUDGET_LINES = {
  income: { taxR: 'Tasse residenziali', taxC: 'Tasse commerciali', taxI: 'Tasse industriali', ordinances: 'Entrate da ordinanze', fares: 'Biglietti dei trasporti', tourism: 'Turismo', trade: 'Porto e aeroporto', deals: 'Contratti con i vicini', grants: 'Contributi' },
  expense: { police: 'Polizia', fire: 'Pompieri', health: 'Sanità', school: 'Scuola', college: 'Università', culture: 'Cultura', transport: 'Trasporti', parks: 'Verde e svago', energy: 'Centrali e reti', water: 'Acqua', waste: 'Rifiuti', admin: 'Uffici comunali', living: 'Caro vita', ordinances: 'Costi delle ordinanze', deals: 'Contratti con i vicini', loans: 'Rate dei prestiti', rebuild: 'Impianti sostituiti', penalties: 'Penali', construction: 'Costruzioni' },
};
// In a big city everything costs more, from rents to wages: up to this share on top of running costs (four thousand to a hundred thousand residents).
const LIVING = { easy: 0.6, normal: 0.95, hard: 1.1 };
const RATINGS = [['AAA', 3], ['AA', 3.6], ['A', 4.4], ['BBB', 5.5], ['BB', 7.2], ['B', 9.5], ['C', 12.5]];
const deptOf = d => d.service ? (d.service === 'prison' ? 'police' : d.service) : { transport: 'transport', leisure: 'parks', reward: 'parks', habitat: 'parks', power: 'energy', water: 'water', waste: 'waste' }[d.cat];

export const fundingEffect = pct => pct >= 100 ? 1 + (pct - 100) * 0.005 : Math.pow(clamp(pct, 0, 100) / 100, 1.15);

// Yearly amounts for every line, given the city as it stands.
export function* projectTask(sim) {
  const { state, world, n } = sim, cur = sim.proj, inc = cur.income, exp = cur.expense;
  for (const k in BUDGET_LINES.income) inc[k] = 0; for (const k in BUDGET_LINES.expense) exp[k] = 0;
  const price = curve([[1900, 0.86], [1950, 1], [2000, 1.08], [2150, 1.2]], state.year);
  let k = 0, value = 0;
  const tr = state.taxes.R / 100, tc = state.taxes.C / 100;
  for (const b of world.buildings.values()) {
    const d = defOf(b.type); if (!d) continue;
    if (d.g) {
      if (b.abandoned) continue;
      const v = world.value[b.y * n + b.x] / 100, ppl = b.people || 0;
      value += (b.level || 1) * d.w * d.h * 40 * (0.5 + v) * (d.grow[1] === 'H' ? 2.2 : 1);
      if (d.sector === 'R') inc.taxR += ppl * (3.4 + 2.5 * v) * tr;
      else if (d.sector === 'C') inc.taxC += ppl * (4.9 + 3.3 * v) * tc;
      else inc.taxI += ppl * (6.1 + 1.2 * v) * clamp(0.55 + 0.45 * (state.industries[b.sector]?.demand ?? 1), 0.3, 1.5) * (state.taxes.industries[b.sector] ?? state.taxes.I) / 100;
    } else {
      const dep = deptOf(d); if (dep) exp[dep] += d.upkeep * (DEPTS.includes(dep) ? state.funding[dep] / 100 : 1);
      if (d.housing) inc.taxR += (b.people || 0) * 5.5 * tr;
      value += d.cost * 0.6;
    }
    if ((++k & 511) === 0) yield;
  }
  let road = 0, hwy = 0, rail = 0, tram = 0, bike = 0, wire = 0, pipe = 0, metro = 0;
  for (let i = 0; i < n * n; i++) {
    const v = world.net[i], u = world.under[i];
    if (v) { const m = v & NET.BRIDGE ? 3 : v & NET.TUNNEL ? 2 : 1; if (v & NET.ROAD) road += m; if (v & (NET.HIGHWAY | NET.RAMP)) hwy += m; if (v & NET.RAIL) rail += m; if (v & NET.TRAM) tram += m; if (v & NET.BIKE) bike += m; if (v & NET.WIRE) wire++; }
    if (u) { if (u & UNDER.PIPE) pipe++; if (u & UNDER.METRO) metro++; }
    if ((i & 8191) === 8191) yield;
  }
  value += road * 8 + hwy * 40 + rail * 20 + tram * 16 + metro * 80 + pipe * 2;
  exp.transport += (road * 0.42 + hwy * 1.6 + rail * 0.6 + tram * 0.7 + bike * 0.12 + metro * 1.4) * state.funding.transport / 100;
  exp.energy += wire * 0.03; exp.water += pipe * 0.04;
  const pop = state.population, th = pop / 1000;
  let running = 0; for (const key of [...DEPTS, 'energy', 'water', 'waste']) running += exp[key];
  exp.living = running * (LIVING[state.difficulty] ?? LIVING.normal) * clamp01(Math.log10(Math.max(1, pop / 4000)) / 1.4);
  exp.admin = 40 + pop * 0.035 + Math.max(0, pop - 6000) * 0.1 + Math.max(0, pop - 40000) * 0.06;
  for (const o of ORDINANCES) if (state.ordinances[o.id] && (o.year || 0) <= state.year) { inc.ordinances += (o.income || 0) * th; exp.ordinances += (o.cost || 0) * th; }
  if (state.ordinances.tourist_tax) inc.ordinances += state.tourism * 0.05;
  inc.fares = (state.transport.riders || 0) * 0.055 * (state.ordinances.free_transit ? 0 : 1);
  inc.tourism = state.tourism * 0.22;
  inc.trade = sim.airPower * 26 + sim.portPower * 22;
  for (const nb of state.neighbors) for (const d of nb.deals) { if (d.dir === 'sell') inc.deals += d.price; else exp.deals += d.price; }
  for (const l of state.loans) exp.loans += l.remaining > 0 ? l.payment ?? l.remaining * l.rate / 100 : 0;
  // Everything is quoted in the money of the day.
  for (const key of ['taxR', 'taxC', 'taxI', 'fares', 'tourism', 'trade']) inc[key] *= price;
  state.cityValue = Math.round(value);
  yield;
}
const sum = o => { let t = 0; for (const k in o) t += o[k]; return t; };

export function publishBudget(sim) {
  const { state, proj } = sim, left = (12 - state.month) / 12, B = state.budget;
  for (const side of ['income', 'expense']) { const cur = B.current[side], y = B.ytd[side]; for (const k in proj[side]) cur[k] = Math.round((y[k] || 0) + proj[side][k] * left); for (const k in y) if (!(k in proj[side])) cur[k] = Math.round(y[k]); }
}

// Collects a twelfth of every yearly line.
export function closeMonth(sim) {
  const { state, proj } = sim, y = state.budget.ytd; let net = 0;
  for (const k in proj.income) { const v = proj.income[k] / 12; y.income[k] = (y.income[k] || 0) + v; net += v; }
  for (const k in proj.expense) { if (k === 'loans') continue; const v = proj.expense[k] / 12; y.expense[k] = (y.expense[k] || 0) + v; net -= v; }
  for (let i = state.loans.length - 1; i >= 0; i--) {
    const l = state.loans[i], interest = l.remaining * l.rate / 1200, pay = Math.min((l.payment ?? l.remaining / 20) / 12, l.remaining + interest);
    l.remaining -= pay - interest; l.years = Math.max(0, (l.years ?? 20) - 1 / 12);
    y.expense.loans = (y.expense.loans || 0) + pay; net -= pay;
    if (l.remaining < 1) { state.loans.splice(i, 1); sim.report('loanPaid', { amount: florins(l.amount) }, 'good'); }
  }
  sim.lastIncome = sum(proj.income); sim.lastExpense = sum(proj.expense);
  if (!state.sandbox) { state.funds += net; }
  state.funds = Math.round(state.funds * 100) / 100;
  sim.game.emit('funds', state.funds);
  rateCredit(sim); solvency(sim);
}
export function rateCredit(sim) {
  const { state } = sim, debt = state.loans.reduce((a, l) => a + l.remaining, 0), inc = Math.max(300, sim.lastIncome || 0);
  let s = 3; // BBB
  const ratio = debt / (inc * 2.2 + state.cityValue * 0.06 + 6000);
  s += ratio > 1.4 ? 3 : ratio > 0.9 ? 2 : ratio > 0.5 ? 1 : ratio < 0.12 ? -1 : 0;
  s += state.funds < 0 ? 2 : state.funds > inc * 0.6 ? -1 : 0;
  s += (sim.lastIncome || 0) > (sim.lastExpense || 0) * 1.08 ? -1 : (sim.lastIncome || 0) < (sim.lastExpense || 0) * 0.95 ? 1 : 0;
  if (state.commissioner) s = 6;
  const [name, rate] = RATINGS[clamp(s, 0, 6)];
  state.creditRating = name; state.loanRate = rate;
  state.loanLimit = Math.max(0, Math.round((Math.max(12000, inc * 2.5 + state.cityValue * 0.05) * (1.25 - 0.14 * clamp(s, 0, 6)) - debt) / 500) * 500);
}
export function takeLoan(sim, amount) {
  const { state } = sim; amount = Math.round(+amount);
  if (!(amount > 0)) return { ok: false, error: 'Importo non valido.' };
  if (state.loans.length >= 10) return { ok: false, error: 'La banca non concede altri prestiti: ne hai già dieci aperti.' };
  if (amount > state.loanLimit) return { ok: false, error: `Con merito ${state.creditRating} la banca presta al massimo ${florins(state.loanLimit)}.` };
  const rate = state.loanRate, i = rate / 100, payment = Math.round(amount * i / (1 - (1 + i) ** -20));
  state.loans.push({ amount, rate, year: state.year, remaining: amount, years: 20, payment });
  state.funds += amount; rateCredit(sim); sim.report('loanTaken', { amount: florins(amount), rate: dec(rate) }, 'neutral'); sim.game.emit('funds', state.funds);
  return { ok: true, payment, rate };
}
export function repayLoan(sim, index) {
  const { state } = sim, l = state.loans[index];
  if (!l) return { ok: false, error: 'Prestito inesistente.' };
  const due = Math.ceil(l.remaining);
  if (state.funds < due && !state.sandbox) return { ok: false, error: `Servono ${florins(due)} per estinguerlo.` };
  if (!state.sandbox) sim.charge('loans', due); state.loans.splice(index, 1); rateCredit(sim); sim.game.emit('funds', state.funds);
  return { ok: true, cost: due };
}

// Prolonged debt: warnings, then a commissioner, then the end of the mandate.
export function solvency(sim) {
  const { state, game } = sim;
  if (state.sandbox || state.over) return;
  if (state.funds >= 0) { if (state.monthsInRed > 0) state.monthsInRed = Math.max(0, state.monthsInRed - 2); if (state.commissioner && state.monthsInRed === 0) { state.commissioner = false; sim.report('commissionerOut', {}, 'good'); game.emit('toast', { text: 'Conti risanati: il commissario restituisce le chiavi.', tone: 'good' }); } return; }
  const m = ++state.monthsInRed;
  if (m === 1 || m === 6) { sim.report('inTheRed', { funds: florins(state.funds) }, 'bad'); game.emit('toast', { text: `Casse in rosso da ${m === 1 ? 'questo mese' : 'sei mesi'}: a dodici arriva il commissario.`, tone: 'bad' }); }
  if (m === 12 && !state.commissioner) {
    state.commissioner = true;
    for (const d of DEPTS) state.funding[d] = Math.min(state.funding[d], 75);
    for (const s of ['R', 'C', 'I']) state.taxes[s] = Math.max(state.taxes[s], 9);
    for (const s of INDUSTRY_SECTORS) state.taxes.industries[s] = Math.max(state.taxes.industries[s], 9);
    for (const o of ORDINANCES) if (o.cost && !o.income) state.ordinances[o.id] = false;
    sim.report('commissionerIn', {}, 'bad'); game.emit('toast', { text: 'Arriva il commissario: tagli ai servizi e tasse al 9%.', tone: 'bad' });
  }
  const floor = -Math.max(15000, 1.5 * (sim.lastIncome || 0));
  if (m >= 36 || (state.commissioner && state.funds < floor * 1.6)) { state.over = true; sim.report('mandateOver', {}, 'bad'); game.emit('gameover', { reason: 'debt', text: 'Dopo un debito senza fine la prefettura scioglie il consiglio comunale.' }); }
}

// --- Neighbour contracts -------------------------------------------------------------------------
const DEAL = { power: { unit: 'MW', link: 'wire', buy: 5.2, sell: 3.1, min: 10 }, water: { unit: 'unità d\'acqua', link: 'pipe', buy: 3.6, sell: 2, min: 20 }, waste: { unit: 't al mese', link: 'road', buy: 4.4, sell: 2.9, min: 20 } };
export const dealInfo = kind => DEAL[kind];
export function dealQuote(sim, side, kind, dir) {
  const { state } = sim, nb = state.neighbors[side], D = DEAL[kind];
  if (!nb || !D || (dir !== 'buy' && dir !== 'sell')) return { ok: false, error: 'Accordo sconosciuto.' };
  const linked = kind === 'waste' ? nb.links.trade.road || nb.links.trade.rail : nb.links[D.link];
  if (!linked) return { ok: false, error: { wire: 'Serve una linea elettrica fino al confine.', pipe: 'Serve una tubatura fino al confine.', road: 'Serve una strada fino al confine.' }[D.link] };
  if (nb.deals.some(d => d.kind === kind)) return { ok: false, error: `Con ${nb.name} c'è già un contratto di questo tipo.` };
  const R = state[kind];
  let want = dir === 'buy' ? { power: R.demand * 0.35 + R.unserved, water: R.demand * 0.35 + R.unserved, waste: R.produced * 0.5 + R.uncollected }[kind] : { power: (R.supply - R.demand) * 0.6, water: (R.supply - R.demand) * 0.6, waste: (R.capacity - R.produced) * 0.5 }[kind];
  want = Math.round(Math.min(want, nb.population * (kind === 'power' ? 0.012 : 0.015)) / 5) * 5;
  if (dir === 'buy') want = Math.max(want, D.min);
  if (want < D.min) return { ok: false, error: dir === 'sell' ? 'Non c\'è abbastanza surplus da vendere.' : 'Il vicino non ne ha abbastanza.' };
  const mood = 0.9 + 0.2 * ((nb.population * 7 + side * 31) % 10) / 10;
  return { ok: true, side, kind, dir, amount: want, price: Math.round(want * D[dir] * mood), months: 120, unit: D.unit };
}
export function signDeal(sim, side, kind, dir, given) {
  const q = given || dealQuote(sim, side, kind, dir); if (!q.ok) return q;
  const nb = sim.state.neighbors[side];
  if (nb.deals.some(d => d.kind === kind)) return { ok: false, error: `Con ${nb.name} c'è già un contratto di questo tipo.` };
  nb.deals.push({ kind, dir, amount: q.amount, price: q.price, months: q.months, ok: true, broken: 0 });
  sim.report('dealSigned', { town: nb.name, kind }, 'good'); sim.dirtyUtilities = true;
  return { ok: true, ...q };
}
export function cancelDeal(sim, side, index) {
  const nb = sim.state.neighbors[side], d = nb?.deals[index]; if (!d) return { ok: false, error: 'Contratto inesistente.' };
  const fee = Math.round(d.price * Math.min(1, d.months / 60)); nb.deals.splice(index, 1); sim.charge('penalties', fee); sim.dirtyUtilities = true;
  sim.report('dealBroken', { town: nb.name, fee: florins(fee) }, 'bad'); return { ok: true, cost: fee };
}
export function dealsMonth(sim) {
  const { state } = sim;
  for (const nb of state.neighbors) {
    nb.population = Math.round(nb.population * (1.0007 + (sim.rng.next() - 0.45) * 0.0016));
    for (let i = nb.deals.length - 1; i >= 0; i--) {
      const d = nb.deals[i], linked = d.kind === 'waste' ? nb.links.trade.road || nb.links.trade.rail : nb.links[DEAL[d.kind].link];
      d.months--;
      if (!linked) d.ok = false;
      if (!d.ok) {
        d.broken = (d.broken || 0) + 1;
        if (d.broken >= 3) { const fee = d.dir === 'sell' ? Math.round(d.price * 0.75) : Math.round(d.price * 0.15); nb.deals.splice(i, 1); sim.charge('penalties', fee); sim.report('dealBroken', { town: nb.name, fee: florins(fee) }, 'bad'); continue; }
      } else d.broken = 0;
      if (d.months <= 0) { nb.deals.splice(i, 1); sim.report('dealEnded', { town: nb.name, kind: d.kind }, 'neutral'); }
      else d.ok = d.dir === 'buy' ? linked : d.ok;
    }
  }
}
// --- Strikes --------------------------------------------------------------------------------------
export function strikesMonth(sim) {
  const { state, game, rng } = sim, cur = sim.proj.expense;
  for (const d of DEPTS) {
    if (state.strikes[d] > 0) { if ((state.strikes[d] -= 30) <= 0) { delete state.strikes[d]; sim.report('strikeEnds', { dept: d }, 'good'); } continue; }
    const f = state.funding[d];
    sim.anger[d] = clamp((sim.anger[d] || 0) + (f < 80 ? (80 - f) / 40 : -1.5), 0, 12);
    if (cur[d] > 0 && f < 80 && state.population > 300 && sim.anger[d] > 3 && rng.chance(clamp01((80 - f) / 160))) {
      state.strikes[d] = 30 * (1 + rng.int(2)); sim.anger[d] = 0; sim.report('strikeStarts', { dept: d }, 'bad'); game.emit('toast', { text: `Sciopero: ${sim.deptName(d)}. I fondi sono scesi troppo.`, tone: 'bad' });
    }
  }
}
// Roads starved of maintenance crumble, starting from the busiest ones.
export function potholes(sim) {
  const { state, world, rng, game, n } = sim, f = state.funding.transport;
  if (f >= 45 || state.sandbox) return;
  const tries = Math.ceil((45 - f) / 6);
  for (let k = 0; k < tries * 25; k++) {
    const i = rng.int(n * n), v = world.net[i];
    if (!(v & NET.ROAD) || v & ~NET.ROAD || world.hazard[i] || !rng.chance((0.02 + world.traffic[i] / 1500))) continue;
    world.net[i] = 0; const x = i % n, y = (i / n) | 0; game.emit('tiles', { x0: x, y0: y, x1: x, y1: y }); sim.report('roadCollapse', { x, y }, 'bad'); return;
  }
}

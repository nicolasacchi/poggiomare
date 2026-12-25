// Technology announcements, civic honours, unlocks.
import { BUILDINGS, TOOLS, ORDINANCES } from '../catalog.js';
import { pushOffer } from './offers.js';
import { fmt, florins } from './util.js';

const has = (sim, f) => { for (const b of sim.world.buildings.values()) if (f(b)) return true; return false; };
/** A few disconnected sheds in a big city do not leave it in the dark. */
const lit = s => s.state.power.unserved < Math.max(1, s.state.power.demand * 0.02);
export const ACHIEVEMENTS = [
  { id: 'lampione', name: 'Il primo lampione', desc: 'Accendi la corrente per cento abitanti.', test: s => s.state.population >= 100 && lit(s) },
  { id: 'borgo', name: 'Un borgo sul colle', desc: 'Duemila abitanti.', test: s => s.state.population >= 2000 },
  { id: 'cittadina', name: 'Campane e semafori', desc: 'Diecimila abitanti.', test: s => s.state.population >= 10000 },
  { id: 'citta', name: 'Città di mare e di vento', desc: 'Cinquantamila abitanti.', test: s => s.state.population >= 50000 },
  { id: 'metropoli', name: 'Capitale del golfo', desc: 'Centocinquantamila abitanti.', test: s => s.state.population >= 150000 },
  { id: 'aria', name: 'Finestre aperte', desc: 'Oltre cinquemila abitanti con aria quasi pulita.', test: s => s.state.population > 5000 && s.state.averages.pollution < 14 },
  { id: 'sicura', name: 'Porte senza chiave', desc: 'Oltre cinquemila abitanti e pochissimi reati.', test: s => s.state.population > 5000 && s.state.averages.crime < 18 },
  { id: 'colta', name: 'Una libreria per via', desc: 'Istruzione media sopra 110.', test: s => s.state.population > 5000 && s.state.eq >= 110 },
  { id: 'longeva', name: 'Nonni in bicicletta', desc: 'Aspettativa di vita oltre gli 85 anni.', test: s => s.state.population > 3000 && s.state.lifeExpectancy >= 85 },
  { id: 'rotaie', name: 'Si parte dal binario uno', desc: 'Un viaggio su tre con i mezzi pubblici.', test: s => { const t = s.state.transport.shares; return s.state.population > 5000 && t.bus + t.tram + t.rail + t.metro + t.ferry > 0.33; } },
  { id: 'pedali', name: 'Tutti in sella', desc: 'Il 15% dei viaggi in bici.', test: s => s.state.population > 3000 && s.state.transport.shares.bike >= 0.15 },
  { id: 'rinnovabile', name: 'Sole, vento e onde', desc: 'Corrente per diecimila abitanti senza combustibili.', test: s => s.state.population >= 10000 && lit(s) && !has(s, b => ['pp_coal', 'pp_oil', 'pp_gas', 'pp_nuclear', 'g_incin'].includes(b.type)) },
  { id: 'tesoro', name: 'Il forziere del comune', desc: 'Centomila fiorini in cassa senza debiti.', test: s => !s.state.sandbox && s.state.funds >= 100000 && !s.state.loans.length },
  { id: 'amato', name: 'Mai così applauditi', desc: 'Gradimento oltre 90 con cinquemila abitanti.', test: s => s.state.population > 5000 && s.state.approval >= 90 },
  { id: 'vicini', name: 'Buon vicinato', desc: 'Contratti attivi con due vicini.', test: s => s.state.neighbors.filter(n => n.deals.length).length >= 2 },
  { id: 'porto', name: 'Odore di gomene', desc: 'Il porto lavora a pieno ritmo.', test: s => s.portPower >= 20 },
  { id: 'volo', name: 'Si vola', desc: 'L\'aeroporto apre ai passeggeri.', test: s => s.airPower >= 6 },
  { id: 'turisti', name: 'Cartoline esaurite', desc: 'Diecimila visitatori l\'anno.', test: s => s.state.tourism >= 10000 },
  { id: 'risanata', name: 'Dai debiti al sereno', desc: 'Congeda il commissario.', test: s => s.flags.cured },
  { id: 'secolo', name: 'Cent\'anni di delibere', desc: 'Amministra la città per un secolo.', test: s => s.state.year - s.state.startYear >= 100 },
];
export function milestonesMonth(sim) {
  const { state, game } = sim;
  if (state.commissioner) sim.flags.wasRuled = true; else if (sim.flags.wasRuled) sim.flags.cured = true;
  for (const a of ACHIEVEMENTS) if (!state.achievements.includes(a.id) && a.test(sim)) { state.achievements.push(a.id); sim.goodwill += 3; game.emit('achievement', { id: a.id, name: a.name, desc: a.desc }); sim.report('achievement', { name: a.name }, 'good'); }
  for (const b of Object.values(BUILDINGS)) if (b.unlockPop && !state.unlocked.includes(b.id) && state.population >= b.unlockPop && state.year >= b.year) {
    if (b.offer) { if ((sim.researchAsk || 0) <= state.totalDays && !state.offers.some(o => o.kind === 'research')) { sim.researchAsk = state.totalDays + 1800; pushOffer(sim, 'research', { title: 'Un polo di ricerca avanzata', text: `L'ateneo nazionale cerca una sede per laboratori ad alta energia: ${florins(5000)} di contributo, trecento posti di lavoro e un rischio piccolo, ma non nullo, di incidenti.`, data: {} }, 180); } }
    else sim.unlock(b.id);
  }
  // the price of advanced research
  if (state.averages && sim.rng.chance(0.0012)) for (const b of sim.world.buildings.values()) if (b.type === 'r_research' && b.powered) { sim.report('labAccident', { x: b.x, y: b.y }, 'bad'); game.triggerDisaster('toxic', b.x, b.y); break; }
  const p = state.population; for (const m of [500, 1000, 2500, 5000, 10000, 20000, 30000, 50000, 75000, 100000, 150000, 200000, 300000]) if (p >= m && sim.flags.popMark < m) { sim.flags.popMark = m; sim.report('popMark', { n: fmt(m) }, 'good'); }
}
// Once a year: what the new catalogue brings.
export function techYear(sim) {
  const { state, game } = sim, y = state.year, names = [];
  for (const t of Object.values(TOOLS)) if (t.year === y && y > 1900) { const b = t.building && BUILDINGS[t.building]; if (b?.unlockPop && !state.unlocked.includes(b.id)) continue; names.push(t.name); game.emit('unlock', { what: t.building || t.id, kind: t.building ? 'building' : 'tool', name: t.name }); sim.report('tech', { name: t.name, what: t.building || t.id }, 'good'); }
  for (const o of ORDINANCES) if (o.year === y) { names.push(o.name); game.emit('unlock', { what: o.id, kind: 'ordinance', name: o.name }); sim.report('techLaw', { name: o.name }, 'neutral'); }
  if (names.length) game.emit('toast', { text: `Novità del ${y}: ${names.join(', ')}.`, tone: 'good' });
}

// Original scenarios: maps, starting towns built with ordinary commands, timed events, goals and evaluation.
import { HAZ } from './constants.js';
import { BUILDINGS, buildingDef } from './catalog.js';
import { buildTown } from './planner.js';
import { fmt, florins } from './sim/util.js';

export { findSite, placeNear, wireTo, populate } from './planner.js';
export { buildDemoCity } from './demo.js';

// ------------------------------------------------------------------ measures used by goals
const countBuildings = (g, test) => { let c = 0; for (const b of g.world.buildings.values()) if (!b.abandoned && test(b)) c++; return c; };
/** Percentage of residents whose home passes a test on its tile. */
const residents = (g, test) => { const w = g.world; let all = 0, k = 0; for (const b of w.buildings.values()) if (b.people > 0 && /^(R[LH]|h)_/.test(b.type)) { all += b.people; if (test(b.y * w.size + b.x, b)) k += b.people; } return all ? 100 * k / all : 0; };
const definition = g => SCENARIOS.find(q => q.id === g.state.scenario?.id);
const mean = (g, layer) => { const w = g.world; let s = 0, c = 0; for (const b of w.buildings.values()) if (/^R/.test(b.type)) { s += w[layer][b.y * w.size + b.x]; c++; } return c ? Math.round(s / c / 2.55) : 0; };
const SMOKE = 26, FRESH_AIR = 31, RED_ZONE = 14; // pollution bytes (10% and 12%), tiles
export const METRICS = {
  population: { label: 'Abitanti', get: g => g.state.population },
  funds: { label: 'Cassa', unit: 'ƒ', get: g => Math.round(g.state.funds) },
  debt: { label: 'Debito residuo', unit: 'ƒ', get: g => Math.round((g.state.loans || []).reduce((t, l) => t + (l.remaining || 0), 0)) },
  approval: { label: 'Gradimento', unit: '%', get: g => Math.round(g.state.approval) },
  pollution: { label: 'Inquinamento nelle case', unit: '%', get: g => mean(g, 'pollution') },
  crime: { label: 'Criminalità nelle case', unit: '%', get: g => mean(g, 'crime') },
  tourism: { label: 'Visitatori l\'anno', get: g => Math.round(g.state.tourism || 0) },
  eq: { label: 'Istruzione', get: g => Math.round(g.state.eq || 0) },
  unemployment: { label: 'Disoccupazione', unit: '%', get: g => Math.round(g.state.unemployment || 0) },
  cleanPower: { label: 'Potenza rinnovabile', unit: 'MW', get: g => { let p = 0; for (const b of g.world.buildings.values()) if (/^pp_(hydro|wind|solar|tidal|geo)$/.test(b.type)) p += b.output ?? BUILDINGS[b.type].power; return Math.round(p); } },
  dirtyPlants: { label: 'Centrali a combustibile', get: g => countBuildings(g, b => /^(pp_coal|pp_oil|pp_gas|g_incin)$/.test(b.type)) },
  rubble: { label: 'Caselle di macerie', get: g => g.world.hazard.reduce((c, h) => c + (h === HAZ.RUBBLE), 0) },
  neighbours: { label: 'Vicini collegati', get: g => (g.state.neighbors || []).filter(q => q.links?.trade?.road || q.links?.trade?.rail).length },
  railLinks: { label: 'Vicini collegati via treno', get: g => (g.state.neighbors || []).filter(q => q.links?.trade?.rail).length },
  habitats: { label: 'Habitat costruiti', get: g => countBuildings(g, b => buildingDef(b.type).cat === 'habitat') },
  leisure: { label: 'Luoghi di svago', get: g => countBuildings(g, b => buildingDef(b.type).cat === 'leisure') },
  smoke: { label: 'Residenti che respirano fumo', unit: '%', get: g => Math.ceil(residents(g, i => g.world.pollution[i] > SMOKE)) },
  makers: { label: 'Addetti nelle fabbriche', get: g => Math.round(g.state.jobsFilled?.I || 0) },
  coalPlants: { label: 'Centrali a carbone', get: g => countBuildings(g, b => b.type === 'pp_coal') },
  seaside: { label: 'Lidi e porticcioli con aria pulita', get: g => countBuildings(g, b => /^p_(beach|marina)$/.test(b.type) && g.world.pollution[b.y * g.world.size + b.x] <= FRESH_AIR && g.sim.hasRoad(b)) },
  redZone: { label: 'Residenti a meno di 14 caselle dal cratere', unit: '%', get: g => { const c = g.state.scenario?.spot; return c ? Math.ceil(residents(g, (_, b) => Math.hypot(b.x - c.x, b.y - c.y) < RED_ZONE)) : 0; } },
  sheltered: { label: 'Residenti raggiunti da pompieri e medici', unit: '%', get: g => Math.floor(residents(g, i => g.world.fire[i] > 60 && g.world.health[i] > 60)) },
  eruptions: { label: 'Eruzioni superate', get: g => { const sc = g.state.scenario, all = (definition(g)?.events || []).filter(e => e.disaster === 'volcano' && e.month < (sc?.month || 0)).length; return Math.max(0, all - g.state.disasters.filter(d => d.type === 'volcano').length); } },
  hospitals: { label: 'Ospedali', get: g => countBuildings(g, b => b.type === 's_hospital') },
};
const goal = (metric, op, value, label) => ({ metric, op, value, label });

export const SCENARIOS = [
  {
    id: 'ginestra', name: 'La rinascita di Cala Ginestra', city: 'Cala Ginestra', year: 1950, difficulty: 'easy', size: 'small', seed: 'ginestra', years: 8,
    terrain: { hills: 0.4, water: 0.5, trees: 0.6, coast: 'S', river: 1 },
    brief: 'La piena d\'autunno ha lasciato fango e macerie in un borgo di pescatori. Ripulisci, ricostruisci e riporta i villeggianti sulla spiaggia.',
    tips: ['Demolisci le macerie prima di tracciare nuove zone.', 'Lidi e porticcioli contano solo se una strada arriva entro tre caselle e il fumo resta lontano.', 'Musei, pubblicità turistica e strade verso i vicini portano altri villeggianti: d\'estate arrivano in tanti, d\'inverno pochi.'],
    goals: [goal('population', '>=', 6500), goal('rubble', '<=', 5), goal('seaside', '>=', 5), goal('tourism', '>=', 900)],
    town: { blocks: 3, plant: 'pp_oil', services: ['s_clinic', 's_school'], wounds: 45 },
    events: [{ month: 40, disaster: 'flood' }],
  },
  {
    id: 'ciminiere', name: 'Fumo sul golfo', city: 'Porto Fuliggine', year: 1962, difficulty: 'normal', size: 'medium', seed: 'ciminiere', years: 14,
    terrain: { hills: 0.35, water: 0.5, trees: 0.3, coast: 'E', river: 1 },
    brief: 'Le fabbriche danno lavoro a tutti e tosse a quasi tutti. Cambia aria alla città senza lasciarla senza stipendio.',
    tips: ['Le due vecchie centrali a carbone vanno sostituite, non solo spente: prima la potenza nuova, poi le ruspe.', 'Sposta le case, oppure tieni un viale alberato fra loro e le fabbriche. Limiti alle emissioni e depuratori fanno il resto.'],
    goals: [goal('population', '>=', 32000), goal('coalPlants', '<=', 0), goal('smoke', '<=', 5), goal('makers', '>=', 6500)],
    town: { blocks: 6, plant: 'pp_coal', plants: 2, mixed: true, dense: 0.8, share: 0.85, crowd: 0.55, services: ['s_police', 's_fire', 's_clinic', 's_school'] },
    events: [{ month: 30, disaster: 'toxic' }, { month: 110, disaster: 'fire' }],
  },
  {
    id: 'lampara', name: 'L\'isola che spense il carbone', city: 'Isola Lampara', year: 2004, difficulty: 'normal', size: 'medium', seed: 'lampara', years: 14,
    terrain: { hills: 0.55, water: 0.45, trees: 0.5, coast: 'island', river: 1 },
    brief: 'Una sola vecchia centrale tiene accesa tutta l\'isola. Gli isolani hanno votato: solo sole, vento e acqua, senza restare al buio.',
    tips: ['I mulini rendono di più in quota.', 'Demolisci la centrale solo quando le rinnovabili bastano.'],
    goals: [goal('population', '>=', 12000), goal('cleanPower', '>=', 300), goal('dirtyPlants', '<=', 0), goal('approval', '>=', 50)],
    town: { blocks: 4, plant: 'pp_coal', services: ['s_police', 's_fire', 's_hospital', 's_school'] },
    events: [{ month: 60, disaster: 'storm' }, { month: 130, disaster: 'blackout' }],
  },
  {
    id: 'cambiali', name: 'Il cassetto delle cambiali', city: 'Montecambio', year: 1978, difficulty: 'normal', size: 'medium', seed: 'cambiali', years: 20,
    terrain: { hills: 0.5, water: 0.3, trees: 0.5, coast: 'W', river: 1 },
    brief: 'La giunta precedente ha comprato una fontana sonora e tre inaugurazioni. A te ha lasciato il cassetto con le ricevute.',
    tips: ['Taglia con cautela: sotto il 75% dei fondi arrivano gli scioperi.', 'Una città che cresce paga i debiti meglio di una spremuta.'],
    goals: [goal('debt', '<=', 0), goal('funds', '>=', 5000), goal('approval', '>=', 45)],
    town: { blocks: 5, plant: 'pp_gas', plants: 4, services: ['s_police', 's_fire', 's_hospital', 's_school', 's_museum', 'p_arena'] },
    funds: 10000, loans: [{ amount: 15000, rate: 7 }, { amount: 7000, rate: 8.5 }],
    events: [{ month: 24, disaster: 'riot' }],
  },
  {
    id: 'brontolona', name: 'La montagna brontolona', city: 'Pietrafumo', year: 1926, difficulty: 'normal', size: 'medium', seed: 'brontolona', years: 12,
    terrain: { hills: 0.8, water: 0.35, trees: 0.6, coast: 'S', river: 2 },
    brief: 'I geologi danno alla montagna due anni di pazienza. Prepara pompieri, medici e quartieri fuori tiro: dopo la prima eruzione ce ne sarà una seconda, e la città dovrà essere in piedi lo stesso.',
    tips: ['Il cartello «Monte Brontolone» segna il cratere: costruisci case ad almeno quattordici caselle da lì.', 'Le squadre dei pompieri raffreddano e deviano la lava. Una seconda centrale dall\'altra parte della città evita il buio.', 'La seconda eruzione arriva dopo sei anni e mezzo.'],
    goals: [goal('eruptions', '>=', 2), goal('population', '>=', 15000), goal('redZone', '<=', 3), goal('sheltered', '>=', 80), goal('rubble', '<=', 30)],
    town: { blocks: 4, plant: 'pp_coal', services: ['s_fire', 's_clinic', 's_school'], crater: 'Monte Brontolone' },
    events: [{ month: 18, disaster: 'quake' }, { month: 24, disaster: 'volcano' }, { month: 60, disaster: 'landslide' }, { month: 78, disaster: 'volcano' }],
  },
  {
    id: 'binari', name: 'Quattro binari per Roccasparsa', city: 'Roccasparsa', year: 1902, difficulty: 'normal', size: 'large', seed: 'binari', years: 24,
    terrain: { hills: 0.45, water: 0.3, trees: 0.7, coast: 'none', river: 2 },
    brief: 'Contrade isolate, mercati lontani e un capostazione molto ottimista. Porta la ferrovia ai confini e trasforma le contrade in una città.',
    tips: ['I binari vogliono pendenze dolci e curve in piano.', 'Un vicino è collegato quando la linea va dal bordo della mappa a una stazione.'],
    goals: [goal('railLinks', '>=', 3), goal('population', '>=', 32000), goal('eq', '>=', 62)],
    town: { blocks: 3, plant: 'pp_coal', services: ['s_clinic', 's_school'] },
    events: [{ month: 100, disaster: 'landslide' }, { month: 220, disaster: 'fire' }],
  },
  {
    id: 'chele', name: 'Chele d\'agosto', city: 'Marina Scogliera', year: 1988, difficulty: 'easy', size: 'medium', seed: 'chele', years: 10,
    terrain: { hills: 0.4, water: 0.6, trees: 0.45, coast: 'S', river: 1 },
    brief: 'Ogni agosto un granchio alto come un campanile viene a scegliersi un cappello. Trasforma l\'inconveniente in una stagione turistica.',
    tips: ['Getti d\'acqua e granite lo mettono di buon umore: un granchio contento lascia una perla.', 'Le sirene della polizia lo innervosiscono.'],
    goals: [goal('tourism', '>=', 5000), goal('population', '>=', 18000), goal('approval', '>=', 55)],
    town: { blocks: 4, plant: 'pp_oil', services: ['s_police', 's_fire', 's_hospital', 's_school'], seaside: true },
    events: [7, 19, 31, 43, 55, 67, 79, 91, 103].map(month => ({ month, disaster: 'crab' })),
  },
  {
    id: 'orizzonte', name: 'Orizzonte 2060', city: 'Nuova Lanterna', year: 2060, difficulty: 'normal', size: 'large', seed: 'orizzonte', years: 25,
    terrain: { hills: 0.28, water: 0.28, trees: 0.4, coast: 'W', river: 1 },
    brief: 'Il consiglio sogna una città verticale. Fai crescere quella di pietra fino a meritarsi il primo habitat, senza perdere aria buona e buonumore.',
    tips: ['A 60.000 abitanti il ministero concede il progetto delle Terrazze e un contributo per costruirlo: altrove ne servirebbero il doppio.', 'Un habitat consuma quanto un quartiere: tieni da parte sessanta megawatt. La fusione costa cara, ma toglie ogni pensiero.'],
    goals: [goal('habitats', '>=', 1), goal('approval', '>=', 52), goal('pollution', '<=', 10)],
    grants: [{ population: 60000, unlock: 'h_terrace', funds: 45000, headline: 'Il ministero scommette su Nuova Lanterna', body: 'Approvato il primo habitat: il progetto è in municipio e metà della spesa la paga lo Stato.' }],
    town: { blocks: 9, crowd: 0.65, plant: 'pp_geo', plants: 4, services: ['s_police', 's_fire', 's_hospital', 's_school', 's_college', 's_library'] },
    funds: 60000, events: [{ month: 70, disaster: 'meteor' }, { month: 190, disaster: 'quake' }],
  },
];

// ------------------------------------------------------------------ evaluation
const reached = (g, v) => (g.op === '>=' ? v >= g.value : v <= g.value);
export function goalLabel(g) { const m = METRICS[g.metric]; return g.label || `${m.label}: ${g.op === '>=' ? 'almeno' : 'al massimo'} ${m.unit === 'ƒ' ? florins(g.value) : fmt(g.value) + (m.unit ? ' ' + m.unit : '')}`; }

export function setupScenario(game, sc) {
  const s = game.state;
  const free = s.sandbox; s.sandbox = true; // the starting town is a gift; it still goes through every normal rule
  buildTown(game, sc.town);
  s.sandbox = free;
  if (sc.funds !== undefined) s.funds = sc.funds;
  if (sc.loans) s.loans = sc.loans.map(l => { const i = l.rate / 100; return { amount: l.amount, rate: l.rate, year: s.year, remaining: l.amount, years: 20, payment: Math.round(l.amount * i / (1 - (1 + i) ** -20)) }; });
  s.scenario = {
    id: sc.id, name: sc.name, brief: sc.brief, status: 'active', month: 0, fired: 0,
    deadline: { year: sc.year + sc.years, month: 0 },
    goals: sc.goals.map(g => ({ metric: g.metric, op: g.op, value: g.value, target: g.value, label: goalLabel(g), unit: METRICS[g.metric].unit || '', current: 0, done: false })),
  };
  if (sc.town.crater) crater(game, sc.town.crater);
  refreshGoals(game);
}
/** The summit nearest to the town, but not on its doorstep, becomes the volcano of the story, marked by a sign. */
function crater(game, name) {
  const w = game.world, n = w.size, homes = [...w.buildings.values()], cx = homes.reduce((t, b) => t + b.x, 0) / homes.length, cy = homes.reduce((t, b) => t + b.y, 0) / homes.length; let best = null, bs = -1e9;
  for (let y = 6; y < n - 6; y++) for (let x = 6; x < n - 6; x++) { const i = y * n + x, d = Math.hypot(x - cx, y - cy); if (w.water[i] || w.bld[i] || w.net[i] || w.zone[i] || d < 15 || d > 32 || homes.some(b => Math.hypot(b.x - x, b.y - y) < 12)) continue; const s = w.minH(x, y) * 1.5 - Math.abs(d - 20); if (s > bs) { bs = s; best = { x, y }; } }
  if (!best) return;
  game.state.scenario.spot = best; game.exec({ tool: 'sign', x0: best.x, y0: best.y, text: name });
}
function refreshGoals(game) {
  let all = true;
  for (const g of game.state.scenario.goals) { g.current = METRICS[g.metric] ? METRICS[g.metric].get(game) : 0; g.done = reached(g, g.current); if (!g.done) all = false; }
  return all;
}
/** Months left before the deadline. */
export const monthsLeft = game => { const s = game.state, d = s.scenario?.deadline; return d ? Math.max(0, (d.year - s.year) * 12 + d.month - s.month) : Infinity; };

/** Called once a month by the game: fires timed events, updates goals, declares victory or defeat. */
export function monthlyScenario(game) {
  const s = game.state, sc = s.scenario;
  if (!sc || sc.status !== 'active') return sc?.status ?? null;
  sc.month++;
  const def = SCENARIOS.find(q => q.id === sc.id);
  for (const e of def?.events || []) if (e.month === sc.month) { const at = e.disaster === 'volcano' && sc.spot; if (at) game.triggerDisaster(e.disaster, at.x, at.y); else game.triggerDisaster(e.disaster); }
  for (const [k, q] of (def?.grants || []).entries()) if (s.population >= q.population && !(sc.given ??= []).includes(k)) { sc.given.push(k); game.sim.unlock(q.unlock); game.earn(q.funds); game.news({ headline: q.headline, body: q.body, tone: 'good' }); }
  const all = refreshGoals(game);
  // goals must hold after the town had time to move: no instant victories
  if (all && sc.month >= 6) finish(game, 'won');
  else if (s.over) finish(game, 'lost');
  else if (monthsLeft(game) <= 0) finish(game, 'lost');
  else game.emit('scenario', { status: 'active', scenario: sc, monthsLeft: monthsLeft(game) });
  return sc.status;
}
function finish(game, status) {
  const sc = game.state.scenario;
  sc.status = status; sc.endedAt = { year: game.state.year, month: game.state.month };
  if (status === 'won') game.news({ headline: `Obiettivo raggiunto: ${sc.name}`, body: 'Banda in piazza, discorsi brevi e dolci in abbondanza. Puoi continuare ad amministrare la città.', tone: 'good' });
  else game.news({ headline: 'Il tempo è scaduto', body: 'Gli obiettivi non sono stati raggiunti. La città però resta tua, se vuoi continuare.', tone: 'bad' });
  game.emit('scenario', { status, scenario: sc, monthsLeft: monthsLeft(game) });
}

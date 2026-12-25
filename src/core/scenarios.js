// Original scenarios: maps, starting towns built with ordinary commands, timed events, goals and evaluation. Plus the demo city.
import { NET, WATER, ZONE, HAZ, DIRS } from './constants.js';
import { BUILDINGS, TOOLS, buildingDef } from './catalog.js';
import { labelPower } from './networks.js';
import { hash2 } from './rng.js';
import { NEWCOMER_AGES } from './sim/state.js';

// ------------------------------------------------------------------ measures used by goals
const countBuildings = (g, test) => { let c = 0; for (const b of g.world.buildings.values()) if (!b.abandoned && test(b)) c++; return c; };
const mean = (g, layer) => { const w = g.world; let s = 0, c = 0; for (const b of w.buildings.values()) if (/^R/.test(b.type)) { s += w[layer][b.y * w.size + b.x]; c++; } return c ? Math.round(s / c / 2.55) : 0; };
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
  hospitals: { label: 'Ospedali', get: g => countBuildings(g, b => b.type === 's_hospital') },
};
const goal = (metric, op, value, label) => ({ metric, op, value, label });

export const SCENARIOS = [
  {
    id: 'ginestra', name: 'La rinascita di Cala Ginestra', city: 'Cala Ginestra', year: 1950, difficulty: 'easy', size: 'small', seed: 'ginestra', years: 8,
    terrain: { hills: 0.4, water: 0.5, trees: 0.6, coast: 'S', river: 1 },
    brief: 'La piena d\'autunno ha lasciato fango e macerie in un borgo di pescatori. Ripulisci, ricostruisci e riporta i villeggianti sulla spiaggia.',
    tips: ['Demolisci le macerie prima di rizonare.', 'Uno stabilimento balneare attira visitatori fin dal primo anno.'],
    goals: [goal('population', '>=', 9000), goal('rubble', '<=', 5), goal('leisure', '>=', 10)],
    town: { blocks: 3, plant: 'pp_oil', services: ['s_clinic', 's_school'], wounds: 45 },
    events: [{ month: 40, disaster: 'flood' }],
  },
  {
    id: 'ciminiere', name: 'Fumo sul golfo', city: 'Porto Fuliggine', year: 1962, difficulty: 'normal', size: 'medium', seed: 'ciminiere', years: 16,
    terrain: { hills: 0.35, water: 0.5, trees: 0.3, coast: 'E', river: 1 },
    brief: 'Le fabbriche danno lavoro a tutti e tosse a quasi tutti. Cambia aria alla città senza lasciarla senza stipendio.',
    tips: ['Allontana le case dalle fabbriche.', 'Limiti alle emissioni e alberi aiutano, ma rallentano la crescita.'],
    goals: [goal('population', '>=', 30000), goal('pollution', '<=', 7), goal('unemployment', '<=', 8)],
    town: { blocks: 5, plant: 'pp_coal', plants: 2, industry: 3, services: ['s_police', 's_fire', 's_clinic', 's_school'] },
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
    id: 'cambiali', name: 'Il cassetto delle cambiali', city: 'Montecambio', year: 1978, difficulty: 'normal', size: 'medium', seed: 'cambiali', years: 18,
    terrain: { hills: 0.5, water: 0.3, trees: 0.5, coast: 'W', river: 1 },
    brief: 'La giunta precedente ha comprato una fontana sonora e tre inaugurazioni. A te ha lasciato il cassetto con le ricevute.',
    tips: ['Taglia con cautela: sotto il 75% dei fondi arrivano gli scioperi.', 'Una città che cresce paga i debiti meglio di una spremuta.'],
    goals: [goal('debt', '<=', 0), goal('funds', '>=', 5000), goal('approval', '>=', 45)],
    town: { blocks: 5, plant: 'pp_gas', plants: 4, services: ['s_police', 's_fire', 's_hospital', 's_school', 's_museum', 'p_arena'] },
    funds: 10000, loans: [{ amount: 18000, rate: 7 }, { amount: 9000, rate: 8.5 }],
    events: [{ month: 24, disaster: 'riot' }],
  },
  {
    id: 'brontolona', name: 'La montagna brontolona', city: 'Pietrafumo', year: 1926, difficulty: 'normal', size: 'medium', seed: 'brontolona', years: 12,
    terrain: { hills: 0.8, water: 0.35, trees: 0.6, coast: 'S', river: 2 },
    brief: 'I geologi danno alla montagna due anni di pazienza. Prepara pompieri, ospedali e un piano B, poi fai ripartire tutto dopo l\'eruzione.',
    tips: ['Le squadre dei pompieri raffreddano e deviano la lava.', 'Tieni i quartieri nuovi lontani dalle alture.'],
    goals: [goal('population', '>=', 18000), goal('hospitals', '>=', 3), goal('rubble', '<=', 20)],
    town: { blocks: 4, plant: 'pp_coal', services: ['s_fire', 's_clinic', 's_school'] },
    events: [{ month: 18, disaster: 'quake' }, { month: 24, disaster: 'volcano' }, { month: 90, disaster: 'landslide' }],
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
    id: 'orizzonte', name: 'Orizzonte 2060', city: 'Nuova Lanterna', year: 2060, difficulty: 'normal', size: 'large', seed: 'orizzonte', years: 45,
    terrain: { hills: 0.28, water: 0.28, trees: 0.4, coast: 'W', river: 1 },
    brief: 'Il consiglio sogna una città verticale. Fai crescere quella di pietra fino a meritarsi il primo habitat, senza perdere aria buona e buonumore.',
    tips: ['Gli habitat richiedono 120.000 abitanti e molta energia.', 'La fusione costa cara ma toglie ogni pensiero.'],
    goals: [goal('habitats', '>=', 1), goal('approval', '>=', 52), goal('pollution', '<=', 10)],
    town: { blocks: 6, plant: 'pp_geo', plants: 2, services: ['s_police', 's_fire', 's_hospital', 's_school', 's_college', 's_library'] },
    funds: 60000, events: [{ month: 90, disaster: 'meteor' }, { month: 260, disaster: 'quake' }],
  },
];

// ------------------------------------------------------------------ evaluation
const reached = (g, v) => (g.op === '>=' ? v >= g.value : v <= g.value);
const nf = n => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
export function goalLabel(g) { const m = METRICS[g.metric]; return g.label || `${m.label}: ${g.op === '>=' ? 'almeno' : 'al massimo'} ${nf(g.value)}${m.unit ? ' ' + m.unit : ''}`; }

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
  refreshGoals(game);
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
  for (const e of def?.events || []) if (e.month === sc.month) game.triggerDisaster(e.disaster);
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

// ------------------------------------------------------------------ town planner (only uses game.exec)
/** Finds the squarest patch of dry, mostly flat land; score favours the coast a little. */
export function findSite(world, w, h, { margin = 2, near = null } = {}) {
  const n = world.size, good = new Int32Array((n + 1) * (n + 1)), S = n + 1;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = y * n + x, wat = world.water[i];
    const v = wat ? -6 : world.net[i] || world.bld[i] ? -8 : world.isFlat(x, y) ? 1 : -1;
    good[(y + 1) * S + x + 1] = v + good[y * S + x + 1] + good[(y + 1) * S + x] - good[y * S + x];
  }
  let best = null, bs = -Infinity;
  for (let y = margin; y + h <= n - margin; y++) for (let x = margin; x + w <= n - margin; x++) {
    const v = good[(y + h) * S + x + w] - good[y * S + x + w] - good[(y + h) * S + x] + good[y * S + x];
    const cx = near ? near.x : n / 2, cy = near ? near.y : n / 2, sc = v - Math.hypot(x + w / 2 - cx, y + h / 2 - cy) * (near ? w * 0.12 : w * 0.05);
    if (sc > bs) { bs = sc; best = { x, y, score: v / (w * h) }; }
  }
  return best;
}
/** Tries to place a building as close as possible to a point; returns the anchor or null. */
export function placeNear(game, type, cx, cy, maxR = 30, { access = true } = {}) {
  const def = BUILDINGS[type], w = game.world, n = w.size;
  for (let r = 0; r <= maxR; r++) for (let y = cy - r; y <= cy + r; y++) for (let x = cx - r; x <= cx + r; x++) {
    if (Math.max(Math.abs(x - cx), Math.abs(y - cy)) !== r || x < 0 || y < 0 || x + def.w > n || y + def.h > n) continue;
    let ok = true;
    for (let yy = y; yy < y + def.h && ok; yy++) for (let xx = x; xx < x + def.w && ok; xx++) { const i = yy * n + xx; ok = !w.bld[i] && !(w.net[i] & ~NET.WIRE) && (def.terrain === 'waterfall' || !w.water[i]); }
    if (!ok || (access && !nextToRoad(w, x, y, def.w, def.h))) continue;
    if (game.exec({ tool: 'b_' + type, x0: x, y0: y }).ok) return { x, y };
  }
  return null;
}
function nextToRoad(w, x, y, dw, dh) {
  for (let k = 0; k < dw; k++) for (const yy of [y - 1, y + dh]) if (w.inb(x + k, yy) && w.net[yy * w.size + x + k] & NET.ROAD) return true;
  for (let k = 0; k < dh; k++) for (const xx of [x - 1, x + dw]) if (w.inb(xx, y + k) && w.net[(y + k) * w.size + xx] & NET.ROAD) return true;
  return false;
}
/** Shortest wire run (over dry, unbuilt ground) from a tile set to the live grid, laid with ordinary commands. */
export function wireTo(game, from, limit = 60) {
  const w = game.world, n = w.size, prev = new Int32Array(n * n).fill(-2), q = [];
  const def = buildingDef(w.buildings.get(w.bld[from.y * n + from.x])?.type || '');
  for (let y = from.y; y < from.y + (def?.h || 1); y++) for (let x = from.x; x < from.x + (def?.w || 1); x++) { prev[y * n + x] = -1; q.push(y * n + x); }
  // the grid worth joining is the biggest connected one
  const grid = labelPower(w), mine = grid.label[from.y * n + from.x];
  let main = 0; for (let k = 1; k <= grid.count; k++) if (grid.sizes[k] > (grid.sizes[main] || 0)) main = k;
  if (!main || main === mine) return true;
  const live = i => grid.label[i] === main;
  for (let k = 0; k < q.length; k++) {
    const i = q[k], x = i % n, y = (i / n) | 0;
    if (live(i)) {
      const path = []; for (let j = prev[i]; j >= 0 && prev[j] !== -1; j = prev[j]) path.push([j % n, (j / n) | 0]);
      if (path.length > limit) return false;
      if (!path.length) return true;
      return path.length === 1 ? game.exec({ tool: 'wire', x0: path[0][0], y0: path[0][1] }).ok : game.exec({ tool: 'wire', points: path }).ok;
    }
    for (const [dx, dy] of DIRS) {
      const X = x + dx, Y = y + dy, j = Y * n + X;
      if (!w.inb(X, Y) || prev[j] !== -2 || w.water[j]) continue;
      const v = w.net[j];
      if (v & ~(NET.WIRE | NET.ROAD) || (v & NET.ROAD && !(w.net[i] & NET.ROAD) && !straightCross(w, X, Y, dx ? 0 : 1)) || (w.net[i] & NET.ROAD && v & NET.ROAD) || (w.net[i] & NET.ROAD && prev[i] >= 0 && j - i !== i - prev[i])) continue;
      prev[j] = i; q.push(j);
    }
  }
  return false;
}
/** Wires the empty tiles on the two middle lines of a block, so that power crosses it whatever stands there. */
function spine(game, X, Y, L) {
  const w = game.world, n = w.size;
  for (let k = 1; k < L; k++) for (const [x, y] of [[X + k, Y + 3], [X + 3, Y + k]]) { const i = y * n + x; if (w.inb(x, y) && !w.bld[i] && !w.zone[i] && !w.net[i] && !w.water[i]) game.exec({ tool: 'wire', x0: x, y0: y }); }
}
const straightCross = (w, x, y, axis) => { const has = (a, b) => w.inb(a, b) && w.net[b * w.size + a] & NET.ROAD; return axis === 0 ? !has(x - 1, y) && !has(x + 1, y) : !has(x, y - 1) && !has(x, y + 1); };

/** Puts finished houses, shops and works on zoned lots so that a town starts inhabited. */
export function populate(game, { share = 0.8, level = 2, x0 = 0, y0 = 0, x1 = 1e9, y1 = 1e9, big = true } = {}) {
  const w = game.world, n = w.size, code = [null, 'RL', 'RH', 'CL', 'CH', 'IL', 'IH'], people = { RL: [8, 12, 16, 20, 26], RH: [30, 55, 90, 140, 210], CL: [6, 10, 14, 20, 28], CH: [30, 60, 110, 180, 280], IL: [8, 12, 18, 24, 30], IH: [25, 45, 70, 100, 140] };
  let made = 0;
  const free = (x, y, s, z) => { for (let yy = y; yy < y + s; yy++) for (let xx = x; xx < x + s; xx++) { if (!w.inb(xx, yy)) return false; const i = yy * n + xx; if (w.zone[i] !== z || w.bld[i] || w.net[i] || w.hazard[i]) return false; } return true; };
  for (let y = Math.max(0, y0); y <= Math.min(n - 1, y1); y++) for (let x = Math.max(0, x0); x <= Math.min(n - 1, x1); x++) {
    const z = w.zone[y * n + x];
    if (!z || z >= ZONE.PORT || w.bld[y * n + x] || hash2(x, y, 5) > share) continue;
    const k = code[z], dense = k[1] === 'H', h = hash2(x, y, 9);
    let size = big && dense && h > 0.72 && free(x, y, 3, z) ? 3 : big && h > (dense ? 0.3 : 0.7) && free(x, y, 2, z) ? 2 : 1;
    const lv = Math.max(1, Math.min(5, Math.round(level + (hash2(x, y, 3) - 0.5) * 2.4)));
    let b = null;
    while (size && !(b = game.addBuilding(`${k}_${size}`, x, y, { level: lv, variant: Math.floor(hash2(x, y, 7) * 8), people: Math.round(people[k][lv - 1] * size * size * (0.8 + 0.2 * hash2(x, y, 11))) }))) size--;
    if (b) made++;
  }
  // the registry office counts them at once; from the first month on the simulation takes over
  let residents = 0; for (const b of w.buildings.values()) if (/^R[LH]_/.test(b.type)) residents += b.people || 0;
  game.state.population = residents;
  game.state.ages = NEWCOMER_AGES.map(a => a * residents);
  return made;
}

function buildTown(game, t = {}) {
  const w = game.world, n = w.size, L = 6, k = t.blocks || 3, span = k * L + 1;
  const site = findSite(w, Math.min(n - 6, span + 8), Math.min(n - 6, span + 8)), ox = site.x + 4, oy = site.y + 4, run = c => game.exec(c).ok;
  const cx = ox + (span >> 1), cy = oy + (span >> 1);
  game.exec({ tool: 'level', x0: cx, y0: cy, x1: ox, y1: oy }); game.exec({ tool: 'level', x0: cx, y0: cy, x1: ox + span - 1, y1: oy + span - 1 });
  game.exec({ tool: 'level', x0: cx, y0: cy, x1: ox + span - 1, y1: oy }); game.exec({ tool: 'level', x0: cx, y0: cy, x1: ox, y1: oy + span - 1 });
  // streets are laid block by block so that one bad tile does not cancel a whole avenue
  for (let a = 0; a <= k; a++) for (let b = 0; b < k; b++) {
    run({ tool: 'road', x0: ox + b * L, y0: oy + a * L, x1: ox + (b + 1) * L, y1: oy + a * L });
    run({ tool: 'road', x0: ox + a * L, y0: oy + b * L, x1: ox + a * L, y1: oy + (b + 1) * L });
  }
  for (const s of t.services || []) placeNear(game, s, cx, cy, 24);
  for (let b = 0; b < k; b++) for (let a = 0; a < k; a++) {
    const x = ox + a * L + 1, y = oy + b * L + 1, mid = Math.hypot(a - (k - 1) / 2, b - (k - 1) / 2) < 0.9, ind = a >= k - (t.industry || 1), tool = mid ? 'z_cl' : ind ? ((t.industry || 1) > 1 && a >= k - (t.industry || 1) + 1 ? 'z_ih' : 'z_il') : (a + b) % 4 === 3 ? 'z_cl' : 'z_rl';
    run({ tool, x0: x, y0: y, x1: x + L - 2, y1: y + L - 2 });
  }
  for (let b = 0; b < k; b++) for (let a = 0; a < k; a++) {
    const x = ox + a * L, y = oy + b * L;
    spine(game, x, y, L);
    if (a < k - 1) run({ tool: 'wire', x0: x + L, y0: y + 3 });
    if (b < k - 1) run({ tool: 'wire', x0: x + 3, y0: y + L });
  }
  const plants = [];
  for (let p = 0; p < (t.plants || 1); p++) { const at = placeNear(game, t.plant, ox + span + 2, cy + p * 5, 40, { access: false }); if (at) plants.push(at); }
  for (const p of plants) wireTo(game, p);
  // water: pumps by the nearest fresh water, one main along the central avenue
  supplyWater(game, ox, oy, span, 2 + (k * k >> 2));
  if (t.seaside) for (const s of ['p_beach', 'p_beach', 'p_marina', 'p_plaza']) { const at = placeNear(game, s, cx, cy, 60, { access: false }); if (at) wireTo(game, at, 60); }
  populate(game, { share: 0.72, level: 1.6, x0: ox, y0: oy, x1: ox + span, y1: oy + span, big: false });
  if (t.wounds) { // traces of the flood: razed lots and rubble, streets cleared
    const homes = [...w.buildings.values()].filter(b => buildingDef(b.type).cat === 'grow').sort((a, b) => hash2(a.x, a.y, 21) - hash2(b.x, b.y, 21)).slice(0, t.wounds);
    for (const b of homes) game.removeBuilding(b.id, { rubble: true });
  }
}
function supplyWater(game, ox, oy, span, pumps) {
  const w = game.world, n = w.size, L = 6, cx = ox + (span >> 1), cy = oy + (span >> 1);
  for (let y = oy + 3; y < oy + span; y += L) game.exec({ tool: 'pipe', x0: ox, y0: y, x1: ox + span - 1, y1: y });
  game.exec({ tool: 'pipe', x0: cx, y0: oy, x1: cx, y1: oy + span - 1 });
  // best sites touch fresh water; otherwise groundwater near town
  let best = null, bd = 34;
  for (let i = 0; i < n * n; i++) if (w.water[i] === WATER.FRESH && w.isFlat(i % n, (i / n) | 0)) { const d = Math.hypot(i % n - cx, ((i / n) | 0) - cy); if (d < bd) { bd = d; best = { x: i % n, y: (i / n) | 0 }; } }
  const at = best || { x: ox - 2, y: cy };
  for (let p = 0; p < pumps; p++) {
    const s = placeNear(game, 'w_pump', at.x, at.y, 24, { access: false });
    if (!s) return;
    wireTo(game, s);
    // pipe to the closest existing main
    let t = null, td = 1e9;
    for (let i = 0; i < n * n; i++) if (w.under[i] & 1) { const d = Math.abs(i % n - s.x) + Math.abs(((i / n) | 0) - s.y); if (d < td) { td = d; t = { x: i % n, y: (i / n) | 0 }; } }
    game.exec({ tool: 'pipe', x0: s.x, y0: s.y, x1: t ? t.x : s.x, y1: t ? t.y : s.y });
  }
}

/**
 * Lays out a large, serviced city using only commands, then fills its lots. For visual checks and performance tests.
 * Works on any map; the bigger and flatter, the bigger the city. Funds, speed and undo history are left as they were.
 */
export function buildDemoCity(game, { fill = 0.93, level = 3.2 } = {}) {
  const w = game.world, n = w.size, s = game.state, keep = { sandbox: s.sandbox, unlocked: [...(s.unlocked || [])], editor: s.editor };
  s.sandbox = true; s.editor = false;
  const L = 6, m = 3, run = c => game.exec(c).ok, year = id => (TOOLS[id]?.year || 0) <= s.year;
  // pick the grid phase whose lines meet the least water, then level gentle bumps block by block
  const K = Math.floor((n - 2 * m) / L), ox = m, oy = m;
  const dry = (x, y) => w.inb(x, y) && !w.water[y * n + x];
  const cell = [], C = (a, b) => (a < 0 || b < 0 || a >= K || b >= K ? null : cell[b * K + a]);
  for (let b = 0; b < K; b++) for (let a = 0; a < K; a++) {
    const X = ox + a * L, Y = oy + b * L; let land = 0, lo = 99, hi = 0;
    for (let y = Y; y <= Y + L; y++) for (let x = X; x <= X + L; x++) if (dry(x, y)) { land++; lo = Math.min(lo, w.minH(x, y)); hi = Math.max(hi, w.maxH(x, y)); }
    cell.push({ a, b, X, Y, ok: land >= (L + 1) ** 2 - 4 && hi - lo <= 4, land, flat: hi - lo });
  }
  // keep the largest connected set of usable blocks
  const seen = new Set(); let town = [];
  for (const c of cell) { if (!c.ok || seen.has(c)) continue; const grp = [c]; seen.add(c); for (let q = 0; q < grp.length; q++) for (const [dx, dy] of DIRS) { const o = C(grp[q].a + dx, grp[q].b + dy); if (o?.ok && !seen.has(o)) { seen.add(o); grp.push(o); } } if (grp.length > town.length) town = grp; }
  if (!town.length) { Object.assign(s, { sandbox: keep.sandbox, editor: keep.editor }); return { blocks: 0, buildings: 0 }; }
  const inTown = new Set(town), mx = town.reduce((t, c) => t + c.a, 0) / town.length, my = town.reduce((t, c) => t + c.b, 0) / town.length;
  for (const c of town) c.d = Math.hypot(c.a - mx, c.b - my);
  town.sort((p, q) => p.d - q.d || p.b - q.b || p.a - q.a);
  for (const c of town) if (c.flat && c.flat <= 2) run({ tool: 'level', x0: c.X + 3, y0: c.Y + 3, x1: c.X + 5, y1: c.Y + 5 });
  for (const c of town) {
    const { X, Y } = c;
    run({ tool: 'road', x0: X, y0: Y, x1: X + L, y1: Y }); run({ tool: 'road', x0: X, y0: Y, x1: X, y1: Y + L });
    run({ tool: 'road', x0: X + L, y0: Y, x1: X + L, y1: Y + L }); run({ tool: 'road', x0: X, y0: Y + L, x1: X + L, y1: Y + L });
  }
  // streets that jump rivers and gaps between districts: the line tool turns them into bridges
  let bridges = 0;
  for (const c of town) for (const [dx, dy] of [[1, 0], [0, 1]]) {
    if (inTown.has(C(c.a + dx, c.b + dy))) continue;
    for (let g = 2; g <= 4; g++) { const o = C(c.a + dx * g, c.b + dy * g); if (!inTown.has(o)) continue; const x0 = c.X + dx * L, y0 = c.Y + dy * L; if (run({ tool: 'road', x0, y0, x1: o.X, y1: o.Y })) bridges++; break; }
  }
  const far = town.at(-1).d || 1, center = town[0], hub = { x: center.X + 3, y: center.Y + 3 };
  // the industrial side is the one with most land away from the sea
  const ang = c => Math.atan2(c.b - my, c.a - mx), iAng = ang(town.at(-1)), delta = c => Math.abs(Math.atan2(Math.sin(ang(c) - iAng), Math.cos(ang(c) - iAng)));
  // services first: they claim whole blocks at regular intervals
  const used = new Set(), list = (type, every, start, min = 0) => { let k = start; for (; k < town.length; k += every) { const c = town.slice(k).find(q => !used.has(q) && q.d >= min); if (!c) break; if (run({ tool: 'b_' + type, x0: c.X + 1, y0: c.Y + 1 })) { used.add(c); c.kind = type; const d = BUILDINGS[type]; // companions share the block
    if (d.w <= 3) { run({ tool: 'b_s_library', x0: c.X + 4, y0: c.Y + 4 }); run({ tool: 'b_p_plaza', x0: c.X + 4, y0: c.Y + 1 }); run({ tool: 'b_p_garden', x0: c.X + 1, y0: c.Y + 4 }); run({ tool: 'b_s_clinic', x0: c.X + 5, y0: c.Y + 2 }); run({ tool: 'b_p_garden', x0: c.X + 2, y0: c.Y + 5 }); } else for (let q = 1; q < 6; q++) { run({ tool: 'b_p_garden', x0: c.X + 5, y0: c.Y + q }); run({ tool: 'b_p_garden', x0: c.X + q, y0: c.Y + 5 }); } } } };
  list('s_police', 20, 3); list('s_fire', 26, 9); list('s_school', 22, 6); list('s_hospital', 34, 12); list('p_big', 15, 1); list('s_college', 90, 20); list('s_museum', 90, 4); list('p_arena', 200, 30); list('p_zoo', 200, 44); list('s_prison', 400, Math.floor(town.length * 0.85));
  // power, generously sized for the finished city, on the industrial edge
  const plant = s.year >= 2050 ? 'pp_fusion' : s.year >= 1955 ? 'pp_nuclear' : 'pp_coal', need = town.length * 27, plants = [];
  for (let p = 0, got = 0; got < need && p < 14; p++) { const c = [...town].reverse().find(q => !used.has(q)); if (!c) break; used.add(c); c.kind = plant; if (run({ tool: 'b_' + plant, x0: c.X + 1, y0: c.Y + 1 })) { plants.push({ x: c.X + 1, y: c.Y + 1 }); got += BUILDINGS[plant].power; } }
  // rubbish: about a block for every thirteen, incinerators and recycling once they exist
  for (let k = 0; k < Math.ceil(town.length / 13); k++) {
    const c = [...town].reverse().find(q => !used.has(q)); if (!c) break; used.add(c); c.kind = 'waste';
    run({ tool: s.year >= 1975 ? 'b_g_incin' : 'b_g_landfill', x0: c.X + 1, y0: c.Y + 1 }); if (s.year >= 1970) for (const [x, y] of [[4, 1], [1, 4], [4, 4]]) run({ tool: 'b_g_recycle', x0: c.X + x, y0: c.Y + y });
  }
  // Homes everywhere, then offices from the centre outwards and works from the far edge inwards, until jobs match hands.
  const lots = town.filter(c => !used.has(c)), PER = { z_rl: 16, z_rh: 90, z_cl: 14, z_ch: 110, z_il: 18, z_ih: 70 }, sum = re => lots.reduce((t, c) => t + (re.test(c.kind) ? PER[c.kind] : 0), 0);
  for (const c of lots) { c.r = c.d / far; c.h = hash2(c.a, c.b, 31); c.kind = c.r < 0.62 || c.h > 0.7 ? 'z_rh' : 'z_rl'; }
  const edge = lots.filter(c => c.r > 0.45), works = (edge.length ? edge : lots.slice(1)).sort((p, q) => delta(p) - p.r * 0.6 - delta(q) + q.r * 0.6), shops = [...lots].sort((p, q) => p.r + p.h * 0.45 - q.r - q.h * 0.45);
  const big = Math.max(0, Math.min(1, Math.log10(Math.max(1, sum(/^z_r/) * 23 / 10000)))); // a town lives of workshops, a metropolis of offices
  for (let k = 0; k < works.length && sum(/^z_i/) < sum(/^z_r/) * (0.19 - 0.035 * big); k++) works[k].kind = works[k].h > 0.4 ? 'z_ih' : 'z_il';
  for (let k = 0; k < shops.length && sum(/^z_c/) < sum(/^z_r/) * (0.18 + 0.055 * big); k++) if (/^z_r/.test(shops[k].kind)) shops[k].kind = shops[k].r < 0.6 ? (shops[k].h > 0.36 ? 'z_cl' : 'z_ch') : 'z_cl';
  for (const c of lots) run({ tool: c.kind, x0: c.X + 1, y0: c.Y + 1, x1: c.X + L - 1, y1: c.Y + L - 1 });
  // one pylon over each street makes every block share the grid; buried mains follow the block centres
  for (const c of town) spine(game, c.X, c.Y, L);
  for (const c of town) {
    if (inTown.has(C(c.a + 1, c.b))) { run({ tool: 'wire', x0: c.X + L, y0: c.Y + 3 }); run({ tool: 'pipe', x0: c.X + 3, y0: c.Y + 3, x1: c.X + L + 3, y1: c.Y + 3 }); }
    if (inTown.has(C(c.a, c.b + 1))) { run({ tool: 'wire', x0: c.X + 3, y0: c.Y + L }); run({ tool: 'pipe', x0: c.X + 3, y0: c.Y + 3, x1: c.X + 3, y1: c.Y + L + 3 }); }
  }
  // waterworks: pumps in a cluster by fresh water, desalination on the coast in modern times
  let river = null, rd = 1e9;
  for (let i = 0; i < n * n; i++) if (w.water[i] === WATER.FRESH && w.isFlat(i % n, (i / n) | 0)) { const d = Math.hypot(i % n - hub.x, ((i / n) | 0) - hub.y); if (d < rd) { rd = d; river = { x: i % n, y: (i / n) | 0 }; } }
  const main = p => { let t = hub, d = 1e9; for (const c of town) { const q = Math.abs(c.X + 3 - p.x) + Math.abs(c.Y + 3 - p.y); if (q < d) { d = q; t = { x: c.X + 3, y: c.Y + 3 }; } } run({ tool: 'pipe', x0: p.x, y0: p.y, x1: t.x, y1: t.y }); };
  // a plant that cannot be wired is worse than none
  const keep1 = at => { if (wireTo(game, at)) { main(at); return true; } run({ tool: 'bulldoze', x0: at.x, y0: at.y }); return false; };
  const wet = river || hub, pumps = Math.ceil(town.length / 4);
  for (let p = 0; p < pumps; p++) { const at = placeNear(game, 'w_pump', wet.x, wet.y, 26, { access: false }); if (!at) break; keep1(at); }
  if (year('b_w_desal')) for (let p = 0, bad = 0; p < 4 && bad < 3; p++) { const at = placeNear(game, 'w_desal', hub.x + bad * 9, hub.y - bad * 9, n, { access: false }); if (!at) break; if (!keep1(at)) { bad++; p--; } }
  for (let p = 0; p < 2; p++) { const at = placeNear(game, 'w_tower', wet.x, wet.y, 26, { access: false }); if (at) { wireTo(game, at); main(at); } }
  for (const at of plants) wireTo(game, at);
  // public transport: a tram cross, a metro ring under the centre, a railway to the border
  const row = town.filter(c => c.b === center.b).sort((p, q) => p.a - q.a), col = town.filter(c => c.a === center.a).sort((p, q) => p.b - q.b);
  for (const c of row) run({ tool: 'tram', x0: c.X, y0: center.Y, x1: c.X + L, y1: center.Y });
  for (const c of col) run({ tool: 'tram', x0: center.X, y0: c.Y, x1: center.X, y1: c.Y + L });
  if (year('metro')) {
    const near = town.filter(c => Math.abs(c.a - center.a) <= 3 && Math.abs(c.b - center.b) <= 3);
    const X0 = Math.min(...near.map(c => c.X)) + 2, X1 = Math.max(...near.map(c => c.X)) + 2, Y0 = Math.min(...near.map(c => c.Y)) + 2, Y1 = Math.max(...near.map(c => c.Y)) + 2;
    run({ tool: 'metro', x0: X0, y0: center.Y + 2, x1: X1, y1: center.Y + 2 }); run({ tool: 'metro', x0: center.X + 2, y0: Y0, x1: center.X + 2, y1: Y1 });
    for (const [x, y] of [[X0, center.Y + 2], [X1, center.Y + 2], [center.X + 2, Y0], [center.X + 2, Y1], [center.X + 2, center.Y + 2]]) { run({ tool: 'dezone', x0: x, y0: y }); run({ tool: 'b_t_metro', x0: x, y0: y }); }
  }
  for (let k = 15; k < town.length; k += 45) { const at = placeNear(game, 't_bus', town[k].X + 2, town[k].Y + 2, 5); if (at) used.add(town[k]); }
  // roads out of town wherever a street can reach the border
  for (const side of [0, 1, 2, 3]) {
    const edge = [...town].sort((p, q) => (side === 0 ? p.b - q.b : side === 2 ? q.b - p.b : side === 1 ? q.a - p.a : p.a - q.a));
    for (const c of edge.slice(0, 24)) { const x = side === 1 ? c.X + L : c.X, y = side === 2 ? c.Y + L : c.Y; if (run({ tool: 'road', x0: x, y0: y, x1: side === 1 ? n - 1 : side === 3 ? 0 : x, y1: side === 0 ? 0 : side === 2 ? n - 1 : y })) break; }
  }
  railway(game, town, L);
  if (year('highway')) { // an outer artery with ramps, where the ground allows it
    const c = town.filter(q => !C(q.a, q.b - 1) || !inTown.has(C(q.a, q.b - 1))).sort((p, q) => p.d - q.d)[0];
    if (c) for (const y of [c.Y - 2, c.Y - 3]) if (y > 0 && run({ tool: 'highway', x0: c.X - 8, y0: y, x1: c.X + L + 8, y1: y })) { run({ tool: 'ramp', x0: c.X, y0: y + 1 }); run({ tool: 'road', x0: c.X, y0: y + 1, x1: c.X, y1: c.Y }); break; }
  }
  // seafront
  for (const [t, k] of [['p_beach', 4], ['p_marina', 1], ['t_ferry', 1]]) for (let q = 0; q < k; q++) { const at = placeNear(game, t, hub.x + (q % 2 ? 12 : -12), hub.y + (q > 1 ? 12 : -12), n, { access: false }); if (at) wireTo(game, at, 25); }
  for (const t of ['r_town', 'r_villa', 'r_statue', 'r_light', 'r_obs']) placeNear(game, t, hub.x, hub.y, 45, { access: false });
  const made = populate(game, { share: fill, level });
  s.sandbox = keep.sandbox; s.unlocked = keep.unlocked; s.editor = keep.editor;
  game.clearUndo();
  game.sim.prime();
  return { blocks: town.length, buildings: w.buildings.size, grown: made, links: bridges, centre: hub };
}
function railway(game, town, L) {
  const w = game.world, n = w.size;
  // a line just outside the grid, on the first side with a free straight corridor
  const X0 = Math.min(...town.map(c => c.X)), X1 = Math.max(...town.map(c => c.X)) + L, Y0 = Math.min(...town.map(c => c.Y)), Y1 = Math.max(...town.map(c => c.Y)) + L;
  for (const [a, b, c, d] of [[0, Y0 - 1, n - 1, Y0 - 1], [0, Y1 + 1, n - 1, Y1 + 1], [X0 - 1, 0, X0 - 1, n - 1], [X1 + 1, 0, X1 + 1, n - 1], [0, Y0 - 2, n - 1, Y0 - 2], [0, Y1 + 2, n - 1, Y1 + 2]]) {
    if (a < 0 || b < 0 || c >= n || d >= n) continue;
    const horizontal = b === d, len = n - 1;
    for (const [p, q] of [[0, len], [0, len >> 1], [len >> 1, len], [0, len / 3 | 0], [2 * len / 3 | 0, len]]) {
      if (!game.exec({ tool: 'rail', x0: horizontal ? p : a, y0: horizontal ? b : p, x1: horizontal ? q : a, y1: horizontal ? b : q }).ok) continue;
      const mid = (p + q) >> 1, at = placeNear(game, 't_rail', horizontal ? mid : a, horizontal ? b : mid, 30, { access: false });
      if (at) wireTo(game, at, 30);
      return true;
    }
  }
  return false;
}

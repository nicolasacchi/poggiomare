// What is going wrong, in order of importance, why, and which commands would help. Suggestions are tried with a preview before they are given.
import { judge } from '../core/life/lines-judge.js';
import { fleetFor, wayOf } from '../core/life/lines-ways.js';
import { enough, timesOf } from '../core/life/lines.js';
import { NET, UNDER, HAZ, ZONE, ZONE_SECTOR, NEUTRAL_TAX } from '../core/constants.js';
import { BUILDINGS, TOOLS, ORDINANCES, buildingDef } from '../core/catalog.js';
import { conducts } from '../core/networks.js';
import { councilReport } from '../core/advisors.js';
import { WHY_TEXT } from '../core/sim/growth.js';
import { LINE_NAMES, mandateLeft } from '../core/sim/economy.js';
import { greatOf } from '../core/great.js';
import { fmt, florins, elide } from '../core/sim/util.js';
import { defOf } from '../core/sim/shared.js';
import { monthsLeft } from '../core/scenarios.js';
import { sitesFor, areasFor, distances, centreOf, homesOf, beside, quarter } from './sites.js';
import { eachSet } from '../core/scan.js';
import { called, tagOf } from './names.js';
import { pledgesOf } from './pledges.js';
import { stalled } from '../core/inspect.js';
import { politicsProblems } from '../core/life/politics-advice.js';
import { vocationProblems } from '../core/life/vocation-advice.js';
import { rehearse } from './running.js';
import { ISSUES } from '../core/sim/approval.js';
import { H, restoreCost, nameOf } from '../core/life/heritage.js';
import { troubles } from '../core/life/country-view.js';
import { todayProblems, thirstyMachines } from './today.js';
import { offers as offersOf } from '../core/life/desk.js';
import { deskProblem } from './life/desk.js';
import { wearProblems } from './life/wear.js';
import { timesProblems } from './life/times.js';
import { marginsProblems } from './life/margins.js';
import { legalityProblems } from './life/legality.js';

const RESPONDER = { fire: 'fire', volcano: 'fire', sirocco: 'fire', bloom: 'fire', adrift: 'fire', riot: 'police' };
const SERVICE = { health: ['s_clinic', 's_hospital'], education: ['s_school', 's_library'], police: ['s_police'], fire: ['s_fire'], waste: ['g_recycle', 'g_landfill'], transit: ['t_bus'], traffic: ['t_bus'], pollution: ['p_big'], crime: ['s_police'], fireRisk: ['s_fire'] };
const POLL = { health: { ids: ['s_clinic', 's_hospital'], why: 'Servono cure vicine alle case.' }, school: { ids: ['s_school'], why: 'Servono aule vicine alle case.' }, crime: { ids: ['s_police'], why: 'Servono pattuglie; anche lavoro e scuole aiutano.' }, fire: { ids: ['s_fire'], why: 'Serve una caserma a distanza utile.' }, leisure: { ids: ['p_plaza', 'p_garden', 'p_big'], why: 'Servono piazze, verde e sport.' }, commute: { ids: ['t_bus'], why: 'Le case sono lontane dal lavoro: fermate, o zone di lavoro più vicine.' }, traffic: { ids: ['t_bus'], why: 'Troppe auto sulle stesse strade: fermate, strade parallele, viali.' }, waste: { ids: ['g_recycle', 'g_landfill'], why: 'I rifiuti restano in strada: serve altra capacità.' }, pollution: { ids: ['p_big'], why: 'Allontana le officine dalle case e pianta alberi.' }, taxes: { tax: true, why: 'Le tasse pesano.' } };
/** Map of the council's tip and the name the poll gives to the same trouble. */
const SAME = { health: 'health', education: 'school', police: 'crime', crime: 'crime', fire: 'fire', fireRisk: 'fire', waste: 'waste', traffic: 'traffic' };
const EMPTY = { commute: [['t_bus'], 'avvicina le case al lavoro'], crime: [['s_police'], 'pattuglie dove mancano'], waste: [['g_recycle', 'g_landfill'], 'altra capacità per i rifiuti'], pollution: [['p_big'], 'verde fra officine e case'], value: [['p_plaza', 'p_garden'], 'rialza il pregio della zona'] };
export const owned = (g, id) => !!TOOLS['b_' + id] && !g.toolLock('b_' + id);

/** Groups tiles that touch and returns them from the largest. */
function groups(w, test) {
  const n = w.size, seen = new Uint8Array(n * n), out = [];
  for (let y = w.y0; y < w.y1; y++) for (let s = y * n + w.x0, to = s + w.w; s < to; s++) { if (seen[s] || !test(s)) continue; const t = [s]; seen[s] = 1; for (let k = 0; k < t.length; k++) for (const j of beside(w, t[k])) if (j >= 0 && !seen[j] && test(j)) { seen[j] = 1; t.push(j); } out.push(t); }
  return out.sort((a, b) => b.length - a.length);
}
const box = (t, n) => { let x0 = 1e9, y0 = 1e9, x1 = 0, y1 = 0; for (const i of t) { const x = i % n, y = (i / n) | 0; x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); } return { x0, y0, x1, y1 }; };
/** The way is right even when the till is empty: the answer says what it costs. */
const fine = p => p.ok || /^Fondi insufficienti/.test(p.error || '');
/** Shortest line from a group of tiles to the nearest tile that already has what is missing, tried in order of distance. */
const spot = (w, i) => ({ x: i % w.size, y: (i / w.size) | 0 });
function joinLine(game, tool, tiles, isSource) {
  const w = quarter(game.world, spot(game.world, tiles[0] ?? 0)), n = w.size, d = distances(w, isSource), from = [...tiles].filter(i => d[i] > 0).sort((a, b) => d[a] - d[b]).slice(0, 40);
  for (const s of from) { let i = s; while (d[i] > 0) i = beside(w, i).find(j => j >= 0 && d[j] === d[i] - 1); const cmd = { tool, x0: s % n, y0: (s / n) | 0, x1: i % n, y1: (i / n) | 0 }, p = game.preview(cmd); if (fine(p)) return { cmd, cost: p.cost }; }
  return null;
}
/** When every straight way is built up: the shortest way around, over free land, drawn through its corners. */
function wayAround(game, tiles) {
  const w = quarter(game.world, spot(game.world, tiles[0] ?? 0)), n = w.size, isRoad = i => !!(w.net[i] & NET.ROAD), d = distances(w, isRoad, i => !w.bld[i] && !w.water[i] && !(w.net[i] & ~NET.WIRE)), s = tiles.filter(i => d[i] > 0).sort((a, b) => d[a] - d[b])[0]; if (s === undefined) return null;
  const at = i => [i % n, (i / n) | 0], points = [at(s)]; let i = s, dir = 0; while (d[i] > 0) { const near = beside(w, i).filter(j => j >= 0 && d[j] === d[i] - 1), j = near.includes(i + dir) ? i + dir : near[0]; if (dir && j - i !== dir) points.push(at(i)); dir = j - i; i = j; } points.push(at(i));
  const cmd = { tool: 'road', points }, p = game.preview(cmd); return fine(p) ? { cmd, cost: p.cost } : null;
}
const build = (cmd, why, cost) => ({ command: 'build', input: cmd, ...(cost === undefined ? {} : { cost }), why });
const clash = (a, b) => a.x0 <= b.x1 && a.x1 >= b.x0 && a.y0 <= b.y1 && a.y1 >= b.y0;
/** taken: the places already offered in the same answer, so that two remedies do not ask for one plot. within: no farther than so many tiles from near. */
function placeOf(game, ids, why, { taken = [], within, near, ...extra } = {}) {
  const box = within && near ? { x0: near.x - within, y0: near.y - within, x1: near.x + within, y1: near.y + within } : {};
  for (const id of ids) { if (!owned(game, id)) continue; const spot = q => ({ x0: q.x0, y0: q.y0, x1: q.x0 + q.w - 1, y1: q.y0 + q.h - 1 }), r = sitesFor(game, 'b_' + id, { limit: taken.length ? 4 : 1, near, ...box, ...extra }), s = r.sites.find(q => !taken.some(t => clash(spot(q), t))); if (s) taken.push(spot(s)); if (s) return build({ tool: 'b_' + id, x0: s.x0, y0: s.y0, ...(s.turn ? { turn: true } : {}) }, `${BUILDINGS[id].name}: ${why}`, s.cost); }
  return null;
}
/** The cheapest straight way from the network of the town to an edge of the map, where a neighbour begins. sides: 0 north, 1 east, 2 south, 3 west. */
export function borderLine(game, tool, sides = [0, 1, 2, 3]) {
  const w = game.world, n = w.size, bit = tool === 'rail' ? NET.RAIL : tool === 'highway' ? NET.HIGHWAY : NET.ROAD, from = []; eachSet(w, w.net, (i, v) => { if (v & bit) from.push(i); }); let best = null;
  for (const side of sides) { const far = i => [((i / n) | 0) - w.y0, w.x1 - 1 - (i % n), w.y1 - 1 - ((i / n) | 0), i % n - w.x0][side], seen = new Set(); let tries = 0;
    for (const i of [...from].sort((a, b) => far(a) - far(b))) { const x = i % n, y = (i / n) | 0, lane = side % 2 ? y : x; if (seen.has(lane)) continue; seen.add(lane); if (++tries > 14) break; const cmd = { tool, x0: x, y0: y, x1: [x, w.x1 - 1, x, w.x0][side], y1: [w.y0, y, w.y1 - 1, y][side] }, p = game.preview(cmd); if (fine(p) && (!best || p.cost < best.cost)) best = { cmd, cost: p.cost, side }; } }
  return best;
}
/** Banks of cells give back what others made: they are no plant to start with. */
export const stores = b => b.id === 'm_battery';
const SKY = /^pp_(solar|wind|offshore)$/, share = id => (id === 'pp_solar' ? 0.6 : 0.55);
/** What one plant gives, and how many like it the gap asks for. */
const plantWords = (id, need) => { const b = BUILDINGS[id], sky = SKY.test(id), k = Math.ceil(need / (b.power * (sky ? share(id) : 1))); return `${b.power} MW${sky ? ' con tempo buono, molti meno con tempo cattivo' : ''}, ${florins(b.upkeep)} l'anno${k > 1 ? `; ne servono circa ${k} così` : ''}`; };
/** A town that lives on sun and wind goes dark on a grey day although yesterday it had plenty: say it. */
function skyNote(game) { let top = 0; for (const b of game.world.buildings.values()) if (SKY.test(b.type) && !b.abandoned) top += BUILDINGS[b.type].power; return top > game.sim.state.power.demand * 0.3 ? ` Sole e vento danno al massimo ${fmt(top)} MW, molti meno nei giorni brutti: tieni un margine o una centrale che lavora sempre.` : ''; }
/** Plants worth buying now, by total cost over ten years for the power that is missing. */
export function plantChoice(game, need, count = 4) {
  const s = game.state, vow = s.scenario?.status === 'active' ? s.scenario.goals.find(g => /^(dirty|coal)Plants$/.test(g.metric))?.metric : null, broken = id => (vow === 'dirtyPlants' ? /^pp_(coal|oil|gas)$/ : vow ? /^pp_coal$/ : /^$/).test(id); // a scenario that wants no smoke is not helped by a new chimney
  return Object.values(BUILDINGS).filter(b => b.cat === 'power' && b.power > 0 && !stores(b) && !b.terrain && owned(game, b.id) && b.cost <= s.funds)
    .map(b => { const k = Math.max(1, Math.ceil(need / (b.power * (b.id === 'pp_wind' ? 0.55 : b.id === 'pp_solar' ? 0.6 : 1)))); return [k * (b.cost + b.upkeep * 10) + (k * b.cost > s.funds * 0.7 ? 1e5 : 0) + (broken(b.id) ? 1e6 : 0) + b.pollution * (s.year >= 2025 && s.modern && !s.modern.carbon.met ? 30 : 6), b.id]; }).sort((a, b) => a[0] - b[0]).map(q => q[1]).slice(0, count);
}

const GOAL = { seaside: ['p_beach', 'p_marina'], tourism: ['p_marina', 's_museum', 'p_zoo', 'p_arena'], cleanPower: ['pp_wind', 'pp_solar', 'pp_geo'], sea: ['w_treat'], eq: ['s_college', 's_school', 's_library'], hospitals: ['s_hospital'], sheltered: ['s_fire', 's_clinic'], leisure: ['p_plaza', 'p_garden'], smoke: ['p_big'], pollution: ['p_big'], crime: ['s_police'] };
/** One step towards a goal of the scenario, when a single command can make it. */
function goalFix(game, g, place, roadOut) {
  const s = game.state, w = game.world, P = s.power, why = `obiettivo «${g.label}»`;
  if (GOAL[g.metric]) return place(g.metric === 'cleanPower' || g.metric === 'tourism' ? GOAL[g.metric].filter(id => BUILDINGS[id].cost <= s.funds) : GOAL[g.metric], why);
  if (g.metric === 'rubble') { const p = game.preview({ tool: 'rubble', x0: w.x0, y0: w.y0 }); return p.ok ? build({ tool: 'rubble', x0: w.x0, y0: w.y0 }, why, p.cost) : null; }
  if (g.metric === 'debt') { const index = s.loans.reduce((k, l, i) => (l.remaining < s.funds - 3000 && (k < 0 || l.rate > s.loans[k].rate) ? i : k), -1); return index < 0 ? null : { command: 'repay_loan', input: { index }, cost: Math.ceil(s.loans[index].remaining), why }; }
  if (g.metric === 'neighbours') return roadOut();
  if (g.metric === 'dirtyPlants' || g.metric === 'coalPlants') { const old = [...game.world.buildings.values()].filter(b => (g.metric === 'coalPlants' ? /^pp_coal$/ : /^(pp_coal|pp_oil|pp_gas|g_incin)$/).test(b.type)).sort((a, b) => (a.output || 0) - (b.output || 0))[0]; if (!old || P.capacity - (old.output ?? BUILDINGS[old.type].power) < P.demand * 1.1) return place(plantChoice(game, P.demand * 1.1 - P.capacity + (old?.output ?? 0), 4), `${why}: prima di demolire la vecchia serve altra corrente`); return build({ tool: 'bulldoze', x0: old.x, y0: old.y }, `${why}: l'altra corrente basta anche senza`, game.preview({ tool: 'bulldoze', x0: old.x, y0: old.y }).cost); }
  return null;
}

/** A first quarter that works, ready as one batch: a street, houses at one end, workshops and a plant at the other, wires over the street. Tried on a copy of the map. */
export function foundation(game) {
  const s = game.state, plant = (l => l.find(b => b.power * (SKY.test(b.id) ? share(b.id) : 1) >= 28) || l[0])(plantChoice(game, 20, 12).map(id => BUILDINGS[id]).filter(b => b.w <= 5 && b.h <= 5 && b.cost < s.funds * 0.4)); if (!plant) return null; const up = Math.max(3, plant.h + 1);
  for (const a of areasFor(game, { w: 21, h: up + 4, limit: 8 }).sites) {
    const x = a.x0, r = a.y0 + up, jobs = [{ tool: 'road', x0: x, y0: r, x1: x + 20, y1: r }, { tool: 'z_rl', x0: x, y0: r + 1, x1: x + 7, y1: r + 3 }, { tool: 'z_rl', x0: x, y0: r - 3, x1: x + 5, y1: r - 1 }, { tool: 'z_cl', x0: x + 6, y0: r - 3, x1: x + 10, y1: r - 1 }, { tool: 'z_il', x0: x + 14, y0: r + 1, x1: x + 20, y1: r + 3 },
      { tool: 'b_' + plant.id, x0: x + 15, y0: r - 1 - plant.h, turn: false }, { tool: 'wire', x0: x + 16, y0: r - 1, x1: x + 16, y1: r + 1 }, { tool: 'wire', x0: x + 7, y0: r + 3, x1: x + 14, y1: r + 3 }, { tool: 'wire', x0: x + 3, y0: r - 1, x1: x + 3, y1: r + 1 }], t = rehearse(game, jobs); if (t.done === jobs.length && t.cost < s.funds * 0.6) return { jobs, cost: t.cost, x0: x, y0: a.y0 };
  }
  return null;
}

export function problemsOf(game, options) { const it = problemSteps(game, options); for (;;) { const { done, value } = it.next(); if (done) return value; } }
/** The same in pieces, for a server that has other cities to look after: nothing of the game may change between one and the next. */
export function* problemSteps(game, { limit = 10, fixes: withFixes = true } = {}) {
  const s = game.state, w = quarter(game.world, centreOf(game)), n = w.size, sim = game.sim, out = [], handled = new Set(), pop = s.population, N = n * n, taken = [], place = (ids, why, o) => placeOf(game, ids, why, { taken, ...o });
  /** fixes: a function, called only for the problems that will be shown, because looking for sites takes time. */
  const add = (id, severity, title, cause, fixes, where) => out.push({ id, severity: Math.round(severity), title, cause, ...(where ? { where } : {}), fixes });
  if (s.over) add('over', 100, 'Il mandato è finito', 'La città si può guardare ma non più amministrare.', () => []);
  for (const d of s.disasters || []) { const kind = RESPONDER[d.type] || 'medic', err = game.disasters.dispatchError(kind); add(`disaster_${d.id}`, 98, `Emergenza: ${d.name || d.type}`, err ? `In corso. ${err}.` : 'In corso: le squadre limitano i danni.', () => err || !Number.isFinite(d.x) ? [] : [{ command: 'dispatch', input: { unit: kind, x: Math.round(d.x), y: Math.round(d.y) }, why: 'inviare la squadra giusta sul posto' }], Number.isFinite(d.x) ? { x: Math.round(d.x), y: Math.round(d.y) } : undefined); }
  if (!w.buildings.size && !s.over && !s.editor) { const f = foundation(game), a = f || areasFor(game, { w: 13, h: 13, limit: 1 }).sites[0]; add('empty', 95, 'La terra è ancora vuota', 'Per far nascere un paese servono insieme strada, corrente, zone per abitare e lavorare; l\'acqua corrente viene subito dopo.', () => [f && { command: 'batch', input: { jobs: f.jobs, on_error: 'none' }, cost: f.cost, why: 'un primo rione completo: strada, case, botteghe, officine lontane dalle case, centrale e fili' }, { command: 'sites', input: { area: [25, 13] }, why: 'scegliere un altro luogo, ampio e dolce' }, { command: 'guide', input: {}, why: 'leggere le regole essenziali' }], a && { x: a.x0, y: a.y0 }); }

  yield;
  // --- power: too little, or not connected
  const P = s.power, wants = i => { const id = w.bld[i]; if (id) { const b = w.buildings.get(id), d = buildingDef(b?.type); return !!d && d.power < 0 && !b.shut; } return w.zone[i] > 0 && w.zone[i] < ZONE.PORT && !(w.net[i] & ~NET.WIRE); }, dark = i => !w.powered[i] && wants(i), any = w.zone.some(z => z) || w.buildings.size > 0;
  if (any && !s.over) {
    handled.add('power'); const spare = P.capacity - P.demand, lack = P.demand * 1.25 - P.capacity;
    if (P.capacity <= 0) add('power', 94, 'Nessuna centrale', 'Senza corrente non cresce nulla.', () => plantChoice(game, Math.max(20, P.demand)).slice(0, 2).map(id => place([id], plantWords(id, Math.max(20, P.demand)))));
    else if (spare < 0 || P.demand > P.capacity * 0.88 && pop > 200) add('power', spare < 0 ? 92 : 64, spare < 0 ? 'Corrente insufficiente' : 'Corrente quasi esaurita', `Domanda ${fmt(P.demand)} MW, capacità ${fmt(P.capacity)} MW${s.year >= 2000 && s.modern?.grid?.peakHour ? ` alle ${s.modern.grid.peakHour}, l'ora più tirata` : ''}.${skyNote(game)}`, () => plantChoice(game, Math.max(10, lack)).slice(0, 2).map(id => place([id], plantWords(id, Math.max(10, lack)))));
    // separate networks: one without a plant, or one short of power while another has some to spare
    const nets = P.capacity > 0 && !(s.totalDays < (s.blackoutUntil || 0)) ? groups(w, i => conducts(w, i)).map(t => ({ t, live: t.some(i => w.powered[i]), dark: t.filter(dark).length })) : [], live = nets.filter(q => q.live);
    const link = (q, to, why) => () => { const goal = new Set(to.flatMap(o => o.t)), j = joinLine(game, 'wire', q.t, i => goal.has(i)); return [j && build(j.cmd, why, j.cost)]; };
    /** Only huts that nobody has licensed: they have no wire because nobody ever thought of them. */
    const lost = q => q.t.every(i => !dark(i) || w.buildings.get(w.bld[i])?.illegal);
    for (const q of nets.filter(q => !q.live && q.dark).sort((a, b) => lost(a) - lost(b)).slice(0, 3)) add(`power_gap_${tagOf(w, q.t[0])}`, lost(q) ? 16 : 80 + Math.min(6, q.dark / 6), `${q.dark === 1 ? 'Una casella resta' : `${q.dark} caselle restano`} senza corrente`, `${q.dark === 1 ? 'Non è collegata' : 'Non sono collegate'} a una centrale: la corrente passa per fili, edifici e zone che si toccano, non attraverso una strada senza filo.${lost(q) ? ' Sono baracche senza licenza, sorte da sole lontano dalla città: un filo fin lì di solito non conviene. legality dice che cosa farne.' : ''}`, link(q, live, 'tirare un filo fino alla rete'), box(q.t, n));
    const short = live.filter(q => q.dark), rich = live.filter(q => !q.dark); if (short.length && rich.length) add(`power_split_${tagOf(w, short[0].t[0])}`, 88, 'Reti elettriche separate', 'Una parte della città è a corto di corrente mentre un\'altra rete, non collegata, ne ha da vendere.', link(short[0], rich, 'unire le due reti con un filo'), box(short[0].t, n));
  }
  yield;
  // --- lots without a street
  const access = distances(w, i => w.net[i] & (NET.ROAD | NET.TRAM | NET.BIKE) && !(w.net[i] & (NET.BRIDGE | NET.TUNNEL))), cut = groups(w, i => w.zone[i] && w.zone[i] < ZONE.PORT && !w.bld[i] && !(w.net[i] & ~NET.WIRE) && (access[i] < 0 || access[i] > 3));
  for (const b of w.buildings.values()) if (defOf(b.type)?.housing && b.people > 60 && sim.traffic.accessOf(b) < 0) { const near = { x0: b.x, y0: b.y, x1: b.x + b.w - 1, y1: b.y + b.h - 1 }, tiles = []; for (let y = near.y0; y <= near.y1; y++) for (let x = near.x0; x <= near.x1; x++) tiles.push(y * n + x); add(`apart_${b.id}`, 88, `${defOf(b.type).name}: nessuna strada`, `${fmt(b.people)} persone non possono raggiungere un lavoro. Serve una strada entro tre caselle, sulla terraferma.`, () => { const j = joinLine(game, 'road', tiles, i => !!(w.net[i] & NET.ROAD)) || wayAround(game, tiles); return [j && build(j.cmd, 'una strada fino al quartiere', j.cost)]; }, near); }
  for (const g of cut.slice(0, 2)) { const b = box(g, n); add(`road_${tagOf(w, g[0])}`, Math.min(84, 38 + g.length * 4), `${g.length === 1 ? 'Una casella di zona lontana' : `${g.length} caselle di zona lontane`} da ogni strada`, 'Un lotto si costruisce solo con una strada entro tre caselle.', () => { const j = joinLine(game, 'road', g, i => !!(w.net[i] & NET.ROAD)) || wayAround(game, g), mid = { tool: 'road', x0: b.x0, y0: (b.y0 + b.y1) >> 1, x1: b.x1, y1: (b.y0 + b.y1) >> 1 }, p = j ? null : game.preview(mid); return [j ? build(j.cmd, 'allacciarle alla rete stradale', j.cost) : p?.ok && build(mid, 'una strada in mezzo alla zona', p.cost)]; }, b); }

  yield;
  // --- water
  const W = s.water; if (any && pop + w.buildings.size > 0) {
    handled.add('water'); const thirsty = W.demand > 0 ? (W.shortage ?? 0) : 0, dry = i => { const id = w.bld[i]; if (!id || w.watered[i]) return false; const d = buildingDef(w.buildings.get(id).type); return !!d && d.water < 0; };
    if (thirsty > 0.04 && W.supply < W.demand || W.supply <= 0 && pop > 100) add('water', W.supply <= 0 ? 74 : 60 + 25 * Math.min(1, thirsty), W.supply <= 0 ? 'Niente acqua corrente' : 'Acqua insufficiente', `Domanda ${fmt(W.demand)}, portata ${fmt(W.supply)}, non serviti ${fmt(W.unserved || 0)}. Le pompe rendono molto di più accanto all'acqua dolce e in basso; devono avere corrente e tubature.${thirstyMachines(game)}`, () => [place(['w_pump'], 'altra portata'), { command: 'sites', input: { tool: 'b_w_pump', limit: 5 }, why: 'confrontare la portata attesa nei vari posti' }]);
    else if (W.supply > 0 && W.demand > W.supply * 0.92 && pop > 300) add('water', 48, 'Acqua quasi esaurita', `Domanda ${fmt(W.demand)}, portata ${fmt(W.supply)}: la prossima crescita resterebbe a secco.${thirstyMachines(game)}`, () => [place(['w_pump'], 'altra portata')]);
    if (W.supply > 0) {
      // pumps and pipes that touch make one network: the ones without a working pump carry nothing
      const own = new Uint8Array(N), flow = new Uint8Array(N); for (const b of w.buildings.values()) { const d = buildingDef(b.type); if (d.water > 0 || d.storage) for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) { own[y * n + x] = 1; if (d.water > 0 && b.output > 0) flow[y * n + x] = 1; } }
      const nets = groups(w, i => !!(w.under[i] & UNDER.PIPE) || own[i] === 1), live = nets.filter(t => t.some(i => flow[i])), size = t => t.filter(i => w.under[i] & UNDER.PIPE).length, main = [...nets].sort((a, b) => size(b) - size(a))[0], wet = new Uint8Array(N); for (const t of live) for (const i of t) wet[i] = 1;
      const G = groups(w, dry).filter(g => g.length > 3), stray = live.filter(t => t !== main);
      if (G.length && main && !main.some(i => flow[i]) && stray.length) { const goal = new Set(main); add('water_split', 76, 'Le pompe non raggiungono la rete', `Le tubature principali (${size(main)} caselle) non toccano nessuna pompa che lavora.`, () => { const j = joinLine(game, 'pipe', stray[0], i => goal.has(i)); return [j && build(j.cmd, 'collegare la pompa alla rete', j.cost)]; }, box(stray[0], n)); }
      else if (G.length && (W.supply >= W.demand || stray.length)) { if (W.supply >= W.demand && thirsty > 0.04 && stray.length) { const goal = new Set(main); add('water_split', 70, 'Reti idriche separate', 'Una pompa ha acqua da vendere ma non è collegata alla rete principale.', () => { const j = joinLine(game, 'pipe', stray[0], i => goal.has(i)); return [j && build(j.cmd, 'unire le due reti', j.cost)]; }, box(stray[0], n)); }
        for (const g of G.slice(0, 2)) add(`water_gap_${tagOf(w, g[0])}`, 50 + Math.min(14, g.length / 6), `${g.length} caselle edificate senza acqua`, 'Le tubature servono fino a tre caselle di distanza, se arrivano da una pompa che lavora.', () => { const j = joinLine(game, 'pipe', g, i => wet[i] === 1); return [j && build(j.cmd, 'portare la tubatura', j.cost)]; }, box(g, n)); }
    }
  }
  yield;
  // --- money
  handled.add('budget'); const inc = sim.lastIncome || 0, exp = sim.lastExpense || 0, net = inc - exp;
  if (!s.sandbox && !s.over) {
    const fixes = []; if (s.taxes.R <= NEUTRAL_TAX + 1.5) fixes.push({ command: 'set_tax', input: { key: 'R', percent: s.taxes.R + 1 }, why: `un punto vale circa ${florins((sim.proj.income.taxR || 0) / Math.max(1, s.taxes.R))} l'anno, ma frena un poco gli arrivi` }); else for (const [k, who] of [['C', 'botteghe'], ['I', 'officine']]) if (s.taxes[k] <= NEUTRAL_TAX + 1.5) { fixes.push({ command: 'set_tax', input: { key: k, percent: s.taxes[k] + 1 }, why: `le case pagano già molto: un punto sulle ${who} vale circa ${florins((sim.proj.income[`tax${k}`] || 0) / Math.max(1, s.taxes[k]))} l'anno` }); break; }
    const heavy = Object.entries(sim.proj.expense).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, v]) => `${(LINE_NAMES.expense[k] || k).toLowerCase()} ${florins(v)}`).join(', ');
    // what can be given up: the dearest contract with a neighbour, the dearest policy that brings nothing in
    s.neighbors.forEach((q, side) => q.deals.forEach((d, index) => { if (!d.region && d.dir === 'buy' && d.price > exp * 0.06 && net < 0) fixes.push({ command: 'cancel_deal', input: { side, index }, cost: Math.round(d.price * Math.min(1, d.months / 60)), why: `il contratto con ${q.name} costa ${florins(d.price)} l'anno: conviene un impianto proprio; la cifra è la penale` }); }));
    const law = net < 0 && ORDINANCES.filter(o => s.ordinances[o.id] && (o.cost || 0) > (o.income || 0)).sort((a, b) => b.cost - a.cost)[0]; if (law) fixes.push({ command: 'set_ordinance', input: { id: law.id, active: false }, why: `«${law.name}» costa circa ${florins(law.cost * pop / 1000)} l'anno` });
    const dear = net < 0 && ['transport', 'parks', 'culture', 'college', 'police'].map(k => [k, sim.proj.expense[k] || 0]).sort((a, b) => b[1] - a[1])[0]; if (dear && s.funding[dear[0]] > 90 && dear[1] > exp * 0.08) fixes.push({ command: 'set_funding', input: { department: dear[0], percent: 90 }, why: `${LINE_NAMES.expense[dear[0]].toLowerCase()}: risparmio di circa ${florins(dear[1] * 0.1)} l'anno, senza scioperi` });
    if (s.funds < 0 && s.loanLimit >= 500) fixes.unshift({ command: 'take_loan', input: { amount: Math.min(s.loanLimit, Math.ceil((-s.funds + Math.max(0, -net) + 500) / 500) * 500) }, why: `al ${s.loanRate}%: toglie subito il rosso e ferma il conto dei mesi; poi vanno pareggiati i conti` });
    else if (s.loanLimit > 0 && s.funds < 2000 && net > 0) fixes.push({ command: 'take_loan', input: { amount: Math.min(3000, s.loanLimit) }, why: `al ${s.loanRate}%: conviene solo per opere che rendono` });
    if (s.funds < 0) add('red', 93, 'Cassa in rosso', `Saldo ${florins(s.funds)}, da ${s.monthsInRed} mesi. ${s.commissioner ? `Il commissario è già qui e ${mandateLeft(sim) > 1 ? `fra ${mandateLeft(sim)} mesi` : 'fra un mese'} il mandato finisce, se la gestione è ancora in perdita.` : 'Se dura arriva il commissario e poi finisce il mandato.'} ${net < 0 ? `Mancano ${florins(-net)} l'anno. ` : 'I conti di oggi sono in attivo: basta non spendere. '}Voci maggiori: ${heavy}.`, () => fixes);
    else if (net < 0) { const months = s.funds / (-net / 12); add('deficit', months < 12 ? 78 : months < 36 ? 55 : pop < 400 ? 14 : 34, 'Si spende più di quanto entra', `Perdita di ${florins(-net)} l'anno, cassa per ${months > 99 ? 'più di otto anni' : `${Math.floor(months)} mesi`}. Voci maggiori: ${heavy || 'nessuna'}.${pop < 3000 ? ' In un paese piccolo il rimedio è crescere.' : ''}`, () => fixes); }
  }
  // cuts outlive the emergency that made them, the commissioner's too: nothing in the game puts the money back
  const lean = Object.keys(s.funding).filter(d => s.funding[d] < 90 && (sim.proj.expense[d] || 0) > 0), gap = d => sim.proj.expense[d] * (100 / Math.max(1, s.funding[d]) - 1);
  if (lean.length && !s.commissioner && s.funds > 0) { let room = sim.proj.net; const back = lean.sort((a, b) => gap(a) - gap(b)).filter(d => (room -= gap(d)) >= 0).slice(0, 3); if (back.length) add('lean', 47, lean.length === 1 ? 'Un settore ha i fondi ridotti' : `${lean.length} settori hanno i fondi ridotti`, 'Con meno fondi i servizi coprono meno case e sotto il 75% si sciopera. I conti di oggi permettono di rimetterli.', () => back.map(d => ({ command: 'set_funding', input: { department: d, percent: 100 }, why: `${LINE_NAMES.expense[d]?.toLowerCase() || d}: circa ${florins(gap(d))} in più l'anno` }))); }
  const roadOut = () => { const free = s.neighbors.map((v, i) => (v.links?.road || v.links?.trade?.road ? -1 : i)).filter(i => i >= 0), b = free.length && borderLine(game, 'road', free); return b && build(b.cmd, `strada fino a ${s.neighbors[b.side].name}: commerci e contratti`, b.cost); };
  yield;
  // --- what people complain about, with the building that answers
  if (pop > 250 && !s.over) for (const q of (s.poll?.issues || []).slice(0, 4)) { const cure = POLL[q.id]; if (!cure || q.weight < 0.1) continue; add(`poll_${q.id}`, 22 + Math.min(1, q.weight) * 40 + Math.max(0, 55 - s.approval) * 0.7, `La gente si lamenta: ${q.label.toLowerCase()}`, `Pesa per ${elide(q.share)}% del malcontento; consenso ${Math.round(s.approval)}. ${cure.why}`, () => [cure.tax ? { command: 'set_tax', input: { key: 'R', percent: Math.max(8, s.taxes.R - 1) }, why: 'sollievo subito, meno entrate' } : place(cure.ids, cure.why), { command: 'people', input: {}, why: 'leggere tutto il sondaggio' }]); }
  yield;
  // --- room to grow
  const D = s.demand, name = { R: 'case', C: 'botteghe', I: 'officine' }, zt = { R: 'z_rl', C: 'z_cl', I: 'z_il' }; if (any && !s.over) { handled.add('zones');
    const free = { R: 0, C: 0, I: 0 }; eachSet(game.world, w.zone, (i, z) => { if (z < ZONE.PORT && !w.bld[i] && !(w.net[i] & ~NET.WIRE)) free[ZONE_SECTOR[z]]++; });
    for (const k of ['R', 'C', 'I']) { const thin = k === 'R' ? 18 : 9; if (D[k] > 0.12 && free[k] < thin) { add(`room_${k}`, 40 + D[k] * 34, `Richiesta di ${name[k]} senza posto`, `Domanda ${Math.round(D[k] * 100)}%, lotti liberi ${free[k]}.`, () => { const work = k === 'I', homes = work ? homesOf(game) : [], look = (w, h) => areasFor(game, { w, h, limit: work ? 80 : 5, ...(work ? {} : { near: centreOf(game) }) }).sites, all = look(5, 5), some = [...all, ...look(5, 3), ...look(3, 5)].filter(q => q.road_distance <= 3 && !q.beyond_road_reach), calm = q => homes.every(b => Math.max(b.x - q.x1, q.x0 - b.x - b.w + 1, b.y - q.y1, q.y0 - b.y - b.h + 1) > 5), open = q => !taken.some(t => clash(q, t)), a = some.find(q => calm(q) && open(q)) || all.find(q => calm(q) && open(q)) || (work && homes.length ? null : some.find(open) || all.find(open)); if (a) taken.push(a); return [a && build({ tool: zt[k], x0: a.x0, y0: a.y0, x1: a.x1, y1: a.y1 }, a.road_distance > 1 ? `nuova zona; poi strada (dista ${a.road_distance}) e filo` : 'nuova zona accanto alla strada; controlla poi la corrente', (a.x1 - a.x0 + 1) * (a.y1 - a.y0 + 1) * TOOLS[zt[k]].cost), { command: 'sites', input: { area: [5, 5] }, why: 'confrontare altri posti' }]; }); } }
    for (const k of ['R', 'C', 'I']) { const c = s.caps?.[k]; if (c?.limit && c.used > c.limit * 0.94) add(`cap_${k}`, 58, `Tetto raggiunto per ${name[k]}`, k === 'R' ? 'Per crescere ancora serve svago: parchi, piazze, musei, spiagge, sport.' : 'Per crescere ancora servono strade e ferrovie verso i vicini, porto o aeroporto.', () => [k === 'R' ? place(['p_big', 'p_plaza', 'p_garden'], 'svago per i residenti') : roadOut(), k !== 'R' && { command: 'neighbours', input: {}, why: 'vedere quali vicini non sono collegati' }]); }
  }
  yield;
  // --- free lots that nobody takes though the town asks for them
  if (any && !s.over && pop > 300) for (const k of ['C', 'I']) {
    if (!(D[k] > 0.3)) continue; const by = { workers: [], freight: [] }; let open = 0; eachSet(w, w.zone, (i, z) => { if (z >= ZONE.PORT || ZONE_SECTOR[z] !== k || w.bld[i] || w.net[i] & ~NET.WIRE || !w.powered[i] || w.hazard[i] || sim.traffic.access[i] < 0) return; open++; by[stalled(sim, k, i)]?.push(i); });
    const [why, l] = Object.entries(by).sort((a, b) => b[1].length - a[1].length)[0]; if (l.length < 12 || by.workers.length + by.freight.length < open * 0.6) continue; const some = l.filter((_, j) => j % Math.ceil(l.length / 300) === 0), close = i => some.filter(j => Math.abs(j % n - i % n) <= 12 && Math.abs(((j / n) | 0) - ((i / n) | 0)) <= 12), core = some.map(close).reduce((a, c) => (c.length > a.length ? c : a)), b = box(core, n), at = { x: (b.x0 + b.x1) >> 1, y: (b.y0 + b.y1) >> 1 }, off = q => core.every(i => Math.max(i % n - q.x1, q.x0 - i % n, ((i / n) | 0) - q.y1, q.y0 - ((i / n) | 0)) > 5); // where they are thickest
    add(`stalled_${k}`, 46, `${fmt(l.length)} lotti per ${name[k]} liberi da tempo`, why === 'workers' ? `La città chiede ${name[k]} (domanda ${Math.round(D[k] * 100)}%), ma vicino a quei lotti mancano persone in cerca di lavoro${s.unemployment > 5 ? `, anche se in città ${elide(Math.round(s.unemployment))}% non ne ha: abita troppo lontano` : ''}. Aiutano case più vicine, o una linea di mezzi che ci arrivi; altre zone di lavoro, per ora, no.` : `La città chiede officine (domanda ${Math.round(D[k] * 100)}%), ma da lì le merci ci mettono troppo ad arrivare fuori città. Serve un'altra via: una strada o una ferrovia fino al confine, oppure un porto.`,
      () => { if (why === 'freight') return [roadOut(), { command: 'neighbours', input: {}, why: 'vedere quali confini sono ancora chiusi' }]; const q = areasFor(game, { w: 8, h: 5, near: at, limit: 40 }).sites.find(q => q.road_distance !== null && q.road_distance <= 3 && q.pollution < 12 && !taken.some(t => clash(q, t)) && (k === 'C' || off(q))); if (q) taken.push(q); return [q && build({ tool: 'z_rl', x0: q.x0, y0: q.y0, x1: q.x1, y1: q.y1 }, 'case vicine a quei lotti; poi strada in mezzo, filo e tubo', 40 * TOOLS.z_rl.cost), { command: 'sites', input: { area: [8, 5], near: at }, why: 'confrontare altri posti lì vicino' }]; }, b);
  }
  yield;
  // --- what was promised to who came with a petition
  for (const p of pledgesOf(game)) if (p.kind === 'build' && p.days_left < 330) add(`promised_${p.id}_${p.x - w.ox}_${p.y - w.oy}`, 28 + (330 - p.days_left) / 330 * 40, `Promesso: ${p.text}`, `Va costruito entro ${p.within} caselle da ${called(w, p.x, p.y)}. ${p.days_left > 45 ? `Restano ${Math.round(p.days_left / 30)} mesi` : `Restano ${p.days_left} giorni`}: se non si fa, il quartiere se ne ricorda e il consenso scende.`,
    () => { if (!owned(game, p.id)) return []; const r = sitesFor(game, `b_${p.id}`, { near: { x: p.x, y: p.y }, x0: p.x - p.within, y0: p.y - p.within, x1: p.x + p.within, y1: p.y + p.within, limit: 8 }).sites.find(q => Math.hypot(q.x0 - p.x, q.y0 - p.y) <= p.within && !taken.some(t => clash({ x0: q.x0, y0: q.y0, x1: q.x0 + q.w - 1, y1: q.y0 + q.h - 1 }, t))); return [r ? build({ tool: `b_${p.id}`, x0: r.x0, y0: r.y0, ...(r.turn ? { turn: true } : {}) }, 'mantenere la parola, abbastanza vicino da contare', r.cost) : { command: 'map', input: { x0: p.x - p.within, y0: p.y - p.within, x1: p.x + p.within, y1: p.y + p.within }, why: 'lì vicino non c\'è un posto libero: scegliere che cosa spostare' }]; }, { x: p.x, y: p.y });
  yield;
  // --- desk
  deskProblem(game, add); for (const o of offersOf(s)) add(`offer_${o.id}`, o.kind === 'rescue' ? 94 : 36, `Sul tavolo: ${o.title}`, o.text, () => [{ command: 'answer_offer', input: { id: o.id, accept: true }, why: 'accettare' }, { command: 'answer_offer', input: { id: o.id, accept: false }, why: 'rifiutare' }], Number.isFinite(o.x) ? { x: o.x, y: o.y } : undefined);
  for (const p of s.honours?.proposals || []) add(`honour_${p.id}`, 60, 'Una lode da riscuotere', `Tre opere fra cui scegliere: ${p.options.map(id => BUILDINGS[id]?.name || id).join(', ')}.`, () => p.options.map(id => ({ command: 'choose_honour', input: { proposal: p.id, work: id }, why: BUILDINGS[id]?.desc || id })));
  for (const b of w.buildings.values()) { const g = greatOf(b.type); if (g && g.done === 2 && !b.pick) add(`choice_${b.id}`, 62, 'Un cantiere aspetta una decisione', buildingDef(b.type).name, () => [{ command: 'choose_work', input: { building: b.id, choice: 'a' }, why: 'prima proposta' }, { command: 'choose_work', input: { building: b.id, choice: 'b' }, why: 'seconda proposta' }], { x: b.x, y: b.y }); }
  let rubble = 0, first = -1; eachSet(game.world, w.hazard, (i, v) => { if (v === HAZ.RUBBLE) { rubble++; if (first < 0) first = i; } }); if (rubble) { add('rubble', rubble > 20 ? 50 : 26, rubble === 1 ? 'Una casella di macerie' : `${rubble} caselle di macerie`, rubble === 1 ? 'Occupa terreno e abbassa il pregio.' : 'Occupano terreno e abbassano il pregio.', () => { const p = game.preview({ tool: 'rubble', x0: w.x0, y0: w.y0 }); return [p.ok && build({ tool: 'rubble', x0: w.x0, y0: w.y0 }, rubble === 1 ? 'sgomberarla' : 'sgomberarle tutte', p.cost)]; }, { x: first % n, y: (first / n) | 0 }); }
  if (s.scenario?.status === 'active') { const miss = s.scenario.goals.filter(g => !g.done); if (miss.length) add('scenario', monthsLeft(game) < 24 ? 72 : 44, `Scenario: ${miss.length === 1 ? 'un obiettivo' : `${miss.length} obiettivi`} da raggiungere`, `Mancano ${monthsLeft(game)} mesi. ${miss.map(g => `${g.label}, ora ${fmt(g.current)}`).join('; ')}.`, () => [...miss.map(g => goalFix(game, g, place, roadOut)).filter(Boolean).slice(0, 3), { command: 'scenario', input: {}, why: 'rileggere obiettivi e consigli' }]); }
  const blame = Object.entries(sim.blame || {}).sort((a, b) => b[1] - a[1])[0]; if (sim.abandonRate > 0.03 && blame) add('abandoned', 56, `Il ${Math.round(sim.abandonRate * 100)}% degli edifici è vuoto`, `Motivo principale: ${WHY_TEXT[blame[0]] || blame[0]}.${blame[0] === 'freight' ? ' Le officine devono raggiungere in fretta un confine o un porto: con una sola uscita, e trafficata, non basta.' : ''}`, () => [blame[0] === 'freight' ? roadOut() : EMPTY[blame[0]] && place(EMPTY[blame[0]][0], EMPTY[blame[0]][1]), { command: 'buildings', input: { state: 'abandoned', limit: 10 }, why: 'vedere dove' }]);

  yield;
  // --- the contemporary city: peak hour, fibre, data halls, rents, carbon
  const wetPipe = b => { const near = i => !!(w.under[i] & UNDER.PIPE && w.watered[i]), t = []; for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) t.push(y * n + x); const j = W.supply - W.demand > 0 ? joinLine(game, 'pipe', t, near) : null; return j && build(j.cmd, 'portarle l\'acqua', j.cost); };
  todayProblems(game, add, { build: place, pipe: wetPipe });

  yield;
  // --- everything else comes from the council, with a place to put the remedy when there is one
  let council = []; try { council = councilReport(game); } catch { /* a council without data keeps silent */ }
  for (const a of council) for (const t of a.tips) {
    // the same trouble named by the people and by the council is one problem, with both reasons
    const heard = !/Sciopero/.test(t.text) && out.find(p => p.id === `poll_${SAME[t.overlay]}`); if (heard && t.tone !== 'good') { heard.cause += ` ${t.text}`; heard.severity = Math.max(heard.severity, Math.round(8 + t.priority * 7.5)); continue; }
    if (t.overlay && handled.has(t.overlay) || t.panel === 'budget' && !/Sciopero/.test(t.text) || (/degli edifici è vuoto/.test(t.text) && out.some(p => p.id === 'abandoned')) || ['works', 'honours'].includes(t.panel) || t.priority < 3 || t.tone === 'good' || /Emergenza in corso/.test(t.text)) continue;
    add(`council_${a.id}_${out.length}`, 8 + t.priority * 7.5, `${a.role}`, t.text, () => {
      const cures = /depuratore/.test(t.text) ? ['w_treat'] : /università/.test(t.text) ? ['s_college'] : /biblioteche/.test(t.text) ? ['s_library'] : SERVICE[t.overlay] || [], fixes = []; if (/Sciopero/.test(t.text)) { const d = Object.keys(s.strikes || {})[0]; if (d) fixes.push({ command: 'set_funding', input: { department: d, percent: 100 }, why: 'riportare i fondi al pieno' }); }
      if (cures.length && t.priority >= 4) fixes.push(place(cures, 'dove serve a più persone')); if (/bordo della mappa/.test(t.text)) fixes.push(roadOut()); if (/preparata per/.test(t.text) && s.times) fixes.push({ command: 'set_protection', input: { level: Math.min(100, (s.times.ready || 0) + 20) }, why: 'un fondo più alto per la protezione civile' }, { command: 'times', input: {}, why: 'vedere che cosa manca e quanto costa' }); const law = /L'ordinanza «([^»]+)»/.exec(t.text), o = law && ORDINANCES.find(q => q.name === law[1]); if (o && !s.ordinances[o.id]) fixes.push({ command: 'set_ordinance', input: { id: o.id, active: true }, why: o.desc }); if (t.overlay) fixes.push({ command: 'map', input: { layers: ['base', t.overlay] }, why: 'vedere dove' }); return fixes;
    });
  }
  yield;
  // --- vita A: districts, old town
  if (s.heritage?.f?.neglected) {
    const bad = []; for (const b of w.buildings.values()) if (b.decay >= H.neglected) bad.push(b); bad.sort((a, b) => b.decay - a.decay || a.id - b.id);
    if (bad.length) add('heritage_neglected', 18 + Math.min(22, bad.length * 1.5), `${bad.length === 1 ? 'Un edificio antico trascurato' : `${fmt(bad.length)} edifici antichi trascurati`}`, `Muri rovinati: tolgono valore alle strade intorno e, arrivati in fondo, cadono. Il fondo per i restauri è al ${s.heritage.fund}%.`, () => [...bad.slice(0, 2).map(b => ({ command: 'restore_building', input: { building: b.id }, cost: restoreCost(b), why: `rimettere a posto ${nameOf(b)}, rovinato al ${Math.round(b.decay)}%` })), ...(s.heritage.fund < 100 ? [{ command: 'set_heritage_fund', input: { percent: 100 }, why: 'fermare la rovina degli altri' }] : [])]);
  }
  for (const d of s.districts?.list ?? []) if (d.f?.people > 200 && d.f.mood < 40 && d.f.mood < s.approval - 10) add(`district_${d.id}_mood`, 20 + Math.min(20, (s.approval - d.f.mood) * 0.6), `Scontento nel quartiere «${d.name}»`, `Contenti ${d.f.mood} su 100, in città ${Math.round(s.approval)}. ${d.f.why.length ? `Si lamentano di: ${d.f.why.slice(0, 3).map(k => (ISSUES[k] || k).toLowerCase()).join(', ')}.` : ''}`, () => [{ command: 'districts', input: { district: d.id }, why: 'vedere cifre, regole e motivi' }, ...(d.rules?.tax_r > 0 && d.f.why.includes('taxes') ? [{ command: 'set_district_rule', input: { district: d.id, rule: 'tax_r', value: null }, why: 'togliere le tasse in più sulle case' }] : [])]);

  // --- vita B: vote, challenge
  politicsProblems(game, add, out);

  // --- vita C: lines
  for (const l of s.lines?.list || []) {
    const route = wayOf(game.world, l), J = judge(s, game.world, l, route), { why } = J, q = l.stops[0], peak = l.fleet?.peak || 0, fleet = (n, t) => ({ command: 'edit_line', input: { id: l.id, fleet: { peak: n } }, why: t }); if (!q || !['broken', 'full', 'empty', 'thin'].includes(J.code) || ((J.code === 'empty' || J.code === 'thin') && !(l.f?.n > 1))) continue;
    add(`line_${l.id}`, { broken: 66, full: 52, empty: 24 }[J.code] ?? 14, `${l.name}: ${J.text[0].toLowerCase()}${J.text.slice(1)}`, [J.reason && `${J.reason}.`, J.cure, J.money].filter(Boolean).join(' '), () => [...(J.code === 'full' && peak < 60 ? [fleet(Math.min(60, Math.max(peak + 1, Math.ceil(peak * l.f.load / 0.8))), 'più mezzi nelle ore di punta')] : J.code === 'full' && (l.fare ?? 1) < 2 ? [{ command: 'edit_line', input: { id: l.id, fare: (l.fare ?? 1) < 1 ? 1 : 2 }, why: 'più mezzi non ne può avere: con un biglietto più caro sale meno gente' }] : why === 'long_wait' ? [fleet(Math.min(60, Math.max(peak + 1, fleetFor(timesOf(l, route).turn).peak)), 'più mezzi nelle ore di punta')] : why === 'too_many' ? [fleet(enough(l, timesOf(l, route).turn, l.f.load || 0), 'togliere i mezzi di troppo')] : why === 'too_dear' ? [{ command: 'edit_line', input: { id: l.id, fare: 1 }, why: 'il biglietto solito' }] : []), J.code === 'broken' ? { command: 'lines', input: { id: l.id }, why: 'vedere fermate e percorso' } : { command: 'lines', input: { id: l.id, advice: true }, why: 'provare che cosa la migliorerebbe' }], { x0: q.x, y0: q.y, x1: q.x, y1: q.y });
  }

  // --- vita E: wear
  wearProblems(game, add);

  // --- vita F: times
  timesProblems(game, add);

  // --- vita G: margins
  if (s.margins) marginsProblems(game, add, place);

  // --- vita H: legality
  if (s.legality) legalityProblems(game, add);

  // --- vita I: country
  if (s.country) for (const t of troubles(game)) add(t.id, t.severity * 7, t.title, t.cause, () => [...(t.fix ? [{ command: 'set_country', input: t.fix, why: { water: 'dare più acqua ai campi', land: 'tutelare quelli che restano', feasts: 'riportare le feste al solito' }[Object.keys(t.fix)[0]] }] : []), ...(t.sea && !s.ordinances.fermo_pesca ? [{ command: 'set_ordinance', input: { id: 'fermo_pesca', active: true }, why: 'lasciare al pesce il tempo di nascere' }] : []), { command: 'country', input: { part: t.id === 'no_feasts' ? 'town' : 'land' }, why: 'vedere le cifre' }]);

  // --- vita J: vocation
  vocationProblems(game, add);

  // what the council says and a system has already said better, with its remedy, is said once
  const TWIN = [[/chi le ricatta/, 'blackmail'], [/al nido/, 'nursery'], [/^Mezzi pieni|viaggia (quasi|mezza) vuota/, 'line_']]; for (let k = out.length - 1; k >= 0; k--) if (out[k].id.startsWith('council_') && TWIN.some(([re, id]) => re.test(out[k].cause) && out.some(p => p.id.startsWith(id)))) out.splice(k, 1);
  out.sort((a, b) => b.severity - a.severity); const problems = []; for (const { fixes, ...p } of out.slice(0, limit)) { problems.push(withFixes ? { ...p, fixes: (fixes?.() || []).filter(Boolean).slice(0, 4).map(f => (f.cost > s.funds && !s.sandbox ? { ...f, affordable: false } : f)) } : p); if (withFixes) yield; }
  return { count: out.length, problems, ...(out.length > limit ? { more: out.length - limit } : {}) };
}

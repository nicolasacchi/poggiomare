// The "why" behind a tile: merges the simulation's facts into the inspect window and explains them in plain Italian.
import { NET, ZONE, HAZ } from './constants.js';
import { GROW, buildingDef } from './catalog.js';

/** Facts of sim.describe() the inspect window already shows under another name. */
const SHOWN = new Set(['Lavoratori', 'Produzione', 'Impieghi', 'Gestione annua', 'Portata']);
const HEAD = new Set(['Stato', 'Livello', 'Residenti', 'Posti di lavoro', 'Settore', 'Potenza', 'Acqua prodotta']);
/** What the player can do about each trouble recorded by the growth model. */
const ADVICE = {
  power: 'Allaccialo con una linea elettrica o costruisci una centrale.', road: 'Traccia una strada a non più di tre caselle.', water: 'Porta le tubature e controlla la portata delle pompe.',
  commute: 'Avvicina i posti di lavoro o offri mezzi pubblici.', freight: 'Collega le industrie a un vicino, a una ferrovia o a un porto.', market: 'Il settore è in crisi: abbassa la sua tassa o attendi tempi migliori.',
  pollution: 'Allontana le fabbriche, pianta alberi, tieni i camini in ordine.', crime: 'Serve un posto di polizia qui vicino.', value: 'Parchi, servizi e aria pulita rialzano la zona.',
  demand: 'Nessuno cerca spazio in questo settore: guarda gli indicatori della domanda e le tasse.', waste: 'Aumenta la capacità di smaltimento.', workers: 'Mancano residenti che possano raggiungere il posto.',
};
const LIMITS = [ // [sectors, layer, is it a problem?, short words]
  ['RC', 'pollution', v => v > 60, 'aria inquinata'], ['RCI', 'crime', v => v > 70, 'criminalità'], ['RC', 'value', v => v < 75, 'zona di poco pregio'], ['R', 'education', v => v < 40, 'scuole lontane'],
  ['R', 'health', v => v < 30, 'cure mediche lontane'], ['RCI', 'waste', v => v > 80, 'rifiuti in strada'], ['RCI', 'traffic', v => v > 190, 'traffico bloccato'],
];
const SPECIAL = { small: z => `area troppo piccola (servono ${z === ZONE.PORT ? 8 : 18} caselle contigue)`, coast: () => 'serve un fronte sul mare di almeno tre caselle', short: () => 'servono almeno sei caselle in linea', road: () => 'manca una strada entro tre caselle', power: () => 'manca la corrente' };

/** Adds rows and notes about commute, site quality and what holds a lot back. Never throws: inspecting must always work. */
export function diagnose(game, x, y, rows, notes) {
  const { world: w, sim, state } = game, i = w.idx(x, y), b = w.buildingAt(x, y), z = w.zone[i], n = w.size;
  let facts = null;
  try { facts = sim.describe?.(x, y); } catch { /* a half-built map may lack some data */ }
  const have = new Set(rows.map(r => r.label));
  const extra = [];
  for (const r of facts?.rows || []) if (!have.has(r.label) && !SHOWN.has(r.label)) { have.add(r.label); extra.push({ label: r.label, value: String(r.value), tone: r.tone || 'neutral' }); }
  rows.splice(rows.findLastIndex(r => HEAD.has(r.label)) + 1, 0, ...extra); // next to level and occupancy, before the general data
  for (const t of facts?.notes || []) if (!notes.includes(t)) notes.push(t);
  const g = b && GROW[buildingDef(b.type).grow], sector = g ? g.sector : z && z < ZONE.PORT ? 'RRCCII'[z - 1] : null;
  if (!sector) { if (z >= ZONE.PORT && !b) special(game, i, z, notes); return; }
  if (b?.why && ADVICE[b.why]) { const k = notes.findIndex(t => t.startsWith('Problema:')); if (k < 0) notes.push(ADVICE[b.why]); else notes[k] += ' ' + ADVICE[b.why]; }
  let ax = i; // traffic is felt at the nearest street
  const a = sim.traffic?.door?.(i); if (a >= 0) ax = a;
  const weak = LIMITS.filter(([s, layer, bad]) => s.includes(sector) && bad(w[layer][layer === 'traffic' ? ax : i])).map(q => q[3]);
  if (b && !b.abandoned) {
    if (b.people > 0 && b.fill !== undefined && b.fill < 0.5 && sector !== 'R' && b.why !== 'workers') weak.push('personale scarso');
    if (!b.watered && b.type[1] === 'H') weak.push('acqua corrente assente');
    if (weak.length) notes.push(`Cosa lo frena: ${weak.join(', ')}.`);
    else if (!b.why && b.level < 5) notes.push((state.demand?.[sector] ?? 0) > 0.03 ? 'Può ancora migliorare: nulla lo trattiene.' : 'Sta bene così: migliorerà quando crescerà la domanda.');
  } else if (!b) {
    if (w.net[i] & ~NET.WIRE) return;
    if (w.hazard[i] && w.hazard[i] !== HAZ.RUBBLE) notes.push('Si potrà costruire solo a emergenza finita.');
    else if (w.hazard[i] === HAZ.RUBBLE) notes.push('Le macerie vanno sgomberate: se la zona è richiesta lo faranno i proprietari, altrimenti demoliscile.');
    if (weak.length) notes.push(`La zona attira poco: ${weak.join(', ')}.`);
    else if (w.powered[i] && !(a < 0) && !w.hazard[i] && (state.demand?.[sector] ?? 0) > 0.02) notes.push(WAITS[stalled(sim, sector, i)] || 'Tutto pronto: presto qualcuno costruirà.');
  }
}
const WAITS = { workers: 'Per ora nessuno apre qui: vicino mancano persone in cerca di lavoro. Aiutano case più vicine.', freight: 'Per ora nessuno apre qui: le merci non arrivano in fretta fuori città. Aiutano un\'altra strada fino al confine, una stazione o un porto.', commute: 'Per ora nessuno costruisce qui: il lavoro è troppo lontano. Aiutano botteghe e officine più vicine.' };
/** Why nobody builds on a free lot that has street and power, though the city asks for it: the same measures that growth.js looks at. null: it is only a matter of time. */
export function stalled(sim, sector, i) {
  const t = sim.traffic; if (!t?.recall || !t.cj) return null; if (sector === 'R') return t.recall('trip', i) < 0.2 ? 'commute' : null;
  return t.labour(i) < 0.45 ? 'workers' : sector === 'I' && Math.max(t.recall('ship', i), sim.localTrade || 0) < 0.15 ? 'freight' : null;
}
function special({ sim, state }, i, z, notes) {
  const c = sim.special?.clusters?.find(q => q.tiles.includes(i)), p = c && sim.special.problem(c);
  if (!c) notes.push('I tecnici verranno a valutare l\'area nei prossimi giorni.');
  else if (p && SPECIAL[p]) notes.push(`${z === ZONE.PORT ? 'Il porto' : 'L\'aeroporto'} non può nascere: ${SPECIAL[p](z)}.`);
  else notes.push('Area idonea: gli impianti sorgono un po\' alla volta.');
}

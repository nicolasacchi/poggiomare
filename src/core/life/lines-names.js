// What the stops are called when nobody has given them a name: after what stands beside them, otherwise after an invented street. The same ground always gives the same names, for the server, the page and the drawn map.
import { BUILDINGS } from '../catalog.js';

/** What is worth a name on a map, the most worthy first. */
const KNOWN = [
  ['t_rail', 'Stazione'], ['t_ferry', 'Molo'], ['z_terminal', 'Aeroporto'], ['s_hospital', 'Ospedale'], ['s_college', 'Università'], ['p_arena', 'Arena'], ['p_marina', 'Porticciolo'], ['p_beach', 'Spiaggia'], ['p_zoo', 'Oasi'], ['p_big', 'Parco'], ['s_museum', 'Museo'], ['s_library', 'Biblioteca'],
  ['t_junction', 'Interscambio'], ['p_plaza', 'Fontana'], ['s_prison', 'Penitenziario'], ['z_crane', 'Porto'], ['z_pier', 'Banchina'], ['s_school', 'Scuola'], ['t_bus', 'Rimessa'], ['m_ebus', 'Rimessa'], ['m_startup', 'Fucina'], ['s_fire', 'Pompieri'], ['m_logistics', 'Centro pacchi'], ['s_clinic', 'Ambulatorio'],
], RANK = new Map(KNOWN.map(([k, n], i) => [k, [i, n]]));
const worth = t => RANK.get(t) || (t.startsWith('hw_') || t.startsWith('gw_') ? [-1, BUILDINGS[t]?.name] : null);
const STREET = ['Via', 'Via', 'Via', 'Piazza', 'Viale', 'Largo', 'Corso', 'Salita'], OF = [
  'dei Limoni', 'del Pozzo', 'delle Reti', 'dei Cordai', 'della Luna', 'del Faro', 'dei Fichi', 'dell’Aurora', 'dei Sette Venti', 'delle Rondini', 'del Forno', 'dei Capperi', 'dell’Àncora', 'del Melograno', 'della Seta', 'dei Barcaioli', 'del Mirto', 'delle Lanterne', 'dei Gelsi', 'del Riccio',
  'della Salsedine', 'degli Oleandri', 'dei Vasai', 'dell’Orologio', 'delle Tartane', 'del Rosmarino', 'dei Fabbri', 'della Vela', 'del Carrubo', 'delle Conchiglie', 'dei Mandorli', 'della Rosa', 'dei Calafati', 'del Ginepro', 'delle Olive', 'della Marea', 'dei Tessitori', 'del Gabbiano', 'delle Agavi', 'dell’Uva',
  'dei Tre Ponti', 'della Sabbia', 'del Corallo', 'delle Fornaci', 'dei Remi', 'del Grecale', 'dell’Alloro', 'della Quercia', 'delle Palme', 'del Timo', 'dei Lampioni', 'della Cisterna', 'del Mulino', 'delle Ginestre', 'dei Pescatori', 'della Bussola', 'del Tramonto', 'degli Aranci', 'della Cala', 'del Fico Vecchio', 'dei Muretti', 'delle Nasse', 'della Stiva', 'del Sale',
];
const hash = (x, y, k) => { let h = (x * 73856093) ^ (y * 19349663) ^ (k * 83492791); h = Math.imul(h ^ (h >>> 13), 1274126177); return (h ^ (h >>> 16)) >>> 0; };
const REACH = 2; // stops of different lines so near are one place where one changes

/** The places where the lines stop: [{ x, y, name, given, at: [{ l, q }] }], in order of line and stop. Two stops of the same line are always two places. x, y: of the first stop. */
export function hubsOf(w, list) {
  const hubs = [], grid = new Map(), key = (x, y) => `${x >> 2},${y >> 2}`;
  for (const l of list) for (const q of l.stops) {
    let best = null, bd = 9; for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) for (const h of grid.get(key(q.x + a * 4, q.y + b * 4)) || []) { const d = Math.max(Math.abs(h.x - q.x), Math.abs(h.y - q.y)); if (d <= REACH && d < bd && !h.at.some(e => e.l === l)) { bd = d; best = h; } }
    if (best) { best.at.push({ l, q }); continue; } const h = { x: q.x, y: q.y, name: '', given: false, at: [{ l, q }] }, k = key(q.x, q.y); hubs.push(h); grid.has(k) ? grid.get(k).push(h) : grid.set(k, [h]);
  }
  const used = new Set(), free = t => !used.has(t.toLowerCase()), take = (h, t) => { h.name = t; used.add(t.toLowerCase()); };
  for (const h of hubs) { const t = h.at.find(e => e.q.name)?.q.name; if (t) { take(h, t); h.given = true; } }
  const near = []; hubs.forEach((h, k) => { if (h.given) return; const seen = new Set(); for (let y = h.y - 2; y <= h.y + 2; y++) for (let x = h.x - 2; x <= h.x + 2; x++) { if (!w.inb(x, y)) continue; const id = w.bld[y * w.size + x]; if (!id || seen.has(id)) continue; seen.add(id); const b = w.buildings.get(id), v = b && worth(b.type); if (v) near.push([v[0], Math.max(Math.abs(x - h.x), Math.abs(y - h.y)), k, v[1]]); } });
  near.sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]); for (const [, , k, t] of near) if (!hubs[k].name && free(t)) take(hubs[k], t); // two schools: the second takes the name of its street
  for (const h of hubs) if (!h.name) { const x = h.x - w.ox, y = h.y - w.oy; for (let k = 0; ; k++) { const v = hash(x, y, k), t = `${STREET[v % STREET.length]} ${OF[(v >>> 8) % OF.length]}${k > 400 ? ` ${k}` : ''}`; if (free(t)) { take(h, t); break; } } } return hubs;
}
/** Map '<line>:<stop>' -> name, for every stop of these lines. */
export function stopNames(w, list) { const out = new Map(); for (const h of hubsOf(w, list)) for (const { l, q } of h.at) out.set(`${l.id}:${q.id}`, q.name || h.name); return out; }

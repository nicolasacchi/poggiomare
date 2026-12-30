// The city as text: one character per tile, a ruler on two sides, a legend with only the signs that appear.
import { mapOff } from '../core/life/overlays.js';
import { NET, UNDER, WATER, HAZ, ZONE } from '../core/constants.js';
import { GROW, buildingDef, OVERLAYS } from '../core/catalog.js';
import { LIFE_LAYERS } from './life/maps.js';
import { boundsText } from './names.js';
import { spanOf } from './sites.js';

export const MAX_CELLS = 6400; // per layer: about six thousand characters
const AROUND = 8, WIDEST = 128; // the town with its surroundings, when the land has grown and nobody says which part to show
const BASE = [ // sign, meaning, weight: when several tiles share one sign the heaviest is shown
  ['~', 'mare', 1], ['w', 'acqua dolce', 2], ['.', 'terreno libero in piano', 0], ['/', 'terreno libero in pendio', 0.5], ['t', 'alberi', 1.5],
  ['r', 'zona case, lotto libero', 4], ['c', 'zona botteghe e uffici, lotto libero', 4], ['i', 'zona officine e fabbriche, lotto libero', 4], ['p', 'zona portuale libera', 4], ['a', 'zona aeroportuale libera', 4],
  ['R', 'case', 6], ['C', 'botteghe e uffici', 6], ['I', 'officine e fabbriche', 6], ['P', 'impianti del porto', 6], ['A', 'impianti dell\'aeroporto', 6], ['x', 'edificio abbandonato', 7],
  ['E', 'centrale elettrica o altro impianto per l\'energia', 9], ['W', 'impianto per l\'acqua', 9], ['G', 'impianto per i rifiuti', 9], ['S', 'servizio: scuola, cure, polizia, pompieri, cultura', 9], ['M', 'stazione o deposito dei trasporti', 9], ['L', 'verde e svago', 8], ['O', 'opera ricevuta in lode o grande opera', 9], ['K', 'altro edificio pubblico', 9],
  ['#', 'strada', 5], ['H', 'superstrada o svincolo', 5.5], ['=', 'ferrovia', 5], ['T', 'tram senza strada', 5], ['b', 'pista ciclabile senza strada', 4.5], ['|', 'linea elettrica', 3], ['+', 'strada e ferrovia che si incrociano', 5.6], ['n', 'ponte', 5.7], [':', 'galleria', 5.7],
  ['m', 'macerie', 7.5], ['!', 'emergenza in corso: incendio, allagamento, lava, sommossa o nube', 10],
];
const WEIGHT = Object.fromEntries(BASE.map(([c, , w]) => [c, w])), MEANS = Object.fromEntries(BASE.map(([c, m]) => [c, m]));
const CAT = { power: 'E', water: 'W', waste: 'G', service: 'S', transport: 'M', leisure: 'L', honour: 'O', great: 'O', port: 'P', airport: 'A' };
export const buildingSign = b => { const d = buildingDef(b.type); return b.abandoned ? 'x' : !d ? 'K' : d.cat === 'grow' ? GROW[d.grow].sector : CAT[d.cat] || (d.power > 0 ? 'E' : 'K'); };

function baseSign(w, i) {
  const h = w.hazard[i]; if (h && h !== HAZ.RUBBLE) return '!'; const id = w.bld[i]; if (id) { const b = w.buildings.get(id); if (b) return buildingSign(b); }
  if (h === HAZ.RUBBLE) return 'm'; const v = w.net[i];
  if (v & NET.BRIDGE) return 'n'; if (v & NET.TUNNEL) return ':'; if (v & (NET.HIGHWAY | NET.RAMP)) return 'H'; if (v & NET.ROAD) return v & NET.RAIL ? '+' : '#'; if (v & NET.RAIL) return '='; if (v & NET.TRAM) return 'T'; if (v & NET.BIKE) return 'b';
  const wat = w.water[i]; if (wat) return wat === WATER.SEA ? '~' : 'w'; const z = w.zone[i]; if (z) return 'rrcciipa'[z - 1]; if (v & NET.WIRE) return '|'; if (w.trees[i]) return 't';
  return w.isFlat(i % w.size, (i / w.size) | 0) ? '.' : '/';
}
const HEIGHTS = '0123456789abcdefghijklmnop';
const supply = (layer, need) => ({
  sign: (w, i) => { const id = w.bld[i], z = w.zone[i], b = id && w.buildings.get(id); if (layer === 'powered' && !id && !z && w.net[i] & NET.WIRE) return '|'; if (!b && !(z && z < ZONE.PORT)) return layer === 'watered' && w.under[i] & UNDER.PIPE ? '-' : '.'; const d = b && buildingDef(b.type); if (d && need(d) > 0) return 'E'; if (d && need(d) === 0) return 'o'; return w[layer][i] ? '+' : 'X'; },
});
/** Layers that are not simple 0..255 fields. */
const SPECIAL = {
  base: { title: 'Che cosa c\'è', sign: baseSign, heavy: c => WEIGHT[c], legend: c => MEANS[c] },
  height: { title: 'Quota in gradini sul livello del mare (una lettera per gradino oltre il 9)', sign: (w, i) => (w.water[i] === WATER.SEA ? '~' : HEIGHTS[Math.max(0, Math.min(25, w.minH(i % w.size, (i / w.size) | 0) - w.seaLevel))]), heavy: c => (c === '~' ? -1 : HEIGHTS.indexOf(c)), legend: c => (c === '~' ? 'mare' : `gradino ${HEIGHTS.indexOf(c)}`), brief: 'da 0 a 9, poi a = 10, b = 11…; ~ mare' },
  zones: { title: 'Zone, anche sotto gli edifici', sign: (w, i) => (w.zone[i] ? 'rRcCiIpa'[w.zone[i] - 1] : w.water[i] ? '~' : w.net[i] & ~NET.WIRE ? '#' : w.bld[i] ? 'o' : '.'), heavy: c => ({ '.': 0, '~': 1, '#': 2, o: 3 })[c] ?? 4, legend: c => ({ r: 'case basse', R: 'case alte', c: 'botteghe', C: 'uffici e negozi', i: 'officine', I: 'fabbriche', p: 'porto', a: 'aeroporto', '~': 'acqua', '#': 'linea di trasporto', o: 'edificio fuori zona', '.': 'nessuna zona' })[c] },
  underground: { title: 'Sottosuolo', sign: (w, i) => '.-m*'[w.under[i] & 3], heavy: c => '.-m*'.indexOf(c), legend: c => ({ '.': 'nulla', '-': 'tubature', m: 'metropolitana', '*': 'tubature e metropolitana' })[c] },
  power: { title: 'Elettricità', ...supply('powered', d => d.power), heavy: c => '.|o+EX'.indexOf(c), legend: c => ({ '.': 'nulla da servire', '|': 'linea elettrica', o: 'edificio che non usa corrente', '+': 'servito', E: 'produce corrente', X: 'SENZA corrente' })[c] },
  water: { title: 'Acqua', ...supply('watered', d => d.water), heavy: c => '.-o+EX'.indexOf(c), legend: c => ({ '.': 'nulla da servire', '-': 'tubatura', o: 'edificio che non usa acqua', '+': 'servito', E: 'produce acqua', X: 'SENZA acqua' })[c] },
  ...LIFE_LAYERS,
};
const FIELDS = ['traffic', 'pollution', 'value', 'crime', 'police', 'fire', 'fireRisk', 'health', 'education', 'density', 'growth', 'transit', 'waste'];
const NOTE = { growth: '5 = stabile, sopra cresce, sotto si svuota', value: 'più alto è meglio', police: 'più alto è meglio', fire: 'più alto è meglio', health: 'più alto è meglio', education: 'più alto è meglio', transit: 'più alto è meglio', traffic: 'più alto è peggio', pollution: 'più alto è peggio', crime: 'più alto è peggio', fireRisk: 'più alto è peggio', waste: 'più alto è peggio' };
const MODERN = { charge: 'Ricarica delle auto elettriche', fibre: 'Copertura della fibra', mobile: 'Copertura della rete mobile', heat: 'Calore in città', rent: 'Affitti' };
const modernFields = game => { const f = game?.sim?.modern?.fields || {}, out = {}; for (const k in f) if (f[k]?.length === game.world.size ** 2 && !SPECIAL[k] && !FIELDS.includes(k)) out[k] = f[k]; return out; };
/** Every layer this city can show: { id: title }. New data maps of the simulation appear by themselves. */
export function layersOf(game) {
  const out = {}; for (const k in SPECIAL) if (!mapOff(game?.state, k)) out[k] = SPECIAL[k].title; for (const k of FIELDS) if (!game || game.world[k]) out[k] = OVERLAYS[k] || k; for (const k in modernFields(game)) out[k] = OVERLAYS[k] || MODERN[k] || k; return out;
}

/** One layer of a rectangle as text, with the names of columns and rows. Blocks of step x step tiles share a sign. */
function draw(game, id, r, step) {
  const w = game.world, n = w.size, S = SPECIAL[id], F = S ? null : modernFields(game)[id] || w[id], used = new Set(), rows = [];
  const sign = i => (S ? S.sign(w, i, game) : w.water[i] === WATER.SEA ? '~' : String(Math.min(9, (F[i] * 10 / 256) | 0))), heavy = S?.heavy || (c => (c === '~' ? -1 : +c));
  const xs = []; for (let x = r.x0; x <= r.x1; x += step) xs.push(x);
  const pad = Math.max(String(r.y1 - w.oy).length, String(r.y0 - w.oy).length); for (let y = r.y0; y <= r.y1; y += step) {
    let t = ''; for (const x of xs) { let best = null, h = -9; for (let b = y; b < Math.min(y + step, r.y1 + 1); b++) for (let a = x; a < Math.min(x + step, r.x1 + 1); a++) { const c = sign(b * n + a), q = heavy(c); if (best === null || q > h) { best = c; h = q; } } used.add(best); t += best; }
    rows.push(String(y - w.oy).padStart(pad) + ' ' + t);
  }
  const names = xs.map(x => x - w.ox), far = Math.max(Math.abs(names[0]), Math.abs(r.x1 - w.ox)), line = f => ' '.repeat(pad + 1) + names.map(f).join(''), ruler = d => line(x => (Math.abs(x) / d) % 10 | 0), head = [names[0] < 0 && line(x => (x < 0 ? '-' : ' ')), far > 99 && ruler(100), far > 9 && ruler(10), ruler(1)].filter(Boolean);
  const legend = {}; if (S?.brief) legend['0-9a-p~'] = S.brief; else if (S) for (const c of BASE.map(q => q[0]).concat([...used])) { if (used.has(c) && !legend[c]) legend[c] = S.legend(c, game) || '?'; } else { legend['0-9'] = `intensità da 0 a 9${NOTE[id] ? `, ${NOTE[id]}` : ''}`; if (used.has('~')) legend['~'] = 'mare'; }
  return { title: layersOf(game)[id], text: [...head, ...rows].join('\n'), legend };
}

/** What is shown when nobody says where: the whole land, or once it has grown the town with its surroundings. */
function viewOf(w) {
  const L = spanOf(w), t = w.town; if (!w.grown) return L; const cut = (a, b, lo, hi) => { a = Math.max(lo, a - AROUND); b = Math.min(hi, b + AROUND); if (b - a >= WIDEST) { a = ((a + b + 1) >> 1) - WIDEST / 2; b = a + WIDEST - 1; } return [a, b]; };
  const [x0, x1] = cut(t ? t.x0 : w.ox, t ? t.x1 - 1 : w.ox + w.first - 1, L.x0, L.x1), [y0, y1] = cut(t ? t.y0 : w.oy, t ? t.y1 - 1 : w.oy + w.first - 1, L.y0, L.y1); return { x0, y0, x1, y1 };
}
export function mapOf(game, { x0, y0, x1, y1, step, layers = ['base'] }) {
  const w = game.world, L = spanOf(w), all = [x0, y0, x1, y1].every(v => v === undefined), d = all ? viewOf(w) : L, into = (v, lo, hi) => Math.max(lo, Math.min(hi, v)), r = { x0: into(x0 ?? d.x0, L.x0, L.x1), y0: into(y0 ?? d.y0, L.y0, L.y1), x1: into(x1 ?? d.x1, L.x0, L.x1), y1: into(y1 ?? d.y1, L.y0, L.y1) };
  if (r.x1 < r.x0) [r.x0, r.x1] = [r.x1, r.x0]; if (r.y1 < r.y0) [r.y0, r.y1] = [r.y1, r.y0];
  const cells = (k, q = r) => Math.ceil((q.x1 - q.x0 + 1) / k) * Math.ceil((q.y1 - q.y0 + 1) / k), room = MAX_CELLS / layers.length; let k = step || 1, next = null;
  if (!step) while (cells(k) > room) k++;
  else if (cells(k) > room) { const across = Math.ceil((r.x1 - r.x0 + 1) / k), rows = Math.max(1, Math.floor(room / across)), end = r.y0 + rows * k - 1; if (end < r.y1) { next = { x0: r.x0, y0: end + 1, x1: r.x1, y1: r.y1, step: k, layers }; r.y1 = end; } }
  const note = [k > 1 && `Ogni segno riassume ${k}x${k} caselle e mostra la cosa più importante: per il dettaglio chiedi una regione più piccola.`, all && (d.x0 > L.x0 || d.y0 > L.y0 || d.x1 < L.x1 || d.y1 < L.y1) && `Si vede il paese con i dintorni, non tutto. ${boundsText(w)}`].filter(Boolean).join(' ');
  return { size: w.first, region: r, step: k, ...(note ? { note } : {}), layers: Object.fromEntries(layers.map(id => [id, draw(game, id, r, k)])), ...(next ? { next } : {}) };
}
export const mapText = d => Object.values(d.layers).map(l => `${l.title}\n${l.text}\n${Object.entries(l.legend).map(([c, m]) => `${c} ${m}`).join(' · ')}`).join('\n\n') + (d.note ? `\n${d.note}` : '') + (d.next ? `\nContinua con ${JSON.stringify(d.next)}` : '');

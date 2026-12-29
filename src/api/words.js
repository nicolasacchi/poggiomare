// A command told to the person who has to say yes: what, where, on which loan, offer or neighbour, never just numbers and keys.
import { TOOLS, BUILDINGS, ORDINANCES, DISASTERS } from '../core/catalog.js';
import { DEPT_NAMES, SECTOR_NAMES } from '../core/sim/state.js';
import { DIFFICULTY } from '../core/constants.js';
import { SCENARIOS } from '../core/scenarios.js';
import { GREAT, PACES, greatOf } from '../core/great.js';
import { florins } from '../core/sim/util.js';
import { cleanText } from '../core/commands.js';
import { greatTotal } from './running.js';
import { placeIn } from './names.js';
import { REGION_SAY } from './region.js';

const TAX = { R: 'sulle case', C: 'sulle botteghe', I: 'su tutte le officine' }, GOODS = { power: 'corrente', water: 'acqua', waste: 'smaltimento dei rifiuti' }, OPTIONS = { autoBudget: 'approvazione automatica del bilancio', autoReplace: 'sostituzione automatica delle centrali a fine vita', disasters: 'disastri casuali' }, UNITS = { police: 'la polizia', fire: 'i pompieri', medic: 'la protezione civile' };
const jobName = j => (j.tool === 'bulldoze' ? 'Demolizione' : TOOLS[j.tool]?.name || j.tool);
function job(j) {
  const p = Array.isArray(j.points) && j.points[0], x = j.x0 ?? p?.[0], y = j.y0 ?? p?.[1], where = x === undefined ? '' : ` a ${x},${y}`, to = j.x1 !== undefined && (j.x1 !== j.x0 || j.y1 !== j.y0) ? ` fino a ${j.x1},${j.y1}` : p && j.points.length > 1 ? ` lungo ${j.points.length} punti, fino a ${j.points.at(-1).join(',')}` : '', total = greatTotal(j.tool);
  return `${jobName(j)}${where}${to}${j.layer === 'under' ? ', nel sottosuolo' : ''}${j.radius ? `, raggio ${j.radius}` : ''}${j.tool === 'sign' ? (j.text ? `: «${j.text}»` : ': toglie il cartello') : ''}${total ? `. Tutte le fasi insieme costano circa ${florins(total)}` : ''}`;
}
/** What a demolition would really take away, since the coordinates alone do not say it. */
const lost = (ctx, jobs) => { const names = {}; let k = 0; for (const j of jobs) if (j.tool === 'bulldoze' && j.layer !== 'under') { const p = ctx.game.preview(placeIn(ctx.w, 'build', j)), seen = new Set(); for (const t of p.tiles) { const b = ctx.w.buildingAt(t.x, t.y); if (b && !seen.has(b.id)) { seen.add(b.id); k++; const n = ctx.nameOf(b); names[n] = (names[n] || 0) + 1; } } } return k ? `. Toglie ${k === 1 ? 'un edificio' : `${k} edifici`}: ${Object.entries(names).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([n, c]) => (c > 1 ? `${c} ${n}` : n)).join(', ')}` : ''; };

const SAY = {
  build: (i, ctx) => job(i) + lost(ctx, [i]),
  batch: (i, ctx) => { if (i.jobs.length === 1) return job(i.jobs[0]) + lost(ctx, i.jobs); const c = {}; for (const j of i.jobs) c[jobName(j)] = (c[jobName(j)] || 0) + 1; const signs = i.jobs.filter(j => j.tool === 'sign' && j.text).slice(0, 4).map(j => `«${j.text}»`); return `${i.jobs.length} lavori: ${Object.entries(c).map(([k, v]) => `${v} ${k}`).join(', ')}${signs.length ? ` (cartelli ${signs.join(' ')})` : ''}${lost(ctx, i.jobs)}`; },
  undo: ({ count }) => (count > 1 ? `Annullare i suoi ultimi ${count} lavori` : 'Annullare il suo ultimo lavoro'),
  dispatch: ({ unit, x, y }) => `Inviare ${UNITS[unit]} a ${x},${y}`,
  advance: ({ days, until, condition }) => `Far passare ${days ? `${days} giorni` : until || condition ? 'fino a 360 giorni' : '30 giorni'}${until ? `, fermandosi ${{ month: 'a fine mese', year: 'a fine anno', event: 'al primo evento importante' }[until]}` : ''}`,
  speed: ({ value }) => (value ? `Far scorrere il tempo a velocità ${value}` : 'Mettere in pausa il gioco'),
  set_tax: ({ key, percent }, { s }) => `Tassa ${TAX[key] || `sul settore ${SECTOR_NAMES[key] || key}`} dal ${key in s.taxes ? s.taxes[key] : s.taxes.industries[key]}% al ${percent}%`,
  set_funding: ({ department, percent }, { s }) => `Fondi al settore ${DEPT_NAMES[department]} dal ${s.funding[department]}% al ${percent}%`,
  set_ordinance: ({ id, active }) => `${active ? 'Mettere in vigore' : 'Ritirare'} l'ordinanza «${ORDINANCES.find(o => o.id === id).name}»`,
  take_loan: ({ amount }, { s }) => `Prestito ventennale di ${florins(amount)} al ${s.loanRate}%`,
  repay_loan: ({ index }, { s }) => { const l = s.loans[index]; return l ? `Estinguere il prestito di ${florins(l.amount)} del ${l.year}` : 'Estinguere un prestito che non c\'è'; },
  answer_offer: ({ id, accept }, { s }) => { const o = s.offers.find(q => q.id === id); return `${accept ? 'Accettare' : 'Rifiutare'}: ${o ? `${o.title}. ${o.text}` : 'una proposta scaduta'}`; },
  sign_deal: ({ side, kind, direction }, { s }) => `Contratto di dieci anni con ${s.neighbors[side].name}: ${direction === 'buy' ? 'comprare' : 'vendere'} ${GOODS[kind]}`,
  cancel_deal: ({ side, index }, { s }) => { const n = s.neighbors[side], d = n.deals[index]; return d ? `Disdire il contratto con ${n.name}: ${d.dir === 'buy' ? 'compriamo' : 'vendiamo'} ${GOODS[d.kind]}` : 'Disdire un contratto che non c\'è'; },
  choose_honour: ({ work }) => `Per la lode ricevuta scegliere: ${BUILDINGS[work].name}`,
  choose_work: ({ building, choice }, { w }) => { const g = greatOf(w.buildings.get(building)?.type), G = g && GREAT[g.id]; return G ? `${G.name}: ${G.choices[choice].name}. ${G.choices[choice].desc}` : 'Decidere in un cantiere che non c\'è'; },
  set_work_pace: ({ building, pace }, { w }) => { const g = greatOf(w.buildings.get(building)?.type); return `${g ? GREAT[g.id].name : 'Un cantiere che non c\'è'}: ritmo «${PACES[pace].name.toLowerCase()}»`; },
  trigger_disaster: ({ type, x, y }) => `Scatenare un disastro: ${DISASTERS[type].name}${x === undefined ? '' : ` a ${x},${y}`}`,
  set_option: ({ option, value }) => `${value ? 'Accendere' : 'Spegnere'}: ${OPTIONS[option]}`,
  new_game: i => `Lasciare questa città e fondarne un'altra${i.name ? `: ${i.name}` : ''}, difficoltà ${DIFFICULTY[i.difficulty].label.toLowerCase()}`,
  start_scenario: ({ id }) => `Lasciare questa città e cominciare lo scenario «${SCENARIOS.find(q => q.id === id).name}»`,
  land: ({ action, level }) => ({ regenerate: 'Rifare da capo il terreno', sea_level: `Portare il mare al livello ${level}`, found: 'Chiudere l\'editor e fondare la città' })[action],
  load: ({ id }) => `Lasciare questa città e aprire il salvataggio «${id}»`, ...REGION_SAY,
};
export function sentence(ctx, c, input) { const f = c.say || SAY[c.name]; return cleanText(f ? f(input, ctx) : `${c.title}${Object.keys(input).length ? `: ${Object.entries(input).map(([k, v]) => `${k} ${v !== null && typeof v === 'object' ? JSON.stringify(v) : v}`).join(', ')}` : ''}`, 420); }

// The table of the economic model, as Markdown. Shared by scripts/model_table.mjs and by the test that keeps DESIGN.md honest.
// The document is in English and the game in Italian: English names come from names_english.mjs, the name on screen stands beside them.
import { INPUTS, derive } from '../../src/core/model.js';
import { BUILDINGS, TOOLS, GROW } from '../../src/core/catalog.js';
import { GREAT } from '../../src/core/great.js';
import { BUILDING_NAMES, TOOL_NAMES, GREAT_NAMES } from './names_english.mjs';
const nf = n => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const line = a => `| ${a.join(' | ')} |`;
const head = (...a) => [line(a), line(a.map(() => '---'))];
/** Two cells: the English name, and in italics the one the game shows today. */
const both = (pair, shown) => { if (!pair) throw new Error(`"${shown}" has no English name: add it to scripts/lib/names_english.mjs`); return [pair[1], `*${shown}*`]; };
export function modelTable() {
  const out = head('Building', 'In the game', 'Lot', 'Cost ƒ', 'Upkeep ƒ/year', 'MW', 'Staff', 'Capacity', 'Radius', 'Leisure', 'Life', 'From');
  for (const id in INPUTS) {
    const m = derive(INPUTS[id]), b = BUILDINGS[id];
    out.push(line([...both(BUILDING_NAMES[id], b.name), `${m.w}×${m.h}`, b.honour ? 'gift' : nf(m.cost), nf(m.upkeep), m.power ? nf(m.power) : '', INPUTS[id].staff || '', m.capacity ? nf(m.capacity) : '', m.radius || '', m.leisure ? nf(m.leisure) : '', m.life || '', m.year]));
  }
  out.push('', ...head('Tool', 'In the game', 'ƒ per tile', 'From'));
  for (const t of Object.values(TOOLS)) if (!t.building && t.cost) out.push(line([...both(TOOL_NAMES[t.id], t.name), nf(t.cost), t.year]));
  out.push('', ...head('Private lots', 'In the game', 'People per tile, levels 1–5'));
  for (const k in GROW) { const zone = 'z_' + k.toLowerCase(); out.push(line([...both(TOOL_NAMES[zone], TOOLS[zone].name), GROW[k].people.join(' · ')])); }
  out.push('', ...head('Great work', 'Phase', 'In the game', 'ƒ', 'Months', 'Hands', 'Materials'));
  for (const [id, g] of Object.entries(GREAT)) {
    const E = GREAT_NAMES[id], [name, shown] = both(E?.name, g.name);
    g.phases.forEach((p, i) => out.push(line([i ? '' : `${name}, ${shown} (${g.size.join('×')}, from ${g.year})`, ...both(E.phases[i], p.name), nf(p.cost), p.months, p.workers, p.materials])));
  }
  return out.join('\n');
}

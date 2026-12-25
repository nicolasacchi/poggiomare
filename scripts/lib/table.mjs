// The table of the economic model, as Markdown. Shared by scripts/model_table.mjs and by the test that keeps DESIGN.md honest.
import { INPUTS, derive } from '../../src/core/model.js';
import { BUILDINGS, TOOLS, GROW } from '../../src/core/catalog.js';
import { GREAT } from '../../src/core/great.js';
const nf = n => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const line = a => `| ${a.join(' | ')} |`;
export function modelTable() {
  const out = [line(['Edificio', 'Lotto', 'Costo ƒ', 'Gestione ƒ/anno', 'MW', 'Addetti', 'Capienza', 'Raggio', 'Svago', 'Vita', 'Dal']), line(Array(11).fill('---'))];
  for (const id in INPUTS) {
    const m = derive(INPUTS[id]), b = BUILDINGS[id];
    out.push(line([b.name, `${m.w}×${m.h}`, b.honour ? 'dono' : nf(m.cost), nf(m.upkeep), m.power ? nf(m.power) : '', INPUTS[id].staff || '', m.capacity ? nf(m.capacity) : '', m.radius || '', m.leisure ? nf(m.leisure) : '', m.life || '', m.year]));
  }
  out.push('', line(['Strumento', 'ƒ per casella', 'Dal']), line(['---', '---', '---']));
  for (const t of Object.values(TOOLS)) if (!t.building && t.cost) out.push(line([t.name, nf(t.cost), t.year]));
  out.push('', line(['Lotti privati', 'Persone per casella, livelli 1–5']), line(['---', '---']));
  const names = { RL: 'Case basse', RH: 'Case alte', CL: 'Botteghe', CH: 'Uffici e negozi', IL: 'Officine', IH: 'Fabbriche' };
  for (const k in GROW) out.push(line([names[k], GROW[k].people.join(' · ')]));
  out.push('', line(['Grande opera', 'Fase', 'ƒ', 'Mesi', 'Braccia', 'Materiali']), line(Array(6).fill('---')));
  for (const g of Object.values(GREAT)) g.phases.forEach((p, i) => out.push(line([i ? '' : `${g.name} (${g.size.join('×')}, dal ${g.year})`, p.name, nf(p.cost), p.months, p.workers, p.materials])));
  return out.join('\n');
}

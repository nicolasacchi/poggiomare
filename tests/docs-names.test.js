// The English names of the documents (scripts/lib/names_english.mjs) against the catalogue, which speaks Italian: something new without a name,
// something that is gone, or a name changed in the game since it was translated, and the table of DESIGN.md would tell a different story.
import { describe, it, expect, beforeAll } from 'vitest';
import { BUILDINGS, TOOLS, GROW } from '../src/core/catalog.js';
import { GREAT } from '../src/core/great.js';
import { BUILDING_NAMES, TOOL_NAMES, GREAT_NAMES } from '../scripts/lib/names_english.mjs';

/** { id: name } on one side and on the other, so that a failure says which id is new, gone or renamed. */
const shown = list => Object.fromEntries(list.map(q => [q.id, q.name]));
const repeated = names => { const english = Object.values(names).map(p => p[1]); return english.filter((n, i) => english.indexOf(n) !== i); };
const translated = names => Object.fromEntries(Object.entries(names).map(([id, [italian]]) => [id, italian]));

describe('the English names of the documents', () => {
  let buildings, tools, works, pairs;
  beforeAll(() => {
    buildings = Object.values(BUILDINGS).filter(b => !b.great);
    tools = Object.values(TOOLS).filter(t => !t.building);
    works = Object.entries(GREAT).map(([id, g]) => ({ id, name: g.name, phases: g.phases.map(p => p.name) }));
    pairs = [...Object.values(BUILDING_NAMES), ...Object.values(TOOL_NAMES), ...Object.values(GREAT_NAMES).flatMap(g => [g.name, ...g.phases])];
  });
  it('cover every building, and were translated from the name it has today', () => { expect(translated(BUILDING_NAMES)).toEqual(shown(buildings)); });
  it('cover every tool that does not place a building', () => { expect(translated(TOOL_NAMES)).toEqual(shown(tools)); });
  it('cover every great work and its phases, in order', () => { expect(Object.entries(GREAT_NAMES).map(([id, g]) => ({ id, name: g.name[0], phases: g.phases.map(p => p[0]) }))).toEqual(works); });
  it('give the private lots the name of the tool that lays out their zone', () => { for (const k in GROW) expect(TOOL_NAMES['z_' + k.toLowerCase()], k).toBeTruthy(); });
  it('are all there', () => { for (const p of pairs) { expect(p, p[0]).toHaveLength(2); expect(p[1].trim(), p[0]).toBeTruthy(); } });
  it.each([['buildings', BUILDING_NAMES], ['tools', TOOL_NAMES]])('never call two %s the same', (_, names) => { expect(repeated(names)).toEqual([]); });
});

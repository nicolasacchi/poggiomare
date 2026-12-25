// The contemporary city in the interface: words, choices, sums of the day and wiring. The drawing itself is played by scripts/ui-modern-shots.mjs.
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { cpSync, mkdtempSync, readFileSync, rmSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { town } from './modern-town.js';
import { BUILDINGS, ORDINANCES, OVERLAYS, TOOLS } from '../src/core/catalog.js';
import { MODERN_IDS, MODERN_ORDINANCES, MODERN_OVERLAYS } from '../src/core/modern/definitions.js';
import { GLYPHS, BUILDING_ICON, LAW_ICON, MAP_ICON, MODERN_MAPS, lawIcon } from '../src/ui/modern/glyphs.js';
import { TABS, CURES, MAP_OF, FIRST, RIBBON, EFFECT, MODERN_TOPICS, MODERN_TOPIC_OF, coming, deed, deeds, effectsOf, inForce, nice } from '../src/ui/modern/words.js';
import { SOURCES, dayTotals, lackOf } from '../src/ui/modern/daychart.js';
import { mixRows } from '../src/ui/modern/people.js';
import { EDITS, API_EDITS, wire } from '../scripts/ui-modern-wire.mjs';

const tabs = TABS.map(t => t.id), REPORT = ['ev', 'parcels', 'buses', 'grid', 'bank', 'curtailed', 'roofs', 'fibre', 'mobile', 'data', 'rent', 'old', 'carbon', 'heat'];
const row = o => ({ demand: 0, wind: 0, sun: 0, other: 0, battery: 0, import: 0, ...o });

describe('drawings', () => {
  it('has one of its own for each new building, ordinance and map', () => {
    expect(Object.keys(BUILDING_ICON).sort()).toEqual([...MODERN_IDS].sort()); expect(Object.keys(LAW_ICON).sort()).toEqual(MODERN_ORDINANCES.map(o => o.id).sort()); expect(Object.keys(MAP_ICON).sort()).toEqual(Object.keys(MODERN_OVERLAYS).sort()); expect(Object.keys(MODERN_MAPS).sort()).toEqual(Object.keys(MODERN_OVERLAYS).sort());
    const used = [...Object.values(BUILDING_ICON), ...Object.values(LAW_ICON), ...Object.values(MAP_ICON)]; expect(new Set(used).size).toBe(used.length); for (const k of used) expect(GLYPHS[k], k).toBeTruthy();
  });
  it('writes paths a browser can read', () => { for (const [k, l] of Object.entries(GLYPHS)) for (const d of l) expect(d, k).toMatch(/^~?M[\d\s.,MmLlHhVvCcSsAaZz-]+$/); });
  it('gives every ordinance a drawing', () => { for (const o of ORDINANCES) expect(lawIcon(o)).toMatch(/^[a-z]+$/); });
});

describe('words', () => {
  it('names only things that exist', () => {
    for (const a of Object.values(CURES).flat()) expect(a.building ? BUILDINGS[a.building] : a.tool ? TOOLS[a.tool] : ORDINANCES.find(o => o.id === a.ordinance), JSON.stringify(a)).toBeTruthy();
    for (const m of Object.values(MAP_OF)) expect(OVERLAYS[m], m).toBeTruthy(); for (const [t] of [...Object.values(FIRST), ...Object.values(EFFECT)]) expect(tabs).toContain(t); expect(Object.keys(RIBBON).sort()).toEqual([...MODERN_IDS].sort());
  });
  it('covers every figure of the simulation', () => { for (const id of REPORT) expect(CURES[id], id).toBeTruthy(); });
  it('sends each section to a page of the handbook', () => { const ids = MODERN_TOPICS.map(t => t.id); expect(new Set(ids).size).toBe(ids.length); for (const t of TABS) expect(ids).toContain(t.topic); for (const t of Object.values(MODERN_TOPIC_OF)) expect(ids).toContain(t); });
  it('uses curly apostrophes', () => { expect(nice("l'ora")).toBe('l’ora'); expect(JSON.stringify([TABS, FIRST, RIBBON, MODERN_TOPICS])).not.toMatch(/'|undefined|NaN/); });
  it('tells what is coming, nearest first, and never the past', () => {
    for (const t of tabs.slice(0, 5)) { const l = coming(t, 1950, 9); expect(l.length, t).toBeGreaterThan(2); expect(l.map(q => q.year)).toEqual(l.map(q => q.year).sort((a, b) => a - b)); expect(l[0].year).toBeGreaterThan(1950); }
    expect(coming('strade', 2100)).toEqual([]);
  });
});

describe('sums of a day', () => {
  const rows = [row({ demand: 100, other: 80, wind: 10, battery: -5 }), row({ demand: 100, other: 80, battery: 20 }), row({ demand: 50, sun: 70 })];
  it('counts what is missing, charged and left over', () => { const t = dayTotals(rows); expect(lackOf(rows[0])).toBe(15); expect(lackOf(rows[1])).toBe(0); expect(t).toMatchObject({ demand: 250, lack: 15, charged: 5, over: 20, top: 100 }); expect(t.parts.battery).toBe(20); });
  it('keeps every source of the simulation', () => { expect(SOURCES.map(q => q.k).sort()).toEqual(['battery', 'import', 'other', 'sun', 'wind']); });
  it('lists the vehicles from the most frequent, without the absent', () => { expect(mixRows({ cars: 5, carts: 0, trams: 9 }).map(r => r.label)).toEqual(['Tram', 'Auto a motore']); });
});

describe('a town of 2036', () => {
  let g, m, report;
  beforeAll(() => { g = town(2036, { build: ['m_battery', 'm_exchange', 'm_datacenter'] }); m = g.sim.modern; report = m.report(); });
  it('offers for each figure at most two different things that can be done now', () => { for (const r of report) { const l = deeds(g, r); expect(l.length).toBeLessThanOrEqual(2); expect(new Set(l.map(d => d.key)).size).toBe(l.length); for (const d of l) { expect(d.lock).toBeNull(); expect(d.name).toBeTruthy(); expect(Number.isFinite(d.kind === 'law' ? d.yearly : d.cost)).toBe(true); } } });
  it('has something to propose for what is wrong', () => { for (const r of report) if (r.tone === 'bad') expect(deeds(g, r).length, r.id).toBeGreaterThan(0); });
  it('gives every row a section', () => { for (const r of report) expect(TABS.some(t => t.group === r.group), r.group).toBe(true); });
  it('puts every effect of the month in one section', () => { const n = tabs.flatMap(t => effectsOf(m, t)).filter(q => !q.florins).length; expect(n).toBe(m.effects().reasons.filter(r => EFFECT[r.key] && Math.abs(r.value) >= .0005).length); for (const r of m.effects().reasons) expect(EFFECT[r.key], r.key).toBeTruthy(); });
  it('puts every florin in one section', () => { const e = m.effects().economy; expect(tabs.flatMap(t => effectsOf(m, t)).filter(q => q.florins).length).toBe([...e.income, ...e.expense].filter(r => Math.round(r.value)).length); });
});

describe('a town before its time', () => {
  let g;
  beforeAll(() => { g = town(1955); });
  it('never proposes what does not exist yet', () => { expect(deed(g, { building: 'm_battery' })).toBeNull(); expect(deed(g, { ordinance: 'scudo_rete' })).toBeNull(); expect(deed(g, { ordinance: 'case_comune' })).toMatchObject({ kind: 'law' }); });
  describe('with a law in force', () => {
    beforeAll(() => { g.state.ordinances.case_comune = true; });
    it('does not propose it twice', () => { expect(deed(g, { ordinance: 'case_comune' })).toBeNull(); expect(inForce(g, 'rent')).toHaveLength(1); });
  });
});

describe('wiring', () => {
  let lab; const all = [...EDITS, ...API_EDITS], files = [...new Set(all.map(e => e[0]))], read = () => files.map(f => readFileSync(join(lab, f), 'utf8'));
  beforeAll(() => { lab = mkdtempSync(join(tmpdir(), 'oggi-')); for (const f of files) { mkdirSync(dirname(join(lab, f)), { recursive: true }); cpSync(f, join(lab, f)); } });
  afterAll(() => rmSync(lab, { recursive: true, force: true }));
  it('finds every place, applies once and then changes nothing', () => {
    const before = read(), look = wire(lab, false, all); expect(look.missing).toEqual([]); expect(read()).toEqual(before);
    expect(wire(lab, true, all).missing).toEqual([]); const once = read(), twice = wire(lab, true, all); expect(twice.applied).toEqual([]); expect(twice.present).toHaveLength(all.length); expect(read()).toEqual(once);
  });
});

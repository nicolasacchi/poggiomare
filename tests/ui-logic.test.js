import { describe, it, expect, beforeEach } from 'vitest';
import { TOOLS, ORDINANCES, BUILDINGS } from '../src/core/catalog.js';
import { World } from '../src/core/world.js';
import { buildCmd, interpolate, pinchDelta } from '../src/ui/input.js';
import { GROUPS, toolsOf, lockReason, toolFacts, toolDesc, costLabel } from '../src/ui/catalogue.js';
import { niceTicks, thin } from '../src/ui/charts.js';
import { cleanText, compact, money, signed } from '../src/ui/dom.js';
import { parseImport, wrapExport, sanitizeSettings, safeThumb, fileSlug, describe as describeSave, DEFAULTS } from '../src/ui/store.js';
import { netYear, annuity, sum } from '../src/ui/economy.js';
import { moodOf, composeBar, MODES } from '../src/audio/audio.js';
import { toolIcon, iconNames } from '../src/ui/icons.js';
import { seedFrom, suggestName } from '../src/ui/title.js';
import { createInitialState } from '../src/core/sim/state.js';

let game, bars;
beforeEach(() => {
  game = { world: new World(64), state: createInitialState({ seed: 3, year: 1950 }) };
  const m = moodOf({ approval: 75, population: 9000, hour: 12 }); let st = { bar: 0 }, k = 1; const rnd = () => (k = (k * 16807) % 2147483647) / 2147483647;
  bars = Array.from({ length: 64 }, () => { const b = composeBar(m, st, rnd); st = { bar: st.bar + 1, next: b.next, last: b.last }; return b; });
});

describe('gesti e comandi', () => {
  it('centra gli edifici sulla casella toccata', () => expect(buildCmd(TOOLS.b_pp_coal, { x: 5, y: 5 }, { x: 20, y: 30 })).toMatchObject({ x0: 19, y0: 29, x1: 19, y1: 29 }));
  it('mantiene i due estremi delle linee', () => expect(buildCmd(TOOLS.road, { x: 1, y: 2 }, { x: 8, y: 4 })).toMatchObject({ tool: 'road', x0: 1, y0: 2, x1: 8, y1: 4 }));
  it('passa i punti e il raggio del pennello', () => expect(buildCmd(TOOLS.tree, { x: 1, y: 1 }, { x: 2, y: 1 }, { points: [{ x: 1, y: 1 }, { x: 2, y: 1 }], radius: 2 })).toMatchObject({ radius: 2, points: [{ x: 1, y: 1 }, { x: 2, y: 1 }] }));
  it('riempie i salti di una pennellata veloce', () => expect(interpolate({ x: 0, y: 0 }, { x: 4, y: 2 })).toHaveLength(4));
  it('separa zoom, rotazione e spostamento delle due dita', () => {
    const d = pinchDelta([{ x: 0, y: 0 }, { x: 10, y: 0 }], [{ x: 5, y: 5 }, { x: 25, y: 5 }]);
    expect(d.zoom).toBeCloseTo(2); expect(d.rot).toBeCloseTo(0); expect([d.dx, d.dy]).toEqual([10, 5]);
  });
  it('non salta quando la rotazione attraversa mezzo giro', () => expect(Math.abs(pinchDelta([{ x: 0, y: 0 }, { x: -10, y: 0.1 }], [{ x: 0, y: 0 }, { x: -10, y: -0.1 }]).rot)).toBeLessThan(0.1));
});
describe('catalogo', () => {
  it('ogni strumento compare in un solo cassetto', () => { const ids = GROUPS.flatMap(g => toolsOf(g).map(t => t.id)); expect(ids.sort()).toEqual(Object.keys(TOOLS).sort()); });
  it('ogni strumento ha icona, descrizione e costo', () => { for (const t of Object.values(TOOLS)) { expect(iconNames, t.id).toContain(toolIcon(t)); expect(toolDesc(t), t.id).toBeTruthy(); expect(costLabel(t)).toBeTruthy(); expect(Array.isArray(toolFacts(t))).toBe(true); } });
  it('spiega perché uno strumento è chiuso', () => {
    expect(lockReason(TOOLS.b_pp_solar, game)).toMatch('1990'); expect(lockReason(TOOLS.b_r_town, game)).toMatch('10.000'); expect(lockReason(TOOLS.road, game)).toBeNull();
    game.state.unlocked.push('r_town'); expect(lockReason(TOOLS.b_r_town, game)).toBeNull();
    game.world.buildings.set(1, { type: 'r_town' }); expect(lockReason(TOOLS.b_r_town, game)).toMatch(/già/);
  });
  it('la partita libera apre tutto', () => { game.state.sandbox = true; for (const t of Object.values(TOOLS)) if (!t.building) expect(lockReason(t, game)?.startsWith('Disponibile dal') ?? true).toBe(true); expect(lockReason(TOOLS.b_h_terrace, { ...game, state: { ...game.state, year: 2010 } })).toBeNull(); });
  it('tutte le ordinanze hanno un gruppo', () => expect(ORDINANCES.every(o => o.group && o.desc)).toBe(true));
  it('gli edifici cresciuti da soli non sono strumenti', () => { for (const b of Object.values(BUILDINGS)) if (b.grown) expect(TOOLS['b_' + b.id]).toBeUndefined(); });
});
describe('numeri e conti', () => {
  it('formatta alla maniera italiana', () => { expect(money(12345)).toBe('ƒ\u00a012.345'); expect(signed(-1200)).toBe('−ƒ\u00a01.200'); expect(compact(2500000)).toBe('2,5 mln'); expect(money(NaN)).toBe('ƒ\u00a00'); });
  it('somma il bilancio', () => { expect(sum({ a: 1, b: 2 })).toBe(3); expect(netYear({ income: { a: 10 }, expense: { b: 4 } })).toBe(6); expect(netYear(undefined)).toBe(0); });
  it('calcola la rata costante', () => { expect(annuity(10000, 5, 20)).toBeCloseTo(802.43, 1); expect(annuity(1000, 0, 10)).toBe(100); });
  it('sceglie tacche regolari anche su dati piatti', () => { const t = niceTicks(0, 97); expect(t[0]).toBe(0); expect(t.at(-1)).toBeGreaterThanOrEqual(97); expect(niceTicks(5, 5).length).toBeGreaterThan(1); });
  it('assottiglia le serie lunghe senza perdere la media', () => expect(thin(Array(5000).fill(7), 200).every(p => p[1] === 7)).toBe(true));
});
describe('dati di origine esterna', () => {
  it('ripulisce i testi', () => expect(cleanText('  Ciao\u202e\n<b>x</b> ', 12)).toBe('Ciao <b>x</b'));
  it('accetta il proprio formato e scarta chiavi pericolose', () => { const c = parseImport(wrapExport({ state: { name: 'A' }, w: 1 }).replace('"w":1', '"__proto__":{"bad":1},"w":1')); expect(c.w).toBe(1); expect(c.bad).toBeUndefined(); expect({}.bad).toBeUndefined(); });
  it('rifiuta file estranei con un messaggio', () => { expect(() => parseImport('ciao')).toThrow(/leggibile/); expect(() => parseImport('{"a":1}')).toThrow(/non è una città/); expect(() => parseImport('null')).toThrow(); });
  it('corregge impostazioni assurde', () => { const s = sanitizeSettings({ master: 99, quality: 'x', uiScale: NaN, muted: 'si', cvd: true, foo: 1 }); expect(s).toEqual({ ...DEFAULTS, master: 1, cvd: true }); });
  it('accetta solo miniature immagine', () => { expect(safeThumb('javascript:alert(1)')).toBe(''); expect(safeThumb('data:image/svg+xml;base64,AAAA')).toBe(''); expect(safeThumb('data:image/jpeg;base64,AAAA')).toBeTruthy(); });
  it('descrive un salvataggio incompleto', () => { expect(describeSave({}).name).toBe('Città senza nome'); expect(fileSlug('Città dell’Èst!')).toBe('citta-dell-est'); });
  it('trasforma qualsiasi codice in un seme stabile', () => { expect(seedFrom('123')).toBe(123); expect(seedFrom('golfo')).toBe(seedFrom('golfo')); expect(suggestName(77)).toBeTruthy(); });
});
describe('musica generativa', () => {
  it('segue l’umore della città', () => { expect(moodOf({ approval: 80 }).mode).toBe('bright'); expect(moodOf({ approval: 80, hour: 23 }).mode).toBe('calm'); expect(moodOf({ disasters: 1 }).mode).toBe('tense'); expect(moodOf({ disasters: 1 }).bpm).toBeGreaterThan(moodOf({}).bpm); });
  it('resta nella scala e nel registro', () => { const m = moodOf({ approval: 75, hour: 12 }); for (const b of bars) for (const n of b.notes) { expect(MODES[m.mode]).toContain((((n.midi - m.root) % 12) + 12) % 12); expect(n.midi).toBeGreaterThan(48); expect(n.midi).toBeLessThan(96); } });
  it('non ripete sempre la stessa battuta', () => expect(new Set(bars.map(b => JSON.stringify(b.notes))).size).toBeGreaterThan(40));
});

import { describe, it, expect, beforeEach } from 'vitest';
import { TOOLS, ORDINANCES, BUILDINGS } from '../src/core/catalog.js';
import { World } from '../src/core/world.js';
import { over } from '../src/ui/windows.js';
import { buildCmd, interpolate, pinchDelta, edgePush, dockEnds } from '../src/ui/input.js';
import { GROUPS, toolsOf, lockReason, toolFacts, toolDesc, costLabel } from '../src/ui/catalogue.js';
import { niceTicks, thin } from '../src/ui/charts.js';
import { cleanText, compact, money, signed } from '../src/ui/dom.js';
import { parseImport, wrapExport, sanitizeSettings, safeThumb, fileSlug, describe as describeSave, DEFAULTS, cityKey } from '../src/ui/store.js';
import { netYear, annuity, sum } from '../src/ui/economy.js';
import { moodOf, composeBar, arrange, SECTION, MODES } from '../src/audio/audio.js';
import { toolIcon, iconNames } from '../src/ui/icons.js';
import { seedFrom, suggestName } from '../src/ui/title.js';
import { pickNotices, NEWS_GAP } from '../src/ui/notices.js';
import { softHeights } from '../src/ui/mapdraw.js';
import { dealName } from '../src/ui/panels/city.js';
import { createInitialState } from '../src/core/sim/state.js';

let game, bars;
beforeEach(() => {
  game = { world: new World(64), state: createInitialState({ seed: 3, year: 1950 }) };
  const m = moodOf({ approval: 75, population: 9000, hour: 12 }); let st = { bar: 0 }, k = 1; const rnd = () => (k = (k * 16807) % 2147483647) / 2147483647;
  bars = Array.from({ length: 64 }, () => { const b = composeBar(m, st, rnd); st = { bar: st.bar + 1, next: b.next, last: b.last, ideas: b.ideas }; return b; });
});

describe('gesti e comandi', () => {
  it('centra gli edifici sulla casella toccata', () => expect(buildCmd(TOOLS.b_pp_coal, { x: 5, y: 5 }, { x: 20, y: 30 })).toMatchObject({ x0: 20 - ((BUILDINGS.pp_coal.w - 1) >> 1), y0: 30 - ((BUILDINGS.pp_coal.h - 1) >> 1) }));
  it('centra anche il lotto voltato e lo dice al comando', () => expect(buildCmd(TOOLS.b_pp_coal, { x: 5, y: 5 }, { x: 20, y: 30 }, { turn: true })).toMatchObject({ x0: 20 - ((BUILDINGS.pp_coal.h - 1) >> 1), y0: 30 - ((BUILDINGS.pp_coal.w - 1) >> 1), turn: true }));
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
    expect(lockReason(TOOLS.b_pp_solar, game)).toMatch(String(BUILDINGS.pp_solar.year)); expect(lockReason(TOOLS.b_hw_teatro, game)).toMatch(/lodi/); expect(lockReason(TOOLS.road, game)).toBeNull();
    game.state.unlocked.push('hw_teatro'); expect(lockReason(TOOLS.b_hw_teatro, game)).toBeNull();
    game.world.buildings.set(1, { type: 'hw_teatro' }); expect(lockReason(TOOLS.b_hw_teatro, game)).toMatch(/già/);
    game.state.year = 1970; expect(lockReason(TOOLS.b_gw_laguna, game)).toMatch(/3 lodi/); game.world.buildings.set(2, { type: 'gw_laguna_2' }); expect(lockReason(TOOLS.b_gw_laguna, game)).toMatch(/già/); // whatever its phase
  });
  it('la partita libera apre tutto', () => { game.state.sandbox = true; for (const t of Object.values(TOOLS)) if (!t.building) expect(lockReason(t, game)?.startsWith('Disponibile dal') ?? true).toBe(true); expect(lockReason(TOOLS.b_gw_deriva, { ...game, state: { ...game.state, year: 2010 } })).toBeNull(); });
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
  it('anche basso e quinte stanno nella scala', () => { for (const mode of Object.keys(MODES)) for (let next = 0; next < 7; next++) { const b = composeBar({ mode, root: 52, density: 0.6 }, { bar: 2, next }, () => 0.4); for (const m of [b.bass, b.fifth, ...b.chord]) expect(MODES[mode], `${mode} ${next}`).toContain((((m - 52) % 12) + 12) % 12); } });
  it('la risposta riprende il ritmo della proposta', () => { const beat = b => b.notes.map(n => n.step).join(); for (let k = 0; k < 64; k += 8) if (bars[k].notes.length) { expect(beat(bars[k + 2])).toBe(beat(bars[k])); expect(beat(bars[k + 6])).toBe(beat(bars[k])); } });
  it('cambia tonalità e accompagnamento nel tempo', () => { const l = Array.from({ length: 5 * SECTION }, (_, i) => arrange(i)); expect(new Set(l.map(a => a.key)).size).toBeGreaterThanOrEqual(4); expect(new Set(l.map(a => a.figure + a.lead)).size).toBeGreaterThan(8); expect(l.filter(a => a.rest).length / l.length).toBeCloseTo(1 / 6, 1); });
  it('non ripete sempre la stessa battuta', () => expect(new Set(bars.map(b => JSON.stringify(b.notes))).size).toBeGreaterThan(40));
});

describe('avvisi', () => {
  let news, unlocks, prizes, fire;
  beforeEach(() => {
    news = { kind: 'news', text: 'Protesta', tone: 'bad', x: 4, y: 4 }; fire = { kind: 'disaster', text: 'Incendio!', tone: 'bad', x: 1, y: 2 };
    unlocks = ['Tram', 'Metro', 'Diga'].map(n => ({ kind: 'unlock', text: 'Novità: ' + n, name: n, x: 3, y: 3 })); prizes = ['Uno', 'Due'].map(n => ({ kind: 'achievement', text: n, name: n }));
  });
  it('riunisce in un biglietto le novità dello stesso istante', () => { const r = pickNotices(unlocks); expect(r).toHaveLength(1); expect(r[0].text).toBe('Novità: Tram, Metro e Diga'); expect(r[0].x).toBeUndefined(); });
  it('riunisce i traguardi', () => expect(pickNotices(prizes)[0].text).toBe('Traguardi raggiunti: Uno e Due'));
  it('l’allarme zittisce il resto', () => expect(pickNotices([...unlocks, news, fire]).map(n => n.kind)).toEqual(['disaster']));
  it('i titoli non si accavallano', () => { expect(pickNotices([news, news], { now: 1e6 })).toHaveLength(1); expect(pickNotices([news], { now: 1e6, lastNews: 1e6 - NEWS_GAP / 4 })).toEqual([]); });
  it('tace con gli avvisi spenti o una finestra aperta, ma non sugli allarmi', () => { expect(pickNotices([news], { muted: true })).toEqual([]); expect(pickNotices([news], { busy: true })).toEqual([]); expect(pickNotices([fire], { muted: true, busy: true })).toHaveLength(1); });
  it('una notizia lieta e senza luogo resta sul giornale', () => expect(pickNotices([{ kind: 'news', text: 'Festa', tone: 'good' }])).toEqual([]));
});
describe('bordi, copie e contratti', () => {
  const box = { l: 0, r: 400, t: 100, b: 800 };
  it('spinge la mappa solo vicino al bordo', () => { expect(edgePush(200, 400, box)).toEqual({ x: 0, y: 0 }); expect(edgePush(2, 400, box).x).toBeGreaterThan(0.9); expect(edgePush(399, 400, box).x).toBeLessThan(-0.9); expect(edgePush(200, 90, box).y).toBe(1); });
  it('due città con lo stesso nome non dividono le copie', () => { expect(cityKey({ cityId: 'a1', name: 'X', seed: 1 })).not.toBe(cityKey({ cityId: 'b2', name: 'X', seed: 1 })); expect(cityKey({ name: 'Età d’oro', seed: 7 })).toMatch(/^[\w-]+$/); });
  it('i rifiuti non si comprano', () => { expect(dealName('buy', 'waste')).toBe('Affida i tuoi rifiuti'); expect(dealName('sell', 'waste')).toBe('Accogli i loro rifiuti'); expect(dealName('buy', 'power')).toMatch(/^Compra /); });
  it('i primi cassetti sono quelli del primo giorno', () => expect(GROUPS.slice(0, 5).map(g => g.id)).toEqual(['zone', 'transport', 'power', 'water', 'bulldoze']));
  it('spiega perché i soccorsi non partono', () => { game.disasters = { capacity: () => 0 }; expect(lockReason(TOOLS.dispatch_fire, game)).toMatch(/caserma/); game.disasters = { capacity: () => 2 }; expect(lockReason(TOOLS.dispatch_fire, game)).toBeNull(); });
  it('il rilievo disegnato non ha gradini e conserva i piani', () => { const S = 9, step = Float32Array.from({ length: S * S }, (_, i) => (i % S < 4 ? 0 : 4)), r = softHeights(step, S); expect(r[4 * S + 4] - r[4 * S + 3]).toBeLessThan(2); expect([...softHeights(new Float32Array(81).fill(3), S)].every(v => Math.abs(v - 3) < 1e-5)).toBe(true); });
});

describe('linee che partono da un edificio', () => {
  let plant, line;
  beforeEach(() => { plant = (x, y) => x >= 10 && x < 14 && y >= 10 && y < 14; line = (tool, x0, y0, x1, y1) => dockEnds({ tool, x0, y0, x1, y1 }, plant); });
  it('partono dalla prima casella libera', () => { expect(line('wire', 11, 11, 4, 11)).toMatchObject({ x0: 9, y0: 11, x1: 4, y1: 11 }); expect(line('road', 20, 12, 12, 12)).toMatchObject({ x0: 20, x1: 14 }); });
  it('restano come sono se il tratto è tutto sull’edificio', () => expect(line('wire', 11, 11, 13, 13)).toMatchObject({ x0: 11, y0: 11, x1: 13, y1: 13 }));
  it('non toccano linee libere né tubature, che passano sotto', () => { expect(line('wire', 1, 1, 5, 1)).toMatchObject({ x0: 1, x1: 5 }); expect(line('pipe', 11, 11, 4, 11)).toMatchObject({ x0: 11 }); });
});

describe('un foglio che cresce resta nella pagina', () => {
  const page = 800; let grown, short;
  beforeEach(() => { short = { top: 150, bottom: 560 }; grown = { top: 150, bottom: 844 }; });
  it('chi passa il bordo di sotto va rimesso a posto, chi ci sta no', () => { expect(over(grown, page)).toBe(true); expect(over(short, page)).toBe(false); expect(over({ bottom: page + 0.4 }, page)).toBe(false); });
});

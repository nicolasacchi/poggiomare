import { describe, it, expect, beforeEach } from 'vitest';
import { TOOLS } from '../src/core/catalog.js';
import { toolFacts, isFar, headOf, careOf, GROUPS, toolsOf, SUBHEAD } from '../src/ui/catalogue.js';
import { BUILDINGS } from '../src/core/catalog.js';
import { axis } from '../src/ui/charts.js';
import { curly, fmt } from '../src/ui/dom.js';
import { Hud, freeStrip } from '../src/ui/hud.js';
import { FIRST, RIBBON } from '../src/ui/modern/words.js';
import { soundForTool, hotNoon, MODERN_CUE } from '../src/audio/audio.js';
import { DEMOS } from '../src/ui/demos.js';

const facts = id => Object.fromEntries(toolFacts(TOOLS[id]));
let hud, shown, state;
beforeEach(() => {
  shown = []; state = { disasters: [], totalDays: 100 };
  const slips = []; // the slips on screen, as the real container sees them
  hud = Object.assign(Object.create(Hud.prototype), { waiting: [], ph: false, app: { playing: true, tutorial: {}, windows: {}, game: { state } }, toasts: { children: slips, get childElementCount() { return slips.length; } }, toast(n) { slips.push({ dataset: { slot: n.slot } }); shown.push(n.text); } });
  hud.clear = () => { slips.length = 0; };
});

describe('ciò che un edificio promette', () => {
  it('un parco pulisce l’aria, non la sporca', () => { expect(facts('b_p_big')['Pulisce l’aria']).toBe('molto'); expect(facts('b_p_big')).not.toHaveProperty('Inquina'); expect(facts('b_pp_coal').Inquina).toBe('molto'); });
  it('dice quanto cura un ambulatorio e quanto un ospedale', () => { expect(facts('b_s_clinic').Cure).toMatch(/^di base, 72%$/); expect(facts('b_s_hospital').Cure).toBe('complete'); expect(careOf(BUILDINGS.s_school)).toBeNull(); });
  it('gli accumulatori restituiscono corrente per qualche ora', () => { expect(facts('b_m_battery')).toMatchObject({ Restituisce: '40 MW', Riserva: '4 ore' }); expect(facts('b_m_battery')).not.toHaveProperty('Produce'); });
  it('scrive i numeri all’italiana in ogni scheda', () => { for (const t of Object.values(TOOLS)) for (const [, v] of toolFacts(t)) { expect(String(v), t.id).not.toMatch(/\d\.\d(?!\d\d)/); expect(String(v), t.id).not.toMatch(/(^|\s)-\d/); } });
});
describe('cassetti', () => {
  it('piega solo ciò che è lontano, mai in partita libera', () => { expect(isFar(TOOLS.b_m_battery, { year: 1949 })).toBe(true); expect(isFar(TOOLS.b_m_battery, { year: BUILDINGS.m_battery.year - 5 })).toBe(false); expect(isFar(TOOLS.b_m_battery, { year: 1949, sandbox: true })).toBe(false); expect(isFar(TOOLS.road, { year: 1900 })).toBe(false); });
  it('ogni titolo di un cassetto compare una volta sola', () => { for (const g of GROUPS) { const heads = toolsOf(g).map(headOf).filter((v, i, l) => v !== l[i - 1]); expect(new Set(heads).size, g.id).toBe(heads.length); if (heads.includes('modern')) expect(SUBHEAD.modern).toBeTruthy(); } });
});
describe('spiegazioni della prima volta', () => {
  it('due che arrivano insieme si leggono tutte e due', () => {
    const read = []; for (const k of ['ev', 'rent']) hud.later({ key: k, text: k, onShow: () => read.push(k) });
    expect(shown).toEqual(['ev']); expect(read).toEqual(['ev']); hud.clear(); hud.next(); expect(shown).toEqual(['ev', 'rent']); expect(read).toEqual(['ev', 'rent']);
  });
  it('«il calendario è fermo» sparisce quando il tempo riparte, non prima', () => { const slips = hud.toasts.children, put = slot => slips.push({ dataset: { slot }, remove() { slips.splice(slips.indexOf(this), 1); } }); put('offer'); put('clock'); hud.running(0); expect(slips).toHaveLength(2); hud.running(1); expect(slips.map(t => t.dataset.slot)).toEqual(['offer']); });
  it('non si mette in fila due volte la stessa', () => { for (const k of ['ev', 'rent', 'rent']) hud.later({ key: k, text: k }); expect(hud.waiting).toHaveLength(1); });
  it('una spiegazione rimasta indietro scade e può tornare', () => { const read = []; for (const k of ['ev', 'heatwave']) hud.later({ key: k, text: k, onShow: () => read.push(k) }); state.totalDays += 90; hud.clear(); hud.next(); expect(shown).toEqual(['ev']); expect(read).toEqual(['ev']); hud.later({ key: 'heatwave', text: 'heatwave' }); expect(shown).toEqual(['ev', 'heatwave']); });
  it('aspetta la fine di un disastro e della guida', () => { state.disasters.push({}); hud.later({ key: 'ev', text: 'ev' }); expect(shown).toEqual([]); state.disasters.length = 0; hud.app.tutorial.el = {}; hud.next(); expect(shown).toEqual([]); hud.app.tutorial.el = null; hud.next(); expect(shown).toEqual(['ev']); });
});
describe('posto libero accanto alle finestre', () => {
  it('sceglie il tratto più largo', () => { expect(freeStrip([{ left: 28, right: 640 }], 16, 936)).toEqual({ l: 640, r: 936 }); expect(freeStrip([{ left: 500, right: 900 }], 16, 936)).toEqual({ l: 16, r: 500 }); });
  it('unisce finestre sovrapposte e riconosce quando non c’è posto', () => { expect(freeStrip([{ left: 300, right: 700 }, { left: 28, right: 400 }], 16, 936)).toEqual({ l: 700, r: 936 }); const none = freeStrip([{ left: 0, right: 1000 }], 16, 936); expect(none.r - none.l).toBe(0); });
});
describe('grafici e testi', () => {
  it('l’asse non ripete la stessa cifra', () => { for (const [lo, hi] of [[82.9, 83.2], [83, 83], [0, 0.4], [-0.2, 0.3], [0, 97]]) { const t = axis(lo, hi, v => fmt(v)), l = t.map(v => fmt(v)); expect(new Set(l).size, `${lo}..${hi}`).toBe(l.length); expect(t[0]).toBeLessThanOrEqual(lo); expect(t.at(-1)).toBeGreaterThanOrEqual(hi); expect(t.length).toBeGreaterThan(1); } });
  it('con cifre intere i passi restano uguali', () => { const t = axis(63, 73.4, v => fmt(v)), d = t.slice(1).map((v, i) => v - t[i]); expect(new Set(d).size).toBe(1); expect(t.every(Number.isInteger)).toBe(true); });
  it('usa l’apostrofo tipografico', () => expect(curly("Un'azienda dell'isola")).toBe('Un’azienda dell’isola'));
});
describe('suoni di oggi', () => {
  it('gli edifici contemporanei non suonano come mattoni', () => { expect(soundForTool(TOOLS.b_m_battery)).toBe('spark'); expect(soundForTool(TOOLS.b_m_datacenter)).toBe('hum'); expect(soundForTool(TOOLS.b_m_exchange)).toBe('link'); expect(soundForTool(TOOLS.b_s_school)).toBe('build'); });
  it('ogni segnale corrisponde a un evento spiegato', () => { for (const k of Object.keys(MODERN_CUE)) expect(FIRST, k).toHaveProperty(k); });
  it('cicale solo nel caldo del giorno, senza pioggia', () => { expect(hotNoon({ temp: 33, type: 'clear' }, 13)).toBe(true); expect(hotNoon({ temp: 33, type: 'clear' }, 23)).toBe(false); expect(hotNoon({ temp: 20, type: 'clear' }, 13)).toBe(false); expect(hotNoon({ temp: 31, type: 'storm' }, 13)).toBe(false); expect(hotNoon(undefined, 13)).toBe(false); });
});
describe('città già costruite', () => {
  it('stanno dentro gli anni del gioco e mostrano epoche diverse', () => { expect(new Set(DEMOS.map(d => d.id)).size).toBe(DEMOS.length); for (const d of DEMOS) { expect(d.year).toBeGreaterThanOrEqual(1900); expect(d.year).toBeLessThanOrEqual(2150); } const open = DEMOS.map(d => Object.keys(RIBBON).filter(id => BUILDINGS[id].year <= d.year).length); expect(Math.max(...open)).toBeGreaterThan(Math.min(...open) + 8); });
});

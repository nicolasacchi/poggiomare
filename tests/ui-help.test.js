import { describe, it, expect, beforeAll, beforeEach, afterEach } from 'vitest';
import { Game, UNDO_LIMIT, UNDO_DAYS } from '../src/core/game.js';
import { TOOLS, OVERLAYS } from '../src/core/catalog.js';
import { ZONE } from '../src/core/constants.js';
import { TOPICS, TOPIC_OF, searchGuide } from '../src/ui/guide.js';
import { GROUPS } from '../src/ui/catalogue.js';
import { iconNames } from '../src/ui/icons.js';
import { whyHere, whyCity, streetNear } from '../src/ui/why.js';
import { linkStates, api } from '../src/ui/bridge.js';
import { pickNotices } from '../src/ui/notices.js';
import { running, netYear } from '../src/ui/economy.js';
import { pullOf } from '../src/ui/hud.js';
import { onChosen } from '../src/ui/input.js';
import { RESPONDER } from '../src/ui/app.js';
import { setColourSafe, tint, PLAIN, SAFE_NET, SAFE_ZONES, PLAIN_ZONES, ZONE_COL, MAP_META, css } from '../src/ui/mapdraw.js';

describe('manuale', () => {
  it('ogni pagina ha testo, icona e collegamenti che esistono', () => { for (const t of TOPICS) { expect(iconNames, t.id).toContain(t.icon); expect(t.text.length).toBeGreaterThan(1); for (const l of t.links) { expect(l.label).toBeTruthy(); if (l.tool) expect(TOOLS[l.tool], l.tool).toBeTruthy(); if (l.overlay) expect(OVERLAYS[l.overlay], l.overlay).toBeTruthy(); if (l.group) expect(GROUPS.map(g => g.id)).toContain(l.group); } } expect(new Set(TOPICS.map(t => t.id)).size).toBe(TOPICS.length); });
  it('i punti interrogativi dei registri portano a pagine vere', () => { for (const id of Object.values(TOPIC_OF)) expect(TOPICS.map(t => t.id), id).toContain(id); });
  it('trova con parole comuni, accenti e plurali', () => { const first = q => searchGuide(q)[0]?.id; expect(first('tasse')).toBe('budget'); expect(first('tassa')).toBe('budget'); expect(first('perché è buio?')).toBe('power'); expect(first('fallimento')).toBe('loans'); expect(first('vendere energia')).toBe('neighbors'); expect(first('università')).toBe('services'); expect(first('pompieri')).toBe('services'); expect(searchGuide('')).toBe(TOPICS); expect(searchGuide('zzz')).toEqual([]); });
  it('dice il vero sull’annullamento', () => { const t = TOPICS.find(q => q.id === 'undo').text[0]; expect(UNDO_LIMIT).toBe(20); expect(UNDO_DAYS).toBe(30); expect(t).toMatch(/venti/); expect(t).toMatch(/un mese/); });
});

describe('perché non cresce', () => {
  let g, at;
  beforeEach(() => {
    g = Game.create({ seed: 42, size: 'small', year: 1950 }); const w = g.world; at = null;
    for (let y = 4; y < w.size - 14 && !at; y++) for (let x = 4; x < w.size - 14 && !at; x++) { let ok = true; for (let j = 0; j < 10 && ok; j++) for (let i = 0; i < 10; i++) if (w.water[w.idx(x + i, y + j)] || !w.isFlat(x + i, y + j)) { ok = false; break; } if (ok) at = { x, y }; }
    g.exec({ tool: 'z_rl', x0: at.x, y0: at.y, x1: at.x + 2, y1: at.y + 1 });
  });
  const ids = (r, s) => r.items.filter(q => q.state === s).map(q => q.id);
  it('senza strada e senza corrente lo dice, con lo strumento giusto', () => { const r = whyHere(g, at.x, at.y); expect(ids(r, 'bad')).toEqual(expect.arrayContaining(['road', 'power'])); expect(r.items.find(q => q.id === 'road').act.tool).toBe('road'); expect(r.items.find(q => q.id === 'power').title).toMatch(/centrale/); });
  it('vede subito la strada appena tracciata, anche in pausa', () => { g.exec({ tool: 'road', x0: at.x, y0: at.y + 2, x1: at.x + 5, y1: at.y + 2 }); expect(streetNear(g.world, at.x, at.y)).toBe(true); expect(ids(whyHere(g, at.x, at.y), 'ok')).toContain('road'); });
  it('quando tutto è pronto ricorda che il tempo è fermo', () => { g.exec({ tool: 'road', x0: at.x, y0: at.y + 2, x1: at.x + 5, y1: at.y + 2 }); g.world.powered.fill(1); g.setSpeed(0); g.state.demand.R = 0.8; const r = whyHere(g, at.x, at.y); expect(ids(r, 'bad')).toEqual([]); expect(r.stop).toBe(true); expect(r.verdict).toMatch(/fermo/); });
  it('spiega la domanda ferma con la tassa alta', () => { g.state.demand.R = -0.5; g.setTax('R', 15); const q = whyHere(g, at.x, at.y).items.find(q => q.id === 'demand'); expect(q.state).toBe('bad'); expect(q.text).toMatch(/15%/); expect(q.act.panel).toBe('taxes'); });
  it('tace dove non deve crescere nulla', () => { expect(whyHere(g, at.x + 8, at.y + 8)).toBeNull(); g.exec({ tool: 'road', x0: at.x, y0: at.y + 5, x1: at.x + 3, y1: at.y + 5 }); expect(whyHere(g, at.x, at.y + 5)).toBeNull(); });
  it('per la città intera elenca ciò che manca', () => { const r = whyCity(g); expect(ids(r, 'bad')).toEqual(expect.arrayContaining(['mix', 'plant', 'cut'])); expect(r.items.find(q => q.id === 'cut').at).toBeTruthy(); g.world.zone.fill(0); expect(ids(whyCity(g), 'bad')).toEqual(['zones', 'plant'].slice(0, 1)); });
  it('distingue la potenza che manca dalla linea che manca', () => { g.exec({ tool: 'road', x0: at.x, y0: at.y + 2, x1: at.x + 5, y1: at.y + 2 }); g.state.funds = 1e6; g.exec({ tool: 'b_pp_coal', x0: at.x + 5, y0: at.y + 4 }); Object.assign(g.state.power, { supply: 200, demand: 50, unserved: 6 }); expect(whyCity(g).items.map(q => q.id)).toContain('loose'); g.state.power.demand = 260; expect(ids(whyCity(g), 'bad')).toContain('power'); });
  it('ogni rimedio porta a qualcosa che esiste', () => { for (const z of [ZONE.R_HIGH, ZONE.C_HIGH, ZONE.I_HIGH]) { g.world.zone[g.world.idx(at.x, at.y)] = z; for (const f of ['pollution', 'crime', 'waste']) g.world[f].fill(200); for (const q of whyHere(g, at.x, at.y).items) { if (q.state !== 'ok') expect(q.text, q.id).toBeTruthy(); if (q.act?.tool) expect(TOOLS[q.act.tool], q.act.tool).toBeTruthy(); if (q.act?.overlay) expect(OVERLAYS[q.act.overlay]).toBeTruthy(); } } });
});

describe('collegamenti con i vicini', () => {
  let edge;
  beforeAll(() => { const g = Game.create({ seed: 42, size: 'small', year: 1950 }), w = g.world; const S = w.size - 1; for (let k = 6; k < S - 6 && !edge; k++) for (const [x0, y0, x1, y1] of [[0, k, 2, k], [S, k, S - 2, k], [k, 0, k, 2], [k, S, k, S - 2]]) if (!edge && g.exec({ tool: 'road', x0, y0, x1, y1 }).ok) edge = { g, x: x0, y: y0 }; g.runDays(2); });
  it('una strada che non porta a nulla non vale come collegamento', () => { const { g } = edge, side = g.state.neighbors.findIndex(n => n.links.road); expect(side).toBeGreaterThanOrEqual(0); const s = linkStates(g.state.neighbors[side].links)[0]; expect(s).toMatchObject({ kind: 'road', state: 'idle', word: 'non ancora collegata alla città' }); expect(s.hint).toMatch(/quartiere/); });
  it('la scheda della casella di confine dice lo stesso', () => { const c = api.inspect(edge.g, edge.x, edge.y), f = c.facts.find(q => q.label === 'Confine'); expect(f.tone).toBe('warn'); expect(f.value).toMatch(/non ancora/); });
  it('i binari chiedono una stazione, linee e tubi no', () => { const l = linkStates({ road: false, rail: true, wire: true, pipe: false, trade: { road: false, rail: false } }); expect(l.map(q => q.state)).toEqual(['no', 'idle', 'yes', 'no']); expect(l[1].hint).toMatch(/stazione/); expect(linkStates({ rail: true, trade: { rail: true } })[1].state).toBe('yes'); });
});

describe('un tocco sull’area scelta conferma', () => {
  const cmd = { x0: 2, y0: 2, x1: 6, y1: 4 }, tiles = [{ x: 3, y: 3 }];
  it('vale su tutta l’area, anche dove c’è già qualcosa', () => { expect(onChosen(cmd, tiles, 'rect', { x: 6, y: 4 })).toBe(true); expect(onChosen(cmd, tiles, 'rect', { x: 4, y: 2 })).toBe(true); expect(onChosen(cmd, tiles, 'line', { x: 6, y: 4 })).toBe(true); });
  it('fuori dall’area comincia una scelta nuova', () => { expect(onChosen(cmd, tiles, 'rect', { x: 7, y: 4 })).toBe(false); expect(onChosen(cmd, tiles, 'line', { x: 4, y: 2 })).toBe(false); expect(onChosen(cmd, tiles, 'brush', { x: 3, y: 3 })).toBe(false); });
});

describe('avvisi più calmi', () => {
  const offer = t => ({ kind: 'offer', text: t, action: 'Leggi' }), link = (n, w) => ({ kind: 'toast', text: `Nuovo collegamento con ${n}: ${w}.`, tone: 'good' });
  it('due proposte diventano un solo biglietto', () => { const r = pickNotices([offer('A'), offer('B')]); expect(r).toHaveLength(1); expect(r[0].text).toMatch(/^Due proposte/); expect(r[0].action).toBe('Leggi'); });
  it('conta anche quelle già sulla scrivania', () => { expect(pickNotices([offer('A')], { desk: 3 })[0].text).toMatch(/^Tre proposte/); expect(pickNotices([offer('A')], { desk: 1 })[0].text).toBe('A'); });
  it('un’emergenza già finita non chiede soccorsi', () => { const r = pickNotices([{ kind: 'disaster', slot: 'dis-quake', text: 'Terremoto!' }, { kind: 'calm', slot: 'dis-quake', text: 'Emergenza finita' }]); expect(r.map(n => n.kind)).toEqual(['calm']); });
  it('riunisce i nuovi collegamenti', () => { const r = pickNotices([link('Borgo', 'strada'), link('Torre', 'ferrovia')]); expect(r).toHaveLength(1); expect(r[0].text).toBe('Nuovi collegamenti: Borgo (strada) e Torre (ferrovia).'); });
});

describe('numeri nella barra', () => {
  it('le costruzioni non fanno sembrare in perdita una città sana', () => { const b = { income: { taxR: 900 }, expense: { admin: 500, construction: 4000 } }; expect(netYear(b)).toBe(-3600); expect(running(b)).toBe(400); expect(running(undefined)).toBe(0); });
  it('la domanda si legge in tre frecce', () => { expect([-1, -0.3, -0.1, 0, 0.04, 0.1, 0.3, 0.9].map(pullOf)).toEqual([-3, -2, -1, 0, 0, 1, 2, 3]); });
  it('a ogni emergenza corrisponde una squadra', () => { for (const k of Object.values(RESPONDER)) expect(TOOLS['dispatch_' + k]).toBeTruthy(); });
});

// Vision deficiency simulation (Machado and others, 2009, full severity) and CIE76 distance.
const SIM = { protan: [0.152286, 1.052583, -0.204868, 0.114503, 0.786281, 0.099216, -0.003882, -0.048116, 1.051998], deutan: [0.367322, 0.860646, -0.227968, 0.280085, 0.672501, 0.047413, -0.01182, 0.04294, 0.968881], tritan: [1.255528, -0.076749, -0.178779, -0.078411, 0.930809, 0.147602, 0.004733, 0.691367, 0.3039] };
const lin = v => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
const lab = (c, m) => { let q = [c >> 16, (c >> 8) & 255, c & 255].map(lin); if (m) q = [0, 3, 6].map(k => Math.max(0, Math.min(1, m[k] * q[0] + m[k + 1] * q[1] + m[k + 2] * q[2]))); const X = (0.4124 * q[0] + 0.3576 * q[1] + 0.1805 * q[2]) / 0.9505, Y = 0.2126 * q[0] + 0.7152 * q[1] + 0.0722 * q[2], Z = (0.0193 * q[0] + 0.1192 * q[1] + 0.9505 * q[2]) / 1.089, f = t => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116); return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))]; };
const worst = l => { let m = Infinity; for (const sim of [null, ...Object.values(SIM)]) for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) { const a = lab(l[i], sim), b = lab(l[j], sim); m = Math.min(m, Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])); } return m; };
describe('colori per daltonici', () => {
  afterEach(() => setColourSafe(false));
  it('zone, corrente e acqua restano distinguibili con ogni tipo di daltonismo', () => { expect(worst(SAFE_ZONES.slice(1))).toBeGreaterThan(30); for (const k of ['power', 'water']) expect(worst(SAFE_NET[k]), k).toBeGreaterThan(30); expect(worst(SAFE_ZONES.slice(1))).toBeGreaterThan(worst(PLAIN_ZONES.slice(1))); expect(worst(SAFE_NET.power)).toBeGreaterThan(worst(PLAIN.power)); });
  it('si accendono e si spengono insieme alla legenda', () => { const c = () => [0xf2, 0xc4, 0x48]; expect(tint('power', c())).toEqual(c()); setColourSafe(true); expect(tint('power', c())).toEqual([0xf9, 0xd9, 0x3c]); expect(MAP_META.power.cat[0][1]).toBe(css(SAFE_NET.power[0])); expect(MAP_META.zones.cat[0][1]).toBe(css(SAFE_ZONES[1])); expect(ZONE_COL[1]).toBe(css(SAFE_ZONES[1])); setColourSafe(false); expect(MAP_META.zones.cat[0][1]).toBe(css(PLAIN_ZONES[1])); });
});

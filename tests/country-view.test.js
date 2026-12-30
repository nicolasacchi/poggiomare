// What is told and shown of the country and of the feasts: the commands, the figures of the window, the colours of the fields, the shapes, the maps, the film (docs/vita/I-campagna.md, 10 to 12).
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { CityApi } from '../src/api/index.js';
import * as country from '../src/core/life/country.js';
import * as land from '../src/core/life/country-land.js';
import * as life from '../src/core/life/country-town.js';
import * as view from '../src/core/life/country-view.js';
import * as film from '../src/core/life/film.js';
import { KIND } from '../src/core/life/film-codec.js';
import { lookOf, shadeOf, turned } from '../src/render/life/country-ground.js';
import { TINTS } from '../src/render/life/country-tint.js';
import { dressField, farmhouse } from '../src/render/life/country.js';
import { COUNTRY_PROPS } from '../src/render/life/country-props.js';
import { buildModel } from '../src/render/models.js';
import { Builder, rng } from '../src/render/builder.js';
import { fed, harvest, oldness, gain, datesOf } from '../src/ui/life/country.js';
import { iconNames, toolIcon } from '../src/ui/icons.js';
import { TOOLS, BUILDINGS } from '../src/core/catalog.js';
import { GROUPS, toolsOf, headOf, SUBHEAD } from '../src/ui/catalogue.js';
import { farmTown, reopen, fields } from './country-town.js';

const FIVE = ['k_press', 'k_landing', 'k_pitch', 'k_fair', 'k_pavilion']; let save, g, api, ok, no;
beforeAll(() => { const t = farmTown({}, 4); t.runDays(420); save = t.save(); }, 240000);
beforeEach(() => {
  g = reopen(save); g.state.sandbox = true; api = new CityApi(g, { actor: 'prova' }); api.room.guard.level = 'act';
  ok = async (n, i) => { const r = await api.call(n, i); expect(r.ok, `${n} ${JSON.stringify(r.error)}`).toBe(true); return r.data; }; no = async (n, i) => { const r = await api.call(n, i); expect(r.ok, n).toBe(false); return r.error; };
});

describe('the command that looks', () => {
  it('counts what is on the ground', async () => { const d = await ok('country', {}), l = fields(g); expect(Math.abs(d.land.fields - l.filter(f => f.crop < 8).length)).toBeLessThan(40); expect(d.land.table).toHaveLength(5); expect(d.land.table.reduce((a, q) => a + q.weight_percent, 0)).toBe(100); });
  it('a tile says what grows on it', async () => { const f = fields(g).find(q => q.crop === 3), d = await ok('tile', { x: f.x - g.world.ox, y: f.y - g.world.oy }); expect(d.field).toMatchObject({ crop: 'vigna', name: 'Vigne', harvest_month: 'settembre' }); expect(d.field.cost_to_build_here).toBeGreaterThan(0); const b = [...g.world.buildings.values()][0]; expect((await ok('tile', { x: b.x - g.world.ox, y: b.y - g.world.oy })).field).toBeUndefined(); });
  it('gives one half when asked for one', async () => { const a = await ok('country', { part: 'land' }), b = await ok('country', { part: 'town' }); expect(a.town).toBeUndefined(); expect(b.land).toBeUndefined(); expect(b.town.grounds).toHaveProperty('fair'); });
  it('says of each step of a fund what choosing it then costs and gives', async () => {
    const d = await ok('country', { part: 'town' }), q = d.town.feasts.choices.find(c => c.percent === 150); expect(q.approval_points).toBeGreaterThan(0); expect(q.approval_points_in_two_years).toBeLessThan(q.approval_points);
    await ok('set_country', { feasts: 150 }); const now = (await ok('country', { part: 'town' })).town.feasts; expect(now).toMatchObject({ percent: 150, yearly_cost: q.yearly_cost, approval_points: q.approval_points });
  });
  it('tells back exactly what the simulation adds', async () => {
    const s = g.state; Object.assign(s.country, { feasts: 150, novelty: 1, glow: .05, vigour: 1 }); const fx = { approval: 0, tourism: 0, health: 0, demandC: 0, demandR: 0, water: 0 }; country.effects(g.sim, fx); const back = view.returns(s);
    for (const k of ['approval', 'tourism', 'health', 'demandC']) { expect(back[k].total, k).toBeCloseTo(fx[k] * 100, 0); expect(back[k].parts.reduce((a, p) => a + p.value, 0), k).toBeCloseTo(back[k].total, 0); } expect(fx.approval).toBeLessThanOrEqual(.035 + 1e-9); expect(fx.tourism).toBeLessThanOrEqual(.40 + 1e-9);
  });
  it('never tells the dice, nor changes the city', async () => { const was = JSON.stringify(g.save().state.country); const t = JSON.stringify(await ok('country', {})); expect(t).not.toMatch(/"rng"|"s":\d{6}/); expect(JSON.stringify(g.save().state.country)).toBe(was); });
});

describe('the command that decides', () => {
  it('says the price before, and changes nothing in the rehearsal', async () => { const was = JSON.stringify(g.state.country), d = await ok('set_country', { land: 'tutelata', team: 150, preview: true }); expect(d.preview).toBe(true); expect(d.changed).toEqual(['land', 'team']); expect(d.more_a_year).toBeGreaterThan(0); expect(JSON.stringify(g.state.country)).toBe(was); });
  it('tells that nothing changes, and refuses an empty hand and a city without fields', async () => { expect(await ok('set_country', { water: g.state.country.water })).toMatchObject({ unchanged: true }); expect((await no('set_country', {})).code).toBe('invalid_input'); delete g.state.country; expect((await ok('country', {})).on).toBe(false); await no('set_country', { water: 2 }); });
  it('says what a dry summer would ask of the mains', async () => { const d = await ok('set_country', { water: 2, preview: true }), v = view.landView(g).water_dry; expect(v[0]).toBeLessThan(v[1]); expect(v[1]).toBeLessThan(v[2]); expect(d.notes.join()).toMatch(/estate secca/); });
});

describe('what goes wrong', () => {
  it('is quiet when all is well', () => { const c = g.state.country; c.mean.dry = 0; delete c.blight; c.feasts = 100; c.lost = []; if (c.sea) c.sea.stock = .9; expect(view.troubles(g)).toEqual([]); });
  it('names the thirst, the sickness, the empty nets and the missing feasts, each with its cause', () => {
    const c = g.state.country; Object.assign(c.mean, { dry: .6, tiles: 500 }); c.blight = { crop: 4, k: .45, until: g.state.totalDays + 400 }; c.sea = { stock: .2, boats: 30 }; c.feasts = 0; const l = view.troubles(g); expect(l.map(q => q.id).sort()).toEqual(['blight', 'dry_fields', 'empty_nets', 'no_feasts']);
    for (const q of l) { expect(q.cause.length, q.id).toBeGreaterThan(30); expect(q.severity).toBeGreaterThan(0); expect(q.severity).toBeLessThanOrEqual(10); expect(q.cause).not.toMatch(/undefined|NaN|null/); }
  });
});

describe('the year on the ground', () => {
  it('every crop has a colour in every moment, without jumps from a month to the next', () => { for (let c = 1; c < 9; c++) for (let m = 0; m < 12; m += .25) { const a = lookOf(c, m), b = lookOf(c, m + .25); for (const v of [...a.plant, ...a.soil, a.cover, a.speck]) { expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(1); } expect(Math.max(...a.plant.map((v, i) => Math.abs(v - b.plant[i]))), `${c} ${m}`).toBeLessThan(.2); } });
  it('is gold for the corn in June and red for the vines in October', () => { const [r, gr, b] = lookOf(1, 5.5).plant, v = lookOf(3, 9.6).plant; expect(r).toBeGreaterThan(b + .4); expect(gr).toBeGreaterThan(b + .3); expect(v[0]).toBeGreaterThan(v[1] + .2); expect(shadeOf(1, 5.5)).toMatch(/^rgb\(\d+ \d+ \d+\)$/); });
  it('the rows turn with the names of the tiles, not with the frame, and both ways are used', () => { let n = 0; for (let X = -40; X < 40; X++) for (let Y = -40; Y < 40; Y++) n += turned(X, Y) ? 1 : 0; expect(n / 6400).toBeGreaterThan(.35); expect(n / 6400).toBeLessThan(.65); });
  it('a field dresses the same way each time, with shapes that exist', () => {
    const put = (v, X, Y, s) => { const l = []; dressField(v, X, Y, s, (n, q) => l.push([n, q])); return l; }; for (let v = 1; v < 128; v++) for (const s of [0, 1, 2, 4, 7]) { const l = put(v, v * 3, -v, s); expect(l).toEqual(put(v, v * 3, -v, s)); expect(l.length).toBeLessThanOrEqual(1); for (const [n] of l) expect(COUNTRY_PROPS[n], n).toBeTruthy(); }
    let homes = 0; for (let i = 0; i < 900; i++) { const f = farmhouse(i % 30, i / 30 | 0); if (f) { homes++; expect(f.x).toBeLessThan(3); expect(f.y).toBeLessThan(3); } } expect(homes).toBeGreaterThan(60); expect(homes).toBeLessThan(220);
  });
});

describe('shapes and signs', () => {
  it('each small thing of the country is sound and light, at both distances', () => { for (const [k, q] of Object.entries(COUNTRY_PROPS)) for (const lod of [0, 1]) { const b = new Builder(lod); q.make(b, rng(5), 0); const p = b.geometry().getAttribute('position').array; expect(p.length, k).toBeGreaterThan(0); expect(p.every(Number.isFinite), k).toBe(true); expect(b.tris, `${k} ${lod}`).toBeLessThan(lod ? 420 : 1300); expect(q.far, k).toBeGreaterThan(8); } });
  it('the five places have a model at each distance, light from afar', () => { for (const t of FIVE) for (const [hi, far, most] of [[true, false, 9000], [false, false, 5000], [false, true, 1600]]) { const m = buildModel(t, 1, 0, 2, hi, far), p = m.getAttribute('position'), n = (m.index?.count ?? p.count) / 3; expect(n, `${t} ${hi} ${far}`).toBeGreaterThan(8); expect(n, `${t} ${hi} ${far}`).toBeLessThan(most); for (let i = 0; i < p.array.length; i += 7) if (!Number.isFinite(p.array[i])) throw new Error(t); } });
  it('the tools of the five places have their own drawing', () => { for (const t of FIVE) { expect(BUILDINGS[t].system).toBe('country'); const n = toolIcon(TOOLS[`b_${t}`]); expect(n).toBe(`country_${t.slice(2)}`); expect(iconNames).toContain(n); } for (const n of ['crops', 'country']) expect(iconNames).toContain(n); });
  it('the map can be read in grey: no two crops that touch in the key are the same grey with the same pattern', () => { const grey = c => [.299, .587, .114].reduce((a, k, i) => a + k * parseInt(c.slice(1 + i * 2, 3 + i * 2), 16), 0), L = TINTS.slice(1); expect(L).toHaveLength(8); for (const a of L) for (const b of L) if (a !== b) expect(Math.abs(grey(a[1]) - grey(b[1])) > 12 || a[3] !== b[3], `${a[0]} ${b[0]}`).toBe(true); });
});

describe('the film', () => {
  const seen = () => { const it = film.record(g, undefined, []), n = new Set(); let r; do r = it.next(); while (!r.done); for (const c of r.value.last.tiles) if ((c & 63) === KIND.LAND && c >> 6) n.add(c >> 6 & 15); return n; };
  it('sees what grows on each tile of open land', () => { const l = seen(); expect(l.size).toBeGreaterThan(2); for (const c of l) expect(c).toBeLessThan(9); });
  it('sees plain land where there are no fields', () => { delete g.state.country; g.world.farm = null; expect(seen().size).toBe(0); });
});

describe('the words of the window', () => {
  it('has a sentence for every amount', () => { expect(fed(0)).toMatch(/quasi niente/); expect(fed(6)).toBe('il 6% di quello che si mangia'); expect(fed(100)).toMatch(/^tutto/); expect(harvest('buono', 83, 'giugno')).toBe('Buono: 83 parti su 100 di un anno pieno, giugno'); expect(gain(1, 'punti')).toBe('+1 punto'); expect(gain(-2.5, '%')).toBe('−2,5%'); expect(oldness(4, 5)).toMatch(/centenarie/); expect(oldness(1, 3)).toBe(''); });
  it('a visitor sees the next dates from the state alone', () => { const s = { month: 4, population: 900, seed: 3, country: { feasts: 100 } }, l = datesOf(s); expect(l).toHaveLength(3); expect(l[0].now).toBe(true); expect(datesOf({ ...s, population: 20 })).toEqual([]); });
  it('a visitor, who is not told the seed, sees the same feast in the same month and the same team', () => { const s = g.state, blind = { ...s, seed: 0, country: JSON.parse(JSON.stringify(s.country)) }; expect(blind.country.sign).toBeTypeOf('number'); expect(life.patron(blind)).toBe(life.patron(s)); expect(life.teamName(blind)).toBe(life.teamName(s)); for (let seed = 0; seed < 40; seed++) { const old = { seed, name: 'Prova', country: {} }, now = { seed: 0, name: 'Prova', country: { sign: life.signFrom(seed) } }; expect(life.patron(now)).toBe(life.patron(old)); expect(life.teamName(now)).toBe(life.teamName(old)); } });
  it('the five buildings stand together in one drawer, under their own heading, and are gone where the country is off', () => { const G = GROUPS.find(q => q.id === 'leisure'), l = toolsOf(G, g.state), mine = l.filter(t => headOf(t) === 'country'); expect(mine.map(t => t.building).sort()).toEqual(['k_fair', 'k_landing', 'k_pavilion', 'k_pitch', 'k_press']); const at = mine.map(t => l.indexOf(t)); expect(at.at(-1) - at[0]).toBe(4); expect(SUBHEAD.country).toBe('Campagna e feste'); expect(toolsOf(G, { ...g.state, country: undefined }).some(t => headOf(t) === 'country')).toBe(false); });
  it('no word of the page has the name of a real team, saint or place', () => { for (const k of life.KIND_LIST) expect(view.townView(g).ready.map(q => q.name).join() + life.eventName(k)).not.toMatch(/San |Santa |Coppa|Mondial|Olimp|Expo/i); expect(land.CROPS.slice(1).every(c => c.name)).toBe(true); });
});

// What a city may give in a gulf: nothing in the first months, then no more than it has earned there. Without this, money could be made by coming back with a copy, or by founding cities one after the other.
import { describe, it, expect, beforeAll, beforeEach, afterAll, vi } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as P from '../src/net/protocol.js';
import { attachRegion, detachRegion, followRegion, snapshotOf } from '../src/core/region.js';
import { Game } from '../src/core/game.js';
import { giving } from '../src/ui/region/model.js';
import { startRegionServer } from '../server/app.mjs';
import { ANNA, BRUNO, bay } from './region-fixtures.js';
import { Mayor, as, town, trusting, until, SECRET, ORIGIN } from './gulf-fixture.js';

vi.setConfig({ testTimeout: 60000, hookTimeout: 120000 });
beforeAll(() => trusting(false)); afterAll(() => trusting());
const json = v => JSON.parse(JSON.stringify(v)), GIFT = { t: 'gift', from: 'city-a1', to: 'city-b1', amount: 500 };

describe('quanto può dare una città', () => {
  let t; const stay = (months, earned) => t.snap(ANNA, 'city-a1', { stay: { months, earned } }), give = () => P.givable(t.region, 'city-a1'); beforeEach(() => { t = bay(); });
  it('niente nei primi mesi, anche se è ricca', () => { stay(5, 1e6); expect(t.no(ANNA, GIFT)).toBe('too_new'); expect(give()).toEqual({ max: 0, wait: 1 }); });
  it('poi quello che ha guadagnato, una volta sola', () => { stay(6, 800); expect(t.no(ANNA, { ...GIFT, amount: 801 })).toBe('not_earned'); t.do(ANNA, GIFT); expect(give().max).toBe(300); expect(t.no(ANNA, GIFT)).toBe('not_earned'); stay(7, 1100); expect(give().max).toBe(600); });
  it('vale anche per le opere comuni', () => { stay(9, 100); t.do(ANNA, { t: 'work_start', from: 'city-a1', kind: 'fari' }); const work = t.region.works[0].id; expect(t.no(ANNA, { t: 'work_give', from: 'city-a1', work, amount: 101 })).toBe('not_earned'); t.do(ANNA, { t: 'work_give', from: 'city-a1', work, amount: 100 }); expect(give().max).toBe(0); });
  it('un dono ricevuto si può passare avanti', () => { stay(6, 0); t.do(BRUNO, { ...GIFT, from: 'city-b1', to: 'city-a1' }); expect(give().max).toBe(500); });
  it('chi esce e rientra ricomincia', () => { t.do(ANNA, GIFT); t.do(ANNA, { t: 'leave', city: 'city-a1' }); t.do(ANNA, { t: 'join', x: 0, y: 0, city: { id: 'city-a1', name: 'Alba' } }); expect(give()).toEqual({ max: 0, wait: P.NEWCOMER.months }); stay(6, 0); expect(t.no(ANNA, GIFT)).toBe('not_earned'); });
  it('una penale esce intera, ma arriva solo quello che si poteva dare', () => {
    stay(6, 30); t.do(ANNA, { t: 'offer', from: 'city-a1', to: 'city-b1', kind: 'power', dir: 'sell', amount: 100, price: 400, months: 120 }); const contract = t.region.contracts[0].id; t.do(BRUNO, { t: 'accept', contract }); const old = t.sums(); t.do(ANNA, { t: 'cancel', contract });
    expect(t.events[0]).toMatchObject({ fee: 400, got: 30 }); expect(t.sums()['city-a1'] - old['city-a1']).toBe(-400); expect(t.sums()['city-b1'] - old['city-b1']).toBe(30); expect(P.ledgerBalance(t.region)).toBe(0); expect(P.ledgerBalance(P.cleanRegion(json(t.region)))).toBe(0);
  });
  it('lo sa solo il suo sindaco', () => { stay(6, 777); expect(P.viewFor(t.region, ANNA.id).cities['city-a1'].give).toEqual({ max: 777, wait: 0 }); const other = P.viewFor(t.region, BRUNO.id).cities['city-a1']; for (const k of ['give', 'stay', 'entry']) expect(other).not.toHaveProperty(k); expect(other.snap).not.toHaveProperty('stay'); });
  it('un file vecchio o rovinato non regala niente', () => { const r = json(t.region); delete r.cities['city-a1'].stay; delete r.cities['city-a1'].entry; r.cities['city-b1'].stay = { months: 'x', earned: 1 / 0 }; const c = P.cleanRegion(r); for (const id of ['city-a1', 'city-b1']) expect(P.givable(c, id).max).toBe(0); });
  it('la finestra dice perché', () => { expect(giving({ max: 0, wait: 3 }, 900).text).toContain('mancano 3 mesi'); expect(giving({ max: 0, wait: 0 }, 900).max).toBe(0); expect(giving({ max: 200, wait: 0 }, 900)).toMatchObject({ max: 200 }); expect(giving({ max: 2000, wait: 0 }, 900)).toEqual({ max: 900, text: '' }); });
});

describe('i mesi nel golfo, contati dalla città', () => {
  let t, g, view; const stay = () => snapshotOf(g).stay; beforeEach(() => { t = bay(); g = town(); view = P.viewFor(t.region, ANNA.id); attachRegion(g, view, 'city-a1'); });
  it('contano il saldo dei conti, non i prestiti', () => { const old = g.state.funds; expect(stay()).toEqual({ months: 0, earned: 0 }); g.sim.takeLoan(5000); g.runDays(60); expect(stay().months).toBe(2); expect(Math.abs(stay().earned - (g.state.funds - old - 5000))).toBeLessThan(2); });
  it('restano nel salvataggio e ripartono con un nuovo ingresso', () => { g.runDays(60); const back = Game.load(json(g.save())); followRegion(back, 'city-a1', view); expect(snapshotOf(back).stay).toEqual(stay()); const again = json(view); again.cities['city-a1'].joined++; followRegion(back, 'city-a1', again); expect(snapshotOf(back).stay).toEqual({ months: 0, earned: 0 }); });
  it('fuori dal golfo non contano', () => { g.runDays(60); detachRegion(g); g.runDays(30); expect(stay()).toEqual({ months: 0, earned: 0 }); });
});

describe('la copia che rientra, su un server vero', () => {
  let root, s, first, fresh, later, shown; beforeAll(async () => {
    root = mkdtempSync(join(tmpdir(), 'pg-copia-')); mkdirSync(join(root, 'dist')); writeFileSync(join(root, 'dist', 'index.html'), 'prova'); s = await startRegionServer({ mode: 'proxy', secret: SECRET, origins: [ORIGIN], port: 0, dir: join(root, 'dati'), dist: join(root, 'dist'), workers: 1 });
    const anna = new Mayor(s.port, as('anna')), a = (await anna.bring(town({ name: 'Alba', funds: 90000 }))).id, b = (await anna.bring(town({ name: 'Borea', seed: 5 }))).id, g = (await anna.do('gulf', { name: 'Prova', w: 2, h: 2, op: 'copia-prova-1' })).id;
    await anna.do(`gulf/${g}/join`, { city: a, x: 0, y: 0 }); await anna.do(`gulf/${g}/join`, { city: b, x: 1, y: 0 }); const v = await anna.do(`city/${a}/versions`, { name: 'Ricca' }); await anna.do(`gulf/${g}/leave`, { city: b }); const copy = (await anna.do(`city/${a}/restore`, { n: v.current })).id; await anna.do(`gulf/${g}/leave`, { city: a }); await anna.do(`gulf/${g}/join`, { city: copy, x: 0, y: 0 }); await anna.do(`gulf/${g}/join`, { city: b, x: 1, y: 0 });
    const l = await anna.open(copy); first = await l.do('region_give', { city: b, amount: 50000 }); shown = (await l.do('region')).data; l.close(); await until(() => !s.cities.of(copy).lines.size);
    for (let left = 200; left > 0; left -= fresh.data.days) { fresh = await s.cities.command(copy, { id: s.cities.meta(copy).owner, name: 'Anna', role: 'mayor' }, 'advance', { days: left }); if (!fresh.ok) break; } const q = await anna.open(copy); await until(async () => !(await q.do('region')).data.months_before_giving); later = await q.do('region_give', { city: b, amount: 50000 }); anna.close();
  }); afterAll(async () => { await s?.close(); rmSync(root, { recursive: true, force: true }); });
  it('appena arrivata non può dare niente, e lo legge', () => { expect(first.error.message).toContain('6 mesi'); expect(shown).toMatchObject({ can_give: 0, months_before_giving: 6 }); });
  it('dopo i mesi può dare solo quello che ha guadagnato', () => { expect(fresh).toMatchObject({ ok: true }); expect(later.error.message).toContain('guadagnato'); });
});

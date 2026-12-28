import { describe, it, expect, beforeEach, beforeAll } from 'vitest';
import * as P from '../src/net/protocol.js';
import { phaseCost } from '../src/core/model.js';
import { ORDINANCES } from '../src/core/catalog.js';
import { FX_KEYS } from '../src/core/sim/shared.js';
import { SimRng } from '../src/core/sim/util.js';
import { ANNA, BRUNO, CARLA, bay, snapOf, all } from './region-fixtures.js';

const DAY = 864e5, json = v => JSON.parse(JSON.stringify(v));
const SELL = { t: 'offer', from: 'city-a1', to: 'city-b1', kind: 'power', dir: 'sell', amount: 100, price: 400, months: 12 };

describe('il golfo', () => {
  let t; beforeEach(() => { t = bay(); });
  it('ha lotti, città e vicini al loro posto', () => {
    expect(t.region.lots).toHaveLength(6); expect(P.neighboursOf(t.region, 'city-a1').map(c => c?.id ?? null)).toEqual([null, 'city-b1', 'city-a2', null]);
    expect(P.sideOf(t.region, 'city-b1', 'city-a1')).toBe('W'); expect(P.sideOf(t.region, 'city-a1', 'city-c1')).toBe(null);
  });
  it('rifiuta misure, nomi e lotti sbagliati', () => {
    expect(P.applyOp(null, { t: 'create', region: 'r-1x', name: 'A', w: 7, h: 2 }, ANNA, 1).error).toBe('bad_size'); expect(P.applyOp(null, { t: 'create', region: 'r-1x', name: '\u202e ', w: 3, h: 2 }, ANNA, 1).error).toBe('bad_name');
    const j = (x, y, id, more) => ({ t: 'join', x, y, city: { id, name: 'Nuova', ...more } });
    expect(t.no(CARLA, j(0, 0, 'city-c2'))).toBe('lot_taken'); expect(t.no(CARLA, j(5, 0, 'city-c2'))).toBe('no_lot'); expect(t.no(CARLA, j(2, 0, 'city-a1'))).toBe('already_in');
    expect(t.no(CARLA, j(2, 0, 'city-c2', { scenario: 'meduse' }))).toBe('scenario'); expect(t.no(CARLA, j(2, 0, 'city-c2', { sandbox: true }))).toBe('sandbox');
  });
  it('lascia agire solo il proprietario', () => {
    t.do(ANNA, SELL); const c = t.region.contracts[0].id;
    for (const op of [{ t: 'leave', city: 'city-a1' }, { ...SELL, kind: 'water' }, { t: 'gift', from: 'city-a1', to: 'city-b1', amount: 5 }, { t: 'work_start', from: 'city-a1', kind: 'fari' }]) expect(t.no(BRUNO, op)).toBe('not_yours');
    expect(t.no(CARLA, { t: 'accept', contract: c })).toBe('not_yours'); expect(t.no(ANNA, { t: 'accept', contract: c })).toBe('own_offer'); expect(t.no(BRUNO, { t: 'withdraw', contract: c })).toBe('not_yours');
    expect(t.no(BRUNO, { t: 'rename', name: 'Altro' })).toBe('not_founder'); expect(t.no(BRUNO, { t: 'close' })).toBe('not_founder');
  });
  it('chi ha due città agisce per quella che lo chiede, non per l\'altra', () => {
    const only = { ...ANNA, city: 'city-a2' }; expect(t.no(only, { t: 'gift', from: 'city-a1', to: 'city-b1', amount: 5 })).toBe('not_yours'); t.do(BRUNO, { t: 'offer', from: 'city-b1', to: 'city-a1', kind: 'power', dir: 'sell', amount: 40, price: 100, months: 12 }); const c = t.region.contracts[0].id; expect(t.no(only, { t: 'accept', contract: c })).toBe('not_yours'); t.do({ ...ANNA, city: 'city-a1' }, { t: 'accept', contract: c }); expect(t.no(only, { t: 'cancel', contract: c })).toBe('not_yours');
  });
  it('chiuso il golfo, chi aveva pagato un\'opera a metà riprende la sua parte e i conti restano a zero', () => {
    t.do(ANNA, { t: 'work_start', from: 'city-a1', kind: 'vena' }); t.do(BRUNO, { t: 'work_give', from: 'city-b1', work: t.region.works[0].id, amount: 900 }); t.do(CARLA, { t: 'gift', from: 'city-c1', to: 'city-b1', amount: 30 }); t.do(ANNA, { t: 'close' });
    expect(t.region.cities).toEqual({}); expect(t.region.past.find(p => p.id === 'city-b1').book.sum).toBe(30); expect(P.ledgerBalance(t.region)).toBe(0); expect(t.no(ANNA, { t: 'say', text: 'eh' })).toBe('ended'); expect(P.cleanRegion(json(t.region))).toEqual(t.region); expect(t.kinds.at(-1)).toBe('region_closed');
  });
  it('dice quali città sono nate altrove', () => { t.do(CARLA, { t: 'join', x: 2, y: 0, city: { id: 'city-c2', name: 'Lontana', brought: true } }); t.snap(CARLA, 'city-c2', { age: 125 }); t.snap(ANNA, 'city-a1', { age: 125 }); expect(Object.fromEntries(P.standings(t.region)[0].rows.map(r => [r.city, !!r.brought]))).toEqual({ 'city-c2': true, 'city-a1': false }); });
  it('passa a un altro sindaco con il suo lotto e il suo libro', () => { t.do(CARLA, { t: 'gift', from: 'city-c1', to: 'city-b1', amount: 30 }); t.put(P.setOwner(t.region, 'city-b1', CARLA)); expect(t.no(BRUNO, { t: 'leave', city: 'city-b1' })).toBe('not_yours'); expect(P.viewFor(t.region, CARLA.id).cities['city-b1']).toMatchObject({ mine: true, book: { sum: 30 } }); });
  it('libera un lotto solo dopo sessanta giorni di silenzio', () => {
    t.now += 59 * DAY; expect(t.no(ANNA, { t: 'free', city: 'city-c1' })).toBe('not_idle'); t.now += 2 * DAY; expect(t.no(BRUNO, { t: 'free', city: 'city-c1' })).toBe('not_founder');
    t.do(ANNA, { t: 'free', city: 'city-c1' }); expect(t.region.lots.every(l => l.city !== 'city-c1')).toBe(true); expect(t.events.at(-1)).toMatchObject({ kind: 'city_left', freed: true });
  });
  it('non mostra agli altri conti e identificativi', () => {
    t.do(ANNA, { t: 'gift', from: 'city-a1', to: 'city-b1', amount: 50, note: 'segreto' }, 'op-1'); t.do(ANNA, { t: 'say', text: 'ciao' }); const v = P.viewFor(t.region, CARLA.id), text = JSON.stringify(v);
    for (const k of [ANNA.id, BRUNO.id, 'segreto', 'op-1']) expect(text).not.toContain(k); expect(v.cities['city-c1'].mine).toBe(true); expect(P.entriesOf(v, 'city-a1')).toEqual([]); expect(P.entriesOf(P.viewFor(t.region, BRUNO.id), 'city-b1')[0]).toMatchObject({ amount: 50, note: 'segreto' });
  });
  it('confronta le città alla stessa età', () => { t.snap(ANNA, 'city-a1', { age: 125, population: 900 }); t.snap(BRUNO, 'city-b1', { age: 130, population: 1200 }); t.snap(BRUNO, 'city-b1', { age: 200, population: 5000 }); expect(P.standings(t.region)).toEqual([{ years: 10, rows: [{ city: 'city-b1', name: 'CITY-B1', population: 1200 }, { city: 'city-a1', name: 'CITY-A1', population: 900 }] }]); });
  it('torna intero dal disco', () => { t.do(ANNA, SELL, 'op-9'); t.do(BRUNO, { t: 'accept', contract: t.region.contracts[0].id }); t.do(ANNA, { t: 'work_start', from: 'city-a1', kind: 'vena' }); t.do(CARLA, { t: 'work_give', from: 'city-c1', work: t.region.works[0].id, amount: 4000 }); t.do(CARLA, { t: 'say', text: 'eccoci' }); expect(P.cleanRegion(json(t.region))).toEqual(t.region); });
  it('ripara una pagina strappata del libro tenendo i totali', () => { for (let k = 0; k < 4; k++) t.do(ANNA, { t: 'gift', from: 'city-a1', to: 'city-b1', amount: 10 }); const r = json(t.region); r.cities['city-b1'].book.entries.splice(1, 1); const q = P.cleanRegion(r); expect(q.cities['city-b1'].book).toMatchObject({ n: 4, sum: 40 }); expect(P.ledgerBalance(q)).toBe(0); expect(P.entriesOf(q, 'city-b1')).toHaveLength(1); });
});

describe('i contratti', () => {
  let t, id; const sign = (op = SELL) => { t.do(ANNA, op); id = t.region.contracts.at(-1).id; t.do(BRUNO, { t: 'accept', contract: id }); }; const contract = () => t.region.contracts.find(c => c.id === id);
  beforeEach(() => { t = bay(); });
  it('chiedono confine, collegamento da due parti, avanzo e bisogno veri', () => {
    expect(t.no(ANNA, { ...SELL, to: 'city-c1' })).toBe('not_near'); expect(t.no(ANNA, { ...SELL, amount: 301, price: 900 })).toBe('no_surplus'); expect(t.no(ANNA, { ...SELL, amount: 250, price: 900 })).toBe('no_need');
    expect(t.no(ANNA, { ...SELL, price: 651 })).toBe('bad_price'); expect(t.no(ANNA, { ...SELL, amount: 5 })).toBe('bad_amount'); expect(t.no(ANNA, { ...SELL, months: 500 })).toBe('bad_months');
    t.snap(BRUNO, 'city-b1', { links: all(false) }); expect(t.no(ANNA, SELL)).toBe('no_link'); expect(P.linkState(t.region, 'city-a1', 'city-b1', 'power')).toEqual({ a: true, b: false, ok: false });
  });
  it('contano ciò che è già promesso e si ricontrollano alla firma', () => {
    sign(); expect(P.spareOf(t.region, 'city-a1', 'power')).toBe(200); expect(P.needOf(t.region, 'city-b1', 'power')).toBe(140); expect(t.no(BRUNO, { ...SELL, from: 'city-b1', to: 'city-a1' })).toBe('have_deal');
    t.do(ANNA, { ...SELL, kind: 'water' }); t.snap(ANNA, 'city-a1', { water: { supply: 210, demand: 200 } }); expect(t.no(BRUNO, { t: 'accept', contract: t.region.contracts.at(-1).id })).toBe('no_surplus');
  });
  it('fra due città dello stesso sindaco partono subito', () => { t.do(ANNA, { ...SELL, to: 'city-a2' }); expect(t.region.contracts[0].status).toBe('active'); expect(t.kinds).toEqual(['contract_started']); });
  it('durano finché tutte e due le città li hanno finiti, ognuna nei suoi mesi', () => {
    sign(); t.snap(ANNA, 'city-a1', { year: 2003 }); expect(contract().done).toEqual({ 'city-a1': 12, 'city-b1': 0 }); expect(P.cancelFee(contract(), 'city-a1')).toBe(0); expect(P.cancelFee(contract(), 'city-b1')).toBe(80);
    t.snap(BRUNO, 'city-b1', { year: 2000, month: 11 }); expect(contract()).toBeDefined(); t.snap(BRUNO, 'city-b1', { year: 2001 }); expect(contract()).toBeUndefined(); expect(t.events.at(-1)).toMatchObject({ kind: 'contract_ended', reason: 'term' });
  });
  it('non contano due volte i mesi rigiocati da un salvataggio vecchio', () => { sign(); for (const month of [5, 1, 3, 5]) t.snap(BRUNO, 'city-b1', { month }); expect(contract().done['city-b1']).toBe(5); t.snap(BRUNO, 'city-b1', { year: 1990 }); expect(contract().done['city-b1']).toBe(5); });
  it('cadono dopo tre mesi senza consegna, con la penale a chi aspettava', () => {
    sign(); const late = month => t.snap(ANNA, 'city-a1', { month, failing: [id] }); late(1); expect(t.kinds).toEqual(['contract_failing']); expect(P.delivery(t.region, contract())).toEqual({ ok: false, fault: 'city-a1' }); late(2); late(2); expect(contract()).toBeDefined();
    late(3); expect(contract()).toBeUndefined(); expect(t.sums()).toMatchObject({ 'city-a1': -300, 'city-b1': 300 });
  });
  it('perdonano chi torna a consegnare', () => { sign(); for (const [month, failing] of [[1, [id]], [2, [id]], [3, []], [4, [id]], [5, [id]]]) t.snap(ANNA, 'city-a1', { month, failing }); expect(contract().broken['city-a1']).toBe(2); expect(t.sums()['city-a1']).toBe(0); });
  it('danno la colpa del filo tagliato a chi lo ha tagliato', () => { sign(); for (let month = 1; month < 4; month++) { t.snap(ANNA, 'city-a1', { month }); if (contract()) t.snap(BRUNO, 'city-b1', { month, links: all(false) }); } expect(contract()).toBeUndefined(); expect(t.sums()).toMatchObject({ 'city-a1': 60, 'city-b1': -60 }); });
  it('si disdicono pagando l\'altro, e chi se ne va li chiude con un avviso', () => {
    sign(); t.do(ANNA, { t: 'cancel', contract: id }); expect(t.sums()).toMatchObject({ 'city-a1': -80, 'city-b1': 80 }); sign(); t.do(BRUNO, { t: 'leave', city: 'city-b1' }); expect(t.region.contracts).toEqual([]); expect(t.events[0]).toMatchObject({ kind: 'contract_ended', reason: 'left', by: 'city-b1' }); expect(P.ledgerBalance(t.region)).toBe(0);
  });
  it('dimenticano le proposte vecchie', () => { t.do(ANNA, SELL); t.now += 15 * DAY; t.do(CARLA, { t: 'say', text: 'c\'è qualcuno?' }); expect(t.region.contracts).toEqual([]); expect(t.kinds).toContain('offer_withdrawn'); });
});

describe('il libro mastro', () => {
  let t; beforeEach(() => { t = bay(); });
  it('esegue una volta sola un\'operazione ripetuta', () => { const g = { t: 'gift', from: 'city-a1', to: 'city-b1', amount: 500 }; t.do(ANNA, g, 'op-77'); const r = t.do(ANNA, g, 'op-77'); expect(r).toMatchObject({ ok: true, repeated: true, events: [] }); expect(t.sums()['city-b1']).toBe(500); t.do(BRUNO, { ...g, from: 'city-b1', to: 'city-a1' }, 'op-77'); expect(t.sums()['city-b1']).toBe(0); });
  it('riassume le righe vecchie senza perdere un fiorino', () => { for (let k = 1; k <= 150; k++) t.do(ANNA, { t: 'gift', from: 'city-a1', to: 'city-b1', amount: k }); const e = P.entriesOf(t.region, 'city-b1'); expect(e.length).toBe(P.LIMITS.ledger + 1); expect(e[0].kind).toBe('total'); expect(e.reduce((s, q) => s + q.amount, 0)).toBe(11325); expect(e.at(-1).sum).toBe(11325); });
  it('aspetta chi se ne va e riprende dal punto in cui era', () => {
    t.do(ANNA, { t: 'gift', from: 'city-a1', to: 'city-b1', amount: 70 }); t.do(BRUNO, { t: 'leave', city: 'city-b1' }); expect(t.no(CARLA, { t: 'join', x: 1, y: 0, city: { id: 'city-b1', name: 'Furba' } })).toBe('id_taken');
    t.do(BRUNO, { t: 'join', x: 2, y: 0, city: { id: 'city-b1', name: 'Ritorno' } }); expect(P.entriesOf(t.region, 'city-b1')).toHaveLength(1); expect(P.ledgerBalance(t.region)).toBe(0);
  });
  it('segna le righe lette senza buttarle', () => { t.do(ANNA, { t: 'gift', from: 'city-a1', to: 'city-b1', amount: 70 }); const r = P.readUpTo(t.region, 'city-b1', 1); expect(r.region.cities['city-b1'].book).toMatchObject({ acked: 1, n: 1 }); expect(P.entriesOf(r.region, 'city-b1')).toHaveLength(1); expect(P.readUpTo(r.region, 'city-b1', 0).region).toBe(r.region); expect(P.readUpTo(t.region, 'altra', 1).error).toBe('no_city'); });
  it('manda squadre solo durante un\'emergenza fresca', () => {
    const a = { t: 'aid', from: 'city-a1', to: 'city-b1', kind: 'fire' }; expect(t.no(ANNA, a)).toBe('no_emergency'); t.snap(BRUNO, 'city-b1', { emergency: 'fire' }); expect(t.kinds).toEqual(['emergency']); t.do(ANNA, a); expect(t.no(ANNA, a)).toBe('aid_sent');
    expect(P.entriesOf(t.region, 'city-b1')[0]).toMatchObject({ kind: 'aid', crew: 'fire', side: 'in', amount: 0 }); t.now += 31 * 60000; expect(t.no(CARLA, { ...a, from: 'city-c1' })).toBe('no_emergency');
  });
});

describe('le opere comuni', () => {
  let t; beforeEach(() => { t = bay(); t.do(ANNA, { t: 'work_start', from: 'city-a1', kind: 'fari' }); });
  it('hanno prezzi che vengono dal modello', () => { for (const w of Object.values(P.WORKS)) for (const p of w.phases) expect(p.cost).toBe(phaseCost(p)); for (const k in P.WORKS) { expect(P.workCost(k)).toBeGreaterThan(5000); expect(P.workCost(k)).toBeLessThan(20000); } });
  it('danno meno dell\'ordinanza che somiglia loro', () => { for (const w of Object.values(P.WORKS)) for (const k in w.fx) { expect(FX_KEYS).toContain(k); expect(Math.abs(w.fx[k])).toBeLessThan(Math.max(...ORDINANCES.map(o => Math.abs(o.fx?.[k] || 0)))); } });
  it('si pagano a quote, fase per fase, e mai più del dovuto', () => {
    const work = t.region.works[0].id, give = (who, from, amount) => t.do(who, { t: 'work_give', from, work, amount }); give(ANNA, 'city-a1', 2200); expect(t.kinds).toContain('work_phase'); expect(P.workPhase(t.region.works[0])).toMatchObject({ done: 1, paid: 50, cost: 5250 }); expect(P.regionFx(t.region)).toEqual({});
    give(BRUNO, 'city-b1', 50000); expect(t.sums()['city-b1']).toBe(-5200); expect(t.kinds).toContain('work_done'); expect(P.regionFx(t.region)).toEqual(P.WORKS.fari.fx); expect(t.no(CARLA, { t: 'work_give', from: 'city-c1', work, amount: 5 })).toBe('work_done'); expect(t.no(CARLA, { t: 'work_start', from: 'city-c1', kind: 'fari' })).toBe('work_there'); expect(P.ledgerBalance(t.region)).toBe(0);
  });
});

describe('messaggi', () => {
  const JUNK = [undefined, null, 0, -1, NaN, Infinity, 1e300, '', 'x', '__proto__', 'constructor', [], {}, [[]], true, { id: 'constructor' }, { t: 'offer' }, '<img src=x>', 'city-a1', 'c1', 12.5];
  let rng, t; const pick = a => a[rng.int(a.length)];
  beforeAll(() => { rng = new SimRng(11); t = bay(); });
  it('tiene solo i campi noti', () => {
    expect(P.cleanOp({ ...SELL, who: 'altri', owner: 'io' })).toEqual(SELL);
    expect(P.cleanText('a\u202eb\u0000  c<b>')).toBe('a b c<b>'); expect(P.cleanId('constructor')).toBe(null); expect(P.regionIdFor('u1', 'op-1')).toBe(P.regionIdFor('u1', 'op-1')); expect(P.cleanId(P.regionIdFor('u1', 'op-1'))).not.toBe(null);
  });
  it('rende finita ogni cifra di una fotografia', () => { const s = P.cleanSnapshot({ year: 2000, month: 3, population: NaN, power: { supply: Infinity, demand: -5 }, links: 3, failing: ['c1', 'c1', {}], crews: null, unemployment: '9', funds: 99 }); expect(s).toMatchObject({ population: 0, power: { supply: 0, demand: 0 }, failing: ['c1'], unemployment: 0 }); expect('funds' in s).toBe(false); expect(P.cleanSnapshot(s)).toEqual(s); expect(P.cleanSnapshot({ year: 'x', month: 1 })).toBe(null); });
  it('non inciampa mai nella spazzatura', () => {
    const fields = ['region', 'name', 'w', 'h', 'x', 'y', 'city', 'from', 'to', 'kind', 'dir', 'amount', 'price', 'months', 'note', 'contract', 'work', 'text']; let refused = 0;
    for (let k = 0; k < 6000; k++) {
      const op = { t: pick([...P.OPS, pick(JUNK)]) }; for (const f of fields) if (rng.chance(0.6)) op[f] = pick(JUNK); const who = rng.chance(0.7) ? ANNA : pick(JUNK), at = rng.chance(0.8) ? t.now : pick(JUNK);
      const r = P.applyOp(rng.chance(0.9) ? t.region : pick(JUNK), rng.chance(0.95) ? op : pick(JUNK), who, at, rng.chance(0.5) ? undefined : pick(JUNK)); expect(typeof r.ok).toBe('boolean'); if (!r.ok) { refused++; expect(P.ERRORS[r.error]).toBeDefined(); }
      P.applySnap(t.region, pick(JUNK), pick(JUNK), at); P.readUpTo(t.region, pick(JUNK), pick(JUNK)); P.setOwner(t.region, pick(JUNK), pick(JUNK)); P.cleanWho(pick(JUNK)); P.cleanRegion(pick(JUNK)); P.cleanEntry(pick(JUNK));
    }
    expect(refused).toBeGreaterThan(4000);
  });
  it('rilegge un disco rovinato senza cadere', () => {
    const paths = []; const walk = (o, p) => { for (const k in o) { paths.push([...p, k]); if (o[k] && typeof o[k] === 'object') walk(o[k], [...p, k]); } }; walk(t.region, []);
    for (let k = 0; k < 1500; k++) { const r = json(t.region), p = pick(paths); let o = r; for (const q of p.slice(0, -1)) o = o[q]; o[p.at(-1)] = pick(JUNK); const c = P.cleanRegion(r); if (c) { expect(P.cleanRegion(json(c))).toEqual(c); expect(typeof P.applyOp(c, { t: 'gift', from: 'city-a1', to: 'city-b1', amount: 1 }, ANNA, 5).ok).toBe('boolean'); } }
  });
});

describe('sequenze a caso', () => {
  const WHO = [ANNA, BRUNO, CARLA], NAMES = ['city-a1', 'city-a2', 'city-b1', 'city-c1', 'city-d1'];
  const finite = v => (typeof v === 'number' ? Number.isFinite(v) : v && typeof v === 'object' ? Object.values(v).every(finite) : true);
  const op = (rng, r, mine) => { const p = a => a[rng.int(a.length)], city = () => p(NAMES), from = () => (mine.length && rng.chance(0.8) ? p(mine) : city()), c = () => p(r.contracts)?.id ?? 'c999', near = f => ({ t: 'offer', from: f, to: P.neighboursOf(r, f).find(Boolean)?.id ?? city(), kind: p(P.GOODS), dir: 'sell', amount: 40, price: 100, months: 12 }), asked = () => p(r.contracts.filter(q => q.status === 'offer' && mine.includes(q.by === q.seller ? q.buyer : q.seller)))?.id ?? c(), amount = p([1, 20, 60, 100, 700, 5000, 1e9]); return p([
    { t: 'join', x: rng.int(4), y: rng.int(2), city: { id: city(), name: 'Città' } }, { t: 'leave', city: city() }, { t: 'offer', from: from(), to: city(), kind: p(P.GOODS), dir: p(['buy', 'sell']), amount: p([20, 60, 100]), price: p([0, 90, 500]), months: p([12, 24]) }, near(from()), near(from()), near(from()),
    { t: 'accept', contract: asked() }, { t: 'accept', contract: asked() }, { t: 'cancel', contract: c() }, { t: 'decline', contract: c() }, { t: 'gift', from: from(), to: city(), amount }, { t: 'gift', from: from(), to: city(), amount }, { t: 'aid', from: from(), to: city(), kind: p(P.CREWS) }, { t: 'work_start', from: from(), kind: p(Object.keys(P.WORKS)) }, { t: 'work_give', from: from(), work: p(r.works)?.id ?? 'w9', amount }, { t: 'free', city: city() }, { t: 'say', text: 'eh' }]); };
  it.each([1, 2, 3, 4, 5, 6])('conservano il denaro e toccano solo il proprio (seme %i)', seed => {
    const rng = new SimRng(seed), t = bay(), p = a => a[rng.int(a.length)]; let done = 0, active = 0;
    for (let k = 0; k < 900; k++) {
      t.now += rng.int(3600000); const before = json(t.region), who = p(WHO), mine = Object.values(before.cities).filter(c => c.owner === who.id).map(c => c.id); let r;
      if (rng.chance(0.35)) { const city = mine.length ? p(mine) : 'city-zero'; r = P.applySnap(t.region, city, snapOf({ year: 2000 + rng.int(3), month: rng.int(12), links: all(rng.chance(0.9)), emergency: p([null, 'fire']), failing: rng.chance(0.3) ? t.region.contracts.map(c => c.id) : [], power: { supply: rng.int(900), demand: rng.int(400) } }), t.now); if (!mine.includes(city)) expect(r.ok).toBe(false); }
      else r = P.applyOp(t.region, op(rng, t.region, mine), who, t.now, rng.chance(0.3) ? `op-${rng.int(200)}` : undefined);
      expect(json(t.region)).toEqual(before); // never in place
      if (!r.ok) { expect(r.region).toBe(t.region); continue; } done++; t.region = r.region; active = Math.max(active, r.region.contracts.filter(c => c.status === 'active').length);
      expect(P.ledgerBalance(r.region)).toBe(0); expect(finite(r.region)).toBe(true);
      for (const [id, c] of Object.entries(before.cities)) { if (mine.includes(id)) continue; const now = r.region.cities[id]; if (!now) { expect(before.owner).toBe(who.id); continue; } const { book, ...a } = c, { book: after, ...b } = now; expect(b).toEqual(a); if (after.n !== book.n) expect(r.events.some(e => ['gift', 'aid', 'contract_ended'].includes(e.kind))).toBe(true); if (after.sum < book.sum) throw new Error('un altro sindaco ha speso i miei soldi'); }
    }
    expect(done).toBeGreaterThan(150); expect(active).toBeGreaterThan(0); expect(P.cleanRegion(json(t.region))).toEqual(t.region);
  });
});

import { describe, it, expect, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { stops, commandOf, LINKS, todo, waitingFor, linksBetween, chartWays, lotLabel, dealView, consequences, obstacle, quote, eventNote, lineWords, ago, lasting } from '../src/ui/region/model.js';
import { ground, seedOf, skyline, tierOf } from '../src/ui/region/chart.js';
import { cleanOp, applyOp } from '../src/net/protocol.js';
import { REGISTRY, validate } from '../src/api/index.js';
import { ANNA, BRUNO, CARLA, TOWN, T0, gulf, viewOf, play } from './region-fixture.js';

const OPS = [{ t: 'offer', from: TOWN.a, to: TOWN.b, kind: 'power', dir: 'sell', amount: 40, price: 160, months: 120 }, ...['accept', 'decline', 'withdraw', 'cancel'].map(t => ({ t, contract: 'c12' })), { t: 'gift', from: TOWN.a, to: TOWN.b, amount: 5, note: '' }, { t: 'gift', from: TOWN.a, to: TOWN.b, amount: 5, note: 'ciao' }, { t: 'work_give', from: TOWN.a, work: 'w3', amount: 9 }, { t: 'aid', from: TOWN.a, to: TOWN.b, kind: 'fire' }, { t: 'work_start', from: TOWN.a, kind: 'fari' }, { t: 'say', text: 'ciao' }];
let view; beforeEach(() => { view = viewOf(); });
describe('i collegamenti', () => {
  it('dicono chi è arrivato al confine e che cosa manca', () => { const s = Object.fromEntries(linksBetween(view, TOWN.a, TOWN.b).map(l => [l.kind, l.state])); expect(s).toEqual({ road: 'both', rail: 'there', wire: 'both', pipe: 'none' }); });
  it('visti dall\'altra parte sono lo specchio', () => { expect(linksBetween(view, TOWN.b, TOWN.a).find(l => l.kind === 'rail').state).toBe('here'); });
  it('la frase dice da che lato e a chi tocca', () => { const l = linksBetween(view, TOWN.a, TOWN.c); expect(l.find(q => q.kind === 'road').text).toMatch(/Santa Lucerna.*a sud/); expect(l.find(q => q.kind === 'pipe').text).toMatch(/Manca quello di Santa Lucerna/); });
  it('fra chi non confina non ce ne sono', () => { expect(linksBetween(view, TOWN.a2, TOWN.b)).toEqual([]); });
  it('sulla carta le mezze vie restano visibili', () => { expect(chartWays(view)).toEqual([{ x: 1, y: 1, side: 'E', links: { road: 'both', rail: 'there', wire: 'both', pipe: null } }, { x: 1, y: 1, side: 'S', links: { road: 'there', rail: null, wire: null, pipe: 'here' } }]); });
});

describe('che cosa fare adesso', () => {
  it('prima chi aspetta una risposta, poi le emergenze, poi i collegamenti', () => { expect(todo(view, TOWN.a).map(t => t.kind)).toEqual(['answer', 'aid', 'link', 'work']); });
  it('dove passa già una strada la ferrovia non è un compito', () => { const v = viewOf(BRUNO); expect(todo(v, TOWN.b).some(t => ['link', 'wait'].includes(t.kind))).toBe(false); });
  it('dice una volta sola che cosa costruire', () => { const t = todo(view, TOWN.a).find(q => q.kind === 'link'); expect(t.sub).toBe('Costruisci una strada fino al bordo a sud: il suo tratto c’è già.'); });
  it('un’emergenza vecchia non chiama più nessuno', () => { const c = view.cities[TOWN.c]; expect(todo(view, TOWN.a, [], c.snapAt + 1000).some(t => t.kind === 'aid')).toBe(true); expect(todo(view, TOWN.a, [], c.snapAt + 31 * 60000).some(t => t.kind === 'aid')).toBe(false); });
  it('conta solo le proposte che aspettano me', () => { expect(waitingFor(view)).toBe(1); expect(waitingFor(viewOf(BRUNO))).toBe(0); expect(waitingFor(null)).toBe(0); });
  it('chi ha già fatto la sua parte legge che tocca all\'altro', () => { expect(todo(viewOf(CARLA), TOWN.c).map(t => t.text)).toContain('Pietrachiara ti aspetta al confine a nord'); });
  it('senza città nel golfo non c\'è niente', () => { expect(todo(view, 'c1-altra9')).toEqual([]); });
});

describe('i contratti in parole', () => {
  let offer; beforeEach(() => { offer = view.contracts[0]; });
  it('chi cede e chi paga', () => { expect(dealView(view, offer, TOWN.a)).toMatchObject({ sell: true, title: 'Vendi energia a Montesale' }); expect(dealView(viewOf(BRUNO), offer, TOWN.b).title).toBe('Compri energia da Pietrachiara'); });
  it('le conseguenze hanno somma, durata e penale', () => { const [a, z] = consequences(offer, TOWN.a); expect(a).toMatch(/80 MW.*300.*10 anni/); expect(z).toMatch(/3 mesi.*225/); });
  it('dice perché non può partire', () => { expect(obstacle(view, offer, TOWN.a)).toBe(null); expect(obstacle(view, { ...offer, amount: 4000 }, TOWN.a)).toMatch(/250 MW/); expect(obstacle(view, { ...offer, kind: 'water' }, TOWN.a)).toMatch(/da tutte e due le parti/); });
  it('ciò che propone il modulo, il regolamento lo accetta', () => { const q = quote(view, TOWN.a, TOWN.b, 'power', 'sell'); expect(q.ok).toBe(true); for (const amount of [q.min, q.amount, q.max]) for (const unit of [q.unit, q.top]) { const op = { t: 'offer', from: TOWN.a, to: TOWN.b, kind: 'power', dir: 'sell', amount, price: Math.min(Math.floor(amount * q.top), Math.round(amount * unit)), months: q.months }; expect(cleanOp(op)).toBeTruthy(); expect(applyOp(gulf(), op, ANNA, T0 + 1e6).error).toBe(null); } });
  it('dove non si può, spiega', () => { expect(quote(view, TOWN.a, TOWN.b, 'water', 'buy').error).toMatch(/tubatura/); });
});

describe('gli avvisi', () => {
  const kinds = (steps, who, me) => { let r = gulf(), out = []; for (const [w, op] of steps) { const a = applyOp(r, typeof op === 'function' ? op(r) : op, w, T0 + 1e6); expect(a.error).toBe(null); r = a.region; const v = viewOf(who, r); out.push(...a.events.map(e => eventNote(v, e, me)?.slot ?? null)); } return out; };
  it('la risposta arriva a chi ha proposto, non a chi ha risposto', () => { const yes = [[ANNA, r => ({ t: 'accept', contract: r.contracts[0].id })]]; expect(kinds(yes, BRUNO, TOWN.b)).toEqual(['gulf-offer']); expect(kinds(yes, ANNA, TOWN.a)).toEqual([null]); });
  it('i fatti degli altri non disturbano', () => { expect(kinds([[BRUNO, { t: 'gift', from: TOWN.b, to: TOWN.c, amount: 5, note: '' }]], ANNA, TOWN.a)).toEqual([null]); });
  it('un\'emergenza altrui offre un aiuto', () => { expect(eventNote(view, { kind: 'emergency', city: TOWN.c }, TOWN.a)).toMatchObject({ action: 'Aiuta', go: { lot: TOWN.c } }); });
  it('un evento sconosciuto tace', () => { expect(eventNote(view, { kind: 'boh' }, TOWN.a)).toBe(null); });
});

describe('le parole', () => {
  it('ogni stato della linea ha una frase', () => { for (const l of LINKS) expect(lineWords(l).text.length, l).toBeGreaterThan(5); });
  it('un lotto si capisce senza vederlo', () => { expect(lotLabel(view, 2, 1, [TOWN.b], TOWN.a)).toBe('Montesale, governata da Bruno, 38.400 abitanti, anno 1991, in linea adesso, riga 2, colonna 3'); expect(lotLabel(view, 0, 2)).toBe('Lotto libero, riga 3, colonna 1'); });
  it('i tempi', () => { expect([ago(0), ago(1e9, 1e9 + 5e3), ago(1e9, 1e9 + 9e5), ago(1e9, 1e9 + 36e5), ago(1e9, 1e9 + 864e5)]).toEqual(['mai', 'adesso', '15 minuti fa', 'un’ora fa', 'ieri']); expect([1, 12, 18, 120].map(lasting)).toEqual(['un mese', 'un anno', '1 anno e 6 mesi', '10 anni']); });
});

describe('la carta disegnata', () => {
  it('è sempre la stessa per lo stesso golfo, con terra al centro di ogni lotto', () => { for (const id of ['g1-uno1', 'g1-due2', 'g1-tre3']) for (const [w, h] of [[2, 2], [6, 6], [3, 5]]) { const f = ground(w, h, seedOf(id)), g = ground(w, h, seedOf(id)); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { expect(f(x + 0.5, y + 0.5)).toBeGreaterThan(0); expect(g(x + 0.1, y + 0.9)).toBe(f(x + 0.1, y + 0.9)); } } });
  it('ogni golfo ha del mare', () => { for (const id of ['g1-uno1', 'g1-due2', 'g1-tre3', 'g1-qua4']) { const f = ground(4, 3, seedOf(id)); let sea = 0; for (let y = 0; y < 3; y += 0.1) for (let x = 0; x < 4; x += 0.1) sea += f(x, y) <= 0; expect(sea).toBeGreaterThan(60); expect(sea).toBeLessThan(600); } });
  it('i paesi crescono con gli abitanti', () => { expect([0, 100, 2000, 9000, 40000, 90000].map(tierOf)).toEqual([0, 1, 2, 3, 4, 5]); expect(skyline({ id: 'x', population: 0 })).toEqual([]); expect(skyline({ id: 'x', population: 50000, year: 1990 }).length).toBeGreaterThan(skyline({ id: 'x', population: 300 }).length); });
});

describe('le somme da mandare', () => {
  it('il cursore si ferma proprio sulla somma che manca e sul massimo', () => { expect(stops(7400, 2150)).toContain(2150); expect(stops(7450, 100).at(-1)).toBe(7450); expect(stops(5250, 5250).at(-1)).toBe(5250); });
  it('sono in ordine, senza ripetizioni e mai oltre la cassa', () => { for (const [max, at] of [[1, 1000], [37, 1000], [999, 1000], [50000, 1000]]) { const s = stops(max, at); expect(s).toEqual([...new Set(s)].sort((a, b) => a - b)); expect(s[0]).toBeGreaterThan(0); expect(s.at(-1)).toBe(max); } });
});

describe('il resto', () => {
  it('ogni operazione della finestra è un comando che la città capisce', () => {
    for (const op of OPS) { const c = commandOf(op), S = REGISTRY[c.name].input(); expect(validate(S, c.input).errors, op.t).toEqual([]); expect(cleanOp(op), op.t).toBeTruthy(); } expect(commandOf({ t: 'join' })).toBe(null);
  });
  it('il lavoratore di servizio non tocca il golfo', () => { const t = readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8'), re = new RegExp(/\|\| \/(.*?region.*?)\/\.test\(u\.pathname\)/.exec(t)[1]); for (const p of ['/region/me', '/region.json', '/sotto/region/g1/visit/c1']) expect(re.test(p)).toBe(true); expect(re.test('/assets/region-abc.js')).toBe(false); });
  it('la copia senza server dice di no', () => { expect(JSON.parse(readFileSync(new URL('../public/region.json', import.meta.url), 'utf8'))).toEqual({ region: false }); });
  it('la finestra non scrive mai HTML', () => { for (const f of ['index', 'sheet', 'chart', 'model']) expect(readFileSync(new URL(`../src/ui/region/${f}.js`, import.meta.url), 'utf8')).not.toMatch(/innerHTML|insertAdjacentHTML|outerHTML/); });
  it('la regione di prova sta alle regole', () => { expect(play(gulf(), []).lots).toHaveLength(9); });
});

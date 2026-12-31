// The page and its server: the address, the states of the title, what a gesture becomes, the words of the calendar, the map of a land that is not a square.
import { paceOf } from '../src/ui/clock.js';
import { App } from '../src/ui/app.js';
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { Game } from '../src/core/game.js';
import { Server, readHash } from '../src/ui/server.js';
import { toApi } from '../src/ui/command.js';
import { spell, split, daysOf, aloneText, pauseNote, backLines, about } from '../src/ui/clock.js';
import { tileToMap, mapToTile } from '../src/ui/mapdraw.js';
import { RemoteSim } from '../src/ui/remote-sim.js';
import { inOrder, cardLine, doorWords, citiesDoor } from '../src/ui/title.js';
import { placeFacts, todayFacts, quotesOf, personFacts } from '../src/api/facts.js';
import { buildDemoCity } from '../src/core/scenarios.js';
import { PROTOCOL_VERSION } from '../src/net/protocol.js';
import { CITY_PROTOCOL } from '../src/net/city-protocol.js';

describe('indirizzo', () => {
  it('riconosce codici e inviti', () => { expect(readHash('#entra=AbC-123_x')).toEqual({ once: 'AbC-123_x' }); expect(readHash('#invito=citta1.codice9')).toEqual({ invite: { id: 'citta1', code: 'codice9' } }); expect(readHash('#golfo=abcd')).toEqual({ gulf: 'abcd' }); });
  it('non accetta altro', () => { for (const t of ['', null, '#', '#entra=', '#entra=<b>ciao</b>', '#invito=senzapunto', '#invito=.solo', '#invito=solo.', '#altro=abcdef', '#entra=' + 'x'.repeat(200)]) expect(readHash(t), String(t)).toBeNull(); });
  describe('la porta, per chi non è ancora dentro', () => {
    let used, fresh; beforeEach(async () => { const say = ok => async url => new Response(JSON.stringify(String(url).includes('enter') ? (ok ? { you: { id: 'a', name: 'Anna' } } : { error: 'code', message: 'Codice non valido' }) : {}), { status: ok ? 200 : String(url).includes('enter') ? 403 : 401, headers: { 'content-type': 'application/json' } }); used = new Server({ base: 'http://x.test/', fetch: say(false) }); fresh = new Server({ base: 'http://x.test/', fetch: say(true) }); await used.start('codice-usato'); await fresh.start('codice-nuovo'); });
    it('dice che un codice vale una volta sola quando non apre più', () => { expect(used.stale).toBe(true); expect(doorWords(used).join(' ')).toMatch(/una volta sola/); });
    it('con un codice buono non dice niente di più', () => { expect(fresh.stale).toBe(false); expect(doorWords(fresh)).toHaveLength(1); });
    it('dice che un invito aspetta', () => { expect(doorWords({ invited: true })[0]).toMatch(/invito/); });
  });
});

describe('stati del server', () => {
  const answer = (status, body, type = 'basic') => ({ ok: status >= 200 && status < 300, status, type, json: async () => { if (body === undefined) throw new Error('non è json'); return body; }, text: async () => 'testo' }), me = more => ({ v: PROTOCOL_VERSION, city: CITY_PROTOCOL, auth: 'local', you: { id: 'm1', name: 'Anna' }, ...more });
  let routes, asked, s; beforeEach(() => { asked = []; routes = { 'region/me': answer(200, me()), 'region/cities': answer(200, { cities: [{ id: 'c1' }], places: [{ id: 'p1' }] }) }; s = new Server({ base: 'http://localhost:1/gioco/', fetch: async (u, o) => { const p = u.replace('http://localhost:1/gioco/', ''); asked.push([p, o.method, o.body]); const r = routes[p]; if (!r) throw new TypeError('rete'); return r; } }); });
  it('chi è già noto trova le sue città', async () => { expect(await s.start()).toBe('ready'); expect(s.card('c1')).toBeTruthy(); expect(s.card('p1')).toBeTruthy(); expect(s.card('x')).toBeNull(); expect(s.line).toBe('ws://localhost:1/gioco/region/ws'); });
  it('il codice dell’indirizzo è mandato una volta sola, prima di tutto', async () => { routes['region/enter'] = answer(200, { you: { id: 'm1', name: 'Anna' } }); await s.start('abcd'); expect(asked[0]).toEqual(['region/enter', 'POST', '{"once":"abcd"}']); expect(asked.filter(a => a[0] === 'region/enter')).toHaveLength(1); });
  it.each([['enter', () => answer(200, me({ you: null }))], ['expired', () => answer(401, {})], ['expired', () => answer(0, undefined, 'opaqueredirect')], ['outdated', () => answer(200, me({ v: -1 }))], ['outdated', () => answer(200, me({ city: -1 }))], ['none', () => answer(200, undefined)], ['none', () => answer(404, undefined)], ['away', () => answer(502, undefined)], ['away', () => null]])('dice %s', async (state, r) => { routes['region/me'] = r(); expect(await s.start()).toBe(state); });
  it('una chiamata non fallisce mai con un’eccezione', async () => { expect(await s.call('region/altro')).toMatchObject({ ok: false, error: { code: 'away' } }); });
  it('l’errore del server arriva con le sue parole', async () => { routes['region/city'] = answer(409, { error: { code: 'full', text: 'Troppe città' } }); expect(await s.found({})).toMatchObject({ ok: false, error: { text: 'Troppe città' } }); });
  it('controlla perché una linea non si apre', async () => { expect(await s.check('c1')).toBeNull(); expect(await s.check('p1')).toBeNull(); expect(await s.check('x')).toBe('gone'); routes['region/me'] = answer(200, me({ you: null })); expect(await s.check('c1')).toBe('expired'); });
});

describe('gesti e comandi', () => {
  const stroke = n => Array.from({ length: n }, (_, k) => ({ x: k, y: 2 }));
  it('un rettangolo resta un comando', () => { expect(toApi({ tool: 'z_rl', x0: 1, y0: 2, x1: 3, y1: 4, cost: 9 })).toEqual([{ name: 'build', input: { tool: 'z_rl', x0: 1, y0: 2, x1: 3, y1: 4 } }]); });
  it('le squadre e le macerie hanno il loro', () => { expect(toApi({ tool: 'dispatch_fire', x0: 5, y0: 6 })).toEqual([{ name: 'dispatch', input: { unit: 'fire', x: 5, y: 6 } }]); expect(toApi({ tool: 'rubble' }, { x0: 16, y0: 32 })).toEqual([{ name: 'build', input: { tool: 'rubble', x0: 16, y0: 32 } }]); });
  it('una pennellata lunga si divide senza perdere caselle', () => { for (const n of [1, 400, 401, 9000]) { const jobs = toApi({ tool: 'raise', points: stroke(n) }).flatMap(c => c.input.jobs || [c.input]); expect(jobs.every(j => j.points.length <= 400)).toBe(true); expect(jobs.flatMap(j => j.points)).toEqual(stroke(n).map(p => [p.x, p.y])); } });
});

describe('calendario', () => {
  const quiet = { speed: 0, running: 0, pauses: [] }, ada = { id: 'a', name: 'Ada' }, bea = { id: 'b', name: 'Bea' }, app = { lastSpeed: 2 };
  it('dice i giorni come le persone', () => { expect([1, 45, 30, 90, 360, 720].map(spell)).toEqual(['1 giorno', '45 giorni', '1 mese', '3 mesi', '1 anno', '2 anni']); });
  it('numero e unità tornano gli stessi giorni', () => { for (const d of [1, 29, 30, 45, 360, 390, 720, 72000]) expect(daysOf(...split(d))).toBe(d); });
  it('rifiuta durate senza senso', () => { for (const [n, u] of [[0, 'giorni'], [-1, 'mesi'], ['', 'anni'], ['x', 'anni'], [201, 'anni'], [1.001, 'giorni'], [2, 'secoli']]) expect(daysOf(n, u), `${n} ${u}`).toBeNull(); });
  it('spiega in una riga che cosa succede senza nessuno', () => { expect(aloneText({ mode: 'pausa' })).toMatch(/in pausa/); expect(aloneText({ mode: 'termine', days: 720, speed: 1, brake: true })).toMatch(/2 anni.*lenta.*si ferma/); expect(aloneText({ mode: 'sempre', speed: 3, brake: false })).toMatch(/finché non la fermi, a velocità veloce\.$/); });
  it('dice chi ha messo in pausa, e solo il sindaco può riprendere per gli altri', () => {
    expect(pauseNote({ ...quiet, running: 1, pauses: [] }, ada, app)).toBeNull(); expect(pauseNote({ ...quiet, speed: 1, pauses: [ada] }, ada, app)).toBeNull(); expect(pauseNote({ ...quiet, speed: 1, pauses: [bea] }, ada, app)).toEqual({ text: 'In pausa: Bea', act: null });
    expect(pauseNote({ ...quiet, speed: 1, pauses: [bea, { id: 'c', name: 'Cino' }] }, { ...ada, mayor: true }, app)).toMatchObject({ text: 'In pausa: Bea e altri 1', act: ['Riprendi', expect.any(Function)] }); expect(pauseNote(quiet, ada, app).text).toMatch(/sindaco/); expect(pauseNote(quiet, { ...ada, mayor: true }, app)).toBeNull();
  });
  it('dice in cifre tonde un tempo lungo', () => { expect([12215, 400, 45, 12, 360].map(about)).toEqual(['33 anni e 11 mesi', '1 anno e 1 mese', '1 mese', '12 giorni', '1 anno']); });
  it('riassume il ritorno', () => { expect(backLines({ days: 720, population: -1200, funds: 0 })).toEqual([['Tempo passato', '2 anni'], ['Abitanti', '−1.200', 'bad']]); expect(backLines({ days: 0 })).toEqual([['Tempo passato', 'nessun giorno']]); });
});

describe('mappa di una terra che non è quadrata', () => {
  const w = { x0: 16, y0: 32, x1: 144, y1: 128, w: 128, h: 96 };
  it('andata e ritorno danno la stessa casella', () => { for (const [x, y] of [[16, 32], [143.5, 127.5], [80, 80]]) { const { u, v } = tileToMap(w, x, y), t = mapToTile(w, u, v); expect(t.x).toBeCloseTo(x); expect(t.y).toBeCloseTo(y); } });
  it('un tocco sul bordo vuoto resta dentro la terra', () => { expect(mapToTile(w, 0.5, 0)).toEqual({ x: 80, y: 32 }); expect(mapToTile(w, 1, 1)).toEqual({ x: 144, y: 128 }); });
});

describe('titolo', () => {
  it('chi non ha città trova lo stesso quelle aperte e la strada per un file', () => { expect(citiesDoor(0, 0)).toMatch(/file/); expect(citiesDoor(0, 3)).toBe('Città da visitare (3)'); expect(citiesDoor(1, 3)).toBe('Le tue città'); expect(citiesDoor(4, 0)).toBe('Le tue città (4)'); });
  it('mette prima la città giocata per ultima, in fondo quelle guaste', () => { expect(inOrder([{ id: 1, saved: 5 }, { id: 2, saved: 9, quarantine: true }, { id: 3, saved: 8 }]).map(c => c.id)).toEqual([3, 1, 2]); });
  it('descrive una città in una riga', () => { expect(cardLine({ month: 3, year: 1998, population: 1 })).toBe('Marzo 1998, 1 abitante'); });
});

describe('risposte del server alle schede', () => {
  let g, facts; beforeAll(() => { g = Game.create({ seed: 42, size: 'small', year: 2036, name: 'Prova', mayor: 'Anna', sandbox: true }); buildDemoCity(g); g.runDays(65); facts = [...g.world.buildings.values()].filter((_, k) => k % 9 === 0).map(b => placeFacts(g, b.x, b.y)); }, 120000);
  const plain = v => JSON.parse(JSON.stringify(v));
  it('una casella porta scheda, descrizione e ragioni', () => { for (const f of facts) { expect(f.query && f.describe && f.why).toBeTruthy(); expect(plain(f.why)).toEqual(f.why); } expect(placeFacts(g, -1, 0)).toBeNull(); });
  it('oggi e preventivi passano dalla linea senza perdere nulla', () => { const t = todayFacts(g), q = quotesOf(g); expect(plain(t.report)).toEqual(t.report); expect(plain(q)).toEqual(q); expect(t.sample.length).toBeGreaterThan(0); });
  it('una persona porta tutta la giornata, un punto ogni quarto d’ora', () => { const p = personFacts(g, todayFacts(g).sample[0].id); expect(p.way).toHaveLength(96); expect(p.way.every(q => Number.isFinite(q.x) && Number.isFinite(q.y))).toBe(true); expect(personFacts(g, 'nessuno')?.way).toBeUndefined(); });
});

describe('domande al server, lette come se fossero qui', () => {
  let g, sim, waiting, events; beforeEach(() => { waiting = []; events = []; g = { online: true, state: { totalDays: 3 }, world: { buildings: new Map() }, emit: (k, p) => events.push([k, p]), ask: (q, more) => new Promise(r => waiting.push({ q, more, give: data => { r({ ok: true, data }); return new Promise(n => setTimeout(n, 0)); }, fail: () => { r({ ok: false }); return new Promise(n => setTimeout(n, 0)); } })) }; sim = new RemoteSim(g); });
  it('prima nulla, poi la risposta e un solo avviso', async () => { expect(sim.council()).toBeNull(); sim.council(); expect(waiting).toHaveLength(1); expect(sim.knows('council')).toBe(false); await waiting[0].give({ a: 1 }); expect(events).toEqual([['answer', { key: 'council' }]]); expect(sim.council()).toEqual({ a: 1 }); });
  it('una risposta vuota è pur sempre una risposta', async () => { sim.today(); await waiting[0].give(null); expect(sim.knows('today')).toBe(true); expect(sim.today()).toBeNull(); expect(events).toEqual([['answer', { key: 'today' }]]); });
  it('chiede di nuovo solo quando qualcosa è cambiato, e intanto mostra la risposta di prima', async () => { sim.council(); await waiting[0].give({ a: 1 }); sim.council(); expect(waiting).toHaveLength(1); sim.expire(); expect(sim.council()).toEqual({ a: 1 }); expect(waiting).toHaveLength(2); });
  it('senza linea non chiede', () => { g.online = false; expect(sim.council()).toBeNull(); expect(waiting).toHaveLength(0); });
  it('dice da quali domande dipende una scheda', () => { expect([...sim.track(() => { sim.council(); sim.place(4, 5); })]).toEqual(['council', 'place:4,5']); });
  it('dopo un cambio di mondo una risposta in ritardo non conta', async () => { sim.place(4, 5); sim.forget(); await waiting[0].give({ query: {} }); expect(events).toHaveLength(0); expect(sim.knows('place:4,5')).toBe(false); });
  it('chi è in visita chiede solo la casella', async () => { g.visitor = true; sim.place(4, 5); expect(waiting[0]).toMatchObject({ q: 'tile', more: { x: 4, y: 5 } }); await waiting[0].give({ title: 'x' }); expect(sim.place(4, 5)).toEqual({ query: { title: 'x' } }); });
});

describe('un lavoro di un altro settore', () => {
  let app, asked, toasts; const error = { code: 'not_yours', message: 'Le strade le traccia Trasporti. Vuoi proporla?', may_propose: true };
  beforeEach(async () => { // between the question and the button the land is drawn wider: the same tile has another place
    const { App } = await import('../src/ui/app.js'); asked = []; toasts = []; const game = { world: { ox: 10, oy: 20 }, do: async (...a) => { asked.push(a); return { ok: true, pending: true }; } };
    app = { game, ready: () => true, audio: { play() {} }, toast: t => toasts.push(t) }; App.prototype.theirs.call(app, error, [{ name: 'build', input: { tool: 'road', x0: 13, y0: 24, x1: 15, y1: 24 } }]); game.world = { ox: 110, oy: 20 }; await toasts[0].onAction();
  });
  it('la domanda ha il suo bottone, e la proposta parte per le stesse caselle', () => { expect(toasts[0]).toMatchObject({ text: error.message, action: 'Proponi' }); expect(asked).toEqual([['build', { tool: 'road', x0: 113, y0: 24, x1: 115, y1: 24 }, undefined, { propose: true }]]); expect(toasts[1].text).toMatch(/partita/); });
});

describe('le finestre del mese', () => {
  let state, told, drawn, turn; const say = (day, ...what) => { state.day = day; for (const e of ['state', ...what]) told[e]?.forEach(f => f({ keys: [] })); };
  beforeEach(async () => {
    const { App } = await import('../src/ui/app.js'); state = { day: 29, totalDays: 59 }; told = {}; drawn = []; const game = { state, on: (e, f) => { (told[e] ||= []).push(f); return () => {}; } };
    App.prototype.follow.call({ off: [], edited() {}, windows: { refresh: when => drawn.push(when) } }, game); turn = () => drawn.splice(0).join(' ');
  });
  it('si ridisegnano finché i conti del mese non sono arrivati, poi basta', () => { say(30); expect(turn()).toBe(''); say(1, 'month'); expect(turn()).toBe('month'); say(1); expect(turn()).toBe('month'); say(2); expect(turn()).toBe('month'); say(3); say(4); expect(turn()).toBe(''); });
  it('anche se il primo messaggio dopo arriva giorni più tardi', () => { say(1, 'month'); turn(); say(7); expect(turn()).toBe('month'); say(8); expect(turn()).toBe(''); });
  it('e a capodanno quelle dell’anno', () => { say(1, 'month', 'year'); expect(turn()).toBe('month year'); say(2); expect(turn()).toBe('month year'); say(3); expect(turn()).toBe(''); });
});

describe('quanto corre il calendario', () => {
  let page; beforeEach(() => { page = Object.create(App.prototype); page.game = { online: true, people: { clock: { speed: 0, running: 1 } }, state: { speed: 0 } }; });
  it('la pagina legge quella velocità, e zero quando la linea è caduta', () => { expect(page.speed).toBe(1); page.game.online = false; expect(page.speed).toBe(0); });
  it('una città che va avanti da sola corre anche se il sindaco l’aveva lasciata ferma', () => { expect(paceOf({ speed: 0, running: 1 }, 0)).toBe(1); expect(paceOf({ speed: 2, running: 2 }, 2)).toBe(2); expect(paceOf({ speed: 2, running: 0 }, 2)).toBe(0); expect(paceOf({}, 3)).toBe(3); expect(paceOf(null, undefined)).toBe(0); });
});

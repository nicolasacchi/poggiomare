// The gulf inside the server: real towns, real workers, a real disk. docs/COMUNE.md 2.12, 2.14 and acceptance test 17.
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, readFileSync, writeFileSync, readdirSync, mkdirSync, existsSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startRegionServer } from '../server/app.mjs';
import { ledgerBalance, cleanRegion } from '../src/net/protocol.js';
import { Mayor, as, town, wait, until, SECRET, ORIGIN } from './gulf-fixture.js';

vi.setConfig({ testTimeout: 60000, hookTimeout: 120000 });
let root, turn = 0; const START = 50000, folder = () => { const d = join(root, `dati-${++turn}`); mkdirSync(d); return d; };
beforeAll(() => { root = mkdtempSync(join(tmpdir(), 'pg-golfo-')); mkdirSync(join(root, 'dist')); writeFileSync(join(root, 'dist', 'index.html'), 'prova'); }); afterAll(() => rmSync(root, { recursive: true, force: true }));
const server = (dir, more = {}) => startRegionServer({ mode: 'proxy', secret: SECRET, origins: [ORIGIN], port: 0, dir, dist: join(root, 'dist'), ...more });
const onDisk = (dir, id) => JSON.parse(readFileSync(join(dir, 'gulfs', `${id}.json`), 'utf8')).data.region;
/** The save that is the city now, opened. */
const saved = (dir, id) => { const m = JSON.parse(readFileSync(join(dir, 'cities', id, 'meta.json'), 'utf8')).data; return JSON.parse(gunzipSync(readFileSync(join(dir, 'cities', id, `v-${m.current}.json.gz`)))); };
const funds = async l => { for (;;) { const r = await l.do('finances'); if (r.error?.code !== 'busy') return r.data.funds; await wait(r.error.wait || 1000); } }, /* who asks every few milliseconds is told to wait: that is not an answer */ bookOf = (r, id) => (r.cities[id] || r.past.find(p => p.id === id)).book;

/** Anna and Bruno, side by side; Carla has an invitation and no lot yet. Pages are hidden, so that the calendars stand still and the only money that moves is the gulf's. */
async function world(dir, more) {
  const s = await server(dir, more), [anna, bruno, carla, dora] = ['anna', 'bruno', 'carla', 'dora'].map(n => new Mayor(s.port, as(n))), w = { s, dir, anna, bruno, carla, dora };
  w.a = (await anna.bring(town({ name: 'Alba', seed: 1, funds: START }))).id; w.b = (await bruno.bring(town({ name: 'Borea', seed: 2, funds: START }))).id; w.c = (await carla.bring(town({ name: 'Cala', seed: 3, funds: START }))).id;
  w.g = (await anna.do('gulf', { name: 'Golfo di prova', w: 3, h: 2, op: 'prova-0001' })).id; for (const p of [bruno, carla]) await p.do('gulf/accept', { code: (await anna.do(`gulf/${w.g}/invite`, {})).code });
  await anna.do(`gulf/${w.g}/join`, { city: w.a, x: 0, y: 0 }); await bruno.do(`gulf/${w.g}/join`, { city: w.b, x: 1, y: 0 }); return w;
}
const lineOf = async (who, city) => { const l = await who.open(city); l.hidden = true; l.send({ t: 'away' }); return l; };

describe('chi entra, chi esce', () => {
  let w, again, foreign, twice, unseen, wrong, late, moved, home; const s = () => w.s;
  beforeAll(async () => {
    w = await world(folder()); again = await w.anna.do('gulf', { name: 'Golfo di prova', w: 3, h: 2, op: 'prova-0001' }); foreign = await w.dora.ask(`gulf/${w.g}/join`, { city: w.c, x: 2, y: 0 }); unseen = await w.dora.ask(`gulf/${w.g}`);
    const { code } = await w.anna.do(`gulf/${w.g}/invite`, {}); await w.dora.do('gulf/accept', { code }); twice = await new Mayor(s().port, as('elio')).ask('gulf/accept', { code });
    wrong = await Promise.all([w.dora.ask(`gulf/${w.g}/join`, { city: w.c, x: 2, y: 0 }), w.carla.ask(`gulf/${w.g}/join`, { city: w.c, x: 0, y: 0 }), w.carla.ask(`gulf/${w.g}/close`, { sure: true }), w.bruno.ask(`gulf/${w.g}/leave`, { city: w.a }), w.anna.ask(`gulf/${w.g}/close`, {}), w.anna.ask(`gulf/${w.g}/free`, { city: w.b })]);
    home = s().cities.pool.where.get(w.a).k; const other = await w.carla.do('gulf', { name: 'Altrove', w: 2, h: 2, op: 'prova-0002' }); await w.carla.do(`gulf/${w.g}/join`, { city: w.c, x: 2, y: 0 }); moved = [w.a, w.b, w.c].map(id => s().cities.pool.where.get(id).k); late = await w.carla.ask(`gulf/${other.id}/join`, { city: w.c, x: 0, y: 0 });
  }); afterAll(() => s().close());
  it('chiedere due volte lo stesso golfo ne fa uno', () => expect(again.id).toBe(w.g));
  it('senza invito il golfo non c’è, e l’invito vale per una persona', () => { expect([foreign.status, unseen.status, twice.status]).toEqual([404, 404, 404]); });
  it('ognuno decide solo della sua città; chiudere e liberare spettano a chi l’ha aperto', () => expect(wrong.map(r => r.error.code)).toEqual(['unknown', 'lot_taken', 'not_founder', 'not_yours', 'sure', 'not_idle']));
  it('le città dello stesso golfo stanno nello stesso motore', () => expect(new Set([home, ...moved]).size).toBe(1));
  it('una città vive in un golfo alla volta', () => expect(late.error.code).toBe('elsewhere'));
  it('nel riquadro degli altri non ci sono conti né chiavi', async () => { const { gulf } = await w.bruno.see(w.g); expect(gulf.cities[w.a]).toMatchObject({ mine: false, owner: null, book: null }); expect(gulf.cities[w.b].book).not.toBe(null); expect(JSON.stringify(gulf)).not.toMatch(/"recent"|"past"|"closed"/); });
  it('le città portate da fuori lo dicono', async () => expect(Object.values((await w.bruno.see(w.g)).gulf.cities).every(c => c.brought)).toBe(true));
  it('chi vive nel golfo può visitare gli altri, senza vedere i conti; un estraneo no', async () => {
    const v = await w.bruno.open(w.a), text = JSON.stringify(v.got); expect(v.state.name).toBe('Alba'); for (const k of ['funds', 'region', 'loans', 'offers', 'budget']) expect(v.state).not.toHaveProperty(k); expect(text).not.toContain(':50000'); expect((await v.do('region_say', { text: 'ciao' })).error.code).toBe('not_allowed'); v.close();
    const x = new Mayor(s().port, as('zeno')); await expect(x.open(w.a)).rejects.toThrow('4004');
  });
});

describe('chi gioca mentre la sua città si sposta nel motore del golfo', () => {
  let w, rooms, answers = [], now; beforeAll(async () => {
    w = await world(folder()); const l = await lineOf(w.carla, w.c), room = () => w.s.cities.pool.where.get(w.c).k; rooms = [room()]; let on = true; const well = () => answers.filter(([, r]) => r.ok).length, more = async n => { const from = well(); await until(() => well() >= from + n, 60000); }, play = (async () => { for (let k = 0; on; k++) { const percent = 1 + k % 19; answers.push([percent, await l.do('set_tax', { key: 'R', percent })]); } })();
    await more(3); await w.carla.do(`gulf/${w.g}/join`, { city: w.c, x: 2, y: 0 }); rooms.push(room()); await more(3); /* before, during and after the move */ on = false; await play; now = (await l.do('finances')).data.taxes.R;
  }); afterAll(() => w.s.close());
  it('ha una risposta a tutto, e quello che gli è stato confermato c’è ancora', () => { expect(rooms[0]).not.toBe(rooms[1]); const done = answers.filter(([, r]) => r.ok); expect(done.length).toBeGreaterThan(3); expect(answers.every(([, r]) => r.ok || r.error.code === 'busy')).toBe(true); expect(now).toBe(done.at(-1)[0]); });
});

describe('il denaro', () => {
  let w, la, lb, before, after, poor, seen; beforeAll(async () => {
    w = await world(folder()); la = await lineOf(w.anna, w.a); lb = await lineOf(w.bruno, w.b); before = [await funds(la), await funds(lb)]; const gift = await la.do('region_give', { city: w.b, amount: 1200, note: 'auguri' }); after = [gift.ok, await funds(la)]; await until(async () => await funds(lb) !== START); after.push(await funds(lb)); poor = await la.do('region_give', { city: w.b, amount: 49500 }); seen = la.got.filter(m => m.t === 'done' && m.ok).length;
  }); afterAll(() => w.s.close());
  it('esce ed entra una volta, e quando arriva la risposta è già uscito', () => { expect(before).toEqual([START, START]); expect(after).toEqual([true, START - 1200, START + 1200]); expect(seen).toBeGreaterThan(0); });
  it('la cassa vera decide: non si dona quello che non c’è', () => { expect(poor.error).toMatchObject({ code: 'refused' }); expect(poor.error.message).toMatch(/48\.800/); });
  it('sul disco i conti tornano', () => { const r = onDisk(w.dir, w.g); expect(ledgerBalance(r)).toBe(0); expect(bookOf(r, w.a).sum).toBe(-1200); });
  it('un contratto nasce fra due città vere e dà corrente', async () => {
    await until(async () => Object.values((await w.anna.see(w.g)).gulf.cities).every(c => c.snap)); const o = await la.do('region_offer', { city: w.b, goods: 'power', direction: 'sell', amount: 40, price: 160, years: 1 }); expect(o.ok).toBe(true); await until(async () => (await lb.do('region')).data?.contracts.length); expect((await la.do('region_answer', { contract: o.data.contract, action: 'accept' })).ok).toBe(false); expect((await lb.do('region_answer', { contract: o.data.contract, action: 'accept' })).ok).toBe(true);
    expect((await lb.do('region')).data.contracts[0]).toMatchObject({ we: 'buy', status: 'active', months_left: 12 });
  });
  it('chi aspetta un cambiamento lo riceve, con che cosa è successo', async () => { const v = await until(async () => { const q = await w.bruno.see(w.g); await wait(300); return (await w.bruno.see(w.g)).at === q.at && q; }), next = w.bruno.see(w.g, v.at); await la.do('region_say', { text: 'La strada è pronta.' }); const m = await next; expect(m.events.map(e => e.kind)).toContain('said'); expect(m.gulf.chat.at(-1)).toMatchObject({ text: 'La strada è pronta.', mine: false, name: 'anna' }); });
});

describe('le città addormentate', () => {
  let w, asleep, woke, clocks; beforeAll(async () => {
    w = await world(folder()); await until(() => Object.values(w.s.gulfs.all.get(w.g).region.cities).every(c => c.snap)); await w.s.cities.sleep(w.b); const la = await lineOf(w.anna, w.a), days = saved(w.dir, w.b).state.totalDays; for (const n of [100, 200, 300]) await la.do('region_give', { city: w.b, amount: n });
    asleep = [w.s.cities.of(w.b).state, saved(w.dir, w.b).state.funds, bookOf(onDisk(w.dir, w.g), w.b).sum]; const lb = await lineOf(w.bruno, w.b); woke = await funds(lb); clocks = [days, (await lb.do('status')).data.days ?? days];
    await w.s.cities.save(w.b); await until(() => bookOf(w.s.gulfs.all.get(w.g).region, w.b).acked >= 3);
  }); afterAll(() => w.s.close());
  it('non incassano finché dormono; al risveglio trovano tutto', () => { expect(asleep).toEqual(['asleep', START, 600]); expect(woke).toBe(START + 600); });
  it('chi esce mentre dorme salda lo stesso, al risveglio', async () => {
    const la = [...w.anna.lines][0]; for (const l of w.bruno.lines) l.close(); await until(() => !w.s.cities.of(w.b).lines.size); await w.s.cities.sleep(w.b); await la.do('region_give', { city: w.b, amount: 50 }); await w.bruno.do(`gulf/${w.g}/leave`, { city: w.b }); expect(ledgerBalance(onDisk(w.dir, w.g))).toBe(0);
    const l = await lineOf(w.bruno, w.b); expect(await funds(l)).toBe(START + 650); expect((await l.do('region')).error.code).toBe('unavailable');
    await w.bruno.do(`gulf/${w.g}/join`, { city: w.b, x: 1, y: 1 }); expect(await funds(l)).toBe(START + 650); // coming back pays nothing twice
  });
});

describe('versioni, consegne, cancellazioni', () => {
  let w, la, lb, copy, first; beforeAll(async () => {
    w = await world(folder()); la = await lineOf(w.anna, w.a); lb = await lineOf(w.bruno, w.b); first = (await w.anna.do(`city/${w.a}/versions`, { name: 'Prima dei doni' })).current; await la.do('region_give', { city: w.b, amount: 5000 }); await w.anna.do(`city/${w.a}/versions`, { name: 'Dopo' }); copy = await w.anna.do(`city/${w.a}/restore`, { n: first });
  }); afterAll(() => w.s.close());
  it('una città del golfo torna indietro come copia a parte, fuori dal golfo', async () => { expect(copy).toMatchObject({ copy: true, funds: START }); expect(copy.id).not.toBe(w.a); expect(w.s.gulfs.of(copy.id)).toBe(undefined); expect(saved(w.dir, copy.id).state.region).toBe(undefined); expect(await funds(la)).toBe(START - 5000); expect(ledgerBalance(onDisk(w.dir, w.g))).toBe(0); });
  it('uscita dal golfo, una versione di prima salda i conti con quello che è successo dopo', async () => {
    await w.anna.do(`gulf/${w.g}/leave`, { city: w.a }); await w.anna.do(`city/${w.a}/restore`, { n: first }); const l = await lineOf(w.anna, w.a); expect(await funds(l)).toBe(START - 5000); await w.anna.do(`gulf/${w.g}/join`, { city: w.a, x: 0, y: 0 }); expect(await funds(l)).toBe(START - 5000);
  });
  it('la città che cambia sindaco resta nel golfo, con il nuovo', async () => {
    const { code } = await w.bruno.do(`city/${w.b}/invite`, {}); await w.dora.do(`city/${w.b}/accept`, { code }); const id = Object.keys(w.s.cities.meta(w.b).members)[0]; await w.bruno.do(`city/${w.b}/handover`, { to: id }); await w.dora.do(`city/${w.b}/accept`, { handover: true });
    const v = await w.dora.see(w.g); expect(v.gulf.cities[w.b]).toMatchObject({ mine: true, mayor: 'dora' }); expect((await w.bruno.see(w.g)).gulf.cities[w.b].mine).toBe(false);
  });
  it('cancellare una città la fa uscire, e i conti restano giusti', async () => { await w.dora.do(`city/${w.b}/delete`, { sure: true }); const r = onDisk(w.dir, w.g); expect(r.cities[w.b]).toBe(undefined); expect(ledgerBalance(r)).toBe(0); });
  it('chiuso il golfo, i vicini tornano quelli di prima e il golfo non si trova più', async () => { await w.anna.do(`gulf/${w.g}/close`, { sure: true }); expect((await w.anna.ask(`gulf/${w.g}`)).status).toBe(404); const l = [...w.anna.lines].at(-1); expect((await l.do('region')).error.code).toBe('unavailable'); await w.s.cities.save(w.a); await wait(100); await w.s.gulfs.prune(); expect(existsSync(join(w.dir, 'gulfs', `${w.g}.json`))).toBe(false); });
});

describe('una fotografia che il disco ha rifiutato', () => {
  let w, g, line, refused = 0; beforeAll(async () => { // the calendar is still: no other photograph would come by itself
    w = await world(folder()); g = w.s.gulfs.all.get(w.g); line = await lineOf(w.anna, w.a); await until(() => g.region.cities[w.a].snap && !g.running && !g.jobs.length);
    const write = g.write.bind(g); g.write = async next => (next && next.region.cities[w.a].snap?.emergency && !refused++ ? false : write(next)); const r = await line.do('trigger_disaster', { type: 'fire', x: 32, y: 33 }); if (!r.ok) throw new Error(JSON.stringify(r));
    await until(() => refused); await until(() => g.region.cities[w.a].snap.emergency, 8000);
  }); afterAll(() => { line.close(); return w.s.close(); });
  it('si rifà da sola, e gli altri sanno dell’emergenza', () => { expect(refused).toBeGreaterThan(1); expect(g.region.cities[w.a].snap.emergency).toBeTruthy(); });
});
describe('mesi veri', () => {
  let w, sold, bought, marks; beforeAll(async () => {
    w = await world(folder()); const la = await lineOf(w.anna, w.a), lb = await lineOf(w.bruno, w.b); await until(() => Object.values(w.s.gulfs.all.get(w.g).region.cities).every(c => c.snap)); const o = await la.do('region_offer', { city: w.b, goods: 'power', direction: 'sell', amount: 40, price: 200, years: 1 }); if (!o.ok) throw new Error(JSON.stringify(o)); await until(async () => (await lb.do('region')).data?.contracts.length); await lb.do('region_answer', { contract: o.data.contract, action: 'accept' });
    await until(() => w.s.gulfs.all.get(w.g).region.contracts[0]?.status === 'active'); la.close(); lb.close(); // a disaster or an empty till may stop the days before they are over: they are asked for again
    const run = async (id, days) => { let left = days, r; for (let k = 0; left > 0 && k < 12; k++) { r = await w.s.cities.command(id, { id: w.s.cities.meta(id).owner, name: 'prova', role: 'mayor' }, 'advance', { days: left }); if (!r.ok) throw new Error(JSON.stringify(r.error)); left -= r.data.days; } if (left) throw new Error(`mancano ${left} giorni: ${r.data.stopped_by}`); return r; }; await until(() => !w.s.cities.of(w.a).lines.size && !w.s.cities.of(w.b).lines.size);
    sold = await run(w.a, 200); await wait(1500); marks = structuredClone(w.s.gulfs.all.get(w.g).region.contracts[0]); await run(w.a, 200); bought = await run(w.b, 360); await wait(1500); await run(w.b, 60); await until(() => !w.s.gulfs.all.get(w.g).region.contracts.length);
  }); afterAll(() => w.s.close());
  it('ogni città conta i suoi: chi corre non fa scadere il contratto all’altra', () => { expect(sold.ok).toBe(true); expect(marks.done[w.a]).toBeGreaterThanOrEqual(6); expect(marks.done[w.b]).toBe(0); expect(marks.status).toBe('active'); });
  it('finisce quando tutte e due lo hanno servito', () => { expect(bought.ok).toBe(true); expect(w.s.gulfs.all.get(w.g).region.contracts).toEqual([]); expect(ledgerBalance(w.s.gulfs.all.get(w.g).region)).toBe(0); });
});

describe('la cartella dei dati', () => {
  let old, empty, spare, message; const file = d => join(d, 'regions', 'g1-vecchio1.json');
  beforeAll(async () => {
    old = folder(); mkdirSync(join(old, 'regions')); writeFileSync(file(old), '{}'); message = await server(old).then(s => s.close().then(() => ''), e => e.message); empty = folder(); mkdirSync(join(empty, 'visits')); await (await server(empty)).close();
    const w = await world(folder()), la = await lineOf(w.anna, w.a); await la.do('region_give', { city: w.b, amount: 100 }); await w.s.disk.backup(); await la.do('region_give', { city: w.b, amount: 900 }); await w.s.cities.save(w.a); await w.s.close(); writeFileSync(join(w.dir, 'gulfs', `${w.g}.json`), 'rotto'); const s = await server(w.dir); w.anna.port = w.bruno.port = s.port;
    const a = await lineOf(w.anna, w.a), b = await lineOf(w.bruno, w.b); await until(async () => (await a.do('region_give', { city: w.b, amount: 1 })).ok); /* a city just opened is told of its gulf a moment later */ await until(async () => await funds(b) === START + 101); spare = { funds: [await funds(a), await funds(b)], left: ledgerBalance(s.gulfs.all.get(w.g).region) }; await s.close();
  });
  it('di una versione vecchia è rifiutata con parole chiare, e resta com’era', () => { expect(message).toMatch(/versione vecchia.*regions/); expect(readdirSync(old)).toEqual(['regions']); expect(readFileSync(file(old), 'utf8')).toBe('{}'); });
  it('se le cartelle vecchie sono vuote parte lo stesso', () => expect(existsSync(join(empty, 'visits'))).toBe(false));
  it('dalla copia di riserva le città si rimettono d’accordo con il golfo', () => expect(spare).toEqual({ funds: [START - 101, START + 101], left: 0 }));
});

describe('kill -9 in qualunque momento', () => {
  const KILLS = 14; let dir, faults, kills = 0, done = 0, unsure = 0, last;
  beforeAll(async () => {
    dir = folder(); faults = []; const first = await world(dir); const { g, a, b, c, anna, bruno, carla } = first; await first.s.close(); const people = [[anna, a, 0], [bruno, b, 1], [carla, c, 2]]; let child, seed = 7; const rnd = n => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return (seed >> 8) % n; };
    const start = async () => { child = spawn(process.execPath, ['tests/gulf-child.mjs', JSON.stringify({ dir, dist: join(root, 'dist'), times: { soon: 60 }, limits: { ops: { rate: 500, burst: 500 }, tick: 40, flushMs: 80 } })], { stdio: ['ignore', 'pipe', 'inherit'] }); const port = await new Promise((ok, no) => { child.stdout.once('data', d => ok(+/porta (\d+)/.exec(d)[1])); child.once('exit', no); }); for (const [p] of people) { p.port = port; p.lines.clear(); } };
    const sums = r => Object.fromEntries([a, b, c].map(id => [id, (r.cities[id] || r.past.find(p => p.id === id))?.book.sum ?? 0]));
    try {
      let base = { [a]: 0, [b]: 0, [c]: 0 };
      for (let k = 0; k <= KILLS; k++) {
        await start(); const lines = await Promise.all(people.map(([p, id]) => lineOf(p, id))), region = cleanRegion(onDisk(dir, g)), now = sums(region);
        if (ledgerBalance(region)) faults.push(`${k}: somma ${ledgerBalance(region)}`); for (const [i, [, id]] of people.entries()) { const f = await funds(lines[i]); if (f !== START + now[id]) faults.push(`${k}: ${id} ha ${f}, il libro dice ${START + now[id]}`); }
        if (last) { const sure = last.sure, rest = Object.keys(now).map(id => now[id] - sure[id]), sets = last.open.map(q => Object.keys(now).map(id => q[id] || 0)); let found = false; for (let m = 0; m < 1 << sets.length && !found; m++) found = rest.every((v, i) => v === sets.reduce((t, q, j) => t + (m >> j & 1 ? q[i] : 0), 0)); if (!found) faults.push(`${k}: confermati ${JSON.stringify(sure)}, nel libro ${JSON.stringify(now)}, in sospeso ${JSON.stringify(last.open)}`); }
        if (k === KILLS) break; const gone = new Promise(r => child.once('exit', r)); base = now; last = { sure: { ...base }, open: [] }; let over = false; const act = async i => {
          const [p, id] = people[i], l = lines[i]; let inside = !!region.cities[id]; while (!over) {
            const dice = rnd(10), amount = 1 + rnd(90), other = people[(i + 1 + rnd(2)) % 3][1];
            if (id === c && (dice < 2 || !inside)) { const r = await p.ask(`gulf/${g}/${inside ? 'leave' : 'join'}`, inside ? { city: id } : { city: id, x: 2, y: 0 }).catch(() => null); if (r?.status === 200) inside = !inside; else if (r === null) break; continue; }
            const move = { [id]: -amount, [other]: amount }; last.open.push(move); const r = await l.do('region_give', { city: other, amount }); if (r.error?.code === 'offline') { unsure++; break; } if (r.data?.waiting) continue; /* no answer in time: it may still be done */ last.open.splice(last.open.indexOf(move), 1); if (r.error?.code === 'busy') await Promise.race([gone, wait(r.error.wait || 50)]); /* who has used his time on the server waits for more */ if (r.ok) { done++; last.sure[id] -= amount; last.sure[other] += amount; }
          }
        }, all = people.map((_, i) => act(i)); let busy = true; Promise.all(all).then(() => { busy = false; }); if (k % 2) await until(() => done >= 6 * (k + 1) || !busy, 60000); /* every other time only after enough gifts, however slow the computer; then, as always, at any moment */ await wait(40 + rnd(700)); child.kill('SIGKILL'); kills++; await gone; over = true; await Promise.all(all);
      }
    } finally { child?.kill('SIGKILL'); }
  }, 400000); // fifteen starts of the server
  it('nessun fiorino nasce, sparisce o passa due volte', () => { expect(faults).toEqual([]); expect(kills).toBe(KILLS); expect(done).toBeGreaterThan(KILLS * 5); expect(unsure).toBeGreaterThan(0); });
});

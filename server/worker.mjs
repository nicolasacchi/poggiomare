// A thread with some cities in it. It gives them their turns, listens between one breath and the next, and writes in shared memory that it is alive and whose turn it is.
import { parentPort, workerData } from 'node:worker_threads';
import { gunzip, gzip } from 'node:zlib';
import { promisify } from 'node:util';
import { Game } from '../src/core/game.js';
import { squeeze, squeezeLater } from '../bin/lib/ws.mjs';
import { WIDEST } from '../src/core/frame.js';
import { TOO_WIDE, needs, free, OPENED } from './memory.mjs';
import { Scheduler, BREATH, SLICE } from './scheduler.mjs';
import { City } from './city.mjs';

const { sign, land = WIDEST } = workerData, cities = new Map(), shrink = promisify(gzip), stretch = promisify(gunzip), opening = new Map(), breath = () => new Promise(ok => setImmediate(ok)), post = m => parentPort.postMessage(m), SMALL = 400;
/** The time this thread has really worked. On a computer busy with other things the clock on the wall also counts the time in which the thread was waiting for its turn, and a program that had asked for thirty
 *  milliseconds of work was kept out for twenty seconds. */
const effort = process.threadCpuUsage ? () => { const { user, system } = process.threadCpuUsage(); return (user + system) / 1000; } : () => performance.now();
const pack = text => (text.length < SMALL ? { text } : { z: squeeze(text) }), run = c => { Atomics.store(sign, 1, c?.slot ?? 0); }, alive = () => { Atomics.add(sign, 0, 1); };
console.error = (...a) => post({ t: 'log', text: a.map(q => q?.stack || String(q)).join(' ').slice(0, 1000) }); console.warn = console.error;
const turns = new Scheduler({ mark: run }), heard = { worst: 0, last: performance.now() };

async function load(m) {
  const bytes = await stretch(m.gz, { maxOutputLength: OPENED }), mine = f => { run(m); try { return f(); } finally { run(null); } }, o = mine(() => JSON.parse(bytes)), was = o.version; { const l = o.world?.land, k = l?.worked, w = l?.w | 0, h = l?.h | 0; if (w * h > WIDEST ** 2 && w <= 8192 && h <= 8192 && needs({ land: w * h, area: Array.isArray(k) ? (k[2] - k[0]) * (k[3] - k[1]) : 0, buildings: o.world.buildings?.length | 0 }) > free()) throw Object.assign(new Error(TOO_WIDE), { name: 'SaveError' }); }
  const it = Game.loadSteps(o, { max: land, own: true }); let game;
  while (!game) { mine(() => { const t = performance.now(); do { const r = it.next(); if (r.done) game = r.value; } while (!game && performance.now() - t < SLICE); }); await breath(); }
  return mine(() => { const c = new City({ id: m.city, game, land, effort, meta: m.meta, out: q => post({ ...q, city: m.city }), pack, packLater: async text => (text.length < SMALL ? { text } : { z: await squeezeLater(text) }) }); c.slot = m.slot; cities.set(m.city, c); turns.add(c); const { card, runs } = c.record(); return { card, runs, converted: was < 2 }; });
}
const HOW = {
  /** In turns, like everything else: the cities already in play go on meanwhile. Whatever is said to this one before it is open waits (see hear). */
  open(m) {
    const p = load(m); opening.set(m.city, p); const over = () => { if (opening.get(m.city) === p) opening.delete(m.city); }; p.then(over, over); return p;
  },
  /** The city makes it in its turns; the compression goes on beside the game. */
  async save(m, c) { const { text, ...more } = await c.save(); return { ...more, gz: await shrink(text, { level: 6 }) }; },
  finish: (m, c) => c.finish(), go: (m, c) => c.go(),
  close(m, c) { turns.remove(c); cities.delete(m.city); c.dispose(); return {}; },
  call(m, c) { return new Promise(ok => c.order({ actor: m.actor, name: m.name, input: m.input, why: m.why, propose: m.propose, tag: m.tag, reply: ({ shown, ...result }) => ok({ result }) })); },
  stats() { const s = { heap: process.memoryUsage().heapUsed, cpu: process.threadCpuUsage?.() ?? null, silence: heard.worst, cities: [...cities.values()].map(c => ({ id: c.id, days: c.game.state.totalDays, pace: c.pace, population: c.game.state.population })) }; heard.worst = 0; return s; },
  join: (m, c) => c.join(m), leave: (m, c) => c.leave(m.line), whole: (m, c) => c.whole(m.line), meta: (m, c) => c.setMeta(m.meta), cancel: (m, c) => c.cancel(m.tag), listen(m, c) { c.listening = m.on; }, gulf: (m, c) => c.gulfNews(m), gulfsays: (m, c) => c.gulfSays(m), again: (m, c) => { if (c.gulf) c.gulf.photo = undefined; }, fit: (m, c) => c.fit(), refilm: (m, c) => c.refilm(), warn: (m, c) => c.game.toast(m.text, 'bad'),
};
function hear(m) {
  const now = performance.now(); if (m.t === 'hold') { for (const c of cities.values()) c.hold(m.why); for (const [id, p] of opening) p.then(() => cities.get(id)?.hold(m.why), () => {}); return; } const wait = m.t !== 'open' && opening.get(m.city); if (wait) return void wait.catch(() => {}).then(() => { try { hear(m); } catch (e) { console.error(e); } }); const c = cities.get(m.city), f = Object.hasOwn(HOW, m.t) ? HOW[m.t] : null;
  if (!c && m.city !== undefined && m.t !== 'open') { if (m.re !== undefined) post({ re: m.re, error: 'La città dorme' }); return; }
  if (!f) { run(c); try { return c.hear(m); } finally { run(null); heard.last = Math.max(heard.last, now); } } if (m.re === undefined) { run(c); try { return void f(m, c); } finally { run(null); } }
  const bad = e => { if (e?.name !== 'SaveError') console.error(e); post({ re: m.re, error: e?.message || 'errore' }); }; let r; try { r = f(m, c); } catch (e) { return bad(e); } Promise.resolve(r).then(q => post({ re: m.re, ...q }), bad);
}
parentPort.on('message', m => { try { hear(m); } catch (e) { console.error(e); } });

async function loop() {
  alive(); const t = performance.now(); heard.worst = Math.max(heard.worst, t - heard.last - 6); let more = false; try { more = await turns.pass(); } catch (e) { console.error('errore in un turno', e); } alive(); heard.last = performance.now();
  if (more) setImmediate(loop); else setTimeout(loop, cities.size ? BREATH - 3 : 50); // nothing to do: a short sleep, so that a calendar is never late by more than that
}
post({ t: 'ready' }); loop();

// A thread with some cities in it. It gives them their turns, listens between one breath and the next, and writes in shared memory that it is alive and whose turn it is.
import { parentPort, workerData } from 'node:worker_threads';
import { gunzipSync, gzip } from 'node:zlib';
import { promisify } from 'node:util';
import { Game } from '../src/core/game.js';
import { squeeze } from '../bin/lib/ws.mjs';
import { Scheduler, BREATH } from './scheduler.mjs';
import { City } from './city.mjs';

const { sign } = workerData, cities = new Map(), shrink = promisify(gzip), post = m => parentPort.postMessage(m), SMALL = 400;
const pack = text => (text.length < SMALL ? { text } : { z: squeeze(text) }), run = c => { Atomics.store(sign, 1, c?.slot ?? 0); }, alive = () => { Atomics.add(sign, 0, 1); };
console.error = (...a) => post({ t: 'log', text: a.map(q => q?.stack || String(q)).join(' ').slice(0, 1000) }); console.warn = console.error;
const turns = new Scheduler({ mark: run }), heard = { worst: 0, last: performance.now() };

const HOW = {
  open(m) {
    run(m); try {
      const o = JSON.parse(gunzipSync(m.gz, { maxOutputLength: 256 << 20 })), was = o.version, c = new City({ id: m.city, game: Game.load(o), meta: m.meta, out: q => post({ ...q, city: m.city }), pack }); c.slot = m.slot; cities.set(m.city, c); turns.add(c);
      const { card, runs } = c.record(); return { card, runs, converted: was < 2 };
    } finally { run(null); }
  },
  /** The city makes it in its turns; the compression goes on beside the game. */
  async save(m, c) { const { text, ...more } = await c.save(); return { ...more, gz: await shrink(text, { level: 6 }) }; },
  close(m, c) { turns.remove(c); cities.delete(m.city); c.dispose(); return {}; },
  call(m, c) { return new Promise(ok => c.order({ actor: m.actor, name: m.name, input: m.input, why: m.why, propose: m.propose, tag: m.tag, reply: ({ shown, ...result }) => ok({ result }) })); },
  stats() { const s = { heap: process.memoryUsage().heapUsed, cpu: process.threadCpuUsage?.() ?? null, silence: heard.worst, cities: [...cities.values()].map(c => ({ id: c.id, days: c.game.state.totalDays, pace: c.pace, population: c.game.state.population })) }; heard.worst = 0; return s; },
  join: (m, c) => c.join(m), leave: (m, c) => c.leave(m.line), whole: (m, c) => c.whole(m.line), meta: (m, c) => c.setMeta(m.meta), cancel: (m, c) => c.cancel(m.tag), listen(m, c) { c.listening = m.on; }, gulf: (m, c) => c.gulfNews(m), gulfsays: (m, c) => c.gulfSays(m), again: (m, c) => { if (c.gulf) c.gulf.photo = undefined; }, fit: (m, c) => c.fit(), warn: (m, c) => c.game.toast(m.text, 'bad'),
};
function hear(m) {
  const now = performance.now(); if (m.t === 'hold') { for (const c of cities.values()) c.hold(m.why); return; } const c = cities.get(m.city), f = Object.hasOwn(HOW, m.t) ? HOW[m.t] : null;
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

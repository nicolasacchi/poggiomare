#!/usr/bin/env node
// What wide land costs: the same towns on land of several sizes, each in a process of its own. Times in ms, memory in MB.
//   node scripts/land_wide.mjs [--cases 512:0:512,768:0,1024:0,512:250:512,1024:250,512:490:512,1024:490] [--max 1024] [--saves folder] [--json]
//   a case is <side of the land>:<side of what is built around the demo town, 0 = the demo alone, x5 = 5 x 5 villages from corner to corner>[:<widest land allowed, which decides the frame>]
//   above 1024 name the cases yourself; opening the land of 8192 takes some ten minutes: keep the towns with --saves
// *_turn: the longest single block, when the host works in turns of 4 ms.
// The page is measured by scripts/land_page.mjs, a server full of cities by scripts/city_load.mjs (towns wide512, wide1024, full1024).
import { fork } from 'node:child_process';
import { parseArgs } from 'node:util';
import { fileURLToPath } from 'node:url';
const { values: o, positionals } = parseArgs({ allowPositionals: true, options: { cases: { type: 'string', default: '512:0:512,768:0,1024:0,512:250:512,1024:250,512:490:512,1024:490' }, max: { type: 'string', default: '1024' }, saves: { type: 'string' }, json: { type: 'boolean' } } }), r1 = v => Math.round(v * 10) / 10;
if (positionals[0] === 'case') await one(JSON.parse(positionals[1])); else await all();

async function all() {
  const rows = []; for (const c of o.cases.split(',')) {
    const [a, b = '0', m] = c.split(':'), land = +a, most = +m, spread = b[0] === 'x' ? +b.slice(1) : 0, built = spread ? 0 : +b; rows.push(await new Promise((ok, no) => { const p = fork(fileURLToPath(import.meta.url), ['case', JSON.stringify({ land, built, spread, max: most || Math.max(land, +o.max), saves: o.saves })], { execArgv: ['--expose-gc'] }); p.on('message', ok); p.on('exit', k => k && no(new Error(`caso ${c}: uscita ${k}`))); })); if (!o.json) console.error('fatto', c);
  }
  if (o.json) return console.log(JSON.stringify(rows)); const keys = Object.keys(rows[0]); for (const k of keys) console.log(k.padEnd(26), ...rows.map(r => (Array.isArray(r[k]) ? r[k].join('x') : String(r[k] ?? '')).padStart(12)));
}
async function one({ land, built, spread, max, saves }) {
  const { packedTown, about } = await import('./lib/wide.mjs'), { Game } = await import('../src/core/game.js'), { CityStream, Mirror } = await import('../src/net/city-stream.js'), { squeeze } = await import('../bin/lib/ws.mjs'), { stripSteps } = await import('../src/core/land.js'), { textSteps } = await import('../src/core/save.js');
  const time = f => { const t = performance.now(), v = f(); return [performance.now() - t, v]; }, clean = async () => { for (let k = 0; k < 3; k++) { gc(); await new Promise(r => setTimeout(r, 20)); } const m = process.memoryUsage(); return { rss: m.rss / 1048576, heap: (m.heapUsed + m.external) / 1048576 }; };
  /** Runs a generator as a host does, in turns of 4 ms: [whole time, longest turn, value]. */
  const turns = it => { let sum = 0, worst = 0; for (;;) { const t = performance.now(); let r; do r = it.next(); while (!r.done && performance.now() - t < 4); const d = performance.now() - t; sum += d; worst = Math.max(worst, d); if (r.done) return [sum, worst, r.value]; } };
  const { gunzipSync } = await import('node:zlib'), text = gunzipSync(packedTown({ land, built, spread, max }, saves).gz).toString(), out = { land, built: spread ? `x${spread}` : built }; let base = await clean(); const [ps0, obj] = time(() => JSON.parse(text)); let [load, load_turn, g] = turns(Game.loadSteps(obj, { max }));
  const [open, h] = time(() => Game.open(g, { max })); g = h; const m = await clean(); Object.assign(out, about(g), { core_heap: r1(m.heap - base.heap), core_rss: r1(m.rss - base.rss), parse: r1(ps0), load: r1(load), load_turn: r1(load_turn), open: r1(open) });
  g.runDays(30); const T = []; for (let k = 0; k < 5; k++) T.push(time(() => g.runDays(30))[0]); T.sort((a, b) => a - b); out.month = r1(T[2]);
  let slice = 0; for (let d = 0; d < 60; d++) for (;;) { const [t, done] = time(() => g.sim.step(4)); slice = Math.max(slice, t); if (done) break; } out.month_turn = r1(slice);
  const [sv, sw, saved] = turns(g.saveSteps()); out.save = r1(sv); out.save_turn = r1(sw); const [js, jt, j] = turns(textSteps(saved)); out.save_text = r1(js); out.save_text_turn = r1(jt); out.save_same = land > 4096 || j === JSON.stringify(saved); out.save_mb = r1(j.length / 1048576);
  const [mk, s] = time(() => new CityStream(g)), [wh, wt, t] = turns(s.wholeSteps()), [z, zipped] = time(() => squeeze(t)); Object.assign(out, { stream_new: r1(mk), whole: r1(wh), whole_turn: r1(wt), whole_zip: r1(z), whole_mb: r1(t.length / 1048576), wire_kb: Math.round(zipped.length / 1024) });
  const [ps, parsed] = time(() => JSON.parse(t)), [mi, mirror] = time(() => new Mirror(parsed, { max })); out.page_parse = r1(ps); out.page_mirror = r1(mi); out.digest_ok = time(() => mirror.digest() === s.digest())[1];
  const F = [], L = []; for (let k = 0; k < 12; k++) { g.runDays(1); F.push(time(() => s.frame())[0]); g.runDays(1); L.push(time(() => s.frame({ live: true }))[0]); } F.sort((a, b) => a - b); L.sort((a, b) => a - b); out.frame_quick = r1(F[6]); out.frame_live = r1(L[6]); out.frame_worst = r1(L[11]);
  // a new strip, and a change of frame, as the hosts do them
  const H = g.horizon, side = [0, 1, 2, 3].find(k => H.may(k)); if (side !== undefined) { const [a, b] = turns(stripSteps(g.world, H.country, side)); out.strip = r1(a); out.strip_turn = r1(b); }
  if (side !== undefined && H.room(side)) { g.sim.pause(); H.want = 1 << side; while (!H.pump(4)); out.strip_lay = r1(time(() => { H.want = 1 << side; H.lay(); g.sim.rearrange(); })[0]); out.strip_frame = r1(time(() => s.frame({ live: true }))[0]); }
  out.look = r1(time(() => H.look())[0]); s.frame({ live: true }); const [wd, wn, moved] = turns(Game.widenSteps(g, g.world.size)); out.widen = r1(wd); out.widen_turn = r1(wn); s.follow(moved); out.frame_moved = r1(time(() => s.frame({ live: true }))[0]); out.peak_rss = r1(process.resourceUsage().maxRSS / 1024); process.send(out, () => process.exit(0));
}

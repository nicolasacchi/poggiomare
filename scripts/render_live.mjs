// The real game, measured where it is played: node scripts/render_live.mjs <port[,port2]> [desktop|phone] [rounds] [extra query; &pan=1 keeps the camera moving]
// With two ports (two copies of the tree) the same views are measured in turn, so that the load of the machine falls on both.
// Only the page being measured runs: the others are stopped.
// Per view: frames per second, the main thread (whole frame, view alone, render alone), the graphics card (timer query round the picture), processor time per frame of the page and of the browser's graphics process (what other programs do does not count), tier.
import { chromium } from 'playwright';
const [ports, kind = 'desktop', rounds = '2', extra = ''] = process.argv.slice(2), phone = kind === 'phone';
const b = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--use-angle=gl', '--enable-gpu', '--ignore-gpu-blocklist'] }), P = {};
const sys = await b.newBrowserCDPSession(), cpu = async () => { const { processInfo: L } = await sys.send('SystemInfo.getProcessInfo'), of = t => L.filter(q => q.type === t).reduce((a, q) => a + q.cpuTime, 0) * 1000; return [of('renderer'), of('GPU')]; };
for (const port of ports.split(',')) {
  const ctx = await b.newContext(phone ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1440, height: 900 } }), p = await ctx.newPage(); p.on('pageerror', e => console.log(port, 'PAGEERROR', String(e).slice(0, 300))); P[port] = p;
  await p.goto(`http://localhost:${port}/?autostart=1&demo=1&seed=7&size=large${extra}`); await p.waitForSelector('html[data-ready]', { state: 'attached', timeout: 90000 }); await p.evaluate(() => __view.ready); await p.waitForTimeout(2500);
  await p.evaluate(() => {
    const v = __view, gl = v.renderer.getContext(), ext = gl.getExtension('EXT_disjoint_timer_query_webgl2'), T = window.__T = { on: false, up: 0, rn: 0, fr: 0, gpu: [], q: [] }; __app.setSpeed(2); v.setTimeOfDay(11); v.fps0 = v.rig.goal.d;
    const wrap = (o, k, key, gpu) => { const f = o[k].bind(o); o[k] = (...a) => { const t = performance.now(); let q = null; if (gpu && T.on && T.q.length < 40) { q = gl.createQuery(); gl.beginQuery(ext.TIME_ELAPSED_EXT, q); } const r = f(...a); if (q) { gl.endQuery(ext.TIME_ELAPSED_EXT); T.q.push(q); } if (T.on) T[key] += performance.now() - t; return r; }; }; wrap(v, 'render', 'rn', true); wrap(v, 'update', 'up'); wrap(__app, 'frame', 'fr');
    window.__m = (view, ms, moves) => new Promise(r => { const z = { mid: v.fps0, near: v.fps0 / 3, far: v.fps0 * 1.7 }[view]; v.focus(v.rig.goal.x, v.rig.goal.z, { dist: z, animate: false }); let all = 0, stop = false; const every = () => { if (stop) return; all++; if (moves) v.pan(Math.sin(performance.now() / 900) * 4, 1); requestAnimationFrame(every); }; requestAnimationFrame(every); setTimeout(() => { T.up = T.rn = T.fr = 0; T.gpu = []; T.on = true; let n = 0; const t = performance.now(), G = []; let l = t; const f = now => { n++; G.push(now - l); l = now; while (T.q.length && gl.getQueryParameter(T.q[0], gl.QUERY_RESULT_AVAILABLE)) { const q = T.q.shift(); T.gpu.push(gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6); gl.deleteQuery(q); } const d = performance.now() - t; if (d < ms) return requestAnimationFrame(f); T.on = false; stop = true; const s = v.stats(), g = T.gpu.sort((a, b) => a - b); G.sort((a, b) => a - b); r({ fps: +(n / d * 1000).toFixed(1), slow95: +G[G.length * .95 | 0].toFixed(0), frame: +(T.fr / n).toFixed(2), view: +(T.up / n).toFixed(2), render: +(T.rn / n).toFixed(2), gpu: +(g[g.length >> 1] || 0).toFixed(1), q: s.quality, pr: s.pixelRatio, dc: s.drawCalls, tri: +(s.triangles / 1e6).toFixed(2), cars: s.cars, still: !!v.panes?.on, all }); }; requestAnimationFrame(f); }, 1200); });
  });
}
const { readFileSync } = await import('node:fs'), moves = extra.includes('pan');
for (let k = 0; k < +rounds; k++) for (const view of ['mid', 'near', 'far']) for (const port in P) {
  for (const q in P) await P[q].evaluate(on => { __app.playing = on; }, q === port); await P[port].bringToFront(); const a = await cpu(), r = await P[port].evaluate(([w, ms, moves]) => __m(w, ms, moves), [view, 4000, moves]), c = await cpu();
  console.log(port, kind, view, JSON.stringify({ ...r, cpuPage: +((c[0] - a[0]) / r.all).toFixed(1), cpuGpu: +((c[1] - a[1]) / r.all).toFixed(1), all: undefined }), 'load', readFileSync('/proc/loadavg', 'utf8').split(' ')[0]);
}
await b.close();

// node scripts/render_modern_bench.mjs <port> [quality] : cost of the small life in the demo town. The same standing views are drawn with and without it, in turn, so that the load of the machine falls on both.
import { chromium } from 'playwright';
const [port, quality = 'high'] = process.argv.slice(2), b = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--use-angle=gl', '--enable-gpu', '--ignore-gpu-blocklist'] });
try {
  const p = await b.newPage({ viewport: { width: 1280, height: 800 } }); p.on('pageerror', e => console.log('PAGEERROR', e.message)); await p.goto(`http://localhost:${port}/render_modern.html?mode=city&year=2035&ev=.6&quality=${quality}`); await p.waitForFunction('window.__ready', null, { timeout: 120000 }); await p.waitForTimeout(4000);
  const r = await p.evaluate(async () => {
    window.__run = false; await new Promise(f => setTimeout(f, 300)); const v = __view, D = v.modern.details, M = D.mesh, real = M._updateDrawParameters, up = v.modern.update.bind(v.modern), c = __info.centre, out = {}, gl = v.renderer.getContext(), px = new Uint8Array(4), med = a => a.sort((x, y) => x - y)[a.length >> 1]; v.setTimeOfDay(10.5);
    const fence = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); const rig = v.rig;
    for (const [name, d] of [['near', 9], ['middle', 26], ['far', 60]]) {
      v.focus(c.x, c.y, { animate: false, dist: d }); rig.goal.d = rig.cur.d = d; for (let i = 0; i < 6; i++) v.update(16); const T = { on: [], off: [], cpuOn: [], cpuOff: [] }, dc = {}, tri = {}, diff = [];
      for (let i = 0; i < 60; i++) { const t = {}; for (const w of i % 2 ? ['on', 'off'] : ['off', 'on']) { M._updateDrawParameters = w === 'on' ? real : () => { M._multiDrawCount = 0; }; M.visible = w === 'on'; v.modern.update = w === 'on' ? up : () => { M.visible = false; }; fence(); const a = performance.now(); v.update(16); const e = performance.now(); fence(); t[w] = performance.now() - a; T[w].push(t[w]); T[w === 'on' ? 'cpuOn' : 'cpuOff'].push(e - a); const s = v.stats(); dc[w] = s.drawCalls; tri[w] = s.triangles; } diff.push(t.on - t.off); }
      out[name] = { off: +med(T.off).toFixed(2), on: +med(T.on).toFixed(2), extra: +med(diff).toFixed(2), cpuExtra: +(med(T.cpuOn) - med(T.cpuOff)).toFixed(2), drawCalls: [dc.off, dc.on], triangles: [tri.off, tri.on], shown: D.shown };
    }
    M._updateDrawParameters = real; v.modern.update = up; out.stats = v.modern.stats(); out.tier = v.tier; let t = performance.now(); for (let i = 0; i < 500; i++) up(.016, rig, { speed: 1, year: 2035, night: 0, rain: 0, hide: false }); out.updateMs = +((performance.now() - t) / 500).toFixed(3); t = performance.now(); let k = 0; for (let i = 0; i < D.chunks.length; i++) if (D.chunks[i].n) { v.modern.build(i); k++; } out.rebuildOneSquareMs = +((performance.now() - t) / k).toFixed(3); return out;
  }); console.log(JSON.stringify(r, null, 1));
} finally { await b.close(); }

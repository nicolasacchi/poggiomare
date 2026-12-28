#!/usr/bin/env node
// What wide land costs the page: a server of its own with one city, the built page in a real browser, memory after opening and frame times while the eye travels.
//   npm run build, then node scripts/land_page.mjs [--cases 512:0:512,1024:0] [--dist dist] [--phone] [--tour] [--seconds 10] [--speed 2] [--shots folder] [--saves folder] [--json]
//   a case is <side of the land>:<side of what is built, 0 = the demo town alone>[:<frame>]; saves: where to keep the towns between two runs
import { chromium } from 'playwright';
import { mkdtempSync, rmSync, mkdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { startRegionServer } from '../server/app.mjs';
import { packedTown } from './lib/wide.mjs';

let top = 0; const see = setInterval(() => { top = Math.max(top, process.memoryUsage().rss); }, 200); see.unref();
const { values: o } = parseArgs({ options: { cases: { type: 'string', default: '512:0:512,1024:0' }, dist: { type: 'string', default: 'dist' }, phone: { type: 'boolean' }, tour: { type: 'boolean' }, seconds: { type: 'string', default: '10' }, speed: { type: 'string', default: '2' }, quality: { type: 'string', default: 'high' }, shots: { type: 'string' }, saves: { type: 'string' }, json: { type: 'boolean' } } }), MB = v => Math.round(v / 104857.6) / 10, nap = ms => new Promise(r => setTimeout(r, ms));
const dir = mkdtempSync(join(tmpdir(), 'pg-page-')), srv = await startRegionServer({ mode: 'local', port: 0, dir, dist: resolve(o.dist), ceiling: 3, land: 8192, log: () => {} }), rows = [];
const browser = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--use-angle=gl', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-precise-memory-info'] }); if (o.shots) mkdirSync(o.shots, { recursive: true });
try {
  const all = await browser.newBrowserCDPSession(), rss = async () => Math.max(...(await all.send('SystemInfo.getProcessInfo')).processInfo.filter(p => p.type === 'renderer').map(p => { try { return MB(+/RssAnon:\s+(\d+)/.exec(readFileSync(`/proc/${p.id}/status`, 'utf8'))[1] * 1024); } catch { return 0; } })); // memory really touched: untouched arrays count in heap and cost nothing
  for (const c of o.cases.split(',')) {
    const [a, b = '0', f] = c.split(':'), land = +a, frame = +f || 0, spread = b[0] === 'x' ? +b.slice(1) : 0, built = spread ? 0 : +b, { gz, card } = packedTown({ land, built, spread, frame }, o.saves);
    const ctx = await browser.newContext({ viewport: o.phone ? { width: 390, height: 844 } : { width: 1440, height: 900 }, deviceScaleFactor: o.phone ? 3 : 1, hasTouch: !!o.phone, isMobile: !!o.phone, serviceWorkers: 'block' }), page = await ctx.newPage(), errors = []; page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    const cdp = await ctx.newCDPSession(page), ev = (f, a) => page.evaluate(f, a), heap = async () => { await cdp.send('HeapProfiler.collectGarbage'); await cdp.send('HeapProfiler.collectGarbage'); const u = await cdp.send('Runtime.getHeapUsage'); return MB(u.usedSize + (u.backingStorageSize || 0)); };
    await page.goto(srv.url + '/#entra=' + srv.auth.once()); await page.waitForFunction(() => document.documentElement.dataset.ready === '1', null, { timeout: 60000 }); const me = await ev(() => fetch('region/me').then(r => r.json())), who = { id: me.you?.id ?? me.id, name: me.you?.name ?? me.name }, id = (await srv.cities.add(who, { gz, card })).id; await ev(() => __app.server.list());
    const t0 = Date.now(), opened = await Promise.race([ev(([id, q]) => { window.__long = []; new PerformanceObserver(l => { for (const e of l.getEntries()) __long.push(e.duration); }).observe({ entryTypes: ['longtask'] }); window.__at = []; const watch = setInterval(() => { const v = window.__app.view, j = v?.job; const n = j ? j.label : ''; const t = performance.now(); if (__at.at(-1)?.[0] !== n) __at.push([n, t]); }, 15); return __app.open(id).then(g => { clearInterval(watch); __at.push(['', performance.now()]); __app.view.setQuality(q); return !!g; }); }, [id, o.quality]), nap(180000).then(() => 'tempo scaduto')]), row = { land: `${card.land}`, built, open_s: (Date.now() - t0) / 1000, opened, worst_task_opening: await ev(() => Math.round(Math.max(0, ...__long))) };
    if (opened === true) {
      await nap(1500); await ev(() => __app.windows.closeAll?.()); row.frame = await ev(() => __app.game.world.size); row.stages = await ev(() => __at.slice(0, -1).map(([n, t], i) => (n || 'altro').split(' ').at(-1) + ' ' + ((__at[i + 1][1] - t) / 1000).toFixed(1)).join(', ')); row.shown = await ev(() => [__app.game.world.w, __app.game.world.h].join()); row.server_rss = MB(process.memoryUsage().rss); row.heap = await heap(); row.rss = await rss(); Object.assign(row, await ev(() => { const s = __app.view.stats(); return { geometries: s.geometries, triangles: s.triangles, draws: s.drawCalls, tier: s.quality }; })); if (o.shots) await page.screenshot({ path: join(o.shots, `${land}-${built}${o.phone ? '-phone' : ''}.png`) });
      await ev(s => __app.setSpeed(s), +o.speed); await nap(2500);
      for (const [name, dist] of [['near', 45], ['far', 160]]) Object.assign(row, await ev(async ([name, dist, ms]) => { // the eye goes to and fro over the town while the calendar runs
        const v = __app.view, w = __app.game.world, X = v.rig.tx, Z = v.rig.tz; v.rig.focus(X, Z, { animate: false, dist }); await new Promise(r => setTimeout(r, 1200)); __long.length = 0; const T = [], t0 = performance.now(); let last = t0;
        await new Promise(ok => { const f = t => { T.push(t - last); last = t; const k = (t - t0) / 1000; v.pan(Math.cos(k * 1.1) * 9, Math.sin(k * .8) * 6); if (t - t0 < ms) requestAnimationFrame(f); else ok(); }; requestAnimationFrame(f); }); v.rig.focus(X, Z, { animate: false, dist }); T.shift(); T.sort((a, b) => a - b); const at = p => Math.round(T[Math.floor((T.length - 1) * p)] * 10) / 10; return { [name + '_median']: at(.5), [name + '_p95']: at(.95), [name + '_worst']: at(1), [name + '_long']: __long.length }; }, [name, dist, +o.seconds * 1000]));
      if (o.shots) await page.screenshot({ path: join(o.shots, `${land}-${built}${o.phone ? '-phone' : ''}-far.png`) }); if (o.tour) { // from corner to corner, stopping at each: what is let go must come back, and memory must not pile up
        const spots = [[.1, .1], [.9, .1], [.9, .9], [.1, .9], [.5, .5]]; row.tour_ground = []; for (const [a, b] of spots) { await ev(([a, b]) => { const w = __app.game.world; __app.view.rig.focus(w.x0 + w.w * a, w.y0 + w.h * b, { animate: false, dist: 90 }); }, [a, b]); await nap(6000); row.tour_ground.push(await ev(() => __app.view.terrain.chunks.filter(Boolean).length)); if (o.shots) await page.screenshot({ path: join(o.shots, `${land}-${built}${o.phone ? '-phone' : ''}-tour-${a}-${b}.png`) }); } row.tour_ground = row.tour_ground.join('/');
      } await nap(500); row.heap_after = await heap(); row.rss_after = await rss(); row.server_top = MB(top); /* the server lives in this process: one case at a time for these two */ row.year = await ev(() => __app.game.state.year);
    }
    row.errors = errors.length ? errors.slice(0, 3).join(' | ') : ''; rows.push(row); await ctx.close(); if (!o.json) console.error(JSON.stringify(row));
  }
} finally { await browser.close(); await srv.close(); rmSync(dir, { recursive: true, force: true }); }
if (o.json) console.log(JSON.stringify(rows)); else for (const k of Object.keys(rows.find(r => r.heap) || rows[0])) console.log(k.padEnd(20), ...rows.map(r => String(r[k] ?? '').padStart(14)));
process.exit(0);

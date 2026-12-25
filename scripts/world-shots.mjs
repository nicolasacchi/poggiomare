// World pictures in the real renderer: node scripts/world-shots.mjs <port>  (rivers, a tunnel, bridges, shore buildings)
import { chromium } from 'playwright';
const port = process.argv[2], b = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--use-angle=gl', '--enable-gpu', '--ignore-gpu-blocklist'] });
const shot = async (name, q, steps) => {
  const p = await b.newPage({ viewport: { width: 1280, height: 800 } }); p.on('pageerror', e => console.log('ERR', String(e))); p.on('console', m => m.type() === 'error' && console.log('CONSOLE', m.text().slice(0, 300)));
  await p.goto(`http://localhost:${port}/render_harness.html?${q}`); await p.waitForFunction('window.__ready', null, { timeout: 60000 });
  for (const [k, js] of steps.entries()) { const r = await p.evaluate(js); if (r !== undefined && r !== null) console.log(name, k, JSON.stringify(r)); await p.waitForTimeout(1500); await p.screenshot({ path: `shots/world-${name}${k}.png` }); }
  await p.close();
};
await Promise.all([
  shot('river', 'size=large&seed=13&demo=0&river=2&speed=0', ['__view.focus(75,90); void 0', '__view.focus(90,70); __view.zoomBy(2.2,640,400); void 0', '__view.focus(66,108); void 0']),
  shot('build', 'size=medium&seed=4&demo=0&river=1&speed=0&year=2060', [`(() => { const g = __game, w = g.world, n = w.size, out = [];
    for (let y = 8; y < n - 8 && out.length < 1; y++) for (let x = 8; x < n - 8 && out.length < 1; x++) for (const [dx, dy] of [[1, 0], [0, 1]]) { const p = g.preview({ tool: 'tunnel', x0: x, y0: y, x1: x + dx * 3, y1: y + dy * 3 }); if (p.ok && p.tiles.length > 5 && p.tiles.length < 14) { const a = p.tiles[0], z = p.tiles.at(-1); g.exec({ tool: 'tunnel', x0: x, y0: y, x1: x + dx * 3, y1: y + dy * 3 }); g.exec({ tool: 'road', x0: a.x - dx * 5, y0: a.y - dy * 5, x1: a.x - dx, y1: a.y - dy }); g.exec({ tool: 'road', x0: z.x + dx, y0: z.y + dy, x1: z.x + dx * 5, y1: z.y + dy * 5 }); const t = g.exec({ tool: 'tram', x0: a.x - dx * 5, y0: a.y - dy * 5, x1: z.x + dx * 5, y1: z.y + dy * 5 }); out.push([a, z, t.error]); __view.focus((a.x + z.x) / 2, (a.y + z.y) / 2); __view.zoomBy(3, 640, 400); break; } } return out; })()`,
  `(() => { const g = __game, w = g.world, n = w.size, done = []; let k = 0; const T = ['p_marina', 'pp_tidal', 'p_beach', 't_ferry', 'w_desal']; for (let i = 0; i < n * n && k < 5; i++) { const x = i % n, y = i / n | 0; if (done.some(d => Math.hypot(d[1] - x, d[2] - y) < 5)) continue; if (g.exec({ tool: 'b_' + T[k], x0: x, y0: y }).ok) done.push([T[k++], x, y]); } const d = done[1]; __view.focus(d[1], d[2]); return done; })()`,
  `(() => { const g = __game, w = g.world, n = w.size, out = []; for (let y = 8; y < n - 8 && !out.length; y++) for (let x = 10; x < n - 10 && !out.length; x++) if (w.water[y * n + x] === 2 && w.water[y * n + x - 1] === 0) { const r = g.exec({ tool: 'road', x0: x - 5, y0: y, x1: x + 9, y1: y }); if (r.ok) { g.exec({ tool: 'rail', x0: x - 5, y0: y + 3, x1: x + 9, y1: y + 3 }); out.push([x, y, r.cost]); __view.focus(x, y); } } return out; })()`]),
]);
await b.close();

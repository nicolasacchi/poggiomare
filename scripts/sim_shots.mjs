// Pictures of the demo city. usage: node scripts/sim_shots.mjs <port> [size=large] [seed=7] [year=2000]
import { chromium } from 'playwright';
const [port, size = 'large', seed = '7', year = '2000'] = process.argv.slice(2);
const b = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--use-angle=gl', '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage(), errs = []; p.on('pageerror', e => errs.push(String(e))); p.on('console', m => m.type() === 'error' && errs.push(m.text()));
await p.goto(`http://127.0.0.1:${port}/?demo=1&seed=${seed}&size=${size}&year=${year}`);
await p.waitForSelector('html[data-ready]', { state: 'attached', timeout: 90000 }); await p.waitForTimeout(3000);
await p.evaluate(() => window.__view.setTimeOfDay(11)); await p.waitForTimeout(800); await p.screenshot({ path: 'shots/sim-demo-mid.png' });
await p.evaluate(() => window.__view.zoomBy(0.3, innerWidth / 2, innerHeight / 2)); await p.waitForTimeout(2000); await p.screenshot({ path: 'shots/sim-demo-far.png' });
await p.evaluate(() => window.__view.zoomBy(8, innerWidth / 2, innerHeight / 2)); await p.waitForTimeout(2000); await p.screenshot({ path: 'shots/sim-demo-near.png' });
console.log('errors', errs.length, errs.slice(0, 4)); await b.close();

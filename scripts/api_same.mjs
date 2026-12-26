// One list of commands, two worlds: played without a window in Node, then in the real page in Chromium with the picture running. The two saves must be equal.
// Usage: node scripts/api_same.mjs [goal]
import { createServer } from 'vite';
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import { CityApi } from '../src/api/index.js';
import { playMayor } from './api_player.mjs';
const start = { size: 'small', seed: 'gemelle', year: 1950, name: 'Gemelle' }, api = new CityApi(null, { actor: 'copione' }); let browser, vite, code = 1;
await api.call('new_game', { ...start, empty: true }); await api.call('set_option', { option: 'autoBudget', value: true }); // otherwise January stops to show the books to the person
const r = await playMayor((n, i) => api.call(n, i), { goal: +(process.argv[2] || 1500), hold: 0, years: 5, start: null }); api.game.refreshUtilities();
// what belongs to the page alone: where the camera is, which copy this is, how fast the clock runs
const bare = o => { const c = JSON.parse(JSON.stringify(o)); delete c.state.camera; delete c.state.cityId; delete c.state.speed; return c; }, here = bare(api.game.save()); console.log(`${r.sent.length} comandi, ${r.population} abitanti, ${r.date.day}/${r.date.month}/${r.date.year}`);
try {
  vite = await createServer({ root: fileURLToPath(new URL('..', import.meta.url)), server: { host: '127.0.0.1', port: 5390, hmr: false, watch: null }, logLevel: 'error' }); await vite.listen();
  browser = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--use-angle=gl', '--enable-gpu', '--ignore-gpu-blocklist'] }); const page = await browser.newPage({ viewport: { width: 900, height: 600 } }); await page.goto(`http://127.0.0.1:${vite.httpServer.address().port}/?quality=low`); await page.waitForFunction(() => document.documentElement.dataset.ready === '1' && window.__app, null, { timeout: 120000 });
  const there = await page.evaluate(async ({ start, sent }) => {
    const app = window.__app, m = await import('/src/ui/remote.js'), R = m.installRemote(app); await app.start({ ...start, terrain: undefined, difficulty: 'normal', sandbox: false, settle: false }, { tutorial: false }); app.setSpeed(0); await R.enable(true); R.prefer('level', 'act'); R.prefer('limit', null); const bad = [];
    for (const [n, i] of [['set_option', { option: 'autoBudget', value: true }], ...sent]) { const q = await window.poggiomare.call(n, i); if (!q.ok || q.pending) bad.push([n, i, q.error?.message || 'in attesa']); } app.game.refreshUtilities(); return { save: JSON.parse(JSON.stringify(app.game.save())), bad };
  }, { start, sent: r.sent }); const page2 = bare(there.save), odd = []; let ulp = 0; // Math.exp and pow differ in the last binary digit between the engine of Node and the one of the browser
  const walk = (a, b, p) => { if (a === b) return; if (typeof a === 'number' && typeof b === 'number' && Math.abs(a - b) <= Math.abs(a) * 1e-11) { ulp++; return; } if (odd.length > 12) return; if (a && b && typeof a === 'object' && typeof b === 'object') { for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) walk(a[k], b[k], `${p}.${k}`); return; } odd.push(`${p}: ${JSON.stringify(a)?.slice(0, 80)} / ${JSON.stringify(b)?.slice(0, 80)}`); }; walk(here, page2, '');
  if (there.bad.length) console.log('rifiutati nella pagina:', JSON.stringify(there.bad.slice(0, 5)), 'in Node:', JSON.stringify(r.refused)); console.log(odd.length ? `DIVERSE\n${odd.join('\n')}` : `uguali: ${JSON.stringify(here).length} caratteri di salvataggio, ${ulp} numeri diversi solo nell'ultima cifra binaria`); code = odd.length ? 1 : 0;
} catch (e) { console.error(e); } finally { await browser?.close(); await vite?.close(); }
process.exit(code);

// node scripts/render_modern_shot.mjs <port> <jobs.json|-> : drives render_modern.html. A job: { q, vp, dpr, steps: [{ js, wait, name }] }. Pictures go to shots/.
import { chromium } from 'playwright'; import fs from 'node:fs';
const [port, file] = process.argv.slice(2), jobs = JSON.parse(fs.readFileSync(file === '-' ? 0 : file, 'utf8')), b = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--use-angle=gl', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-precise-memory-info', '--js-flags=--expose-gc'] });
try { for (const s of jobs) {
  const p = await b.newPage({ viewport: s.vp || { width: 1200, height: 800 }, deviceScaleFactor: s.dpr || 1 }), seen = new Set(), say = t => { t = String(t).slice(0, 1500); if (!seen.has(t)) { seen.add(t); console.log(t); } }; p.on('console', m => { if (['error', 'warning'].includes(m.type())) say(m.type() + ' ' + m.text()); }); p.on('pageerror', e => say('PAGEERROR ' + (e.stack || e)));
  await p.goto(`http://localhost:${port}/render_modern.html?${s.q || ''}`); try { await p.waitForFunction('window.__ready', null, { timeout: 90000 }); } catch { console.log('not ready'); }
  for (const t of s.steps) { if (t.js) { const r = await p.evaluate(t.js); if (r !== undefined && r !== null) console.log(t.name || '', JSON.stringify(r)); } await p.waitForTimeout(t.wait ?? 700); if (t.name) await p.screenshot({ path: `shots/${t.name}.png` }); } await p.close();
} } finally { await b.close(); }

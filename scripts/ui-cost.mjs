// Usage: node scripts/ui-cost.mjs. Median main-thread cost of each interface job on a big city, clock stopped, so that it does not depend on frame rate.
import { chromium } from 'playwright'; import { createServer } from 'vite';
const srv = await createServer({ server: { port: 5360, strictPort: false, hmr: false, watch: null }, logLevel: 'error' }); await srv.listen(); const br = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--use-angle=gl', '--enable-gpu', '--ignore-gpu-blocklist'] }), p = await br.newPage({ viewport: { width: 1440, height: 900 } });
await p.goto(srv.resolvedUrls.local[0] + '?demo=1&seed=42&size=large&quality=low'); await p.waitForSelector('html[data-ready]', { timeout: 240000 }); await p.waitForTimeout(1500);
console.log(await p.evaluate(async () => {
  const a = window.__app, out = {}, med = (n, f, pre) => { const t = []; for (let i = 0; i < n; i++) { pre?.(i); const s = performance.now(); f(i); t.push(performance.now() - s); } t.sort((x, y) => x - y); return `${t[n >> 1].toFixed(2)} ms, 90% sotto ${t[(n * 0.9) | 0].toFixed(2)}`; }, stale = () => { if (a.hud.base) a.hud.base.at = -1e9; };
  a.setSpeed(0); a.hud.paint(); out['HUD, niente di nuovo'] = med(80, () => a.hud.update()); out['HUD, giorno nuovo'] = med(80, () => a.hud.update(), i => { a.game.state.day = 1 + i % 28; a.game.state.funds += 13; });
  out['minimappa ridipinta'] = med(40, () => a.hud.paint(), stale); a.overlay = 'traffic'; out['minimappa, traffico'] = med(40, () => a.hud.paint(), stale); a.overlay = 'none'; out['minimappa, sola cornice'] = med(40, () => a.hud.paint());
  for (const id of ['stats', 'budget', 'advisors', 'menu']) { await a.windows.show(id); await new Promise(r => setTimeout(r, 200)); const w = a.windows.open.get(id); out['finestra ' + id] = med(20, () => { w.def.refresh ? w.def.refresh(w) : a.windows.render(w, true); w.el.offsetHeight; }); if (w.def.refresh) out['finestra ' + id + ', rifatta'] = med(20, () => { a.windows.render(w); w.el.offsetHeight; }); a.windows.closeAll(); }
  return out;
})); await br.close(); await srv.close();

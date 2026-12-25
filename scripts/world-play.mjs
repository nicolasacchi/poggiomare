// Lays every kind of way with real mouse drags on a prepared site and photographs it: node scripts/world-play.mjs [seed]
import { chromium } from 'playwright'; import { createServer } from 'vite'; import { mkdirSync } from 'node:fs';
mkdirSync('shots', { recursive: true });
const srv = await createServer({ server: { port: 5470, strictPort: false, hmr: false, watch: null }, logLevel: 'error' }); await srv.listen();
const b = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--use-angle=gl', '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1440, height: 900 } }), errs = []; p.on('pageerror', e => errs.push(String(e))); p.on('console', m => m.type() === 'error' && errs.push(m.text().slice(0, 300)));
await p.goto(`${srv.resolvedUrls.local[0]}?autostart=1&seed=${process.argv[2] || 5}&size=medium`); await p.waitForSelector('html[data-ready]', { timeout: 60000 });
const ev = (f, a) => p.evaluate(f, a), S = ms => p.waitForTimeout(ms); let n = 0;
const o = await ev(() => { // a level stage of 40 x 26 tiles with a river and a hill, made with the game's own tools
  const g = __game, w = g.world; g.state.year = 2060; g.state.funds = 1e7; g.state.settings.disasters = false; __app.setSpeed(0); __app.tutorial?.stop?.(); document.querySelector('.tutor')?.remove(); __view.setTimeOfDay(11);
  let best = null; for (let y = 4; y < w.size - 30; y += 2) for (let x = 4; x < w.size - 44; x += 2) { let bad = 0; for (let j = 0; j < 26; j += 2) for (let i = 0; i < 40; i += 2) bad += w.water[w.idx(x + i, y + j)] ? 9 : w.isFlat(x + i, y + j) ? 0 : 1; if (!best || bad < best.bad) best = { x, y, bad }; }
  const { x, y } = best, ex = c => { const r = g.exec(c); if (!r.ok) console.warn(JSON.stringify(c), r.error); return r; };
  ex({ tool: 'level', x0: x, y0: y, x1: x + 39, y1: y + 25 }); g.world.trees.fill(0); ex({ tool: 'water', points: Array.from({ length: 27 }, (_, k) => [x + 24, y + k]).slice(0, 26), x0: x + 24, y0: y, radius: 1 });
  for (let k = 0; k < 4; k++) ex({ tool: 'raise', points: [[x + 32, y + 3], [x + 32, y + 5]], x0: x + 32, y0: y + 4, radius: 1 }); return best;
});
const at = (x, y) => ev(([x, y]) => { const q = __view.worldToScreen(x + 0.5, y + 0.5); return { x: q.x, y: q.y, free: document.elementFromPoint(q.x, q.y)?.id === 'gl' }; }, [o.x + x, o.y + y]);
const look = async (x, y, z) => { await ev(([x, y, z]) => { __view.focus(x, y); __view.rig.goal.d = z; }, [o.x + x, o.y + y, z]); await S(1300); };
const shot = async (t, ...l) => { if (l.length) await look(...l); await p.mouse.move(1200, 120); await S(900); await p.screenshot({ path: `shots/wplay-${String(++n).padStart(2, '0')}-${t}.png` }); };
const draw = async (tool, x0, y0, x1 = x0, y1 = y0) => {
  await ev(t => __app.setTool(t), tool); let A, B; for (const z of [12, 26, 42, 60, 85, 110]) { A = await at(x0, y0); B = await at(x1, y1); if (A.free && B.free) break; await look((x0 + x1) / 2, (y0 + y1) / 2, z); } if (!A.free || !B.free) { console.log('NASCOSTO', tool, A, B); return; }
  const f = await ev(() => __game.state.funds); await p.mouse.move(A.x, A.y); await p.mouse.down(); await p.mouse.move(B.x, B.y, { steps: 6 }); await S(120); const r = await ev(() => { const r = __app.input.last; return { ok: r?.ok, error: r?.error, warning: r?.warning }; }); await p.mouse.up(); await S(120);
  const spent = f - await ev(() => __game.state.funds); console.log(spent > 0 ? 'ok  ' : 'NO  ', tool, `${x0},${y0} > ${x1},${y1}`, 'ƒ', spent, r.error || '', r.warning || '');
};
await look(19, 12, 34);
await draw('road', 2, 6, 36, 6); await draw('road', 8, 1, 8, 22); await draw('road', 16, 2, 16, 21); await draw('highway', 1, 11, 38, 11); await draw('ramp', 9, 10); await draw('ramp', 7, 12); await draw('ramp', 15, 10); await draw('ramp', 17, 12); await shot('strade', 14, 11, 26);
await draw('rail', 1, 17, 37, 17); await draw('b_t_rail', 12, 15); await draw('tram', 2, 6, 20, 6); await draw('bike', 16, 2, 16, 21); await draw('b_pp_gas', 1, 21); await draw('wire', 4, 2, 4, 21); await draw('wire', 2, 21, 12, 15); await draw('wire', 19, 21, 30, 21); await shot('ferrovia', 14, 14, 26);
await draw('tunnel', 26, 3, 38, 3); await draw('road', 33, 9, 33, 20); await draw('road', 33, 20, 20, 20); await look(31, 6, 17); await shot('galleria'); await look(24, 12, 17); await shot('ponti'); await look(12, 11, 15); await shot('svincoli'); await look(13, 16, 13); await shot('passaggi');
await look(19, 12, 34); await draw('metro', 5, 14, 30, 14); await draw('metro', 12, 3, 12, 20); await draw('pipe', 2, 8, 30, 8); await draw('pipe', 20, 3, 20, 22); await shot('sottosuolo', 16, 12, 34); await draw('b_t_metro', 12, 8); await draw('b_t_metro', 18, 14); await draw('b_t_junction', 12, 18); await draw('b_w_pump', 21, 9); await shot('stazioni', 16, 12, 28);
await ev(() => { __app.setTool(null); __app.setUnderground(false); }); await look(14, 14, 14); await shot('stazioni-superficie');
await ev(() => __app.setUnderground(true)); await shot('stazioni-sotto');
console.log('annulla:', await ev(() => { let k = 0; while (__game.undo()) k++; return k; })); await S(800); await ev(() => __app.setUnderground(false)); await look(19, 12, 34); await shot('annullato');
console.log('errori', errs.length, errs.slice(0, 5)); await b.close(); await srv.close(); process.exit(0);

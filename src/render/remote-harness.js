// Developer bench: a city that lives on the server, drawn by the real renderer and nothing else of the interface. It is not part of the built game.
//   /remote_harness.html?city=ID&quality=high      the page must come from the server (or through a proxy to it) and the person must already be known to it
import { View } from './index.js';
import { RemoteGame } from '../ui/remote-game.js';
const q = new URLSearchParams(location.search), game = new RemoteGame({ url: `${location.origin.replace(/^http/, 'ws')}/region/ws`, city: q.get('city') }), seen = window.__seen = {}, spans = window.__spans = [];
window.__game = game; for (const e of ['land', 'replaced', 'disaster', 'link', 'toast', 'undo']) game.on(e, p => { (seen[e] ??= []).push(e === 'land' ? p.side : e === 'disaster' ? p.phase : typeof p === 'object' ? 1 : p); });
await game.ready; const canvas = document.getElementById('c'), view = window.__view = new View(canvas, game, { quality: q.get('quality') || 'high' }); game.on('replaced', () => view.setGame(game));
let last = performance.now(); const loop = t => { const d = t - last; last = t; if (spans.push(d) > 20000) spans.splice(0, 10000); const a = performance.now(); view.update(d); (window.__work ??= []).push(performance.now() - a); const s = view.stats(), w = game.world; document.getElementById('s').textContent = `${s.fps} fps  ${s.drawCalls} dc  ${game.link}  ${w.w} x ${w.h} in ${w.size}`; requestAnimationFrame(loop); };
requestAnimationFrame(loop); addEventListener('resize', () => view.resize()); document.addEventListener('visibilitychange', () => game.visible(!document.hidden)); view.ready.then(() => { window.__ready = true; });

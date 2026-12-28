// The land before the city: it is shaped on the server, with the same tools of the game, and the server checks every step. Until it is founded it waits among the cities and can be taken up again.
import { h, isPhone, slider } from './dom.js';
import { randomSeed } from './title.js';
export function landEditor(app) {
  const g = app.game, note = h('small', { 'aria-live': 'polite' }), subs = []; let busy = false, timer = 0;
  const land = () => { const w = g.world; let n = 0; for (let y = w.y0; y < w.y1; y++) for (let x = w.x0; x < w.x1; x++) if (!w.water[y * w.size + x]) n++; note.textContent = `Terraferma ${Math.round(n / (w.w * w.h) * 100)}%. Tutto è gratuito finché non fondi la città.`; if (document.activeElement !== sea.input) sea.set(w.seaLevel); app.hud.paint(true); };
  const later = () => { clearTimeout(timer); timer = setTimeout(land, 120); }, ask = async (input, cue) => { if (busy) return; busy = true; el.setAttribute('aria-busy', 'true'); try { await app.act('land', input, { cue }); } finally { busy = false; el.removeAttribute('aria-busy'); } };
  const sea = slider({ label: 'Livello del mare', min: 0, max: 12, value: g.world.seaLevel, onChange: level => ask({ action: 'sea_level', level }, 'water') }), b = (t, f, c = '') => h('button', { type: 'button', class: 'btn ' + c, onclick: f }, t);
  const leave = async () => { const id = app.city, keep = await app.windows.confirm({ title: 'Lasciare la terra a metà?', text: 'Resta fra le tue città: potrai riprenderla da dove sei.', ok: 'Lascia e torna al titolo', cancel: 'Resta qui' }); if (keep && app.city === id) app.toTitle(true); };
  const el = h('div', { id: 'editorbar', class: 'paper' }, h('div', { class: 'ed-txt' }, h('b', null, 'Modella il terreno'), note), sea, b('Rigenera', () => ask({ action: 'regenerate', seed: String(randomSeed()) }, 'build')), b('Esci', leave), b('Fonda la città', () => ask({ action: 'found' }), 'btn-main'));
  for (const e of ['terrain', 'tiles', 'replaced']) subs.push(g.on(e, later)); app.ui.append(el); land(); app.palette.visible(true); app.setTool('raise'); if (!isPhone()) app.palette.show('terrain'); return { close() { clearTimeout(timer); subs.splice(0).forEach(f => f()); el.remove(); } };
}

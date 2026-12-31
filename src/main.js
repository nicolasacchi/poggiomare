import './ui/styles.css';
import { h } from './ui/dom.js';
function page(title, text, act, label, role = 'alert') { document.body.append(h('div', { class: 'fatal', role }, h('h1', null, title), h('p', { class: 'lead' }, text), h('p', null, h('button', { type: 'button', class: 'btn btn-main', onclick: act }, label)))); }
const fatal = (title, text) => page(title, text, () => location.reload(), 'Ricarica');
function hasWebGL() { try { const c = document.createElement('canvas'), g = c.getContext('webgl2'); g?.getExtension('WEBGL_lose_context')?.loseContext(); return !!g; } catch { return false; } }
async function boot() {
  if (new URLSearchParams(location.search).has('accesso')) { // the tab where the login was renewed: the city is open in the other one
    history.replaceState(null, '', './'); page('Accesso rinnovato', 'Torna alla scheda della tua città: si ricollega da sola.', () => { window.close(); setTimeout(() => location.reload(), 300); }, 'Chiudi questa scheda', 'status'); return;
  }
  if (!hasWebGL()) { fatal('Qui la mappa non si può disegnare', 'Il browser non offre WebGL 2. Aggiornalo o attiva l’accelerazione grafica, poi ricarica.'); return; }
  const [{ App }, { readHash }] = await Promise.all([import('./ui/app.js'), import('./ui/server.js')]), hash = readHash(location.hash); if (location.hash) history.replaceState(null, '', location.pathname + location.search); // a code is used once and does not stay in the address
  const app = window.__app = new App(), q = new URLSearchParams(location.search);
  if (['low', 'medium', 'high', 'auto'].includes(q.get('quality'))) { app.settings.quality = q.get('quality'); app.applySettings(false); }
  await app.begin(hash);
  if (app.server.state === 'ready' && (q.get('autostart') === '1' || q.get('demo') === '1')) { // for whoever tries the game out: a city founded at once
    history.replaceState(null, '', location.pathname); await Promise.all([app.engine(), app.windows.load()]); const demo = q.get('demo') === '1', size = ['small', 'medium', 'large'].includes(q.get('size')) ? q.get('size') : 'medium';
    await app.found({ seed: q.get('seed') ?? '42', size, year: +q.get('year') || (demo ? 2008 : 1949), difficulty: 'normal', name: 'Poggiomare', mayor: 'Sindaco', ...(demo ? { sandbox: true, demo: true } : {}) }, { tutorial: false });
  }
  document.documentElement.dataset.ready = '1';
}
const started = boot().catch(e => { console.error(e); fatal('Il gioco non è partito', 'Qualcosa si è rotto durante l’avvio. Le città sono al sicuro sul server.'); });
// The installed page: its worker comes after the title, so that it takes nothing from it, and keeps the rest of the game when a city is open and quiet. Not where the traffic is counted.
if ('serviceWorker' in navigator && import.meta.env.PROD) started.then(() => window.__app?.windows.load().catch(() => {})).then(async () => {
  const sw = navigator.serviceWorker; await sw.register('./sw.js').catch(e => console.warn('pagina installata non disponibile', e)); const app = window.__app; if (!app || navigator.connection?.saveData) return; const { whenQuiet } = await import('./ui/late.js');
  let asked = false; const ask = () => { if (!asked && app.game) whenQuiet(app, () => !asked && !!app.game, () => setTimeout(() => { asked = true; sw.ready.then(r => r.active?.postMessage('others')); }, 5000)); }; app.on('game', ask); ask();
});

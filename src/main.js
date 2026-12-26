import './ui/styles.css';
import { h } from './ui/dom.js';
function fatal(title, text) {
  document.body.append(h('div', { class: 'fatal', role: 'alert' }, h('h1', null, title), h('p', { class: 'lead' }, text), h('p', null, h('button', { type: 'button', class: 'btn btn-main', onclick: () => location.reload() }, 'Ricarica'))));
}
function hasWebGL() { try { const c = document.createElement('canvas'), g = c.getContext('webgl2'); g?.getExtension('WEBGL_lose_context')?.loseContext(); return !!g; } catch { return false; } }
async function boot() {
  if (new URLSearchParams(location.search).has('accesso')) { // the tab where the login of the gulf was renewed: the town is open in the other one
    history.replaceState(null, '', './'); document.body.append(h('div', { class: 'fatal', role: 'status' }, h('h1', null, 'Accesso rinnovato'), h('p', { class: 'lead' }, 'Torna alla scheda della tua città: si ricollega da sola.'), h('p', null, h('button', { type: 'button', class: 'btn btn-main', onclick: () => { window.close(); setTimeout(() => location.reload(), 300); } }, 'Chiudi questa scheda')))); return;
  }
  if (!hasWebGL()) { fatal('Qui la mappa non si può disegnare', 'Il browser non offre WebGL 2. Aggiornalo o attiva l’accelerazione grafica, poi ricarica.'); return; }
  const { App } = await import('./ui/app.js'), app = window.__app = new App(), q = new URLSearchParams(location.search);
  import('./ui/remote.js').then(m => m.installRemote(app)).catch(e => console.warn('comando esterno non disponibile', e));
  if (['low', 'medium', 'high', 'auto'].includes(q.get('quality'))) { app.settings.quality = q.get('quality'); app.applySettings(false); }
  if (q.get('autostart') === '1' || q.get('demo') === '1') {
    await Promise.all([app.engine(), app.windows.load()]);
    const { seedFrom } = await import('./ui/title.js'), size = ['small', 'medium', 'large'].includes(q.get('size')) ? q.get('size') : 'medium', demo = q.get('demo') === '1';
    await app.start({ seed: seedFrom(q.get('seed') ?? '42'), size, year: +q.get('year') || (demo ? 2008 : 1949), difficulty: 'normal', name: 'Poggiomare', mayor: 'Sindaco', sandbox: demo, terrain: {} }, { tutorial: false, prepare: demo ? (async g => { const { raise } = await import('./ui/demos.js'); await raise(app.loader, g); }) : null });
  }
  document.documentElement.dataset.ready = '1';
}
boot().catch(e => { console.error(e); fatal('Il gioco non è partito', 'Qualcosa si è rotto durante l’avvio. Le città salvate sono al sicuro.'); });
if ('serviceWorker' in navigator && import.meta.env.PROD) addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(e => console.warn('uso offline non disponibile', e)));

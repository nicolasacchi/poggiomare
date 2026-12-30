// Towns already built, to look around or to play from there: the list, and how one is asked of the server.
import { h } from './dom.js';
import { nameFor } from './mayor.js';
export const DEMOS = [
  { id: 'novecento', year: 1998, name: 'Fine secolo', text: 'Un porto, le colline e i primi grandi palazzi. Tutti i servizi sono in piedi, il traffico pure.' },
  { id: 'oggi', year: 2036, name: 'Città di oggi', text: 'Accumulatori, sale dati, auto con la spina e affitti che corrono. Scegli una persona e seguila per un giorno.' },
];
/** Opens one of them: the server builds it, and it stays among my cities. Money has no limits there: it is a place to try things. */
export async function openDemo(app, d) {
  if (!(await app.found({ seed: '42', size: 'medium', year: d.year, difficulty: 'normal', name: 'Poggiomare', mayor: nameFor(app, 42), sandbox: true, demo: true }, { tutorial: false }))) return false;
  app.toast({ slot: 'clock', text: 'Qui la cassa è senza fondo: guarda, prova, cambia. Il calendario è fermo.', tone: 'good', ms: 14000, action: d.id === 'oggi' ? 'Città di oggi' : 'Avvia', onAction: () => (d.id === 'oggi' ? app.windows.show('today') : app.setSpeed(1)) }); return true;
}
export function defineDemos(app) {
  const W = app.windows; let busy = false;
  W.define('demos', { title: 'Città pronte', icon: 'hourcity', modal: true, width: 560, build: b => b.append(h('p', null, 'Per farsi un’idea, o per cominciare da una città grande con fondi illimitati. Resta fra le tue città finché non la cancelli.'), h('div', { class: 'demos' }, DEMOS.map(d => h('button', { type: 'button', class: 'demo-card', 'data-k': 'demo-' + d.id, onclick: async () => { if (busy) return; busy = true; W.close('demos', false); app.audio.play('fanfare'); try { await openDemo(app, d); } finally { busy = false; } } }, h('span', { class: 'yr' }, String(d.year)), h('b', null, d.name), h('small', null, d.text))))) });
}

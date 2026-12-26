// Towns already built, to look around or to play from there: the list, and how one is opened behind the progress page.
import { h } from './dom.js';
export const DEMOS = [
  { id: 'novecento', year: 1998, name: 'Fine secolo', text: 'Un porto, le colline e i primi grandi palazzi. Tutti i servizi sono in piedi, il traffico pure.' },
  { id: 'oggi', year: 2036, name: 'Città di oggi', text: 'Accumulatori, sale dati, auto con la spina e affitti che corrono. Scegli una persona e seguila per un giorno.' },
];
/** Builds the town a slice at a time, so that the bar moves and the page never seems stuck; then lets two months go by. */
export async function raise(L, game, days = 60) {
  const { demoCitySteps } = await import('../core/demo.js'), work = demoCitySteps(game); let from = performance.now();
  for (let r = work.next(); !r.done; r = work.next()) if (performance.now() - from > 40) { await L.step(0.12 + 0.2 * r.value.part, r.value.text); from = performance.now(); }
  for (let d = 0; d < days; d += 4) { await L.step(0.32 + 0.08 * d / days, 'La gente si sistema'); game.runDays(4); }
}
/** Opens one of them. Money has no limits there: it is a place to try things. */
export async function openDemo(app, d) {
  const g = await app.start({ seed: 42, size: 'medium', year: d.year, difficulty: 'normal', name: 'Poggiomare', mayor: 'Sindaco', sandbox: true, terrain: {} }, { tutorial: false, prepare: async game => {
    await raise(app.loader, game);
  } });
  if (g) { g.setSpeed(0); app.hud.update(); app.toast({ slot: 'clock', text: 'Qui la cassa è senza fondo: guarda, prova, cambia. Il calendario è fermo.', tone: 'good', ms: 14000, action: d.id === 'oggi' ? 'Città di oggi' : 'Avvia', onAction: () => (d.id === 'oggi' ? app.windows.show('today') : app.setSpeed(1)) }); } return g;
}
export function defineDemos(app) {
  const W = app.windows; let busy = false;
  W.define('demos', { title: 'Città pronte', icon: 'hourcity', modal: true, width: 560, build: b => b.append(h('p', null, 'Per farsi un’idea, o per cominciare da una città grande con fondi illimitati.'), h('div', { class: 'demos' }, DEMOS.map(d => h('button', { type: 'button', class: 'demo-card', 'data-k': 'demo-' + d.id, onclick: async () => { if (busy) return; busy = true; W.close('demos', false); app.audio.play('fanfare'); try { await openDemo(app, d); } catch (e) { console.warn(e); app.toast({ text: 'Questa città non si è aperta. Riprova.', tone: 'bad' }); } finally { busy = false; } } }, h('span', { class: 'yr' }, String(d.year)), h('b', null, d.name), h('small', null, d.text))))) });
}

// The registers of a city, fetched while it opens. Those the title page needs are in title.js.
import { money } from './money.js'; import { city } from './city.js'; import { places } from './places.js'; import { opere } from './opere.js';
import { today } from '../modern/index.js';
import { installGulf } from '../region/index.js';
import { council } from '../council/index.js';
import { cityLife } from '../life/city.js';
import { part } from '../late.js';
import { api } from '../bridge.js';
import { rubbish, lead } from '../rubbish.js';
import { steady, darkWords, tellCut } from '../power.js';
import { once } from '../modern/today.js';
export function registerPanels(app) {
  let day = -1, last = null, of = null; app.hud.goals = g => { const s = g.state; if (of !== g || day !== s.totalDays) { of = g; day = s.totalDays; const l = s.scenario.goals; last = [l.filter(q => api.goal(g, q).done).length, l.length]; } return last; };
  // What blocks the whole town, or makes people lose patience, said on the map: looked up every few days and right after each job, never while the guide is speaking or an emergency is on.
  // The number of buildings in the dark is rounded, and goes down only when it has lasted or when a job has been done.
  let mark = '', town = null, word = '', off = null; app.on('exec', () => { mark = ''; off = null; }); tellCut(app, once); app.hud.trouble = g => {
    const s = g.state; if (app.tutorial.el || app.editing || s.over || s.disasters.length || g.utilitiesPending) return town === g && !app.tutorial.el ? word : ''; const m = (s.totalDays / 5 | 0) + '|' + app.game.canUndo(); if (town === g && m === mark) return word;
    if (town !== g) off = null; town = g; mark = m; if (!s.population && s.totalDays <= 20) return word = '';
    const first = api.whyCity(g).items.find(q => q.state === 'bad'), dark = first?.id === 'loose'; off = steady(dark ? first.n : 0, s.totalDays, off); word = (first && !dark ? first.title : darkWords(off.n)) || (s.commissioner ? api.mandateLeft(g.sim) > 1 ? `Commissario: ${api.mandateLeft(g.sim)} mesi per rialzarsi` : 'La città è commissariata' : '') || (m => (m && !(m.id === 'waste' && rubbish(g)) ? m.title : ''))(api.unrest(g)); return word;
  };
  // One pin about the rubbish, in time to do something: looked up with the same rhythm.
  let when = '', heap = null; app.hud.addPin('waste', g => { const s = g.state, k = `${app.city}/${s.totalDays / 5 | 0}/${s.waste?.capacity}`; if (app.tutorial.el || app.editing || s.over) return null; if (k !== when && !s.disasters.length) { when = k; const r = rubbish(g); heap = r && { icon: 'bin', text: r.title, title: r.text, bad: r.state === 'bad', act: () => lead(app) }; } return heap; });
  for (const reg of [money, city, places, opere, today, council, installGulf, cityLife]) reg(app);
  const from = part(() => import('./help.js').then(m => m.help(app))); app.windows.define('help', { title: 'Manuale del buon sindaco', icon: 'help', width: 600, noHelp: true, from }); app.windows.define('why', { title: 'Perché non cresce?', icon: 'lens', width: 440, live: 'live', help: 'zones', from }); // the pages of the handbook are long
  if (app.gulf) { app.gulf.doors = { open: async id => !!(await app.open(id)), visit: (id, meta) => app.visit(id, meta), found: done => app.windows.show('new', { done }), enter: async () => { if (app.playing) await app.status.enter(); else await app.title.ask(); }, look: (x, y) => app.jump(x, y) }; if (app.city) app.gulf.city?.(app.city, app.role); } }

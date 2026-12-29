import { money } from './money.js'; import { city } from './city.js'; import { places } from './places.js'; import { system } from './system.js'; import { server } from './server.js'; import { help } from './help.js'; import { opere } from './opere.js';
import { today } from '../modern/index.js';
import { installGulf } from '../region/index.js';
import { council } from '../council/index.js';
import { life } from '../life/index.js';
import { api } from '../bridge.js';
export function registerPanels(app) {
  let day = -1, last = null, of = null; app.hud.goals = g => { const s = g.state; if (of !== g || day !== s.totalDays) { of = g; day = s.totalDays; const l = s.scenario.goals; last = [l.filter(q => api.goal(g, q).done).length, l.length]; } return last; };
  // What blocks the whole town, or makes people lose patience, said on the map: looked up every few days and right after each job, never while the guide is speaking or an emergency is on.
  let mark = '', town = null, word = ''; app.on('exec', () => { mark = ''; }); app.hud.trouble = g => {
    const s = g.state; if (app.tutorial.el || app.editing || s.over || s.disasters.length || g.utilitiesPending) return town === g && !app.tutorial.el ? word : ''; const m = (s.totalDays / 5 | 0) + '|' + app.game.canUndo(); if (town === g && m === mark) return word;
    town = g; mark = m; word = s.population || s.totalDays > 20 ? api.whyCity(g).items.find(q => q.state === 'bad')?.title || (s.commissioner ? api.mandateLeft(g.sim) > 1 ? `Commissario: ${api.mandateLeft(g.sim)} mesi per rialzarsi` : 'La città è commissariata' : '') || api.unrest(g)?.title || '' : ''; return word;
  };
  for (const reg of [money, city, places, opere, today, system, server, council, installGulf, life, help]) reg(app);
  if (app.gulf) { app.gulf.doors = { open: async id => !!(await app.open(id)), visit: (id, meta) => app.visit(id, meta), found: done => app.windows.show('new', { done }), enter: async () => { if (app.playing) await app.status.enter(); else await app.title.ask(); }, look: (x, y) => app.jump(x, y) }; if (app.city) app.gulf.city?.(app.city, app.role); } }

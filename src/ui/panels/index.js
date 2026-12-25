import { money } from './money.js'; import { city } from './city.js'; import { places } from './places.js'; import { system } from './system.js'; import { help } from './help.js';
import { api } from '../bridge.js';
export function registerPanels(app) {
  let day = -1, last = null, of = null; app.hud.goals = g => { const s = g.state; if (of !== g || day !== s.totalDays) { of = g; day = s.totalDays; const l = s.scenario.goals; last = [l.filter(q => api.goal(g, q).done).length, l.length]; } return last; };
  for (const reg of [money, city, places, system, help]) reg(app); }

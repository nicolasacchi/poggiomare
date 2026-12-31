// The window «La cura della città» with its four rows, which come together: each has its file and gives back its own doors.
import { ready } from '../../core/life/index.js';
import * as care from './care.js';
import * as wear from './wear.js';
import * as times from './times.js';
import * as margins from './margins.js';
import * as legality from './legality.js';
const ROWS = { wear, times, margins, legality };
export function install(app) {
  const l = [care.install(app), ...Object.keys(ROWS).filter(ready).map(id => ROWS[id].install(app))].filter(Boolean);
  if (app.overlay === 'legality') queueMicrotask(() => app.emit('overlay', 'legality')); // its map was chosen before this file was here
  return l;
}

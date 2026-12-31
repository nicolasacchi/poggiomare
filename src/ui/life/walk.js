// D - Scendere in strada (docs/VITA.md, 8), seen from outside: the entry, the key, the button in «Ispezione». The street itself is in walk-street.js and render/life/walk.js, fetched together when somebody goes down.
// It changes nothing in the city, so its flag is here.
import { h, btn } from '../dom.js';
import { icon } from '../icons.js';
import { fetched, part } from '../late.js';
export const ready = true;
const street = part(() => Promise.all([import('./walk-street.js'), import('../../render/life/walk.js')]).then(l => l[0]));

export function install(app) {
  let busy = false; const open = async at => { if (busy || !app.playing || app.editing || !app.view || !app.life) return; if (app.stage?.id === 'walk') return app.life.walk?.out(); busy = true; try { const w = app.view.world, r = app.view.rig.goal; const m = await fetched(app, 'walk', street, () => open(at)); if (!m) return; return await new m.Walk(app).open(at || { x: Math.floor(r.x) - w.ox, y: Math.floor(r.z) - w.oy }); } catch (e) { console.warn('walk', e); if (app.stage?.id === 'walk') app.leaveStage(); app.toast({ text: 'Non sono riuscito a scendere in strada. Riprova fra poco.', tone: 'warn', slot: 'walk' }); } finally { busy = false; } };
  // The land has grown or another window of it is shown: the picture has been made again, and who was walking walks on from the same place.
  app.on('replaced', () => { const l = app.life?.walked; if (l?.place && l.city === app.city && !app.stage) { app.life.walked = null; const w = app.view.world; open({ x: l.place.x + w.ox, z: l.place.z + w.oy, yaw: l.place.yaw }); } }); app.on('stage', id => { if (id && app.life) app.life.walked = null; });
  return {
    menu: [{ group: 'La città', id: 'walk', title: 'Scendi in strada', icon: 'walk', run: () => open(), when: () => !app.editing }], guests: ['walk'], keys: { 'shift+KeyJ': () => open() },
    inspect: (x, y) => { if (app.editing) return null; const w = app.view?.world; if (!w) return null; return h('div', { class: 'walk-here' }, btn([icon('walk', 20), 'Scendi qui'], () => open({ x: x - w.ox, y: y - w.oy }), '', { 'data-k': 'walk-here' })); },
    city: () => { if (app.life) app.life.walked = null; },
  };
}

// The contemporary city in the interface: two windows, a part of the inspect window, first-time notes, news of the first building of each kind.
import './modern.css';
import { btn } from '../dom.js';
import { defineToday, once } from './today.js';
import { definePeople } from './people.js';
import { FIRST, RIBBON } from './words.js';
import { MODERN_CUE } from '../../audio/audio.js';
/** Called once by registerPanels. */
export function today(app) {
  defineToday(app); const people = definePeople(app); let off = [];
  app.today = {
    /** For the inspect window: a section, or null. */
    inspect(x, y, w) { try { return people.inspect(x, y, w); } catch (e) { console.warn('dettaglio non disponibile', e); return null; } },
    open: tab => app.windows.show('today', { tab }), button: (tab, label) => btn(label, () => app.windows.show('today', { tab }), 'btn-link', { 'data-k': 'today-' + tab }),
  };
  const listen = g => {
    off.forEach(f => f()); off = [];
    off.push(g.on('modern', e => { if (MODERN_CUE[e.kind] && !g.state.editor) app.audio.play(MODERN_CUE[e.kind]); const q = FIRST[e.kind]; if (!q || once.has('e-' + e.kind)) return; app.hud.later({ key: e.kind, onShow: () => once.add('e-' + e.kind), text: `${e.title}. ${q[1]}`, tone: e.tone === 'bad' ? 'bad' : 'info', ms: 12000, action: 'Vedi', onAction: () => app.today.open(q[0]) }); }));
    off.push(g.on('building', ({ op, b }) => { const q = op === 'add' && RIBBON[b?.type], m = g.sim?.modern; if (!q || !m || g.state.editor) return; let n = 0; for (const o of g.world.buildings.values()) if (o.type === b.type && ++n > 1) return; m.once('primo_' + b.type, 'built', { title: q[0], text: q[1], tone: 'good', x: b.x, y: b.y }); }));
  };
  app.on('game', listen); if (app.game) listen(app.game);
}

// A - Centro storico: how old and how well kept a building looks (docs/VITA.md, 3). create(view) sets view.buildings.lookOf: those bits reach the shader of the buildings in the state of the instance,
// from 32 up, and are read again when the building changes or its tiles do. Nothing is modelled twice: age, care, protection and style are only light and dirt on the walls that are already there.
import { guarded, isOld, stateOf } from '../../core/life/heritage.js';
import { familyOf } from '../../core/life/districts-rules.js';
import { Marks } from './heritage-marks.js';
import { town } from './heritage-tint.js';

/** Bits 0-1 patina, 2 neglected, 3 restored, 4 protected, 5-7 family of style. */
export function lookFor(game, b) {
  const s = game.state, on = s.heritage !== undefined, style = b.variant > 7 ? familyOf(b) << 5 : 0; if (!on && !s.districts?.list.some(d => d.rules?.historic)) return style; const k = stateOf(s, b), kept = guarded(game, b);
  return style | (k === 'neglected' ? 7 : k === 'worn' ? 2 : k === 'old' ? 1 : k === 'restored' ? 8 : isOld(s, b) ? 1 : 0) | (kept ? 16 : 0);
}
class Part {
  constructor(view) { this.v = view; town.game = view.game; view.buildings.lookOf = b => lookFor(view.game, b); this.marks = new Marks(view); this.key = this.sign(); }
  /** What makes the look of many buildings change at once. */
  sign() { const s = this.v.game.state; return `${s.heritage !== undefined}|${(s.districts?.list || []).filter(d => d.rules?.historic).map(d => d.id)}`; }
  again() { const k = this.sign(); if (k === this.key) return; this.key = k; this.v.buildings.refresh(); this.v.pend.fields = true; }
  changed() { this.again(); this.marks.next = 0; } other() { this.again(); }
  tiles(rects) { if (!this.key.endsWith('|')) for (const r of Array.isArray(rects) ? rects : [rects]) this.v.buildings.refresh(r.x0, r.y0, r.x1, r.y1); }
  update(dt) { this.marks.update(dt); }
  dispose() { this.marks.dispose(); if (town.game === this.v.game) town.game = null; }
}
export function create(view) { return view.scene ? new Part(view) : null; }

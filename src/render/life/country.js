// I - Campagna e feste: fields, boats, the days of a feast (docs/VITA2.md, 6). create(view) gives { update, tiles, changed, trim, dispose }, or null: only what is there is called.
import { setMonth } from './country-ground.js';
class Part {
  constructor(view) { this.v = view; }
  update(dt, rig, st) { const s = this.v.game.state; if (s.country && setMonth(s.month + ((s.day ?? 1) - 1) / 30)) this.v.gone = true; }
  dispose() {}
}
export function create(view) { return view.scene ? new Part(view) : null; }

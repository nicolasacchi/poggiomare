// J - Vocazione: signs over the firms on their map and the board with the title at the entrance of the town (docs/VITA2.md, 6). Doors, yards, lorries and people are drawn with the rest of the street: vocation-dress.js.
import { Signs, Welcome } from './vocation-signs.js';
export function create(view) {
  const signs = new Signs(view), welcome = new Welcome(view), of = () => view.game?.state.vocation !== undefined;
  return {
    update(dt, rig, st) { if (!of()) { if (signs.mesh) signs.mesh.visible = false; if (welcome.group) { welcome.clear(); welcome.key = ''; } return; } signs.update(dt); welcome.update(dt, st.hide); },
    changed() { signs.next = 0; welcome.wait = 0; }, trim() { welcome.key = '?'; welcome.wait = 0; }, dispose() { signs.dispose(); welcome.dispose(); },
  };
}

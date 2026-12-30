// Pure, but for tellCut(): how the page speaks about buildings without current, without a number that dances, and the one thing nobody guesses: a street stops the current.
import { NET, ZONE } from '../core/constants.js';
import { eachSet } from '../core/scan.js';

/** Days a smaller number, or none, must last before the pin says so. */
export const WAIT = 45;
const ROUND = [3, 10, 20, 30, 50, 75, 100, 150, 200, 300, 500, 750, 1000, 1500, 2000, 3000, 5000];
/** The round number below n, 0 when there are fewer than three. */
export const roundOff = n => { let r = 0; for (const s of ROUND) if (n >= s) r = s; return r; };
/** What to say on day `day` with n buildings in the dark, having said was ({ n, day }): more at once, less only when it has lasted. n 0: nothing. */
export function steady(n, day, was) { const now = roundOff(n); return !was || now >= was.n || day - was.day >= WAIT || day < was.day ? { n: now, day } : was; }
export const darkWords = n => (n < 3 ? '' : n < 10 ? 'Alcuni edifici sono senza corrente' : `Più di ${n.toLocaleString('it-IT')} edifici sono senza corrente`);

/** A plot in the dark with the current just across the street, or null: { street, dark }, two places; count: how many such plots. box: only there. */
export function streetCut(w, box = null) {
  const n = w.size, at = i => ({ x: i % n, y: (i / n) | 0 }), road = i => w.net[i] & (NET.ROAD | NET.HIGHWAY) && !(w.net[i] & NET.WIRE) && !w.zone[i] && !w.bld[i], live = i => w.powered[i] && (w.zone[i] || w.bld[i] || w.net[i] & NET.WIRE); let out = null, count = 0;
  eachSet(w, w.zone, (i, z) => {
    if (z >= ZONE.PORT || w.powered[i] || w.water[i]) return; const { x, y } = at(i); if (box && (x < box.x0 || x > box.x1 || y < box.y0 || y > box.y1)) return;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (let k = 1; k <= 3; k++) { if (!w.inb(x + dx * k, y + dy * k)) break; const j = (y + dy * k) * n + x + dx * k; if (road(j)) continue; if (k > 1 && live(j)) { count++; out ||= { street: at((y + dy) * n + x + dx), dark: { x, y } }; return; } break; }
  });
  return out && { ...out, count };
}
/** The first time zones drawn beyond a street stay in the dark, a slip says why. Never while the guide speaks: it has its own words for it. */
export function tellCut(app, once) {
  const KEY = 'cut'; let timer = 0; const look = (g, tries) => {
    timer = 0; if (app.game !== g || once.has(KEY) || app.tutorial.el || app.editing || app.visiting) return; if (g.utilitiesPending || g.arriving?.length) { if (tries) timer = setTimeout(look, 1500, g, tries - 1); return; }
    const P = g.state.power, c = P.unserved > 0 && P.demand > P.supply * .98 ? null : streetCut(g.world); if (!c || c.count < 3) return; /* when there is too little for all, the street is not to blame */
    app.hud.later({ key: KEY, text: 'La corrente non attraversa la strada: di là è rimasto buio. Basta un tratto di linea da una parte all’altra.', tone: 'info', ms: 16000, onShow: () => once.add(KEY), action: 'Fammi vedere', onAction: () => { const q = streetCut(app.game.world) || c; app.jump(q.street.x, q.street.y); app.setTool('wire'); } });
  };
  app.on('exec', e => { if (once.has(KEY) || !/^(z_|road|wire|b_pp_)/.test(e.tool?.id || '')) return; clearTimeout(timer); timer = setTimeout(look, 1500, app.game, 4); });
}

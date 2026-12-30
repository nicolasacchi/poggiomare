// J - Vocazioni (docs/vita/J-vocazioni.md, 9): what the council, the list of problems and «Perché non cresce?» say about the trades of the city. One place, so that all of them say the same thing with the same figure.
import { fmt, florins } from '../sim/util.js';
import { P, VOC, VOCATIONS, TRADES, active, chapter, rentPush, workersOf } from './vocation-table.js';
import { suits, waits } from './vocation-view.js';
import * as desk from './desk.js';

const low = k => VOCATIONS[k].name.toLowerCase();
/** Trades that a good part of the city lives on and that do not sell now, the largest first. */
export const slumps = V => VOC.filter(k => V?.v?.[k]?.crisis && V.v[k].lived > P.NOTICED).sort((a, b) => V.v[b].lived - V.v[a].lived);
/** Are the young firms closing for the rent? */
export const dearRent = V => (V?.sum?.shut || 0) > 2 && (V.sum.dear || 0) > V.sum.shut / 2 && V.young?.some(f => f.rent > 1);
/** The trade a quarter of the city lives on, whose first chapter ends within fifteen years, and nobody has decided anything; or null. */
const ending = s => VOC.find(k => { const q = s.vocation.v[k]; return q?.share > .25 && !(q.turn > .3) && !q.stance && chapter(k, 'old', s.year) - chapter(k, 'old', s.year + 15) > .25; }) ?? null;
/** One line for the council, at most two when things go badly. */
export function vocationTips(game, say, { conti, terra }) {
  const s = game.state, V = s.vocation, panel = { panel: 'vocation' }; if (!V?.v) return; const [bad] = slumps(V), g = V.goal, q = g && V.v[g], years = V.from === undefined ? 0 : (s.totalDays - V.from) / 360;
  if (bad) say(conti, V.v[bad].lived > .2 ? 7 : 5, 'bad', `Il mestiere della città non tira: ${low(bad)}. Ci vivono ${fmt(workersOf(V, bad))} persone, e le tasse ne risentono.`, panel);
  const old = ending(s); if (old && old !== bad) say(terra, 5, 'neutral', `Più di un posto su quattro è legato a un mestiere solo, ${low(old)}, e fra quindici anni ${VOCATIONS[old].first} si venderanno molto meno. Conviene pensarci adesso.`, panel);
  if (g && active(s) && years > 5 && q.seed < .2 && !desk.lean(game.sim)) say(terra, 4, 'neutral', `Puntiamo su «${VOCATIONS[g].name}» da ${Math.floor(years)} anni, ma nessuno lo insegna ancora: manca un edificio che faccia da semina.`, panel);
  else if (dearRent(V)) say(terra, 3, 'neutral', `Le imprese giovani chiudono per l’affitto: ${fmt(V.sum.dear)} finora. Un quartiere del mestiere lo abbassa di un quinto.`, panel);
}
/** For the command problems. */
export function vocationProblems(game, add) {
  const s = game.state, V = s.vocation; if (!V?.v) return;
  for (const k of slumps(V).slice(0, 1)) add('vocation_crisis', 22 + Math.min(30, V.v[k].lived * 90), `${VOCATIONS[k].name}: il mestiere della città non tira`, `${VOCATIONS[k].crisis} Ne vivono ${fmt(workersOf(V, k))} persone.${V.sum.gain < 0 ? ` In un anno mancano ${florins(-V.sum.gain)}.` : ''} Passa quando il mercato riparte o quando la città impara altro.`, () => [{ command: 'vocation', input: { vocation: k }, why: 'vedere quanto dura e che cosa manca' }]);
  if (V.goal && !active(s)) add('vocation_unfit', 12, `La direzione «${VOCATIONS[V.goal].name}» aspetta`, `${waits(s)} ${suits(game.sim, V.goal).text}`, () => [{ command: 'vocation', input: {}, why: 'confrontare le altre' }, { command: 'set_vocation', input: { vocation: 'nessuna' }, why: 'lasciar perdere, per ora' }]);
  if (dearRent(V)) add('founders_rent', 14, 'Le imprese giovani chiudono per l’affitto', `${fmt(V.sum.dear)} su ${fmt(V.sum.shut)} non ce l’hanno fatta con l’affitto. Un quartiere del mestiere lo abbassa di un quinto; più case e botteghe lo calmano per tutti.`, () => [{ command: 'vocation', input: { vocation: V.young.find(f => f.rent > 1).k }, why: 'vedere dove andrebbe il quartiere del mestiere' }]);
}
/** For «Perché non cresce?», the whole town: [id, title, text]. */
export function vocationReasons(state) {
  const V = state.vocation, out = []; if (!V?.v) return out; const [bad] = slumps(V), rent = rentPush(state);
  if (bad) out.push(['trade', `${VOCATIONS[bad].name}: il mestiere della città non tira`, `${VOCATIONS[bad].crisis} Chi ci lavorava compra meno, e botteghe e officine cercano meno posto.`]);
  if (rent > .12) out.push(['rents', `Affitti più cari del ${Math.round(rent * 100)}%`, 'Il mestiere della città li fa salire: chi fa altro cerca casa altrove. Case nuove li calmano.']); return out;
}
/** And for one place: the trade of a firm that does not sell; or null. */
export function firmReason(state, b) { const k = TRADES[b?.trade]?.k, q = k && state.vocation?.v?.[k]; return q?.crisis ? { title: 'Il suo mestiere non tira', text: `${VOCATIONS[k].crisis} Finché il mercato è così gli ordini sono pochi.` } : null; }

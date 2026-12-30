// The data maps of "vita" as text, for the command map: records like SPECIAL of src/api/map.js, { title, sign(w, i), heavy(c), legend(c) }, by the id of src/core/life/overlays.js.
import { SEEN, seenAt } from '../../core/life/lines-seen.js';
import { STEPS, DRAINS, wearAt, drainsAt } from '../../core/life/wear-seen.js';
import { byId } from '../../core/life/districts.js';
import { guarded, isOld, stateOf } from '../../core/life/heritage.js';
import { TRADES, VOC, VOCATIONS } from '../../core/life/vocation-table.js';
import { now, keyOf } from '../../core/life/squares.js';
import { courseOf } from '../../core/life/margins.js';
import { CROPS } from '../../core/life/country-land.js';

/** One sign for each district, by its number: 1-9, letters, then letters with accents. No sign has a meaning of its own: it is told in the legend. */
const SIGNS = [...'123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz', ...Array.from({ length: 0x24f - 0xc0 }, (_, k) => String.fromCharCode(0xc0 + k)).filter(c => /\p{L}/u.test(c) && c.normalize('NFD').length)];
const signOf = id => SIGNS[(id - 1) % SIGNS.length];
/** Fields, by the number of the crop. */
const FIELD_SIGNS = [' ', 'g', 'o', 'v', 'u', 'a', 's', 'p', '-'];
const OLD = { '.': 'nessun edificio antico', o: 'edificio recente', a: 'antico', s: 'segnato dagli anni', t: 'trascurato', r: 'restaurato', A: 'tutelato', S: 'tutelato, segnato dagli anni', T: 'tutelato, trascurato', R: 'tutelato e restaurato' };
const TRADE_SIGN = { motori: 'M', digitale: 'D', mare: 'B', sapori: 'S', salute: 'R', arte: 'A', turismo: 'T', energia: 'E' };
const PURSES = { '.': 'nessuno ci abita', '~': 'acqua', 1: 'quasi tutti con poco', 2: 'soprattutto vie di mezzo', 3: 'molti con tanto', '+': 'sempre più caro: molti spendono troppo per l\'affitto', '-': 'si svuota' };
// The same for everybody: how strong the blackmail of the shops is by square is told by the command legality, which knows who asks
const RULE = { '.': 'niente da segnalare', '~': 'acqua', c: 'costruito e non ancora aperto', L: 'casa senza licenza', P: 'casa senza licenza su un pendio' };
export const LIFE_LAYERS = {
  // A: districts, heritage. sign and legend also get the game
  districts: { title: 'Quartieri', sign: (w, i) => (w.district?.[i] ? signOf(w.district[i]) : w.water[i] ? '~' : '.'), heavy: c => (c === '.' ? 0 : c === '~' ? 1 : 2), legend: (c, game) => { if (c === '.') return 'nessun quartiere'; if (c === '~') return 'acqua'; const d = game.state.districts?.list.find(q => signOf(q.id) === c); return d ? `${d.name} (district ${d.id})` : undefined; } },
  heritage: { title: 'Edifici storici', sign: (w, i, game) => { const b = w.bld[i] && w.buildings.get(w.bld[i]); if (!b) return '.'; const s = game.state, on = s.heritage || byId(s, w.district?.[i])?.rules?.historic; if (!on && !isOld(s, b)) return 'o'; const k = { new: 'o', old: 'a', worn: 's', neglected: 't', restored: 'r' }[stateOf(s, b)]; return guarded(game, b) ? (k === 'o' ? 'A' : k.toUpperCase()) : k; }, heavy: c => '.oarsARSTt'.indexOf(c), legend: c => OLD[c] },

  // C: lines
  lines: { title: 'Linee e fermate', sign: (w, i) => SEEN[seenAt(w, i)][0], heavy: c => '.-0123X'.indexOf(c), legend: c => SEEN.find(q => q[0] === c)?.[1].toLowerCase() },

  // E: wear
  wear: { title: 'Stato delle cose', sign: (w, i, game) => STEPS[wearAt(game, w, i)][0], heavy: c => '.01234'.indexOf(c), legend: c => STEPS.find(q => q[0] === c)?.[1].toLowerCase() },
  drains: { title: 'Fogne e allagamenti', sign: (w, i, game) => DRAINS[drainsAt(game, w, i)][0], heavy: c => '.olxX'.indexOf(c), legend: c => DRAINS.find(q => q[0] === c)?.[1].toLowerCase() },

  // F: times

  // G: margins
  incomes: { title: 'Redditi', sign: (w, i, game) => { if (w.water[i]) return '~'; if (!game.state.margins) return '.'; const a = now(w, game.state).by.get(keyOf(w, i % w.size, (i / w.size) | 0)); if (!a?.people) return '.'; const c = courseOf(game.state.margins, a); return c === 'dear' ? '+' : c === 'emptying' ? '-' : a.low >= a.people * .45 && a.low >= a.high ? '1' : a.high >= a.people * .34 ? '3' : '2'; }, heavy: c => '.~213-+'.indexOf(c), legend: c => PURSES[c] },

  // H: legality
  legality: { title: 'Regole', sign: (w, i) => { const b = w.bld[i] && w.buildings.get(w.bld[i]); return b?.shut ? 'c' : b?.illegal ? (b.slope ? 'P' : 'L') : w.water[i] ? '~' : '.'; }, heavy: c => '.~cLP'.indexOf(c), legend: c => RULE[c] },

  // I: country
  crops: { title: 'Campi e colture', sign: (w, i) => { const v = w.farm?.[i] & 15; return v ? FIELD_SIGNS[v] : w.water[i] ? '~' : w.bld[i] ? '#' : '.'; }, heavy: c => (c === '.' ? 0 : c === '~' ? 1 : c === '#' ? 2 : c === '-' ? 3 : 4), legend: c => ({ '.': 'nessun campo', '~': 'acqua', '#': 'edifici', '-': 'incolto' })[c] ?? CROPS[FIELD_SIGNS.indexOf(c)]?.name.toLowerCase() },

  // J: vocation
  vocation: { title: 'Mestieri', sign: (w, i) => { const b = w.bld[i] && w.buildings.get(w.bld[i]); return b?.trade ? TRADE_SIGN[TRADES[b.trade]?.k] ?? 'o' : b ? 'o' : w.water[i] ? '~' : '.'; }, heavy: c => (c === '.' ? 0 : c === '~' ? 1 : c === 'o' ? 2 : 3), legend: c => ({ '.': 'nessun edificio', '~': 'acqua', o: 'edificio senza un mestiere della città' })[c] ?? VOCATIONS[VOC.find(k => TRADE_SIGN[k] === c)]?.name },

};

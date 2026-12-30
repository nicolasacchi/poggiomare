// The data maps of "vita" as text, for the command map: records like SPECIAL of src/api/map.js, { title, sign(w, i), heavy(c), legend(c) }, by the id of src/core/life/overlays.js.
import { SEEN, seenAt } from '../../core/life/lines-seen.js';
import { byId } from '../../core/life/districts.js';
import { guarded, isOld, stateOf } from '../../core/life/heritage.js';
import { CROPS } from '../../core/life/country-land.js';

/** One sign for each district, by its number: 1-9, letters, then letters with accents. No sign has a meaning of its own: it is told in the legend. */
const SIGNS = [...'123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz', ...Array.from({ length: 0x24f - 0xc0 }, (_, k) => String.fromCharCode(0xc0 + k)).filter(c => /\p{L}/u.test(c) && c.normalize('NFD').length)];
const signOf = id => SIGNS[(id - 1) % SIGNS.length];
/** Fields, by the number of the crop. */
const FIELD_SIGNS = [' ', 'g', 'o', 'v', 'u', 'a', 's', 'p', '-'];
const OLD = { '.': 'nessun edificio antico', o: 'edificio recente', a: 'antico', s: 'segnato dagli anni', t: 'trascurato', r: 'restaurato', A: 'tutelato', S: 'tutelato, segnato dagli anni', T: 'tutelato, trascurato', R: 'tutelato e restaurato' };
export const LIFE_LAYERS = {
  // A: districts, heritage. sign and legend also get the game
  districts: { title: 'Quartieri', sign: (w, i) => (w.district?.[i] ? signOf(w.district[i]) : w.water[i] ? '~' : '.'), heavy: c => (c === '.' ? 0 : c === '~' ? 1 : 2), legend: (c, game) => { if (c === '.') return 'nessun quartiere'; if (c === '~') return 'acqua'; const d = game.state.districts?.list.find(q => signOf(q.id) === c); return d ? `${d.name} (district ${d.id})` : undefined; } },
  heritage: { title: 'Edifici storici', sign: (w, i, game) => { const b = w.bld[i] && w.buildings.get(w.bld[i]); if (!b) return '.'; const s = game.state, on = s.heritage || byId(s, w.district?.[i])?.rules?.historic; if (!on && !isOld(s, b)) return 'o'; const k = { new: 'o', old: 'a', worn: 's', neglected: 't', restored: 'r' }[stateOf(s, b)]; return guarded(game, b) ? (k === 'o' ? 'A' : k.toUpperCase()) : k; }, heavy: c => '.oarsARSTt'.indexOf(c), legend: c => OLD[c] },

  // C: lines
  lines: { title: 'Linee e fermate', sign: (w, i) => SEEN[seenAt(w, i)][0], heavy: c => '.-0123X'.indexOf(c), legend: c => SEEN.find(q => q[0] === c)?.[1].toLowerCase() },

  // E: wear

  // F: times

  // G: margins

  // H: legality

  // I: country
  crops: { title: 'Campi e colture', sign: (w, i) => { const v = w.farm?.[i] & 15; return v ? FIELD_SIGNS[v] : w.water[i] ? '~' : w.bld[i] ? '#' : '.'; }, heavy: c => (c === '.' ? 0 : c === '~' ? 1 : c === '#' ? 2 : c === '-' ? 3 : 4), legend: c => ({ '.': 'nessun campo', '~': 'acqua', '#': 'edifici', '-': 'incolto' })[c] ?? CROPS[FIELD_SIGNS.indexOf(c)]?.name.toLowerCase() },

  // J: vocation

};

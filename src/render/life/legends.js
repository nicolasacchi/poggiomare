// How the data maps of "vita" are drawn (docs/VITA.md, 1.8), on the ground and on the small map. The names are in src/core/life/overlays.js.
//   LIFE_LEGENDS  { id: { ramp, field } }                       a map that is one field 0..255 of the world through one scale, as those of render/overlay.js
//   LIFE_PAINT    { id: (w, i, out) => {} }                     any other: writes r, g, b, a (0..255) of tile i into out
//   LIFE_META     { id: { cat: [[name, css]] } or { field: true, lo, hi } }   the key beside the map. cat is read each time the key is drawn: a feature may keep its own list up to date
//   LIFE_ICONS    { id: icon }                                  in the window of the maps
import { SEEN, seenAt } from '../../core/life/lines-seen.js';
const PAINTS = SEEN.map(([, , c]) => [1, 3, 5].map(k => parseInt(c.slice(k, k + 2), 16))); // of the map of the lines
import { tints, paint } from './districts-tint.js';
import { paint as paintOld, KEY as OLD } from './heritage-tint.js';
import { STEPS, DRAINS, paintWear, paintDrains } from '../../core/life/wear-seen.js';
import { paint as paintTrades, KEY as TRADE_KEY } from './vocation-tint.js';
import { PURSE, paintIncomes, paintRules, rulesKey } from './margins-tint.js';
import { paint as paintCrops, KEY as CROPS } from './country-tint.js';

export const LIFE_LEGENDS = {
  // A

  // C

  // E

  // F

  // G

  // H

  // I

  // J

};
export const LIFE_PAINT = {
  // A
  districts: paint, heritage: paintOld,

  // C
  lines: (w, i, out) => { const v = seenAt(w, i), c = PAINTS[v]; out[0] = c[0]; out[1] = c[1]; out[2] = c[2]; out[3] = v ? 235 : 90; },

  // E
  wear: paintWear, drains: paintDrains,

  // F

  // G
  incomes: paintIncomes,

  // H
  legality: paintRules,

  // I
  crops: paintCrops,

  // J
  vocation: paintTrades,

};
export const LIFE_META = {
  // A
  districts: { cat: tints.cat }, heritage: { cat: OLD },

  // C
  lines: { cat: SEEN.slice(1).map(([, name, colour]) => [name, colour]) },

  // E
  wear: { cat: STEPS.slice(1).map(([, name, colour]) => [name, colour]) }, drains: { cat: DRAINS.slice(1).map(([, name, colour]) => [name, colour]) },

  // F

  // G
  incomes: { cat: PURSE },

  // H
  legality: rulesKey,

  // I
  crops: { cat: CROPS },

  // J
  vocation: { cat: TRADE_KEY },

};
export const LIFE_ICONS = {
  // A
  districts: 'districts', heritage: 'heritage',

  // C
  lines: 'lines_net',

  // E
  wear: 'pick', drains: 'drop',

  // F

  // G
  incomes: 'purse',

  // H
  legality: 'rules',

  // I
  crops: 'crops',

  // J
  vocation: 'vocation',

};

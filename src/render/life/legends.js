// How the data maps of "vita" are drawn (docs/VITA.md, 1.8), on the ground and on the small map. The names are in src/core/life/overlays.js.
//   LIFE_LEGENDS  { id: { ramp, field } }                       a map that is one field 0..255 of the world through one scale, as those of render/overlay.js
//   LIFE_PAINT    { id: (w, i, out) => {} }                     any other: writes r, g, b, a (0..255) of tile i into out
//   LIFE_META     { id: { cat: [[name, css]] } or { field: true, lo, hi } }   the key beside the map. cat is read each time the key is drawn: a feature may keep its own list up to date
//   LIFE_ICONS    { id: icon }                                  in the window of the maps
import { tints, paint } from './districts-tint.js';
import { paint as paintOld, KEY as OLD } from './heritage-tint.js';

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

  // E

  // F

  // G

  // H

  // I

  // J

};
export const LIFE_META = {
  // A
  districts: { cat: tints.cat }, heritage: { cat: OLD },

  // C

  // E

  // F

  // G

  // H

  // I

  // J

};
export const LIFE_ICONS = {
  // A
  districts: 'districts', heritage: 'heritage',

  // C

  // E

  // F

  // G

  // H

  // I

  // J

};

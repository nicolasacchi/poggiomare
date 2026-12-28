// Colours of the contemporary data maps. Coverage goes from bare sand to a clear hue; what weighs on people goes from teal to brick, as in the older maps.
import { fieldsOf } from './state.js';
const hex = h => [h >> 16 & 255, h >> 8 & 255, h & 255];
const ramp = (...cs) => { const s = cs.map(hex); return v => { const t = Math.max(0, Math.min(1, v)) * (s.length - 1), i = Math.min(s.length - 2, t | 0), f = t - i; return [0, 1, 2].map(k => s[i][k] + (s[i + 1][k] - s[i][k]) * f); }; };
export const MODERN_LEGENDS = {
  charge: { ramp: ramp(0xe9e0cb, 0xbfe0c0, 0x4fb894, 0x0f6457), field: 'charge', modern: true, name: 'Ricarica elettrica', low: 'Nessuna colonnina', high: 'Presa sotto casa' },
  fibre: { ramp: ramp(0xe8e0d0, 0xf2c3a4, 0xe07a52, 0x7f2f3f), field: 'fibre', modern: true, name: 'Fibra ottica', low: 'Solo rame', high: 'Fibra in casa' },
  mobile: { ramp: ramp(0xe7e2d6, 0xb4cbe6, 0x5f86c9, 0x2a3677), field: 'mobile', modern: true, name: 'Rete mobile', low: 'Nessun segnale', high: 'Segnale pieno' },
  heat: { ramp: ramp(0x4f9fae, 0xd9dcb4, 0xeba44c, 0xa8321f), field: 'heat', modern: true, name: 'Caldo in città', low: 'Fresco', high: 'Rovente' },
  rent: { ramp: ramp(0xe6e6cf, 0xc9c27a, 0xc07a5a, 0x6b2a55), field: 'rent', modern: true, name: 'Affitti', low: 'Alla portata', high: 'Alle stelle' },
};
const games = new WeakMap(); // world -> game: the fields live with the simulation, the painter only knows the world
export const bindFields = (world, game) => { games.set(world, game); };
export const modernField = (world, id) => fieldsOf(games.get(world))?.[id] || null;

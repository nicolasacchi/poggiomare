import { money } from './money.js'; import { city } from './city.js'; import { places } from './places.js'; import { system } from './system.js';
export function registerPanels(app) { for (const reg of [money, city, places, system]) reg(app); }

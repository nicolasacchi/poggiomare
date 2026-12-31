// The doors of "vita" that a city needs: fetched while it opens. The light ones are here whole, the heavy ones with what is seen of them from outside (parts.js).
import { ready } from '../../core/life/index.js';
import * as districts from './districts.js';
import * as heritage from './heritage.js';
import * as film from './film.js';
import * as walk from './walk.js';
import { lines, politics, care, country, vocation, cared } from './parts.js';
export const PARTS = { districts, heritage, lines, politics, film, walk, care, country, vocation };
/** Walking changes nothing in the city, so it has its own flag; the window of care is there when one of its four rows is. */
export const offered = id => (id === 'walk' ? walk.ready : id === 'care' ? cared() : ready(id));
export function cityLife(app) { app.life.add(PARTS, offered); }

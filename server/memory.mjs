// How much memory a city takes, and how much there is. Measured with scripts/land_wide.mjs (docs/TERRA.md): the cost follows the land that has been opened, the
// part of it where the simulation works, and what is built; the frame around costs nothing until somebody writes in it.
import { WIDEST } from '../src/core/frame.js';

const BASE = 150 << 20, LAND = 24, AREA = 140, BUILDING = 5000; // bytes: a city with nothing, a tile of open land, a tile of the worked rectangle, a building
/** What a save may be once opened. A text in the engine cannot be longer. */
export const OPENED = 500 << 20;
export const TOO_WIDE = 'Questa città è troppo larga per la memoria libera di questo computer: chiudi altri programmi o altre città e riprova.';
/** Bytes for one city in play. All in tiles, area at most the land. */
export const needs = ({ land, area = 0, buildings = 0 }) => BASE + land * LAND + Math.min(land, area) * AREA + buildings * BUILDING;
/** What is still free for this process, the limit of a container included. */
export const free = () => process.availableMemory();
/** For the largest land of this server: [with a small town, built all over]. */
export const forecast = side => [needs({ land: side * side, area: 176 * 176, buildings: 1000 }), needs({ land: side * side, area: side * side, buildings: side * side / 7 })];
export const size = b => (b < 1e9 ? `${Math.max(1, Math.round(b / 1e6 / 10) * 10)} MB` : `${(b / 1e9).toFixed(1).replace('.', ',')} GB`);
/** MB of ordinary objects a worker may hold: lists and texts of a wide land are larger. Arrays of the land are not counted here by the engine. */
export const heapFor = side => (side <= WIDEST ? 700 : side <= 2048 ? 1400 : side <= 4096 ? 2500 : 4000);
/** Bytes of a file somebody brings, once opened. */
export const openedFor = side => (side > 2048 ? OPENED : 64 << 20);

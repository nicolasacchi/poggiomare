// The rules, for the one thing the page still does with a whole city by itself: reading an old save, to know that the copy on the server is the same.
import { Game } from '../core/game.js';
import { digestOfGame } from '../net/city-stream.js';
/** Throws when the save cannot be read. The city is only looked at. */
export const digestOf = data => digestOfGame(Game.load(structuredClone(data)));

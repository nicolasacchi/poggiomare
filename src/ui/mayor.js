// Pure: what who founds a city is called, when nobody has said it. «Sindaco governa» is not a name.
import { RNG } from '../core/rng.js';
import { newName } from '../core/life/politics-words.js';
import { cleanText } from './dom.js';
/** What the server calls the person of the house until it is told better. */
const PLAIN = /^sindaco( \d+)?$/i;
/** used: the name of the last city, account: how the server knows us, seed: always the same name for the same land. */
export function mayorName({ used, account, seed = 0 } = {}) { const known = [used, account].map(t => cleanText(t || '', 32)).find(t => t && !PLAIN.test(t)); return known || newName(new RNG(`sindaco/${seed}`), []); }
/** In a sentence: whoever founded a city before there was a name to give is «il sindaco». first: at the beginning of it. */
export const called = (name, first) => (PLAIN.test(name || '') ? (first ? 'Il sindaco' : 'il sindaco') : name);
export const nameFor = (app, seed) => mayorName({ used: app.settings.mayor, account: app.server.you?.name, seed });

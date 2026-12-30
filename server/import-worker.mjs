// A thread for one job on a save nobody has checked yet, or for the founding of a new city. It dies afterwards: whatever it hides, it cannot slow down the cities in play.
import { parentPort, workerData } from 'node:worker_threads';
import { createHash } from 'node:crypto';
import { gunzipSync, gzipSync } from 'node:zlib';
import { Game } from '../src/core/game.js';
import { demoCitySteps } from '../src/core/demo.js';
import { SCENARIOS } from '../src/core/scenarios.js';
import { REGISTRY, validate } from '../src/api/index.js';
import { digestOfGame } from '../src/net/city-stream.js';
import { cardOf } from './card.mjs';

export const OPENED = 64 << 20, FILM = 6 << 20;
const no = text => { throw Object.assign(new Error(text), { known: true }); };

/** The accounts of a city go to every page and are looked at four times a second: the largest town we know has 22 KB of them, and 200 bytes for each building. A file may carry anything beside what the game reads, and this is where it stops. */
const STATE = 1 << 20, BUILDING = 600;
const heavy = g => JSON.stringify(g.state).length > STATE || JSON.stringify([...g.world.buildings.values()]).length > STATE + BUILDING * g.world.buildings.size;

function bring(gz) {
  let text; try { text = gunzipSync(gz, { maxOutputLength: workerData.opened ?? OPENED }).toString('utf8'); } catch (e) { no(e.code === 'ERR_BUFFER_TOO_LARGE' ? 'Il file è troppo grande per essere una città.' : 'Il file non è leggibile.'); }
  let o; try { o = JSON.parse(text, (k, v) => (k === '__proto__' || k === 'constructor' || k === 'prototype' ? undefined : v)); } catch { no('Il file non contiene dati validi.'); }
  const city = o?.format === 'poggiomare-city' ? o.city : o; if (!city || typeof city !== 'object' || !city.state || typeof city.state !== 'object') no('Il file non è una città di Poggiomare.');
  const origin = createHash('sha256').update(JSON.stringify(city)).digest('base64url'); // the envelope carries the date of the export: the same city exported twice is the same city
  delete city.state.region; // the books of a gulf stay with the gulf
  delete city.state.challenge; // a challenge is played once, where it began: brought from a file it is a city like the others
  let game; try { game = Game.load(city); } catch (e) { no(e.name === 'SaveError' ? e.message : 'Il file non è una città che si possa aprire.'); } if (heavy(game)) no('Il file contiene dati che una città non ha.');
  const film = city !== o && typeof o.film === 'string' && o.film.length <= FILM && /^[A-Za-z0-9+/]+={0,2}$/.test(o.film) ? o.film : undefined; /* vita D: bytes nobody has read yet, see Films.bring */ return { game, origin, ...(film ? { film } : {}) };
}
function found({ scenario, demo, challenge, late, attempt, politics, systems, ...input }) {
  const { value: o, errors } = validate(REGISTRY.new_game.input(), input); if (errors.length) no(`Dati non validi: ${errors.map(e => `${e.path}: ${e.message}`).join('; ')}`);
  if (scenario !== undefined && !SCENARIOS.some(s => s.id === scenario)) no('Questo scenario non esiste.');
  if (challenge) return { game: Game.create({ challenge, late, attempt, ...(o.name ? { name: o.name } : {}), ...(o.mayor ? { mayor: o.mayor } : {}) }) };
  if (scenario) return { game: Game.create({ scenario, ...(o.name ? { name: o.name } : {}), ...(o.mayor ? { mayor: o.mayor } : {}) }) };
  if (demo === true) { const game = Game.create({ ...o, settle: false }); for (const _ of demoCitySteps(game)); game.runDays(60); game.setSpeed(0); return { game }; } // a town already built, to look around: two months later people have settled
  const { empty, editor, ...rest } = o, settle = !!rest.era && !empty, game = Game.create({ ...rest, settle: settle && !editor, politics: politics !== false && !rest.sandbox, systems: Array.isArray(systems) && !editor ? systems.slice(0, 12) : undefined /* docs/VITA2.md, 5: the game keeps those it knows */ }); if (!editor) return { game };
  game.setEditor(true); return { game, pendingEra: settle ? rest.era : null }; // the small beginning is set on the land once it has been shaped
}
try {
  const { kind, gz, options } = workerData, { game, ...more } = kind === 'import' ? bring(Buffer.from(gz)) : found(options), text = JSON.stringify(game.save());
  parentPort.postMessage({ ok: true, gz: gzipSync(text, { level: 6 }), card: cardOf(game), ...(kind === 'import' ? { digest: digestOfGame(game) } : {}), ...more }); // digest: the page compares it with its own before it calls the city brought over
} catch (e) { parentPort.postMessage({ ok: false, text: e.known ? e.message : 'La città non si può aprire.', why: e.known ? undefined : String(e.stack || e) }); }

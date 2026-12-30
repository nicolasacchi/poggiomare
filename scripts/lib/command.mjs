// A command of the city from a script, with an answer at once: the same definitions the page and the programs use, without a room, a guard or a queue. For the long games.
import { CityApi } from '../../src/api/index.js';

const doors = new WeakMap();
/** Gives a promise of { ok, data, error }. The person of the script may do everything. */
export async function runCommand(game, name, input = {}) {
  let api = doors.get(game); if (!api) { doors.set(game, api = new CityApi(game, { actor: 'sindaco di prova' })); api.room.guard.level = 'act'; }
  return api.call(name, input);
}

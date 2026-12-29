// How a command of src/api/life is written. A record like those of look.js and act.js, and two fields of its own:
//   run(ctx, input)      input already checked by the schema and with places for tiles; answers plain data (tiles in it become names by themselves). null: not written yet, nobody sees the command.
//   say(input, ctx)      the command in an Italian sentence, for whoever has to say yes to a proposal; tiles are names here
// What changes the city goes through ctx.live(slot, fn, { blank, cost, yearly, text, x, y, undo }), see Ctx.live in city-api.js.
import { int, list, TILE } from '../schema.js';

export const look = (name, title, desc, input, run, extra = {}) => ({ name, title, desc, kind: 'read', input, run, ...extra });
export const act = (name, title, desc, input, run, extra = {}) => ({ name, title, desc, kind: 'write', input, run, ...extra });
export const TILE_AT = d => int(d, ...TILE);
/** A stroke or a rectangle, with the words of build. */
export const ground = () => ({
  x0: TILE_AT('Colonna di partenza'), y0: TILE_AT('Riga di partenza'), x1: TILE_AT('Colonna d\'arrivo, per un rettangolo'), y1: TILE_AT('Riga d\'arrivo'),
  points: list({ type: 'array', items: { type: 'integer' }, minItems: 2, maxItems: 2 }, 'Percorso a mano libera: coppie [x,y]', 400, { minItems: 1 }), radius: int('Raggio del pennello, con points', 0, 8, 0),
});
export const DISTRICT = d => int(d, 1, 255);
export const NAME = d => ({ type: 'string', description: d, minLength: 1, maxLength: 40 });

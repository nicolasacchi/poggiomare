// Who has been given only a district draws lines in it, and nowhere else (docs/VITA.md, 1.6 and 5). Districts are switched on here as in tests/life-gate.test.js.
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { Game } from '../src/core/game.js';
import { CityApi } from '../src/api/index.js';
import { City } from '../server/city.mjs';
import { cleanAlone } from '../server/clock.mjs';

vi.mock('../src/core/life/districts.js', async load => ({ ...(await load()), ready: true }));
const GRID = [{ tool: 'road', x0: 10, y0: 56, x1: 28, y1: 56 }, { tool: 'road', x0: 10, y0: 50, x1: 28, y1: 50 }, { tool: 'road', x0: 10, y0: 50, x1: 10, y1: 56 }, { tool: 'road', x0: 28, y0: 50, x1: 28, y1: 56 }];

describe('chi ha solo un quartiere', () => {
  let base, city, now; const zeno = { id: 'zeno', name: 'Zeno', role: 'member' }, meta = () => ({ owner: 'anna', ownerName: 'Anna', alone: cleanAlone(null), ceiling: 3, members: { zeno: { name: 'Zeno' } }, seats: {}, ceilings: {}, areas: { zeno: { ids: [1], ceiling: 9000 } }, keys: [] });
  const order = async input => { let r; city.order({ actor: zeno, name: 'create_line', input: { mode: 'bus', ...input }, reply: q => { r = q; } }); for (let k = 0; k < 20000 && !r; k++) { now += 25; await city.turn(5, now); } return r.ok ? 'ok' : r.error.code; };
  beforeAll(() => { const g = Game.create({ size: 'small', seed: 'prova', year: 1950, settle: false }), w = g.world; g.state.sandbox = true; for (const j of GRID) { const r = g.exec(j); if (!r.ok) throw new Error(r.error); } g.state.sandbox = false; g.state.funds = 60000; g.state.districts = { next: 2, list: [{ id: 1, name: 'Ponente', color: 1 }] }; w.district = new Uint8Array(w.size ** 2); for (let y = 48; y < 59; y++) for (let x = 12; x < 27; x++) w.district[y * w.size + x] = 1; base = g.save(); });
  beforeEach(() => { now = 0; city = new City({ id: 'c1', game: Game.load(structuredClone(base)), meta: meta(), out: () => {}, clock: () => now }); }); afterEach(() => city.dispose());
  const inside = [{ x: 13, y: 56 }, { x: 25, y: 56 }];
  it('disegna anche la prima linea di un mezzo: non toglie niente al resto della città', async () => { expect(await order({ stops: inside })).toBe('ok'); });
  describe('quando il mezzo ha già le sue linee', () => {
    beforeEach(async () => { const r = await new CityApi(city.game, { actor: 'prova' }).call('create_line', { mode: 'bus', stops: [{ x: 12, y: 50 }, { x: 26, y: 50 }] }); if (!r.ok) throw new Error(r.error.message); });
    it('ne disegna una tutta dentro', async () => { expect(await order({ stops: inside })).toBe('ok'); });
    it('non una con una fermata fuori, né una che esce e rientra', async () => { expect(await order({ stops: [{ x: 13, y: 56 }, { x: 28, y: 56 }] })).toBe('not_yours'); expect(await order({ stops: [{ x: 13, y: 56 }, { x: 13, y: 50 }] })).toBe('not_yours'); });
  });
});

// Scenarios on a land that grows: same start, same goals, still a challenge and still winnable.
import { describe, it, expect, beforeAll } from 'vitest';
import { Game } from '../src/core/game.js';
import { SCENARIOS } from '../src/core/scenarios.js';
import { playScenario } from '../scripts/sim_scenarios.mjs';
import { text } from './land-town.js';

describe.each(SCENARIOS.map(s => s.id))('%s', id => {
  let bare, open, start; beforeAll(() => { bare = Game.create({ scenario: id }); open = Game.open(Game.create({ scenario: id })); start = JSON.parse(text(open)); delete start.state.land; /* a town born near a side asks for land at once */ });
  it('starts the same, open to growth', () => { expect(JSON.stringify(start) === text(bare)).toBe(true); expect([bare.boundedWhy(), open.boundedWhy()]).toEqual(['closed', null]); });
});
describe('ginestra with room around', () => {
  let won, idle; beforeAll(() => { won = playScenario('ginestra', 'good', { grow: true }); idle = playScenario('ginestra', 'idle', { grow: true }); }, 240000);
  it('is won by who builds, and not at once', () => { expect(won.status).toBe('won'); expect(won.months).toBeGreaterThan(24); expect(won.g.world.grown).toBe(true); });
  it('is lost by who waits', () => { expect(idle.status).toBe('lost'); });
});

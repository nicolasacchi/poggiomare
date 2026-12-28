// A town whose land never grows is the town it always was, day by day and byte for byte.
import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync } from 'node:fs';
import { Game } from '../src/core/game.js';
import { buildDemoCity } from '../src/core/demo.js';
import { SCENARIOS } from '../src/core/scenarios.js';
import { ERAS } from '../src/core/constants.js';
import { towns, prints } from './land-prints.js';

const kept = JSON.parse(readFileSync(new URL('./fixtures/land-prints.json', import.meta.url), 'utf8')), all = towns({ Game, buildDemoCity, SCENARIOS, ERAS });
it('the fixture knows every kind of town', () => { expect(Object.keys(kept)).toEqual(Object.keys(all)); });
describe.each(Object.keys(all))('%s', name => {
  let now; beforeAll(() => { now = prints(name, all[name]); });
  it('evolves as before the land could grow', () => { expect(now).toEqual(kept[name]); });
});

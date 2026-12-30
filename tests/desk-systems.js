// The six systems of docs/VITA2.md made for tests: all ready, with every question of desk-kinds.js, and hooks that a test may write in `knobs`. In a test file, before the imports are read:
//   vi.mock('../src/core/life/wear.js', async f => (await import('./desk-systems.js')).fake('wear', f));      and so for the other five
import { KINDS } from '../src/core/life/desk-kinds.js';

/** knobs.wear.effects = (sim, fx) => {}: a hook of a system for one test. knobs.card: what a card adds or changes. told: what has been answered, [kind, choice, byDefault]. */
export const knobs = {}, told = [];
export const calm = () => { for (const k in knobs) delete knobs[k]; told.length = 0; };
const HOOKS = ['effects', 'factors', 'losses', 'market', 'rain', 'quiet', 'felt', 'taxes', 'book', 'worries', 'people', 'price', 'takes', 'built', 'gone', 'crowd', 'summary', 'ways', 'check', 'month'];
export async function fake(of, original) {
  const real = await original(), kinds = {}, out = { ...real, ready: true, kinds };
  for (const kind in KINDS) if (KINDS[kind].of === of) kinds[kind] = {
    card: (game, m) => ({ title: `Titolo ${kind}`, text: `Testo ${kind}`, def: 'no', choices: [{ id: 'yes', label: 'Sì', price: 100, yearly: 24, then: 'Si fa.' }, { id: 'no', label: 'No', then: 'Resta tutto com’è.' }, { id: 'mai', label: 'Mai', allowed: false, why: 'Manca il posto.', then: '' }], ...knobs.card?.(kind, m) }),
    answer: (sim, m, choice, how) => { told.push([kind, choice, how.byDefault]); return knobs.answer?.(sim, m, choice); }, valid: (sim, m) => knobs.valid?.(sim, m), get needs() { return knobs.needs?.[kind]; }, ...(KINDS[kind].dept === null ? { dept: () => 'servizi' } : {}),
  };
  delete out.leaving; delete out.field; // a system for tests does nothing of its own: what a real one does is tried with its own tests
  for (const name of HOOKS) out[name] = (...a) => (knobs[of]?.[name] ?? (name === 'check' ? real.check : undefined))?.(...a);
  // neutral answers of the hooks that must give one
  for (const [name, v] of [['market', (sim, s, d) => d], ['price', () => 1], ['month', function* () {}]]) { const f = out[name]; out[name] = (...a) => (knobs[of]?.[name] ? f(...a) : v(...a)); }
  return out;
}
/** Days of the desk only: the calendar goes on, the city does not. each(day) before every step. */
export function pass(game, days, daily, each) { for (let k = 0; k < days; k++) { game.state.totalDays++; each?.(k); daily(game.sim); } }

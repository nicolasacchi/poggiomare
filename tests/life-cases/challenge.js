// One meaningful call for every command of challenge: { command: [input or () => input, check(data), prepare()?] }, as CASES in tests/api-commands.test.js. t.ok(name, input) calls a command, t.game() is the city.
import { begun, challengeOf } from '../../src/core/life/challenge.js';
export default t => ({
  challenge: [{}, d => d.playing === true && d.goal.text.length > 5 && d.rules.length > 4 && d.points.way >= 0, () => { t.game().state.challenge = begun(challengeOf('2027-01')); }],
});

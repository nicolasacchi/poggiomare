// The proofs of the commands of docs/VITA.md and docs/VITA2.md, put together for tests/api-commands.test.js. Nobody edits this file.
import districts from './districts.js';
import heritage from './heritage.js';
import lines from './lines.js';
import politics from './politics.js';
import challenge from './challenge.js';
import times from './times.js';
import wear from './wear.js';
import margins from './margins.js';
import legality from './legality.js';
import country from './country.js';
import vocation from './vocation.js';
import desk from './desk.js';
export const lifeCases = t => Object.assign({}, ...[districts, heritage, lines, politics, challenge, times, wear, margins, legality, country, vocation, desk].map(f => f(t)));

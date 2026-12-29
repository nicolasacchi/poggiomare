// The proofs of the commands of docs/VITA.md, put together for tests/api-commands.test.js. Nobody edits this file.
import districts from './districts.js';
import heritage from './heritage.js';
import lines from './lines.js';
import politics from './politics.js';
import challenge from './challenge.js';
export const lifeCases = t => Object.assign({}, ...[districts, heritage, lines, politics, challenge].map(f => f(t)));

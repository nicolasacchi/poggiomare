// The commands of districts, old town, lines, politics and challenge (docs/VITA.md, 1.5). A command is offered to people and programs only when its feature is ready and somebody has written what it
// does (`run`): until then nobody finds it in help, in the tools of a model or behind the gate, where its name is that of a command that does not exist.
import { ready } from '../../core/life/index.js';
import { DISTRICTS } from './districts.js';
import { HERITAGE } from './heritage.js';
import { LINES } from './lines.js';
import { POLITICS } from './politics.js';
import { CHALLENGE } from './challenge.js';

/** { feature: [command] }, in the order in which help shows them. */
export const LIFE_COMMANDS = { districts: DISTRICTS, heritage: HERITAGE, lines: LINES, politics: POLITICS, challenge: CHALLENGE };
export const LIFE = Object.entries(LIFE_COMMANDS).flatMap(([of, l]) => (ready(of) ? l.filter(c => typeof c.run === 'function') : []));

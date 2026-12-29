// The commands of districts, old town, lines, politics and challenge (docs/VITA.md, 1.5), of the six systems and of the desk (docs/VITA2.md, 4). A command is offered to people and programs only when its feature is ready and somebody has written what it
// does (`run`): until then nobody finds it in help, in the tools of a model or behind the gate, where its name is that of a command that does not exist.
import { ready } from '../../core/life/index.js';
import { DISTRICTS } from './districts.js';
import { HERITAGE } from './heritage.js';
import { LINES } from './lines.js';
import { TIMES } from './times.js';
import { WEAR } from './wear.js';
import { MARGINS } from './margins.js';
import { LEGALITY } from './legality.js';
import { COUNTRY } from './country.js';
import { VOCATION } from './vocation.js';
import { DESK } from './desk.js';
import { POLITICS } from './politics.js';
import { CHALLENGE } from './challenge.js';

/** { feature: [command] }, in the order in which help shows them. */
export const LIFE_COMMANDS = { districts: DISTRICTS, heritage: HERITAGE, lines: LINES, times: TIMES, wear: WEAR, margins: MARGINS, legality: LEGALITY, country: COUNTRY, vocation: VOCATION, desk: DESK, politics: POLITICS, challenge: CHALLENGE };
export const LIFE = Object.entries(LIFE_COMMANDS).flatMap(([of, l]) => (ready(of) ? l.filter(c => typeof c.run === 'function') : []));

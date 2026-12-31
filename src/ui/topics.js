// Which page of the handbook explains each register: apart from the pages, which are long and are fetched when the handbook is opened.
import { offered } from '../core/life/desk.js';

export const MODERN_TOPIC_OF = { today: 'm_grid', citizen: 'm_people' };
/** The windows of "vita", each system under its letter. */
export const LIFE_TOPIC_OF = {
  // A
  districts: 'districts', heritage: 'heritage',

  // B
  politics: 'politics', election: 'politics', challenge: 'challenge', challenge_month: 'challenge',

  // C
  lines: 'lines', linemap: 'lines',

  // D
  film: 'film', filmsave: 'film', walk: 'walk',

  ...(offered().length ? { care: 'care' } : {}),
  // E

  // F

  // G

  // H

  // I
  ...(offered().includes('country') ? { country: 'country' } : {}),

  // J
  ...(offered().includes('vocation') ? { vocation: 'vocation' } : {}),

};
/** Which page explains the register or map that is open. */
export const TOPIC_OF = { ...MODERN_TOPIC_OF, ...LIFE_TOPIC_OF, council: 'council', keys: 'council', proposal: 'council', budget: 'budget', taxes: 'budget', loans: 'loans', ordinances: 'ordinances', industry: 'demand', population: 'people', education: 'people', approval: 'approval', advisors: 'approval', offers: 'approval', neighbors: 'neighbors', disasters: 'disasters', achievements: 'honours', honours: 'honours', works: 'works', datamap: 'maps', graphs: 'maps', stats: 'traffic', scenario: 'scenarios', versions: 'saves', cities: 'saves', clock: 'alone', invite: 'alone' };

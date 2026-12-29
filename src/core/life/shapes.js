// The slots of "vita" in game.state (docs/VITA.md, 1.2 and the section of each feature). A slot is absent until its feature is used for the first time.
// Pure data: the save, the undo, the stream and the page read these shapes, so a field added here is saved, checked, moved, told and taken back with no other line of code.
// A field nobody adds here does not survive a save. Each builder edits only the part of his features.
import { int, real, flag, text, word, one, rec, list, dict, spot, path, figure, closed } from './shape.js';

const DAYS = int(0, 4e6), MONEY = real(-1e12, 1e12), PERCENT = real(0, 100), COUNT = real(0, 1e9), ID = int(1, 1e6);

// ------------------------------------------------------------------------------------------------ A: districts, heritage
export const MOST_DISTRICTS = 32, LAST_DISTRICT = 255;
/** Building fields of the old town, all absent until they mean something: `decay` 0..100, `guard` 1 = protected one by one, `restored` total day of the last restoration. */
export const BUILDING_LIFE = { decay: real(0, 100), guard: one(1), restored: int(0, 4e6) };
export const districts = rec({ next: figure(int(1, LAST_DISTRICT)), list: list(rec(
  { id: int(1, LAST_DISTRICT), name: text(40), color: int(0, 31) },
  { rules: rec({}, { tax_r: int(-5, 5), tax_c: int(-5, 5), tax_i: int(-5, 5), height: int(1, 5), calm: flag(), rentals: int(0, 100), style: word(/^[a-z_]{1,24}$/), quiet: flag(), green: int(1, 3), historic: flag() }),
    f: figure(rec({ tiles: COUNT, people: COUNT, jobs: COUNT }, { value: PERCENT, mood: PERCENT, traffic: PERCENT, income: closed(MONEY), expense: closed(MONEY), why: list(word(/^[a-z_]{1,24}$/), 5) })) },
), MOST_DISTRICTS, { key: 'id' }) });
export const heritage = rec({ fund: int(0, 150) }, { f: figure(rec({}, { guarded: COUNT, restored: COUNT, neglected: COUNT, lost: COUNT, charm: real(0, 1e6), cost: closed(MONEY) })) });

// ------------------------------------------------------------------------------------------------ B: politics, challenge
const POLICY = { kind: one('tax', 'law', 'fund'), key: word(/^[A-Za-z_]{1,24}$/), value: real(-1e6, 1e6) }, WORD = word(/^[a-z_]{1,24}$/), WHY = list(WORD, 5), TOOL = word(/^[a-z][a-z0-9_]{0,23}$/), CHOICE = rec(POLICY, { op: one('max', 'min', 'is') }), GOAL = { metric: word(/^[a-zA-Z_]{1,24}$/), op: one('>=', '<='), value: real(-1e9, 1e9) };
export const politics = rec({ on: flag(), next: figure(DAYS), seq: figure(int(1, 1e6)) }, {
  programs: flag(), term: figure(int(0, 1e4)), still: figure(int(0, 1e4)), spent: figure(closed(real(0, 1e12))), // still: months since the last work worth the name; spent: works paid this year, when last looked at
  office: figure(rec({ name: text(40), until: DAYS }, { id: closed(text(80)), rival: flag() })),                                  // who governs after a vote; absent: the owner of the city
  binds: figure(list(rec({ id: ID, ...POLICY, op: one('max', 'min', 'is'), until: DAYS, by: one('vote', 'referendum') }), 12, { key: 'id' })),
  runners: figure(list(rec({ id: ID, name: text(40) }, { who: closed(text(80)), program: flag(), trait: WORD, plan: list(CHOICE, 5), poll: PERCENT, now: flag(), owner: flag(), about: WORD, place: text(40), depts: list(WORD, 7), tilt: closed(real(-3, 3)) }), 6, { key: 'id' })), // now: governs today; owner: the founder of the city; about, place: the reason he stands for, and where; tilt: error of the polls of this season
  promises: list(rec({ id: ID, ...GOAL, due: DAYS }, { by: closed(text(80)), start: figure(real(-1e9, 1e9)), state: figure(one('open', 'kept', 'broken', 'dropped')), now: figure(real(-1e9, 1e9)) }), 12, { key: 'id' }),
  groups: figure(list(rec({ id: ID, name: text(60), cause: word(/^[a-z_]{1,24}$/), signs: COUNT, until: DAYS }, { yes: flag(), at: spot(), ask: rec({}, { ...POLICY, building: int(1, 2e9), tool: TOOL, build: TOOL, district: int(1, LAST_DISTRICT), rule: WORD }), state: one('open', 'met', 'refused', 'over'), born: DAYS, had: COUNT, broken: flag() }), 12, { key: 'id' })),
  questions: figure(list(rec({ id: ID, ...POLICY, day: DAYS, by: one('mayor', 'group') }, { op: one('max', 'min', 'is'), group: int(1, 1e6), yes: PERCENT, state: one('called', 'passed', 'failed') }), 8, { key: 'id' })),
  polls: figure(list(rec({ area: int(0, 1e4), mood: PERCENT }, { name: text(40), people: COUNT, why: WHY, lead: int(1, 1e6), share: PERCENT, at: spot() }), 64)),
  past: figure(list(rec({ year: int(1900, 9999), name: text(40), share: PERCENT }, { rival: flag(), turnout: PERCENT }), 40)),
  night: figure(rec({ day: DAYS, won: int(0, 5), runners: list(rec({ name: text(40) }, { now: flag(), program: flag(), trait: WORD, plan: list(CHOICE, 5) }), 6), areas: list(rec({ name: text(40), people: COUNT, votes: list(COUNT, 6) }, { why: WHY, at: spot() }), 64) }, { turnout: PERCENT, promises: list(rec(GOAL, { state: one('kept', 'broken', 'dropped') }), 12) })), // the last vote as it was counted, for whoever wants to see the evening again
  sour: figure(real(0, 20)),                                                                                                       // words not kept that people still remember: it fades
  eyes: figure(closed(rec({ next: int(1, 2e9), high: COUNT, air: COUNT }, { homes: dict(COUNT, 64, /^-?\d{1,5}_-?\d{1,5}$/), schools: list(spot({ id: int(1, 2e9) }), 60, { key: 'id' }) }))), // what the committees looked at last month
});
export const challenge = rec({ month: word(/^\d{4}-(0[1-9]|1[0-2])$/), version: int(1, 1e4), problem: word(/^[a-z_]{1,24}$/), goal: rec(GOAL), term: int(360, 7200) }, {
  late: flag(), attempt: int(1, 1e6),                                                                                             // late: played after its month; attempt: the how-manieth of this owner
  score: figure(real(-1e9, 1e9)), marks: figure(closed(dict(real(-1e12, 1e12), 60))), done: figure(rec({ day: DAYS, score: real(-1e9, 1e9), won: flag() })),
});

// ------------------------------------------------------------------------------------------------ C: lines
export const LINE_MODES = ['bus', 'tram', 'metro'], MOST_LINES = 40, MOST_STOPS = 40, MOST_ROUTE = 6000;
export const lines = rec({ seq: figure(int(1, 1e6)), list: list(rec(
  { id: ID, mode: one(...LINE_MODES), name: text(40), color: int(0, 31), stops: list(spot({ id: ID }, { name: text(40), f: figure(rec({ on: COUNT, off: COUNT }, { wait: real(0, 1e4), left: COUNT })) }), MOST_STOPS, { key: 'id' }) },
  { route: path(MOST_ROUTE), loop: flag(), still: flag(), fleet: rec({ peak: int(0, 60), day: int(0, 60), night: int(0, 60) }), fare: real(0, 4),                // route: tiles in order, there and not back; fare: times the usual one
    f: figure(rec({ riders: COUNT }, { load: real(0, 10), wait: real(0, 1e4), income: closed(MONEY), cost: closed(MONEY), why: word(/^[a-z_]{1,24}$/) })) },
), MOST_LINES, { key: 'id' }) }, { run: figure(closed(dict(COUNT, MOST_LINES * MOST_STOPS * 2 + 200, /^[0-9]{1,7}(:[0-9a-z]{1,8})?$/))) }); // run: what the month in progress has counted so far; it must be in the save, or a reload would lose it

/** Slot -> shape, in the order in which the features work each month. The film has no slot: its record is a file of the server. */
export const SHAPES = Object.freeze({ districts, heritage, lines, politics, challenge });
export const SLOTS = Object.freeze(Object.keys(SHAPES));

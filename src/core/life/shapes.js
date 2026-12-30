// The slots of "vita" in game.state (docs/VITA.md, 1.2 and the section of each feature). A slot is absent until its feature is used for the first time.
// Pure data: the save, the undo, the stream and the page read these shapes, so a field added here is saved, checked, moved, told and taken back with no other line of code.
// A field nobody adds here does not survive a save. Each builder edits only the part of his features.
import { int, real, flag, text, word, one, rec, list, dict, spot, path, figure, closed, dark } from './shape.js';

const DAYS = int(0, 4e6), MONEY = real(-1e12, 1e12), PERCENT = real(0, 100), COUNT = real(0, 1e9), ID = int(1, 1e6), VOC = one('motori', 'digitale', 'mare', 'sapori', 'salute', 'arte', 'turismo', 'energia');

// ------------------------------------------------------------------------------------------------ A: districts, heritage
export const MOST_DISTRICTS = 32, LAST_DISTRICT = 255;
/**
 * Building fields that belong to "vita", all absent until they mean something. Old town: `decay` 0..100, `guard` 1 = protected one by one, `restored` total day of the last restoration.
 * H: `illegal` 1 = built without a licence, `slope` 1 = where the ground may move, `shut` the total day on which a finished work opens. J: `trade`, the number of a trade, only on grown shops, offices and workshops. */
export const BUILDING_LIFE = { decay: real(0, 100), guard: one(1), restored: int(0, 4e6), illegal: one(1), slope: one(1), shut: int(0, 4e6), trade: int(1, 63) };
const LIFTED = rec({ day: DAYS, n: int(1, 1e6) }); // when protection was last taken away and from how many buildings: people remember it for six months
export const districts = rec({ next: figure(int(1, LAST_DISTRICT)), list: list(rec(
  { id: int(1, LAST_DISTRICT), name: text(40), color: int(0, 31) },
  { rules: rec({}, { tax_r: int(-5, 5), tax_c: int(-5, 5), tax_i: int(-5, 5), height: int(1, 5), calm: flag(), rentals: int(0, 100), style: word(/^[a-z_]{1,24}$/), quiet: flag(), green: int(1, 3), historic: flag(), trade: VOC, relief: int(1, 50) }),
    f: figure(rec({ tiles: COUNT, people: COUNT, jobs: COUNT }, { value: PERCENT, mood: PERCENT, traffic: PERCENT, streets: COUNT, styled: PERCENT, income: closed(MONEY), expense: closed(MONEY), why: list(word(/^[a-z_]{1,24}$/), 5) })) },
), MOST_DISTRICTS, { key: 'id' }) }, { lifted: LIFTED });
export const heritage = rec({ fund: int(0, 150) }, { lifted: LIFTED, f: figure(rec({}, { old: COUNT, guarded: COUNT, restored: COUNT, neglected: COUNT, lost: COUNT, charm: real(0, 1e6), cost: closed(MONEY) })) });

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
    f: figure(rec({ riders: COUNT }, { load: real(0, 10), wait: real(0, 1e4), income: closed(MONEY), cost: closed(MONEY), mean: COUNT, cars: COUNT, n: int(0, 6), grown: flag(), why: word(/^[a-z_]{1,24}$/) })) },     // grown: its first six months are over; riders, income, cost: of the month; mean, cars, load and the figures of the stops: means of the last n months; cars: riders who left one at home
), MOST_LINES, { key: 'id' }) }, { run: figure(closed(dict(COUNT, MOST_LINES * MOST_STOPS * 2 + 200, /^[0-9]{1,7}(:[0-9a-z]{1,8})?$/))) }); // run: what the month in progress has counted so far; it must be in the save, or a reload would lose it

// The second group (docs/VITA2.md). What was decided by a person is needed; what the simulation writes is optional, so that a slot just made is small and a save of an older version still opens.
/** A square of the town, by the name of its corner divided by its side: names never change, so nobody has to move these when the land grows. */
export const SQUARE = /^-?\d{1,4}_-?\d{1,4}$/;
const DICE = int(0, 4294967295), SHARE = real(0, 1), TERM = word(/^[a-z][a-z_]{0,23}$/), SIGNED = real(-1e9, 1e9), WHOLE = int(0, 1e9);

// ------------------------------------------------------------------------------------------------ vita F: times
export const times = rec({ ready: closed(int(0, 100)) }, {
  rng: dark(DICE), phase: figure(word(/^(up|boom|slow|down)$/)), until: figure(DAYS), level: figure(real(-1.25, 1)), deep: figure(real(0, 10)), prop: word(/^(works|relief)$/), dear: figure(real(0, .09)), prep: figure(PERCENT),
  blow: figure(rec({ kind: TERM, from: DAYS }, { m: int(0, 1e4), len: int(0, 1e4), cm: real(0, 1e4), at: spot(), ill: TERM, S: COUNT, I: COUNT, V: COUNT, dead: COUNT, peak: COUNT, shut: DAYS, act: TERM })),
  next: dark(DAYS), last: figure(DAYS), prev: figure(TERM), shut: figure(rec({ id: int(1, 2e9), day: DAYS }, { choice: TERM })), lastShut: figure(DAYS), guests: figure(rec({ came: WHOLE, left: WHOLE, until: DAYS }, { choice: TERM })), nextGuests: dark(DAYS),
  immune: figure(dict(DAYS, 8)), retrain: figure(rec({ until: DAYS, n: WHOLE })), past: figure(list(rec({ kind: TERM, day: DAYS }, { figure: int(-1e9, 1e9), at: spot() }), 40)),
});
// ------------------------------------------------------------------------------------------------ vita E: wear
export const wear = rec({ policy: dict(word(/^(rimanda|normale|previeni)$/), 5, /^(strade|binari|acqua|edifici|ponti)$/), when: word(/^(subito|estate|notte)$/), streets: word(/^(scorre|normale|calma)$/), kerbs: word(/^(libera|pagamento|residenti)$/) }, {
  separate: flag(), convert: figure(int(0, 100)), over: figure(int(0, 400)), grain: figure(one(16, 32, 64)),
  cells: figure(dict(list(int(-1, 1000), 5), 4096, SQUARE)),                                                                    // condition x10: streets, pipes, drains, rails, buildings; -1 where there is nothing
  spans: figure(list(rec({ id: ID, at: spot(), c: int(0, 1000) }, { state: word(/^(limit|shut|risk)$/), day: DAYS }), 200, { key: 'id' })), works: figure(list(rec({ cell: word(SQUARE), kind: int(0, 4), left: int(0, 1e4) }, { tiles: path(12) }), 40)),
  purse: figure(closed(int(-1e12, 1e12))), spent: figure(closed(list(int(0, 1e12), 12))), floods: figure(list(rec({ at: spot(), day: DAYS, n: int(1, 4) }), 12)),
  sum: figure(rec({}, { c: list(int(-1, 1000), 5), backlog: closed(COUNT), leak: SHARE, hurt: COUNT, tight: SHARE, low: SHARE, blocked: WHOLE, need: closed(list(COUNT, 5)), care: closed(list(COUNT, 5)), calm: closed(COUNT), stalls: closed(COUNT), mains: closed(COUNT) })), since: figure(DAYS),
  was: figure(closed(dict(list(int(0, 1e9), 5), 4096, SQUARE))),                                                                  // what each square was worth last month, kind by kind: what has been laid since is new
});
// ------------------------------------------------------------------------------------------------ vita G: margins
export const margins = rec({ aid: word(/^(minimo|normale|largo)$/) }, {
  street: figure(real(0, 1e6)), beds: figure(WHOLE), year: figure(list(COUNT, 12)), jobless: figure(PERCENT), was: figure(dict(real(0, 255), 2048, SQUARE)), pact: figure(dict(DAYS, 8, SQUARE)), tombs: figure(real(0, 1e7)), dead: figure(list(WHOLE, 30)), now: figure(WHOLE),
  turn: int(15, 30), away: figure(flag()), winter: flag(), asked: figure(closed(dict(DAYS, 8))),
  sum: figure(rec({}, { out: COUNT, strain: SHARE, own: COUNT, share: SHARE, mixed: SHARE, nursery: SHARE, elders: SHARE, left: SIGNED, homes: rec({}, { free: WHOLE, asked: WHOLE }), rising: word(SQUARE), falling: word(SQUARE) })),
});
// ------------------------------------------------------------------------------------------------ vita H: legality
export const legality = rec({ controls: word(/^(leggeri|normali|fitti)$/), tender: word(/^(ribasso|equa|rapida)$/), safe: flag(), books: flag() }, {
  works: dark(list(rec({ id: int(1, 2e9), type: word(/^[a-z][a-z0-9_]{0,23}$/), born: DAYS, at: spot(), day: DAYS, how: TERM, cost: WHOLE }, { late: WHOLE, flaw: int(0, 100), known: DAYS, fixed: flag(), wait: DAYS }), 120, { key: 'id' })),
  open: figure(list(rec({ id: int(1, 2e9), at: spot(), until: DAYS }, { late: flag() }), 24, { key: 'id' })), known: dark(list(rec({ id: int(1, 2e9), at: spot(), dept: TERM, price: WHOLE, day: DAYS }), 24, { key: 'id' })),
  grip: dark(dict(PERCENT, 512, SQUARE)), shield: dark(dict(DAYS, 8, SQUARE)), kept: figure(int(0, 400)), amnesty: figure(DAYS), seen: figure(WHOLE), traces: dark(list(rec({ day: DAYS, gain: WHOLE, by: text(80) }, { bound: flag() }), 24)), hand: dark(text(80)), // hand: in a city of the server, who owned it when the last of them was seen (server/city.mjs, signed)
  trust: figure(rec({ from: DAYS, until: DAYS, big: SHARE })), boost: figure(DAYS), asked: figure(closed(dict(DAYS, 8))), rng: dark(DICE), sum: figure(closed(rec({}, { k: SHARE, grip: SHARE, leak: COUNT, houses: WHOLE, slopes: WHOLE, waiting: WHOLE }))),
});
// ------------------------------------------------------------------------------------------------ vita I: country
export const country = rec({ land: word(/^(aperta|tutelata)$/), water: int(0, 2), stays: flag(), feasts: int(0, 150), team: int(0, 150) }, {
  since: figure(DAYS), sign: figure(int(0, 11)), rng: dark(DICE), vigour: figure(SHARE), crops: figure(list(rec({ n: COUNT }, { y: real(0, 1.2), wet: real(0, 12), k: int(0, 12) }), 7)), blight: figure(rec({ crop: int(1, 7), k: SHARE, until: DAYS })), lost: figure(list(WHOLE, 60)), peak: figure(COUNT),
  sea: figure(rec({ stock: SHARE, boats: real(0, 500) }, { rest: DAYS, quota: flag() })), mean: figure(rec({}, { tiles: COUNT, idle: COUNT, table: SHARE, product: COUNT, water: COUNT, dry: SHARE, stays: COUNT, sight: SHARE, old: COUNT })), novelty: figure(SHARE), crowd: figure(WHOLE),
  league: figure(rec({ div: int(1, 3), played: int(0, 14), table: list(rec({ p: int(0, 42), s: real(0, 150) }), 8) }, { rank: int(1, 8), ups: WHOLE, downs: WHOLE, titles: WHOLE })),
  event: figure(rec({ kind: TERM, big: flag(), phase: word(/^(bid|prep|on|after)$/) }, { answer: DAYS, start: DAYS, until: DAYS, ready: SHARE, done: SHARE, good: SIGNED, visitors: WHOLE, cost: closed(MONEY), at: spot() })),
  last: figure(closed(dict(DAYS, 12))), glow: figure(real(0, .1)), past: figure(list(rec({ year: int(1900, 9999), kind: TERM }, { value: int(-1e9, 1e9), day: DAYS, at: spot() }), 60)),
});
// ------------------------------------------------------------------------------------------------ vita J: vocation
const PART = real(0, 2);
export const vocation = rec({ effort: int(1, 3), train: int(0, 150) }, {
  goal: VOC, from: DAYS, since: figure(DAYS), rng: dark(DICE),                                                                    // from: the day of the last choice of a direction; it stays when the direction goes
  v: figure(dict(rec({ craft: PART, fame: PART }, { turn: PART, cyc: real(-10, 10), stance: word(/^(rinnova|difendi|lascia)$/), shield: DAYS, title: DAYS, called: int(0, 2), held: int(0, 24), low: int(0, 61), share: PART, near: PART, chain: PART, place: PART, seed: PART, market: PART, power: PART, lived: PART, grief: PART, zoned: COUNT, level: int(0, 4), crisis: flag() }), 8, /^[a-z]{4,8}$/)), // lived: the share people still remember; grief: how much its bad market hurts
  bid: figure(rec({ k: VOC, jobs: int(0, 3000), odds: PERCENT, until: DAYS, name: text(40), to: text(40) }, { full: flag(), pay: closed(MONEY), aid: closed(MONEY) })), // a company that is choosing between this town and two others
  lead: figure(rec({ k: VOC, name: text(40), jobs: int(0, 3000), until: DAYS, day: DAYS, mood: PERCENT }, { first: int(0, 3000), id: int(1, 2e9), aid: closed(MONEY), leaving: DAYS })), young: figure(list(rec({ id: int(1, 2e9), k: VOC, name: text(40), day: DAYS }, { big: flag(), rent: real(0, 100) }), 8, { key: 'id' })),
  past: figure(list(rec({ day: DAYS, kind: TERM, k: VOC }, { n: int(-1e9, 1e9), at: spot() }), 40)),
  sum: figure(rec({}, { dep: SHARE, best: VOC, cost: closed(MONEY), gain: closed(MONEY), work: COUNT, trades: dict(COUNT, 40, /^\d{1,2}$/), season: PART, open: SHARE, hill: SHARE, born: WHOLE, shut: WHOLE, dear: WHOLE, grown: WHOLE, told: DAYS })), // work: workers of shops, offices and workshops; born, shut, dear, grown: young firms
});

// ------------------------------------------------------------------------------------------------ the desk (desk.js): there as long as one of the six is
/** The six systems of the second group, in the order of the month. Each is on when its slot is there. */
export const SYSTEMS = Object.freeze(['times', 'wear', 'margins', 'legality', 'country', 'vocation']);
const KIND = /^[a-z][a-z_]{0,23}$/, OF = one(...SYSTEMS);
const matter = rec({ id: ID, kind: word(KIND), of: OF, born: DAYS, until: DAYS, urgency: int(1, 3) }, { at: spot(), data: dict(int(-1e9, 1e9), 8), note: text(80) });
export const desk = closed(rec({ next: figure(ID) }, {
  last: figure(DAYS), open: figure(matter), queue: figure(list(matter, 6, { key: 'id' })), thrift: figure(rec({ on: flag(), red: int(0, 999), black: int(0, 999) }, { since: DAYS })), asked: figure(list(DAYS, 12)),
  rest: dark(dict(rec({ day: DAYS, blank: int(0, 3) }, { years: real(0, 100) }), 48, KIND)),                                                              // dark: it would tell that the mayor has had an offer
  past: figure(list(rec({ id: ID, kind: word(KIND), day: DAYS, choice: TERM, by: one('person', 'default') }, { who: text(40), label: text(60) }), 24)),
  since: figure(dict(DAYS, 6, KIND)), turned: figure(DAYS), thanks: dark(real(-12, 10)),                                         // the day each system was switched on; the last time a switch was touched; goodwill given by the six that still stands: dark, because it moves by how a private letter was answered
}));

/** Slot -> shape, in the order in which the features work each month: what comes later reads this month's figures of what comes before, and last month's the other way round. The film has no slot: its record is a file of the server. */
export const SHAPES = Object.freeze({ districts, heritage, lines, times, wear, margins, legality, country, vocation, desk, politics, challenge });
export const SLOTS = Object.freeze(Object.keys(SHAPES));

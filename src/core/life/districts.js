// A - Quartieri (docs/VITA.md, 2). The numbers of the tiles are in world.district, the records in state.districts.
// Every function below is called by src/core/life/index.js, and only while the slot exists; what it returns now changes nothing.

/** true once the feature is finished: until then nothing of it is offered to people or programs. */
export const ready = false;
/**
 * Whose business each command is and which ground it touches: see 1.6. dept: a department or f(game, input); areas: districts it is about; tiles: places it touches (null: not tied to the ground);
 * wider: districts that may get larger: when one of them is entrusted to somebody, whoever governs has to agree. */
export const commands = {
  districts: { dept: 'all' },
  create_district: { dept: 'piano' }, edit_district: { dept: 'piano' }, paint_district: { dept: 'piano', wider: (game, i) => (i.erase ? [] : [i.district]) }, merge_districts: { dept: 'piano', wider: (game, i) => [i.into] }, delete_district: { dept: 'piano' }, suggest_districts: { dept: 'piano' },
  set_district_rule: { dept: (game, i) => RULE_DEPT[i.rule] ?? null, areas: (game, i) => [i.district] },
};
/** Who decides a rule where nobody has been entrusted with the district. */
export const RULE_DEPT = { tax_r: 'sindaco', tax_c: 'sindaco', tax_i: 'sindaco', height: 'piano', style: 'piano', historic: 'piano', rentals: 'piano', calm: 'strade', quiet: 'servizi', green: 'verde' };

/** The record of a district, or of the one a tile belongs to. */
export const byId = (state, id) => state.districts?.list.find(d => d.id === id) ?? null;
export const districtAt = (game, i) => (game.world.district?.[i] ? byId(game.state, game.world.district[i]) : null);

// ---- hooks (1.7)
/** Last look at a slot that has just been read from a save. */
export function check(slot, { world, state }) { return slot; }
/** Points added to the rate of the city for a building. key: 'R', 'C' or the industry. */
export function taxPoints(game, b, key) { return 0; }
/** Highest level a building may reach here, 1..5. */
export function maxLevel(game, b, i) { return 5; }
/** Times the chance that something new sprouts on a free lot. */
export function sproutRate(game, sector, i) { return 1; }
/** The traffic a driver expects on each street, in place of world.traffic, or null. Only for the searches: what is measured stays what it is. It may depend on world.traffic, world.district and the
 * rules, and on nothing else: it is worked out again when a city is opened, in the middle of a month too, and must come out the same. */
export function felt(sim) { return null; }
/** Changes the pull { R, C, I } before the ceilings. */
export function pull(sim, q) {}
/** Visitors of the month, after the rules. */
export function visitors(sim, v) { return v; }
/** After a data map has been worked out: 'coverage', 'pollution', 'density', 'value', 'crime', 'waste'. */
export function field(sim, name) {}
/** Yearly amounts of the budget. Only the lines of LIFE_LINES, and those already there. */
export function book(sim, income, expense) {}
/** Before the poll of the month: figures of each district. A generator, in slices of a few hundred buildings. */
export function* month(sim, { newYear }) {}

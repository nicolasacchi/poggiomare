// The economic model of the gulf. Every price, upkeep, output, capacity, radius, lifespan and year of the catalogue is computed here
// from physical inputs (ground, floor space, crews, machines, first use of a technique). DESIGN.md explains the reasoning and holds
// the resulting table, rewritten by `node scripts/model_table.mjs --write`. To change a number, change its cause.
//
// Unit of account: one florin pays a hundred days of work. A tile is a 40 m lot, sixteen hundred square metres.
import { MODERN_INPUTS } from './modern/definitions.js';
export const FLORIN_DAYS = 100, TILE_M = 40, WORK_YEAR = 250, TILE_AREA = TILE_M * TILE_M / 100; // area in hundreds of m²
export const WAGE = WORK_YEAR / FLORIN_DAYS;          // florins a year for one permanent worker
export const GROUND = 9;                              // florins to open one tile: 900 days for survey, terraces, drains and dry walls
export const GREEN = 5;                               // planting, paths and benches, per tile
export const REPAIR = 0.012;                          // share of the building cost spent every year to keep it standing
export const DETOUR = 1.3;                            // streets are longer than the crow flies
// florins per hundred m² of finished floor: labour and materials together
export const FINISH = { tettoia: 0.9, capanno: 2, corrente: 3.2, civico: 4.6, opera: 8 };
// metres a minute: how services and citizens reach each other
export const SPEED = { piedi: 60, ronda: 78, sirena: 125, ambulanza: 135, tram: 105, traghetto: 90 };
export const FIRST_YEAR = 1900;

/** Rounds the way a surveyor would: finer for small sums, coarser for large ones. */
export function tidy(v) {
  const step = v < 30 ? 1 : v < 200 ? 5 : v < 1000 ? 10 : v < 10000 ? 50 : 500;
  return Math.round(v / step) * step;
}
/** An input record becomes a line of the catalogue. */
export function derive(m) {
  const [w, h] = m.size, tiles = w * h, floor = tiles * TILE_AREA * (m.cover || 0) * (m.floors || 1);
  const mw = m.units ? m.units * m.unitMW : 0;
  const cost = tidy(tiles * GROUND + (m.green || 0) * tiles * GREEN + floor * FINISH[m.finish || 'corrente'] + (m.kit || 0) + mw * (m.perMW || 0));
  const upkeep = tidy((m.staff || 0) * WAGE + cost * REPAIR + mw * (m.fuel || 0) + (m.supplies || 0));
  const out = { w, h, cost, upkeep, year: m.since ? Math.max(FIRST_YEAR, m.since[0] + m.since[1]) : FIRST_YEAR };
  if (mw) { out.power = mw; if (m.smoke) out.pollution = Math.round(mw * m.smoke); }
  if (m.leaves) out.pollution = -Math.round(tiles * m.leaves);                         // grown trees take smoke out of the air
  if (m.staff >= 8) out.jobs = m.staff;
  if (m.care) out.capacity = Math.round(m.staff * m.care / 100) * 100;               // people one worker can look after
  if (m.minutes) out.radius = Math.round(m.minutes * SPEED[m.by] / TILE_M / DETOUR);
  if (m.wear !== undefined) out.life = m.wear;
  if (m.places) out.leisure = Math.round(tiles * m.places / 10) * 10;                 // residents for whom it is an evening out
  return out;
}

// size [front, depth] in tiles; cover = built share of the lot; kit = furnishings and machines in florins;
// units x unitMW machines at perMW florins, fuel florins per MW a year, smoke per MW, wear = years a set of machines lasts;
// staff, care (residents per worker), minutes by a mode of travel, since [first use in the world, years to reach the gulf].
export const INPUTS = {
  // --- energy
  pp_coal:    { size: [5, 4], cover: .25, floors: 1.2, finish: 'capanno', units: 3, unitMW: 45, perMW: 16, fuel: 1.3, smoke: .3, wear: 42, staff: 44, since: [1884, 14] },
  pp_oil:     { size: [3, 2], cover: .4, floors: 1, finish: 'capanno', units: 4, unitMW: 11, perMW: 10, fuel: 3.1, smoke: .36, wear: 26, staff: 12, since: [1897, 11] },
  pp_gas:     { size: [3, 3], cover: .3, floors: 1, finish: 'capanno', units: 3, unitMW: 38, perMW: 15, fuel: 2, smoke: .12, wear: 34, staff: 20, since: [1939, 19] },
  pp_hydro:   { size: [1, 1], cover: .3, floors: 1, finish: 'civico', units: 1, unitMW: 14, perMW: 26, wear: 0, staff: 2 },
  pp_wind:    { size: [2, 2], units: 3, unitMW: 3, perMW: 24, wear: 28, staff: 1, since: [1975, 9] },
  pp_solar:   { size: [4, 3], units: 12, unitMW: 2.75, perMW: 28, wear: 32, staff: 4, since: [1981, 13] },
  pp_nuclear: { size: [5, 5], cover: .3, floors: 1.5, finish: 'opera', units: 2, unitMW: 310, perMW: 29, fuel: .45, wear: 60, staff: 180, since: [1954, 10] },
  pp_tidal:   { size: [4, 2], cover: .4, floors: 1, finish: 'capanno', units: 8, unitMW: 9.5, perMW: 52, wear: 70, staff: 10, since: [1966, 46] },
  pp_geo:     { size: [3, 3], cover: .2, floors: 1, finish: 'capanno', units: 4, unitMW: 21, perMW: 44, smoke: .04, wear: 26, staff: 16, since: [1913, 8] },
  pp_wave:    { size: [3, 1], units: 12, unitMW: 2, perMW: 34, wear: 24, staff: 4, since: [2000, 31] },
  pp_fusion:  { size: [5, 4], cover: .4, floors: 2, finish: 'opera', units: 1, unitMW: 1800, perMW: 17, fuel: .04, wear: 46, staff: 150, since: [2050, 22] },
  pp_deep:    { size: [2, 2], cover: .3, floors: 1, finish: 'civico', units: 2, unitMW: 115, perMW: 34, wear: 55, staff: 18, since: [2100, 18] },
  // --- water and waste
  w_pump:     { size: [1, 1], cover: .15, finish: 'capanno', kit: 62, staff: 2 },
  w_tower:    { size: [1, 1], cover: .1, finish: 'civico', kit: 115, staff: 1 },
  w_treat:    { size: [4, 3], cover: .25, finish: 'capanno', kit: 540, staff: 16, care: 950, since: [1914, 14] },
  w_desal:    { size: [3, 2], cover: .4, finish: 'capanno', kit: 720, staff: 12, supplies: 62, since: [1965, 17] },
  w_fog:      { size: [2, 1], kit: 150, staff: 1, since: [1992, 15] },
  g_landfill: { size: [4, 4], cover: .02, finish: 'capanno', kit: 210, staff: 14 },
  g_recycle:  { size: [3, 2], cover: .5, finish: 'capanno', kit: 780, staff: 32, since: [1970, 3] },
  g_incin:    { size: [4, 3], cover: .35, floors: 1.5, finish: 'capanno', kit: 1900, units: 2, unitMW: 17, perMW: 30, smoke: .5, wear: 38, staff: 38, since: [1960, 9] },
  g_reuse:    { size: [3, 3], cover: .5, floors: 1.5, finish: 'civico', kit: 2600, staff: 24, since: [2080, 16] },
  // --- services
  s_police:   { size: [2, 2], cover: .35, floors: 2, finish: 'civico', kit: 40, staff: 32, minutes: 8, by: 'ronda' },
  s_prison:   { size: [5, 4], cover: .3, floors: 3, finish: 'corrente', kit: 120, staff: 56 },
  s_fire:     { size: [3, 2], cover: .35, floors: 1.6, finish: 'civico', kit: 95, staff: 34, minutes: 5.5, by: 'sirena' },
  s_hospital: { size: [4, 3], cover: .3, floors: 3, finish: 'civico', kit: 240, staff: 64, care: 190, minutes: 7.5, by: 'ambulanza' },
  s_clinic:   { size: [1, 1], cover: .35, floors: 2, finish: 'civico', kit: 32, staff: 10, care: 190, minutes: 7, by: 'piedi' },
  s_school:   { size: [3, 2], cover: .25, floors: 2, finish: 'civico', kit: 24, staff: 38, care: 125, minutes: 11, by: 'piedi' },
  s_college:  { size: [5, 4], cover: .18, floors: 3, finish: 'civico', kit: 210, staff: 82, care: 165, minutes: 15, by: 'tram' },
  s_library:  { size: [2, 1], cover: .45, floors: 2, finish: 'civico', kit: 36, staff: 9, minutes: 10, by: 'piedi', places: 480 },
  s_museum:   { size: [3, 2], cover: .4, floors: 2, finish: 'opera', kit: 110, staff: 20, minutes: 9, by: 'tram', places: 620 },
  // --- transport
  t_bus:      { size: [3, 2], cover: .3, finish: 'capanno', kit: 160, staff: 18, minutes: 12, by: 'piedi', since: [1905, 14] },
  t_rail:     { size: [3, 2], cover: .25, floors: 2, finish: 'civico', kit: 120, staff: 14, minutes: 9, by: 'piedi' },
  t_metro:    { size: [1, 1], cover: .2, finish: 'civico', kit: 215, staff: 8, minutes: 7, by: 'piedi', since: [1900, 26] },
  t_junction: { size: [2, 2], cover: .4, floors: 2, finish: 'civico', kit: 170, staff: 10, minutes: 9, by: 'piedi', since: [1900, 38] },
  t_ferry:    { size: [2, 2], cover: .2, finish: 'capanno', kit: 380, staff: 16, minutes: 6.5, by: 'traghetto' },
  // --- leisure
  p_garden:   { size: [1, 1], green: 1, supplies: 1, places: 220 },
  p_plaza:    { size: [2, 2], kit: 74, supplies: 5, places: 340 },
  p_big:      { size: [4, 3], green: 1, kit: 30, staff: 4, places: 240, leaves: 1.7 },
  p_zoo:      { size: [5, 4], green: 1, cover: .08, finish: 'civico', kit: 1150, staff: 36, places: 430 },
  p_arena:    { size: [5, 4], cover: .55, floors: 2.4, finish: 'civico', kit: 420, staff: 44, places: 760 },
  p_marina:   { size: [4, 2], cover: .06, finish: 'civico', kit: 520, staff: 14, places: 900 },
  p_beach:    { size: [3, 1], cover: .1, finish: 'tettoia', kit: 95, staff: 6, places: 700 },
  // --- works granted as honours: the town gives the labour, the council only keeps them open
  hw_scalinata: { size: [3, 2], green: 1, staff: 2, places: 430 },
  hw_vasche:    { size: [3, 2], staff: 8, places: 640 },
  hw_loggia:    { size: [3, 2], cover: .4, floors: 1, staff: 34, places: 210 },
  hw_teatro:    { size: [4, 3], staff: 12, minutes: 12, by: 'tram', places: 450 },
  hw_orto:      { size: [3, 3], green: 1, staff: 6, places: 180 },
  hw_voci:      { size: [2, 2], cover: .4, floors: 2, staff: 9, minutes: 14, by: 'piedi', places: 330 },
  hw_soccorso:  { size: [2, 2], cover: .4, floors: 2, staff: 14, places: 160 },
  hw_belvedere: { size: [2, 2], staff: 2, places: 560 },
  hw_cassa:     { size: [2, 2], cover: .4, floors: 2, staff: 12 },
  hw_vivaio:    { size: [2, 2], staff: 7, places: 90 },
  hw_ruota:     { size: [2, 2], staff: 3, places: 220 },
  hw_officina:  { size: [3, 2], cover: .45, floors: 1.5, staff: 34 },
  ...MODERN_INPUTS, // the contemporary city, see modern/definitions.js
  // vita E: wear
  e_yard:     { size: [2, 2], cover: .35, floors: 1, finish: 'capanno', kit: 70, staff: 12 },
  e_basin:    { size: [2, 2], green: 1, kit: 95, supplies: 2, places: 60, leaves: 1.5 },
  e_silo:     { size: [2, 2], cover: .7, floors: 5, finish: 'corrente', kit: 40, staff: 4, since: [1934, 24] },

  // vita F: times
  f_hall:     { size: [2, 1], cover: .45, floors: 2, finish: 'civico', kit: 75, staff: 9, since: [1951, 9] },
  f_shelter:  { size: [2, 2], cover: .4, floors: 1, finish: 'corrente', kit: 55, staff: 3, places: 160, minutes: 10, by: 'piedi' },

  // vita G: margins
  h_court:     { size: [2, 1], cover: .45, floors: 3, finish: 'corrente', kit: 6, staff: 1 },     // homes on the stairs round a yard
  h_block:     { size: [2, 2], cover: .4, floors: 5, finish: 'corrente', kit: 14, staff: 2 },
  h_tower:     { size: [3, 3], cover: .35, floors: 9, finish: 'corrente', kit: 90, staff: 6, since: [1938, 10] }, // nine floors want lifts
  s_nursery:   { size: [2, 1], cover: .4, floors: 1, finish: 'civico', kit: 20, staff: 14, care: 260, minutes: 9, by: 'piedi' },
  s_elders:    { size: [2, 2], cover: .4, floors: 3, finish: 'civico', kit: 90, staff: 26, care: 460 },
  s_daycentre: { size: [1, 1], cover: .5, floors: 1, finish: 'civico', kit: 12, staff: 8, care: 500 },
  s_hostel:    { size: [2, 1], cover: .5, floors: 2, finish: 'civico', kit: 24, staff: 14 },
  s_desk:      { size: [1, 1], cover: .4, floors: 2, finish: 'civico', kit: 10, staff: 8 },
  s_cemetery:  { size: [4, 4], green: 1, cover: .04, floors: 1, finish: 'opera', kit: 60, staff: 6 },
  c_hall:      { size: [3, 2], cover: .45, floors: 3, finish: 'opera', kit: 120, staff: 60 },
  c_market:    { size: [3, 2], cover: .7, floors: 1, finish: 'civico', kit: 40, staff: 10, places: 160 },
  c_meeting:   { size: [2, 1], cover: .5, floors: 1.5, finish: 'opera', kit: 20, staff: 2, places: 320 },
  // vita H: legality
  c_law:       { size: [3, 2], cover: .45, floors: 3, finish: 'civico', kit: 80, staff: 44 },
  // vita I: country
  k_press:    { size: [2, 2], cover: .4, floors: 1, finish: 'capanno', kit: 130, staff: 12 },
  k_landing:  { size: [2, 1], cover: .2, floors: 1, finish: 'tettoia', kit: 105, staff: 5 },
  k_pitch:    { size: [3, 2], cover: .06, floors: 1, finish: 'tettoia', green: 1, kit: 28, staff: 3, places: 330 },
  k_fair:     { size: [3, 3], cover: .03, floors: 1, finish: 'tettoia', green: 1, kit: 55, staff: 3, places: 260 },
  k_pavilion: { size: [3, 2], cover: .45, floors: 1, finish: 'opera', kit: 160, staff: 14, places: 420 },

  // vita J: vocation
  v_istituto: { size: [4, 3], cover: .28, floors: 2, finish: 'civico', kit: 260, staff: 46, since: [1878, 22] },
  v_fondo:    { size: [2, 1], cover: .5, floors: 2, finish: 'civico', kit: 20, staff: 12, supplies: 90, since: [1946, 12] },
  v_pista:    { size: [5, 4], cover: .06, finish: 'capanno', kit: 780, staff: 24, supplies: 30, since: [1907, 10] },
  v_calcolo:  { size: [2, 2], cover: .45, floors: 2, finish: 'civico', kit: 980, staff: 24, supplies: 20, since: [1951, 12] },
  v_scalo:    { size: [4, 2], cover: .35, finish: 'capanno', kit: 820, staff: 30, supplies: 12 },
  v_cucina:   { size: [3, 2], cover: .4, floors: 2, finish: 'civico', kit: 240, staff: 26, supplies: 24, since: [1895, 9] },
  v_polo:     { size: [4, 3], cover: .3, floors: 3, finish: 'civico', kit: 1250, staff: 58, supplies: 60, since: [1932, 18] },
  v_teatri:   { size: [5, 4], cover: .4, floors: 1.3, finish: 'capanno', kit: 960, staff: 40, supplies: 26, since: [1909, 7] },
  v_palazzo:  { size: [4, 3], cover: .42, floors: 2, finish: 'opera', kit: 160, staff: 30, supplies: 18, since: [1938, 16] },
  v_prove:    { size: [4, 3], cover: .15, floors: 1, finish: 'civico', kit: 1080, staff: 26, supplies: 26, since: [1899, 11] },

};

/** People in a municipal building: 50 m² of floor for each, stairs and cellars included. */
export const lodged = id => { const m = INPUTS[id]; return Math.round(m.size[0] * m.size[1] * TILE_AREA * 100 * m.cover * m.floors / 50); };

// --- lots built by private citizens: people per tile = floor space of the level / space each one takes
const lots = (cover, floors, each) => floors.map((f, i) => Math.round(TILE_AREA * 100 * (Array.isArray(cover) ? cover[i] : cover) * f / each));
export const LOTS = {
  RL: { people: lots([.18, .22, .26, .3, .34], [1.3, 1.7, 2, 2.3, 2.6], 54) },  // houses with a garden, 54 m² each resident, stairs and stores included
  RH: { people: lots(.42, [3, 5, 8, 12, 18], 62) },                              // stairwells, lifts and courtyards weigh more
  CL: { people: lots([.2, .26, .32, .38, .44], [1, 1.2, 1.4, 1.7, 2.1], 53) },   // a shop assistant or a customer's table every 53 m²
  CH: { people: lots(.45, [2, 4, 7.5, 12, 19], 49) },
  IL: { people: lots([.3, .36, .42, .48, .54], [1, 1.1, 1.3, 1.5, 1.7], 60) },   // benches and yards
  IH: { people: lots(.5, [1, 1.8, 2.9, 4.2, 5.8], 33) },                         // lines, two shifts
};

// --- works on the land: days of work for one tile of line (40 m), in florins
const LINE = {                    // [days of work, days of materials] per tile
  raise: [1700, 400], tree: [150, 50], water: [6900, 600], road: [560, 340], highway: [2500, 1900], ramp: [1900, 1200], rail: [1100, 1200], tram: [850, 900],
  bike: [260, 140], tunnel: [9800, 3700], metro: [7600, 3900], wire: [90, 110], pipe: [180, 120],
};
const SURVEY = { z_rl: 380, z_rh: 860, z_cl: 560, z_ch: 1150, z_il: 480, z_ih: 1040, z_port: 12600, z_air: 18800 }; // plots, kerbs and drains; quays and aprons for the last two
export const TOOL_PRICE = Object.fromEntries([
  ...Object.entries(LINE).map(([k, [a, b]]) => [k, Math.round((a + b) / FLORIN_DAYS)]),
  ...Object.entries(SURVEY).map(([k, d]) => [k, d > 9000 ? Math.round(d / FLORIN_DAYS / 5) * 5 : Math.round(d / FLORIN_DAYS)]),
]);
// a bridge tile: the deck, two piers with their caissons, and boats instead of carts
export const BRIDGE = Math.round((1.6 + 2.1 + 0.8) * 10) / 10;
export const TOOL_YEAR = { highway: 1924 + 10, ramp: 1924 + 10, bike: 1966 + 12, metro: 1900 + 26 };
// yearly care of one tile of line, in florins: patches, rails, lamps, pumps
export const LINE_KEEP = { road: .4, highway: 1.5, rail: .65, tram: .75, bike: .1, metro: 1.5, wire: .03, pipe: .04 };

/** A phase of a great work: earth, floor space and special equipment, then the crew that must be found in town. */
export const HARD_GROUND = 20;                         // a cliff, a tidal flat or the open water ask twenty times the ground work of a flat lot
export const HARD_SITE = 1.6;                          // and everything built there takes 60% more, because it arrives by boat or on shoulders
export function phaseCost({ tiles, cover = 0, floors = 1, finish = 'civico', kit = 0 }) { return tidy(tiles * GROUND * HARD_GROUND + (tiles * TILE_AREA * cover * floors * FINISH[finish] + kit) * HARD_SITE); }

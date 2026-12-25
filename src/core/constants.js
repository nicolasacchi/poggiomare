// Shared constants. Pure data: no DOM, no three.js.
export const SIZES = { small: 64, medium: 96, large: 128 };
export const MAX_HEIGHT = 24;
export const SEA_LEVEL = 4;          // default; each world stores its own seaLevel
export const HEIGHT_SCALE = 0.42;    // world units per height step; one tile = 1x1 world unit

export const WATER = { NONE: 0, SEA: 1, FRESH: 2 };

export const ZONE = { NONE: 0, R_LOW: 1, R_HIGH: 2, C_LOW: 3, C_HIGH: 4, I_LOW: 5, I_HIGH: 6, PORT: 7, AIRPORT: 8 };
export const ZONE_SECTOR = [null, 'R', 'R', 'C', 'C', 'I', 'I', 'P', 'A'];

// Surface network bitmask (world.net)
export const NET = { ROAD: 1, RAIL: 2, WIRE: 4, HIGHWAY: 8, TRAM: 16, BIKE: 32, RAMP: 64, BRIDGE: 128, TUNNEL: 256 };
// Underground bitmask (world.under)
export const UNDER = { PIPE: 1, METRO: 2 };
// Tile hazard (world.hazard)
export const HAZ = { NONE: 0, FIRE: 1, RUBBLE: 2, RADIATION: 3, FLOOD: 4, RIOT: 5, TOXIC: 6, LAVA: 7 };

// Game time: 1 day = DAY_MS real ms at speed 1. Months are 30 days, years 360 days.
export const DAY_MS = 400;
export const SPEEDS = [0, 1, 3, 9];  // pause, slow, normal, fast
export const DAYS_PER_MONTH = 30;
export const MONTHS_PER_YEAR = 12;
export const MONTH_NAMES = ['Gennaio','Febbraio','Marzo','Aprile','Maggio','Giugno','Luglio','Agosto','Settembre','Ottobre','Novembre','Dicembre'];
export const START_YEARS = [1900, 1950, 2000, 2050];
export const DIFFICULTY = {
  easy:   { label: 'Rilassata', funds: 50000, demand: 1.15, disaster: 0.5 },
  normal: { label: 'Equilibrata', funds: 25000, demand: 1.0, disaster: 1 },
  hard:   { label: 'Impegnativa', funds: 10000, demand: 0.88, disaster: 1.6 }, // funds start as a bond debt
};
export const INDUSTRY_SECTORS = ['agroalimentare','tessile','siderurgia','chimica','meccanica','elettronica','cantieristica','media','biotecnologie','turismo','logistica'];
export const DIRS = [[0,-1],[1,0],[0,1],[-1,0]]; // N,E,S,W

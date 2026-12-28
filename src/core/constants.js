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
/** Six moments in the life of the gulf. ahead: techniques this town already owns before their year. */
export const ERAS = [
  { id: 'lampare', year: 1908, name: 'Il borgo delle lampare', premise: 'Dodici barche, una strada bianca e un motore a nafta comprato a rate dai pescatori. Il golfo è tutto da disegnare.', ahead: ['t_bus'], start: 'lampare', note: 'Un molo, la prima luce elettrica e gli autobus prima di tutti.' },
  { id: 'mareggiata', gift: 6000, year: 1949, name: 'Dopo la grande mareggiata', premise: 'Il mare si è portato via il lungomare in una notte. Restano macerie, gente testarda e un aiuto della regione.', ahead: ['pp_gas'], start: 'mareggiata', note: 'Case ferite da sgomberare, un ambulatorio e il metano in anticipo.' },
  { id: 'litoranea', year: 1974, name: 'La strada litoranea', premise: 'È arrivato l\'asfalto e con lui l\'estate degli altri. Officine, villeggianti e fumo si contendono la stessa costa.', ahead: ['pp_wind'], start: 'litoranea', note: 'Un paese già operoso, con un mulino a vento di prova.' },
  { id: 'riscoperta', year: 2012, name: 'Il golfo riscoperto', premise: 'La fabbrica ha chiuso, i ragazzi sono partiti. Qualcuno però compra una casa a due soldi e apre le finestre.', ahead: ['pp_wave'], start: 'riscoperta', note: 'Capannoni vuoti, un museo e le boe elettriche in anticipo.' },
  { id: 'ritorno', year: 2058, name: 'Ritorno dal mare alto', premise: 'Due generazioni sull\'altopiano ad aspettare che l\'acqua si fermasse. Si è fermata: si torna giù, con altre idee.', ahead: ['pp_fusion'], start: 'ritorno', note: 'Un avamposto a specchi e maree, con la fusione già a portata.' },
  { id: 'quieto', year: 2103, name: 'Il golfo quieto', premise: 'Le macchine fanno quasi tutto e la gente ha tempo. Un paese intero vuole sapere come si vive bene.', ahead: ['pp_deep'], start: 'quieto', note: 'Un villaggio nel bosco, con tram, riuso e pozzi profondi.' },
];
export const START_YEARS = ERAS.map(e => e.year);
export const NEUTRAL_TAX = 10, MAX_TAX = 24;  // percent; TAX_BITE turns a rate into what is really collected
export const TAX_BITE = 0.7;                  // three florins in ten are lost to exemptions, arrears and cousins
/**
 * Three seas to sail. No debts to start from: the levers are the regional allowance that fades, the patience of the prefecture, how steeply a big city
 * costs, how generous neighbours are and how often nature calls. aid: [florins in the first year, years before it ends]; patience: months in the red [commissioner, end].
 */
export const DIFFICULTY = {
  easy:   { label: 'Bonaccia', funds: 36000, demand: 1.12, disaster: 0.5, living: 0.6, aid: [2400, 6], patience: [18, 48], deals: 1.12, merit: 0.8, note: 'Aiuti della regione per sei anni, vicini generosi, prefettura paziente.' },
  normal: { label: 'Brezza', funds: 21000, demand: 1, disaster: 1, living: 0.92, aid: [900, 4], patience: [12, 36], deals: 1, merit: 1, note: 'Un piccolo aiuto per quattro anni, poi la città cammina da sola.' },
  hard:   { label: 'Maestrale', funds: 13500, demand: 0.9, disaster: 1.6, living: 1.1, aid: [0, 0], patience: [9, 24], deals: 0.85, merit: 1.25, note: 'Nessun aiuto, vicini esosi, tempo cattivo e lodi da sudare.' },
};
/** What the workshops of the gulf make. */
export const INDUSTRY_SECTORS = ['conserve', 'telai', 'fornaci', 'fonderie', 'saponi', 'cantieri', 'officine', 'strumenti', 'alghe'];
export const DIRS = [[0,-1],[1,0],[0,1],[-1,0]]; // N,E,S,W

// Words and ceilings of "vita" that other files need while they are loading (economy.js, approval.js): pure data, no imports. Seen through src/core/life/index.js.
/** Rows of the budget that appear only in a city that has the slot: they are not in BUDGET_LINES, or every city would get them. */
export const LIFE_LINES = {
  income: { rents: 'Affitti comunali', country: 'Campagna e pesca', civic: 'Biglietti e feste', vocation: 'Valore dei mestieri' },
  expense: {
    districts: 'Regole dei quartieri', heritage: 'Restauri e tutele', lines: 'Linee del trasporto',
    times: 'Tempi difficili e protezione civile', wear: 'Lavori e manutenzione', margins: 'Casa e cura', legality: 'Controlli e trasparenza', country: 'Tutela dei campi', civic: 'Feste, squadra ed eventi', vocation: 'Vocazione',
  },
};
/** The slot a row belongs to, where it has not the same name. */
export const ROW_SLOT = { rents: 'margins', civic: 'country' };
/** Reasons of the poll that only these features give (approval.js adds the words to its own). */
export const LIFE_ISSUES = {
  heritage: 'Case antiche trascurate', lines: 'Mezzi affollati', promises: 'Promesse non mantenute', rules: 'Regole dei quartieri',
  wear: 'Strade e tubi malandati', parking: 'Macchine dappertutto', times: 'I tempi', margins: 'Persone senza casa', cemetery: 'Cimitero senza posto', blackmail: 'Botteghe sotto ricatto', trust: 'Poca fiducia nel comune', campagna: 'Campagna abbandonata', feste: 'Poche feste', folla: 'Troppa folla per l\'evento', mestieri: 'Il lavoro della città',
};
/** How far the six systems may move each effect together, before it meets laws and modern times. A railing, not the way the game works. Every key of FX_KEYS (sim/shared.js) is here. */
export const LIFE_LIMIT = {
  approval: [-.08, .04], health: [-.12, .10], education: [-.02, .04], tourism: [-.40, .55], demandR: [-.05, .03], demandC: [-.08, .05], demandI: [-.08, .06], water: [-.20, .35], traffic: [0, .15], transit: [-.25, 0],
  crime: [0, .08], sea: [-.10, .02], pollution: [-.12, .25], waste: [0, .10], power: [-.10, .06], quake: [-.25, 0], fire: [-.25, 0], surge: [0, .25], slide: [0, .25], loans: [0, 2.25],
};
/** Taxes on homes, shops and workshops never fall under this part by what the six take away; how much their reasons may weigh together at the poll, by difficulty. */
export const LEAST_TAX = .75, POLL_CAP = { easy: .35, normal: .5, hard: .6 };

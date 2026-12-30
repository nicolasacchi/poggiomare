// Names of the data maps of "vita", as they are in OVERLAYS (docs/VITA.md, 1.8). A line is added only when the map can be drawn, by the page (src/render/life/legends.js) and as text (src/api/life/maps.js).
export const LIFE_OVERLAYS = {
  // A: districts, heritage
  districts: 'Quartieri', heritage: 'Edifici storici',

  // C: lines
  lines: 'Linee e fermate',

  // E: wear
  wear: 'Stato delle cose', drains: 'Fogne e allagamenti',

  // F: times

  // G: margins
  incomes: 'Redditi',

  // H: legality
  legality: 'Regole',

  // I: country
  crops: 'Campi e colture',

  // J: vocation
  vocation: 'Mestieri',

};

/** The layers of figures a map is worked out from, when it is not one of them: the page asks the server for those (App.layers). */
export const LIFE_NEEDS = Object.freeze({ incomes: ['value'] });
/** The system a map belongs to: where that is off, the map is not offered. */
const LIFE_OF = Object.freeze({ incomes: 'margins', legality: 'legality' });
export const mapOff = (state, id) => LIFE_OF[id] !== undefined && !!state && state[LIFE_OF[id]] === undefined;

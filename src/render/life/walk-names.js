// D - Scendere in strada: what is written over the doors. Every name is made up for this town; a shop keeps its own because it is drawn from the numbers of its house. The words of all the signs are written once into
// one sheet, as a cover of 0..255, and the shader of walk-rooms.js paints them in the colours of each board. Pure but for sheet().
/** Shops: the word that hangs over the pavement, their names, what stands in the window (see GOODS in walk-rooms.js), from which year. */
export const SHOPS = [
  { word: 'PANE', names: ['Forno Perla', 'Forno dei Due Gradini'], goods: 1 }, { word: 'BAR', names: ['Bar dello Scoglio', 'Caffè Sottovento'], goods: 0 }, { word: 'DROGHERIA', names: ['Drogheria Olivastri', 'Bottega di Zita'], goods: 0 }, { word: 'FRUTTA', names: ['Frutta Montalba', 'L’Orto in Piazza'], goods: 1 },
  { word: 'VINI', names: ['Vini Pietrasole', 'Mescita Grottanera'], goods: 0 }, { word: 'FIORI', names: ['Fiori Malvina', 'Il Gelsomino Storto'], goods: 1 }, { word: 'LIBRI', names: ['Libreria Voltapagina', 'Carta e Vento'], goods: 3 }, { word: 'FERRAMENTA', names: ['Ferramenta Bullesi'], goods: 2 },
  { word: 'SARTORIA', names: ['Sartoria Filidoro', 'Ago e Marea'], goods: 2 }, { word: 'SCARPE', names: ['Calzature Passolieve'], goods: 3 }, { word: 'GELATI', names: ['Gelati Nevischio', 'Limone e Neve'], goods: 1 }, { word: 'BARBIERE', names: ['Barbiere Ulderigo'], goods: 0 },
  { word: 'FARMACIA', names: ['Farmacia Salvastella'], goods: 0 }, { word: 'TRATTORIA', names: ['Trattoria Mezzaluna', 'Da Nerina'], goods: 0 }, { word: 'OROLOGI', names: ['Orologi Contrattempo'], goods: 3 }, { word: 'STOFFE', names: ['Stoffe Damiselli'], goods: 2 },
  { word: 'PESCE', names: ['Pescheria Maretta'], goods: 1 }, { word: 'FOTO', names: ['Foto Lampadina'], goods: 3, from: 1930 }, { word: 'BICI', names: ['Bici Pedalenta'], goods: 2, from: 1920 }, { word: 'DISCHI', names: ['Dischi Controvento'], goods: 3, from: 1955 },
];
/** Offices and hotels. */
export const OFFICES = ['Assicurazioni La Bussola', 'Studio Tre Cipressi', 'Compagnia dei Moli Nuovi', 'Albergo Belvento', 'Uffici Palmarosa', 'Editrice Grillaia', 'Agenzia Largomare', 'Banco dei Naviganti'];
/** Works: by the trade the city gives them (INDUSTRY_SECTORS). */
export const WORKS = { conserve: 'Conserve Marisalda', telai: 'Telai Brughetti', fornaci: 'Fornaci Terrarossa', fonderie: 'Fonderie Mastrovulca', saponi: 'Saponi Biancaspuma', cantieri: 'Cantieri Drizzasole', officine: 'Officine Grecalotti', strumenti: 'Strumenti Finocorda', alghe: 'Alghe Verdefondo' };

const LIST = []; /** Where each line is in the sheet. */
export const AT = new Map(); for (const t of [...SHOPS.flatMap(s => [s.word, ...s.names]), ...OFFICES, ...Object.values(WORKS)]) if (!AT.has(t)) { AT.set(t, LIST.length); LIST.push(t); }
export const LINES = Object.freeze(LIST), ACROSS = 2, DOWN = Math.ceil(LIST.length / ACROSS);
/** Wide over tall of a line as it is written: worked out from the letters, so it is known without a page; the sheet squeezes each line into it. */
const NARROW = /[ilI’.,\s]/, WIDE = /[mwMWOQGDNHAUVCRB]/; export const ratio = t => Math.min(7.6, .5 + [...t].reduce((n, c) => n + (NARROW.test(c) ? .30 : WIDE.test(c) ? .72 : .54), 0));
/** The corner of the sheet where a line is: [u0, v0, u1, v1], v upwards. */
export function region(t) { const k = AT.get(t); if (k === undefined) return null; const x = k % ACROSS, y = (k / ACROSS) | 0, w = ratio(t) / 8; return [x / ACROSS, 1 - (y + .96) / DOWN, (x + w) / ACROSS, 1 - (y + .04) / DOWN]; }

/** A place of the sheet where nothing is written. */
export const BLANK = [.985 / ACROSS, 1 - .5 / DOWN];

/** The shop of a house: n is a number of it, 0..1. */
export function shopOf(n, year) { const l = SHOPS.filter(s => !s.from || year >= s.from), s = l[Math.min(l.length - 1, Math.floor(n * l.length))], k = Math.floor(n * l.length * 97) % s.names.length; return { word: s.word, name: s.names[k], goods: s.goods }; }

let kept = null;
/** All the lines written on one sheet: { data, width, height }, one byte for each point; null where there is no page to write on. size: width of the sheet. */
export function sheet(size = 1024) {
  if (kept?.width === size) return kept; if (typeof document === 'undefined') return null; const w = size / ACROSS, h = w / 8, c = document.createElement('canvas'); c.width = size; c.height = Math.ceil(h * DOWN); const g = c.getContext('2d', { willReadFrequently: true }); if (!g) return null;
  g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = '#fff'; g.textBaseline = 'middle'; g.textAlign = 'center'; const FACES = [`700 ${h * .70}px "Palatino Linotype",Palatino,"URW Palladio L","Book Antiqua",Georgia,serif`, `600 ${h * .68}px "Gill Sans","Gill Sans MT",Optima,Candara,"Trebuchet MS","Noto Sans",sans-serif`, `italic 700 ${h * .70}px "Palatino Linotype",Palatino,"URW Palladio L",Georgia,serif`];
  LINES.forEach((t, k) => { g.font = FACES[t === t.toUpperCase() ? 1 : k % 3]; const x = k % ACROSS, y = (k / ACROSS) | 0, wide = ratio(t) * h, m = g.measureText(t).width; g.save(); g.translate(x * w + wide / 2, (y + .53) * h); g.scale(Math.min(1.25, wide * .93 / m), 1); g.fillText(t, 0, 0); g.restore(); });
  const px = g.getImageData(0, 0, c.width, c.height).data, data = new Uint8Array(c.width * c.height); for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) data[(c.height - 1 - y) * c.width + x] = px[(y * c.width + x) * 4]; return kept = { data, width: c.width, height: c.height };
}

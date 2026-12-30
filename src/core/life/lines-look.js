// The colours of the lines and what is written on them. Only data and pure functions: the core chooses a free colour, the page paints with them, the map is drawn with them.
/** [name, colour]. All of them carry white writing except those marked, and the first twelve are the ones told apart best, also by who confuses red and green. */
export const LINE_COLORS = [
  ['Rosso corallo', '#c8372d'], ['Blu mare', '#1f5fa8'], ['Giallo limone', '#e6b012'], ['Verde pino', '#1d7a4c'], ['Viola uva', '#7a3f98'], ['Arancio', '#e07b1a'], ['Celeste', '#3fa7d6'], ['Bruno', '#7a4a21'],
  ['Rosa', '#e07aa5'], ['Verde mela', '#8ab62c'], ['Blu notte', '#22305e'], ['Turchese', '#17948f'], ['Granata', '#7d1f3c'], ['Lilla', '#a58bd0'], ['Oliva', '#75762a'], ['Grigio ferro', '#56616b'],
  ['Pesca', '#efa07a'], ['Indaco', '#4648b0'], ['Menta', '#6cc4a1'], ['Magenta', '#c22d86'], ['Senape', '#b98a17'], ['Petrolio', '#175066'], ['Salmone', '#dd6b5b'], ['Verde bosco', '#36502b'],
  ['Azzurro polvere', '#7f9fc4'], ['Terracotta', '#a9532b'], ['Prugna', '#54264f'], ['Sabbia', '#c9ab72'], ['Smeraldo', '#0f9a5f'], ['Ciliegia', '#a3121f'], ['Acciaio', '#7b8a99'], ['Cacao', '#4a2c1c'],
];
export const colorOf = l => LINE_COLORS[l.color]?.[1] ?? LINE_COLORS[0][1];
const rgb = c => [1, 3, 5].map(k => parseInt(c.slice(k, k + 2), 16)), light = c => { const [r, g, b] = rgb(c); return (0.299 * r + 0.587 * g + 0.114 * b) / 255; };
/** Ink or paper, whichever is read better on this colour. */
export const inkOn = c => (light(c) > 0.62 ? '#17324a' : '#fffaf0');
const LINEAR = c => rgb(c).map(v => ((v / 255) ** 2.2)), SEEN = LINE_COLORS.map(([, c]) => { const [r, g, b] = LINEAR(c), l = Math.cbrt(0.41 * r + 0.54 * g + 0.05 * b), m = Math.cbrt(0.21 * r + 0.68 * g + 0.11 * b), s = Math.cbrt(0.09 * r + 0.28 * g + 0.63 * b); return [0.21 * l + 0.79 * m, 1.98 * l - 2.43 * m + 0.45 * s, 0.026 * l + 0.78 * m - 0.81 * s]; });
const apart = (a, b) => { const p = SEEN[a], q = SEEN[b]; return Math.hypot((p[0] - q[0]) * 1.2, p[1] - q[1], p[2] - q[2]); };
/** The colour most different from those in use; the first ones are preferred while they are free. */
export function freshColor(list) { const used = [...new Set(list.map(l => l.color))]; if (!used.length) return 0; let best = 0, far = -1; for (const most of [12, 32]) { for (let k = 0; k < most; k++) { const d = Math.min(...used.map(u => apart(k, u))); if (d > far + 1e-9) { far = d; best = k; } } if (far > 0.1) break; } return best; }
/** «Linea N», with the first number that is free. */
export function freshName(list) { const used = new Set(list.map(l => l.name)); for (let k = 1; ; k++) if (!used.has(`Linea ${k}`)) return `Linea ${k}`; }
/** What is written on the vehicles and at the ends of the map: the number or the letter in the name, otherwise the first letters; two lines never carry the same. Returns Map id -> sign. */
export function signsOf(list) {
  const out = new Map(), used = new Set(), give = (l, s) => { if (!s || used.has(s)) return false; used.add(s); out.set(l.id, s); return true; };
  const own = l => /(?:^|\s)(\d{1,3}|[A-Z])$/.exec(l.name)?.[1], first = l => l.name.replace(/^linea\s+((del|della|dei|delle|dello|degli|di|da)\s+|dell['’])?/i, '').replace(/[^\p{L}\p{N}]/gu, '');
  for (const l of list) give(l, own(l)); for (const l of list) if (!out.has(l.id)) { const t = first(l), a = t.slice(0, 1).toUpperCase(); if (give(l, a) || give(l, a + t.slice(1, 2).toLowerCase()) || give(l, a + t.slice(2, 3).toLowerCase())) continue; for (let k = 1; !give(l, a + k); k++); } return out;
}
/** Each reason, and what to do about it. */
export const REASONS = {
  few_homes: ['Vicino alle fermate abita poca gente', 'Porta la linea fra le case, o fai crescere un quartiere lungo il percorso.'], no_jobs: ['Alle fermate c’è chi abita ma non dove lavora', 'Allungala fino a officine, negozi o uffici.'], short: ['È troppo corta: a piedi si fa prima', 'Allungala: conviene salire quando la strada da fare è lunga.'],
  far_stops: ['Le fermate sono poche e lontane fra loro', 'Aggiungi fermate in mezzo, una ogni sei caselle circa.'], faster_by_car: ['In auto o a piedi si fa prima', 'Accorcia i giri larghi, metti le fermate più vicine a case e lavoro, o portala dove le strade sono più piene.'], long_wait: ['Si aspetta troppo', 'Metti più mezzi nelle ore di punta, o accorcia la linea.'],
  too_dear: ['Il biglietto è troppo caro', 'Riportalo verso quello solito.'], doubled: ['Un’altra linea fa lo stesso giro', 'Spostala dove non passa nessuno, o uniscile.'], beside: ['Corre accanto ai tram, che passano su tutti i binari e fanno prima', 'Portala dove non ci sono binari, oppure fa’ che li incroci invece di seguirli.'],
  too_many: ['Ha più mezzi di quanti servano', 'Togline qualcuno nelle ore di punta.'], broken: ['Manca un pezzo del percorso', 'Rimetti la strada, i binari o la galleria, oppure sposta le fermate.'], full: ['I mezzi sono pieni e qualcuno resta a terra', 'Aggiungi mezzi nelle ore di punta, o una seconda linea accanto.'],
};

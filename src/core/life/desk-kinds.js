// Every question the city can ask (docs/VITA2.md, 2): whose it is, how urgent, how long before it may come back, who answers. Pure data, so that the server, the protocol and the page can read it
// without the simulation. What a card says and what an answer does is in the file of its system, under `kinds`.
//   name      in the list of the last answers     of        the slot it belongs to
//   urgency   1 a choice, 2 better soon, 3 now
//   rest      years before the same kind again    dept      the department that answers; null: it depends on the matter, and `kinds[kind].dept(game, m)` of the system says it
// Each builder may change the rows of his systems, and only those.
//   private   'always' or 'open': only who may answer reads what it is about ('open': as long as nobody has answered)
const q = (name, of, urgency, rest, dept, more) => Object.freeze({ name, of, urgency, rest, dept, ...more });
export const KINDS = Object.freeze({
  // E
  drains: q('Le fogne sotto la pioggia', 'wear', 1, 10, 'acqua'), bill: q('Il conto delle manutenzioni', 'wear', 1, 5, 'sindaco'), bridge_tired: q('Un ponte stanco', 'wear', 2, 2, 'strade'), bridge_shut: q('Un ponte da chiudere', 'wear', 3, 0, 'strade'),
  // F
  lean: q('Tempi magri', 'times', 1, 8, 'sindaco'), arrivals: q('Chi arriva da fuori', 'times', 1, 0, 'sindaco'), closing: q('Una fabbrica che chiude', 'times', 2, 0, 'piano'), drought: q('La siccità', 'times', 2, 0, 'acqua'), woods: q('I boschi secchi', 'times', 2, 0, 'servizi'), epidemic: q('L’epidemia', 'times', 3, 0, 'servizi'), snow: q('La grande nevicata', 'times', 3, 0, 'strade'), bridge_down: q('Un ponte caduto', 'times', 3, 0, 'strade'),
  // G
  evictions: q('Gli sfratti', 'margins', 1, 4, 'servizi'), dear: q('Affitti troppo alti', 'margins', 1, 5, 'piano'), emptying: q('Un quartiere che si svuota', 'margins', 1, 5, 'piano'), cemetery: q('Il cimitero pieno', 'margins', 1, 6, 'servizi'), winter: q('L’inverno di chi non ha casa', 'margins', 1, 3, 'servizi'),
  // H
  flaw: q('Un lavoro fatto male', 'legality', 1, 4, null), houses: q('Le case senza licenza', 'legality', 1, 6, 'piano'), blackmail: q('Botteghe sotto ricatto', 'legality', 1, 6, 'sindaco'), favour: q('Una lettera riservata', 'legality', 1, 3, 'sindaco', { private: 'always' }),
  // I
  fields_law: q('La terra dei campi', 'country', 1, 15, 'piano'), nets: q('Il mare che si svuota', 'country', 1, 10, 'verde'), bid: q('Un grande evento', 'country', 1, 3, 'sindaco'), legacy: q('Dopo la festa', 'country', 1, 0, 'sindaco'), blight: q('La malattia dei campi', 'country', 2, 15, 'verde'),
  // J: 180 days between two of them (desk.since)
  voc_lean: q('Il mestiere della città', 'vocation', 1, 25, 'sindaco'), voc_turn: q('Un mestiere che cambia', 'vocation', 1, 0, 'piano'), voc_lead: q('Una grande azienda', 'vocation', 1, 4, 'sindaco', { private: 'open' }),
});
/** How many days a card stays open, by urgency; days after the last card of any sort; how long it may wait to be opened. */
export const TERMS = Object.freeze({ open: [0, 60, 45, 20], gap: [0, 60, 30, 0], wait: [0, 180, 180, 5] });

/** What everybody in the city may know of a matter whose kind is for one office only: that something waits, how urgent it is and until when. */
const veil = m => ({ id: m.id, kind: 'private', until: m.until, urgency: m.urgency });
export const secret = (kind, answered = false) => { const p = Object.hasOwn(KINDS, kind) ? KINDS[kind].private : null; return p === 'always' || p === 'open' && !answered; };
/** The desk as the page of any member receives it. */
export function veiled(desk) {
  if (!desk || typeof desk !== 'object') return desk; const o = { ...desk }, shut = m => (secret(m.kind) ? veil(m) : m); if (o.open) o.open = shut(o.open); if (o.queue) o.queue = o.queue.map(shut);
  if (o.past) o.past = o.past.map(p => (secret(p.kind, true) ? { id: p.id, kind: 'private', day: p.day, by: p.by } : p)); return o;
}

/** What the switches are called: at the founding, in the settings, on a tool that is off. */
export const SYSTEM_NAMES = Object.freeze({ times: 'Tempi che cambiano', wear: 'Manutenzione', margins: 'Casa e cura', legality: 'Regole e controlli', country: 'Campagna e feste', vocation: 'Vocazione' });
export const SYSTEM_TEXT = Object.freeze({
  times: 'Anni buoni e anni difficili, prezzi, epidemie, siccità, neve: e quanto la città è preparata.', wear: 'Strade, tubi, ponti e edifici pubblici invecchiano: si decide quanto curarli.',
  margins: 'Chi resta senza casa, i nidi, gli anziani, il cimitero, i quartieri ricchi e quelli poveri.', legality: 'Appalti, case senza licenza, botteghe sotto ricatto, fiducia nel comune.',
  country: 'Campi, barche e cibo intorno alla città; feste, squadra e grandi eventi.', vocation: 'Il mestiere per cui la città diventa famosa, e che cosa succede quando passa di moda.',
});

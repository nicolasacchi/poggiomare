// B - Elezioni: who the rivals are and what they say. Names, characters and sentences were written for this game: no real person, no real party.
// Pure: a speech is worked out from the state each time it is read, so it always speaks of the figures of today.
import { fmt, dec, at, elide } from '../sim/util.js';

/** What a reason of the poll is called in a sentence: «parlavo di ...». */
export const TALK = { taxes: 'tasse', jobs: 'lavoro', crime: 'notti poco sicure', pollution: 'aria sporca', traffic: 'traffico', commute: 'viaggi troppo lunghi', health: 'medici', school: 'scuole', fire: 'pompieri', waste: 'rifiuti', leisure: 'verde e svaghi', homes: 'case che mancano', rent: 'affitti', blight: 'case vuote', power: 'corrente', water: 'acqua', strikes: 'scioperi', disaster: 'macerie', heat: 'caldo', network: 'rete', heritage: 'case antiche', lines: 'mezzi affollati', promises: 'promesse', rules: 'regole di quartiere' };
const FIRST = { f: ['Ada', 'Brigida', 'Cesira', 'Delfina', 'Ersilia', 'Fosca', 'Ginevra', 'Iole', 'Leda', 'Marilena', 'Nives', 'Ottavia', 'Palmira', 'Romilda', 'Serafina', 'Tullia', 'Vilma', 'Zelinda'], m: ['Attilio', 'Baldo', 'Corrado', 'Dante', 'Elvio', 'Fermo', 'Gualtiero', 'Igino', 'Lamberto', 'Manlio', 'Nereo', 'Oreste', 'Primo', 'Quinto', 'Rocco', 'Saverio', 'Tancredi', 'Ulisse'] };
const LAST = ['Acquachiara', 'Baldassin', 'Cannamela', 'Darsena', 'Fiordalga', 'Granaglia', 'Lampara', 'Mezzomonte', 'Ormeggi', 'Pietrafina', 'Querciola', 'Retini', 'Salmastri', 'Tamerice', 'Ventolana', 'Zoccolante', 'Belvento', 'Cordamare', 'Falegnami', 'Malerba', 'Portolano', 'Scogliera', 'Tramonti', 'Vallelunga'];
/** Eight characters. cares: the reasons they are made for. who: what they do in life, for a woman and for a man. open: how they begin; end: how they finish. */
export const TRAITS = {
  maestra: { who: ['maestra in pensione', 'maestro in pensione'], cares: ['school', 'health', 'promises'], open: ['Ho insegnato a leggere a mezza città, e so leggere anche i conti.', 'Un compito alla volta, e chi copia si vede.'], end: ['Il voto, questa volta, lo date voi.', 'Chi non ha capito alzi la mano: spiego di nuovo.'] },
  pescivendola: { who: ['pescivendola al mercato', 'pescivendolo al mercato'], cares: ['taxes', 'jobs', 'waste'], open: ['Io le cose le peso, e quello che non è fresco non lo vendo.', 'Dietro al banco si sente tutto, prima e meglio che in municipio.'], end: ['Il resto ve lo do in mano, contato.', 'E chi vi dice il contrario ha il pollice sulla bilancia.'] },
  capitana: { who: ['capitana di lungo corso', 'capitano di lungo corso'], cares: ['fire', 'disaster', 'commute', 'lines'], open: ['In mare una rotta sbagliata si corregge subito, non fra quattro anni.', 'Ho visto porti peggiori di questo, ma non ci sono rimasta.|Ho visto porti peggiori di questo, ma non ci sono rimasto.'], end: ['Equipaggio, al lavoro.', 'Il vento cambia: io so da che parte.'] },
  farmacista: { who: ['farmacista di turno', 'farmacista di turno'], cares: ['health', 'pollution', 'heat', 'water'], open: ['Vendo sciroppo per la tosse da vent\'anni: so in quali vie se ne compra di più.', 'Prima la diagnosi, poi la cura, e mai il contrario.'], end: ['Una dose al giorno, dopo i pasti, per quattro anni.', 'Effetti indesiderati: qualche lamentela.'] },
  ragioniera: { who: ['ragioniera scrupolosa', 'ragioniere scrupoloso'], cares: ['taxes', 'homes', 'rent', 'power'], open: ['Ho rifatto i conti tre volte: tornano solo se si comincia da qui.', 'Non prometto miracoli, prometto ricevute.'], end: ['Totale in fondo alla pagina, firmato.', 'Una riga alla volta, e si va a pari.'] },
  tranviera: { who: ['tranviera sindacalista', 'tranviere sindacalista'], cares: ['traffic', 'commute', 'strikes', 'lines', 'jobs'], open: ['Faccio la stessa strada quaranta volte al giorno: so dove la città si ferma.', 'Chi si alza alle quattro vede la città com\'è.'], end: ['Prossima fermata: il municipio.', 'In carrozza, c\'è posto per tutti.'] },
  giardiniera: { who: ['giardiniera del parco', 'giardiniere del parco'], cares: ['leisure', 'pollution', 'heat', 'blight', 'heritage'], open: ['Una città è come un orto: se guardi solo i conti, crescono le ortiche.', 'Ho le mani nella terra e gli occhi sulle vostre finestre chiuse.'], end: ['Si semina adesso, si raccoglie fra quattro anni.', 'E le ortiche le levo io, a mani nude.'] },
  giornalaia: { who: ['giornalaia notturna', 'giornalaio notturno'], cares: ['crime', 'waste', 'network', 'rules'], open: ['Alle cinque del mattino, all\'edicola, si sa già com\'è andata la notte.', 'I titoli li leggo per primi. Quest\'anno non mi piacciono.'], end: ['Domani, in prima pagina, vorrei una buona notizia.', 'Edizione straordinaria: si può fare.'] },
};
/** Read from the first name, so that nothing more has to be kept in the save. */
const woman = name => FIRST.f.includes(name.split(' ')[0]);
export function newName(rng, taken) { for (let k = 0; k < 40; k++) { const name = `${rng.pick(rng.chance(0.5) ? FIRST.f : FIRST.m)} ${rng.pick(LAST)}`; if (!taken.some(t => t.split(' ').some(part => name.split(' ').includes(part)))) return name; /* two of the same first name are one person, on the evening of the vote */ } return `${rng.pick(FIRST.f)} ${rng.pick(LAST)}`; }
/** The character for a reason, among those nobody else has. */
export function newTrait(rng, issue, taken) { const free = Object.keys(TRAITS).filter(t => !taken.includes(t)), made = free.filter(t => TRAITS[t].cares.includes(issue)); return rng.pick(made.length ? made : free.length ? free : Object.keys(TRAITS)); }
export const calling = r => (r.trait && Object.hasOwn(TRAITS, r.trait) ? TRAITS[r.trait].who[woman(r.name) ? 0 : 1] : null);

const v = n => fmt(Math.max(0, Math.round(n || 0)));
/** What is really going wrong, with the figure of today: one or two sentences for each reason of the poll. where: « a Nord» or empty. */
const SAYS = {
  taxes: s => `Sulle case si paga ${elide(Math.floor(s.taxes.R)).replace(/\d+$/, dec(s.taxes.R))}%: chi ha una famiglia fa due conti e guarda le città vicine.`,
  jobs: s => `La disoccupazione è ${at(Math.round(s.unemployment))}%. Su cento che cercano lavoro, ${v(s.unemployment)} tornano a casa a mani vuote.`,
  crime: (s, w) => `La sera${w} si chiude con due mandate${s.averages.crime > 63 ? `: l'indice dei reati è ${v(s.averages.crime / 2.55)} su cento` : ', e una volta la porta restava aperta'}.`,
  pollution: (s, w) => `I panni stesi${w} tornano dentro grigi${s.averages.pollution > 50 ? `: l'aria sporca è a ${v(s.averages.pollution / 2.55)} su cento` : ', e i bambini tossiscono'}.`,
  traffic: (s, w) => `Le strade${w} sono piene${(s.transport.congestion || 0) > 0.15 ? ` per ${elide(Math.round(s.transport.congestion * 100))}%` : ''}, e il tempo perso in coda non lo rimborsa nessuno.`,
  commute: s => `Per andare al lavoro ci vogliono ${v(s.transport.avgCommute)} minuti${(s.transport.failed || 0) > 0.015 ? `, e ${v(s.transport.failed * 100)} viaggi su cento non arrivano affatto` : ': due volte al giorno, tutti i giorni'}.`,
  health: (s, w) => `Per una visita${w} ci si mette in fila all'alba${s.averages.health < 150 ? `: le cure arrivano a ${v(s.averages.health / 2.55)} su cento` : ', e chi arriva tardi torna domani'}.`,
  school: (s, w) => `Mancano banchi${w}${s.averages.education < 150 ? `: la scuola arriva a ${v(s.averages.education / 2.55)} su cento` : ', e c\'è chi studia sul davanzale'}.`,
  fire: (s, w) => `Se prende fuoco una tenda${w} si aspetta troppo${s.averages.fire < 150 ? `: la copertura dei pompieri è ${v(s.averages.fire / 2.55)} su cento` : '. Il secchio, da solo, non basta'}.`,
  waste: s => `Restano per strada ${v(s.waste.uncollected ?? 0)} carichi di rifiuti. I gabbiani ringraziano, noi no.`,
  leisure: s => `Con ${v(s.population)} abitanti, di panchine all'ombra ce ne sono troppo poche.`,
  homes: s => `C'è chi lavora qui e dorme altrove: per ${v(s.population)} abitanti le case non bastano, e chi cerca trova solo liste d'attesa.`,
  rent: () => 'Gli affitti salgono più in fretta delle scale. Chi è nato qui non può restarci.',
  blight: (s, w) => `Ci sono troppi portoni sbarrati${w}. Una casa vuota ne chiama un'altra.`,
  power: s => `Mancano ${v(s.power.unserved)} MW di corrente: le candele sono romantiche una volta sola.`,
  water: s => `Il rubinetto tossisce: all'acquedotto mancano ${v(s.water.unserved)} unità al giorno.`,
  strikes: s => `Ci sono ${Object.keys(s.strikes || {}).length || 1} servizi in sciopero, e chi sciopera ha i suoi motivi.`,
  disaster: () => 'Ci sono ancora macerie da portare via, e nessuno che dica quando.',
  heat: () => 'D\'estate i vecchi non escono più di casa: manca ombra, manca fresco, manca chi ci pensa.',
  network: () => 'La rete cade quando serve. Nel frattempo si torna ai piccioni.',
  heritage: () => 'Le case antiche perdono i cornicioni. Un pezzo di città alla volta, e non ricresce.',
  lines: () => 'Alle fermate si resta a terra: i mezzi passano pieni.',
  promises: () => 'Le promesse in municipio hanno le gambe corte. Io ne ho contate alcune ancora lì, sul tavolo.',
  rules: () => 'Certe regole di quartiere le ha scritte qualcuno che nel quartiere non ci abita.',
};
const where = r => (r.place ? ` ${/^(Nord|Sud|Est|Ovest)/.test(r.place) ? 'a' : /^Centro$/.test(r.place) ? 'in' : 'dalle parti di'} ${r.place === 'Centro' ? 'centro' : /^(Nord|Sud|Est|Ovest)/.test(r.place) ? r.place.toLowerCase() : `«${r.place}»`}` : ''), LOCAL = new Set(['crime', 'pollution', 'traffic', 'health', 'school', 'fire', 'blight']);
const nth = r => (r.id || 0) % 2, forMe = (r, t) => { const [f, m] = t.split('|'); return woman(r.name) || !m ? f : m; };
/** What a visitor's copy of the city does not hold: of these a stranger hears the subject, not the figure. */
const PRIVATE = new Set(['taxes', 'jobs', 'traffic', 'commute', 'waste', 'power', 'water', 'strikes']);
/** Is there something to count? People may still speak of what was put right this month: then the sentence goes without a figure. */
const COUNT = { waste: s => s.waste?.uncollected, power: s => s.power?.unserved, water: s => s.water?.unserved, strikes: s => Object.keys(s.strikes || {}).length };
const told = (id, s, guest) => Object.hasOwn(SAYS, id) && !(guest && PRIVATE.has(id)) && !(COUNT[id] && !(Math.round(COUNT[id](s)) >= 1));
/** guest: the city is only visited. What a rival says today: { open, about, end, still }. still: is his reason still among those people complain of? A mayor who has put it right takes the ground from under his feet. */
export function speech(r, state, guest = false) {
  const t = Object.hasOwn(TRAITS, r.trait || '') ? TRAITS[r.trait] : null; if (!t) return null; const now = state.poll?.issues || [], still = guest || !r.about || now.some(q => q.id === r.about) || !!(state.politics?.polls || []).some(q => q.why?.includes(r.about));
  const about = !r.about ? 'Le cose vanno discretamente. Io dico che si possono far bene.' : still ? (told(r.about, state, guest) ? SAYS[r.about](state, LOCAL.has(r.about) ? where(r) : '') : `Si parla di ${TALK[r.about] || 'tante cose'}, e così non si va avanti.`) : `Quando ho cominciato parlavo di ${TALK[r.about] || 'altro'}. Oggi va meglio, lo riconosco: ma il mio programma resta.`;
  return { open: forMe(r, t.open[nth(r)]), about, end: t.end[nth(r)], still };
}
/** What the winner says in the evening. */
export const triumph = (r, share) => (woman(r.name) ? `Grazie. Con ${elide(Math.round(share))}% non si festeggia, si comincia. Chi amministra resti pure alla scrivania: il programma, però, adesso è il mio.` : `Grazie. Con ${elide(Math.round(share))}% non si fa baldoria, si lavora. Chi amministra resti al suo posto: il programma, però, adesso è il mio.`);
export const LEAVING = 'La città resta nelle tue mani. Per quattro anni qualche scelta la terrà il programma di chi ha vinto: al prossimo voto si ricomincia da capo.';

/** Names of committees by what they are about; where they live is told beside. */
export const GROUPS = {
  incinerator: ['Comitato delle finestre aperte', 'Comitato del bucato bianco'], landfill: ['Comitato dei nasi tappati', 'Comitato «Non sotto casa mia»'], plant: ['Comitato della cenere', 'Comitato «Aria, per favore»'], prison: ['Comitato della strada tranquilla'], highway: ['Comitato dei vetri che tremano', 'Comitato «Meno asfalto»'], airport: ['Comitato del sonno perduto'],
  demolition: ['Comitato delle chiavi in mano', 'Comitato «Qui ci abitavo io»'], closed: ['Comitato della campanella', 'Comitato delle cartelle in spalla'], rule: ['Comitato «Le regole, ma non queste»'], taxes: ['Comitato della borsa leggera', 'Comitato dei conti a fine mese'],
  health: ['Comitato della sala d\'attesa', 'Comitato «Un medico qui»'], school: ['Comitato dei banchi', 'Comitato dei genitori a piedi'], fire: ['Comitato dei secchi', 'Comitato delle sirene lontane'], crime: ['Comitato dei lampioni', 'Comitato delle due mandate'], leisure: ['Comitato delle panchine', 'Comitato del pallone'],
};
export const CAUSE = {
  incinerator: 'il nuovo forno per i rifiuti', landfill: 'la nuova discarica', plant: 'la nuova centrale', prison: 'il nuovo penitenziario', highway: 'la nuova superstrada', airport: 'il nuovo aeroporto', demolition: 'le case abbattute', closed: 'una scuola chiusa', rule: 'una regola del quartiere', taxes: 'le tasse sulle case', health: 'un medico troppo lontano', school: 'una scuola troppo lontana', fire: 'i pompieri troppo lontani', crime: 'le strade poco sicure', leisure: 'il poco verde',
};

// The contemporary city: buildings, ordinances and words, in the style of catalog.js and model.js. Pure data, imports nothing, so that both can spread it.
// Every price comes out of derive() in model.js; docs/MODERN.md explains the inputs.

/** Tiles covered by a signal, a cable or a pipe: metres, divided by the 40 m of a tile and by the detours of the streets (none through the air). */
export const reach = (metres, detour = 1.3) => Math.round(metres / 40 / detour);

// Physical inputs. since: [first real use, years to reach a small gulf].
export const MODERN_INPUTS = {
  // --- energy
  m_battery:    { size: [2, 2], units: 8, unitMW: 5, perMW: 22, wear: 18, staff: 1, since: [2017, 6] },                                   // containers of cells, four hours of discharge
  pp_offshore:  { size: [3, 1], cover: .15, finish: 'capanno', kit: 220, units: 8, unitMW: 12, perMW: 36, wear: 27, staff: 14, since: [2017, 11] }, // hulls, anchors and a cable to the shore
  pp_smr:       { size: [3, 3], cover: .35, finish: 'opera', units: 2, unitMW: 110, perMW: 31, fuel: .5, wear: 60, staff: 46, since: [2020, 16] },  // built in a yard, carried by barge
  m_heat:       { size: [2, 2], cover: .5, finish: 'civico', kit: 520, staff: 12, since: [1986, 20] },                                    // large heat pumps, tanks, twin pipes under the streets
  m_hydrogen:   { size: [3, 2], cover: .3, finish: 'capanno', kit: 900, staff: 10, supplies: 12, since: [2020, 12] },
  m_capture:    { size: [3, 3], cover: .3, finish: 'capanno', kit: 2600, staff: 22, supplies: 40, since: [2021, 13] },
  // --- movement
  m_charge:     { size: [2, 1], cover: .15, finish: 'tettoia', kit: 160, staff: 1, supplies: 4, since: [2010, 7] },
  m_ebus:       { size: [3, 2], cover: .35, finish: 'capanno', kit: 460, staff: 20, minutes: 12, by: 'piedi', since: [2011, 10] },
  m_mobility:   { size: [1, 1], cover: .1, finish: 'tettoia', kit: 58, staff: 4, minutes: 6, by: 'piedi', since: [2005, 6] },
  m_shore:      { size: [2, 1], cover: .2, finish: 'capanno', kit: 240, staff: 3, since: [2000, 14] },
  m_logistics:  { size: [4, 3], cover: .55, finish: 'capanno', kit: 380, staff: 64, since: [1998, 12] },
  m_locker:     { size: [1, 1], cover: .05, finish: 'tettoia', kit: 26, supplies: 3, since: [2001, 13] },
  m_droneport:  { size: [2, 2], cover: .2, finish: 'civico', kit: 340, staff: 14, since: [2016, 13] },
  // --- network and work
  m_exchange:   { size: [1, 1], cover: .3, finish: 'civico', kit: 150, staff: 5, supplies: 4, since: [1977, 22] },
  m_mast:       { size: [1, 1], cover: .05, finish: 'capanno', kit: 92, staff: 1, supplies: 3, since: [1979, 11] },
  m_datacenter: { size: [4, 3], cover: .5, floors: 1.5, finish: 'civico', kit: 1700, staff: 34, supplies: 40, since: [1996, 14] },
  m_datasea:    { size: [3, 1], cover: .3, finish: 'capanno', kit: 1650, staff: 8, supplies: 30, since: [2018, 13] },
  m_control:    { size: [2, 2], cover: .4, floors: 2, finish: 'civico', kit: 420, staff: 26, since: [2010, 9] },
  m_startup:    { size: [2, 2], cover: .45, floors: 3, finish: 'civico', kit: 90, staff: 22, since: [1959, 42] },
  m_vertical:   { size: [2, 2], cover: .6, floors: 5, finish: 'capanno', kit: 520, staff: 26, supplies: 10, since: [2012, 10] },
};

/** What each building does beyond the fields of the catalogue. compute: MW of machines; heat: people kept warm; co2: tonnes a year; bank: hours of discharge. */
export const TRAITS = {
  m_battery: { hours: 4 }, m_heat: { people: 9000 }, m_hydrogen: { flexMW: 30 }, m_capture: { co2: 3800 }, m_charge: { cars: 1400 }, m_ebus: { buses: 40 },
  m_datacenter: { compute: 46 }, m_datasea: { compute: 24 }, m_logistics: { parcels: 9000 }, m_locker: { parcels: 260 }, m_vertical: { meals: 4200 }, m_shore: { docks: 12 }, m_startup: { firms: 24 }, m_control: { people: 45000 }, m_droneport: { parcels: 420 },
};

const ROWS = [
  // --- energy
  ['m_battery', 'Parco di accumulatori', 'power', { landValue: -4, desc: 'Otto container di celle: si caricano quando la corrente avanza e reggono quattro ore di sera. Dopo diciotto anni le celle vanno rifatte.' }],
  ['pp_offshore', 'Vento al largo', 'power', { landValue: -2, terrain: 'coast', desc: 'Otto rotori ancorati dove il fondale sparisce, con la stazione a riva. Al largo il vento è più regolare che sul colle.' }],
  ['pp_smr', 'Reattore da cantiere', 'power', { landValue: -20, desc: 'Due reattori piccoli arrivati su chiatta, interrati e raffreddati senza pompe. Costano meno di una grande centrale, non meno al megawatt.' }],
  ['m_heat', 'Casa del calore', 'service', { dept: 'energy', power: -14, landValue: -2, reach: reach(700), desc: 'Pompe di calore grandi e tubi sotto le strade: d\'inverno scalda le case intorno, d\'estate le rinfresca. Vicino a una sala dati usa il suo calore e consuma metà.' }],
  ['m_hydrogen', 'Officina dell\'idrogeno', 'service', { dept: 'energy', power: -30, water: -6, landValue: -9, desc: 'Lavora con la corrente che nessuno vuole e si ferma all\'ora di punta. Vende idrogeno a navi e fornaci.' }],
  ['m_capture', 'Setaccio dell\'aria', 'service', { dept: 'energy', power: -34, water: -4, landValue: -7, desc: 'Ventole e filtri che tolgono anidride carbonica e la spediscono sotto terra. Molta corrente per poche tonnellate, e la sera rallenta: utile quando il resto è già fatto.' }],
  // --- movement
  ['m_charge', 'Piazzale di ricarica', 'transport', { dept: 'transport', power: -2, reach: reach(420), desc: 'Dodici colonnine e una tettoia di pannelli. Serve chi non ha un cortile dove attaccare la spina.' }],
  ['m_ebus', 'Rimessa dei bus elettrici', 'transport', { power: -12, desc: 'Quaranta autobus silenziosi che si caricano di notte. Fa il lavoro di una rimessa e toglie il fumo dalle vie strette.' }],
  ['m_mobility', 'Posteggio condiviso', 'transport', { power: -1, landValue: 3, desc: 'Bici, monopattini e auto a ore. Chi abita a sei minuti rinuncia volentieri alla seconda macchina.' }],
  ['m_shore', 'Presa di banchina', 'transport', { power: -8, terrain: 'coast', desc: 'Le navi ferme al molo spengono i motori e si attaccano alla città. Serve a poco senza un porto.' }],
  ['m_logistics', 'Centro pacchi', 'transport', { power: -6, landValue: -9, desc: 'Nastri, scanner e furgoni in fila. Riempie meglio i giri e porta lavoro, ma toglie clienti alle botteghe.' }],
  ['m_locker', 'Armadio dei pacchi', 'transport', { power: 0, reach: reach(420), desc: 'Trenta sportelli a due passi da casa: un furgone, una fermata, nessun campanello.' }],
  ['m_droneport', 'Pista dei droni', 'transport', { power: -5, landValue: -9, tourism: 14, desc: 'Medicine, pacchi leggeri e aerotaxi elettrici. Comoda, ma chi abita sotto le rotte la sente.' }],
  // --- network and work
  ['m_exchange', 'Centrale della fibra', 'service', { dept: 'modern', power: -2, reach: reach(950), desc: 'Da qui partono i cavi verso ogni portone. Senza fibra niente lavoro da casa e niente cure a distanza.' }],
  ['m_mast', 'Antenna di quartiere', 'service', { dept: 'modern', power: -1, landValue: -3, reach: reach(520, 1), desc: 'Un palo, sei pannelli e la copertura mobile fino a mezzo chilometro. Bella non è.' }],
  ['m_datacenter', 'Sala dati', 'service', { dept: 'modern', power: -60, water: -62, landValue: -8, desc: 'Quattordicimila metri quadri di macchine: divora corrente, beve per raffreddarsi, impiega poca gente e paga molto affitto.' }],
  ['m_datasea', 'Sala dati sommersa', 'service', { dept: 'modern', power: -26, landValue: -2, terrain: 'coast', desc: 'Cilindri sul fondale collegati a una stazione a riva. Il mare raffredda gratis; per riparare serve un palombaro.' }],
  ['m_control', 'Sala di regia', 'service', { dept: 'modern', power: -4, desc: 'Semafori, tombini e quadri elettrici su una parete di schermi. Accorcia code e guasti e si accorge prima degli intrusi.' }],
  ['m_startup', 'Fucina delle imprese', 'service', { dept: 'modern', power: -4, landValue: 7, desc: 'Banchi, stampanti e consigli per chi apre la prima ditta. Rende di più dove la gente ha studiato.' }],
  ['m_vertical', 'Orto a piani', 'service', { dept: 'modern', power: -16, water: -2, landValue: 2, desc: 'Cinque piani di lattuga sotto luci rosa. Verdura a chilometro zero, bolletta salata.' }],
];
/** Entries for BUILDINGS: `...modernBuildings(B)` with the B of catalog.js, which adds what derive() works out. */
export const modernBuildings = B => ROWS.map(([id, name, cat, extra]) => B(id, name, cat, { modern: true, ...extra }));
export const MODERN_IDS = ROWS.map(r => r[0]);

const ON = 'Strade di domani', EN = 'Energia di domani', CA = 'Casa e bottega', RE = 'Rete e cura';
/** Same shape as ORDINANCES. fx: immediate and constant effects; `then` says what the monthly simulation adds, for the interface and the documentation. */
export const MODERN_ORDINANCES = [
  { id: 'aria_quieta', group: ON, name: 'Centro a motori spenti', cost: 5, year: 2008, fx: { demandC: -.012, approval: -.008 }, then: 'Un quinto di fumo in meno dalle strade e più auto elettriche; chi ha una macchina vecchia brontola.', desc: 'Dentro le mura entrano solo mezzi puliti.' },
  { id: 'bonus_spina', group: ON, name: 'Contributo alla spina', cost: 12, year: 2012, fx: {}, then: 'Le auto elettriche arrivano prima, e con loro il carico della sera.', desc: 'Il comune paga una parte della prima auto elettrica.' },
  { id: 'ricarica_notte', group: ON, name: 'Ricarica a notte fonda', cost: 5, year: 2019, fx: { approval: -.006 }, then: 'Sposta le ricariche dopo mezzanotte e abbassa il picco. Chi parte presto trova la batteria a metà.', desc: 'Tariffe che convincono le auto ad aspettare.' },
  { id: 'consegne_piedi', group: ON, name: 'Ultimo tratto a piedi', cost: 4, year: 2016, fx: { traffic: -.008, demandC: .008, approval: -.007 }, then: 'I furgoni si fermano agli armadi: meno giri dove ce n\'è uno vicino, ma il pacco si va a prendere.', desc: 'Niente furgoni sotto casa: si ritira all\'armadio.' },
  { id: 'navette_sole', group: ON, name: 'Navette senza autista', cost: 24, year: 2038, fx: { transit: .1, approval: -.01 }, then: 'La guida automatica si diffonde prima; gli autisti chiedono un altro mestiere.', desc: 'Piccoli bus che girano tutta la notte da soli.' },
  { id: 'tetti_lucenti', group: EN, name: 'Un pannello per tetto', cost: 21, year: 2007, fx: { tourism: -.02 }, then: 'I pannelli si diffondono più in fretta: bollette leggere per chi abita sotto, meno fumo se le centrali bruciano qualcosa, nulla la sera.', desc: 'Contributi per coprire i tetti di pannelli.' },
  { id: 'addio_caldaie', group: EN, name: 'Addio alle caldaie', cost: 23, year: 2015, fx: { pollution: -.02 }, then: 'Le pompe di calore sostituiscono le caldaie: meno carbonio, più corrente d\'inverno.', desc: 'Si paga il cambio, dalla fiamma alla pompa di calore.' },
  { id: 'conto_carbonio', group: EN, name: 'Conto del carbonio', income: 24, year: 2026, fx: { demandI: -.032, approval: -.012 }, then: 'Chi emette paga: le emissioni scendono, alcune officine se ne vanno.', desc: 'Una tassa per ogni tonnellata che esce dai camini.' },
  { id: 'calore_reso', group: EN, name: 'Calore da restituire', cost: 3, year: 2022, fx: {}, then: 'Le sale dati usano acqua di recupero e cedono tutto il calore; pagano meno affitto.', desc: 'Chi raffredda macchine scalda case.' },
  { id: 'affitto_calmo', group: CA, name: 'Affitto calmo', cost: 4, year: 1951, fx: { demandR: -.028 }, then: 'Gli affitti scendono di un sesto, ma si costruisce meno.', desc: 'Un tetto agli aumenti, rione per rione.' },
  { id: 'chiavi_residenti', group: CA, name: 'Chiavi ai residenti', cost: 3, year: 2014, fx: { tourism: -.07 }, then: 'Due alloggi per turisti su tre tornano a chi vive qui.', desc: 'Poche licenze per le case a notte.' },
  { id: 'case_comune', group: CA, name: 'Case del comune', cost: 38, year: 1954, fx: { demandR: .015 }, then: 'Alloggi a prezzo fisso: pesa meno l\'affitto di chi ha meno.', desc: 'Il comune compra, ripara e affitta a chi lavora.' },
  { id: 'casa_ufficio', group: CA, name: 'Il lavoro resta a casa', cost: 6, year: 2013, fx: { demandC: -.012, traffic: -.015 }, then: 'Più lavoro da casa dove c\'è la fibra: meno code, uffici e bar del centro più vuoti.', desc: 'Due giorni alla settimana senza ufficio, per chi può.' },
  { id: 'scudo_rete', group: RE, name: 'Guardia della rete', cost: 4, year: 2004, fx: {}, then: 'Due intrusioni su tre falliscono, i guasti durano la metà e dove c\'è la fibra le imprese si fidano di più.', desc: 'Una squadra che prova a scassinare prima dei ladri.' },
  { id: 'nonni_vicini', group: RE, name: 'Cura a distanza', cost: 15, year: 2017, fx: { health: .008 }, then: 'Visite in video e sensori in casa per gli anziani: serve la fibra.', desc: 'L\'infermiera chiama prima che serva l\'ambulanza.' },
  { id: 'viali_ombra', group: RE, name: 'Viali all\'ombra', cost: 12, year: 1994, fx: { water: .025, health: .004 }, then: 'Le ondate di caldo pesano un quinto in meno; le fontanelle bevono acqua.', desc: 'Platani, tende e fontanelle lungo i percorsi a piedi.' },
];
export const MODERN_OVERLAYS = { charge: 'Ricarica elettrica', fibre: 'Fibra ottica', mobile: 'Rete mobile', heat: 'Caldo in città', rent: 'Affitti' };
/** Labels for the poll (approval.js ISSUES). */
export const MODERN_ISSUES = { rent: 'Affitti troppo alti', network: 'Rete ferma o assente', heat: 'Caldo senza riparo' };
/** Labels for BUDGET_LINES.income and .expense. */
export const MODERN_LINES = { income: { modern: 'Dati, energia e nuovi servizi' }, expense: { modern: 'Reti digitali e clima' } };

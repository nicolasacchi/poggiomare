// Honours: qualities a town keeps for months earn merit, and every merit lets it choose one of three works. Pure data; src/core/sim/honours.js judges them.
export const QUALITIES = [
  { id: 'mare', name: 'Mare pulito', desc: 'Scarichi depurati, coste senza fumo e fondali vivi.', hint: 'Depuratori, fabbriche lontane dalla riva, fermo di pesca.', works: ['hw_vivaio', 'hw_vasche'] },
  { id: 'libri', name: 'Città che legge', desc: 'Si studia più di quanto l\'epoca faccia sperare.', hint: 'Scuole, biblioteche, corsi serali.', works: ['hw_voci', 'hw_orto'] },
  { id: 'notti', name: 'Notti tranquille', desc: 'Si torna a casa a piedi senza guardarsi alle spalle.', hint: 'Polizia, lavoro e portinaie di via.', works: ['hw_scalinata', 'hw_belvedere'] },
  { id: 'piazze', name: 'Vita di piazza', desc: 'Per ogni sera c\'è un posto dove andare.', hint: 'Piazze, lidi, parchi, arena.', works: ['hw_teatro', 'hw_loggia'] },
  { id: 'porte', name: 'Porte aperte', desc: 'Chi arriva da fuori trova un letto, un piatto e una strada.', hint: 'Visitatori, musei, collegamenti con i vicini.', works: ['hw_belvedere', 'hw_vasche', 'hw_teatro'] },
  { id: 'rimessa', name: 'Di nuovo in piedi', desc: 'Dopo un disastro la città ha sgomberato e ricostruito entro due anni.', hint: 'Sgombera le macerie e riporta la gente a casa.', works: ['hw_soccorso', 'hw_cassa'] },
  { id: 'conti', name: 'Conti in ordine', desc: 'Il bilancio chiude in attivo e i debiti pesano poco.', hint: 'Entrate sopra le uscite, cassa positiva.', works: ['hw_cassa', 'hw_loggia'] },
  { id: 'vecchi', name: 'Panchine al sole', desc: 'Si invecchia bene: si vive più a lungo che altrove.', hint: 'Medici, aria buona, mense.', works: ['hw_orto', 'hw_scalinata'] },
  { id: 'mestieri', name: 'Mani occupate', desc: 'Quasi nessuno cerca lavoro da troppo tempo.', hint: 'Botteghe e officine quante bastano, raggiungibili.', works: ['hw_officina', 'hw_loggia'] },
  { id: 'passo', name: 'Passo leggero', desc: 'Metà dei viaggi si fa a piedi, in bici o con i mezzi.', hint: 'Mezzi pubblici, ciclabili, quartieri misti.', works: ['hw_scalinata', 'hw_ruota'] },
  { id: 'luce', name: 'Luce pulita', desc: 'La corrente non fa fumo.', hint: 'Acqua, sole, vento, maree, vapore della terra.', works: ['hw_ruota', 'hw_vivaio'] },
  { id: 'vicinato', name: 'Buon vicinato', desc: 'Patti rispettati con i comuni del golfo.', hint: 'Contratti con i vicini e strade fino al confine.', works: ['hw_soccorso', 'hw_officina'] },
];
export const LEVELS = [24, 84, 180];          // months a quality must be kept for its first, second and third merit
export const PRAISE_GAP = 30;                 // months between two praises: a council that applauds every week is not believed
export const LEVEL_NAMES = ['', 'Prima lode', 'Seconda lode', 'Terza lode'];
export const HONOUR_POP = 900;                // below this it is still a hamlet: everybody knows everybody, nobody writes awards
export const QUALITY = Object.fromEntries(QUALITIES.map(q => [q.id, q]));

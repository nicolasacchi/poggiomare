// Great works: civic projects of the gulf, raised phase by phase over years. Pure data; src/core/sim/works.js runs the sites.
// Every phase is a building type of its own (`gw_laguna`, `gw_laguna_1`, `_2`, `_3a`/`_3b`, `_4a`/`_4b`), so that simulation, saves and models read it like any other.
import { phaseCost } from './model.js';

// stage: what the city gets once that phase is finished (values replace those of the phase before).
export const GREAT = {
  gw_gradoni: {
    name: 'Quartiere a gradoni', size: [5, 4], terrain: 'hill', year: 1928, merits: 2, landValue: 20,
    premise: 'Il colle frana e in basso non c\'è più posto. Si riprendono i vecchi muri a secco e si costruisce una terrazza alla volta, con chi ci andrà ad abitare.',
    site: 'Va scavato in alto: almeno tre livelli sopra il mare.',
    question: 'Che cosa mettere sui gradoni di mezzo?',
    choices: { a: { name: 'Scale e botteghe', desc: 'Più posti di lavoro e più case in cima.' }, b: { name: 'Orti pensili', desc: 'Meno case, più verde, aria migliore e pendii saldi.' } },
    phases: [
      { name: 'Muri a secco e cisterne', months: 20, workers: 260, materials: 220, tiles: 20, kit: 900, stage: { water: 34, leisure: 1600, fx: { slide: .4 } } },
      { name: 'Le prime terrazze', months: 26, workers: 420, materials: 420, tiles: 20, cover: .4, floors: 2, finish: 'corrente', kit: 400, stage: { housing: 2600, power: -10, water: -4, leisure: 2200, fx: { slide: .6 } } },
      { name: 'I gradoni di mezzo', months: 26, workers: 420, materials: 460, tiles: 20, cover: .4, floors: 3, finish: 'corrente', kit: 600,
        a: { housing: 5200, jobs: 900, power: -22, water: -14, leisure: 3000, tourism: 14, fx: { slide: .6, demandC: .02 } },
        b: { housing: 4300, jobs: 160, power: -15, water: -16, leisure: 7600, tourism: 8, fx: { slide: 1, pollution: -.05 } } },
      { name: 'La cresta e la cremagliera', months: 32, workers: 560, materials: 620, tiles: 20, cover: .45, floors: 5, finish: 'corrente', kit: 1700,
        a: { housing: 9800, jobs: 1600, power: -40, water: -28, leisure: 4200, tourism: 26, radius: 12, fx: { slide: .6, demandC: .03 } },
        b: { housing: 7900, jobs: 320, power: -28, water: -28, leisure: 11000, tourism: 20, radius: 12, fx: { slide: 1, pollution: -.09, health: .02 } } },
    ],
  },
  gw_laguna: {
    name: 'Laguna delle maree', size: [5, 3], terrain: 'coast', year: 1965, merits: 3, landValue: 28,
    premise: 'Una barena rifatta a mano: argini bassi, chiuse e canneti che si riempiono due volte al giorno, fermano le mareggiate e lavano l\'acqua della città.',
    site: 'Va in riva al mare.',
    question: 'Chi vivrà della laguna?',
    choices: { a: { name: 'Vivai di mitili', desc: 'Lavoro per le conserve e un mercato all\'alba.' }, b: { name: 'Sentieri sull\'acqua', desc: 'Passerelle, aironi e molti visitatori.' } },
    phases: [
      { name: 'Argini e chiuse', months: 22, workers: 240, materials: 260, tiles: 15, kit: 1900, stage: { leisure: 900, fx: { surge: .35, sea: .05 } } },
      { name: 'Il canneto che filtra', months: 24, workers: 200, materials: 160, tiles: 15, kit: 2100, stage: { treat: 22000, leisure: 2600, tourism: 10, fx: { surge: .5, sea: .15 } } },
      { name: 'La vita della laguna', months: 22, workers: 220, materials: 180, tiles: 15, cover: .12, finish: 'capanno', kit: 1500,
        a: { treat: 26000, jobs: 850, power: -6, leisure: 3200, tourism: 18, fx: { surge: .5, sea: .15, demandI: .04 } },
        b: { treat: 26000, jobs: 90, power: -2, leisure: 9000, tourism: 62, fx: { surge: .5, sea: .22 } } },
      { name: 'La casa delle maree', months: 26, workers: 300, materials: 300, tiles: 15, cover: .2, floors: 1.5, finish: 'opera', kit: 2600,
        a: { treat: 34000, jobs: 1300, power: 30, leisure: 4600, tourism: 32, fx: { surge: .8, sea: .2, demandI: .05 } },
        b: { treat: 34000, jobs: 180, power: 22, leisure: 13500, tourism: 105, fx: { surge: .8, sea: .3, tourism: .05 } } },
    ],
  },
  gw_saline: {
    name: 'Saline del sapere', size: [4, 4], terrain: 'coast', year: 1985, merits: 3, landValue: 24,
    premise: 'Le saline abbandonate hanno magazzini grandi come chiese e luce da vendere. Si rimettono in acqua le vasche e si aprono le porte a chi studia il mare.',
    site: 'Va in riva al mare.',
    question: 'A chi affidare i magazzini del sale?',
    choices: { a: { name: 'Laboratori del mare', desc: 'Ricerca, strumenti e alghe: lavoro qualificato.' }, b: { name: 'Botteghe-scuola', desc: 'Mestieri insegnati a tutti: la città studia di più.' } },
    phases: [
      { name: 'Le vasche tornano bianche', months: 18, workers: 180, materials: 140, tiles: 16, kit: 1500, stage: { jobs: 140, leisure: 1500, tourism: 16 } },
      { name: 'Aule nei magazzini', months: 26, workers: 300, materials: 300, tiles: 16, cover: .3, floors: 2, finish: 'civico', kit: 900, stage: { service: 'college', capacity: 9000, radius: 26, jobs: 260, power: -10, water: -4, leisure: 2000, tourism: 20 } },
      { name: 'Un mestiere per la salina', months: 24, workers: 300, materials: 320, tiles: 16, cover: .2, floors: 2, finish: 'civico', kit: 2200,
        a: { service: 'college', capacity: 12000, radius: 28, jobs: 1300, power: -26, water: -8, leisure: 2200, tourism: 22, fx: { demandI: .05, education: .02 } },
        b: { service: 'college', capacity: 17000, radius: 32, jobs: 520, power: -16, water: -8, leisure: 3600, tourism: 30, fx: { education: .06 } } },
      { name: 'La sala della luce', months: 28, workers: 380, materials: 380, tiles: 16, cover: .3, floors: 1.6, finish: 'opera', kit: 3000,
        a: { service: 'college', capacity: 16000, radius: 32, jobs: 2300, power: -40, water: -12, leisure: 4000, tourism: 44, fx: { demandI: .08, education: .04 } },
        b: { service: 'college', capacity: 26000, radius: 38, jobs: 900, power: -26, water: -12, leisure: 6500, tourism: 58, fx: { education: .1, approval: .01 } } },
    ],
  },
  gw_deriva: {
    name: 'Quartiere galleggiante', size: [5, 4], terrain: 'sea', year: 2005, merits: 4, landValue: 22,
    premise: 'Il mare sale e il porto vecchio non basta. Zattere di legno e sughero legate alla riva portano case, calate e giardini che si alzano con l\'acqua.',
    site: 'Va sul mare, accostato alla riva.',
    question: 'Che cosa ormeggiare accanto alle case?',
    choices: { a: { name: 'Calata dei mestieri', desc: 'Officine e banchine: lavora anche il porto.' }, b: { name: 'Giardini d\'alghe', desc: 'Mare più pulito, svago e ombra.' } },
    phases: [
      { name: 'Le zattere madri', months: 22, workers: 320, materials: 420, tiles: 20, kit: 2600, stage: { leisure: 2200, tourism: 14 } },
      { name: 'Le case ormeggiate', months: 26, workers: 420, materials: 480, tiles: 20, cover: .4, floors: 2, finish: 'corrente', kit: 1500, stage: { housing: 3400, power: -14, water: -10, leisure: 3000, tourism: 24 } },
      { name: 'Accanto alle case', months: 24, workers: 400, materials: 460, tiles: 20, cover: .3, floors: 2, finish: 'corrente', kit: 2200,
        a: { housing: 4600, jobs: 1500, power: -34, water: -16, leisure: 3400, tourism: 26, docks: 6, fx: { demandI: .03 } },
        b: { housing: 4600, jobs: 240, power: -20, water: -16, leisure: 9500, tourism: 48, fx: { sea: .2, pollution: -.05 } } },
      { name: 'I viali d\'acqua', months: 32, workers: 580, materials: 640, tiles: 20, cover: .45, floors: 4, finish: 'corrente', kit: 3600,
        a: { housing: 11500, jobs: 2600, power: -58, water: -36, leisure: 5200, tourism: 40, docks: 12, radius: 14, fx: { demandI: .05 } },
        b: { housing: 11000, jobs: 500, power: -42, water: -34, leisure: 15000, tourism: 78, radius: 14, fx: { sea: .28, pollution: -.08 } } },
    ],
  },
};
for (const g of Object.values(GREAT)) for (const p of g.phases) p.cost = phaseCost({ finish: 'corrente', ...p });

export const PACES = [
  { id: 'fermo', name: 'Fermo', speed: 0, desc: 'Il cantiere si ferma e non costa nulla.' },
  { id: 'lento', name: 'Tranquillo', speed: .5, desc: 'Metà velocità, metà spesa al mese.' },
  { id: 'pieno', name: 'A pieno ritmo', speed: 1, desc: 'Servono fondi, materiali e braccia.' },
];
export const CHOICE_MONTHS = 12; // after a year without an answer the crews choose the first proposal
const PHASE = /^(gw_[a-z]+?)(?:_([1-4])([ab]?))?$/;
/** { id, done (finished phases), choice } for a great work type, or null. */
export function greatOf(type) { const m = PHASE.exec(type); return m && GREAT[m[1]] ? { id: m[1], done: +(m[2] || 0), choice: m[3] || null } : null; }
export const phaseType = (id, done, choice) => done ? `${id}_${done}${done > 2 ? choice || 'a' : ''}` : id;
export const greatTotal = g => g.phases.reduce((t, p) => t + p.cost, 0);

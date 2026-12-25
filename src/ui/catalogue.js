// Pure helpers about tools: grouping, availability, facts. No DOM.
import { TOOLS, BUILDINGS, BRIDGE_MULT } from '../core/catalog.js';
import { toolLock } from '../core/commands.js';
// Most used first: on a phone the strip shows about six of them before it scrolls.
export const GROUPS = [
  { id: 'zone', name: 'Zone', icon: 'house', col: '#9c4327', groups: ['zone'] }, { id: 'transport', name: 'Trasporti', icon: 'road', col: '#5a4a6e', groups: ['transport'] },
  { id: 'power', name: 'Energia', icon: 'bolt', col: '#946200', groups: ['power'] }, { id: 'water', name: 'Acqua', icon: 'drop', col: '#1d5f8f', groups: ['water', 'waste'] },
  { id: 'bulldoze', name: 'Demolisci', icon: 'pick', col: '#54382c', groups: ['bulldoze'] }, { id: 'service', name: 'Servizi', icon: 'columns', col: '#8a3560', groups: ['service'] },
  { id: 'leisure', name: 'Svago', icon: 'leaf', col: '#4b6e1c', groups: ['leisure'] }, { id: 'emergency', name: 'Allerta', icon: 'siren', col: '#a92f1f', groups: ['emergency'] },
  { id: 'terrain', name: 'Terreno', icon: 'raise', col: '#8a6a2f', groups: ['terrain'] }, { id: 'opere', name: 'Opere', icon: 'laurel', col: '#a2561a', groups: ['great', 'honour'] },
  { id: 'inspect', name: 'Osserva', icon: 'lens', col: '#4a5f6f', groups: ['inspect'] },
];
export const SUBHEAD = { waste: 'Rifiuti', great: 'Grandi opere', honour: 'Opere d’onore' };
export const toolsOf = g => g.groups.flatMap(k => Object.values(TOOLS).filter(t => t.group === k));
export const groupOfTool = t => GROUPS.find(g => g.groups.includes(t.group));
const it = v => new Intl.NumberFormat('it-IT', { useGrouping: 'always' }).format(v);
/** null when available, otherwise the reason in Italian. Grown unlocks and laws are decided by the core. */
export const lockReason = (tool, game) => toolLock(game, tool.id) || (tool.id.startsWith('dispatch_') && game.disasters?.capacity(tool.id.slice(9)) === 0 ? NO_CREW[tool.id.slice(9)] : null);
export const NO_CREW = { police: 'Serve un posto di polizia attivo', fire: 'Serve una caserma dei pompieri attiva', medic: 'Serve un ospedale attivo' };
export function toolFacts(tool) {
  const b = tool.building && BUILDINGS[tool.building], f = []; if (!b) {
    if (['road', 'highway', 'rail', 'tram', 'wire'].includes(tool.id)) f.push(['Sull’acqua', `costo ×${BRIDGE_MULT}`]); return f;
  }
  f.push(['Area', `${b.w}×${b.h}`]); if (b.upkeep) f.push(['Gestione', `ƒ ${it(b.upkeep)}/anno`]); if (b.power) f.push([b.power > 0 ? 'Produce' : 'Consuma', `${it(Math.abs(b.power))} MW`]);
  if (b.water) f.push([b.water > 0 ? 'Fornisce acqua' : 'Usa acqua', it(Math.abs(b.water))]); if (b.radius) f.push(['Raggio', `${b.radius} caselle`]); if (b.reach) f.push(['Arriva a', `${b.reach} caselle`]); if (b.capacity) f.push(['Capienza', it(b.capacity)]); if (b.storage) f.push(['Riserva', it(b.storage)]); if (b.waste) f.push(['Rifiuti', it(b.waste)]);
  if (b.jobs) f.push(['Impieghi', it(b.jobs)]); if (b.housing) f.push(['Abitanti', it(b.housing)]); if (b.tourism) f.push(['Turismo', '+' + b.tourism]); if (b.pollution) f.push(['Inquina', b.pollution > 30 ? 'molto' : b.pollution > 12 ? 'abbastanza' : 'poco']); if (b.landValue) f.push(['Pregio della zona', (b.landValue > 0 ? '+' : '') + b.landValue]); if (b.life) f.push(['Durata', `${b.life} anni`]);
  if (b.terrain) f.push(['Posizione', { coast: 'in riva al mare', sea: 'sul mare, accanto alla riva', hill: 'in alto, tre livelli sopra il mare', ridge: 'in quota' }[b.terrain] || 'pendio con acqua dolce']); return f;
}
const TIP = {
  query: 'Tocca una casella per sapere tutto quello che la riguarda.', sign: 'Scrivi un nome o un appunto sulla mappa. Un testo vuoto lo rimuove.', raise: 'Trascina per sollevare il suolo di un gradino.', lower: 'Trascina per scavare di un gradino.', level: 'Porta tutta l’area alla quota da cui parti.', tree: 'Il bosco depura l’aria e alza il pregio.', water: 'Crea laghetti e ruscelli, utili alle pompe.',
  bulldoze: 'Abbatte edifici, reti e macerie nell’area scelta.', rubble: 'Porta via in un colpo solo tutte le macerie della città.', dezone: 'Toglie la destinazione d’uso senza abbattere le strade.', z_rl: 'Case basse. Rendono meglio in quartieri tranquilli.', z_rh: 'Palazzi. Vogliono acqua, servizi e pregio.', z_cl: 'Botteghe di vicinato.', z_ch: 'Uffici e grandi negozi: cercano traffico e pregio.', z_il: 'Officine con poco fumo.', z_ih: 'Fabbriche: molto lavoro, molto inquinamento.', z_port: 'Lungo la costa: sostiene l’industria.', z_air: 'Area ampia e piana: sostiene commercio e turismo.',
  road: 'Le zone crescono entro tre caselle da una strada.', highway: 'Molto capiente, ma si entra solo dagli svincoli.', ramp: 'Unisce strada e superstrada dove si toccano.', rail: 'Serve stazioni per i passeggeri; scarica le strade.', tram: 'Mezzo pubblico su rotaia, anche in centro.', bike: 'Economica, silenziosa, pulita.', tunnel: 'Attraversa un rilievo da un versante all’altro.', metro: 'Sotterranea: va collegata alle stazioni.', wire: 'Porta corrente dove gli edifici non si toccano.', pipe: 'Sotterranea: porta acqua alle caselle vicine.',
  dispatch_police: 'Tocca il punto da presidiare durante una sommossa.', dispatch_fire: 'Tocca il punto da difendere dalle fiamme.', dispatch_medic: 'Manda i soccorsi su alluvioni, nubi e crolli.',
};
export const toolDesc = t => (t.building ? BUILDINGS[t.building].desc : TIP[t.id]) || '';
export const costLabel = t => t.cost ? `ƒ ${it(t.cost)}` + ({ line: ' a casella', rect: ' a casella', brush: ' a casella' }[t.mode] || (t.id === 'rubble' ? ' a casella' : '')) : t.group === 'honour' ? 'Già pagata' : 'Gratis';

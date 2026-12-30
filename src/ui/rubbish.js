// Pure, but for lead(): what the pin about the rubbish says, early enough to act on it, and where it takes. One pin at a time: over it «Città scontenta: rifiuti per strada» is silent (panels/index.js).
import { roomMonths } from '../core/sim/waste.js';
import { BUILDINGS, ORDINANCES } from '../core/catalog.js';
import { money } from './dom.js';

/** Months before the end at which the town is told, tonnes in the street that nobody would call few, and how much of the room must be in use before it is called little. */
export const SOON = 24, HEAPS = 15, TIGHT = .95;
const DUMP = 'g_landfill', OTHERS = ['g_recycle', 'g_incin'];
/** null while there is nothing to say; else { id, state, title, text }. The words change three times in two years, not every month. */
export function rubbish(g) {
  const s = g.state, W = s.waste; if (!W || !(s.population >= 300) || s.population < 1000 && s.totalDays < 360) return null; /* a village in its first year has other things to learn */ const full = W.storage > 0 && W.stored > W.storage * .97, street = W.uncollected > HEAPS, left = roomMonths(g.world, W), say = (state, title, text) => ({ id: 'waste', state, title, text });
  if (full && street) return say('bad', 'Le discariche sono piene', 'I sacchi restano in strada, e dove restano la gente se ne va. Serve un altro posto dove portarli.');
  if (street) return W.capacity > 0 ? say('warn', 'Troppi rifiuti da raccogliere', 'La città ne fa più di quanti ne stiano nei posti che ha. Serve un’altra discarica, o qualcuno che li prenda.') : say('warn', 'Nessun posto per i rifiuti', 'Ora che il paese è cresciuto, i sacchi restano in strada. Serve una discarica, vicino a una strada e lontano dalle case.');
  if (left === null || left >= SOON) return W.capacity > 0 && W.produced > W.capacity * TIGHT ? say('warn', 'Posto per i rifiuti quasi finito', 'Se la città cresce ancora un po’, i primi sacchi restano in strada. Un’altra discarica, o qualcuno che li prenda, e non se ne parla più.') : null;
  const when = left <= 6 ? 'pochi mesi' : left <= 14 ? 'un anno' : 'due anni';
  return say('warn', `Discariche piene fra ${when}`, 'Quando non c’è più posto i sacchi restano in strada. Conviene pensarci adesso, con calma.');
}
/** What can be done without a new landfill. quotes: neighbours that would take rubbish now. sites: which plants there is room for. */
export function otherWays(s, { quotes = [], sites = [] } = {}) {
  const l = sites.map(id => ({ text: `${BUILDINGS[id].name.toLowerCase()} (${money(BUILDINGS[id].cost)})`, go: { tool: 'b_' + id, label: BUILDINGS[id].name } })); if (quotes.length) l.push({ text: `affidarli a ${quotes[0]}, per contratto`, go: { panel: 'neighbors', label: 'Vicini' } });
  const law = ORDINANCES.find(o => o.id === 'vuoto_rendere'); if (law && s.year >= law.year && !s.ordinances?.[law.id]) l.push({ text: `l’ordinanza «${law.name}», che ne fa fare meno`, go: { panel: 'ordinances', label: 'Ordinanze' } });
  return l;
}
/** The first site that a street reaches. */
const reached = r => r.sites.find(q => q.road_distance !== null && q.road_distance <= 3);
/** From the pin to the tool, over a place that is good for it; without one, what else there is. */
export async function lead(app) {
  const g = app.game, { sitesFor } = await import('../api/sites.js'); if (app.game !== g) return; const look = id => (BUILDINGS[id].year <= g.state.year ? reached(sitesFor(g, 'b_' + id, { limit: 4 })) : null), at = look(DUMP), D = BUILDINGS[DUMP], say = (text, more) => app.toast({ slot: 'rubbish', text, tone: 'info', ms: 16000, ...more });
  if (at) { app.jump(at.x0 + at.w / 2 - .5, at.y0 + at.h / 2 - .5); app.setTool('b_' + DUMP); return say(`Una discarica prende ${D.w}×${D.h} caselle e costa ${money(D.cost)}. Qui c’è posto; vanno bene anche altri punti, lontani dalle case.`); }
  const l = g.ask ? (await g.ask('quotes')).data : null; if (app.game !== g) return; const quotes = (g.state.neighbors || []).filter((_, i) => l ? Array.isArray(l) && l.some(q => q.side === i && q.kind === 'waste' && q.dir === 'buy' && q.ok) : g.sim.dealQuote(i, 'waste', 'buy')?.ok).map(n => n.name), ways = otherWays(g.state, { quotes, sites: OTHERS.filter(look) });
  say(`Vicino alle strade non c’è un posto libero per un’altra discarica (${D.w}×${D.h} caselle).${ways.length ? ` Restano: ${ways.map(w => w.text).join('; ')}.` : ' Si può demolire qualcosa, o portare una strada più lontano.'}`, ways.length ? { action: ways[0].go.label, onAction: () => app.go(ways[0].go) } : {});
}

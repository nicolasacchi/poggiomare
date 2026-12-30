// B - Elezioni: what the council and the list of problems say about political life. Everything is read from what the window shows, so that nobody hears two versions.
import { barred } from './index.js';
import { view } from './politics-view.js';

const months = d => { const m = Math.max(1, Math.round(d / 30)); return m === 1 ? 'un mese' : `${m} mesi`; }, low = t => t.replace(/^[A-Z](?![A-Z])/, c => c.toLowerCase());
/** The poll of the whole city: { me, best } among those who stand, or null while there is no campaign. */
export function race(v) { const me = v.candidates?.find(c => c.governs), best = v.candidates?.filter(c => !c.governs && c.poll !== null).sort((a, b) => b.poll - a.poll)[0]; return me && best && me.poll !== null ? { me, best } : null; }
/** The reasons that come back most, among the areas that are against who governs, by people. */
function against(v) { const w = {}; for (const a of v.areas) if (!a.for_you) a.reasons.forEach((r, k) => { w[r] = (w[r] || 0) + a.people / (k + 1); }); return Object.entries(w).sort((a, b) => b[1] - a[1]).slice(0, 2).map(q => q[0]); }

/** For councilReport: at most three things to say, by the person of the accounts and by the one of the neighbourhoods. */
export function politicsTips(game, say, { conti, terra }) {
  if (!game.state.politics?.on || game.state.challenge) return; const v = view(game), r = race(v), link = { panel: 'politics' }, ask = v.groups.filter(g => g.state === 'open' && !g.promised)[0], owed = v.groups.filter(g => g.state === 'open' && g.promised).sort((a, b) => a.days - b.days)[0];
  if (r) { const lose = r.best.poll > r.me.poll, why = against(v); say(conti, lose ? 6 : 3, lose ? 'bad' : 'neutral', lose ? `Si vota fra ${months(v.next.days)} e nei sondaggi siamo dietro a ${r.best.name}${why.length ? `. Pesano: ${why.map(low).join(', ')}` : ''}.` : `Si vota fra ${months(v.next.days)}: siamo avanti, ${Math.round(r.me.poll)} contro ${Math.round(r.best.poll)}. Ci conviene non cambiare passo.`, link); }
  if (v.record.still_months) say(conti, 5, 'bad', `Il Comune non apre un cantiere da ${months(v.record.still_months * 30)}. Per strada se ne parla, e al voto pesa.`, link);
  if (owed && owed.days < 180) say(terra, 6, 'bad', `Abbiamo detto di sì al ${low(owed.name)}: ${low(owed.asks)}. Restano ${months(owed.days)}.`, link); else if (ask) say(terra, 5, 'neutral', `Il ${low(ask.name)} aspetta una risposta: ${low(ask.asks)}.`, link);
}

/** The command that does what a committee asks, when there is one that needs no place on the map. */
const DOES = { tax: c => ({ command: 'set_tax', input: { key: c.key, percent: c.value } }), law: c => ({ command: 'set_ordinance', input: { id: c.key, active: !!c.value } }), fund: c => ({ command: 'set_funding', input: { department: c.key, percent: c.value } }) };
/** For the list of problems: what waits for an answer or for a deed. out: the list so far, whose remedies lose what cannot be ordered today. */
export function politicsProblems(game, add, out) {
  for (const p of out) if (p.fixes) { const f = p.fixes; p.fixes = () => f().filter(q => !q || !barred(game, q.command, q.input || {})); } const s = game.state, p = s.politics; if (!p?.on || s.challenge) return; const v = view(game), r = race(v), see = { command: 'politics', input: {}, why: 'leggere sondaggi, motivi e scadenze' };
  if (r && r.best.poll > r.me.poll) add('vote', 40 + Math.min(25, (r.best.poll - r.me.poll) / 2) - Math.min(15, v.next.days / 24), `Si vota fra ${months(v.next.days)} e ${r.best.name} è avanti`, `${Math.round(r.best.poll)}% contro ${Math.round(r.me.poll)}%. ${against(v).length ? `I motivi più sentiti: ${against(v).map(low).join(', ')}.` : ''}`.trim(), () => [see]);
  for (const g of p.groups || []) {
    if (g.state !== 'open') continue; const q = v.groups.find(x => x.id === g.id), do1 = g.ask?.kind ? { ...DOES[g.ask.kind](g.ask), why: 'è quello che chiedono' } : g.ask?.build ? { command: 'sites', input: { tool: `b_${g.ask.build}`, near: { x: g.at?.x ?? 0, y: g.at?.y ?? 0 } }, why: 'i posti vicini a chi lo chiede' } : null;
    add(`group_${g.id}`, g.yes ? 30 + Math.max(0, 25 - q.days / 8) : 26, g.yes ? `Promesso al ${low(g.name)}: ${low(q.asks)}` : `Il ${low(g.name)} aspetta una risposta`, g.yes ? `Il termine è fra ${months(q.days)}. Se non è fatto, conta come una promessa non mantenuta in tutta la città.` : `Il motivo: ${q.about}. Chiede: ${low(q.asks)}. Firme: ${q.signatures}. Resta ${months(q.days)}, poi vale come un no.${g.ask?.build || g.ask?.kind ? ' Se si fa quello che chiede, è contento anche senza risposta.' : ''}`, () => [do1, !g.yes && { command: 'answer_group', input: { id: g.id, accept: true }, why: 'dire di sì: poi va fatto. Risponde solo chi governa' }, !g.yes && { command: 'answer_group', input: { id: g.id, accept: false }, why: 'dire di no, se non si può. Risponde solo chi governa' }], g.at);
  }
  for (const q of v.promises) if (q.state === 'open' && !q.done && v.next.days < 540) add(`promise_${q.id}`, 24 + Math.max(0, 30 - v.next.days / 18), `Promessa ancora da mantenere: ${low(q.text)}`, `Oggi: ${q.today}. Si vota fra ${months(v.next.days)}.`, () => [see]);
  if (v.record.still_months) add('still', 22, `Nessun cantiere da ${months(v.record.still_months * 30)}`, 'Chi vota se ne accorge: ogni mese fermo toglie qualche voto.', () => []);
}

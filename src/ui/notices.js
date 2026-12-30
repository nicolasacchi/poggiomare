// Pure: which of the things that just happened deserve a slip of paper on screen. The city speaks a lot, the player reads little.
const RANK = { disaster: 5, honour: 4, work: 4, offer: 4, achievement: 3, calm: 3, toast: 2, unlock: 1, news: 0 };
export const NEWS_GAP = 9000;
const join = l => l.length < 3 ? l.join(' e ') : `${l[0]}, ${l[1]} e ${l.length === 3 ? l[2] : `altre ${l.length - 2}`}`;
const merge = (list, kind, one, many) => { const m = list.filter(n => n.kind === kind); if (m.length < 2) return list; const { x, y, ...first } = m[0]; return [...list.filter(n => n.kind !== kind), { ...first, text: `${many}: ${join(m.map(n => n.name || n.text))}` }]; };
const LINK = /^Nuovo collegamento con (.+): (.+)\.$/, NUM = ['', 'Una', 'Due', 'Tre', 'Quattro', 'Cinque', 'Sei'];
/** Two proposals or two new roads out of town in the same instant are one piece of news. */
function gather(list, desk) {
  const offers = list.filter(n => n.kind === 'offer'), n = Math.max(offers.length, desk), links = list.filter(q => LINK.test(q.text)); let out = list;
  if (offers.length && n > 1) out = [...out.filter(q => q.kind !== 'offer'), { ...offers[0], text: `${NUM[n] || n} proposte ti aspettano sulla scrivania` }];
  if (links.length > 1) out = [...out.filter(q => !links.includes(q)), { ...links[0], text: `Nuovi collegamenti: ${join(links.map(q => { const [, who, what] = LINK.exec(q.text); return `${who} (${what})`; }))}.` }];
  return out;
}
export const SPEED_NAMES = ['Ferma', 'Lenta', 'Normale', 'Veloce'];
/** Does this alarm slow the days down? before: how they ran while all was calm, alarms: emergencies on now, this one too. During another it is slow already. */
export const slows = (before, alarms) => before > 1 && alarms < 2;
/** An emergency makes a fast calendar slow, and nobody said so. chosen: the speed asked for last, now: the one that runs, alarms: emergencies still on. Gives { text, action } when the last is over, or null. */
export const slowed = (chosen, now, alarms) => (!alarms && now === 1 && chosen > 1 ? { text: 'Per l’emergenza il calendario era sceso a «Lenta».', action: `Torna a «${SPEED_NAMES[chosen]}»` } : null);
/** While the film runs the city goes on, but only an alarm may be read over it; the rest waits. Pure: { now, later }, later being at most two slips, the last ones. */
export const overFilm = (held, t) => (/^dis-/.test(t.slot || '') && t.tone === 'bad' || /^film/.test(t.slot || '') ? { now: t, later: held } : { now: null, later: [...held.filter(q => !t.slot || q.slot !== t.slot), t].slice(-2) });
/** list: [{kind,text,name?,tone,x?,y?}] raised in the same instant. ctx: {now, lastNews, busy, muted, desk: proposals waiting}. Returns the notices to show, most important first. */
export function pickNotices(list, { now = 0, lastNews = -Infinity, busy = false, muted = false, desk = 0 } = {}) {
  const over = new Set(list.filter(n => n.kind === 'calm' && n.slot).map(n => n.slot)); let out = gather(list.filter(n => n.text && !(n.kind === 'disaster' && over.has(n.slot))), desk); // no call for help once it is over
  if (out.some(n => n.kind === 'disaster')) out = out.filter(n => n.kind === 'disaster' || n.kind === 'offer' || n.kind === 'honour'); // the alarm already tells the story
  if (out.some(n => n.kind === 'toast' && n.text.startsWith('Novità'))) out = out.filter(n => n.kind !== 'unlock');
  out = merge(merge(out, 'unlock', 'Novità', 'Novità'), 'achievement', 'Traguardo raggiunto', 'Traguardi raggiunti');
  out = merge(out, 'honour', 'Lode al paese', 'Lodi al paese');
  const loud = out.some(n => n.kind !== 'news'); let seen = false;
  out = out.filter(n => { if (n.kind !== 'news') return true; if (loud || muted || busy || seen) return false; const place = Number.isFinite(n.x); if (n.tone !== 'bad' && !place) return false; if (now - lastNews < (n.tone === 'bad' ? NEWS_GAP / 2 : NEWS_GAP)) return false; return (seen = true); });
  return out.sort((a, b) => RANK[b.kind] - RANK[a.kind]).slice(0, 3);
}

// Pure: which of the things that just happened deserve a slip of paper on screen. The city speaks a lot, the player reads little.
const RANK = { disaster: 5, offer: 4, achievement: 3, calm: 3, toast: 2, unlock: 1, news: 0 };
export const NEWS_GAP = 9000;
const join = l => l.length < 3 ? l.join(' e ') : `${l[0]}, ${l[1]} e ${l.length === 3 ? l[2] : `altre ${l.length - 2}`}`;
const merge = (list, kind, one, many) => { const m = list.filter(n => n.kind === kind); if (m.length < 2) return list; const { x, y, ...first } = m[0]; return [...list.filter(n => n.kind !== kind), { ...first, text: `${many}: ${join(m.map(n => n.name || n.text))}` }]; };
/** list: [{kind,text,name?,tone,x?,y?}] raised in the same instant. ctx: {now, lastNews, busy, muted}. Returns the notices to show, most important first. */
export function pickNotices(list, { now = 0, lastNews = -Infinity, busy = false, muted = false } = {}) {
  let out = list.filter(n => n.text);
  if (out.some(n => n.kind === 'disaster')) out = out.filter(n => n.kind === 'disaster' || n.kind === 'offer'); // the alarm already tells the story
  if (out.some(n => n.kind === 'toast' && n.text.startsWith('Novità'))) out = out.filter(n => n.kind !== 'unlock');
  out = merge(merge(out, 'unlock', 'Novità', 'Novità'), 'achievement', 'Traguardo raggiunto', 'Traguardi raggiunti');
  const loud = out.some(n => n.kind !== 'news'); let seen = false;
  out = out.filter(n => { if (n.kind !== 'news') return true; if (loud || muted || busy || seen) return false; const place = Number.isFinite(n.x); if (n.tone !== 'bad' && !place) return false; if (now - lastNews < (n.tone === 'bad' ? NEWS_GAP / 2 : NEWS_GAP)) return false; return (seen = true); });
  return out.sort((a, b) => RANK[b.kind] - RANK[a.kind]).slice(0, 3);
}

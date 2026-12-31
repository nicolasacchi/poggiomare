// Files of the page that are fetched when they are wanted: the title does not wait for the film, the street or the evening of the vote.
// A fetch that fails is forgotten, so that the next request tries again; and the player is told why, with something to press.
/** Styles that did not come: the browser asks for a style once per page, so whoever tries again has to ask for them by hand. */
const dead = new Set();
globalThis.document?.addEventListener?.('error', e => { const l = e.target; if (l?.tagName === 'LINK' && l.rel === 'stylesheet') { dead.add(l.href); l.remove(); } }, true);
const style = href => new Promise((ok, no) => { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = href; l.onload = () => { dead.delete(href); ok(); }; l.onerror = () => no(new Error(`stile non arrivato: ${href}`)); document.head.append(l); });
/** load: () => import(...). Gives back a function that fetches once and remembers what came. */
export function part(load) { let p = null; return () => (p ||= Promise.all([...dead].map(style)).then(load).catch(e => { p = null; throw e; })); }

/**
 * Why did a file not come? The main file of this page is asked again, only its head, which the installed page lets through: not there any more means that a newer game has been published.
 * 'newer' | 'away' (nobody answers) | 'again' (the line is good: it may work now).
 */
export async function reason(src = globalThis.document?.querySelector('script[type=module][src]')?.src) { if (!src) return globalThis.navigator?.onLine === false ? 'away' : 'again'; try { const r = await fetch(src, { method: 'HEAD', cache: 'no-store' }); return r.status === 404 ? 'newer' : r.ok ? 'again' : 'away'; } catch { return 'away'; } }
/** Pure: the words for it, and whether what helps is to open the page again. tries: how many times it has failed in a row; a browser may remember a failure until then. */
export function missing(why, tries = 1) {
  const reload = why === 'newer' || why === 'again' && tries > 1; return { reload, action: reload ? 'Ricarica' : 'Riprova', text: why === 'newer' ? 'Il gioco è stato aggiornato e questa parte è cambiata: ricarica la pagina. La città resta com’è.' : why === 'away' ? 'Questa parte del gioco non è arrivata: controlla la connessione e riprova.' : reload ? 'Questa parte del gioco non arriva: ricarica la pagina. La città resta com’è.' : 'Questa parte del gioco non è arrivata. Riprova.' };
}
const failed = new Map();
/** Fetches a part to do something with it now: when it does not come a slip says so, and its button does the same thing again. Gives back what came, or null. */
export async function fetched(app, name, get, again) {
  try { const m = await get(); failed.delete(name); return m; } catch (e) {
    console.warn('parte non caricata', name, e); const n = (failed.get(name) || 0) + 1; failed.set(name, n); const q = missing(await reason(), n); app.toast({ slot: 'late', text: q.text, tone: 'warn', action: q.action, onAction: q.reload ? () => location.reload() : again, ms: 12000 }); return null;
  }
}
/** When the town is drawn and the page has nothing better to do. still(): is it still wanted? */
export function whenQuiet(app, still, run) {
  const look = () => { if (!still()) return; if (!app.playing || app.opening || app.loader?.el) return void setTimeout(look, 400); (globalThis.requestIdleCallback || (f => setTimeout(f, 50)))(() => still() && run(), { timeout: 3000 }); }; setTimeout(look, 1200);
}

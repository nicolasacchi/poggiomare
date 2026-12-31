// Small pieces shared by the window of the lines and by the drawing on the map: words of each kind, and how the server is asked when it is busy.
import { fmt } from '../dom.js';

export const MODE = { bus: { icon: 'bus', name: 'Autobus', of: 'di autobus', on: 'la strada', none: 'Qui vicino non c’è una strada dove fermarsi.', gap: 'manca una strada continua' }, tram: { icon: 'tram', name: 'Tram', of: 'di tram', on: 'i binari del tram', none: 'Qui vicino non ci sono binari del tram.', gap: 'mancano binari continui' }, metro: { icon: 'tunnel', name: 'Metro', of: 'di metropolitana', on: 'la stazione della metropolitana', none: 'Qui vicino non c’è una stazione della metropolitana.', gap: 'manca una galleria continua' } };
/** Minutes, as they are said. */
export const minutes = v => (!(v < 1e4) ? 'mai' : v < 1 ? 'meno di 1 min' : `${fmt(v)} min`);
/** Asks for something that takes the server some work, and asks again after the wait it names when it says that it has done enough for now. */
export async function patient(g, name, input, tries = 4) { for (;;) { const r = await g.do(name, input), { code, wait } = r.error || {}; if (code !== 'busy' || !(wait > 0) || --tries < 1) return r; await new Promise(f => setTimeout(f, Math.min(15000, wait + 50))); } }
/** The same for a command: it waits quietly and tells only what is refused for good. A refusal changes nothing, so asking once more, aloud, is safe. */
export async function insist(app, name, input, opts) { for (let k = 0; ; k++) { const aloud = k > 2, r = await app.act(name, input, { ...opts, quiet: !aloud }), { code, wait } = r.error || {}; if (r.ok || aloud || !code) return r; if (code === 'busy' && wait > 0) await new Promise(f => setTimeout(f, Math.min(15000, wait + 50))); else k = 2; } }

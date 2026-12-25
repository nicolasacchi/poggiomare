// What surrounds a city: where it is saved, how another one is opened, whether there is somebody looking at it.
// A host offers any of: newGame(options), load(id), save(id), saves(), focus(x,y,zoom), screenshot(width), overlay(id). What is missing is simply not available.
import { Game } from '../core/game.js';
export const slug = t => String(t || '').normalize('NFD').replace(/\p{M}+/gu, '').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-+|-+$/g, '').toLowerCase().slice(0, 48) || 'citta';
export const metaOf = s => ({ name: s.name, mayor: s.mayor, year: s.year, month: s.month + 1, population: s.population, funds: Math.round(s.funds) });

/** Saves kept in memory: for scripts and tests. ref: { set(game), get() } */
export function memoryHost(ref) {
  const box = new Map();
  return {
    kind: 'memory', newGame(o) { const g = Game.create(o); ref.set(g); return g; },
    save(id) { const g = ref.get(); box.set(id, JSON.stringify(g.save())); return { id, ...metaOf(g.state) }; },
    load(id) { if (!box.has(id)) return null; const g = Game.load(JSON.parse(box.get(id))); ref.set(g); return g; },
    saves() { return [...box].map(([id, t]) => ({ id, ...metaOf(JSON.parse(t).state) })); },
  };
}

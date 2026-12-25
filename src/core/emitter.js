// Tiny event emitter. A throwing listener never breaks the simulation or other listeners.
export class Emitter {
  constructor() { this.map = new Map(); }
  on(event, fn) {
    if (!this.map.has(event)) this.map.set(event, new Set());
    this.map.get(event).add(fn);
    return () => this.off(event, fn);
  }
  once(event, fn) { const off = this.on(event, p => { off(); fn(p); }); return off; }
  off(event, fn) { this.map.get(event)?.delete(fn); }
  emit(event, payload) {
    for (const key of [event, '*']) {
      const set = this.map.get(key);
      if (!set || !set.size) continue;
      for (const fn of [...set]) {
        try { key === '*' ? fn(event, payload) : fn(payload); }
        catch (err) { console.error(`[poggiomare] errore in un ascoltatore di "${event}"`, err); }
      }
    }
  }
  clear() { this.map.clear(); }
}

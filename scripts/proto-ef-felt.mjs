// Throwaway: what worse streets and roadworks do to the journeys when they are put only in the traffic that drivers expect (hook `felt` of docs/VITA.md). usage: node scripts/proto-ef-felt.mjs <save.json>
import { readFileSync } from 'node:fs';
import { Game } from '../src/core/game.js';
import { NET } from '../src/core/constants.js';
const text = readFileSync(process.argv[2], 'utf8'), out = [];
for (const [name, slow, works, shut] of [['oggi', 0], ['buche leggere (strade 40)', .15], ['buche (strade 20)', .30], ['strade a zero', .45], ['4 cantieri', 0, 4], ['12 cantieri', 0, 12], ['strade lente (soglia 60)', 0, 0, 60], ['strade lente (soglia 130)', 0, 0, 130]]) {
  const g = Game.load(JSON.parse(text)), w = g.world, T = g.sim.traffic, n = w.size, N = n * n, seen = new Uint8Array(N); let seg = []; const p0 = g.state.population;
  const feel = () => { const v = w.traffic; for (let i = 0; i < N; i++) { const j = v[i] / 255, k = slow ? Math.min(255, 255 * Math.sqrt(Math.max(0, ((1 + slow) * (1 + 2.6 * j * j) - 1) / 2.6))) : v[i]; seen[i] = shut && w.density[i] > 60 ? Math.max(k, shut) : k; } if (works) { seg = []; const l = []; for (let i = 0; i < N; i++) if (w.net[i] === NET.ROAD) l.push(i); l.sort((a, b) => v[b] - v[a]); for (let k = 0; k < works; k++) { const at = l[k * 37 % l.length]; for (let q = 0; q < 5; q++) if (w.net[at + q] & NET.ROAD) seen[at + q] = 255; } } };
  const base = T.search.bind(T); T.search = (...a) => { const v = w.traffic; w.traffic = seen; try { return base(...a); } finally { w.traffic = v; } }; g.on('month', feel); feel(); g.runDays(30 * 14); const s = g.state;
  console.log(`${name.padEnd(28)} viaggio ${s.transport.avgCommute.toFixed(1)} min, code ${s.transport.congestion.toFixed(3)}, senza lavoro raggiungibile ${s.transport.failed.toFixed(3)}, auto ${s.transport.shares.car.toFixed(2)}, consenso ${s.approval}, abitanti ${p0}->${s.population}`);
}

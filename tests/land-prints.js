// Fingerprints of towns whose land never grows. tests/fixtures/land-prints.json was recorded with these very functions on the code as it was before the land could grow
// (commit d55a14a): PRINTS=<root of a checkout> node tests/land-prints.js > tests/fixtures/land-prints.json
import { createHash } from 'node:crypto';
const TROUBLES = ['fire', 'tornado', 'flood', 'volcano', 'quake', 'storm', 'landslide', 'riot', 'toxic', 'bloom', 'adrift'];
/** The towns: name -> how to make one. All of them, or only the names that contain `what`. */
export function towns({ Game, buildDemoCity, SCENARIOS, ERAS }) {
  const all = {};
  for (const [size, seed, year] of [['small', 5, 2025], ['medium', 11, 1985], ['large', 7, 2030]]) for (const quiet of [true, false]) all[`demo ${size} ${year}${quiet ? '' : ' in trouble'}`] = () => { const g = Game.create({ size, seed, year }); buildDemoCity(g); g.state.sandbox = quiet; g.state.settings.disasters = !quiet; return g; };
  for (const { id } of ERAS) all['era ' + id] = () => Game.create({ size: 'medium', seed: 9, era: id });
  for (const { id } of SCENARIOS) all['scenario ' + id] = () => Game.create({ scenario: id });
  return all;
}
export const print = g => createHash('md5').update(JSON.stringify(g.save())).digest('hex').slice(0, 12);
/** The town as it starts and after each of three half years. */
export function prints(name, make) {
  const g = make(), out = [print(g)], k = [...name].reduce((a, c) => a + c.charCodeAt(0), 0);
  for (let t = 0; t < 3; t++) { if (g.state.settings.disasters) g.triggerDisaster(TROUBLES[(k + t * 3) % TROUBLES.length]); g.runDays(180); out.push(print(g)); }
  return out;
}
if (process.env.PRINTS) {
  const from = p => import(new URL('src/core/' + p, new URL('file://' + process.env.PRINTS + '/'))), all = towns({ ...await from('game.js'), ...await from('demo.js'), ...await from('scenarios.js'), ...await from('constants.js') });
  process.stdout.write(JSON.stringify(Object.fromEntries(Object.entries(all).map(([n, f]) => [n, prints(n, f)])), null, 1) + '\n');
}

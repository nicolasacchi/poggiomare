// A gulf with four towns, made only with the rules of src/net/protocol.js. Used by the tests of the client and of the window.
import { applyOp, applySnap, viewFor } from '../src/net/protocol.js';
export const ANNA = { id: 'anna-1', name: 'Anna' }, BRUNO = { id: 'bruno-2', name: 'Bruno' }, CARLA = { id: 'carla-3', name: 'Carla' }, T0 = 1.8e12;
export const TOWN = { a: 'c1-anna1', b: 'c1-bruno2', c: 'c1-carla3', a2: 'c1-anna4' };
const L = (...on) => ({ road: on.includes('road'), rail: on.includes('rail'), wire: on.includes('wire'), pipe: on.includes('pipe') });
export const snapOf = (over = {}) => ({ year: 1968, month: 4, age: 230, population: 5200, approval: 63, jobs: 2300, workforce: 2500, unemployment: 6.2, power: { supply: 400, demand: 150 }, water: { supply: 300, demand: 260 }, waste: { capacity: 100, produced: 140 }, links: { N: L(), E: L(), S: L(), W: L() }, tourism: 40, smoke: 12, evShare: 0, renewable: 0, crews: { fire: 2, police: 1, medic: 0 }, emergency: null, failing: [], over: false, ...over });
/** Applies a list of operations (or functions of the region that give one) and returns the region; throws when one is refused, so that a wrong fixture is seen at once. */
export function play(region, steps) { let t = T0; for (const [who, step] of steps) { t += 1000; const op = typeof step === 'function' ? step(region) : step; const r = op.snap ? applySnap(region, op.city, op.snap, who, t) : applyOp(region, op, who, t); if (!r.ok) throw new Error(`${JSON.stringify(op)}: ${r.error}`); region = r.region; } return region; }
export function gulf() {
  return play(null, [
    [ANNA, { t: 'create', region: 'g1-prova', name: 'Golfo delle Lampare', w: 3, h: 3 }],
    [ANNA, { t: 'join', x: 1, y: 1, city: { id: TOWN.a, name: 'Pietrachiara' } }], [BRUNO, { t: 'join', x: 2, y: 1, city: { id: TOWN.b, name: 'Montesale' } }], [CARLA, { t: 'join', x: 1, y: 2, city: { id: TOWN.c, name: 'Santa Lucerna al Mare' } }], [ANNA, { t: 'join', x: 0, y: 0, city: { id: TOWN.a2, name: 'Vigna Alta' } }],
    [ANNA, { city: TOWN.a, snap: snapOf({ links: { N: L(), E: L('road', 'wire'), S: L('pipe'), W: L() } }) }],
    [BRUNO, { city: TOWN.b, snap: snapOf({ year: 1991, population: 38400, power: { supply: 200, demand: 380 }, links: { N: L(), E: L(), S: L(), W: L('road', 'wire', 'rail') } }) }],
    [CARLA, { city: TOWN.c, snap: snapOf({ year: 1954, population: 640, links: { N: L('road'), E: L(), S: L(), W: L() }, emergency: 'fire' }) }],
    [BRUNO, { t: 'offer', from: TOWN.b, to: TOWN.a, kind: 'power', dir: 'buy', amount: 80, price: 300, months: 120 }],
    [ANNA, { t: 'work_start', from: TOWN.a, kind: 'fari' }], [BRUNO, r => ({ t: 'work_give', from: TOWN.b, work: r.works[0].id, amount: 3000 })],
    [CARLA, { t: 'say', text: 'Buongiorno a tutti! <b>Da che parte</b> vi serve la strada?' }],
  ]);
}
export const viewOf = (who = ANNA, region = gulf()) => ({ ...viewFor(region, who.id), visits: { [TOWN.b]: T0 } });

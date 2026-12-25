// Moving parts and guests of the new buildings: where they sit, in the frame of the building (front = +z). [kind, x, y, z, yaw, size, p, q, r]
// For things that turn, p = speed, q = phase, r = reach; otherwise p is the tint.
const fan = (x, y, z, s, k) => ['fan', x, y + s * .95, z, 0, s * 7.6, 7, k * .37 % 1, 0];
const rep = (n, fn) => Array.from({ length: n }, (_, i) => fn(i));
export const PARTS = {
  m_exchange: [fan(-.2, .575, -.2, .085, 1), fan(.04, .575, -.2, .085, 2), ['racks', -.06, .06, .186, 0, .62, 1, 0, 0]],
  m_datacenter: [...rep(12, i => fan(-1.60 + (i % 6) * .40, .695, i < 6 ? -1.08 : -.66, .13, i)), ...rep(4, i => ['racks', -1.48 + i * .6, .22, 1.066, 0, 1, 1, i * .2, 0]), ['racks', 1.36, .10, 1.034, 0, 1.1, 1, .5, 0]],
  m_datasea: [['jib', .96, .74, .10, .5, .62, .35, 0, .25]],
  m_mobility: [['v:ehatch', .14, .022, .30, Math.PI / 2 + .35, .95, 0x3aa39b], ['plug', .36, .02, .14, Math.PI, 1, 1]],
  m_control: [['radar', -.10, .83, -.20, 0, 1.3, .9, 0, 0], ...rep(3, i => ['racks', Math.sin(i * .9 - .9) * .70, .335, -.10 + Math.cos(i * .9 - .9) * .70, i * .9 - .9, .9, 1, i * .3, 0])],
  m_shore: [['jib', .60, .60, .02, .2, .85, .25, 0, .7]],
  m_logistics: [...rep(6, i => ['shuttlebox', 1.40, i % 2 ? .265 : .125, -1.10 + i * .26, Math.PI / 2, .8, .5 + (i % 3) * .14, i * .17, .16]), ['hoverdrone', 1.36, .92, -.95, 0, 1.3, .5, .2, .10]],
  m_startup: [['arm', .30, .05, .44, .4, .95, .7, 0, 1.2]],
  m_heat: [fan(.22, .02, .72, .12, 1), fan(.54, .02, .72, .12, 4)],
  pp_smr: rep(4, i => fan(.44 + i * .32, .20, .62, .12, i)),
  m_capture: [.10, -.92].flatMap(z => rep(10, i => ['wheelfan', -1.156 + (i % 5) * .408, .285 + (i / 5 | 0) * .40, z + .10, 0, 1, 4 + (i * 7 % 3) * .4, i * .21 % 1, 0])),
  m_droneport: [['parkedtaxi', .22, .452, .10, .5, 1.05, 0xf0e2c0], ['hoverdrone', -.18, 1.02, -.36, .5, 1.15, .7, .1, .16], ['hoverdrone', -.40, .72, .02, 2, 1.1, .5, .6, .12]],
};
/** Cars in the bays of a charging plaza: which bay is taken changes from place to place. */
export const BAYS = rep(6, i => [-.78 + i * .24, .028, .075]);
/** Drones and air taxis leave from these, in the frame of the building: x, height, z. */
export const PADS = { m_droneport: [.22, .46, .10], m_logistics: [1.36, .54, -.95] };


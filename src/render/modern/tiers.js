/** How much of the small life each quality draws. density: share of the things placed; reach: how far they are kept; near: full shapes under this distance; shadow: real shadows under this distance of the camera; people: share of the strollers. */
export const TIERS_MODERN = {
  low: { density: .28, reach: .55, near: 0, shadow: 0, people: .5, air: false },
  medium: { density: .7, reach: .8, near: 9, shadow: 0, people: .8, air: true },
  high: { density: 1, reach: 1, near: 14, shadow: 26, people: 1, air: true },
};

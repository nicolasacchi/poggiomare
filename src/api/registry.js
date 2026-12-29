// Every command, by name. Schemas are built when asked for, so that new buildings, ordinances and data maps appear by themselves.
import { LOOK } from './look.js';
import { ACT } from './act.js';
import { REGION } from './region.js';
import { LIFE } from './life/index.js';
export const REGISTRY = Object.fromEntries([...LOOK, ...ACT, ...REGION, ...LIFE].map(c => [c.name, c]));

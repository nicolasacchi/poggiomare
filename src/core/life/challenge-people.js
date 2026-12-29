// B - Sfida del mese: whose home is a home.
import { buildingDef } from '../catalog.js';
export const RESIDENT = b => /^R/.test(b.type) || !!buildingDef(b.type)?.housing;

// A server of its own for the tests that kill it: node tests/gulf-child.mjs '{"dir":...,"port":...}'. It says its port on the first line.
import { startRegionServer } from '../server/app.mjs';
import { SECRET, ORIGIN } from './gulf-fixture.js';
const { dir, dist, port = 0, times, limits } = JSON.parse(process.argv[2]);
const s = await startRegionServer({ mode: 'proxy', secret: SECRET, origins: [ORIGIN], port, dir, dist, limits: { ...limits, times }, log: t => { if (process.env.GULF_LOG) console.error(t); } }); console.log(`porta ${s.port}`);
process.on('SIGTERM', () => s.close().then(() => process.exit(0)));

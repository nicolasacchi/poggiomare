import { defineConfig } from 'vite';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

/** Writes the list of built files into the service worker, so that parts never opened online still work offline. */
function offlineList() {
  let dir = 'dist', files = [];
  return {
    name: 'poggiomare-offline', apply: 'build', configResolved(c) { dir = c.build.outDir; },
    generateBundle(_, bundle) { files = Object.keys(bundle).filter(f => /\.(js|css)$/.test(f)).sort().map(f => './' + f); },
    closeBundle() {
      const p = join(dir, 'sw.js'); let sw; try { sw = readFileSync(p, 'utf8'); } catch { return; }
      const hash = createHash('sha256').update(files.join()); for (const f of readdirSync(dir, { withFileTypes: true }).filter(f => f.isFile()).map(f => f.name).sort()) hash.update(f).update(readFileSync(join(dir, f))); const id = hash.digest('hex').slice(0, 10); // page, icons and manifest count too
      writeFileSync(p, sw.replace("'__BUILD__'", JSON.stringify(id)).replace('[/*__FILES__*/]', JSON.stringify(files)));
    },
  };
}
export default defineConfig({
  base: './',
  build: { rolldownOptions: { output: { codeSplitting: { groups: [{ name: 'three', test: /node_modules[\\/]three[\\/]/ }] } } }, chunkSizeWarningLimit: 800 },
  // npm run dev shows the page as it is being written, with the cities of a server started apart (npm run region)
  server: { proxy: (at => ({ '/region': { target: at, ws: true, changeOrigin: true, rewriteWsOrigin: true, headers: { origin: at } } }))(process.env.POGGIOMARE_SERVER || 'http://localhost:8080') },
  plugins: [offlineList()],
  test: { testTimeout: 30000, hookTimeout: 60000, include: ["tests/**/*.test.js"] }, // whole towns are simulated: on a busy machine the 5 s default is too short
});

import { defineConfig } from 'vite';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

/** Writes the list of built files into the service worker, so that parts never opened online still work offline. */
function offlineList() {
  let dir = 'dist', files = [];
  return {
    name: 'poggiomare-offline', apply: 'build', configResolved(c) { dir = c.build.outDir; },
    generateBundle(_, bundle) { files = Object.keys(bundle).filter(f => /\.(js|css)$/.test(f)).sort().map(f => './' + f); },
    closeBundle() {
      const p = join(dir, 'sw.js'); let sw; try { sw = readFileSync(p, 'utf8'); } catch { return; }
      const html = readFileSync(join(dir, 'index.html'), 'utf8'), id = createHash('sha256').update(files.join() + html).digest('hex').slice(0, 10);
      writeFileSync(p, sw.replace("'__BUILD__'", JSON.stringify(id)).replace('[/*__FILES__*/]', JSON.stringify(files)));
    },
  };
}
export default defineConfig({
  base: './',
  build: { rolldownOptions: { output: { codeSplitting: { groups: [{ name: 'three', test: /node_modules[\\/]three[\\/]/ }] } } }, chunkSizeWarningLimit: 800 },
  plugins: [offlineList()],
});

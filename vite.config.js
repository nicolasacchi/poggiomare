import { defineConfig } from 'vite';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Writes the lists of built files into the service worker: the first ones are those the title page is made of, kept as soon as the page is installed; the others are kept later, when a city is open and quiet,
 * so that a window never opened still opens after a newer game has been published.
 */
function offlineList() {
  let dir = 'dist', files = [], first = [];
  /** A file with everything it needs to run. */
  const whole = (bundle, names, seen = new Set()) => { for (const f of names) { const c = bundle[f]; if (!c || seen.has(f)) continue; seen.add(f); if (c.type === 'chunk') { for (const s of c.viteMetadata?.importedCss || []) seen.add(s); whole(bundle, c.imports, seen); } } return seen; };
  return {
    name: 'poggiomare-offline', apply: 'build', configResolved(c) { dir = c.build.outDir; },
    generateBundle(_, bundle) {
      const chunks = Object.values(bundle).filter(c => c.type === 'chunk'), entry = chunks.find(c => c.isEntry), title = chunks.find(c => c.facadeModuleId?.endsWith('/ui/panels/title.js')); if (!entry || !title) throw new Error('offline list: the title page was not found');
      const start = whole(bundle, [entry.fileName, ...entry.dynamicImports, title.fileName]); files = Object.keys(bundle).filter(f => /\.(js|css)$/.test(f)).sort(); first = files.filter(f => start.has(f)); files = files.filter(f => !start.has(f));
    },
    closeBundle() {
      const p = join(dir, 'sw.js'); let sw; try { sw = readFileSync(p, 'utf8'); } catch { return; } const list = l => JSON.stringify(l.map(f => './' + f));
      const hash = createHash('sha256').update([...first, ...files].join()); for (const f of readdirSync(dir, { withFileTypes: true }).filter(f => f.isFile()).map(f => f.name).sort()) hash.update(f).update(readFileSync(join(dir, f))); const id = hash.digest('hex').slice(0, 10); // page, icons and manifest count too
      writeFileSync(p, sw.replace("'__BUILD__'", JSON.stringify(id)).replace('[/*__FIRST__*/]', list(first)).replace('[/*__FILES__*/]', list(files)));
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

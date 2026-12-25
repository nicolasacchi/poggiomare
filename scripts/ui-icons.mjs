// Renders the PNG icons that iOS and older launchers need from our own SVG drawings. Usage: node scripts/ui-icons.mjs
import { chromium } from 'playwright'; import { readFileSync } from 'node:fs';
const br = await chromium.launch({ executablePath: '/usr/bin/chromium' }), p = await br.newPage();
for (const [src, size, out] of [['icon-maskable', 180, 'icon-180'], ['icon', 192, 'icon-192'], ['icon', 512, 'icon-512'], ['icon-maskable', 512, 'icon-maskable-512']]) {
  await p.setViewportSize({ width: size, height: size }); await p.setContent(`<style>*{margin:0}svg{display:block;width:${size}px;height:${size}px}</style>${readFileSync(`public/${src}.svg`, 'utf8')}`);
  await p.screenshot({ path: `public/${out}.png`, omitBackground: src === 'icon' }); console.log(out, size);
}
await br.close();

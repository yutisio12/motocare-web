// Runs after `next build`: bundle the service worker, then inject a precache manifest of
// everything in out/ (HTML, RSC payloads, JS, CSS, fonts, WASM, icons).
import { rm } from 'node:fs/promises';
import { injectManifest } from '@serwist/build';
import { build } from 'esbuild';

const bundled = 'out/sw.src.js';
await build({
  entryPoints: ['src/app/sw.ts'],
  bundle: true,
  minify: true,
  format: 'iife',
  target: 'es2022',
  outfile: bundled,
  define: { 'process.env.NODE_ENV': '"production"' },
});

const { count, size, warnings } = await injectManifest({
  swSrc: bundled,
  swDest: 'out/sw.js',
  globDirectory: 'out',
  globPatterns: ['**/*.{html,txt,js,css,json,wasm,png,svg,ico,woff2}'],
  globIgnores: ['sw.js', 'sw.src.js'],
  maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
});
await rm(bundled);

if (warnings.length > 0) {
  console.error(warnings.join('\n'));
  process.exit(1);
}
console.log(`Service worker: ${count} files precached (${(size / 1024).toFixed(0)} KiB).`);

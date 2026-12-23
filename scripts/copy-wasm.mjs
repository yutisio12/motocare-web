// Self-host the SQLite WASM binary so the app never depends on a CDN.
import { copyFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

const require = createRequire(import.meta.url);
const dist = dirname(require.resolve('sql.js'));
mkdirSync('public', { recursive: true });
// The browser build of sql.js requests sql-wasm-browser.wasm; copy both names.
for (const file of ['sql-wasm.wasm', 'sql-wasm-browser.wasm']) {
  copyFileSync(join(dist, file), join('public', file));
}

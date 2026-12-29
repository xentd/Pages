/* Which files the first page needs, by following the imports from js/app.js. The page asks for them all at once, so a
   phone doesn't have to discover them one round trip at a time. `node tests/modules.mjs --write` updates index.html. */
import { readFileSync, writeFileSync } from 'node:fs';
import { posix } from 'node:path';
import { fileURLToPath } from 'node:url';

const site = new URL('../', import.meta.url);
const read = f => readFileSync(new URL(f, site), 'utf8');
export function modules() {
  const seen = new Set();
  const walk = f => {
    if (seen.has(f)) return;
    seen.add(f);
    for (const m of read(f).matchAll(/^\s*(?:import|export)\s(?:[^;]*?from\s+)?'(\.[^']+)'/gm))
      walk(posix.normalize(posix.join(posix.dirname(f), m[1])));
  };
  walk('js/app.js');
  walk('js/backend/local.js');
  return [...seen];
}
export const listed = () =>
  [...read('index.html').matchAll(/<link rel="modulepreload" href="([^"]+)"/g)].map(m => m[1]);
if (process.argv[1] === fileURLToPath(import.meta.url) && process.argv.includes('--write')) {
  const lines = modules().map(f => `    <link rel="modulepreload" href="${f}" />\n`);
  const page = read('index.html').replace(/ {4}<link rel="modulepreload"[^\n]+\n/g, '');
  writeFileSync(new URL('index.html', site), page.replace('  </head>', lines.join('') + '  </head>'));
  console.log(`${lines.length} files listed`);
}

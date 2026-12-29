/* Writes the list of real matches for the copy of Vanta that has no server. GitHub runs this on a timer:
   node tools/matches.mjs matches.json */
import { readFileSync, writeFileSync } from 'node:fs';
import { refreshFeed } from '../js/core/feed.js';

const file = process.argv[2] || 'matches.json';
let old = null;
try {
  old = JSON.parse(readFileSync(file, 'utf8'));
} catch {
  /* the first run */
}
const get = async url => {
  const r = await fetch(url, { signal: AbortSignal.timeout(30000), headers: { 'user-agent': 'Vanta (github.com/xentd/Pages)' } });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`${url} answered ${r.status}`);
  return r.text();
};
const next = await refreshFeed(old, get);
writeFileSync(file, JSON.stringify(next));
const now = Date.now();
const count = f => next.matches.filter(f).length;
console.log(`${next.matches.length} matches: ${count(m => m.t > now)} to come, ${count(m => m.score)} with a final score`);

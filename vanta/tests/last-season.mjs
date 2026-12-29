/* Works out how strong each side was last season, from openfootball's public-domain results, and writes
   js/core/last-season.js. Run it once each summer, when a new season starts:
   node tests/last-season.mjs 2025-26 */
import { writeFileSync } from 'node:fs';
import { sideKey, strengths } from '../js/core/football.js';

const season = process.argv[2] || '2025-26';
const FILES = { pl: 'en.1', bl1: 'de.1' };
const out = {};
for (const [league, file] of Object.entries(FILES)) {
  const r = await fetch(`https://raw.githubusercontent.com/openfootball/football.json/master/${season}/${file}.json`);
  if (!r.ok) throw new Error(`${file} answered ${r.status}`);
  const matches = (await r.json()).matches
    .map(m => ({ home: m.team1, away: m.team2, score: m.score?.ft || m.score }))
    .filter(m => Array.isArray(m.score));
  const s = strengths(matches);
  const round = x => Math.round(x * 1000) / 1000;
  if (matches.length < 300) throw new Error(`${file} has only ${matches.length} results`);
  out[league] = {
    home: round(s.home),
    away: round(s.away),
    sides: Object.fromEntries(
      Object.entries(s.sides)
        .map(([name, x]) => [sideKey(name), [round(x.att), round(x.def)]])
        .sort(([a], [b]) => (a < b ? -1 : 1)),
    ),
  };
}
writeFileSync(
  new URL('../js/core/last-season.js', import.meta.url),
  `/* How strong each side was in ${season}: [attack, defence], where 1 is average and a lower defence is better.
   Written by tests/last-season.mjs from openfootball's public-domain results. Don't edit it by hand. */
export const LAST_SEASON = ${+season.slice(0, 4)};
export const LAST = ${JSON.stringify(out)};\n`,
);
console.log(
  Object.entries(out)
    .map(([k, v]) => `${k}: ${Object.keys(v.sides).length} sides`)
    .join(', '),
);

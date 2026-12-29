/* Stands in for OpenLigaDB. It replays the real 2025/26 Bundesliga season (public domain, from openfootball), moved so
   that some rounds are over and the next one is about to start, and answers in OpenLigaDB's own format.
   `node tests/feed.mjs 8899` runs it by hand. */
import http from 'node:http';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const SEASON = JSON.parse(readFileSync(new URL('./data/bundesliga-2025-26.json', import.meta.url), 'utf8')).map(
  ([id, date, home, away, round, gh, ga]) => ({ id, date, home, away, round, score: [gh, ga] }),
);
export const season = () => structuredClone(SEASON);
/** The season as it would look now: rounds before `next` are finished, the rest are still to come. */
export function shifted(next = 21, now = Date.now()) {
  const starts = Math.min(...SEASON.filter(m => m.round === next).map(m => Date.parse(m.date + 'Z')));
  const by = now + 20 * 36e5 - starts;
  return season().map(({ date, score, ...m }) => ({
    ...m,
    t: Date.parse(date + 'Z') + by,
    ...(m.round < next && { score }),
    real: score,
  }));
}
const raw = m => ({
  matchID: m.id,
  matchDateTimeUTC: new Date(m.t).toISOString(),
  group: { groupOrderID: m.round },
  team1: { teamName: m.home },
  team2: { teamName: m.away },
  matchIsFinished: !!m.score,
  matchResults: m.score
    ? [
        { resultTypeID: 1, resultName: 'Halbzeit', pointsTeam1: 0, pointsTeam2: 0 },
        { resultTypeID: 2, resultName: 'Endergebnis', pointsTeam1: m.score[0], pointsTeam2: m.score[1] },
      ]
    : [],
});
export async function feed(port = 0) {
  const f = { matches: shifted(), down: false, asked: 0 };
  const server = http.createServer((req, res) => {
    f.asked++;
    const headers = { 'content-type': 'application/json', 'access-control-allow-origin': '*' };
    const league = /^\/getmatchdata\/(bl\d)\/\d{4}$/.exec(req.url)?.[1];
    if (f.down || !league) return res.writeHead(503, headers).end('{}');
    // the second league has nothing yet and the third sends rubbish: neither may upset the first
    if (league === 'bl2') return res.writeHead(200, headers).end('[]');
    if (league === 'bl3') return res.writeHead(200, headers).end('<html>');
    res.writeHead(200, headers).end(JSON.stringify(f.matches.map(raw)));
  });
  await new Promise(ok => server.listen(port, '127.0.0.1', ok));
  f.url = `http://127.0.0.1:${server.address().port}/`;
  f.end = () => (server.closeAllConnections(), server.close());
  return f;
}
if (process.argv[1] === fileURLToPath(import.meta.url)) console.log((await feed(+process.argv[2] || 8899)).url);

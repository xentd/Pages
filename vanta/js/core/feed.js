/* Turns Football-Data.co.uk's spreadsheets into the list of matches Vanta takes bets on. Every match, price and score
   comes from those files. Nothing here makes one up: a match with no price isn't offered, and one with no score isn't settled. */
export const SOURCE = 'https://www.football-data.co.uk/';
export const LEAGUES = {
  E0: ['Premier League', 'England'],
  E1: ['Championship', 'England'],
  E2: ['League One', 'England'],
  E3: ['League Two', 'England'],
  EC: ['National League', 'England'],
  SC0: ['Premiership', 'Scotland'],
  SC1: ['Championship', 'Scotland'],
  SC2: ['League One', 'Scotland'],
  SC3: ['League Two', 'Scotland'],
  SP1: ['La Liga', 'Spain'],
  SP2: ['Segunda División', 'Spain'],
  I1: ['Serie A', 'Italy'],
  I2: ['Serie B', 'Italy'],
  D1: ['Bundesliga', 'Germany'],
  D2: ['2. Bundesliga', 'Germany'],
  F1: ['Ligue 1', 'France'],
  F2: ['Ligue 2', 'France'],
  N1: ['Eredivisie', 'Netherlands'],
  P1: ['Primeira Liga', 'Portugal'],
  B1: ['Pro League', 'Belgium'],
  T1: ['Süper Lig', 'Türkiye'],
  G1: ['Super League', 'Greece'],
};
const DAY = 864e5;
const KEEP = 21 * DAY;

/** Rows of a CSV file, each as { column: text }. */
export function parseCsv(text) {
  const rows = [];
  let row = [''];
  let quoted = false;
  const s = text.replace(/^\uFEFF|^ï»¿/, '');
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quoted) {
      if (c !== '"') row[row.length - 1] += c;
      else if (s[i + 1] === '"') row[row.length - 1] += s[++i];
      else quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === ',') row.push('');
    else if (c === '\n') {
      rows.push(row);
      row = [''];
    } else if (c !== '\r') row[row.length - 1] += c;
  }
  if (row.length > 1) rows.push(row);
  const head = rows.shift()?.map(c => c.trim()) || [];
  return rows.filter(r => r[0]?.trim()).map(r => Object.fromEntries(head.map((c, i) => [c, (r[i] ?? '').trim()])));
}

const LONDON = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', hour: '2-digit', hourCycle: 'h23' });
/** The files give UK dates and times, like 26/12/2026 and 15:00. */
export function kickOff(date, time) {
  const d = /^(\d\d)\/(\d\d)\/(\d\d(?:\d\d)?)$/.exec(date || '');
  const t = /^(\d{1,2}):(\d\d)$/.exec(time || '');
  if (!d || !t) return null;
  const utc = Date.UTC(d[3].length === 2 ? 2000 + +d[3] : +d[3], d[2] - 1, +d[1], +t[1], +t[2]);
  // summer time: if London's clock would read an hour later, the match is an hour earlier in UTC
  return +LONDON.format(utc) % 24 === +t[1] ? utc : utc - 36e5;
}
/** The first of the listed columns that holds a real price. */
const price = (r, ...columns) => {
  for (const c of columns) {
    const v = +r[c];
    if (v > 1 && v < 1000) return Math.floor(v * 100 + 1e-6) / 100;
  }
  return null;
};
const slug = s =>
  s
    .normalize('NFD')
    .replace(/[^\w]+/g, '')
    .toLowerCase();

/** One upcoming match from the fixtures file, or null if it can't be offered. */
export function readFixture(r) {
  const t = kickOff(r.Date, r.Time);
  if (!LEAGUES[r.Div] || !t || !r.HomeTeam || !r.AwayTeam) return null;
  // the average across bookmakers; Bet365's own price only where no average is given
  const [h, d, a] = [price(r, 'AvgH', 'B365H'), price(r, 'AvgD', 'B365D'), price(r, 'AvgA', 'B365A')];
  if (!h || !d || !a) return null;
  // the three chances behind real prices always add up to a little over 1; anything else is a typing mistake
  const over = 1 / h + 1 / d + 1 / a;
  if (over < 0.98 || over > 1.25) return null;
  const [o, u] = [price(r, 'Avg>2.5', 'B365>2.5'), price(r, 'Avg<2.5', 'B365<2.5')];
  const goals = o && u && 1 / o + 1 / u > 0.98 && 1 / o + 1 / u < 1.25;
  return {
    id: `${r.Div}-${new Date(t).toISOString().slice(0, 10).replace(/-/g, '')}-${slug(r.HomeTeam)}-${slug(r.AwayTeam)}`,
    div: r.Div,
    t,
    home: r.HomeTeam,
    away: r.AwayTeam,
    odds: { h, d, a, ...(goals && { o, u }) },
  };
}
/** Which season's results file a date belongs to, like 2627. */
export const season = t => {
  const d = new Date(t);
  const y = d.getUTCFullYear() - (d.getUTCMonth() < 6 ? 1 : 0);
  return `${String(y).slice(2)}${String(y + 1).slice(2)}`;
};
export const resultsUrl = (div, t) => `${SOURCE}mmz4281/${season(t)}/${div}.csv`;

/** Puts new fixtures and scores into the list. A match that has kicked off keeps the prices it had. */
export function merge(old, fixtures, results, now = Date.now()) {
  const all = new Map(
    (old?.matches || []).filter(m => LEAGUES[m.div] && m.t > now - KEEP).map(m => [m.id, structuredClone(m)]),
  );
  for (const r of fixtures) {
    const m = readFixture(r);
    if (!m || m.t < now - KEEP) continue;
    const had = all.get(m.id);
    if (!had) all.set(m.id, m);
    else if (had.t > now && !had.score) all.set(m.id, { ...had, ...m });
  }
  for (const m of all.values()) {
    if (m.score || m.t > now) continue;
    const r = (results[m.div] || []).find(q => {
      const at = kickOff(q.Date, q.Time || '15:00');
      return q.HomeTeam === m.home && q.AwayTeam === m.away && at && Math.abs(at - m.t) < 2 * DAY;
    });
    if (r && /^\d{1,2}$/.test(r.FTHG) && /^\d{1,2}$/.test(r.FTAG)) m.score = [+r.FTHG, +r.FTAG];
  }
  return { source: SOURCE, updated: now, matches: [...all.values()].sort((a, b) => a.t - b.t || (a.id < b.id ? -1 : 1)) };
}
/** Reads everything that's needed and returns the new list. `get` fetches an address as text, or null if it isn't there. */
export async function refreshFeed(old, get, now = Date.now()) {
  const text = await get(SOURCE + 'fixtures.csv');
  if (!text || !/^\W*Div,/.test(text)) throw new Error('The fixtures file could not be read');
  const fixtures = parseCsv(text);
  const first = merge(old, fixtures, {}, now);
  const results = {};
  for (const m of first.matches)
    if (!m.score && m.t < now && !(m.div in results)) {
      const csv = await get(resultsUrl(m.div, m.t));
      results[m.div] = csv ? parseCsv(csv) : [];
    }
  return merge(old, fixtures, results, now);
}

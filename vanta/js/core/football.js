/* Real football: which leagues Vanta takes bets on, how its prices are worked out, and how a bet is settled.
   Fixtures and scores come from OpenLigaDB (openligadb.de), an open database under the ODbL licence. The prices are Vanta's
   own: they come from this season's real results by the sums below, not from a bookmaker. */
export const SOURCE = { name: 'OpenLigaDB', url: 'https://www.openligadb.de/', api: 'https://api.openligadb.de/' };
export const LEAGUES = { bl1: 'Bundesliga', bl2: '2. Bundesliga', bl3: '3. Liga' };
export const PICKS = {
  h: { market: 'Result', wins: (a, b) => a > b },
  d: { market: 'Result', wins: (a, b) => a === b },
  a: { market: 'Result', wins: (a, b) => a < b },
  o: { market: 'Total goals', wins: (a, b) => a + b > 2 },
  u: { market: 'Total goals', wins: (a, b) => a + b < 3 },
  y: { market: 'Both teams to score', wins: (a, b) => a > 0 && b > 0 },
  n: { market: 'Both teams to score', wins: (a, b) => !a || !b },
};
export const pickName = (k, m) =>
  ({
    h: m.home,
    d: 'Draw',
    a: m.away,
    o: 'Over 2.5 goals',
    u: 'Under 2.5 goals',
    y: 'Both score',
    n: 'Not both score',
  })[k];

const HOUR = 36e5;
const DAY = 24 * HOUR;
/** What a price pays back on average if the sums are right: 95 cents in the dollar. */
export const RETURN = 0.95;
export const MOST_LEGS = 10;
export const MOST_BETS = 10;
export const MIN_STAKE = 10;
export const MAX_STAKE = 1000000;
/** The most one bet can return, in cents. */
export const MAX_RETURN = 25000000;
const LOW = 101;
const HIGH = 5000;
/** Both sides need this many finished matches before there's enough to price them on. */
export const NEEDED = 5;
/** Bets open this long before kick-off. */
const AHEAD = 28 * DAY;
/** A score counts once the match has had time to end and any slip in typing it in has been put right. */
const SETTLED_AFTER = 2.5 * HOUR;
/** A match that still has no result this long after its kick-off counts as not played, and the stake goes back. */
export const VOID_AFTER = 7 * DAY;
/** Prices aren't offered on a list older than this. */
export const STALE = 6 * HOUR;

/** A season is named by the year it starts in. */
export const seasonOf = now => new Date(now).getUTCFullYear() - (new Date(now).getUTCMonth() < 6 ? 1 : 0);

/** One match as OpenLigaDB sends it, cut down to what's used here. Anything odd is left out. */
export function readMatch(r) {
  const t = Date.parse(r?.matchDateTimeUTC);
  const home = r?.team1?.teamName;
  const away = r?.team2?.teamName;
  if (!Number.isSafeInteger(r?.matchID) || !t || typeof home !== 'string' || typeof away !== 'string') return null;
  const m = {
    id: r.matchID,
    t,
    home: home.slice(0, 40),
    away: away.slice(0, 40),
    round: Number.isInteger(r.group?.groupOrderID) ? r.group.groupOrderID : 0,
  };
  const end = r.matchIsFinished === true && r.matchResults?.find(x => x.resultTypeID === 2);
  const goals = end ? [end.pointsTeam1, end.pointsTeam2] : [];
  if (goals.length && goals.every(g => Number.isInteger(g) && g >= 0 && g < 40)) m.score = goals;
  return m;
}
/** Reads a league's whole season. `get` fetches an address and returns what's there, already parsed. */
export async function readLeague(get, league, now, api = SOURCE.api) {
  const raw = await get(`${api}getmatchdata/${league}/${seasonOf(now)}`);
  const list = Array.isArray(raw) ? raw.map(readMatch).filter(Boolean) : [];
  if (!list.length) throw new Error(`No matches came back for ${league}`);
  return list.sort((a, b) => a.t - b.t || a.id - b.id);
}

// ---- prices ----
/** How strong each side's attack and defence have been, against who they've played. A few average matches are mixed in, so
    one freak result early in the season doesn't decide anything. */
const MIXED_IN = 7;
export function strengths(matches) {
  const played = matches.filter(m => m.score);
  const n = played.length || 1;
  const home = played.reduce((a, m) => a + m.score[0], 0) / n || 1.6;
  const away = played.reduce((a, m) => a + m.score[1], 0) / n || 1.3;
  const sides = {};
  for (const m of played) for (const s of [m.home, m.away]) (sides[s] ||= { att: 1, def: 1, n: 0 }).n++;
  for (let i = 0; i < 30; i++) {
    const sum = Object.fromEntries(Object.keys(sides).map(s => [s, { f: 0, xf: 0, a: 0, xa: 0 }]));
    for (const { home: h, away: a, score } of played) {
      sum[h].f += score[0];
      sum[h].xf += home * sides[a].def;
      sum[h].a += score[1];
      sum[h].xa += away * sides[a].att;
      sum[a].f += score[1];
      sum[a].xf += away * sides[h].def;
      sum[a].a += score[0];
      sum[a].xa += home * sides[h].att;
    }
    const some = (MIXED_IN * (home + away)) / 2;
    for (const [s, x] of Object.entries(sum)) {
      sides[s].att = (x.f + some) / (x.xf + some);
      sides[s].def = (x.a + some) / (x.xa + some);
    }
  }
  return { home, away, sides };
}
/** The goals each side can expect. Past scores say a lot about which side is stronger and much less about whether a match
    will be high-scoring, so the total is pulled most of the way back to the league's average and the split is kept. */
const TOTAL_KEPT = 0.35;
export function expected({ home, away, sides }, h, a) {
  const xh = home * sides[h].att * sides[a].def;
  const xa = away * sides[a].att * sides[h].def;
  const usual = home + away;
  const pull = (usual / (xh + xa)) ** (1 - TOTAL_KEPT);
  return [xh * pull, xa * pull];
}
/** The chance of every bet on a match, from how many goals each side can expect. */
export function chances(xh, xa) {
  const goals = x => {
    const p = [Math.exp(-x)];
    for (let i = 1; i < 16; i++) p.push((p[i - 1] * x) / i);
    return p;
  };
  const [ph, pa] = [goals(xh), goals(xa)];
  const out = Object.fromEntries(Object.keys(PICKS).map(k => [k, 0]));
  let all = 0;
  for (let i = 0; i < 16; i++)
    for (let j = 0; j < 16; j++) {
      // low draws happen a little more often than two separate counts would say (Dixon and Coles, 1997)
      const lift =
        i + j === 0 ? 1 + 0.06 * xh * xa : i + j === 1 ? 1 - 0.06 * (i ? xa : xh) : i === 1 && j === 1 ? 1.06 : 1;
      const p = ph[i] * pa[j] * lift;
      all += p;
      for (const k in PICKS) if (PICKS[k].wins(i, j)) out[k] += p;
    }
  for (const k in out) out[k] /= all;
  return out;
}
/** The price in hundredths, so 185 means 1.85. */
export const priceOf = chance => Math.min(HIGH, Math.max(LOW, Math.floor((RETURN / chance) * 100 + 1e-9)));

/** A side's last five results, oldest first, like 'WWDLW'. */
const formOf = (played, side) =>
  played
    .filter(m => m.home === side || m.away === side)
    .slice(-5)
    .map(m => {
      const d = (m.score[0] - m.score[1]) * (m.home === side ? 1 : -1);
      return d > 0 ? 'W' : d ? 'L' : 'D';
    })
    .join('');
/** Every match worth showing: prices on the ones still to come, scores on the ones just played. */
export function board(matches, now) {
  const s = strengths(matches);
  const played = matches.filter(m => m.score);
  return matches
    .filter(m => m.t > now - VOID_AFTER && m.t < now + AHEAD)
    .map(m => {
      const [h, a] = [s.sides[m.home], s.sides[m.away]];
      if (m.t <= now || m.score || !(h?.n >= NEEDED) || !(a?.n >= NEEDED)) return m;
      const c = chances(...expected(s, m.home, m.away));
      return {
        ...m,
        form: [formOf(played, m.home), formOf(played, m.away)],
        odds: Object.fromEntries(Object.entries(c).map(([k, p]) => [k, priceOf(p)])),
      };
    });
}

// ---- bets ----
export class SlipError extends Error {
  constructor(message, info) {
    super(message);
    this.info = info;
  }
}
const no = (message, info) => {
  throw new SlipError(message, info);
};
/** What a bet returns if every price in it wins. Worked out in whole numbers, so nothing is lost to rounding. */
export function returns(stake, prices) {
  const top = prices.reduce((a, p) => a * BigInt(p), BigInt(stake));
  const back = top / 100n ** BigInt(prices.length);
  return back > MAX_RETURN ? MAX_RETURN : Number(back);
}
/** Checks a slip against the board and returns the bets with the real prices written in. `find` looks a match up by its
    number. A price that has moved since the page showed it is sent back rather than quietly changed. */
export function checkSlip(bets, find, now) {
  if (!Array.isArray(bets) || !bets.length) no('Add a bet to your slip first');
  if (bets.length > MOST_BETS) no(`You can place up to ${MOST_BETS} bets at once`);
  const moved = [];
  const out = bets.map(b => {
    if (!Number.isSafeInteger(b?.stake) || b.stake < MIN_STAKE) no('The smallest bet is $0.10');
    if (b.stake > MAX_STAKE) no('The biggest bet is $10,000');
    if (!Array.isArray(b.legs) || !b.legs.length) no('Add a bet to your slip first');
    if (b.legs.length > MOST_LEGS) no(`An accumulator holds up to ${MOST_LEGS} matches`);
    if (new Set(b.legs.map(l => l?.m)).size < b.legs.length) no('An accumulator takes one bet from each match');
    const legs = b.legs.map(l => {
      const m = find(l?.m);
      if (!m || !Object.hasOwn(PICKS, String(l.k))) no('That match isn’t on the board');
      if (m.t <= now) no(`${m.home} v ${m.away} has kicked off`, { closed: m.id });
      const p = m.odds?.[l.k] || no(`There’s no price for ${m.home} v ${m.away} right now`, { closed: m.id });
      if (p !== l.p) moved.push({ m: m.id, k: l.k, p });
      return { m: m.id, k: l.k, p, t: m.t, home: m.home, away: m.away, league: m.league };
    });
    return {
      legs,
      stake: b.stake,
      most: returns(
        b.stake,
        legs.map(l => l.p),
      ),
    };
  });
  if (moved.length) no('A price has changed. Check your slip, then place it again', { moved });
  return out;
}
/** How each leg stands: 'won', 'lost', 'void', or null while it's still open. `pace` is only ever above 1 in the tests. */
export function legState(leg, m, placed, now, pace = 1) {
  if (m?.t <= placed) return 'void'; // the kick-off was corrected, and the bet turns out to have been late
  if (m?.score) return now < m.t + SETTLED_AFTER / pace ? null : PICKS[leg.k].wins(...m.score) ? 'won' : 'lost';
  return now > leg.t + VOID_AFTER / pace ? 'void' : null;
}
/** The bet as a whole. One lost leg loses it at once. A void leg drops out and the rest carry on. */
export function settleSlip(bet, find, now, pace) {
  const legs = bet.legs.map(l => {
    const m = find(l.m);
    const state = l.state || legState(l, m, bet.t, now, pace);
    return state ? { ...l, state, ...(m?.score && { score: m.score }) } : l;
  });
  if (legs.some(l => l.state === 'lost')) return { legs, state: 'lost', pay: 0 };
  if (legs.some(l => !l.state)) return { legs, state: 'open', pay: 0 };
  const on = legs.filter(l => l.state === 'won');
  if (!on.length) return { legs, state: 'void', pay: bet.stake };
  return {
    legs,
    state: 'won',
    pay: returns(
      bet.stake,
      on.map(l => l.p),
    ),
  };
}

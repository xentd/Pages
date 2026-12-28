/* Ranks, rakeback and weekly challenges. Pure functions shared by the server and the browser. Amounts are whole cents. */
const usd = n => n * 100;
export const RANKS = [
  { id: 'bronze', name: 'Bronze', from: 0, daily: usd(1000), rake: 10, prize: 0 },
  { id: 'silver', name: 'Silver', from: usd(25e3), daily: usd(2000), rake: 12, prize: usd(2500) },
  { id: 'gold', name: 'Gold', from: usd(1e5), daily: usd(4000), rake: 15, prize: usd(7500) },
  { id: 'platinum', name: 'Platinum', from: usd(3e5), daily: usd(6000), rake: 20, prize: usd(15000) },
  { id: 'emerald', name: 'Emerald', from: usd(1e6), daily: usd(9000), rake: 25, prize: usd(30000) },
  { id: 'ruby', name: 'Ruby', from: usd(3e6), daily: usd(12000), rake: 30, prize: usd(60000) },
  { id: 'diamond', name: 'Diamond', from: usd(8e6), daily: usd(16000), rake: 40, prize: usd(1e5) },
  { id: 'onyx', name: 'Onyx', from: usd(2e7), daily: usd(25000), rake: 50, prize: usd(25e4) },
];
export const DAY = 864e5;
/** Weeks start on Monday, 00:00 UTC. */
export const weekOf = (now = Date.now()) => Math.floor((now / DAY + 3) / 7);
export const weekEnds = (now = Date.now()) => ((weekOf(now) + 1) * 7 - 3) * DAY;

export function rankFor(wagered) {
  const i = RANKS.findLastIndex(r => wagered >= r.from);
  const next = RANKS[i + 1];
  return {
    ...RANKS[i],
    i,
    next,
    left: next ? next.from - wagered : 0,
    part: next ? (wagered - RANKS[i].from) / (next.from - RANKS[i].from) : 1,
  };
}
/** Prizes for ranks reached since the last one collected. */
export const rankPrize = (wagered, claimed) =>
  RANKS.slice(claimed + 1, rankFor(wagered).i + 1).reduce((a, r) => a + r.prize, 0);
/** Rakeback builds up in ten-thousandths of a cent, so nothing is lost to rounding: rank% of a 1% edge on each bet. */
export const RAKE_UNIT = 10000;
export const rakeback = (stake, wagered) => stake * rankFor(wagered).rake;

export const TASK_MIN_STAKE = usd(10);
const POOL = [
  ['crash', 10, 3000],
  ['limbo', 50, 6000],
  ['mines', 5, 2000],
  ['plinko', 20, 5000],
  ['tower', 8, 3000],
  ['heist', 5, 2000],
  ['coinflip', 15, 4000],
  ['wheel', 5, 2500],
  ['poker', 9, 6000],
  ['hilo', 8, 3000],
  ['keno', 10, 4000],
  ['blackjack', 2.5, 1500],
  ['roulette', 12, 5000],
  ['dice', 15, 3500],
  ['crash', 25, 6000],
  ['mines', 20, 5000],
  ['vault', 40, 6000],
  ['abyss', 25, 5000],
  ['sevens', 20, 4000],
  ['fox', 25, 4000],
  ['rush', 25, 4000],
  ['wyrm', 25, 4000],
];
/** Eight challenges a week, the same for everyone. */
export const tasksFor = week =>
  Array.from({ length: 8 }, (_, i) => {
    const [g, x, prize] = POOL[(week * 5 + i * 3) % POOL.length];
    return { key: g + x, g, x, prize: usd(prize) };
  });
export const tasksWon = (week, { game, stake, pay }) =>
  stake < TASK_MIN_STAKE ? [] : tasksFor(week).filter(t => t.g === game && pay / stake >= t.x - 1e-9);

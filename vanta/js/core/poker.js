/* Three Card Poker and Casino Hold'em: how hands rank, what they pay, and who wins. Cards are { r: 1 to 13, s: 0 to 3 },
   with the ace as 1. A hand's value is one number, and the bigger number wins. */
const high = r => (r === 1 ? 14 : r);
const pack = (kind, ranks) => ranks.reduce((a, r) => a * 15 + r, kind);
/** Ranks from most to fewest of a kind, then from high to low: a pair of nines with a king is [9, 9, 13]. */
const grouped = ranks => {
  const n = {};
  ranks.forEach(r => (n[r] = (n[r] || 0) + 1));
  return [...ranks].sort((a, b) => n[b] - n[a] || b - a);
};
/** The top card of a run, or 0. An ace can also sit below a two. */
const run = sorted => {
  if (sorted.every((r, i) => !i || r === sorted[i - 1] - 1)) return sorted[0];
  return sorted[0] === 14 && sorted.slice(1).every((r, i) => r === sorted.length - i) ? sorted.length : 0;
};

// ---- Three Card Poker. With three cards a straight is rarer than a flush, so it ranks above it. ----
export const THREE = ['High card', 'Pair', 'Flush', 'Straight', 'Three of a kind', 'Straight flush'];
/** What the Pair Plus bet pays, to 1. */
export const PLUS = { Pair: 1, Flush: 4, Straight: 6, 'Three of a kind': 30, 'Straight flush': 40 };
/** What the ante earns on a strong hand, to 1, whoever wins. */
export const ANTE_BONUS = { Straight: 1, 'Three of a kind': 4, 'Straight flush': 5 };
export function three(cards) {
  const r = grouped(cards.map(c => high(c.r)));
  const flush = cards.every(c => c.s === cards[0].s);
  const top = run(r);
  if (top) return pack(flush ? 5 : 3, [top, 0, 0]);
  if (r[0] === r[2]) return pack(4, r);
  return pack(flush ? 2 : r[0] === r[1] ? 1 : 0, r);
}
/** How a player would say it: 'Queen high' instead of 'High card'. */
const SAY = { 11: 'Jack', 12: 'Queen', 13: 'King', 14: 'Ace' };
export const spoken = (name, cards) => {
  if (name !== 'High card') return name;
  const top = Math.max(...cards.map(c => high(c.r)));
  return `${SAY[top] || top} high`;
};
export const threeName = v => THREE[Math.floor(v / 15 ** 3)];
/** The dealer needs a queen or better to play. */
export const QUEEN = pack(0, [12, 0, 0]);
/** What comes back once the player has matched the ante, both bets included. */
export function threeBack(ante, player, dealer) {
  const bonus = ante * (ANTE_BONUS[threeName(player)] || 0);
  if (dealer < QUEEN) return 3 * ante + bonus; // the ante is paid and the play bet comes back
  return (player > dealer ? 4 : player === dealer ? 2 : 0) * ante + bonus;
}
/** Matching the ante is right with queen, six, four or better. */
export const threePlay = v => v >= pack(0, [12, 6, 4]);

// ---- Casino Hold'em: the best five of seven ----
export const HOLDEM = [
  'High card',
  'Pair',
  'Two pair',
  'Three of a kind',
  'Straight',
  'Flush',
  'Full house',
  'Four of a kind',
  'Straight flush',
];
export const ROYAL = pack(8, [14, 0, 0, 0, 0]);
/** What the ante pays, to 1. Anything below a flush pays 1. */
export const ANTE = { Flush: 2, 'Full house': 3, 'Four of a kind': 10, 'Straight flush': 20, 'Royal flush': 100 };
const straightIn = has => {
  for (let top = 14; top > 5; top--) if ([0, 1, 2, 3, 4].every(i => has[top - i])) return top;
  return has[14] && has[2] && has[3] && has[4] && has[5] ? 5 : 0;
};
/** The value of the best five cards out of any five to seven. */
export function best(cards) {
  const n = Array(15).fill(0);
  const suits = [[], [], [], []];
  for (const c of cards) {
    n[high(c.r)]++;
    suits[c.s].push(high(c.r));
  }
  const flush = suits.find(s => s.length > 4)?.sort((a, b) => b - a);
  if (flush) {
    const has = Array(15).fill(false);
    flush.forEach(r => (has[r] = true));
    const top = straightIn(has);
    if (top) return pack(8, [top, 0, 0, 0, 0]);
  }
  const of = k => {
    const out = [];
    for (let r = 14; r > 1; r--) if (n[r] === k) out.push(r);
    return out;
  };
  const [four, trips, pairs] = [of(4), of(3), of(2)];
  /** The highest cards that aren't already used. */
  const rest = (count, ...used) => {
    const out = [];
    for (let r = 14; r > 1 && out.length < count; r--) if (n[r] && !used.includes(r)) out.push(r);
    return out;
  };
  if (four.length) return pack(7, [four[0], four[0], four[0], four[0], ...rest(1, four[0])]);
  const under = trips[1] || pairs[0] || 0;
  if (trips.length && under) return pack(6, [trips[0], trips[0], trips[0], Math.max(trips[1] || 0, pairs[0] || 0), 0]);
  if (flush) return pack(5, flush.slice(0, 5));
  const top = straightIn(n);
  if (top) return pack(4, [top, 0, 0, 0, 0]);
  if (trips.length) return pack(3, [trips[0], trips[0], trips[0], ...rest(2, trips[0])]);
  if (pairs.length > 1) return pack(2, [pairs[0], pairs[0], pairs[1], pairs[1], ...rest(1, pairs[0], pairs[1])]);
  if (pairs.length) return pack(1, [pairs[0], pairs[0], ...rest(3, pairs[0])]);
  return pack(0, rest(5));
}
export const holdemName = v => (v === ROYAL ? 'Royal flush' : HOLDEM[Math.floor(v / 15 ** 5)]);
/** The dealer needs a pair of fours or better to play. */
export const FOURS = pack(1, [4, 4, 0, 0, 0]);
/** What comes back once the player has called with twice the ante, both bets included. */
export function holdemBack(ante, player, dealer) {
  const win = ante * (1 + (ANTE[holdemName(player)] || 1));
  if (dealer < FOURS) return win + 2 * ante; // the ante is paid and the call comes back
  return player > dealer ? win + 4 * ante : player === dealer ? 3 * ante : 0;
}

/* The maths of the newer originals. No page code, so tests/odds.mjs can count every outcome. */
import { climb } from './engine.js';

// ---- Gems: five stones, each an even draw from seven colours ----
export const GEM_COLOURS = 7;
/** What each pattern returns for every 1 bet, best first. */
export const GEMS = {
  'Five of a kind': 70,
  'Four of a kind': 8,
  'Full house': 5,
  'Three of a kind': 3,
  'Two pair': 1.5,
  Pair: 0.16,
};
export function gemHand(stones) {
  const n = {};
  for (const s of stones) n[s] = (n[s] || 0) + 1;
  const [a, b] = Object.values(n).sort((x, y) => y - x);
  if (a === 5) return 'Five of a kind';
  if (a === 4) return 'Four of a kind';
  if (a === 3) return b === 2 ? 'Full house' : 'Three of a kind';
  if (a === 2) return b === 2 ? 'Two pair' : 'Pair';
  return null;
}

// ---- Cases: one prize from a list of [multiplier, how many tickets it has] ----
export const CASES = {
  low: [
    [0.5, 310],
    [0.8, 270],
    [1.2, 245],
    [1.5, 148],
    [3, 24],
    [10, 3],
  ],
  medium: [
    [0.2, 470],
    [0.6, 261],
    [1.4, 171],
    [3, 76],
    [8, 19],
    [40, 3],
  ],
  high: [
    [0.1, 6600],
    [0.5, 2000],
    [2, 1060],
    [6, 270],
    [25, 60],
    [300, 10],
  ],
};
export const tickets = risk => CASES[risk].reduce((a, [, n]) => a + n, 0);
/** Which prize a number from 0 up to 1 opens. */
export function openCase(risk, at) {
  let left = at * tickets(risk);
  return CASES[risk].findIndex(([, n]) => (left -= n) < 0);
}

// ---- Balloon: each pump holds with the same chance ----
export const BALLOON = {
  easy: { p: 0.97, pumps: 24 },
  medium: { p: 0.9, pumps: 20 },
  hard: { p: 0.8, pumps: 15 },
  expert: { p: 0.6, pumps: 10 },
};
export const balloonMult = (d, n) => climb(BALLOON[d].p, n);

// ---- Sic Bo: three dice. What each spot returns for every 1 bet ----
const TOTALS = { 4: 70, 5: 35, 6: 21, 7: 14, 8: 10, 9: 8.4, 10: 7.75 };
export const totalPays = t => TOTALS[t > 10 ? 21 - t : t];
export const SICBO_SPOTS = [
  'small',
  'big',
  'odd',
  'even',
  'any',
  ...[1, 2, 3, 4, 5, 6].flatMap(n => [`s${n}`, `d${n}`, `x${n}`]),
  ...Array.from({ length: 14 }, (_, i) => `t${i + 4}`),
];
export function sicboPays(spot, dice) {
  const sum = dice[0] + dice[1] + dice[2];
  const triple = dice[0] === dice[1] && dice[1] === dice[2];
  switch (spot) {
    case 'small':
      return !triple && sum <= 10 ? 2 : 0;
    case 'big':
      return !triple && sum >= 11 ? 2 : 0;
    case 'odd':
      return !triple && sum % 2 ? 2 : 0;
    case 'even':
      return !triple && sum % 2 === 0 ? 2 : 0;
    case 'any':
      return triple ? 35 : 0;
  }
  const n = +spot.slice(1);
  if (spot[0] === 't') return sum === n ? totalPays(n) : 0;
  const same = dice.filter(d => d === n).length;
  if (spot[0] === 's') return [0, 2, 3, 15][same]; // one, two or three of that number
  if (spot[0] === 'd') return same >= 2 ? 13 : 0;
  return same === 3 ? 210 : 0; // x: all three
}

// ---- Dragon Tiger: one card each, aces low, every card an even 1 in 52 draw ----
export const DT_SPOTS = ['dragon', 'tiger', 'tie', 'suited'];
export function dragonTiger(next) {
  const dragon = next();
  const tiger = next();
  const winner = dragon.r > tiger.r ? 'dragon' : tiger.r > dragon.r ? 'tiger' : 'tie';
  return { dragon, tiger, winner, suited: winner === 'tie' && dragon.s === tiger.s };
}
export function dragonTigerPays(spot, g) {
  if (spot === 'suited') return g.suited ? 50 : 0;
  if (spot === 'tie') return g.winner === 'tie' ? 12.5 : 0;
  if (g.winner === 'tie') return 0.5; // half comes back
  return spot === g.winner ? 2 : 0;
}

// ---- Blackjack side bets, settled on the first cards. What each returns for every 1 bet ----
export const PAIRS = { 'Perfect pair': 26, 'Coloured pair': 14, 'Mixed pair': 7 };
export const POKER3 = { 'Suited three': 101, 'Straight flush': 41, 'Three of a kind': 33, Straight: 11, Flush: 6 };
const red = c => c.s === 1 || c.s === 2;
export function pairOf([a, b]) {
  if (a.r !== b.r) return null;
  return a.s === b.s ? 'Perfect pair' : red(a) === red(b) ? 'Coloured pair' : 'Mixed pair';
}
/** The player's two cards with the one the dealer shows. */
export function poker3(cards) {
  const flush = cards.every(c => c.s === cards[0].s);
  const r = cards.map(c => c.r).sort((x, y) => x - y);
  if (r[0] === r[2]) return flush ? 'Suited three' : 'Three of a kind';
  const run = r[0] + 1 === r[1] && r[1] + 1 === r[2];
  const straight = run || (r[0] === 1 && r[1] === 12 && r[2] === 13);
  if (straight) return flush ? 'Straight flush' : 'Straight';
  return flush ? 'Flush' : null;
}

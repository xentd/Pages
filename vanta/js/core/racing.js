/* Night Race: the cars, the exact chance of everything you can bet on, and the prices. The cars are invented. No page code, so tests/odds.mjs can check every price. */

/** What a bet gives back over time, before prices are rounded down. */
export const RACE_RETURN = 0.96;
/** The most one bet can pay for every 1 staked. */
export const TOP_PRICE = 10000;
/** A price in hundredths, always rounded down so it never pays more than it should. */
export const priceOf = chance =>
  Math.min(TOP_PRICE, Math.max(1.01, Math.floor((RACE_RETURN / chance) * 100 + 1e-6) / 100));

const pickFrom = (chances, at) => {
  for (let i = 0; i < chances.length; i++) if ((at -= chances[i]) < 0) return i;
  return chances.length - 1;
};
/** [name, number, paint, trim, pace] */
export const CARS = [
  ['Comet', 7, '#e8203a', '#ffffff', 1.5],
  ['Riptide', 12, '#1d6cf0', '#ffffff', 1.36],
  ['Nova', 3, '#ffc61e', '#1a1d26', 1.22],
  ['Bandit', 44, '#23262f', '#ff7a1a', 1.1],
  ['Ghost', 9, '#eef1f6', '#1a1d26', 1.0],
  ['Mantis', 21, '#21c46a', '#1a1d26', 0.9],
  ['Blaze', 5, '#ff6a1a', '#ffffff', 0.8],
  ['Zephyr', 18, '#8a3df0', '#ffffff', 0.7],
].map(([name, no, paint, trim, pace]) => ({ name, no, paint, trim, pace }));
export const RACES = 24;
/** How strong each car is in a race. Its form goes up and down through the season. */
export const strengths = race => CARS.map((c, i) => c.pace * (0.55 + (((i + 1) * 37 + race * (17 + i * 6)) % 53) / 53));
/** The chance of finishing first, second… in exactly this order. */
function inOrder(w, list) {
  let left = w.reduce((a, b) => a + b, 0);
  return list.reduce((p, i) => {
    p *= w[i] / left;
    left -= w[i];
    return p;
  }, 1);
}
/** Bets: w3 wins, p3 finishes in the top three, f35 first and second in that order, v35 car 3 beats car 5. */
export const isRaceBet = b => /^[wp][0-7]$/.test(b) || (/^[fv][0-7][0-7]$/.test(b) && b[1] !== b[2]);
export function raceChance(race, bet) {
  const w = strengths(race);
  const [i, j] = [+bet[1], +bet[2]];
  if (bet[0] === 'w') return inOrder(w, [i]);
  if (bet[0] === 'f') return inOrder(w, [i, j]);
  if (bet[0] === 'v') return w[i] / (w[i] + w[j]);
  let p = inOrder(w, [i]);
  for (let a = 0; a < 8; a++) {
    if (a === i) continue;
    p += inOrder(w, [a, i]);
    for (let b = 0; b < 8; b++) if (b !== i && b !== a) p += inOrder(w, [a, b, i]);
  }
  return p;
}
export const racePrice = (race, bet) => priceOf(raceChance(race, bet));
export const raceWins = (bet, order) => {
  const [i, j] = [order.indexOf(+bet[1]), order.indexOf(+bet[2])];
  return { w: i === 0, p: i < 3, f: i === 0 && j === 1, v: i < j }[bet[0]];
};
/** Draws the finishing order, first to last. */
export function playRace(race, rnd) {
  const w = strengths(race);
  const left = CARS.map((_, i) => i);
  const order = [];
  while (left.length) {
    const all = left.reduce((a, i) => a + w[i], 0);
    const at = pickFrom(
      left.map(i => w[i] / all),
      rnd(),
    );
    order.push(...left.splice(at, 1));
  }
  return order;
}
/** The same for a race, trying every finishing order of the cars that have been backed. */
export function bestRace(ids, price) {
  const bets = ids.map(id => [id, price(id)]);
  const named = [...new Set(ids.flatMap(id => [...id.slice(1)].map(Number)))];
  const rest = CARS.map((_, i) => i).filter(i => !named.includes(i));
  let top = 0;
  const walk = (order, left) => {
    if (!left.length) {
      const full = [...order, ...rest];
      top = Math.max(
        top,
        bets.reduce((a, [id, p]) => a + (raceWins(id, full) ? p : 0), 0),
      );
      return;
    }
    left.forEach((c, i) => walk([...order, c], [...left.slice(0, i), ...left.slice(i + 1)]));
  };
  walk([], named);
  return top;
}

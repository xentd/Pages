/* The seven games that finish in one go, as pure functions. The site and the race server both use this file,
   so a race round is worked out by the server and the browser only shows it. */
import * as E from './engine.js';
const whole = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi,
  bad = m => {
    throw new TypeError(m);
  },
  TWO = x => Math.round(x * 100) / 100;
const SPOTS = {
  roulette: k =>
    /^([0-9]|[12][0-9]|3[0-6])$/.test(k) ||
    ['red', 'black', 'odd', 'even', 'low', 'high', 'd1', 'd2', 'd3', 'c1', 'c2', 'c3'].includes(k),
  baccarat: k => ['player', 'banker', 'tie'].includes(k),
};
const stakes = game => p => {
  const e = Object.entries(p?.bets || {});
  if (!e.length || e.length > 49) bad('bets');
  let sum = 0;
  for (const [k, v] of e) {
    if (!SPOTS[game](k) || !(typeof v === 'number' && v > 0 && v <= 1e7) || TWO(v) !== v) bad('bets');
    sum += v;
  }
  return { p: { bets: Object.fromEntries(e) }, stake: TWO(sum) };
};
/** Each game checks the player's choices, then pays out from a stream of random numbers. */
export const RACE = {
  dice: {
    check: p => (whole(p?.t, 2, 98) && typeof p.over === 'boolean' ? { p: { t: p.t, over: p.over } } : bad('target')),
    play: (p, bet, r) => {
      const v = E.dice.roll(r);
      return [E.dice.wins(v, p.t, p.over) ? bet * E.dice.mult(p.t, p.over) : 0, `Rolled ${v.toFixed(2)}`];
    },
  },
  limbo: {
    check: p =>
      typeof p?.t === 'number' && p.t >= 1.01 && p.t <= 1e6 && TWO(p.t) === p.t ? { p: { t: p.t } } : bad('target'),
    play: (p, bet, r) => {
      const v = E.curvePoint(r);
      return [v >= p.t ? bet * p.t : 0, `Reached ${v.toFixed(2)}×`];
    },
  },
  wheel: {
    check: p =>
      ['low', 'medium', 'high'].includes(p?.risk) && [10, 20, 30, 40, 50].includes(p.n)
        ? { p: { risk: p.risk, n: p.n } }
        : bad('wheel'),
    play: (p, bet, r) => {
      const v = E.wheelSlots(p.risk, p.n)[Math.floor(r() * p.n)];
      return [bet * v, `Landed on ${v}×`];
    },
  },
  plinko: {
    check: p =>
      ['low', 'medium', 'high'].includes(p?.risk) && whole(p.rows, 8, 16)
        ? { p: { risk: p.risk, rows: p.rows } }
        : bad('board'),
    play: (p, bet, r) => {
      let k = 0;
      for (let i = 0; i < p.rows; i++) k += r() < 0.5 ? 0 : 1;
      const v = E.PLINKO[p.risk][p.rows][k];
      return [bet * v, `Landed on ${v}×`];
    },
  },
  keno: {
    check: p =>
      ['steady', 'bold'].includes(p?.mode) &&
      Array.isArray(p.picks) &&
      whole(p.picks.length, 1, 10) &&
      p.picks.every(n => whole(n, 0, 39)) &&
      new Set(p.picks).size === p.picks.length
        ? { p: { mode: p.mode, picks: [...p.picks] } }
        : bad('picks'),
    play: (p, bet, r) => {
      const s = new Set(p.picks),
        hit = E.sample(r, 40, 10).filter(n => s.has(n)).length;
      return [bet * E.KENO[p.mode][p.picks.length][hit], `${hit} of ${p.picks.length} hit`];
    },
  },
  roulette: {
    check: stakes('roulette'),
    play: (p, _, r) => {
      const n = Math.floor(r() * 37);
      return [Object.entries(p.bets).reduce((a, [k, v]) => a + v * E.roulettePays(k, n), 0), `Landed on ${n}`];
    },
  },
  baccarat: {
    check: stakes('baccarat'),
    play: (p, _, r) => {
      const g = E.baccarat(() => E.card(r));
      return [
        Object.entries(p.bets).reduce((a, [k, v]) => a + v * E.baccaratPays(k, g.winner), 0),
        `${g.winner}, ${g.P} to ${g.B}`,
      ];
    },
  },
};
/** Checks a request and returns { p, stake }. Throws TypeError when anything is off. */
export function check(game, params, bet) {
  if (!Object.hasOwn(RACE, game)) bad('game');
  const c = RACE[game].check(params),
    stake = c.stake ?? bet;
  if (!(typeof stake === 'number' && stake >= 1 && stake <= 1e7) || TWO(stake) !== stake) bad('bet');
  return { p: c.p, stake };
}
export function settle(game, p, stake, seed, client, nonce) {
  const [pay, note] = RACE[game].play(p, stake, E.stream(seed, client, nonce));
  return { pay: TWO(pay), note };
}

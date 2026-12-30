/* The rules of every game, with no page code and no clock of their own.

   A round is fixed by (server seed, client seed, round number, choices, stake, moves). Replaying those always gives the
   same cards, tiles and payout, so the server, the browser and the fairness checker all run this one file.
   Money is whole cents. Payouts are always rounded down, so tiny bets can't be rounded into a profit. */
import * as E from './engine.js';
import * as M from './more.js';
import * as P from './poker.js';
import * as V from './racing.js';
import { Round as BlackjackRound } from './blackjack.js';
import { SLOTS, spin } from './slots.js';

export const MAX_STAKE = 1e8; // $1,000,000 in cents
export const MAX_MULTIPLIER = 1e6;
const SCALE = 10000;

export class RuleError extends Error {}
const refuse = text => {
  throw new RuleError(text);
};
const whole = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
const twoPlaces = v => typeof v === 'number' && Math.abs(v * 100 - Math.round(v * 100)) < 1e-6;
const oneOf = (v, list, what) => (list.includes(v) ? v : refuse(`Choose a valid ${what}`));
const x = v => v.toFixed(2) + '×';

/** Exact payout in cents. The multiplier keeps four decimals, and the sum is done in whole numbers. */
export const payout = (stake, multiplier) =>
  Number((BigInt(stake) * BigInt(Math.floor(multiplier * SCALE + 1e-6))) / BigInt(SCALE));

/** A game that is over as soon as it starts. */
const instant = play => (params, stake, rnd) => {
  const { pay, note, out } = play(params, stake, rnd);
  return {
    over: true,
    pay,
    note,
    staked: stake,
    view: () => out,
    moves: () => [],
    cost: () => 0,
    move: () => refuse('This round is over'),
  };
};

/** A game played one move at a time. `make` returns { act(move), view(over), options() }. */
const stepped = make => (params, stake, rnd) => {
  const round = {
    over: false,
    pay: 0,
    note: '',
    staked: stake,
    end(pay, note) {
      Object.assign(round, { over: true, pay, note });
    },
  };
  const g = make(params, stake, rnd, round);
  round.view = () => g.view(round.over);
  round.moves = () => (round.over ? [] : g.moves());
  round.cost = move => g.cost?.(move) ?? 0;
  round.move = move => {
    if (round.over) refuse('This round is over');
    round.staked += round.cost(move);
    g.act(move);
  };
  return round;
};

/** Mines, Tower, Heist and Coinflip all climb a ladder of payouts and can cash out on any rung. */
const cashOut = (round, stake, steps, multiplier, note) => {
  if (!steps) refuse('Make a move before you cash out');
  round.end(payout(stake, multiplier), note);
};
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

// ---- betting layouts ----
const ROULETTE = /^(\d|[12]\d|3[0-6]|red|black|odd|even|low|high|[dc][1-3])$/;
const layout = (allowed, most) => params => {
  const spots = Object.entries(params?.bets || {});
  if (!spots.length || spots.length > most) refuse('Place at least one chip');
  let stake = 0;
  for (const [spot, amount] of spots) {
    if (!allowed(spot) || !whole(amount, 1, MAX_STAKE)) refuse('That chip isn’t on the table');
    stake += amount;
  }
  return { params: { bets: Object.fromEntries(spots) }, stake };
};

/** A betting slip on one matchday or race. */
const slip = (key, most, valid) => p => {
  if (!whole(p?.[key], 1, most)) refuse('That event isn’t open');
  const { params, stake } = layout(valid, 20)(p);
  return { params: { [key]: p[key], ...params }, stake };
};
/** Pays every winning bet on a slip at its own price. */
const settle = (bets, price, wins) => {
  const won = Object.keys(bets).filter(wins);
  return { won, pay: won.reduce((a, b) => a + payout(bets[b], price(b)), 0) };
};
const tally = (won, bets) => {
  const n = Object.keys(bets).length;
  return n === 1 ? (won.length ? 'bet won' : 'bet lost') : `${won.length} of ${n} bets won`;
};

const FREE = { abyss: 'drops', rush: '' };
const slot = id => ({
  check: p => (p?.buy === true ? (SLOTS[id].buy ? { buy: true } : refuse('This slot has no feature to buy')) : {}),
  sized: (p, stake) => p.buy && stake % SLOTS[id].buy && refuse(`The feature costs exactly ${SLOTS[id].buy} bets`),
  begin: instant((p, stake, rnd) => {
    // buying the feature costs a set number of bets, and everything it pays is counted in those bets
    const price = p.buy ? SLOTS[id].buy : 1;
    const { total, ...out } = spin(id, rnd, p.buy);
    const free = out.screens.length > 1 && out.screens[0].respin == null ? out.screens.length - 1 : 0;
    const extra = out.hold ? ' with the hold' : free ? ` with ${free} free ${FREE[id] || 'spins'}` : '';
    return {
      pay: payout(stake / price, total),
      note: `${p.buy ? 'Bought the feature. ' : ''}${total ? `Paid ${x(total / price)}` : 'No win'}${extra}`,
      out,
    };
  }),
});

export const CRASH_SPEED = 0.15; // the rocket grows by e^(0.15t)
const crashTime = (multiplier, pace) => Math.ceil((Math.log(multiplier) / CRASH_SPEED / pace) * 1000);
export const crashAt = (ms, pace) =>
  Math.floor(Math.min(MAX_MULTIPLIER, Math.exp((CRASH_SPEED * pace * ms) / 1000)) * 100 + 1e-9) / 100;

export const RULES = {
  ...Object.fromEntries(Object.keys(SLOTS).map(id => [id, slot(id)])),
  dice: {
    check: p =>
      whole(p?.t, 2, 98) && typeof p.over === 'boolean'
        ? { t: p.t, over: p.over }
        : refuse('Pick a target from 2 to 98'),
    begin: instant((p, stake, rnd) => {
      const roll = E.dice.roll(rnd);
      const won = E.dice.wins(roll, p.t, p.over);
      return {
        pay: won ? payout(stake, E.dice.mult(p.t, p.over)) : 0,
        note: `Rolled ${roll.toFixed(2)}, needed ${p.over ? 'over' : 'under'} ${p.t}`,
        out: { roll, won },
      };
    }),
  },
  limbo: {
    check: p =>
      twoPlaces(p?.t) && p.t >= 1.01 && p.t <= MAX_MULTIPLIER
        ? { t: p.t }
        : refuse('Pick a target from 1.01× to 1,000,000×'),
    begin: instant((p, stake, rnd) => {
      const point = E.curvePoint(rnd);
      return {
        pay: point >= p.t ? payout(stake, p.t) : 0,
        note: `Reached ${x(point)}, target ${x(p.t)}`,
        out: { point, won: point >= p.t },
      };
    }),
  },
  wheel: {
    check: p => ({
      risk: oneOf(p?.risk, ['low', 'medium', 'high'], 'risk'),
      n: oneOf(p?.n, [10, 20, 30, 40, 50], 'wheel'),
    }),
    begin: instant((p, stake, rnd) => {
      const slot = Math.floor(rnd() * p.n);
      const v = E.wheelSlots(p.risk, p.n)[slot];
      return { pay: payout(stake, v), note: `Landed on ${v}× (${p.risk} risk, ${p.n} slots)`, out: { slot, v } };
    }),
  },
  plinko: {
    check: p => ({
      risk: oneOf(p?.risk, ['low', 'medium', 'high'], 'risk'),
      rows: whole(p?.rows, 8, 16) ? p.rows : refuse('Pick 8 to 16 rows'),
    }),
    begin: instant((p, stake, rnd) => {
      const path = Array.from({ length: p.rows }, () => (rnd() < 0.5 ? 0 : 1));
      const slot = path.reduce((a, b) => a + b, 0);
      const v = E.PLINKO[p.risk][p.rows][slot];
      return {
        pay: payout(stake, v),
        note: `Landed on ${v}× (${p.risk} risk, ${p.rows} rows)`,
        out: { path, slot, v },
      };
    }),
  },
  keno: {
    check: p => {
      const picks = p?.picks;
      if (
        !Array.isArray(picks) ||
        !whole(picks.length, 1, 10) ||
        !picks.every(n => whole(n, 0, 39)) ||
        new Set(picks).size !== picks.length
      )
        refuse('Pick 1 to 10 different numbers');
      return { mode: oneOf(p.mode, ['steady', 'bold'], 'mode'), picks: [...picks] };
    },
    begin: instant((p, stake, rnd) => {
      const drawn = E.sample(rnd, 40, 10);
      const hits = drawn.filter(n => p.picks.includes(n)).length;
      const v = E.KENO[p.mode][p.picks.length][hits];
      return { pay: payout(stake, v), note: `${hits} of ${p.picks.length} hit (${p.mode})`, out: { drawn, hits, v } };
    }),
  },
  roulette: {
    layout: layout(spot => ROULETTE.test(spot), 49),
    begin: instant((p, stake, rnd) => {
      const n = Math.floor(rnd() * 37);
      const pay = Object.entries(p.bets).reduce((a, [spot, v]) => a + v * E.roulettePays(spot, n), 0);
      return { pay, note: `Landed on ${n} ${n === 0 ? 'green' : E.REDS.has(n) ? 'red' : 'black'}`, out: { n } };
    }),
  },
  baccarat: {
    layout: layout(spot => ['player', 'banker', 'tie'].includes(spot), 3),
    begin: instant((p, stake, rnd) => {
      const g = E.baccarat(() => E.card(rnd));
      const pay = Object.entries(p.bets).reduce((a, [spot, v]) => a + payout(v, E.baccaratPays(spot, g.winner)), 0);
      return {
        pay,
        note: `${{ tie: 'Tie', player: 'Player won', banker: 'Banker won' }[g.winner]}, ${g.P} to ${g.B}`,
        out: g,
      };
    }),
  },

  gems: {
    check: () => ({}),
    begin: instant((p, stake, rnd) => {
      const stones = Array.from({ length: 5 }, () => Math.floor(rnd() * M.GEM_COLOURS));
      const hand = M.gemHand(stones);
      return { pay: payout(stake, M.GEMS[hand] || 0), note: hand || 'All different', out: { stones, hand } };
    }),
  },
  cases: {
    check: p => ({ risk: oneOf(p?.risk, Object.keys(M.CASES), 'risk') }),
    begin: instant((p, stake, rnd) => {
      const prize = M.openCase(p.risk, rnd());
      const v = M.CASES[p.risk][prize][0];
      return { pay: payout(stake, v), note: `Opened ${v}× (${p.risk} risk)`, out: { prize, v } };
    }),
  },
  sicbo: {
    layout: layout(spot => M.SICBO_SPOTS.includes(spot), M.SICBO_SPOTS.length),
    begin: instant((p, stake, rnd) => {
      const dice = [0, 0, 0].map(() => 1 + Math.floor(rnd() * 6));
      const pay = Object.entries(p.bets).reduce((a, [spot, v]) => a + payout(v, M.sicboPays(spot, dice)), 0);
      const total = dice[0] + dice[1] + dice[2];
      return { pay, note: `Rolled ${dice.join(', ')}, a total of ${total}`, out: { dice, total } };
    }),
  },
  dragontiger: {
    layout: layout(spot => M.DT_SPOTS.includes(spot), M.DT_SPOTS.length),
    begin: instant((p, stake, rnd) => {
      const g = M.dragonTiger(() => E.card(rnd));
      const pay = Object.entries(p.bets).reduce((a, [spot, v]) => a + payout(v, M.dragonTigerPays(spot, g)), 0);
      const name = c => E.RANKS[c.r];
      const won = { dragon: 'Dragon won', tiger: 'Tiger won', tie: g.suited ? 'Suited tie' : 'Tie' }[g.winner];
      return { pay, note: `${won}, ${name(g.dragon)} against ${name(g.tiger)}`, out: g };
    }),
  },
  balloon: {
    check: p => ({ d: oneOf(p?.d, Object.keys(M.BALLOON), 'level') }),
    begin: stepped((p, stake, rnd, round) => {
      const { p: chance, pumps } = M.BALLOON[p.d];
      let safe = pumps;
      for (let i = 0; i < pumps; i++)
        if (rnd() >= chance) {
          safe = i;
          break;
        }
      let at = 0;
      const won = () =>
        cashOut(round, stake, at, M.balloonMult(p.d, at), `Banked after ${plural(at, 'pump')} (${p.d})`);
      return {
        moves: () => (at ? ['pump', 'cash'] : ['pump']),
        act(m) {
          if (m?.a === 'cash') return won();
          if (m?.a !== 'pump') refuse('Pump or cash out');
          if (at >= safe) return round.end(0, `Popped on pump ${at + 1} (${p.d})`);
          if (++at === pumps) won();
        },
        view: over => ({ at, ...(over && { safe }) }),
      };
    }),
  },

  mines: {
    check: p => (whole(p?.mines, 1, 24) ? { mines: p.mines } : refuse('Hide 1 to 24 mines')),
    begin: stepped((p, stake, rnd, round) => {
      const bombs = E.sample(rnd, 25, p.mines);
      const got = [];
      let hit = null;
      const mult = () => E.minesMult(p.mines, got.length);
      const won = () =>
        cashOut(round, stake, got.length, mult(), `${plural(got.length, 'gem')} with ${plural(p.mines, 'mine')}`);
      return {
        moves: () => (got.length ? ['pick', 'cash'] : ['pick']),
        act(m) {
          if (m?.a === 'cash') return won();
          if (m?.a !== 'pick' || !whole(m.i, 0, 24) || got.includes(m.i)) refuse('That tile isn’t available');
          if (bombs.includes(m.i)) {
            hit = m.i;
            return round.end(0, `Hit a mine after ${plural(got.length, 'gem')}`);
          }
          got.push(m.i);
          if (got.length === 25 - p.mines) won();
        },
        view: over => ({ got: [...got], ...(over && { bombs, hit }) }),
      };
    }),
  },
  tower: {
    check: p => ({ d: oneOf(p?.d, Object.keys(E.TOWER), 'level') }),
    begin: stepped((p, stake, rnd, round) => {
      const { tiles, bombs } = E.TOWER[p.d];
      const plan = Array.from({ length: E.FLOORS }, () => E.sample(rnd, tiles, bombs));
      const picks = [];
      let hit = false;
      const won = () =>
        cashOut(
          round,
          stake,
          picks.length,
          E.climb(E.towerChance(p.d), picks.length),
          `Climbed ${plural(picks.length, 'floor')} (${p.d})`,
        );
      return {
        moves: () => (picks.length ? ['pick', 'cash'] : ['pick']),
        act(m) {
          if (m?.a === 'cash') return won();
          if (m?.a !== 'pick' || !whole(m.i, 0, tiles - 1)) refuse('That tile isn’t available');
          if (plan[picks.length].includes(m.i)) {
            hit = m.i;
            return round.end(0, `Hit a mine on floor ${picks.length + 1} (${p.d})`);
          }
          picks.push(m.i);
          if (picks.length === E.FLOORS) won();
        },
        view: over => ({ picks: [...picks], ...(over && { plan, hit }) }),
      };
    }),
  },
  heist: {
    check: p => ({ d: oneOf(p?.d, Object.keys(E.HEIST), 'level') }),
    begin: stepped((p, stake, rnd, round) => {
      const { p: chance, gates } = E.HEIST[p.d];
      let safe = gates;
      for (let i = 0; i < gates; i++)
        if (rnd() >= chance) {
          safe = i;
          break;
        }
      let at = 0;
      const won = () => cashOut(round, stake, at, E.climb(chance, at), `Got past ${plural(at, 'gate')} (${p.d})`);
      return {
        moves: () => (at ? ['run', 'cash'] : ['run']),
        act(m) {
          if (m?.a === 'cash') return won();
          if (m?.a !== 'run') refuse('Run or cash out');
          if (at >= safe) return round.end(0, `Caught at gate ${at + 1} (${p.d})`);
          if (++at === gates) won();
        },
        view: over => ({ at, ...(over && { safe }) }),
      };
    }),
  },
  coinflip: {
    check: () => ({}),
    begin: stepped((p, stake, rnd, round) => {
      const flips = [];
      let right = 0;
      const won = () => cashOut(round, stake, right, E.climb(0.5, right), `${right} right in a row`);
      return {
        moves: () => (right ? ['heads', 'tails', 'cash'] : ['heads', 'tails']),
        act(m) {
          if (m?.a === 'cash') return won();
          if (m?.a !== 'heads' && m?.a !== 'tails') refuse('Call Vanta or Crown');
          const side = rnd() < 0.5 ? 'heads' : 'tails';
          flips.push(side);
          if (side !== m.a) return round.end(0, `Wrong on flip ${right + 1}`);
          if (++right === E.FLIPS) won();
        },
        view: () => ({ flips: [...flips], right }),
      };
    }),
  },
  hilo: {
    check: () => ({}),
    begin: stepped((p, stake, rnd, round) => {
      const cards = [E.card(rnd)];
      let mult = 1;
      const right = () => cards.length - 1;
      const options = () => E.hilo.options(cards.at(-1).r);
      const won = () => cashOut(round, stake, right(), Math.min(MAX_MULTIPLIER, mult), `${right()} right in a row`);
      return {
        moves: () => [...options().map(o => o.key), ...(right() ? ['cash'] : [])],
        act(m) {
          if (m?.a === 'cash') return won();
          const pick = options().find(o => o.key === m?.a) || refuse('Pick higher or lower');
          const from = cards.at(-1).r;
          cards.push(E.card(rnd));
          if (!E.hilo.wins(from, cards.at(-1).r, pick.key)) return round.end(0, `Wrong on guess ${right()}`);
          mult *= E.hilo.step(pick.n);
          if (mult >= MAX_MULTIPLIER) won();
        },
        view: () => ({ cards: cards.map(c => ({ ...c })), mult }),
      };
    }),
  },
  poker: {
    check: () => ({}),
    begin: stepped((p, stake, rnd, round) => {
      const deck = E.sample(rnd, 52, 10).map(E.deckCard);
      const hand = deck.slice(0, 5);
      let hand2 = null;
      return {
        moves: () => ['draw'],
        act(m) {
          const hold = m?.hold;
          if (
            m?.a !== 'draw' ||
            !Array.isArray(hold) ||
            hold.length > 5 ||
            !hold.every(i => whole(i, 0, 4)) ||
            new Set(hold).size !== hold.length
          )
            refuse('Choose which cards to hold');
          let next = 5;
          hand2 = hand.map((c, i) => (hold.includes(i) ? c : deck[next++]));
          const best = E.pokerHand(hand2);
          round.end(payout(stake, E.POKER[best] || 0), best || 'No pair of jacks or better');
        },
        view: () => ({ hand, ...(hand2 && { hand2, best: E.pokerHand(hand2) }) }),
      };
    }),
  },
  three: {
    /** `stake` is the ante and the Pair Plus bet together. `plus` is the part of it on Pair Plus. */
    check: p => {
      const plus = p?.plus == null || whole(p.plus, 0, MAX_STAKE) ? p?.plus || 0 : refuse('Enter a Pair Plus bet');
      return plus ? { plus } : {};
    },
    extras: p => p.plus || 0,
    begin: stepped((p, stake, rnd, round) => {
      const deck = E.sample(rnd, 52, 6).map(E.deckCard);
      const [hand, dealer] = [deck.slice(0, 3), deck.slice(3)];
      const [mine, theirs] = [P.three(hand), P.three(dealer)];
      const plus = p.plus || 0;
      const ante = stake - plus;
      const plusBack = plus && P.PLUS[P.threeName(mine)] ? plus * (1 + P.PLUS[P.threeName(mine)]) : 0;
      return {
        moves: () => ['play', 'fold'],
        cost: m => (m?.a === 'play' ? ante : 0),
        act(m) {
          if (m?.a !== 'play' && m?.a !== 'fold') refuse('Play or fold');
          const name = P.spoken(P.threeName(mine), hand);
          if (m.a === 'fold') return round.end(plusBack, `Folded ${name.toLowerCase()}`);
          const back = P.threeBack(ante, mine, theirs);
          const how =
            theirs < P.QUEEN ? 'dealer didn’t play' : mine > theirs ? 'won' : mine === theirs ? 'tied' : 'lost';
          round.end(back + plusBack, `${name}, ${how}`);
        },
        view: over => ({
          ante,
          hand,
          name: P.spoken(P.threeName(mine), hand),
          ...(plus && { plus, plusBack }),
          ...(over && { dealer, dealerName: P.spoken(P.threeName(theirs), dealer), plays: theirs >= P.QUEEN }),
        }),
      };
    }),
  },
  holdem: {
    check: () => ({}),
    begin: stepped((p, ante, rnd, round) => {
      const deck = E.sample(rnd, 52, 9).map(E.deckCard);
      const [hand, dealer, board] = [deck.slice(0, 2), deck.slice(2, 4), deck.slice(4)];
      return {
        moves: () => ['call', 'fold'],
        cost: m => (m?.a === 'call' ? 2 * ante : 0),
        act(m) {
          if (m?.a !== 'call' && m?.a !== 'fold') refuse('Call or fold');
          if (m.a === 'fold') return round.end(0, 'Folded');
          const [mine, theirs] = [P.best([...hand, ...board]), P.best([...dealer, ...board])];
          const how =
            theirs < P.FOURS ? 'dealer didn’t play' : mine > theirs ? 'won' : mine === theirs ? 'tied' : 'lost';
          round.end(P.holdemBack(ante, mine, theirs), `${P.spoken(P.holdemName(mine), [...hand, ...board])}, ${how}`);
        },
        view: over => {
          const shown = over ? board : board.slice(0, 3);
          const theirs = P.best([...dealer, ...board]);
          return {
            ante,
            hand,
            board: shown,
            name: P.spoken(P.holdemName(P.best([...hand, ...shown])), [...hand, ...shown]),
            ...(over && {
              dealer,
              dealerName: P.spoken(P.holdemName(theirs), [...dealer, ...board]),
              plays: theirs >= P.FOURS,
            }),
          };
        },
      };
    }),
  },
  blackjack: {
    /** `stake` is the whole of what's bet. `pairs` and `poker3` are the parts of it on the side bets. */
    check: p => {
      const side = k => (p?.[k] == null || whole(p[k], 0, MAX_STAKE) ? p?.[k] || 0 : refuse('Enter a side bet'));
      const [pairs, poker3] = [side('pairs'), side('poker3')];
      return { ...(pairs && { pairs }), ...(poker3 && { poker3 }) };
    },
    extras: p => (p.pairs || 0) + (p.poker3 || 0),
    begin: stepped((p, stake, rnd, round) => {
      const g = new BlackjackRound(rnd, stake - (p.pairs || 0) - (p.poker3 || 0));
      // the side bets are settled on the first cards, and paid with the rest of the round
      const first = [...g.hands[0].cards];
      const sides = [
        ['pairs', M.PAIRS, M.pairOf(first)],
        ['poker3', M.POKER3, M.poker3([...first, g.dealer[0]])],
      ]
        .filter(([k]) => p[k])
        .map(([k, table, hit]) => ({ k, bet: p[k], hit, back: payout(p[k], table[hit] || 0) }));
      const sideBack = sides.reduce((a, s) => a + s.back, 0);
      let events = [];
      const settle = () => {
        if (g.phase !== 'over') return;
        const you = g.hands.map(h => (g.natural(h) ? 'Blackjack' : E.bjValue(h.cards).total)).join(' and ');
        const dealer = g.dealerNatural ? 'blackjack' : E.bjValue(g.dealer).total;
        const extra = sides.map(s => (s.hit ? `, ${s.hit.toLowerCase()}` : '')).join('');
        round.end(g.back + sideBack, `${you} against ${dealer}${g.insured ? ', insured' : ''}${extra}`);
      };
      settle();
      return {
        moves: () => ['insure', 'decline', 'hit', 'stand', 'double', 'split'].filter(m => g.can(m)),
        cost: m => (g.can(m?.a) ? g.cost(m.a) : 0),
        act(m) {
          if (!g.can(m?.a)) refuse('You can’t do that now');
          events = g.move(m.a);
          settle();
        },
        view: over => ({
          unit: g.unit,
          phase: g.phase,
          turn: g.turn,
          insured: g.insured,
          insuranceBack: g.insuranceBack || 0,
          hands: g.hands.map(h => ({ ...h, cards: [...h.cards] })),
          dealer: over ? [...g.dealer] : [g.dealer[0]],
          ...(sides.length && { sides }),
          events,
        }),
      };
    }),
  },

  race: {
    layout: slip('race', V.RACES, V.isRaceBet),
    begin: instant((p, stake, rnd) => {
      const order = V.playRace(p.race, rnd);
      const { won, pay } = settle(
        p.bets,
        b => V.racePrice(p.race, b),
        b => V.raceWins(b, order),
      );
      return { pay, note: `${V.CARS[order[0]].name} won, ${tally(won, p.bets)}`, out: { order, won } };
    }),
  },

  /** Crash is the one game with a clock. Whoever runs the round supplies the time, and it is saved with the move. */
  crash: {
    timed: true,
    check: p => {
      const auto = p?.auto ?? null;
      if (auto !== null && !(twoPlaces(auto) && auto >= 1.01 && auto <= MAX_MULTIPLIER))
        refuse('Auto cash out starts at 1.01×');
      return { auto, pace: oneOf(p?.pace ?? 1, [1, 2.5], 'speed') };
    },
    begin: stepped((p, stake, rnd, round) => {
      const point = E.curvePoint(rnd);
      const auto = p.auto && p.auto <= point ? p.auto : null;
      const ends = auto ? crashTime(auto, p.pace) : crashTime(point, p.pace);
      let got = 0;
      const crash = () => {
        got = auto || 0;
        round.end(
          payout(stake, got),
          got ? `Cashed out at ${x(got)}, crashed at ${x(point)}` : `Crashed at ${x(point)}`,
        );
      };
      round.endsAt = ends;
      if (ends <= 0) crash();
      return {
        moves: () => ['cash'],
        act(m) {
          if (!whole(m?.at, 0, 1e9)) refuse('Missing time');
          if (m.at >= ends) return crash();
          if (m.a !== 'cash') refuse('Still climbing');
          got = Math.min(point, crashAt(m.at, p.pace));
          round.end(payout(stake, got), `Cashed out at ${x(got)}, crashed at ${x(point)}`);
        },
        view: over => (over ? { point, got } : {}),
      };
    }),
  },
};

/** Checks a player's choices and stake. Returns clean values, with `main` as the part of the stake a table's
    minimum applies to, or throws a RuleError with a message for the player. */
export function check(game, params, stake) {
  if (!Object.hasOwn(RULES, game)) refuse('Unknown game');
  const rule = RULES[game];
  const clean = rule.layout ? rule.layout(params) : { params: rule.check(params), stake };
  if (!whole(clean.stake, 1, MAX_STAKE)) refuse('Enter a bet above 0');
  rule.sized?.(clean.params, clean.stake);
  const main = clean.stake - (rule.extras?.(clean.params) || 0);
  if (main <= 0) refuse('Side bets need a main bet');
  return { ...clean, main };
}

/** Rebuilds a round from its seeds and every move made so far. */
export function replay({ game, params, stake, server, client, nonce, moves = [] }) {
  const round = RULES[game].begin(params, stake, E.stream(server, client, nonce));
  for (const m of moves) round.move(m);
  return round;
}

/** What the player is allowed to know about a round right now. */
export const publicView = round => ({
  over: round.over,
  staked: round.staked,
  view: round.view(),
  can: round.moves(),
  ...(round.over && { pay: round.pay, note: round.note }),
});

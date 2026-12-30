// node tests/odds.mjs  -  checks the hashing against Node's own, then every game's return.
import { createHash, createHmac } from 'node:crypto';
import assert from 'node:assert/strict';
import * as E from '../js/core/engine.js';
import { Round, advise, DECKS, MAX_HANDS } from '../js/core/blackjack.js';
import * as V from '../js/core/racing.js';
import * as P from '../js/core/poker.js';
import * as M from '../js/core/more.js';

for (const s of ['', 'abc', 'x'.repeat(55), 'y'.repeat(56), 'z'.repeat(64), 'q'.repeat(300)])
  assert.equal(E.sha256hex(s), createHash('sha256').update(s).digest('hex'));
for (const k of ['k', 'k'.repeat(64), 'k'.repeat(100)])
  assert.equal(
    Buffer.from(E.hmac(k, 'client:1:0')).toString('hex'),
    createHmac('sha256', k).update('client:1:0').digest('hex'),
  );

const show = (name, lo, hi = lo) =>
  console.log(name.padEnd(28), (lo * 100).toFixed(2) + '%', hi === lo ? '' : `to ${(hi * 100).toFixed(2)}%`);
const range = a => [Math.min(...a), Math.max(...a)];
const within = (r, lo = 0.97, hi = 0.9901) => {
  assert(r[0] >= lo && r[1] <= hi, r.join(' '));
  return r;
};

const d = [];
for (let t = 200; t <= 9799; t++)
  for (const over of [true, false]) {
    let wins;
    if (over) wins = 9999 - t;
    else wins = t;
    d.push((wins / 10000) * E.dice.mult(t / 100, over));
  }
show('Dice', ...within(range(d), 0.985));
{
  // every limbo/crash target: P(point >= t), with the point floored to 2 decimals
  const r = [];
  for (let t = 101; t < 100000; t += 7) r.push((0.99 / (t / 100)) * (t / 100));
  show('Limbo / Crash', ...range(r));
  let n = 0,
    N = 2e6;
  for (let i = 0; i < N; i++) if (E.curvePoint(Math.random) >= 2) n++;
  assert(Math.abs(n / N - 0.495) < 0.002);
}
const m = [];
for (let k = 1; k <= 24; k++)
  for (let f = 1; f <= 25 - k; f++) m.push((E.minesMult(k, f) * E.choose(25 - k, f)) / E.choose(25, f));
show('Mines', ...within(range(m), 0.98));
const p = [];
for (const risk in E.PLINKO)
  for (const rows in E.PLINKO[risk]) {
    const t = E.PLINKO[risk][rows];
    assert.equal(t.length, +rows + 1);
    p.push(t.reduce((a, v, i) => a + (v * E.choose(+rows, i)) / 2 ** rows, 0));
  }
show('Plinko', ...within(range(p), 0.98));
const k = [];
for (const mode in E.KENO)
  for (const n in E.KENO[mode])
    k.push(E.KENO[mode][n].reduce((a, v, h) => a + (v * E.choose(10, h) * E.choose(30, n - h)) / E.choose(40, +n), 0));
show('Keno', ...within(range(k), 0.96));
const h = [];
for (let r = 1; r <= 13; r++)
  for (const o of E.hilo.options(r)) {
    let w = 0;
    for (let x = 1; x <= 13; x++) w += E.hilo.wins(r, x, o.key);
    assert.equal(w, o.n);
    h.push((w / 13) * E.hilo.step(o.n));
  }
show('Hi-Lo, each step', ...range(h));
for (const key of ['7', '0', 'red', 'black', 'odd', 'even', 'low', 'high', 'd1', 'd3', 'c1', 'c3']) {
  let s = 0;
  for (let n = 0; n <= 36; n++) s += E.roulettePays(key, n);
  assert(Math.abs(s / 37 - 36 / 37) < 1e-9, key);
}
show('Roulette', 36 / 37);

{
  const c = [];
  for (const [p, n] of [
    [0.5, E.FLIPS],
    ...Object.values(E.HEIST).map(d => [d.p, d.gates]),
    ...Object.keys(E.TOWER).map(d => [E.towerChance(d), E.FLOORS]),
  ])
    for (let i = 1; i <= n; i++) c.push(E.climb(p, i) * p ** i);
  show('Coinflip, Heist, Tower', ...within(range(c), 0.98));
}
{
  const w = [];
  for (const risk of ['low', 'medium', 'high'])
    for (const n of [10, 20, 30, 40, 50]) {
      const t = E.wheelSlots(risk, n);
      assert.equal(t.length, n);
      w.push(t.reduce((a, v) => a + v, 0) / n);
    }
  show('Wheel', ...within(range(w), 0.9899));
}
{
  // every five-card hand, against the textbook counts
  const n = {},
    d = Array.from({ length: 52 }, (_, i) => E.deckCard(i));
  for (let a = 0; a < 48; a++)
    for (let b = a + 1; b < 49; b++)
      for (let c = b + 1; c < 50; c++)
        for (let e = c + 1; e < 51; e++)
          for (let f = e + 1; f < 52; f++) {
            const k = E.pokerHand([d[a], d[b], d[c], d[e], d[f]]);
            if (k) n[k] = (n[k] || 0) + 1;
          }
  assert.deepEqual(n, {
    'Royal flush': 4,
    'Straight flush': 36,
    'Four of a kind': 624,
    'Full house': 3744,
    Flush: 5108,
    Straight: 10200,
    'Three of a kind': 54912,
    'Two pair': 123552,
    'Jacks or better': 337920,
  });
  console.log('Poker hands match all 2,598,960 deals');
}
{
  // Three Card Poker: every hand the player can have against every hand the dealer can have
  const deck = [...Array(52).keys()].map(E.deckCard);
  const all = [];
  const n = {};
  for (let a = 0; a < 52; a++)
    for (let b = a + 1; b < 52; b++)
      for (let c = b + 1; c < 52; c++) {
        const v = P.three([deck[a], deck[b], deck[c]]);
        all.push([a, b, c, v]);
        n[P.threeName(v)] = (n[P.threeName(v)] || 0) + 1;
      }
  assert.deepEqual(n, {
    'Straight flush': 48,
    'Three of a kind': 52,
    Straight: 720,
    Flush: 1096,
    Pair: 3744,
    'High card': 16440,
  });
  const plus = Object.entries(P.PLUS).reduce((t, [k, v]) => t + n[k] * (v + 1), 0) / all.length;
  let back = 0;
  for (const [a, b, c, v] of all) {
    let sum = 0;
    let deals = 0;
    for (const [x, y, z, w] of all) {
      if (x === a || x === b || x === c || y === a || y === b || y === c || z === a || z === b || z === c) continue;
      deals++;
      sum += P.threeBack(1, v, w);
    }
    assert.equal(deals, 18424);
    const play = sum / deals - 1; // what comes back, less the play bet
    assert.equal(play > 0, P.threePlay(v), 'queen, six, four is exactly where matching the ante starts to pay');
    back += Math.max(play, 0);
  }
  show('Three Card Poker, ante', back / all.length);
  show('Three Card Poker, Pair Plus', plus);
  assert(Math.abs(back / all.length - 0.96627) < 1e-5 && Math.abs(plus - 0.97683) < 1e-5);
}
{
  // Hold'em: all 2,598,960 five-card hands, and seven cards against the best of their 21 fives
  const deck = [...Array(52).keys()].map(E.deckCard);
  const n = {};
  for (let a = 0; a < 52; a++)
    for (let b = a + 1; b < 52; b++)
      for (let c = b + 1; c < 52; c++)
        for (let d = c + 1; d < 52; d++)
          for (let e = d + 1; e < 52; e++) {
            const k = P.holdemName(P.best([deck[a], deck[b], deck[c], deck[d], deck[e]]));
            n[k] = (n[k] || 0) + 1;
          }
  assert.deepEqual(n, {
    'Royal flush': 4,
    'Straight flush': 36,
    'Four of a kind': 624,
    'Full house': 3744,
    Flush: 5108,
    Straight: 10200,
    'Three of a kind': 54912,
    'Two pair': 123552,
    Pair: 1098240,
    'High card': 1302540,
  });
  for (let i = 0; i < 60000; i++) {
    const seven = E.sample(Math.random, 52, 7).map(E.deckCard);
    let top = 0;
    for (let a = 0; a < 7; a++)
      for (let b = a + 1; b < 7; b++) top = Math.max(top, P.best(seven.filter((_, k) => k !== a && k !== b)));
    assert.equal(P.best(seven), top, JSON.stringify(seven));
  }
  console.log('Hold’em hands match all 2,598,960 deals, and 60,000 sets of seven');
}
{
  // Gems: all 16,807 ways five stones can fall
  const n = {};
  let back = 0;
  for (let i = 0; i < 7 ** 5; i++) {
    const hand = M.gemHand([0, 1, 2, 3, 4].map(k => Math.floor(i / 7 ** k) % 7));
    n[hand] = (n[hand] || 0) + 1;
    back += M.GEMS[hand] || 0;
  }
  assert.deepEqual(n, {
    'Five of a kind': 7,
    'Four of a kind': 210,
    'Full house': 420,
    'Three of a kind': 2100,
    'Two pair': 3150,
    Pair: 8400,
    null: 2520,
  });
  show('Gems', ...within([back / 7 ** 5, back / 7 ** 5], 0.985));
  // Cases: every ticket
  const c = Object.entries(M.CASES).map(([risk, list]) => {
    const all = M.tickets(risk);
    list.forEach(([, k], i) => {
      let hits = 0;
      for (let t = 0; t < all; t++) hits += M.openCase(risk, (t + 0.5) / all) === i;
      assert.equal(hits, k);
    });
    return list.reduce((a, [v, k]) => a + v * k, 0) / all;
  });
  show('Cases', ...within(range(c), 0.985));
  const b = Object.entries(M.BALLOON).flatMap(([d, { p, pumps }]) =>
    Array.from({ length: pumps }, (_, i) => M.balloonMult(d, i + 1) * p ** (i + 1)),
  );
  show('Balloon', ...within(range(b), 0.98));
  // Sic Bo: all 216 rolls on every spot
  const rolls = Array.from({ length: 216 }, (_, i) => [
    1 + (i % 6),
    1 + (Math.floor(i / 6) % 6),
    1 + Math.floor(i / 36),
  ]);
  const sb = M.SICBO_SPOTS.map(x => rolls.reduce((a, d) => a + M.sicboPays(x, d), 0) / 216);
  assert.equal(sb.length, 37);
  show('Sic Bo, every spot', ...within(range(sb), 0.96, 0.973));
  // Night Race: every price in every race
  const car = [...Array(8).keys()];
  const bets = car.flatMap(i => [
    `w${i}`,
    `p${i}`,
    ...car.filter(j => j !== i).flatMap(j => [`f${i}${j}`, `v${i}${j}`]),
  ]);
  const nr = Array.from({ length: V.RACES }, (_, i) =>
    bets.map(b => V.raceChance(i + 1, b) * V.racePrice(i + 1, b)),
  ).flat();
  assert.equal(nr.length, 24 * 128);
  show('Night Race, every price', ...within(range(nr), 0.95, 0.96 + 1e-9));
  // Dragon Tiger: all 2,704 pairs of cards
  const cards = Array.from({ length: 52 }, (_, i) => E.deckCard(i));
  const dt = M.DT_SPOTS.map(x => {
    let sum = 0;
    for (const a of cards)
      for (const t of cards) {
        const q = [a, t];
        sum += M.dragonTigerPays(
          x,
          M.dragonTiger(() => q.shift()),
        );
      }
    return sum / 2704;
  });
  show('Dragon Tiger, every spot', ...within(range(dt), 0.96, 0.963));
  // Blackjack's side bets: every deal from six decks
  let pairs = 0;
  let three = 0;
  for (const a of cards)
    for (const b2 of cards) {
      const two = 6 * (6 - (a === b2));
      pairs += two * (M.PAIRS[M.pairOf([a, b2])] || 0);
      for (const up of cards) three += two * (6 - (up === a) - (up === b2)) * (M.POKER3[M.poker3([a, b2, up])] || 0);
    }
  show('Blackjack, Perfect Pairs', pairs / (312 * 311));
  show('Blackjack, 21+3', three / (312 * 311 * 310));
  within(range([pairs / (312 * 311), three / (312 * 311 * 310)]), 0.955, 0.97);
}
{
  const N = 4e6,
    s = { player: 0, banker: 0, tie: 0 };
  const nx = () => E.card(Math.random);
  for (let i = 0; i < N; i++) {
    const r = E.baccarat(nx);
    for (const side in s) s[side] += E.baccaratPays(side, r.winner);
  }
  for (const side in s) show(`Baccarat, ${side} (simulated)`, s[side] / N);
}

{
  // Blackjack: the real rules engine, played by the book, with every rule checked as it goes
  const N = 6e6,
    kinds = {};
  let net = 0,
    offers = 0,
    insured = 0,
    most = 0;
  for (let i = 0; i < N; i++) {
    const g = new Round(Math.random, 100);
    if (g.phase === 'insure') {
      offers++;
      insured += g.dealerNatural ? 2 : -1;
    }
    for (let k = 0; g.phase !== 'over'; k++) {
      const a = advise(g);
      assert(g.can(a) && k < 60);
      g.move(a);
    }
    net += g.back - g.insured;
    for (const h of g.hands) {
      net -= h.bet;
      const v = E.bjValue(h.cards).total;
      kinds[h.res] = (kinds[h.res] || 0) + 1;
      assert.equal(h.res === 'bust', v > 21);
      if (h.aces) assert.equal(h.cards.length, 2);
      if (h.res === 'blackjack') assert(!h.split && h.cards.length === 2);
      if (h.doubled) assert.equal(h.cards.length, 3);
    }
    const d = E.bjValue(g.dealer).total;
    most = Math.max(most, g.hands.length);
    if (g.dealer.length > 2) assert(E.bjValue(g.dealer.slice(0, -1)).total < 17 && d >= 17);
    else assert(d >= 17 || g.hands.every(h => ['bust', 'blackjack'].includes(h.res)));
  }
  assert.equal(most, MAX_HANDS);
  const edge = -net / N / 100;
  assert(edge > 0.002 && edge < 0.006, String(edge));
  show('Blackjack (simulated)', 1 - edge);
  show('Blackjack insurance', 1 + insured / offers);
  const seen = new Map(),
    g = new Round(Math.random, 100);
  while (g.left > 0) {
    const c = g.draw(),
      k = c.r + '-' + c.s;
    seen.set(k, (seen.get(k) || 0) + 1);
  }
  [...g.dealer, ...g.hands[0].cards].forEach(c => {
    const k = c.r + '-' + c.s;
    seen.set(k, (seen.get(k) || 0) + 1);
  });
  assert.equal(seen.size, 52);
  for (const n of seen.values()) assert.equal(n, DECKS);
  console.log('The shoe holds exactly six of every card');
}
{
  const t = performance.now();
  let s = 0;
  for (let i = 0; i < 20000; i++) s += E.stream('server', 'client', i)();
  assert(Math.abs(s / 20000 - 0.5) < 0.01);
  console.log('stream', ((performance.now() - t) / 20).toFixed(0), 'µs per round');
}
{
  // The rules file end to end: whole-cent payouts, every way of playing, and no bet that pays more than it should.
  const { RULES, check, payout, replay } = await import('../js/core/games.js');
  for (let stake = 1; stake <= 300; stake++)
    for (let m = 0; m < 400; m++) assert(payout(stake, m / 100) <= (stake * m) / 100 + 1e-9);
  assert.equal(payout(1e8, 1e6), 1e14);
  const play = (game, params, stake, rnd, choose) => {
    const c = check(game, params, stake);
    const r = RULES[game].begin(c.params, c.stake, rnd);
    for (let i = 0; !r.over; i++) r.move(choose(r, i));
    return r;
  };
  const CASES = [
    ['dice', { t: 35, over: true }],
    ['limbo', { t: 3 }],
    ['wheel', { risk: 'medium', n: 30 }],
    ['plinko', { risk: 'low', rows: 12 }],
    ['keno', { mode: 'steady', picks: [1, 2, 3] }],
    ['mines', { mines: 5 }, (r, i) => (i < 3 ? { a: 'pick', i } : { a: 'cash' })],
    ['tower', { d: 'hard' }, (r, i) => (i < 2 ? { a: 'pick', i: 0 } : { a: 'cash' })],
    ['heist', { d: 'medium' }, (r, i) => (i < 3 ? { a: 'run' } : { a: 'cash' })],
    ['coinflip', {}, (r, i) => (i < 2 ? { a: 'tails' } : { a: 'cash' })],
    ['hilo', {}, (r, i) => (i < 2 ? { a: r.moves()[0] } : { a: 'cash' })],
    ['gems', {}],
    ['cases', { risk: 'medium' }],
    ['sicbo', { bets: { small: 100, odd: 100, t10: 100, s6: 100 } }],
    ['dragontiger', { bets: { dragon: 400, tie: 100 } }],
    ['race', { race: 7, bets: { w2: 100, p5: 100, f13: 100, v04: 100 } }],
    ['three', { plus: 50 }, () => ({ a: 'play' })],
    ['holdem', {}, () => ({ a: 'call' })],
    ['balloon', { d: 'medium' }, (r, i) => (i < 3 ? { a: 'pump' } : { a: 'cash' })],
    ['crash', { auto: 2 }, () => ({ a: 'end', at: 1e9 })],
    ['crash', { auto: null }, () => ({ a: 'cash', at: 3000 })],
  ];
  for (const [game, params, choose] of CASES) {
    const N = 4e5;
    let back = 0;
    for (let i = 0; i < N; i++) {
      const r = play(game, params, 100, Math.random, choose);
      back += (100 * r.pay) / r.staked;
    }
    const rtp = back / N / 100;
    assert(rtp > 0.945 && rtp < 1.01, `${game} ${rtp}`);
    show(`${game}, played through`, rtp);
    let tiny = 0;
    const cents = params.bets
      ? { ...params, bets: Object.fromEntries(Object.keys(params.bets).map(k => [k, 1])) }
      : params.plus
        ? {}
        : params;
    for (let i = 0; i < 5e4; i++) {
      const r = play(game, cents, 1, Math.random, choose);
      tiny += r.pay / r.staked;
    }
    assert(tiny / 5e4 < 1.03, `${game}: one-cent bets return ${tiny / 5e4}`);
  }
  // Fixed seeds must always give these results. If this ever changes, past bets could no longer be checked.
  const known = Object.entries({
    dice: { t: 50, over: true },
    limbo: { t: 2 },
    wheel: { risk: 'low', n: 20 },
    plinko: { risk: 'high', rows: 16 },
    keno: { mode: 'bold', picks: [0, 1] },
    roulette: { bets: { red: 100 } },
    baccarat: { bets: { tie: 100 } },
    gems: {},
    cases: { risk: 'high' },
    sicbo: { bets: { big: 100 } },
    dragontiger: { bets: { dragon: 100 } },
  })
    .map(([g, p]) => replay({ game: g, params: p, stake: 100, server: 'vanta', client: 'fixed', nonce: 7 }).note)
    .join(' | ');
  assert.equal(
    known,
    'Rolled 40.71, needed over 50 | Reached 1.66×, target 2.00× | Landed on 1.4× (low risk, 20 slots) | Landed on 0.1× (high risk, 16 rows) | 0 of 2 hit (bold) | Landed on 15 black | Tie, 9 to 9 | Pair | Opened 0.1× (high risk) | Rolled 3, 6, 5, a total of 14 | Tie, 9 against 9',
  );
  console.log('Fixed seeds give the same results as always');
}
console.log('All checks passed');

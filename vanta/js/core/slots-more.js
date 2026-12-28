/* The rules of the three newer slots. Pays are in multiples of the whole bet, and as everywhere else a spin is drawn in
   full before anything moves. `buy` is what it costs to go straight to the feature, in bets. */
import { SLOT_CAP, pick, lineWins, sum, find } from './slot-kit.js';

const LINES20 = [
  [1, 1, 1, 1, 1],
  [0, 0, 0, 0, 0],
  [2, 2, 2, 2, 2],
  [0, 1, 2, 1, 0],
  [2, 1, 0, 1, 2],
  [0, 0, 1, 2, 2],
  [2, 2, 1, 0, 0],
  [1, 0, 0, 0, 1],
  [1, 2, 2, 2, 1],
  [0, 1, 1, 1, 0],
  [2, 1, 1, 1, 2],
  [1, 0, 1, 2, 1],
  [1, 2, 1, 0, 1],
  [0, 1, 0, 1, 0],
  [2, 1, 2, 1, 2],
  [1, 1, 0, 1, 1],
  [1, 1, 2, 1, 1],
  [0, 2, 0, 2, 0],
  [2, 0, 2, 0, 2],
  [0, 2, 2, 2, 0],
];

export const MORE = {
  /** Seven by seven. Five or more touching win and vanish. A place that wins twice starts to multiply, and doubles each
      time after that. In free spins the places keep what they have built up. */
  fox: {
    kind: 'cluster',
    reels: 7,
    rows: 7,
    symbols: ['torii', 'fox', 'koi', 'fan', 'lantern', 'umbrella', 'teapot', 'blossom', 'leaf'],
    scatter: 'torii',
    weights: [
      ['torii', 8],
      ['fox', 22],
      ['koi', 36],
      ['fan', 62],
      ['lantern', 104],
      ['umbrella', 164],
      ['teapot', 230],
      ['blossom', 300],
      ['leaf', 330],
    ],
    // five touching, six, and so on up to fifteen or more
    pays: {
      fox: [1, 1.5, 1.75, 2, 2.5, 5, 7.5, 15, 35, 70, 150],
      koi: [0.75, 1, 1.25, 1.5, 2, 4, 6, 12.5, 30, 60, 100],
      fan: [0.5, 0.75, 1, 1.25, 1.5, 3, 4.5, 10, 20, 40, 60],
      lantern: [0.4, 0.55, 0.75, 1, 1.25, 2.2, 3.5, 6, 12, 24, 45],
      umbrella: [0.35, 0.45, 0.6, 0.8, 1.1, 1.8, 2.8, 4, 9, 18, 35],
      teapot: [0.3, 0.35, 0.45, 0.6, 0.9, 1.5, 2.4, 3.5, 7, 14, 28],
      blossom: [0.25, 0.3, 0.35, 0.45, 0.65, 1.2, 1.8, 3, 6, 12, 22],
      leaf: [0.24, 0.28, 0.35, 0.45, 0.6, 1.1, 1.7, 3, 6, 12, 22],
    },
    least: 5,
    heat: 8, // 128x
    free: { need: 3, spins: [10, 12, 15, 20, 30], more: 5, most: 50 },
    buy: 59,
  },
  /** Five reels, twenty lines. Six strongboxes lock and start the hold: three goes to land more, and every one that
      lands starts the count again. A train collects everything on the board. */
  rush: {
    kind: 'hold',
    reels: 5,
    rows: 3,
    symbols: ['wild', 'box', 'train', 'dynamite', 'hat', 'badge', 'lamp', 'shoe', 'boot', 'cactus'],
    scatter: 'box',
    lines: LINES20,
    weights: [
      ['wild', 27],
      ['box', 104],
      ['train', 40],
      ['dynamite', 58],
      ['hat', 72],
      ['badge', 84],
      ['lamp', 110],
      ['shoe', 118],
      ['boot', 126],
      ['cactus', 134],
    ],
    // three, four and five of a kind, in line bets (a twentieth of the bet)
    pays: {
      wild: [60, 300, 2000],
      train: [60, 300, 2000],
      dynamite: [45, 180, 800],
      hat: [35, 140, 600],
      badge: [28, 110, 400],
      lamp: [14, 50, 200],
      shoe: [14, 45, 170],
      boot: [9, 30, 120],
      cactus: [9, 28, 110],
    },
    hold: {
      need: 6,
      goes: 3,
      box: 83, // out of a thousand, for each empty place on each go
      train: 6,
      values: [
        [0.5, 330],
        [1, 290],
        [2, 170],
        [3, 100],
        [5, 60],
        [10, 30],
        [25, 14],
        [100, 2],
      ],
      names: { 10: 'Mini', 25: 'Minor', 100: 'Major' },
      grand: 1000,
    },
    buy: 63,
  },
  /** Six reels of two to seven symbols, so up to 117,649 ways. Wins fall away and more drop in. In free spins the
      multiplier goes up by one with every fall and never comes down. */
  wyrm: {
    kind: 'ways',
    reels: 6,
    rows: 7,
    symbols: ['wild', 'egg', 'dragon', 'crown', 'chalice', 'shield', 'ring', 'potion', 'scroll', 'ice'],
    scatter: 'egg',
    tall: [
      [2, 7],
      [3, 16],
      [4, 24],
      [5, 24],
      [6, 17],
      [7, 12],
    ],
    // wilds never land on the first reel
    weights: [
      ['wild', 20],
      ['egg', 17],
      ['dragon', 62],
      ['crown', 88],
      ['chalice', 104],
      ['shield', 118],
      ['ring', 132],
      ['potion', 146],
      ['scroll', 158],
      ['ice', 170],
    ],
    // three to six reels in a row, for each way
    pays: {
      dragon: [0.2, 0.4, 0.8, 4],
      crown: [0.06, 0.12, 0.3, 0.8],
      chalice: [0.03, 0.08, 0.2, 0.5],
      shield: [0.025, 0.05, 0.12, 0.3],
      ring: [0.015, 0.03, 0.08, 0.2],
      potion: [0.012, 0.025, 0.06, 0.15],
      scroll: [0.01, 0.02, 0.05, 0.12],
      ice: [0.007, 0.015, 0.035, 0.09],
    },
    free: { need: 4, spins: 10, extra: 2, more: 4, most: 50 },
    buy: 70,
  },
};

/** What was removed goes, what is left drops, and new symbols fill the top. Returns the new ones, reel by reel. */
const refill = (grid, gone, cell) =>
  grid.map((col, c) => {
    const stay = col.filter((_, r) => !gone.has(c * 10 + r));
    const add = Array.from({ length: col.length - stay.length }, () => cell(c));
    grid[c] = [...add, ...stay];
    return add;
  });
const cellsOf = wins => new Set(wins.flatMap(w => w.cells.map(([c, r]) => c * 10 + r)));

// ---- Fox Storm ----
export const heatOf = level => (level < 2 ? 0 : 2 ** (level - 1)); // won once: marked. Twice: 2x, then 4x, 8x...
function clusters(S, grid) {
  const seen = new Set();
  const out = [];
  for (let c = 0; c < S.reels; c++)
    for (let r = 0; r < S.rows; r++) {
      const sym = grid[c][r];
      if (sym === S.scatter || seen.has(c * 10 + r)) continue;
      const cells = [[c, r]];
      seen.add(c * 10 + r);
      for (let i = 0; i < cells.length; i++) {
        const [a, b] = cells[i];
        for (const [x, y] of [
          [a + 1, b],
          [a - 1, b],
          [a, b + 1],
          [a, b - 1],
        ])
          if (grid[x]?.[y] === sym && !seen.has(x * 10 + y)) {
            seen.add(x * 10 + y);
            cells.push([x, y]);
          }
      }
      if (cells.length >= S.least) out.push({ sym, cells, pay: S.pays[sym][Math.min(15, cells.length) - 5] });
    }
  return out;
}
function fox(S, rnd, bought) {
  const cell = () => pick(rnd, S.weights);
  const drop = heat => {
    const grid = Array.from({ length: S.reels }, () => Array.from({ length: S.rows }, cell));
    const s = { grid: grid.map(c => [...c]), heat: heat.map(c => [...c]), falls: [], won: 0 };
    for (;;) {
      const wins = clusters(S, grid);
      if (!wins.length) break;
      for (const w of wins) {
        w.mult = Math.max(
          1,
          w.cells.reduce((a, [c, r]) => a + heatOf(heat[c][r]), 0),
        );
        s.won += w.pay * w.mult;
      }
      for (const w of wins) for (const [c, r] of w.cells) heat[c][r] = Math.min(S.heat, heat[c][r] + 1);
      s.falls.push({ wins, heat: heat.map(c => [...c]), fresh: refill(grid, cellsOf(wins), cell) });
    }
    s.gates = find(grid, S.scatter).length;
    return s;
  };
  const cold = () => Array.from({ length: S.reels }, () => Array(S.rows).fill(0));
  const F = S.free;
  const first = bought ? { bought, grid: [], wins: [], falls: [], won: 0 } : drop(cold());
  let total = first.won;
  const screens = [first];
  if (bought || first.gates >= F.need) {
    let left = bought ? F.spins[0] : F.spins[Math.min(F.spins.length, first.gates - F.need + 1) - 1];
    let given = left;
    first.spins = left;
    const heat = cold();
    while (left > 0 && total < SLOT_CAP) {
      left--;
      const s = drop(heat);
      if (s.gates >= F.need && given < F.most) {
        s.more = Math.min(F.more, F.most - given);
        left += s.more;
        given += s.more;
      }
      s.left = left;
      total += s.won;
      screens.push(s);
    }
  }
  return { screens, total };
}

// ---- Iron Rush ----
function rush(S, rnd, bought) {
  const H = S.hold;
  const value = () => pick(rnd, H.values);
  const grid = Array.from({ length: S.reels }, () => Array.from({ length: S.rows }, () => pick(rnd, S.weights)));
  if (bought) {
    // six places, drawn at random, hold a strongbox and nothing else does
    const calm = S.weights.filter(w => w[0] !== S.scatter);
    for (const col of grid) for (let r = 0; r < S.rows; r++) if (col[r] === S.scatter) col[r] = pick(rnd, calm);
    const free = Array.from({ length: S.reels * S.rows }, (_, i) => i);
    for (let i = 0; i < H.need; i++) {
      const [at] = free.splice(Math.floor(rnd() * free.length), 1);
      grid[Math.floor(at / S.rows)][at % S.rows] = S.scatter;
    }
  }
  const boxes = find(grid, S.scatter).map(([c, r]) => [c, r, value()]);
  const first = { grid, boxes, wins: bought ? [] : lineWins(S, grid), ...(bought && { bought }) };
  let total = sum(first.wins);
  if (boxes.length < H.need) return { screens: [first], total };
  const held = new Set(boxes.map(([c, r]) => c * 10 + r));
  let pot = boxes.reduce((a, b) => a + b[2], 0);
  let left = H.goes;
  const steps = [];
  while (left > 0 && held.size < S.reels * S.rows) {
    left--;
    const add = [];
    for (let c = 0; c < S.reels; c++)
      for (let r = 0; r < S.rows; r++) {
        if (held.has(c * 10 + r)) continue;
        const at = rnd() * 1000;
        if (at >= H.box + H.train) continue;
        // a train is worth everything already on the board
        const train = at >= H.box;
        const v = train ? pot : value();
        pot += v;
        add.push([c, r, v, ...(train ? [1] : [])]);
      }
    for (const [c, r] of add) held.add(c * 10 + r);
    if (add.length) left = H.goes;
    steps.push({ add, left });
  }
  const full = held.size === S.reels * S.rows;
  if (full) pot += H.grand;
  total += pot;
  return { screens: [first], hold: { steps, full, pot }, total };
}

// ---- Wyrmhold ----
export const waysOf = grid => grid.reduce((a, c) => a * c.length, 1);
function waysWins(S, grid) {
  const out = [];
  for (const sym of new Set(grid[0])) {
    if (sym === S.scatter) continue;
    const cells = [];
    let ways = 1;
    let n = 0;
    for (; n < S.reels; n++) {
      const hit = grid[n].flatMap((s, r) => (s === sym || s === 'wild' ? [[n, r]] : []));
      if (!hit.length) break;
      ways *= hit.length;
      cells.push(...hit);
    }
    if (n >= 3) out.push({ sym, n, ways, cells, pay: S.pays[sym][n - 3] * ways });
  }
  return out;
}
function wyrm(S, rnd, bought) {
  const first1 = S.weights.filter(w => w[0] !== 'wild');
  const cell = c => pick(rnd, c ? S.weights : first1);
  const drop = (mult, climb) => {
    const grid = Array.from({ length: S.reels }, (_, c) => Array.from({ length: pick(rnd, S.tall) }, () => cell(c)));
    const s = { grid: grid.map(c => [...c]), mult, falls: [], won: 0 };
    for (;;) {
      const wins = waysWins(S, grid);
      if (!wins.length) break;
      s.falls.push({ wins, mult, fresh: refill(grid, cellsOf(wins), cell) });
      s.won += sum(wins) * mult;
      if (climb) mult++;
    }
    s.eggs = find(grid, S.scatter).length;
    s.end = mult;
    return s;
  };
  const F = S.free;
  const first = bought ? { bought, grid: [], wins: [], falls: [], won: 0, mult: 1 } : drop(1, false);
  let total = first.won;
  const screens = [first];
  if (bought || first.eggs >= F.need) {
    let left = F.spins + (bought ? 0 : (first.eggs - F.need) * F.extra);
    let given = left;
    first.spins = left;
    let mult = 1;
    while (left > 0 && total < SLOT_CAP) {
      left--;
      const s = drop(mult, true);
      mult = s.end;
      if (s.eggs >= F.need - 1 && given < F.most) {
        s.more = Math.min(F.more, F.most - given);
        left += s.more;
        given += s.more;
      }
      s.left = left;
      total += s.won;
      screens.push(s);
    }
  }
  return { screens, total };
}

export const PLAY_MORE = { fox, rush, wyrm };

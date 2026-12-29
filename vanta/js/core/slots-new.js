/* Two slots: one whose book opens on a growing symbol, and one that throws multipliers. As everywhere else, a spin is
   drawn in full before anything moves, and pays are in multiples of the whole bet. */
import { SLOT_CAP, pick, lineWins, sum, find } from './slot-kit.js';

const ORBS = [
  [2, 44],
  [3, 34],
  [4, 24],
  [5, 20],
  [8, 14],
  [10, 10],
  [15, 6],
  [25, 4],
  [50, 2],
  [100, 1],
  [250, 0.3],
  [500, 0.1],
];
/** What an orb is worth, or 0 for anything else. */
export const orbOf = sym => (/^x\d/.test(sym) ? +sym.slice(1) : 0);

export const NEW = {
  /** Five reels, ten lines. The book is both wild and scatter. Three open ten free spins, and a symbol drawn from its
      pages fills every reel it lands on. */
  tomb: {
    kind: 'book',
    reels: 5,
    rows: 3,
    symbols: ['wild', 'mask', 'falcon', 'scarab', 'ankh', 'cobra', 'lotus', 'jar', 'eye'],
    scatter: 'wild',
    lines: [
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
    ],
    weights: [
      ['wild', 25],
      ['mask', 30],
      ['falcon', 52],
      ['scarab', 78],
      ['ankh', 98],
      ['cobra', 158],
      ['lotus', 174],
      ['jar', 188],
      ['eye', 195],
    ],
    // three, four and five of a kind, in line bets (a tenth of the bet)
    pays: {
      wild: [0, 0, 0],
      mask: [100, 750, 5000],
      falcon: [30, 250, 1800],
      scarab: [20, 80, 600],
      ankh: [20, 80, 600],
      cobra: [7, 30, 130],
      lotus: [7, 26, 120],
      jar: [6, 25, 105],
      eye: [6, 25, 105],
    },
    free: { need: 3, spins: 10, more: 10, most: 100, pays: [2, 20, 200] },
    buy: 56,
  },
  /** Thirty symbols, no lines. Eight alike anywhere win and shatter. Orbs stay on the board, and when it settles their
      values are added up and multiply everything won. In free spins what they add up to is never lost. */
  storm: {
    kind: 'falls',
    reels: 6,
    rows: 5,
    symbols: [
      'raven',
      'hammer',
      'helm',
      'horn',
      'shield',
      'axe',
      'red',
      'green',
      'violet',
      ...ORBS.map(o => 'x' + o[0]),
    ],
    scatter: 'raven',
    weights: [
      ['raven', 24],
      ['hammer', 72],
      ['helm', 88],
      ['horn', 104],
      ['shield', 118],
      ['axe', 134],
      ['red', 146],
      ['green', 154],
      ['violet', 160],
      ...ORBS.map(([v, w]) => ['x' + v, Math.round(w * 12) / 100]),
    ],
    // eight or nine, ten or eleven, twelve or more
    pays: {
      hammer: [4, 9, 22],
      helm: [1.2, 3.5, 10],
      horn: [0.8, 1.8, 6],
      shield: [0.55, 1, 4.5],
      axe: [0.32, 0.55, 3.5],
      red: [0.2, 0.4, 2.2],
      green: [0.15, 0.32, 1.8],
      violet: [0.1, 0.22, 1.1],
    },
    free: { need: 4, spins: 15, more: 5, most: 60, pays: [3, 5, 100] },
    buy: 32,
  },
};

const more = (S, state, s, hit) => {
  if (hit && state.given < S.free.most) {
    s.more = Math.min(S.free.more, S.free.most - state.given);
    state.left += s.more;
    state.given += s.more;
  }
  s.left = state.left;
};

// ---- Tomb of Khepri ----
export function tomb(S, rnd, bought) {
  const spin = page => {
    const grid = Array.from({ length: S.reels }, () => Array.from({ length: S.rows }, () => pick(rnd, S.weights)));
    const wins = lineWins(S, grid);
    const s = { grid, wins, books: find(grid, S.scatter).length, won: sum(wins) };
    const reels = page ? grid.flatMap((col, c) => (col.includes(page) ? [c] : [])) : [];
    if (reels.length >= 3) {
      // the symbol fills its reels and pays on every line, wherever those reels are
      s.grow = { sym: page, reels, pay: S.pays[page][reels.length - 3] };
      s.won += s.grow.pay;
    }
    return s;
  };
  const first = bought ? { bought, grid: [], wins: [], won: 0 } : spin();
  let total = first.won;
  const screens = [first];
  if (bought || first.books >= S.free.need) {
    first.gift = bought ? 0 : S.free.pays[Math.min(5, first.books) - 3];
    total += first.gift;
    const pages = S.symbols.filter(x => x !== S.scatter);
    first.page = pages[Math.floor(rnd() * pages.length)];
    const state = { left: S.free.spins, given: S.free.spins };
    while (state.left > 0 && total < SLOT_CAP) {
      state.left--;
      const s = spin(first.page);
      more(S, state, s, s.books >= S.free.need);
      total += s.won;
      screens.push(s);
    }
  }
  return { screens, total };
}

// ---- Thunderhall ----
const band = n => (n >= 12 ? 2 : n >= 10 ? 1 : 0);
export function storm(S, rnd, bought) {
  const cell = () => pick(rnd, S.weights);
  const paying = S.symbols.filter(x => S.pays[x]);
  /** One drop and every fall after it. `held` is what the orbs of earlier free spins add up to. */
  const drop = held => {
    const grid = Array.from({ length: S.reels }, () => Array.from({ length: S.rows }, cell));
    const s = { grid: grid.map(c => [...c]), falls: [], won: 0 };
    for (;;) {
      const wins = paying
        .map(sym => ({ sym, cells: find(grid, sym) }))
        .filter(w => w.cells.length >= 8)
        .map(w => ({ ...w, pay: S.pays[w.sym][band(w.cells.length)] }));
      if (!wins.length) break;
      const gone = new Set(wins.flatMap(w => w.cells.map(([c, r]) => c * 10 + r)));
      const fresh = grid.map((col, c) => {
        const stay = col.filter((_, r) => !gone.has(c * 10 + r));
        const add = Array.from({ length: S.rows - stay.length }, cell);
        grid[c] = [...add, ...stay];
        return add;
      });
      s.falls.push({ wins, fresh });
      s.won += sum(wins);
    }
    const orbs = grid.flat().reduce((a, x) => a + orbOf(x), 0);
    s.ravens = find(grid, S.scatter).length;
    s.held = held;
    if (s.won && orbs) {
      s.held = held + orbs;
      s.orbs = orbs;
      s.boost = s.held;
      s.won *= s.boost;
    }
    return s;
  };
  const first = bought ? { bought, grid: [], wins: [], falls: [], won: 0 } : drop(0);
  let total = first.won;
  const screens = [first];
  if (bought || first.ravens >= S.free.need) {
    first.gift = bought ? 0 : S.free.pays[Math.min(6, first.ravens) - 4];
    total += first.gift;
    const state = { left: S.free.spins, given: S.free.spins };
    let held = 0;
    while (state.left > 0 && total < SLOT_CAP) {
      state.left--;
      const s = drop(held);
      held = s.held;
      more(S, state, s, s.ravens >= S.free.need - 1);
      total += s.won;
      screens.push(s);
    }
  }
  return { screens, total };
}

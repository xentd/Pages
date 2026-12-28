/* The rules of the slots. Like every other game, a spin is fixed the moment it starts by the seeds and the bet number,
   and what the reels show is exactly what was drawn: no near misses are added, and nothing depends on earlier spins.
   Pays are in multiples of the whole bet. tests/slots.mjs works out what each slot returns. */
export const SLOT_CAP = 5000; // the most one spin can pay, free spins included

const STRIP = text => text.trim().split(/\s+/);
const pick = (rnd, weights) => {
  let at = rnd() * weights.reduce((a, w) => a + w[1], 0);
  for (const [v, w] of weights) if ((at -= w) < 0) return v;
  return weights.at(-1)[0];
};

export const SLOTS = {
  /** Three reels, five lines. Two full reels that match win the third a respin. A full screen spins the wheel. */
  sevens: {
    kind: 'sevens',
    reels: 3,
    rows: 3,
    symbols: ['wild', 'seven', 'bar', 'bell', 'melon', 'plum', 'lemon', 'cherry'],
    lines: [
      [1, 1, 1],
      [0, 0, 0],
      [2, 2, 2],
      [0, 1, 2],
      [2, 1, 0],
    ],
    pays: { wild: 200, seven: 70, bar: 38, bell: 28, melon: 19, plum: 12, lemon: 10, cherry: 8 },
    strips: [
      STRIP(
        'cherry cherry cherry lemon lemon lemon plum plum plum seven seven seven melon melon melon cherry cherry cherry bar bar bar lemon lemon lemon bell bell bell wild plum plum plum',
      ),
      STRIP(
        'plum plum plum cherry cherry cherry bar bar bar lemon lemon lemon seven seven seven cherry cherry cherry bell bell bell plum plum plum melon melon melon wild lemon lemon lemon',
      ),
      STRIP(
        'lemon lemon lemon seven seven seven cherry cherry cherry bell bell bell plum plum plum bar bar bar cherry cherry cherry melon melon melon lemon lemon lemon wild plum plum plum',
      ),
    ],
    wheel: [
      [2, 50],
      [3, 28],
      [5, 15],
      [10, 7],
    ],
  },
  /** Five reels, twenty lines. Three doors open the vault: ten free spins, each with its own multiplier on the dial. */
  vault: {
    kind: 'lines',
    reels: 5,
    rows: 3,
    symbols: ['wild', 'door', 'diamond', 'gold', 'cash', 'watch', 'ruby', 'emerald', 'sapphire', 'amber'],
    scatter: 'door',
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
    ],
    // three, four and five of a kind, in line bets (a twentieth of the bet)
    pays: {
      wild: [60, 300, 2000],
      diamond: [60, 300, 2000],
      gold: [40, 150, 700],
      cash: [30, 100, 400],
      watch: [20, 80, 300],
      ruby: [12, 40, 150],
      emerald: [10, 35, 120],
      sapphire: [8, 30, 100],
      amber: [8, 20, 80],
    },
    strips: [
      STRIP(
        'amber ruby sapphire cash emerald amber door sapphire ruby watch amber emerald gold sapphire ruby amber diamond emerald sapphire cash amber ruby emerald watch sapphire amber gold emerald ruby sapphire',
      ),
      STRIP(
        'sapphire emerald amber wild ruby sapphire watch emerald amber cash ruby sapphire door amber emerald gold ruby amber sapphire diamond emerald watch amber ruby cash sapphire emerald ruby amber gold',
      ),
      STRIP(
        'ruby amber emerald gold sapphire amber wild emerald ruby watch sapphire amber door ruby emerald cash sapphire amber diamond emerald ruby sapphire watch amber emerald gold ruby sapphire amber cash',
      ),
      STRIP(
        'emerald sapphire amber cash ruby emerald wild sapphire amber watch ruby door emerald sapphire gold amber ruby diamond sapphire emerald amber watch ruby sapphire cash emerald amber ruby gold sapphire',
      ),
      STRIP(
        'amber emerald ruby gold sapphire amber emerald cash ruby door sapphire amber watch emerald ruby sapphire diamond amber emerald ruby sapphire cash amber emerald watch ruby sapphire amber gold emerald',
      ),
    ],
    free: { need: 3, spins: 10, more: 5, most: 50, pays: [2, 10, 100] },
    dial: [
      [3, 50],
      [5, 30],
      [10, 15],
      [25, 5],
    ],
  },
  /** Thirty symbols, no lines: eight alike anywhere win, sink away, and more fall in. Every fall goes deeper and pays more. */
  abyss: {
    kind: 'falls',
    reels: 6,
    rows: 5,
    symbols: ['pearl', 'ray', 'jelly', 'seahorse', 'turtle', 'coral', 'shell', 'star', 'kelp'],
    scatter: 'pearl',
    weights: [
      ['pearl', 22],
      ['ray', 70],
      ['jelly', 85],
      ['seahorse', 100],
      ['turtle', 115],
      ['coral', 140],
      ['shell', 150],
      ['star', 158],
      ['kelp', 160],
    ],
    // eight or nine, ten or eleven, twelve or more
    pays: {
      ray: [5, 12, 30],
      jelly: [2.5, 6, 15],
      seahorse: [1.5, 4, 12],
      turtle: [1.2, 2.5, 10],
      coral: [0.7, 1.5, 6],
      shell: [0.5, 1, 5],
      star: [0.3, 0.8, 3],
      kelp: [0.2, 0.7, 3],
    },
    depth: [1, 2, 3, 5, 8, 15, 25],
    free: { need: 4, spins: 10, more: 5, most: 50, pays: [3, 5, 50] },
  },
};

const stops = (S, rnd, from = 0) =>
  S.strips.slice(from).map(strip => {
    const at = Math.floor(rnd() * strip.length);
    return Array.from({ length: S.rows }, (_, r) => strip[(at + r) % strip.length]);
  });

/** What the run of symbols along one line pays, reading from the left. A wild stands in for anything but the scatter. */
export function linePay(S, run) {
  let wilds = 0;
  while (run[wilds] === 'wild') wilds++;
  const pay = (sym, n) => (n < 3 ? 0 : S.pays[sym][n - 3]);
  const sym = run[wilds];
  let n = wilds;
  if (sym && sym !== S.scatter) while (n < run.length && (run[n] === sym || run[n] === 'wild')) n++;
  const own = pay('wild', wilds);
  const mixed = sym && sym !== S.scatter ? pay(sym, n) : 0;
  return own >= mixed ? { pay: own, n: wilds, sym: 'wild' } : { pay: mixed, n, sym };
}
function lineWins(S, grid) {
  const wins = [];
  S.lines.forEach((rows, i) => {
    const { pay, n, sym } = linePay(
      S,
      rows.map((r, c) => grid[c][r]),
    );
    if (pay) wins.push({ line: i, sym, cells: rows.slice(0, n).map((r, c) => [c, r]), pay: pay / S.lines.length });
  });
  return wins;
}
const sum = wins => wins.reduce((a, w) => a + w.pay, 0);
const find = (grid, sym) => grid.flatMap((col, c) => col.flatMap((s, r) => (s === sym ? [[c, r]] : [])));

// ---- Ember Sevens ----
/** One symbol fills the reel, counting wilds. Returns it, 'wild' for a reel of wilds, or null. */
const fills = col => {
  const own = [...new Set(col.filter(s => s !== 'wild'))];
  return own.length > 1 ? null : own[0] || 'wild';
};
export function sevensWins(S, grid) {
  return S.lines.flatMap((rows, i) => {
    const run = rows.map((r, c) => grid[c][r]);
    const own = [...new Set(run.filter(s => s !== 'wild'))];
    if (own.length > 1) return [];
    const sym = own[0] || 'wild';
    return [{ line: i, sym, cells: rows.map((r, c) => [c, r]), pay: S.pays[sym] / S.lines.length }];
  });
}
/** The reel that earns a respin: nothing has won, and the other two are full of the same symbol. */
export function respins(S, grid) {
  if (sevensWins(S, grid).length) return -1;
  const f = grid.map(fills);
  for (let spare = 0; spare < 3; spare++) {
    const [a, b] = f.filter((_, i) => i !== spare);
    if (a && b && (a === b || a === 'wild' || b === 'wild')) return spare;
  }
  return -1;
}
const full = grid => {
  const f = grid.map(fills);
  const own = [...new Set(f.filter(s => s !== 'wild'))];
  return f.every(Boolean) && own.length < 2;
};
function sevens(S, rnd) {
  const grid = stops(S, rnd);
  const screens = [{ grid: grid.map(c => [...c]), wins: sevensWins(S, grid) }];
  const spare = respins(S, grid);
  if (spare >= 0) {
    const strip = S.strips[spare];
    const at = Math.floor(rnd() * strip.length);
    grid[spare] = [0, 1, 2].map(r => strip[(at + r) % strip.length]);
    screens[0].respin = spare;
    screens.push({ grid, wins: sevensWins(S, grid) });
  }
  const last = screens.at(-1);
  let total = sum(last.wins);
  if (full(grid)) {
    last.wheel = pick(rnd, S.wheel);
    total *= last.wheel;
  }
  return { total, screens };
}

// ---- Midnight Vault ----
function vault(S, rnd) {
  const spin = mult => {
    const grid = stops(S, rnd);
    const doors = find(grid, S.scatter);
    const wins = lineWins(S, grid);
    const won = sum(wins) * mult;
    return { grid, wins, doors: doors.length, ...(mult > 1 && { mult }), won };
  };
  const first = spin(1);
  let total = first.won;
  const out = { screens: [first] };
  if (first.doors >= S.free.need) {
    first.gift = S.free.pays[Math.min(5, first.doors) - 3];
    total += first.gift;
    let left = S.free.spins;
    let given = left;
    while (left > 0 && total < SLOT_CAP) {
      left--;
      const s = spin(pick(rnd, S.dial));
      if (s.doors >= S.free.need && given < S.free.most) {
        s.more = Math.min(S.free.more, S.free.most - given);
        left += s.more;
        given += s.more;
      }
      s.left = left;
      total += s.won;
      out.screens.push(s);
    }
  }
  return { ...out, total };
}

// ---- Abyss ----
const band = n => (n >= 12 ? 2 : n >= 10 ? 1 : 0);
function abyss(S, rnd) {
  const cell = () => pick(rnd, S.weights);
  /** One drop and every fall after it. `deep` is how far down it starts. */
  const drop = deep => {
    const grid = Array.from({ length: S.reels }, () => Array.from({ length: S.rows }, cell));
    const s = { grid: grid.map(c => [...c]), deep, falls: [], won: 0 };
    for (;;) {
      const wins = S.symbols
        .filter(sym => sym !== S.scatter)
        .map(sym => ({ sym, cells: find(grid, sym) }))
        .filter(w => w.cells.length >= 8)
        .map(w => ({ ...w, pay: S.pays[w.sym][band(w.cells.length)] }));
      if (!wins.length) break;
      const mult = S.depth[Math.min(deep, S.depth.length - 1)];
      const gone = new Set(wins.flatMap(w => w.cells.map(([c, r]) => c * 10 + r)));
      const fresh = grid.map((col, c) => {
        const stay = col.filter((_, r) => !gone.has(c * 10 + r));
        const add = Array.from({ length: S.rows - stay.length }, cell);
        grid[c] = [...add, ...stay];
        return add;
      });
      s.falls.push({ wins, mult, fresh });
      s.won += sum(wins) * mult;
      deep++;
    }
    s.pearls = find(grid, S.scatter).length;
    s.end = deep;
    return s;
  };
  const first = drop(0);
  let total = first.won;
  const out = { screens: [first] };
  if (first.pearls >= S.free.need) {
    first.gift = S.free.pays[Math.min(6, first.pearls) - 4];
    total += first.gift;
    let left = S.free.spins;
    let given = left;
    let deep = 0;
    while (left > 0 && total < SLOT_CAP) {
      left--;
      const s = drop(deep);
      deep = Math.min(s.end, S.depth.length - 1); // in free drops you never come back up
      if (s.pearls >= S.free.need - 1 && given < S.free.most) {
        s.more = Math.min(S.free.more, S.free.most - given);
        left += s.more;
        given += s.more;
      }
      s.left = left;
      total += s.won;
      out.screens.push(s);
    }
  }
  return { ...out, total };
}

const PLAY = { sevens, vault, abyss };
export function spin(id, rnd) {
  const out = PLAY[id](SLOTS[id], rnd);
  const capped = out.total >= SLOT_CAP;
  return { ...out, total: capped ? SLOT_CAP : out.total, ...(capped && { capped }) };
}

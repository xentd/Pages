/* Small pieces every slot's rules are built from. */
export const SLOT_CAP = 5000; // the most one spin can pay, free spins included

/** Draws from [value, weight] pairs. */
export const pick = (rnd, weights) => {
  let at = rnd() * weights.reduce((a, w) => a + w[1], 0);
  for (const [v, w] of weights) if ((at -= w) < 0) return v;
  return weights.at(-1)[0];
};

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
export function lineWins(S, grid) {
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
export const sum = wins => wins.reduce((a, w) => a + w.pay, 0);
export const find = (grid, sym) => grid.flatMap((col, c) => col.flatMap((s, r) => (s === sym ? [[c, r]] : [])));

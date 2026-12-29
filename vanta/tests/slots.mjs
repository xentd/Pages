/* What each slot returns.
   Ember Sevens and Midnight Vault are worked out exactly, from every way the reels can stop. Abyss refills after each
   win, so it has no simple formula: tests/abyss.c plays billions of drops, and this file checks the two agree. */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { SLOTS, SLOT_CAP, linePay, respins, sevensWins, spin } from '../js/core/slots.js';
import { sha256hex, stream } from '../js/core/engine.js';

/** A quick random source for the long runs. The one the games use is checked in odds.mjs, and by the replays below. */
function quick(...seed) {
  const h = sha256hex(seed.join());
  let [a, b, c, d] = [0, 8, 16, 24].map(i => parseInt(h.slice(i, i + 8), 16));
  return () => {
    const t = (a + b + d++) >>> 0;
    a = b ^ (b >>> 9);
    b = (c + (c << 3)) >>> 0;
    c = (((c << 21) | (c >>> 11)) + t) >>> 0;
    return t / 4294967296;
  };
}

let bad = 0;
const pc = x => (x * 100).toFixed(3) + '%';
const check = (ok, text) => {
  console.log((ok ? 'ok   ' : 'FAIL ') + text);
  if (!ok) bad++;
};
const avg = w => w.reduce((a, [v, n]) => a + v * n, 0) / w.reduce((a, [, n]) => a + n, 0);
const window3 = (strip, at) => [0, 1, 2].map(r => strip[(at + r) % strip.length]);

/** Every stop of every reel, and every respin. */
export function sevensExact(S = SLOTS.sevens) {
  const col = S.strips.map(s => s.map((_, i) => window3(s, i)));
  const wheel = avg(S.wheel);
  const single = c => {
    const own = [...new Set(c.filter(x => x !== 'wild'))];
    return own.length < 2 ? own[0] || 'wild' : null;
  };
  const isFull = g => {
    const f = g.map(single);
    return f.every(Boolean) && new Set(f.filter(x => x !== 'wild')).size < 2;
  };
  const worth = g => sevensWins(S, g).reduce((a, w) => a + w.pay, 0) * (isFull(g) ? wheel : 1);
  let total = 0;
  let hits = 0;
  let again = 0;
  let fulls = 0;
  const n = col[0].length * col[1].length * col[2].length;
  for (const a of col[0])
    for (const b of col[1])
      for (const c of col[2]) {
        const g = [a, b, c];
        const spare = respins(S, g);
        if (spare < 0) {
          const w = worth(g);
          total += w;
          hits += w > 0;
          fulls += isFull(g);
          continue;
        }
        again++;
        for (const d of col[spare]) {
          const h = [...g];
          h[spare] = d;
          const w = worth(h);
          total += w / col[spare].length;
          hits += (w > 0) / col[spare].length;
          fulls += isFull(h) / col[spare].length;
        }
      }
  return { rtp: total / n, hit: hits / n, respin: again / n, full: fulls / n };
}
/** Lines don't affect each other's average, so one line over every mix of symbols gives the return. */
export function vaultExact(S = SLOTS.vault) {
  const odds = S.strips.map(s => S.symbols.map(x => [x, s.filter(y => y === x).length / s.length]).filter(x => x[1]));
  let line = 0;
  const walk = (run, p) => {
    if (run.length === 5) line += p * linePay(S, run).pay;
    else for (const [x, q] of odds[run.length]) walk([...run, x], p * q);
  };
  walk([], 1);
  // doors: how many show on each reel, over every stop
  let doors = [1];
  for (const s of S.strips) {
    const mine = [0, 0, 0, 0];
    s.forEach((_, i) => mine[window3(s, i).filter(x => x === S.scatter).length]++);
    const next = Array(doors.length + 3).fill(0);
    doors.forEach((p, i) => mine.forEach((m, j) => (next[i + j] += (p * m) / s.length)));
    doors = next;
  }
  const open = doors.slice(3).reduce((a, b) => a + b, 0);
  // expected free spins, with the ceiling on extra ones, by following every number of spins left and given
  const F = S.free;
  let state = new Map([[`${F.spins},${F.spins}`, 1]]);
  let spins = 0;
  while (state.size) {
    const next = new Map();
    for (const [k, p] of state) {
      const [left, given] = k.split(',').map(Number);
      if (!left || p < 1e-18) continue;
      spins += p;
      const go = (l, g, q) => next.set(`${l},${g}`, (next.get(`${l},${g}`) || 0) + q);
      const more = given < F.most ? Math.min(F.more, F.most - given) : 0;
      go(left - 1 + more, given + more, p * open);
      go(left - 1, given, p * (1 - open));
    }
    state = next;
  }
  const gift = F.pays[0] * doors[3] + F.pays[1] * doors[4] + F.pays[2] * doors.slice(5).reduce((a, b) => a + b, 0);
  const free = open * spins * line * avg(S.dial);
  return { rtp: line + gift + free, line, gift, free, open, spins };
}
export function simulate(id, n, seed = 'slots') {
  const rnd = quick(seed, id);
  let total = 0;
  let sq = 0;
  let hits = 0;
  let free = 0;
  let top = 0;
  for (let i = 0; i < n; i++) {
    const r = spin(id, rnd);
    total += r.total;
    sq += r.total ** 2;
    hits += r.total > 0;
    free += r.screens.length > 2 || !!r.hold;
    top = Math.max(top, r.total);
  }
  const rtp = total / n;
  return { rtp, err: Math.sqrt((sq / n - rtp ** 2) / n), hit: hits / n, free: free / n, top };
}
/** Every picture the player is shown has to add up to the payout. */
function addsUp(id, r) {
  let t = 0;
  for (const s of r.screens) {
    const before = t;
    if (s.falls) for (const f of s.falls) t += f.wins.reduce((a, w) => a + w.pay * (w.mult || 1), 0) * (f.mult || 1);
    else t += (s.wins || []).reduce((a, w) => a + w.pay, 0) * (s.mult || 1) * (s.wheel || 1);
    if (s.boost) t = before + (t - before) * s.boost; // the orbs multiply everything the falls won
    if (s.grow) t += s.grow.pay;
    t += s.gift || 0;
  }
  if (r.hold) {
    // the hold is worth every value on the board, and the Grand if it filled
    const all = [...r.screens[0].boxes, ...r.hold.steps.flatMap(x => x.add)];
    t += all.reduce((a, b) => a + b[2], 0) + (r.hold.full ? SLOTS[id].hold.grand : 0);
    if (new Set(all.map(b => b[0] * 10 + b[1])).size !== all.length) return false;
    if (r.hold.full !== (all.length === 15)) return false;
  }
  return r.capped || Math.abs(t - r.total) < 1e-6;
}
const near = (a, b, by) => Math.abs(a - b) <= by;

const seven = sevensExact();
check(near(seven.rtp, 0.964, 0.0006), `Ember Sevens returns ${pc(seven.rtp)} exactly, over every stop of every reel`);
const v = vaultExact();
check(near(v.rtp, 0.965, 0.0006), `Midnight Vault returns ${pc(v.rtp)} exactly, ${pc(v.free)} of it from free spins`);
// abyss.c played 2,500,000,000 drops of this table for 96.4157% (give or take 0.0147%)
const ABYSS = 0.964157;
// more.c played these for the returns below. The numbers in brackets are how far off each could be
const load = f => JSON.parse(readFileSync(new URL(f, import.meta.url)));
const BIG = load('more.json');
// and new.c played these two, 2.7 billion spins between them
const NEW = load('new.json');
const runs = {
  sevens: [4e5, seven.rtp],
  vault: [6e5, v.rtp],
  abyss: [4e5, ABYSS],
  ...Object.fromEntries(Object.entries({ ...BIG.spin, ...NEW.spin }).map(([id, r]) => [id, [2e5, r.return]])),
};
for (const [id, [n, want]] of Object.entries(runs)) {
  const r = simulate(id, n);
  check(
    near(r.rtp, want, 4 * r.err),
    `${id} played ${n.toLocaleString('en-GB')} times returns ${pc(r.rtp)}, give or take ${pc(r.err)}`,
  );
}
const table = JSON.stringify([SLOTS.abyss.weights, SLOTS.abyss.pays, SLOTS.abyss.depth, SLOTS.abyss.free, SLOT_CAP]);
check(
  sha256hex(table).slice(0, 12) === 'fc24207ed3ea',
  'Abyss still has the pay table those billions of drops were played on',
);
for (const [file, want, what] of [
  ['more-table.mjs', BIG.table, 'Fox Storm, Iron Rush and Wyrmhold still have'],
  ['new-table.mjs', NEW.table, 'Tomb of Khepri and Thunderhall still have'],
]) {
  const header = execFileSync(process.execPath, [fileURLToPath(new URL(file, import.meta.url))], { encoding: 'utf8' });
  check(sha256hex(header).slice(0, 12) === want, `${what} the numbers those billions were played on`);
}
for (const [id, want] of [
  ['vault', v.free / v.open / SLOTS.vault.buy],
  ['abyss', 0.95473], // abyss.c bought it 30,000,000 times, give or take 0.025%
  ...Object.entries({ ...BIG.buy, ...NEW.buy }).map(([id, r]) => [id, r.return]),
]) {
  const n = 40000;
  const rnd = quick('buy', id);
  let t = 0;
  let sq = 0;
  for (let i = 0; i < n; i++) {
    const w = spin(id, rnd, true).total / SLOTS[id].buy;
    t += w;
    sq += w * w;
  }
  const rtp = t / n;
  const err = Math.sqrt((sq / n - rtp ** 2) / n);
  check(
    near(rtp, want, 4 * err),
    `Buying the feature on ${id} returns ${pc(rtp)}, give or take ${pc(err)}, against ${pc(want)}`,
  );
}
let odd = 0;
let small = 0;
for (const id of Object.keys(SLOTS))
  for (let n = 0; n < 12000; n++) {
    const r = spin(id, stream('sum', id, n), n % 4 === 0);
    if (!addsUp(id, r)) odd++;
    if (id === 'sevens' && r.total && r.total < 1.6 - 1e-9) small++;
    if (r.total > SLOT_CAP) odd++;
  }
check(odd === 0, 'What the reels show adds up to the payout on 96,000 spins');
check(small === 0, 'Every win on Ember Sevens is at least 1.6 times the bet');
const strips = Object.values(SLOTS).filter(s => s.strips);
check(
  strips.every(s => s.strips.length === s.reels && s.strips.flat().every(x => s.symbols.includes(x))),
  'Every symbol on every reel exists',
);
console.log(bad ? `${bad} slot checks failed` : 'All slot checks passed');
process.exit(bad ? 1 : 0);

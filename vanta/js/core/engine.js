/* Game maths. No DOM in here, so tests/odds.mjs can check every payout. */

// ---- SHA-256 / HMAC (synchronous, so a round never waits on a promise) ----
const K = (() => {
  const out = [],
    frac = x => ((x - Math.floor(x)) * 4294967296) >>> 0;
  for (let n = 2; out.length < 64; n++) {
    let prime = true;
    for (let d = 2; d * d <= n; d++)
      if (n % d === 0) {
        prime = false;
        break;
      }
    if (prime) out.push([frac(Math.cbrt(n)), frac(Math.sqrt(n))]);
  }
  return out;
})();
const KC = Uint32Array.from(K, k => k[0]);
const H0 = Uint32Array.from(K.slice(0, 8), k => k[1]);
const rotr = (x, n) => (x >>> n) | (x << (32 - n));

export function sha256(bytes) {
  const len = bytes.length,
    total = (((len + 8) >> 6) << 6) + 64;
  const buf = new Uint8Array(total),
    view = new DataView(buf.buffer);
  buf.set(bytes);
  buf[len] = 0x80;
  view.setUint32(total - 4, (len * 8) >>> 0);
  const h = Uint32Array.from(H0),
    w = new Uint32Array(64);
  for (let off = 0; off < total; off += 64) {
    for (let i = 0; i < 16; i++) w[i] = view.getUint32(off + i * 4);
    for (let i = 16; i < 64; i++) {
      const p = w[i - 15],
        q = w[i - 2];
      w[i] = w[i - 16] + w[i - 7] + (rotr(p, 7) ^ rotr(p, 18) ^ (p >>> 3)) + (rotr(q, 17) ^ rotr(q, 19) ^ (q >>> 10));
    }
    const v = Array.from(h);
    for (let i = 0; i < 64; i++) {
      const [a, b, c, , e, f, g] = v;
      const t1 = (v[7] + (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) + ((e & f) ^ (~e & g)) + KC[i] + w[i]) >>> 0;
      const t2 = ((rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) >>> 0;
      v.pop();
      v.unshift((t1 + t2) >>> 0);
      v[4] = (v[4] + t1) >>> 0;
    }
    for (let i = 0; i < 8; i++) h[i] += v[i];
  }
  const out = new Uint8Array(32),
    ov = new DataView(out.buffer);
  h.forEach((x, i) => ov.setUint32(i * 4, x));
  return out;
}
const enc = new TextEncoder();
const hex = b => Array.from(b, x => x.toString(16).padStart(2, '0')).join('');
export const sha256hex = s => hex(sha256(enc.encode(s)));
export function hmac(key, message) {
  let k = enc.encode(key);
  if (k.length > 64) k = sha256(k);
  const m = enc.encode(message),
    inner = new Uint8Array(64 + m.length).fill(0x36, 0, 64),
    outer = new Uint8Array(96).fill(0x5c, 0, 64);
  k.forEach((b, i) => {
    inner[i] ^= b;
    outer[i] ^= b;
  });
  inner.set(m, 64);
  outer.set(sha256(inner), 64);
  return sha256(outer);
}
export function randomSeed() {
  return hex(crypto.getRandomValues(new Uint8Array(32)));
}

/** Endless stream of numbers in [0,1) fixed by (server seed, client seed, round number). */
export function stream(server, client, nonce) {
  let block = -1,
    buf = null,
    i = 8;
  return () => {
    if (i === 8) {
      buf = new DataView(hmac(server, `${client}:${nonce}:${++block}`).buffer);
      i = 0;
    }
    return buf.getUint32(i++ * 4) / 4294967296;
  };
}

// ---- helpers ----
export const RTP = 0.99;
const floor2 = x => Math.floor(x * 100 + 1e-9) / 100;
export const choose = (n, k) => {
  if (k < 0 || k > n) return 0;
  let r = 1;
  for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i;
  return r;
};
export function sample(rnd, size, count) {
  const a = Array.from({ length: size }, (_, i) => i);
  for (let i = 0; i < count; i++) {
    const j = i + Math.floor(rnd() * (size - i));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a.slice(0, count);
}

// ---- Dice: 0.00 to 99.99 ----
export const dice = {
  chance: (target, over) => (over ? 99.99 - target : target),
  mult: (target, over) => Math.floor(990000 / dice.chance(target, over) + 1e-6) / 10000,
  roll: rnd => Math.floor(rnd() * 10000) / 100,
  wins: (roll, target, over) => (over ? roll > target : roll < target),
};

// ---- Limbo and Crash share one curve: P(result >= x) = 0.99 / x ----
export const curvePoint = rnd => Math.min(1e6, Math.max(1, floor2(RTP / (1 - rnd()))));

// ---- Mines ----
export const minesMult = (mines, found) => (found ? floor2((RTP * choose(25, found)) / choose(25 - mines, found)) : 1);

// ---- Hi-Lo: ranks 1 (ace) to 13 (king), any suit ----
export const hilo = {
  options(rank) {
    if (rank === 1)
      return [
        { key: 'high', label: 'Higher', n: 12 },
        { key: 'same', label: 'Same', n: 1 },
      ];
    if (rank === 13)
      return [
        { key: 'same', label: 'Same', n: 1 },
        { key: 'low', label: 'Lower', n: 12 },
      ];
    return [
      { key: 'high', label: 'Higher or same', n: 14 - rank },
      { key: 'low', label: 'Lower or same', n: rank },
    ];
  },
  wins(from, to, key) {
    if (key === 'same') return to === from;
    if (key === 'high') return from === 1 ? to > 1 : to >= from;
    return from === 13 ? to < 13 : to <= from;
  },
  step: n => (RTP * 13) / n,
};

// ---- Cards: every card is an even 1 in 52 draw ----
export const card = rnd => {
  const n = Math.floor(rnd() * 52);
  return { r: (n % 13) + 1, s: Math.floor(n / 13) };
};

// ---- Roulette: single zero ----
export const WHEEL = [
  0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7,
  28, 12, 35, 3, 26,
];
export const REDS = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
export function roulettePays(key, n) {
  // total returned per 1 staked
  if (/^\d+$/.test(key)) return +key === n ? 36 : 0;
  if (n === 0) return 0;
  switch (key) {
    case 'red':
      return REDS.has(n) ? 2 : 0;
    case 'black':
      return REDS.has(n) ? 0 : 2;
    case 'odd':
      return n % 2 ? 2 : 0;
    case 'even':
      return n % 2 ? 0 : 2;
    case 'low':
      return n <= 18 ? 2 : 0;
    case 'high':
      return n > 18 ? 2 : 0;
  }
  const i = +key.slice(1);
  if (key[0] === 'd') return Math.ceil(n / 12) === i ? 3 : 0;
  return ((n - 1) % 3) + 1 === i ? 3 : 0; // c1, c2, c3
}

// ---- Baccarat ----
const pip = c => (c.r > 9 ? 0 : c.r);
export const bacTotal = h => h.reduce((a, c) => a + pip(c), 0) % 10;
export function baccarat(next) {
  const player = [next()],
    banker = [next()];
  player.push(next());
  banker.push(next());
  const p = bacTotal(player),
    b = bacTotal(banker);
  if (p < 8 && b < 8) {
    if (p <= 5) {
      const third = next();
      player.push(third);
      const t = pip(third);
      if (
        b <= 2 ||
        (b === 3 && t !== 8) ||
        (b === 4 && t >= 2 && t <= 7) ||
        (b === 5 && t >= 4 && t <= 7) ||
        (b === 6 && (t === 6 || t === 7))
      )
        banker.push(next());
    } else if (b <= 5) banker.push(next());
  }
  const P = bacTotal(player),
    B = bacTotal(banker);
  return { player, banker, P, B, winner: P > B ? 'player' : B > P ? 'banker' : 'tie' };
}
export function baccaratPays(side, winner) {
  if (side === winner) return { player: 2, banker: 1.95, tie: 9 }[side];
  return winner === 'tie' && side !== 'tie' ? 1 : 0;
}

// ---- Blackjack ----
export function bjValue(hand) {
  let total = 0,
    aces = 0;
  for (const c of hand) {
    total += c.r === 1 ? 11 : Math.min(10, c.r);
    if (c.r === 1) aces++;
  }
  while (total > 21 && aces) {
    total -= 10;
    aces--;
  }
  return { total, soft: aces > 0 };
}
export const isBlackjack = h => h.length === 2 && bjValue(h).total === 21;

// ---- Climbing games: every safe step has the same chance p, and the house edge is taken once ----
export const climb = (p, steps) => (steps ? floor2(RTP / p ** steps) : 1);
export const FLOORS = 8;
export const TOWER = {
  easy: { tiles: 4, bombs: 1 },
  medium: { tiles: 3, bombs: 1 },
  hard: { tiles: 2, bombs: 1 },
  expert: { tiles: 3, bombs: 2 },
  master: { tiles: 4, bombs: 3 },
};
export const towerChance = d => (TOWER[d].tiles - TOWER[d].bombs) / TOWER[d].tiles;
export const HEIST = {
  easy: { p: 0.95, gates: 20 },
  medium: { p: 0.85, gates: 15 },
  hard: { p: 0.7, gates: 12 },
  expert: { p: 0.5, gates: 10 },
};
export const FLIPS = 20;

// ---- Wheel: every ten slots add up to 9.9, which is a 99% return ----
const LOW = [1.4, 1.2, 0, 1.2, 1.4, 1.2, 0.5, 1.2, 1.4, 0.4],
  MID = [0, 1.5, 0, 2, 0, 1.5, 0, 3, 0, 1.9],
  MID_5 = [0, 1.5, 0, 1.5, 0, 5.4, 0, 1.5, 0, 0],
  MID_8 = [0, 0, 1.5, 0, 0, 8.4, 0, 0, 0, 0];
export function wheelSlots(risk, count) {
  if (risk === 'high') return Array.from({ length: count }, (_, i) => (i ? 0 : Math.round(RTP * count * 10) / 10));
  if (risk === 'low') return Array.from({ length: count }, (_, i) => LOW[i % 10]);
  return [MID, MID_5, MID, MID_8, MID].slice(0, count / 10).flat();
}

// ---- Video poker: jacks or better, 9/6 pay table ----
export const POKER = {
  'Royal flush': 800,
  'Straight flush': 50,
  'Four of a kind': 25,
  'Full house': 9,
  Flush: 6,
  Straight: 4,
  'Three of a kind': 3,
  'Two pair': 2,
  'Jacks or better': 1,
};
export const RANKS = ['', 'ace', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'jack', 'queen', 'king'];
export const deckCard = n => ({ r: (n % 13) + 1, s: Math.floor(n / 13) });
export function pokerHand(cards) {
  const count = new Map();
  cards.forEach(c => count.set(c.r, (count.get(c.r) || 0) + 1));
  const groups = [...count.values()].sort((a, b) => b - a),
    ranks = [...count.keys()].sort((a, b) => a - b);
  const flush = cards.every(c => c.s === cards[0].s),
    five = ranks.length === 5,
    royal = five && ranks[0] === 1 && ranks[1] === 10,
    straight = royal || (five && ranks[4] - ranks[0] === 4);
  if (flush && royal) return 'Royal flush';
  if (flush && straight) return 'Straight flush';
  if (groups[0] === 4) return 'Four of a kind';
  if (groups[0] === 3 && groups[1] === 2) return 'Full house';
  if (flush) return 'Flush';
  if (straight) return 'Straight';
  if (groups[0] === 3) return 'Three of a kind';
  if (groups[0] === 2 && groups[1] === 2) return 'Two pair';
  return [...count].some(([r, n]) => n === 2 && (r === 1 || r > 10)) ? 'Jacks or better' : null;
}

// ---- Plinko and Keno pay tables (built by tests/make-tables.mjs, checked by tests/odds.mjs) ----
export { PLINKO, KENO } from './tables.js';

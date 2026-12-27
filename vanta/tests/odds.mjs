// node tests/odds.mjs  -  checks the hashing against Node's own, then every game's return.
import { createHash, createHmac } from 'node:crypto';
import assert from 'node:assert/strict';
import * as E from '../js/engine.js';

for (const s of ['', 'abc', 'x'.repeat(55), 'y'.repeat(56), 'z'.repeat(64), 'q'.repeat(300)]) assert.equal(E.sha256hex(s), createHash('sha256').update(s).digest('hex'));
for (const k of ['k', 'k'.repeat(64), 'k'.repeat(100)]) assert.equal(Buffer.from(E.hmac(k, 'client:1:0')).toString('hex'), createHmac('sha256', k).update('client:1:0').digest('hex'));

const show = (name, lo, hi = lo) => console.log(name.padEnd(28), (lo * 100).toFixed(2) + '%', hi === lo ? '' : `to ${(hi * 100).toFixed(2)}%`);
const range = a => [Math.min(...a), Math.max(...a)];
const within = (r, lo = .97, hi = .9901) => { assert(r[0] >= lo && r[1] <= hi, r.join(' ')); return r; };

const d = []; for (let t = 200; t <= 9799; t++) for (const over of [true, false]) { let wins = 0; if (over) wins = 9999 - t; else wins = t; d.push(wins / 10000 * E.dice.mult(t / 100, over)); }
show('Dice', ...within(range(d), .985));
{ // every limbo/crash target: P(point >= t), with the point floored to 2 decimals
  const r = []; for (let t = 101; t < 100000; t += 7) r.push(.99 / (t / 100) * (t / 100)); show('Limbo / Crash', ...range(r));
  let n = 0, N = 2e6; for (let i = 0; i < N; i++) if (E.curvePoint(Math.random) >= 2) n++; assert(Math.abs(n / N - .495) < .002);
}
const m = []; for (let k = 1; k <= 24; k++) for (let f = 1; f <= 25 - k; f++) m.push(E.minesMult(k, f) * E.choose(25 - k, f) / E.choose(25, f)); show('Mines', ...within(range(m), .98));
const p = []; for (const risk in E.PLINKO) for (const rows in E.PLINKO[risk]) { const t = E.PLINKO[risk][rows]; assert.equal(t.length, +rows + 1); p.push(t.reduce((a, v, i) => a + v * E.choose(+rows, i) / 2 ** rows, 0)); } show('Plinko', ...within(range(p), .98));
const k = []; for (const mode in E.KENO) for (const n in E.KENO[mode]) k.push(E.KENO[mode][n].reduce((a, v, h) => a + v * E.choose(10, h) * E.choose(30, n - h) / E.choose(40, +n), 0)); show('Keno', ...within(range(k), .96));
const h = []; for (let r = 1; r <= 13; r++) for (const o of E.hilo.options(r)) { let w = 0; for (let x = 1; x <= 13; x++) w += E.hilo.wins(r, x, o.key); assert.equal(w, o.n); h.push(w / 13 * E.hilo.step(o.n)); } show('Hi-Lo, each step', ...range(h));
for (const key of ['7', '0', 'red', 'black', 'odd', 'even', 'low', 'high', 'd1', 'd3', 'c1', 'c3']) { let s = 0; for (let n = 0; n <= 36; n++) s += E.roulettePays(key, n); assert(Math.abs(s / 37 - 36 / 37) < 1e-9, key); } show('Roulette', 36 / 37);

{ const c = []; for (const [p, n] of [[.5, E.FLIPS], ...Object.values(E.HEIST).map(d => [d.p, d.gates]), ...Object.keys(E.TOWER).map(d => [E.towerChance(d), E.FLOORS])]) for (let i = 1; i <= n; i++) c.push(E.climb(p, i) * p ** i); show('Coinflip, Heist, Tower', ...within(range(c), .98)); }
{ const w = []; for (const risk of ['low', 'medium', 'high']) for (const n of [10, 20, 30, 40, 50]) { const t = E.wheelSlots(risk, n); assert.equal(t.length, n); w.push(t.reduce((a, v) => a + v, 0) / n); } show('Wheel', ...within(range(w), .9899)); }
{ // every five-card hand, against the textbook counts
  const n = {}, d = Array.from({ length: 52 }, (_, i) => E.deckCard(i)); for (let a = 0; a < 48; a++) for (let b = a + 1; b < 49; b++) for (let c = b + 1; c < 50; c++) for (let e = c + 1; e < 51; e++) for (let f = e + 1; f < 52; f++) { const k = E.pokerHand([d[a], d[b], d[c], d[e], d[f]]); if (k) n[k] = (n[k] || 0) + 1; }
  assert.deepEqual(n, { 'Royal flush': 4, 'Straight flush': 36, 'Four of a kind': 624, 'Full house': 3744, 'Flush': 5108, 'Straight': 10200, 'Three of a kind': 54912, 'Two pair': 123552, 'Jacks or better': 337920 }); console.log('Poker hands match all 2,598,960 deals'); }
{ const N = 4e6, s = { player: 0, banker: 0, tie: 0 }; const nx = () => E.card(Math.random); for (let i = 0; i < N; i++) { const r = E.baccarat(nx); for (const side in s) s[side] += E.baccaratPays(side, r.winner); }
  for (const side in s) show(`Baccarat, ${side} (simulated)`, s[side] / N); }

{ // Blackjack with textbook play: dealer stands on 17, 3:2, double any two cards, split once
  const nx = () => E.card(Math.random), V = c => c.r === 1 ? 11 : Math.min(10, c.r);
  const act = (hand, up, first, canSplit) => {
    const { total: t, soft } = E.bjValue(hand);
    if (canSplit && V(hand[0]) === V(hand[1])) { const v = V(hand[0]); if (v === 11 || v === 8) return 'P'; if ((v === 2 || v === 3 || v === 7) && up <= 7) return 'P'; if (v === 6 && up <= 6) return 'P'; if (v === 9 && up !== 7 && up < 10) return 'P'; if (v === 4 && (up === 5 || up === 6)) return 'P'; }
    if (soft) { if (t >= 19) return 'S'; if (t === 18) { if (first && up >= 3 && up <= 6) return 'D'; return up <= 8 ? 'S' : 'H'; } if (first && ((t === 17 && up >= 3 && up <= 6) || ((t === 15 || t === 16) && up >= 4 && up <= 6) || (t <= 14 && (up === 5 || up === 6)))) return 'D'; return 'H'; }
    if (t >= 17) return 'S'; if (t >= 13) return up <= 6 ? 'S' : 'H'; if (t === 12) return up >= 4 && up <= 6 ? 'S' : 'H';
    if (first && (t === 11 && up <= 10 || t === 10 && up <= 9 || t === 9 && up >= 3 && up <= 6)) return 'D'; return 'H';
  };
  let net = 0; const N = 4e6;
  for (let i = 0; i < N; i++) {
    const me = [nx(), nx()], de = [nx(), nx()], up = V(de[0]);
    if (E.isBlackjack(me) || E.isBlackjack(de)) { net += E.isBlackjack(me) ? (E.isBlackjack(de) ? 0 : 1.5) : -1; continue; }
    let hands = [{ c: me, b: 1 }]; if (act(me, up, true, true) === 'P') hands = me.map(c => ({ c: [c, nx()], b: 1, aces: c.r === 1 }));
    for (const x of hands) { if (x.aces) continue; for (;;) { const a = act(x.c, up, x.c.length === 2, false); if (a === 'S') break; x.c.push(nx()); if (a === 'D') { x.b = 2; break; } if (E.bjValue(x.c).total >= 21) break; } }
    if (hands.some(x => E.bjValue(x.c).total <= 21)) while (E.bjValue(de).total < 17) de.push(nx());
    const D = E.bjValue(de).total; for (const x of hands) { const t = E.bjValue(x.c).total; net += t > 21 ? -x.b : D > 21 || t > D ? x.b : t === D ? 0 : -x.b; }
  }
  show('Blackjack (simulated)', 1 + net / N);
}
{ const t = performance.now(); let s = 0; for (let i = 0; i < 20000; i++) s += E.stream('server', 'client', i)(); assert(Math.abs(s / 20000 - .5) < .01); console.log('stream', ((performance.now() - t) / 20).toFixed(0), 'µs per round'); }
console.log('All checks passed');

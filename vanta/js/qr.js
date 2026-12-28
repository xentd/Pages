/* Draws a QR code as an SVG path: byte mode, level M, versions 1 to 6. That covers 106 characters, plenty for an address. */
import { h } from './ui.js';

const EXP = new Uint8Array(512);
const LOG = new Uint8Array(256);
for (let i = 0, x = 1; i < 255; i++) {
  EXP[i] = EXP[i + 255] = x;
  LOG[x] = i;
  x = (x << 1) ^ (x & 128 ? 0x11d : 0);
}
const mul = (a, b) => (a && b ? EXP[LOG[a] + LOG[b]] : 0);
/** Reed-Solomon check bytes. */
function check(data, n) {
  let gen = [1];
  for (let i = 0; i < n; i++) {
    const next = Array(gen.length + 1).fill(0);
    gen.forEach((g, j) => {
      next[j] ^= g;
      next[j + 1] ^= mul(g, EXP[i]);
    });
    gen = next;
  }
  const rest = [...data, ...Array(n).fill(0)];
  for (let i = 0; i < data.length; i++) {
    const k = rest[i];
    if (k) gen.forEach((g, j) => (rest[i + j] ^= mul(g, k)));
  }
  return rest.slice(data.length);
}
// [data bytes in each block, blocks, check bytes in each block]
const SIZES = [
  [16, 1, 10],
  [28, 1, 16],
  [44, 1, 26],
  [32, 2, 18],
  [43, 2, 24],
  [27, 4, 16],
];
/** The code as rows of true and false. */
export function qrGrid(text) {
  const bytes = [...new TextEncoder().encode(text)];
  const v = SIZES.findIndex(([d, b]) => d * b >= bytes.length + 2) + 1;
  if (!v) throw new RangeError('Too long for this QR code');
  const [per, blocks, ecc] = SIZES[v - 1];
  const bits = [];
  const put = (n, len) => {
    for (let i = len - 1; i >= 0; i--) bits.push((n >> i) & 1);
  };
  put(4, 4);
  put(bytes.length, 8);
  bytes.forEach(b => put(b, 8));
  const room = per * blocks * 8;
  put(0, Math.min(4, room - bits.length));
  while (bits.length % 8) bits.push(0);
  for (let pad = 0xec; bits.length < room; pad ^= 0xec ^ 0x11) put(pad, 8);
  const words = Array.from({ length: per * blocks }, (_, i) => parseInt(bits.slice(i * 8, i * 8 + 8).join(''), 2));
  const data = Array.from({ length: blocks }, (_, b) => words.slice(b * per, (b + 1) * per));
  const extra = data.map(d => check(d, ecc));
  const all = [];
  for (let i = 0; i < per; i++) data.forEach(d => all.push(d[i]));
  for (let i = 0; i < ecc; i++) extra.forEach(d => all.push(d[i]));

  const n = 17 + 4 * v;
  const m = Array.from({ length: n }, () => Array(n).fill(null)); // null is still free for data
  const set = (r, c, on) => r >= 0 && c >= 0 && r < n && c < n && (m[r][c] = !!on);
  const finder = (r, c) => {
    for (let i = -1; i < 8; i++)
      for (let j = -1; j < 8; j++) {
        const d = Math.max(Math.abs(i - 3), Math.abs(j - 3));
        set(r + i, c + j, d !== 2 && d < 4);
      }
  };
  finder(0, 0);
  finder(0, n - 7);
  finder(n - 7, 0);
  if (v > 1)
    for (let i = -2; i < 3; i++)
      for (let j = -2; j < 3; j++) set(n - 7 + i, n - 7 + j, Math.max(Math.abs(i), Math.abs(j)) !== 1);
  for (let i = 8; i < n - 8; i++) (set(6, i, i % 2 === 0), set(i, 6, i % 2 === 0));
  // level M with mask 0, and its error check
  const bit = i => (0x5412 >> i) & 1;
  for (let i = 0; i < 6; i++) set(i, 8, bit(i));
  set(7, 8, bit(6));
  set(8, 8, bit(7));
  set(8, 7, bit(8));
  for (let i = 9; i < 15; i++) set(8, 14 - i, bit(i));
  for (let i = 0; i < 8; i++) set(8, n - 1 - i, bit(i));
  for (let i = 8; i < 15; i++) set(n - 15 + i, 8, bit(i));
  set(n - 8, 8, 1);
  let at = 0;
  for (let c = n - 1; c > 0; c -= 2) {
    if (c === 6) c--;
    for (let k = 0; k < n; k++)
      for (let j = 0; j < 2; j++) {
        const x = c - j;
        const up = ((c + 1) & 2) === 0;
        const y = up ? n - 1 - k : k;
        if (m[y][x] !== null) continue;
        const on = at < all.length * 8 ? (all[at >> 3] >> (7 - (at & 7))) & 1 : 0;
        at++;
        m[y][x] = !!(on ^ ((x + y) % 2 === 0 ? 1 : 0));
      }
  }
  return m;
}
export function qr(text, label) {
  const g = qrGrid(text);
  const d = g.flatMap((row, y) => row.flatMap((on, x) => (on ? [`M${x + 2} ${y + 2}h1v1h-1z`] : []))).join('');
  const n = g.length + 4;
  const box = h('div.qr', { role: 'img', 'aria-label': label });
  box.innerHTML = `<svg viewBox="0 0 ${n} ${n}" shape-rendering="crispEdges" aria-hidden="true"><path fill="#fff" d="M0 0h${n}v${n}H0z"/><path fill="#0a0c12" d="${d}"/></svg>`;
  return box;
}

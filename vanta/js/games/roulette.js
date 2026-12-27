import { WHEEL, REDS, roulettePays } from '../engine.js';
import { h, calm } from '../ui.js';
import { sfx, loop } from '../sound.js';
import { spots } from './spots.js';
const hue = n => (n === 0 ? 'g' : REDS.has(n) ? 'r' : 'k'),
  A = (Math.PI * 2) / 37,
  TAU = Math.PI * 2;
export default {
  id: 'roulette',
  name: 'Roulette',
  edge: '2.70%',
  rtp: '97.3%',
  glow: '#0fa65a',
  chips: true,
  size: 'tall',
  how: [
    'Choose a chip, then tap the table to place it. Tap again to add more.',
    'A single number pays 35 to 1, dozens and columns 2 to 1, and the rest 1 to 1.',
    'There is one green zero. Every bet has the same 2.7% house edge.',
  ],
  replay: r => `Landed on ${Math.floor(r() * 37)}`,
  create(c) {
    const s = spots(c),
      S = c.view({ shadow: 5, sun: [-4, 9, 4] }),
      V = c.V.scenes.roulette(S, WHEEL, hue),
      grid = h('div.rg'),
      badge = h('div.landed', { hidden: true });
    let rot = 0,
      ang = 0.6;
    c.scene.append(h('div.lay.roul', h('div.wheelrow', S.el, badge), grid));
    V.set(rot, ang, 1);
    const cell = (k, text, row, col, cls = '', label) => {
      const e = s.spot(k, 'button.cl' + cls, { 'aria-label': label || text }, h('span', text));
      e.style.gridRow = row;
      e.style.gridColumn = col;
      grid.append(e);
    };
    cell('0', '0', '1 / 4', '1', '.z');
    for (let n = 1; n <= 36; n++) cell(String(n), String(n), 3 - ((n - 1) % 3), Math.ceil(n / 3) + 1, '.' + hue(n));
    for (let i = 1; i <= 3; i++) {
      cell('c' + i, '2:1', 4 - i, 14, '.col2', `Column ${i}, pays 2 to 1`);
      cell('d' + i, `${i * 12 - 11} to ${i * 12}`, 4, `${i * 4 - 2} / span 4`);
    }
    [
      ['low', '1–18'],
      ['even', 'Even'],
      ['red', 'Red', '.r'],
      ['black', 'Black', '.k'],
      ['odd', 'Odd'],
      ['high', '19–36'],
    ].forEach(([k, t, q], i) => cell(k, t, 5, `${i * 2 + 2} / span 2`, q));
    s.paint();
    if (!calm())
      S.on(dt => {
        if (!S.busy) {
          rot += dt * 0.16;
          ang += dt * 0.16;
          V.set(rot, ang, 1);
        }
      });
    return {
      opts: s.opts,
      lock: s.lock,
      async primary() {
        if (!s.total()) return null;
        const r = await c.open(s.total(), { bets: Object.fromEntries(s.bets) });
        if (!r) return null;
        c.lock(true);
        c.main('Spinning', { disabled: true });
        s.mark(() => false);
        badge.hidden = true;
        V.win(false);
        sfx('bet');
        S.busy = true;
        const n = Math.floor(r.rnd() * 37),
          r0 = rot % TAU,
          r1 = r0 + 6.6,
          b0 = ang % TAU;
        let b1 = r1 + WHEEL.indexOf(n) * A;
        while (b1 > b0 - 31) b1 -= TAU;
        const roll = loop('roll');
        let q = 0;
        await S.tween(
          calm() ? 1 : 5200,
          t => {
            const e = 1 - (1 - t) ** 2.6,
              d = Math.min(1, Math.max(0, (t - 0.6) / 0.32));
            rot = r0 + (r1 - r0) * e;
            ang = b0 + (b1 - b0) * e;
            V.set(rot, ang, d);
            roll.set(0.55 + (1 - t) * 0.7, d > 0 ? 0.5 * (1 - d) : 0.75 * (1 - t * 0.5));
            const k = Math.floor(d * 7);
            if (k !== q) {
              q = k;
              sfx('ball', k);
            }
          },
          x => x,
        );
        roll.stop();
        S.busy = false;
        rot = r1;
        ang = b1;
        badge.textContent = n;
        badge.className = 'landed ' + hue(n);
        badge.hidden = false;
        let pay = 0;
        s.bets.forEach((v, k) => {
          pay += v * roulettePays(k, n);
        });
        V.win(pay > r.bet, '#ffe0a0');
        c.trail(String(n), hue(n));
        c.finish(r, pay, `Landed on ${n} ${{ g: 'green', r: 'red', k: 'black' }[hue(n)]}`);
        c.lock(false);
        s.mark(k => roulettePays(k, n) > 0);
        return null;
      },
    };
  },
};

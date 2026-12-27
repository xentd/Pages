import { minesMult, sample } from '../engine.js';
import { h, field, range, times, amt, figures } from '../ui.js';
import { sfx } from '../sound.js';
import { board } from './board.js';
export default {
  id: 'mines',
  name: 'Mines',
  edge: '1.00% to 1.72%',
  rtp: '99%',
  glow: '#e8274a',
  size: 'tall',
  how: [
    'Choose how many mines to hide, then place your bet.',
    'Each gem you find raises the multiplier. Hit a mine and the bet is lost.',
    'Cash out whenever you like after your first gem.',
  ],
  replay: (r, n) =>
    'Mines on tiles ' +
    sample(r, 25, Math.min(24, Math.max(1, n || 3)))
      .map(x => x + 1)
      .sort((a, b) => a - b)
      .join(', '),
  param: ['Mines', 3],
  create(c) {
    let n = 3,
      R = null,
      bombs,
      got = new Set();
    const { S, T, pads, cells } = board(
        c,
        { cols: 5, rows: 5, face: '#ff8a3d', live: '#ff9a55', open: '#3a1a0a', base: '#6b2c0c', trim: '#ffb27a' },
        i => `Tile ${i + 1}`,
        i => open(i),
      ),
      [trio, set] = figures('Next gem pays', 'Safe chance', 'Gems left');
    c.scene.append(h('div.lay', S.el, trio));
    const [rng, out] = range(1, 24, n, v => {
        if (R) return;
        n = v;
        sfx('notch');
        info();
      }),
      rand = h(
        'button.btn',
        {
          type: 'button',
          disabled: true,
          onclick: () => {
            const free = pads.map((_, i) => i).filter(i => !got.has(i));
            open(free[(Math.random() * free.length) | 0]);
          },
        },
        'Pick a random tile',
      );
    const info = () => {
        const f = R ? got.size : 0,
          l = 25 - n - f;
        set(l ? times(minesMult(n, f + 1)) : 'All found', ((l / (25 - f)) * 100).toFixed(1) + '%', l);
      },
      name = (i, k) => pads[i].setAttribute('aria-label', `Tile ${i + 1}, ${k}`);
    const label = () =>
      got.size
        ? c.main('Cash out ' + amt(Math.round(R.bet * minesMult(n, got.size) * 100) / 100), { cash: true })
        : c.main('Pick a tile', { disabled: true });
    function end(pay, hit) {
      const r = R;
      R = null;
      rand.disabled = true;
      pads.forEach((b, i) => {
        b.disabled = true;
        if (!got.has(i) && i !== hit) {
          const k = bombs.has(i) ? 'mine' : 'gem';
          name(i, k);
          cells[i].show(k, { dim: true, wait: hit == null ? 60 + i * 8 : 260 + i * 10 });
        }
      });
      T.edge(pay && got.size ? '#1fc98b' : '#e8274a');
      c.trail(pay ? times(pay / r.bet) : 'Mine', pay && 'w');
      c.finish(
        r,
        pay,
        pay
          ? !got.size
            ? 'Left before picking, bet returned'
            : `${got.size} gem${got.size > 1 ? 's' : ''} with ${n} mine${n > 1 ? 's' : ''}`
          : `Hit a mine after ${got.size} gem${got.size === 1 ? '' : 's'}`,
        { mute: hit != null },
      );
      c.lock(false);
      c.main('Bet');
      info();
    }
    function open(i) {
      if (!R || got.has(i)) return;
      pads[i].disabled = true;
      if (bombs.has(i)) {
        name(i, 'mine');
        cells[i].show('mine', { hot: true, size: 1.12 });
        T.boom(cells[i]);
        sfx('boom');
        return end(0, i);
      }
      got.add(i);
      name(i, 'gem');
      cells[i].show('gem');
      sfx('gem', got.size);
      info();
      if (got.size === 25 - n) return end(R.bet * minesMult(n, got.size));
      label();
    }
    const cash = () => end(got.size ? R.bet * minesMult(n, got.size) : R.bet);
    info();
    c.main('Bet');
    return {
      opts: [field('Mines', rng, out), rand],
      lock: on => {
        rng.disabled = on;
      },
      destroy: () => {
        if (R) cash();
      },
      async primary() {
        if (R) {
          if (got.size) {
            sfx('cash');
            cash();
          }
          return null;
        }
        const r = c.open();
        if (!r) return null;
        R = r;
        c.lock(true);
        sfx('bet');
        got = new Set();
        bombs = new Set(sample(r.rnd, 25, n));
        T.edge('#ffffff');
        pads.forEach((b, i) => {
          cells[i].clear();
          b.disabled = false;
          b.setAttribute('aria-label', `Tile ${i + 1}`);
        });
        rand.disabled = false;
        info();
        label();
        return null;
      },
    };
  },
};

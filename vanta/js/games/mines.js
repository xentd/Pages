import { minesMult, sample } from '../core/engine.js';
import { h, field, range, times, figures } from '../ui.js';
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
    let n = 3;
    let R = null;
    let got = new Set();
    let taps = Promise.resolve();
    const { S, T, pads, cells } = board(
      c,
      { cols: 5, rows: 5, face: '#ff8a3d', live: '#ff9a55', open: '#3a1a0a', base: '#6b2c0c', trim: '#ffb27a' },
      i => `Tile ${i + 1}`,
      i => tap(i),
    );
    const [trio, set] = figures('Next gem pays', 'Safe chance', 'Gems left');
    c.scene.append(h('div.lay', S.el, trio));
    const [rng, out] = range(1, 24, n, v => {
      if (R) return;
      n = v;
      sfx('notch');
      info();
    });
    const rand = h(
      'button.btn',
      {
        type: 'button',
        disabled: true,
        onclick: () => {
          const free = pads.map((_, i) => i).filter(i => !got.has(i) && !pads[i].disabled);
          if (free.length) tap(free[Math.floor(Math.random() * free.length)]);
        },
      },
      'Pick a random tile',
    );
    const name = (i, k) => pads[i].setAttribute('aria-label', `Tile ${i + 1}, ${k}`);
    const info = () => {
      const found = R ? got.size : 0;
      const left = 25 - n - found;
      set(left ? times(minesMult(n, found + 1)) : 'All found', ((left / (25 - found)) * 100).toFixed(1) + '%', left);
    };
    const label = () =>
      got.size
        ? c.main('Cash out ' + c.money(c.worth(R, minesMult(n, got.size))), { cash: true })
        : c.main('Pick a tile', { disabled: true });

    /** Taps queue up, so quick fingers never lose one while the last is being checked. */
    const tap = i => {
      if (!R || got.has(i)) return;
      pads[i].disabled = true;
      cells[i].lift(-0.1);
      taps = taps.then(() => pick(i));
    };
    async function pick(i) {
      const r = R;
      if (!r || r.over) return;
      if (!(await c.act(r, { a: 'pick', i }))) {
        pads[i].disabled = !!r.over;
        cells[i].lift(0);
        return;
      }
      if (r.view.hit === i) {
        name(i, 'mine');
        cells[i].show('mine', { hot: true, size: 1.12 });
        T.boom(cells[i]);
        sfx('boom');
        return end(i);
      }
      got.add(i);
      name(i, 'gem');
      cells[i].show('gem');
      sfx('gem', got.size);
      if (r.over) return end();
      info();
      label();
    }
    async function cash() {
      const r = R;
      if (!r || !got.size) return;
      c.main('Cashing out', { disabled: true, cash: true });
      await taps;
      if (r.over) return;
      if (!(await c.act(r, { a: 'cash' }))) return label();
      sfx('cash');
      end();
    }
    function end(hit) {
      const r = R;
      R = null;
      rand.disabled = true;
      pads.forEach((b, i) => {
        b.disabled = true;
        if (got.has(i) || i === hit) return;
        const k = r.view.bombs.includes(i) ? 'mine' : 'gem';
        name(i, k);
        cells[i].show(k, { dim: true, wait: hit == null ? 60 + i * 8 : 260 + i * 10 });
      });
      T.edge(r.pay ? '#1fc98b' : '#e8274a');
      c.trail(r.pay ? times(r.pay / r.bet) : 'Mine', r.pay && 'w');
      c.finish(r, { mute: hit != null });
      c.lock(false);
      c.main('Bet');
      info();
    }
    /** Sets the board out for a round, including one that's already under way. */
    function lay(r) {
      R = r;
      n = r.params.mines;
      rng.set(n);
      got = new Set();
      T.edge('#ffffff');
      pads.forEach((b, i) => {
        cells[i].clear();
        b.disabled = false;
        name(i, 'face down');
      });
      r.view.got.forEach(i => {
        got.add(i);
        pads[i].disabled = true;
        name(i, 'gem');
        cells[i].show('gem');
      });
      rand.disabled = false;
      info();
      label();
    }
    info();
    c.main('Bet');
    return {
      opts: [field('Mines', rng, out), rand],
      lock: on => {
        rng.disabled = on;
      },
      resume: lay,
      async primary() {
        if (R) return cash();
        const r = await c.open({ mines: n });
        if (!r) return null;
        c.lock(true);
        sfx('bet');
        lay(r);
        return null;
      },
    };
  },
};

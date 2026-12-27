import { TOWER, FLOORS, towerChance, climb, sample } from '../engine.js';
import { h, seg, times, amt, figures } from '../ui.js';
import { sfx } from '../sound.js';
import { board } from './board.js';
const NAMES = [
    ['easy', 'Easy'],
    ['medium', 'Med'],
    ['hard', 'Hard'],
    ['expert', 'Expert'],
    ['master', 'Master'],
  ],
  plan = (r, d) => Array.from({ length: FLOORS }, () => new Set(sample(r, TOWER[d].tiles, TOWER[d].bombs)));
export default {
  id: 'tower',
  name: 'Tower',
  edge: '1.00% to 1.75%',
  rtp: '99%',
  glow: '#0f9d78',
  fresh: true,
  size: 'tall',
  how: [
    'Pick one tile on each floor, starting at the bottom. A gem takes you up a floor.',
    'Hit a mine and the bet is lost. Cash out after any floor.',
    'Harder levels have fewer safe tiles and much bigger multipliers.',
  ],
  replay: r =>
    'Medium tower, mines from the bottom up: ' +
    plan(r, 'medium')
      .map(s => [...s][0] + 1)
      .join(', '),
  create(c) {
    let d = 'medium',
      R = null,
      bombs = [],
      floor = 0,
      B,
      tags = [];
    const lay = h('div.lay'),
      [trio, set] = figures('Payout now', 'Next floor', 'Floor');
    c.scene.append(lay);
    const mult = n => climb(towerChance(d), n),
      at = (f, k) => (FLOORS - 1 - f) * TOWER[d].tiles + k;
    const info = () => {
      set(
        times(R ? mult(floor) : 1),
        floor < FLOORS ? times(mult((R ? floor : 0) + 1)) : 'Top',
        `${R ? floor : 0} of ${FLOORS}`,
      );
      tags.forEach((e, f) => {
        e.classList.toggle('on', !!R && f === floor);
        e.classList.toggle('past', !!R && f < floor);
      });
      for (let f = 0; f < FLOORS; f++)
        for (let k = 0; k < TOWER[d].tiles; k++) {
          const i = at(f, k),
            cell = B.cells[i],
            on = !!R && f === floor;
          B.pads[i].disabled = !on;
          if (!cell.item) cell.set(on ? 'live' : R ? 'off' : 'idle');
        }
    };
    function build() {
      // the wall is rebuilt when the number of tiles changes
      B?.S.kill();
      B?.pads.forEach(b => b.remove());
      tags.forEach(e => e.remove());
      const n = TOWER[d].tiles,
        W = 5.6,
        w = (W - (n - 1) * 0.13) / n;
      B = board(
        c,
        {
          cols: n,
          rows: FLOORS,
          w,
          h: 0.74,
          gap: 0.13,
          face: '#1b9c88',
          live: '#35d3b8',
          open: '#07332c',
          base: '#0a4a40',
          trim: '#6fe3cf',
          extra: [[-W / 2 - 1.45, 0, 0]],
        },
        i => `Floor ${FLOORS - ((i / n) | 0)}, tile ${(i % n) + 1}`,
        i => step(i % n),
      );
      lay.replaceChildren(B.S.el, trio);
      tags = Array.from({ length: FLOORS }, (_, f) => {
        const e = h('span.floor', times(mult(f + 1))),
          q = B.cells[at(f, 0)];
        B.S.label(e, c.V.V3(-W / 2 - 0.42, q.y, 0), { right: true });
        return e;
      });
      info();
    }
    const lv = seg(NAMES, d, v => {
        if (R) return;
        d = v;
        build();
      }),
      rand = h(
        'button.btn',
        { type: 'button', disabled: true, onclick: () => R && step((Math.random() * TOWER[d].tiles) | 0) },
        'Pick a random tile',
      ),
      name = (f, k, x) => B.pads[at(f, k)].setAttribute('aria-label', `Floor ${f + 1}, tile ${k + 1}, ${x}`);
    const label = () =>
      floor
        ? c.main('Cash out ' + amt(Math.round(R.bet * mult(floor) * 100) / 100), { cash: true })
        : c.main('Pick a tile', { disabled: true });
    function end(pay, hit) {
      const r = R;
      R = null;
      rand.disabled = true;
      bombs.forEach((s, f) => {
        for (let k = 0; k < TOWER[d].tiles; k++) {
          const q = B.cells[at(f, k)];
          B.pads[at(f, k)].disabled = true;
          if (!q.item && !(hit && f === floor && s.has(k) && q.busy)) {
            const x = s.has(k) ? 'mine' : 'gem';
            name(f, k, x);
            q.show(x, { dim: true, wait: (hit ? 240 : 40) + f * 34 });
          }
        }
      });
      B.T.edge(pay && floor ? '#1fc98b' : '#e8274a');
      c.trail(pay ? times(pay / r.bet) : 'Mine', pay && 'w');
      c.finish(
        r,
        pay,
        pay
          ? floor
            ? `Climbed ${floor} floor${floor > 1 ? 's' : ''} (${d})`
            : 'Left before picking, bet returned'
          : `Hit a mine on floor ${floor + 1} (${d})`,
        { mute: hit },
      );
      c.lock(false);
      c.main('Bet');
      set(times(pay ? mult(floor) : 0));
      tags.forEach(e => e.classList.remove('on'));
    }
    function step(k) {
      if (!R) return;
      const q = B.cells[at(floor, k)];
      if (bombs[floor].has(k)) {
        name(floor, k, 'mine');
        q.show('mine', { hot: true, size: 1.1 });
        B.T.boom(q);
        sfx('boom');
        return end(0, true);
      }
      name(floor, k, 'gem');
      q.show('gem');
      floor++;
      sfx('gem', floor * 2);
      info();
      if (floor === FLOORS) return end(R.bet * mult(floor));
      label();
    }
    const cash = () => end(floor ? R.bet * mult(floor) : R.bet);
    build();
    c.main('Bet');
    return {
      opts: [h('div.f', h('span', 'Difficulty'), lv), rand],
      lock: on => lv.lock(on),
      destroy: () => {
        if (R) cash();
      },
      async primary() {
        if (R) {
          if (floor) {
            sfx('cash');
            cash();
          }
          return null;
        }
        const r = c.open();
        if (!r) return null;
        B.cells.forEach(q => q.clear());
        B.pads.forEach((b, i) =>
          b.setAttribute(
            'aria-label',
            `Floor ${FLOORS - ((i / TOWER[d].tiles) | 0)}, tile ${(i % TOWER[d].tiles) + 1}`,
          ),
        );
        R = r;
        floor = 0;
        bombs = plan(r.rnd, d);
        B.T.edge('#ffffff');
        c.lock(true);
        rand.disabled = false;
        sfx('bet');
        info();
        label();
        return null;
      },
    };
  },
};

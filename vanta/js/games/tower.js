import { TOWER, FLOORS, towerChance, climb, sample } from '../core/engine.js';
import { h, seg, times, figures } from '../ui.js';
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
    let d = 'medium';
    let R = null;
    let floor = 0;
    let busy = false;
    let B;
    let tags = [];
    const lay = h('div.lay');
    const [trio, set] = figures('Payout now', 'Next floor', 'Floor');
    c.scene.append(lay);
    const mult = n => climb(towerChance(d), n);
    const at = (f, k) => (FLOORS - 1 - f) * TOWER[d].tiles + k;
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
          const i = at(f, k);
          const on = !!R && f === floor;
          B.pads[i].disabled = !on || busy;
          if (!B.cells[i].item) B.cells[i].set(on ? 'live' : R ? 'off' : 'idle');
        }
    };
    /** The wall is rebuilt when the number of tiles changes. */
    function build() {
      B?.S.kill();
      B?.pads.forEach(b => b.remove());
      tags.forEach(e => e.remove());
      const n = TOWER[d].tiles;
      const W = 5.6;
      const w = (W - (n - 1) * 0.13) / n;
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
        i => `Floor ${FLOORS - Math.floor(i / n)}, tile ${(i % n) + 1}`,
        i => step(i % n),
      );
      lay.replaceChildren(B.S.el, trio);
      tags = Array.from({ length: FLOORS }, (_, f) => {
        const e = h('span.floor', times(mult(f + 1)));
        B.S.label(e, c.V.V3(-W / 2 - 0.42, B.cells[at(f, 0)].y, 0), { right: true });
        return e;
      });
      info();
    }
    const lv = seg(NAMES, d, v => {
      if (R) return;
      d = v;
      build();
    });
    const rand = h(
      'button.btn',
      { type: 'button', disabled: true, onclick: () => step(Math.floor(Math.random() * TOWER[d].tiles)) },
      'Pick a random tile',
    );
    const name = (f, k, x) => B.pads[at(f, k)].setAttribute('aria-label', `Floor ${f + 1}, tile ${k + 1}, ${x}`);
    const label = () =>
      floor
        ? c.main('Cash out ' + c.money(c.worth(R, mult(floor))), { cash: true })
        : c.main('Pick a tile', { disabled: true });

    async function step(k) {
      const r = R;
      if (!r || busy) return;
      busy = true;
      const q = B.cells[at(floor, k)];
      q.lift(-0.1);
      const ok = await c.act(r, { a: 'pick', i: k });
      busy = false;
      if (!ok) {
        q.lift(0);
        return info();
      }
      if (r.over && !r.pay) {
        name(floor, k, 'mine');
        q.show('mine', { hot: true, size: 1.1 });
        B.T.boom(q);
        sfx('boom');
        return end(true);
      }
      name(floor, k, 'gem');
      q.show('gem');
      floor++;
      sfx('gem', floor * 2);
      if (r.over) return end();
      info();
      label();
    }
    async function cash() {
      const r = R;
      if (!r || !floor || busy) return;
      busy = true;
      c.main('Cashing out', { disabled: true, cash: true });
      const ok = await c.act(r, { a: 'cash' });
      busy = false;
      if (!ok) return label();
      sfx('cash');
      end();
    }
    function end(hit) {
      const r = R;
      R = null;
      rand.disabled = true;
      r.view.plan.forEach((mines, f) => {
        for (let k = 0; k < TOWER[d].tiles; k++) {
          const q = B.cells[at(f, k)];
          B.pads[at(f, k)].disabled = true;
          if (q.item || (hit && f === floor && k === r.view.hit)) continue;
          const x = mines.includes(k) ? 'mine' : 'gem';
          name(f, k, x);
          q.show(x, { dim: true, wait: (hit ? 240 : 40) + f * 34 });
        }
      });
      B.T.edge(r.pay ? '#1fc98b' : '#e8274a');
      c.trail(r.pay ? times(r.pay / r.bet) : 'Mine', r.pay && 'w');
      c.finish(r, { mute: hit });
      c.lock(false);
      c.main('Bet');
      set(times(r.pay ? mult(floor) : 0));
      tags.forEach(e => e.classList.remove('on'));
    }
    function start(r) {
      if (r.params.d !== d) {
        d = r.params.d;
        lv.pick(d);
        build();
      }
      B.cells.forEach(q => q.clear());
      B.pads.forEach((b, i) =>
        b.setAttribute(
          'aria-label',
          `Floor ${FLOORS - Math.floor(i / TOWER[d].tiles)}, tile ${(i % TOWER[d].tiles) + 1}`,
        ),
      );
      R = r;
      floor = r.view.picks.length;
      r.view.picks.forEach((k, f) => {
        name(f, k, 'gem');
        B.cells[at(f, k)].show('gem');
      });
      B.T.edge('#ffffff');
      rand.disabled = false;
      info();
      label();
    }
    build();
    c.main('Bet');
    return {
      opts: [h('div.f', h('span', 'Difficulty'), lv), rand],
      lock: on => lv.lock(on),
      resume: start,
      async primary() {
        if (R) return cash();
        const r = await c.open({ d });
        if (!r) return null;
        c.lock(true);
        sfx('bet');
        start(r);
        return null;
      },
    };
  },
};

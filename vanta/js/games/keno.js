import { KENO, sample } from '../engine.js';
import { h, seg, fill, short } from '../ui.js';
import { sfx } from '../sound.js';
import { board } from './board.js';
export default {
  id: 'keno',
  name: 'Keno',
  edge: '1.00% to 2.50%',
  rtp: '99%',
  glow: '#b98f4c',
  auto: true,
  how: [
    'Pick up to ten numbers. Ten of the forty are drawn.',
    'The row under the board shows what each number of hits pays.',
    'Steady pays small wins more often. Bold saves it for the big hits.',
  ],
  replay: r =>
    'Drew ' +
    sample(r, 40, 10)
      .map(n => n + 1)
      .join(', '),
  create(c) {
    const picks = new Set(),
      pays = h('div.pays');
    let mode = 'steady',
      busy = false;
    const { S, T, pads, cells } = board(
      c,
      {
        cols: 8,
        rows: 5,
        gap: 0.12,
        mark: false,
        face: '#c23a2c',
        open: '#3a0f0a',
        base: '#6b1c13',
        trim: '#ff9a8c',
        pick: '#ffffff',
      },
      i => String(i + 1),
      i => tap(i),
    );
    c.scene.append(h('div.lay', S.el, pays));
    pads.forEach((b, i) => {
      b.classList.add('n');
      b.textContent = i + 1;
      b.disabled = false;
    });
    const reset = () =>
      cells.forEach((q, i) => {
        q.clear();
        q.set(picks.has(i) ? 'pick' : 'idle');
        pads[i].className = 'pad n' + (picks.has(i) ? ' pick' : '');
        pads[i].setAttribute('aria-pressed', picks.has(i));
      });
    const paint = hit => {
      fill(
        pays,
        picks.size
          ? KENO[mode][picks.size].map((v, i) =>
              h(
                'div' + (i === hit ? '.on' : ''),
                h('b', short(v) + (picks.size > 7 ? '' : '×')),
                h('small', String(i)),
              ),
            )
          : h('p', 'Pick 1 to 10 numbers to see the payouts'),
      );
      c.main('Bet', { disabled: !picks.size });
    };
    function tap(i) {
      if (busy || c.auto) return;
      if (picks.has(i)) picks.delete(i);
      else if (picks.size < 10) picks.add(i);
      else return c.say('Ten numbers is the most you can pick');
      sfx('tap');
      reset();
      paint();
    }
    const m = seg(
        [
          ['steady', 'Steady'],
          ['bold', 'Bold'],
        ],
        mode,
        v => {
          mode = v;
          reset();
          paint();
        },
      ),
      pick = h(
        'button.btn',
        {
          type: 'button',
          onclick: () => {
            picks.clear();
            sample(Math.random, 40, 10).forEach(i => picks.add(i));
            sfx('tap');
            reset();
            paint();
          },
        },
        'Auto pick',
      ),
      clear = h(
        'button.btn',
        {
          type: 'button',
          onclick: () => {
            picks.clear();
            reset();
            paint();
          },
        },
        'Clear',
      );
    paint();
    return {
      opts: [h('div.f', h('span', 'Payouts'), m), h('div.two', pick, clear)],
      lock: on => {
        m.lock(on);
        pick.disabled = clear.disabled = on;
        pads.forEach(b => {
          b.disabled = on;
        });
      },
      async primary() {
        if (!picks.size) {
          c.say('Pick at least one number first');
          return null;
        }
        const r = await c.open(undefined, { mode, picks: [...picks] });
        if (!r) return null;
        busy = true;
        reset();
        paint();
        c.lock(true);
        sfx('bet');
        let hits = 0;
        for (const n of sample(r.rnd, 40, 10)) {
          await c.sleep(150);
          if (picks.has(n)) {
            hits++;
            sfx('gem', hits);
            cells[n].show('gem', { got: true, size: 1.1 });
            pads[n].classList.add('hit');
          } else {
            sfx('ball', n);
            cells[n].set('miss');
            cells[n].lift(-0.12);
            pads[n].classList.add('miss');
          }
        }
        const v = KENO[mode][picks.size][hits];
        paint(hits);
        T.edge(v > 1 ? '#1fc98b' : '#ff9a8c');
        c.trail(`${hits}/${picks.size}`, v > 1 && 'w');
        const out = c.finish(r, r.bet * v, `${hits} of ${picks.size} hit (${mode})`);
        busy = false;
        c.lock(false);
        return out;
      },
    };
  },
};

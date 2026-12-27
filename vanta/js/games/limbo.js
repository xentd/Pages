import { curvePoint } from '../engine.js';
import { h, field, times, calm, figures } from '../ui.js';
import { sfx } from '../sound.js';
export default {
  id: 'limbo',
  name: 'Limbo',
  edge: '1.00%',
  rtp: '99%',
  glow: '#ffb516',
  auto: true,
  how: [
    'Set a target multiplier. If the result reaches it, you win your bet times the target.',
    'A 2× target wins just under half the time. A 100× target wins just under 1 round in 100.',
  ],
  replay: r => `Reached ${times(curvePoint(r))}`,
  create(c) {
    let t = 2;
    const S = c.view(),
      V = c.V.scenes.limbo(S),
      fig = h('div.huge', '1.00×'),
      [trio, put] = figures('Target', 'Win chance', 'Last result');
    c.scene.append(h('div.lay.over', S.el, fig, trio));
    const inp = h('input.in', { type: 'number', inputmode: 'decimal', min: 1.01, step: 0.01, value: '2.00' }),
      quick = h(
        'div.bet',
        [2, 5, 10, 100].map(v =>
          h(
            'button',
            {
              type: 'button',
              style: 'flex:1',
              onclick: () => {
                sfx('tap');
                set(v);
              },
            },
            v + '×',
          ),
        ),
      ),
      say = (x, cls = '') => {
        fig.textContent = times(x);
        fig.className = 'huge ' + cls;
        fig.style.setProperty('--n', Math.max(5, fig.textContent.length));
      };
    const set = v => {
      t = Math.round(Math.min(1e6, Math.max(1.01, v || 2)) * 100) / 100;
      inp.value = t.toFixed(2);
      put(times(t), (99 / t).toFixed(t > 1000 ? 5 : 2) + '%');
    };
    inp.addEventListener('change', () => set(+inp.value));
    set(2);
    say(1);
    put(null, null, 'None yet');
    c.main('Bet');
    return {
      opts: [field('Target multiplier', inp), quick],
      lock: on => {
        inp.disabled = on;
        [...quick.children].forEach(b => {
          b.disabled = on;
        });
      },
      async primary() {
        const r = await c.open(undefined, { t });
        if (!r) return null;
        c.lock(true);
        sfx('bet');
        sfx('rise');
        const p = curvePoint(r.rnd),
          win = p >= t;
        V.go();
        let q = 0;
        await S.tween(
          calm() ? 1 : c.auto ? 420 : 820,
          x => {
            say(Math.max(1, p ** (x ** 0.8)));
            const k = Math.floor(x * 12);
            if (k !== q) {
              q = k;
              sfx('tick', x);
            }
          },
          x => x,
        );
        say(p, win ? 'w' : 'l');
        put(null, null, times(p));
        V.stop(win);
        c.trail(times(p), win && 'w');
        const out = c.finish(r, win ? r.bet * t : 0, `Reached ${times(p)}, target ${times(t)}`);
        c.lock(false);
        return out;
      },
    };
  },
};

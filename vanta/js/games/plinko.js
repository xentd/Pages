import { PLINKO } from '../engine.js';
import { h, field, seg, range, calm, short } from '../ui.js';
import { sfx } from '../sound.js';
const RAMP = ['#8f3a9e', '#b8379a', '#e23a86', '#ff5a6a', '#ff8f3d', '#ffc42e'];
export default {
  id: 'plinko',
  name: 'Plinko',
  edge: '1.00% to 1.64%',
  rtp: '99%',
  glow: '#ff2fa0',
  auto: true,
  multi: true,
  size: 'tall',
  how: [
    'Drop a ball. At every peg it goes left or right with equal chance.',
    'The slot it lands in multiplies your bet. The big ones are at the edges.',
    'You can have up to 12 balls falling at once.',
  ],
  replay: (r, n) => {
    const rows = Math.min(16, Math.max(8, n || 12));
    let k = 0;
    for (let i = 0; i < rows; i++) k += r() < 0.5 ? 0 : 1;
    return `Slot ${k + 1} of ${rows + 1}, counting from the left`;
  },
  param: ['Rows', 12],
  create(c) {
    let rows = 12,
      risk = 'medium',
      live = 0;
    const S = c.view({ shadow: 10, sun: [-3, 6, 12] }),
      V = c.V.scenes.plinko(S, sfx);
    c.scene.append(h('div.lay', S.el));
    const build = () => {
      const t = PLINKO[risk][rows];
      V.build(rows, t.map(short), v => {
        const i = Math.max(
          0,
          Math.min(
            RAMP.length - 1,
            Math.round((Math.abs(t.map(short).indexOf(v) - rows / 2) / (rows / 2)) * (RAMP.length - 1)),
          ),
        );
        return [RAMP[i], i > 3 ? '#2a1300' : '#ffffff'];
      });
    };
    build();
    const rs = seg(
        [
          ['low', 'Low'],
          ['medium', 'Medium'],
          ['high', 'High'],
        ],
        risk,
        v => {
          if (live) return;
          risk = v;
          build();
        },
      ),
      [rng, out] = range(8, 16, rows, v => {
        if (live) return;
        rows = v;
        sfx('notch');
        build();
      }),
      hold = on => {
        rs.lock(on);
        rng.disabled = on;
      };
    c.main('Drop ball');
    return {
      opts: [h('div.f', h('span', 'Risk'), rs), field('Rows', rng, out)],
      lock: hold,
      async primary() {
        const r = await c.open(undefined, { risk, rows });
        if (!r) return null;
        sfx('bet');
        hold(true);
        live++;
        const sum = [0];
        for (let i = 0; i < rows; i++) sum.push(sum[i] + (r.rnd() < 0.5 ? 0 : 1));
        const v = PLINKO[risk][rows][sum[rows]];
        await V.drop(sum, calm() ? 1 : c.fast ? 80 : 165);
        live--;
        sfx('land', v);
        c.trail(v + '×', v > 1 && 'w');
        const fin = c.finish(r, r.bet * v, `Landed on ${v}× (${risk} risk, ${rows} rows)`, { mute: v < 2 });
        if (!live && !c.auto) hold(false);
        return fin;
      },
    };
  },
};

import { wheelSlots } from '../engine.js';
import { h, fill, seg, calm } from '../ui.js';
import { sfx } from '../sound.js';
const COL = Object.fromEntries(
    Object.entries({
      0: '#262a35',
      0.4: '#596074',
      0.5: '#6b7389',
      1.2: '#2456e6',
      1.4: '#13a067',
      1.5: '#13a067',
      1.9: '#2456e6',
      2: '#7a4be0',
      3: '#e6a52a',
      5.4: '#f0722a',
      8.4: '#e01f3f',
    }).map(([k, v]) => [k, [v, v]]),
  ),
  hue = v => COL[v] || COL[8.4];
export default {
  id: 'wheel',
  name: 'Wheel',
  edge: '1.00%',
  rtp: '99%',
  glow: '#ff4a1f',
  auto: true,
  fresh: true,
  how: [
    'Pick a risk level and how many slots the wheel has, then spin.',
    'Every slot is equally likely. The slot under the pointer multiplies your bet.',
    'On High, one slot takes everything: 9.9× on 10 slots, up to 49.5× on 50.',
  ],
  replay: (r, n) => {
    const k = Math.min(50, Math.max(10, Math.round((n || 20) / 10) * 10));
    return `Slot ${Math.floor(r() * k) + 1} of ${k}`;
  },
  param: ['Slots', 20],
  create(c) {
    let risk = 'medium',
      n = 20,
      rot = 0,
      slots = wheelSlots(risk, n);
    const S = c.view({ shadow: 5 }),
      V = c.V.scenes.wheel(S, sfx),
      legend = h('div.pays'),
      mid = h('div.hubnum');
    c.scene.append(h('div.lay', S.el, legend));
    S.label(mid, V.hub);
    const say = v => {
        mid.textContent = v == null ? '' : v + '×';
        mid.className = 'hubnum pin' + (v > 1 ? ' w' : '');
        V.logo(v == null);
      },
      reset = () => {
        slots = wheelSlots(risk, n);
        const kinds = [...new Set(slots)].sort((a, b) => a - b);
        fill(
          legend,
          kinds.map(v =>
            h(
              'div',
              { 'data-v': v, style: `--c:${hue(v)[0]}` },
              h('b', v + '×'),
              h('small', `${slots.filter(q => q === v).length} in ${n}`),
            ),
          ),
        );
        say();
        V.paint(slots, hue);
      };
    const rs = seg(
        [
          ['low', 'Low'],
          ['medium', 'Medium'],
          ['high', 'High'],
        ],
        risk,
        v => {
          risk = v;
          reset();
        },
      ),
      ns = seg(
        [10, 20, 30, 40, 50].map(v => [v, String(v)]),
        n,
        v => {
          n = v;
          reset();
        },
      );
    reset();
    c.main('Spin');
    return {
      opts: [h('div.f', h('span', 'Risk'), rs), h('div.f', h('span', 'Slots'), ns)],
      lock: on => {
        rs.lock(on);
        ns.lock(on);
      },
      async primary() {
        const r = await c.open(undefined, { risk, n });
        if (!r) return null;
        c.lock(true);
        sfx('bet');
        say();
        V.paint(slots, hue);
        V.done(false);
        [...legend.children].forEach(d => d.classList.remove('on'));
        const k = Math.floor(r.rnd() * n),
          A = (Math.PI * 2) / n;
        let to = -k * A + (Math.random() - 0.5) * A * 0.7;
        while (to < rot + Math.PI * 2 * (c.fast || c.auto ? 2 : 4)) to += Math.PI * 2;
        await V.spin(rot, to, calm() ? 1 : c.auto ? 1900 : 3600);
        rot = to % (Math.PI * 2);
        const v = slots[k];
        if (!c.dead) {
          V.paint(slots, hue, k);
          say(v);
          V.done(v > 1, v >= 10);
          legend.querySelector(`[data-v="${v}"]`)?.classList.add('on');
        }
        c.trail(v + '×', v > 1 && 'w');
        const out = c.finish(r, r.bet * v, `Landed on ${v}× (${risk} risk, ${n} slots)`);
        c.lock(false);
        return out;
      },
    };
  },
};

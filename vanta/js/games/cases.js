import { CASES, openCase, tickets } from '../core/more.js';
import { h, fill, seg, calm } from '../ui.js';
import { sfx } from '../sound.js';
/** What each prize looks like, from the most common to the rarest: [picture, colour]. */
const TIERS = [
  ['amber', '#8e99ad'],
  ['sapphire', '#3f8cff'],
  ['emerald', '#21c97f'],
  ['watch', '#a45cff'],
  ['ruby', '#ff3b62'],
  ['diamond', '#ffc24a'],
];
const pic = i => `img/s-vault-${TIERS[i][0]}.webp`;
const x = v => (v < 1 ? v.toFixed(1) : v) + '×';
/** A share as a percentage, with as many decimals as it needs. */
const share = n => +(n * 100).toFixed(n < 0.01 ? 2 : 1) + '%';
const STOP = 42;
export default {
  id: 'cases',
  name: 'Cases',
  edge: '1.00% to 1.10%',
  rtp: '99%',
  auto: true,
  how: [
    'Pick how risky the case is, then open it. There’s always something inside.',
    'The table under the case shows every prize and its exact chance.',
    'The prize is drawn before the strip starts moving. The other prizes on the strip are only there for show, mixed in the same shares as the real ones.',
  ],
  replay: r => {
    const at = r();
    return Object.entries(CASES)
      .map(([risk, prizes]) => `${risk}: ${x(prizes[openCase(risk, at)][0])}`)
      .join(', ');
  },
  create(c) {
    let risk = 'medium';
    const S = c.view({ shadow: 5 });
    const V = c.V.scenes.cases(S, sfx);
    const live = h('p.sr', { 'aria-live': 'polite' });
    const row = h('div.csrow');
    const reel = h('div.csreel', { 'aria-hidden': 'true' }, row, h('i.csmark'));
    const table = h('div.cstable');
    const tile = i =>
      h(
        'div.cstile',
        { style: `--c:${TIERS[i][1]}` },
        h('img', { src: pic(i), alt: '' }),
        h('b', x(CASES[risk][i][0])),
      );
    const build = () => {
      const all = tickets(risk);
      fill(
        table,
        CASES[risk].map(([v, n], i) =>
          h('div', { style: `--c:${TIERS[i][1]}` }, h('b', x(v)), h('small', share(n / all))),
        ),
      );
      fill(
        row,
        [2, 0, 4, 1, 5, 1, 3, 0, 2].map(i => tile(i)),
      );
      row.style.transform = 'translateX(-50%)';
    };
    c.scene.append(h('div.lay.cslay', reel, S.el, table, live));
    const lv = seg(
      [
        ['low', 'Low'],
        ['medium', 'Medium'],
        ['high', 'High'],
      ],
      risk,
      v => {
        risk = v;
        build();
      },
    );
    /** Runs the strip along until the prize sits under the marker. */
    async function spin(prize, ms) {
      const strip = Array.from({ length: STOP + 6 }, (_, i) =>
        tile(i === STOP ? prize : openCase(risk, Math.random())),
      );
      fill(row, strip);
      row.style.transform = 'none';
      const wide = strip[1].offsetLeft - strip[0].offsetLeft;
      const mid = reel.clientWidth / 2 - strip[0].offsetWidth / 2;
      // where on the tile the marker ends up means nothing, so it's always near the middle
      const end = STOP * wide - mid + (Math.random() - 0.5) * wide * 0.3;
      const start = 2 * wide - mid;
      let last = -1;
      await S.tween(
        calm() ? 1 : ms,
        t => {
          const e = 1 - (1 - t) ** 3.4;
          const at = start + (end - start) * e;
          row.style.transform = `translateX(${-at}px)`;
          const n = Math.round((at + mid) / wide);
          if (n !== last) {
            last = n;
            sfx('tick', t);
          }
          V.shake(e);
        },
        t => t,
      );
      strip[STOP].classList.add('hit');
      reel.classList.add('done');
    }
    V.prizes(TIERS.map((_, i) => pic(i)));
    build();
    c.main('Open the case');
    return {
      opts: [h('div.f', h('span', 'Risk'), lv)],
      lock: on => lv.lock(on),
      async primary() {
        const r = await c.open({ risk });
        if (!r) return null;
        c.lock(true);
        sfx('bet');
        reel.classList.remove('done');
        [...table.children].forEach(e => (e.className = ''));
        const { prize, v } = r.view;
        V.shut();
        await spin(prize, c.auto ? 900 : 3200);
        if (c.dead) return null;
        const win = r.pay > r.bet;
        await V.open(TIERS[prize][1], v >= 10, pic(prize));
        table.children[prize].className = 'on';
        live.textContent = `The case held ${x(v)}.`;
        c.trail(x(v), win && 'w');
        const out = c.finish(r);
        c.lock(false);
        return out;
      },
    };
  },
};

import { GEMS } from '../core/more.js';
import { h, times } from '../ui.js';
import { sfx } from '../sound.js';
/** Each pattern as five stones, by colour. */
const SHAPE = {
  'Five of a kind': [0, 0, 0, 0, 0],
  'Four of a kind': [1, 1, 1, 1],
  'Full house': [2, 2, 2, 3, 3],
  'Three of a kind': [4, 4, 4],
  'Two pair': [0, 0, 5, 5],
  Pair: [6, 6],
};
const SHORT = { 'Five of a kind': '5 of a kind', 'Four of a kind': '4 of a kind', 'Three of a kind': '3 of a kind' };
export default {
  id: 'gems',
  name: 'Gems',
  edge: '1.00%',
  rtp: '99%',
  auto: true,
  how: [
    'Five stones are drawn. Each can be any of seven colours, all equally likely.',
    'Matching stones pay by pattern, like a poker hand. Their order doesn’t matter.',
    'A single pair gives back 0.16× of the bet. Two pair or better is a win.',
  ],
  replay: r => {
    const NAME = ['ruby', 'sapphire', 'emerald', 'topaz', 'amethyst', 'aquamarine', 'pink heart'];
    return Array.from({ length: 5 }, () => NAME[Math.floor(r() * NAME.length)]).join(', ');
  },
  create(c) {
    const S = c.view({ shadow: 5 });
    const V = c.V.scenes.gems(S, sfx);
    const live = h('p.sr', { 'aria-live': 'polite' });
    const rows = Object.entries(GEMS).map(([name, x]) => [
      name,
      h(
        'div',
        h(
          'span.gdots',
          { 'aria-hidden': 'true' },
          SHAPE[name].map(k => h('img', { src: c.V.stonePic(k), alt: '' })),
        ),
        h('small', SHORT[name] || name),
        h('b', `${x}×`),
      ),
    ]);
    c.scene.append(
      h(
        'div.lay',
        S.el,
        h(
          'div.gemtable',
          rows.map(([, el]) => el),
        ),
        live,
      ),
    );
    c.main('Bet');
    return {
      async primary() {
        const r = await c.open({});
        if (!r) return null;
        c.lock(true);
        sfx('bet');
        rows.forEach(([, el]) => (el.className = ''));
        const { stones, hand } = r.view;
        await V.drop(stones, c.auto ? 620 : 1250);
        if (c.dead) return null;
        const count = n => stones.filter(s => s === n).length;
        V.show(hand ? stones.flatMap((s, i) => (count(s) > 1 ? [i] : [])) : [], r.pay > r.bet);
        rows.forEach(([name, el]) => (el.className = name === hand ? (r.pay > r.bet ? 'on' : 'near') : ''));
        live.textContent = `${stones.map(s => c.V.STONES[s][0]).join(', ')}. ${r.note}.`;
        c.trail(times(r.pay / r.bet), r.pay > r.bet && 'w');
        const out = c.finish(r);
        c.lock(false);
        return out;
      },
    };
  },
};

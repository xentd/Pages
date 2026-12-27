import { climb, FLIPS } from '../core/engine.js';
import { h, times, figures } from '../ui.js';
import { sfx } from '../sound.js';
const SIDE = { heads: 'Vanta', tails: 'Crown' },
  toss = r => (r() < 0.5 ? 'heads' : 'tails'),
  pic = s => h('img', { src: `img/coin-${s}.webp`, alt: SIDE[s] });
export default {
  id: 'coinflip',
  name: 'Coinflip',
  edge: '1.00%',
  rtp: '99%',
  glow: '#e6b04a',
  fresh: true,
  size: 'two',
  how: [
    'Call the side the coin will land on: Vanta or Crown.',
    'Each right call doubles the payout, starting at 1.98×. Keep flipping or cash out.',
    'The house edge is taken once, not on every flip.',
  ],
  replay: r => 'Flips: ' + Array.from({ length: 10 }, () => SIDE[toss(r)]).join(', '),
  create(c) {
    let R = null;
    let n = 0;
    let busy = false;
    const S = c.view({ shadow: 4 });
    const V = c.V.scenes.coinflip(S, sfx);
    const dots = h('div.flips');
    const [trio, set] = figures('Payout now', 'Next flip pays', 'Right in a row');
    c.scene.append(h('div.lay', S.el, dots, trio));
    const info = () => set(times(climb(0.5, n)), times(climb(0.5, Math.min(FLIPS, n + 1))), n);
    const mark = s => {
      dots.append(pic(s));
      while (dots.children.length > 10) dots.firstChild.remove();
    };
    const call = s => h('button.btn.side', { type: 'button', disabled: busy, onclick: () => flip(s) }, pic(s), SIDE[s]);
    const buttons = () => {
      if (!R) return c.main('Bet');
      c.moves([
        call('heads'),
        call('tails'),
        h(
          'button.btn.cash.full',
          { type: 'button', disabled: busy || !n, onclick: () => cash() },
          n ? 'Cash out ' + c.money(c.worth(R, climb(0.5, n))) : 'Call a side to flip',
        ),
      ]);
    };
    function end() {
      const r = R;
      R = null;
      busy = false;
      c.trail(r.pay ? times(r.pay / r.bet) : 'Miss', r.pay && 'w');
      c.finish(r);
      c.lock(false);
      buttons();
    }
    async function cash() {
      const r = R;
      if (!r || busy || !n) return;
      busy = true;
      buttons();
      const ok = await c.act(r, { a: 'cash' });
      busy = false;
      if (!ok) return buttons();
      sfx('cash');
      end();
    }
    async function flip(side) {
      const r = R;
      if (!r || busy) return;
      busy = true;
      buttons();
      if (!(await c.act(r, { a: side }))) {
        busy = false;
        return buttons();
      }
      const got = r.view.flips.at(-1);
      await V.flip(got, 1250);
      if (R !== r || c.dead) return;
      mark(got);
      V.done(got === side);
      busy = false;
      if (got === side) {
        n++;
        sfx('gem', n * 2);
        info();
      }
      if (r.over) return end();
      buttons();
    }
    function start(r) {
      R = r;
      n = r.view.right;
      dots.replaceChildren();
      r.view.flips.forEach(mark);
      info();
      buttons();
    }
    info();
    buttons();
    return {
      opts: [],
      lock() {},
      keys: { v: ['Call Vanta', () => flip('heads')], c: ['Call Crown', () => flip('tails')], x: ['Cash out', cash] },
      resume: start,
      async primary() {
        if (R) return null;
        const r = await c.open({});
        if (!r) return null;
        c.lock(true);
        sfx('bet');
        start(r);
        return null;
      },
    };
  },
};

import { climb, FLIPS } from '../engine.js';
import { h, times, amt, figures } from '../ui.js';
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
    let R = null,
      n = 0,
      busy = false;
    const S = c.view({ shadow: 4 }),
      V = c.V.scenes.coinflip(S, sfx),
      dots = h('div.flips'),
      [trio, set] = figures('Payout now', 'Next flip pays', 'Right in a row');
    c.scene.append(h('div.lay', S.el, dots, trio));
    const info = () => set(times(climb(0.5, n)), times(climb(0.5, Math.min(FLIPS, n + 1))), n),
      mark = s => {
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
          n ? 'Cash out ' + amt(Math.round(R.bet * climb(0.5, n) * 100) / 100) : 'Call a side to flip',
        ),
      ]);
    };
    function end(pay) {
      const r = R;
      R = null;
      busy = false;
      c.trail(pay ? times(pay / r.bet) : 'Miss', pay && 'w');
      c.finish(
        r,
        pay,
        pay ? (n ? `${n} right in a row` : 'Left before flipping, bet returned') : `Wrong on flip ${n + 1}`,
      );
      c.lock(false);
      buttons();
    }
    const cash = () => {
      if (R && !busy && n) {
        sfx('cash');
        end(R.bet * climb(0.5, n));
      }
    };
    async function flip(s) {
      if (!R || busy) return;
      busy = true;
      buttons();
      const got = toss(R.rnd);
      await V.flip(got, 1250);
      if (!R) return;
      mark(got);
      V.done(got === s);
      if (got === s) {
        n++;
        sfx('gem', n * 2);
        busy = false;
        info();
        if (n === FLIPS || c.dead) return end(R.bet * climb(0.5, n));
        buttons();
      } else end(0);
    }
    info();
    buttons();
    return {
      opts: [],
      lock() {},
      keys: { v: ['Call Vanta', () => flip('heads')], c: ['Call Crown', () => flip('tails')], x: ['Cash out', cash] },
      destroy: () => {
        if (R && !busy) end(n ? R.bet * climb(0.5, n) : R.bet);
      },
      async primary() {
        if (R) return null;
        const r = c.open();
        if (!r) return null;
        R = r;
        n = 0;
        dots.replaceChildren();
        c.lock(true);
        sfx('bet');
        info();
        buttons();
        return null;
      },
    };
  },
};

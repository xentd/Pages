import { HEIST, climb } from '../engine.js';
import { h, seg, times, amt, figures } from '../ui.js';
import { sfx } from '../sound.js';
const safe = (r, d) => {
  const { p, gates } = HEIST[d];
  for (let i = 0; i < gates; i++) if (r() >= p) return i;
  return gates;
};
export default {
  id: 'heist',
  name: 'Heist',
  edge: '1.00% to 1.75%',
  rtp: '99%',
  glow: '#ff2b57',
  fresh: true,
  size: 'two',
  how: [
    'Send the bot through one laser gate at a time towards the vault.',
    'Every gate it gets past raises the payout. If the lasers catch it, the bet is lost.',
    'Easy gates are safe 95% of the time, Medium 85%, Hard 70% and Expert 50%.',
  ],
  replay: r => {
    const x = Array.from({ length: 10 }, () => r());
    return Object.entries(HEIST)
      .map(([d, { p }]) => {
        const i = x.findIndex(v => v >= p);
        return `${d}: ${i < 0 ? 'past gate 10' : 'caught at gate ' + (i + 1)}`;
      })
      .join(', ');
  },
  create(c) {
    let d = 'medium',
      R = null,
      limit = 0,
      at = 0,
      busy = false;
    const S = c.view({ shadow: 7 }),
      V = c.V.scenes.heist(S, sfx),
      [trio, set] = figures('Payout now', 'Next gate', 'Safe chance'),
      mult = n => climb(HEIST[d].p, n);
    c.scene.append(h('div.lay', S.el, trio));
    const info = v => {
        set(
          v ?? times(mult(at)),
          at < HEIST[d].gates ? times(mult(at + 1)) : 'Vault',
          Math.round(HEIST[d].p * 100) + '%',
        );
        V.mark(R && !busy ? at : -1);
      },
      build = () => {
        at = 0;
        V.build(Array.from({ length: HEIST[d].gates }, (_, i) => times(mult(i + 1))));
        info();
      };
    const lv = seg(
      [
        ['easy', 'Easy'],
        ['medium', 'Medium'],
        ['hard', 'Hard'],
        ['expert', 'Expert'],
      ],
      d,
      v => {
        if (R) return;
        d = v;
        build();
      },
    );
    const buttons = () => {
      if (!R) return c.main('Bet');
      c.moves([
        h('button.btn.red.full', { type: 'button', disabled: busy, onclick: () => go() }, 'Run the next gate'),
        h(
          'button.btn.cash.full',
          { type: 'button', disabled: busy || !at, onclick: () => cash() },
          at ? 'Cash out ' + amt(Math.round(R.bet * mult(at) * 100) / 100) : 'Cash out',
        ),
      ]);
    };
    function end(pay) {
      const r = R;
      R = null;
      busy = false;
      c.trail(pay ? times(pay / r.bet) : 'Caught', pay && 'w');
      c.finish(
        r,
        pay,
        pay
          ? at
            ? `Got past ${at} gate${at > 1 ? 's' : ''} (${d})`
            : 'Left before running, bet returned'
          : `Caught at gate ${at} (${d})`,
        { mute: !pay },
      );
      c.lock(false);
      buttons();
      if (!c.dead) info(pay ? null : times(0));
    }
    const cash = () => {
      if (R && !busy) {
        if (at) sfx('cash');
        end(at ? R.bet * mult(at) : R.bet);
      }
    };
    async function go() {
      if (!R || busy) return;
      busy = true;
      buttons();
      const ok = at < limit,
        last = at + 1 === HEIST[d].gates;
      V.mark(-1);
      at++;
      await V.go(ok, last);
      if (!R) return;
      if (!ok) return end(0);
      sfx('gem', at);
      busy = false;
      if (last || c.dead) return end(R.bet * mult(at));
      info();
      buttons();
    }
    build();
    buttons();
    return {
      opts: [h('div.f', h('span', 'Difficulty'), lv)],
      lock: on => lv.lock(on),
      keys: { r: ['Run the next gate', go], c: ['Cash out', () => at && cash()] },
      destroy: () => {
        if (R && !busy) end(at ? R.bet * mult(at) : R.bet);
      },
      async primary() {
        if (R) return null;
        const r = c.open();
        if (!r) return null;
        build();
        R = r;
        limit = safe(r.rnd, d);
        c.lock(true);
        sfx('bet');
        info();
        buttons();
        return null;
      },
    };
  },
};

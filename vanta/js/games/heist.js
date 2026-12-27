import { HEIST, climb } from '../core/engine.js';
import { h, seg, times, figures } from '../ui.js';
import { sfx } from '../sound.js';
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
    let d = 'medium';
    let R = null;
    let at = 0;
    let busy = false;
    const S = c.view({ shadow: 7 });
    const V = c.V.scenes.heist(S, sfx);
    const [trio, set] = figures('Payout now', 'Next gate', 'Safe chance');
    const mult = n => climb(HEIST[d].p, n);
    c.scene.append(h('div.lay', S.el, trio));
    const info = now => {
      set(
        now ?? times(mult(at)),
        at < HEIST[d].gates ? times(mult(at + 1)) : 'Vault',
        Math.round(HEIST[d].p * 100) + '%',
      );
      V.mark(R && !busy ? at : -1);
    };
    const build = () => {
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
        h('button.btn.red.full', { type: 'button', disabled: busy, onclick: () => run() }, 'Run the next gate'),
        h(
          'button.btn.cash.full',
          { type: 'button', disabled: busy || !at, onclick: () => cash() },
          at ? 'Cash out ' + c.money(c.worth(R, mult(at))) : 'Cash out',
        ),
      ]);
    };
    function end() {
      const r = R;
      R = null;
      busy = false;
      c.trail(r.pay ? times(r.pay / r.bet) : 'Caught', r.pay && 'w');
      c.finish(r, { mute: !r.pay });
      c.lock(false);
      buttons();
      if (!c.dead) info(r.pay ? null : times(0));
    }
    async function cash() {
      const r = R;
      if (!r || busy || !at) return;
      busy = true;
      buttons();
      const ok = await c.act(r, { a: 'cash' });
      busy = false;
      if (!ok) return buttons();
      sfx('cash');
      end();
    }
    async function run() {
      const r = R;
      if (!r || busy) return;
      busy = true;
      buttons();
      if (!(await c.act(r, { a: 'run' }))) {
        busy = false;
        return buttons();
      }
      const past = !r.over || r.pay > 0;
      V.mark(-1);
      at++;
      await V.go(past, at === HEIST[d].gates);
      if (R !== r || c.dead) return;
      if (past) sfx('gem', at);
      if (r.over) return end();
      busy = false;
      info();
      buttons();
    }
    function start(r) {
      d = r.params.d;
      lv.pick(d);
      build();
      R = r;
      at = r.view.at;
      if (at) V.place(at);
      info();
      buttons();
    }
    build();
    buttons();
    return {
      opts: [h('div.f', h('span', 'Difficulty'), lv)],
      lock: on => lv.lock(on),
      keys: { r: ['Run the next gate', run], c: ['Cash out', cash] },
      resume: start,
      async primary() {
        if (R) return null;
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

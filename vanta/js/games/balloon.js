import { BALLOON, balloonMult } from '../core/more.js';
import { h, seg, times, figures } from '../ui.js';
import { sfx } from '../sound.js';
export default {
  id: 'balloon',
  name: 'Balloon',
  edge: '1.00% to 1.73%',
  rtp: '99%',
  size: 'two',
  how: [
    'Pump the balloon up. Every pump that holds raises the payout.',
    'Take the money whenever you like. If the balloon pops first, the bet is lost.',
    'A pump holds 97% of the time on Easy, 90% on Medium, 80% on Hard and 60% on Expert. Its size makes no difference to that.',
  ],
  replay: r => {
    const holds = Array.from({ length: 24 }, () => r());
    return Object.entries(BALLOON)
      .map(([d, { p, pumps }]) => {
        const i = holds.slice(0, pumps).findIndex(v => v >= p);
        return `${d}: ${i < 0 ? `holds all ${pumps} pumps` : `pops on pump ${i + 1}`}`;
      })
      .join(', ');
  },
  create(c) {
    let d = 'medium';
    let R = null;
    let at = 0;
    let busy = false;
    const S = c.view({ shadow: 5 });
    const V = c.V.scenes.balloon(S, sfx);
    const big = h('div.huge.puff', times(1));
    const [trio, set] = figures('Next pump', 'Holds', 'Pumps');
    const live = h('p.sr', { 'aria-live': 'polite' });
    c.scene.append(h('div.lay.over.puffs', S.el, big, trio, live));
    const mult = n => balloonMult(d, n);
    const info = (now, cls = '') => {
      const { p, pumps } = BALLOON[d];
      big.textContent = now ?? times(at ? mult(at) : 1);
      big.className = 'huge puff ' + cls;
      set(at < pumps ? times(mult(at + 1)) : 'Full', Math.round(p * 100) + '%', `${at} of ${pumps}`);
    };
    const full = () => at / BALLOON[d].pumps;
    const reset = () => {
      at = 0;
      V.set(0);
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
        reset();
      },
    );
    const buttons = () => {
      if (!R) return c.main('Bet');
      c.moves([
        h('button.btn.red.full', { type: 'button', disabled: busy, onclick: () => pump() }, 'Pump'),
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
      c.trail(r.pay ? times(r.pay / r.bet) : 'Popped', r.pay && 'w');
      c.finish(r, { mute: !r.pay });
      c.lock(false);
      buttons();
      live.textContent = r.note + '.';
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
      info(null, 'w');
      end();
      V.bank();
    }
    async function pump() {
      const r = R;
      if (!r || busy) return;
      busy = true;
      buttons();
      if (!(await c.act(r, { a: 'pump' }))) {
        busy = false;
        return buttons();
      }
      if (r.over && !r.pay) {
        await V.pop();
        if (c.dead) return;
        info(times(0), 'l');
        return end();
      }
      at++;
      await V.pump(full());
      if (R !== r || c.dead) return;
      info(null, r.over ? 'w' : '');
      if (r.over) {
        end();
        return V.bank();
      }
      live.textContent = `It held. ${times(mult(at))}.`;
      busy = false;
      buttons();
    }
    function start(r) {
      d = r.params.d;
      lv.pick(d);
      R = r;
      at = r.view.at;
      V.set(full());
      info();
      buttons();
    }
    reset();
    buttons();
    return {
      opts: [h('div.f', h('span', 'Difficulty'), lv)],
      lock: on => lv.lock(on),
      keys: { p: ['Pump', pump], c: ['Cash out', cash] },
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

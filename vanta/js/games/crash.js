import { curvePoint } from '../engine.js';
import { h, field, times, amt } from '../ui.js';
import { sfx, loop } from '../sound.js';
const SPEED = 0.15,
  at = t => Math.exp(SPEED * t);
export default {
  id: 'crash',
  name: 'Crash',
  edge: '1.00%',
  rtp: '99%',
  glow: '#7a2bff',
  auto: true,
  how: [
    'The rocket climbs from 1.00× and your bet grows with it. Cash out before it blows up.',
    'Set an auto cash out and it is taken at exactly that number.',
    'About 1 round in 100 ends at 1.00×. That is the house edge.',
  ],
  replay: r => `Crashed at ${times(curvePoint(r))}`,
  create(c) {
    let auto = 2,
      L = null,
      cash = null,
      engine = null;
    const S = c.view({ shadow: 8 }),
      V = c.V.scenes.crash(S),
      fig = h('div.mult', '1.00×'),
      sub = h('p.sub', 'Place a bet to launch'),
      marks = [0, 1, 2, 3].map(i => {
        const e = h('span.axis');
        S.label(e, V.grid(i), { keep: true });
        return e;
      });
    c.scene.append(h('div.lay.crashlay', h('div', fig, sub), S.el));
    const say = (m, cls, text) => {
      fig.textContent = times(m);
      fig.className = 'mult ' + (cls || '');
      sub.textContent = text || '';
    };
    const draw = () => {
      const t = L ? (L.end ?? ((performance.now() - L.t0) / 1000) * L.pace) : 0,
        m = L ? Math.min(L.point, at(t)) : 1,
        X = Math.max(7, t * 1.04),
        Y = Math.max(2, 1 + (m - 1) * 1.1);
      marks.forEach((e, i) => {
        const v = 1 + ((Y - 1) * i) / 3;
        e.textContent = (v < 10 ? v.toFixed(1) : Math.round(v)) + '×';
      });
      if (!L) return;
      if (!L.bust && !L.out) say(m, '', 'Climbing');
      V.pose(f => [(t * f) / X, (Math.min(L.point, at(t * f)) - 1) / (Y - 1)], L.bust ? 'bust' : L.out ? 'out' : 'fly');
      engine?.set(0.8 + Math.min(1.3, t * 0.07), 0.5);
    };
    draw();
    S.on(() => {
      if (L && !L.still) draw();
    });
    const inp = h('input.in', {
      type: 'number',
      inputmode: 'decimal',
      min: 1.01,
      step: 0.01,
      value: '2.00',
      placeholder: 'Off',
    });
    inp.addEventListener('change', () => {
      auto = +inp.value ? Math.max(1.01, Math.round(+inp.value * 100) / 100) : null;
      inp.value = auto ? auto.toFixed(2) : '';
    });
    c.main('Bet');
    return {
      opts: [field('Auto cash out at', inp)],
      lock: on => {
        inp.disabled = on;
      },
      destroy: () => {
        engine?.stop();
        cash?.();
      },
      autoReady: () => !!auto || (c.say('Set an auto cash out first'), false),
      async primary() {
        if (cash) return cash();
        const r = c.open();
        if (!r) return null;
        c.lock(true);
        sfx('bet');
        sfx('launch');
        engine = loop('rocket');
        const point = curvePoint(r.rnd),
          me = (L = { t0: performance.now(), pace: c.fast ? 2.5 : 1, point }),
          now = () => Math.floor(Math.min(1e6, at(((performance.now() - me.t0) / 1000) * me.pace)) * 100) / 100;
        const got = await new Promise(done => {
          const stop = v => {
            clearInterval(iv);
            cash = null;
            done(v);
          };
          cash = () => {
            const m = now();
            stop(m < point ? m : 0);
          };
          const iv = setInterval(() => {
            const m = now();
            if (auto && auto <= point && m >= auto) stop(auto);
            else if (m >= point) stop(0);
            else c.main('Cash out ' + amt(Math.floor(r.bet * m * 100) / 100), { cash: true });
          }, 33);
        });
        engine.stop();
        engine = null;
        me.end = Math.log(got || point) / SPEED;
        if (got) {
          me.out = true;
          say(got, 'w', `Cashed out. It crashed at ${times(point)}`);
          sfx('cash');
        } else {
          me.bust = true;
          say(point, 'l', 'Crashed');
        }
        if (!c.dead) draw();
        if (!got) {
          V.boom();
          sfx('boom');
        }
        c.trail(times(point), got && 'w');
        const out = c.finish(
          r,
          r.bet * got,
          got ? `Cashed out at ${times(got)}, crashed at ${times(point)}` : `Crashed at ${times(point)}`,
          { mute: !got },
        );
        me.still = true;
        if (!got) c.main('Crashed', { disabled: true });
        await c.sleepRaw(got ? 250 : 800); // a late cash-out tap must not start a new bet
        c.lock(false);
        c.main('Bet');
        return out;
      },
    };
  },
};

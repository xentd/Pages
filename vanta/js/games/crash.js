import { curvePoint } from '../core/engine.js';
import { CRASH_SPEED, crashAt } from '../core/games.js';
import { h, field, times } from '../ui.js';
import { sfx, loop } from '../sound.js';
const at = s => Math.exp(CRASH_SPEED * s);
export default {
  id: 'crash',
  name: 'Crash',
  edge: '1.00% to 1.98%',
  rtp: '99%',
  glow: '#7a2bff',
  auto: true,
  how: [
    'The rocket climbs from 1.00× and your bet grows with it. Cash out before it blows up.',
    'Set an auto cash out and it is taken at exactly that number.',
    'About 1 round in 100 ends at 1.00×. That is the house edge. Cashing out by hand rounds down, which can cost up to 1% more at very low numbers.',
  ],
  replay: r => `Crashed at ${times(curvePoint(r))}`,
  create(c) {
    let auto = 2;
    let L = null; // the launch on screen
    let cash = null;
    let engine = null;
    const S = c.view({ shadow: 8 });
    const V = c.V.scenes.crash(S);
    const fig = h('div.mult', '1.00×');
    const sub = h('p.sub', 'Place a bet to launch');
    const marks = [0, 1, 2, 3].map(i => {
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
      const t = L ? (L.end ?? ((performance.now() - L.t0) / 1000) * L.pace) : 0;
      const m = L ? at(t) : 1;
      const X = Math.max(7, t * 1.04);
      const Y = Math.max(2, 1 + (m - 1) * 1.1);
      marks.forEach((e, i) => {
        const v = 1 + ((Y - 1) * i) / 3;
        e.textContent = (v < 10 ? v.toFixed(1) : Math.round(v)) + '×';
      });
      if (!L) return;
      if (L.end == null) say(m, '', 'Climbing');
      V.pose(f => [(t * f) / X, (at(t * f) - 1) / (Y - 1)], L.bust ? 'bust' : L.out ? 'out' : 'fly');
      engine?.set(0.8 + Math.min(1.3, t * 0.07), 0.5);
    };
    draw();
    S.on(() => L && !L.still && draw());
    const inp = h('input.in', {
      type: 'number',
      inputmode: 'decimal',
      min: 1.01,
      step: 0.01,
      value: '2.00',
      placeholder: 'Off',
    });
    inp.addEventListener('change', () => {
      auto = +inp.value ? Math.min(1e6, Math.max(1.01, Math.round(+inp.value * 100) / 100)) : null;
      inp.value = auto ? auto.toFixed(2) : '';
    });
    c.main('Bet');

    /** Flies a launch. The rocket keeps climbing until the backend says it has crashed or been cashed out. */
    async function fly(r) {
      const { pace } = r.params;
      const me = (L = { t0: performance.now() - (r.elapsed || 0), pace });
      const now = () => crashAt(performance.now() - me.t0, pace);
      sfx('launch');
      engine = loop('rocket');
      let asked = false;
      cash = async () => {
        if (asked || r.over) return;
        asked = true;
        c.main('Cashing out', { cash: true, disabled: true });
        if (!(await c.act(r, { a: 'cash' }))) asked = false;
      };
      const label = setInterval(() => {
        if (!asked && !r.over) c.main('Cash out ' + c.money(c.worth(r, now())), { cash: true });
      }, 60);
      while (!r.over && !c.dead) {
        try {
          await r.wait();
        } catch {
          await c.sleepRaw(500);
        }
      }
      clearInterval(label);
      cash = null;
      engine?.stop();
      engine = null;
      if (c.dead) return null;
      const { point, got } = r.view;
      me.end = Math.log(got || point) / CRASH_SPEED;
      me.out = !!got;
      me.bust = !got;
      say(got || point, got ? 'w' : 'l', got ? `Cashed out. It crashed at ${times(point)}` : 'Crashed');
      draw();
      if (got) sfx('cash');
      else {
        V.boom();
        sfx('boom');
      }
      c.trail(times(point), got && 'w');
      const out = c.finish(r, { mute: !got });
      me.still = true;
      if (!got) c.main('Crashed', { disabled: true });
      await c.sleepRaw(got ? 250 : 800); // a late cash-out tap must not start a new bet
      c.lock(false);
      c.main('Bet');
      return out;
    }
    return {
      opts: [field('Auto cash out at', inp)],
      lock: on => {
        inp.disabled = on;
      },
      destroy: () => engine?.stop(),
      autoReady: () => !!auto || (c.say('Set an auto cash out first'), false),
      resume: fly,
      async primary() {
        if (cash) return cash();
        const r = await c.open({ auto, pace: c.fast ? 2.5 : 1 });
        if (!r) return null;
        c.lock(true);
        sfx('bet');
        return fly(r);
      },
    };
  },
};

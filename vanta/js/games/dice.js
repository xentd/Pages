import { dice as D } from '../engine.js';
import { h, seg, calm, figures } from '../ui.js';
import { sfx } from '../sound.js';
export default {
  id: 'dice',
  name: 'Dice',
  edge: '1.00%',
  rtp: '99%',
  glow: '#1b57ff',
  auto: true,
  how: [
    'Drag the handle to set your target, then roll over or under it.',
    'Rolls run from 0.00 to 99.99 and every number is equally likely.',
    'The lower your chance of winning, the bigger the multiplier.',
  ],
  replay: r => `Rolled ${D.roll(r).toFixed(2)}`,
  create(c) {
    let t = 50,
      over = true;
    const S = c.view({ shadow: 4 }),
      V = c.V.scenes.dice(S, sfx);
    const bar = h('i'),
      range = h('input', { type: 'range', min: 0, max: 100, step: 1, value: t, 'aria-label': 'Target' }),
      num = h('div.num', '50.00'),
      pin = h('div.pinmark', { hidden: true }),
      [trio, set, cells] = figures('Roll over', 'Multiplier', 'Win chance');
    const box = h(
      'div.dice',
      h('div.lane', pin),
      h('div.shaft', h('div.rb', bar), range),
      h(
        'div.ticks',
        [0, 25, 50, 75, 100].map(n => h('span', String(n))),
      ),
    );
    c.scene.append(h('div.lay.dicelay', num, S.el, box, trio));
    const side = seg(
        [
          [true, 'Roll over'],
          [false, 'Roll under'],
        ],
        over,
        v => {
          over = v;
          paint();
        },
      ),
      paint = () => {
        bar.style.setProperty('--t', t);
        box.classList.toggle('under', !over);
        cells[0].previousSibling.textContent = over ? 'Roll over' : 'Roll under';
        set(t.toFixed(2), D.mult(t, over).toFixed(4) + '×', D.chance(t, over).toFixed(2) + '%');
      };
    range.addEventListener('input', () => {
      t = Math.min(98, Math.max(2, +range.value));
      range.value = t;
      sfx('notch');
      paint();
    });
    paint();
    c.main('Roll');
    return {
      opts: [side],
      lock: on => {
        range.disabled = on;
        side.lock(on);
      },
      async primary() {
        const r = await c.open(undefined, { t, over });
        if (!r) return null;
        c.lock(true);
        sfx('bet');
        num.className = 'num';
        const roll = D.roll(r.rnd),
          win = D.wins(roll, t, over),
          ms = c.auto ? 520 : 980;
        let on = true;
        const spin = async () => {
          while (on && !c.dead && !calm()) {
            num.textContent = (Math.random() * 100).toFixed(2);
            await c.sleepRaw(48);
          }
        };
        spin();
        await V.roll(roll, ms);
        on = false;
        num.textContent = roll.toFixed(2);
        num.className = 'num ' + (win ? 'w' : 'l');
        pin.hidden = false;
        pin.className = 'pinmark ' + (win ? 'w' : 'l');
        pin.style.left = roll + '%';
        V.done(win);
        c.trail(roll.toFixed(2), win && 'w');
        const out = c.finish(
          r,
          win ? r.bet * D.mult(t, over) : 0,
          `Rolled ${roll.toFixed(2)}, needed ${over ? 'over' : 'under'} ${t}`,
        );
        c.lock(false);
        return out;
      },
    };
  },
};

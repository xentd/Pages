import { CARS, RACES, bestRace, playRace, racePrice, raceWins, strengths } from '../core/racing.js';
import { h, fill, icon, seg } from '../ui.js';
import { sfx, loop } from '../sound.js';
import { slip } from './slip.js';
const plate = i =>
  h('i.plate', { style: `--a:${CARS[i].paint};--b:${CARS[i].trim}`, 'aria-hidden': 'true' }, String(CARS[i].no));
let no = 1;
export default {
  id: 'race',
  name: 'Night Race',
  edge: '4.00% to 4.75%',
  rtp: '96%',
  size: 'cloth',
  how: [
    'Eight cars, one lap of the city. Back a winner, a top three finish, the first two in order, or one car to beat another.',
    'Every car’s strength changes from race to race, and the prices follow it.',
    'Each price is worked out from the exact chance of that result, less a 4% margin.',
    'The cars are invented and the race is simulated. The finishing order is drawn before the lights go out.',
  ],
  replay: r =>
    playRace(no, r)
      .map(i => CARS[i].name)
      .join(', ') + ` (in race ${no})`,
  create(c) {
    let market = 'win';
    let first = 0;
    let second = 1;
    let playing = false;
    let skipped = false;
    const S = c.view({ fov: 38, shadow: 13, env: 0.42, key: 0.9, rim: 0.4 });
    const V = c.V.scenes.race(S, (n, v) => skipped || sfx(n, v), CARS);
    const speed = S.speed;
    S.speed = () => (skipped ? 0.001 : speed());
    const stage = c.scene.parentElement;
    const live = h('p.sr', { 'aria-live': 'polite' });
    const s = slip(c, {
      go: 'Start the race',
      empty: 'Tap a price to add it to your slip.',
      price: id => racePrice(no, id),
      most: ids => bestRace(ids, id => racePrice(no, id)),
      describe(id) {
        const [a, b] = [CARS[id[1]].name, CARS[id[2]]?.name];
        return {
          w: () => [`${a} to win`, `Race ${no}`],
          p: () => [`${a} in the top three`, `Race ${no}`],
          f: () => [`${a} first, ${b} second`, 'First two in order'],
          v: () => [`${a} to beat ${b}`, 'Head to head'],
        }[id[0]]();
      },
      changed: () =>
        coupon.querySelectorAll('[data-bet]').forEach(b => {
          const on = s.has(b.dataset.bet);
          b.classList.toggle('on', on);
          b.setAttribute('aria-pressed', on);
        }),
    });
    const odd = (id, label, small) =>
      h(
        'button.odd',
        {
          type: 'button',
          'data-bet': id,
          'aria-label': `${label} ${racePrice(no, id).toFixed(2)}`,
          onclick: () => s.toggle(id),
        },
        small && h('small', small),
        ' ',
        h('b', racePrice(no, id).toFixed(2)),
      );
    const title = h('b');
    const turn = by => {
      if (playing) return;
      no = ((no - 1 + by + RACES) % RACES) + 1;
      s.clear();
      draw();
    };
    const rows = h('div.fxs');
    const coupon = h(
      'div.coupon',
      h(
        'div.cp-top',
        h('button.ib', { type: 'button', 'aria-label': 'Previous race', onclick: () => turn(-1) }, icon('left')),
        title,
        h('button.ib', { type: 'button', 'aria-label': 'Next race', onclick: () => turn(1) }, icon('right')),
      ),
      seg(
        [
          ['win', 'Win or top 3'],
          ['two', 'First two'],
          ['duel', 'Head to head'],
        ],
        market,
        v => {
          market = v;
          draw();
        },
      ),
      rows,
    );
    function draw() {
      title.textContent = `Race ${no} of ${RACES}`;
      const w = strengths(no);
      const best = Math.max(...w);
      const all = CARS.map((_, i) => i);
      const rank = [...all].sort((a, b) => w[b] - w[a]);
      const who = i =>
        h(
          'div.car',
          plate(i),
          h('span', CARS[i].name),
          h('i.form', { style: `--w:${Math.round((w[i] / best) * 100)}%` }),
        );
      const chooser = (name, value, not, set) =>
        h(
          'div.cars',
          h('b', name),
          all.map(i =>
            h(
              'button' + (i === value ? '.on' : ''),
              {
                type: 'button',
                disabled: i === not,
                'aria-pressed': String(i === value),
                'aria-label': `${CARS[i].name} ${name.toLowerCase()}, car ${CARS[i].no}`,
                onclick: () => {
                  set(i);
                  draw();
                },
              },
              plate(i),
            ),
          ),
        );
      if (market === 'win')
        fill(
          rows,
          all.map(i =>
            h(
              'div.fx',
              who(i),
              h('div.odds', odd('w' + i, `${CARS[i].name} Win`, 'Win'), odd('p' + i, `${CARS[i].name} Top 3`, 'Top 3')),
            ),
          ),
        );
      else if (market === 'two')
        fill(
          rows,
          chooser('First', first, second, i => (first = i)),
          chooser('Second', second, first, i => (second = i)),
          h('p.fx-note', `${CARS[first].name} wins with ${CARS[second].name} right behind.`),
          h('div.odds.wide1', odd(`f${first}${second}`, 'Add to slip', 'Add to slip')),
        );
      else
        fill(
          rows,
          [0, 2, 4, 6].map(k => {
            const [a, b] = [rank[k], rank[k + 1]];
            return h(
              'div.fx.duel',
              h('div.duo2', who(a), odd(`v${a}${b}`, `${CARS[a].name} beats ${CARS[b].name}`)),
              h('div.duo2', who(b), odd(`v${b}${a}`, `${CARS[b].name} beats ${CARS[a].name}`)),
            );
          }),
          h('p.fx-note', 'Only the two cars count. It doesn’t matter where the rest finish.'),
        );
      s.paint();
    }
    const tower = h('ol.tower');
    const show = on => {
      stage.classList.toggle('coupon-on', !on);
      coupon.hidden = on;
      tower.hidden = !on;
      S.hide(!on);
      S.size();
    };
    c.scene.append(h('div.lay.racelay', coupon, S.el, tower, live));
    draw();
    show(false);
    let engine = null;
    return {
      opts: s.el,
      bet: () => s.paint(),
      lock: s.lock,
      destroy: () => engine?.stop(),
      async primary() {
        if (playing) {
          skipped = true;
          S.jobs.forEach(j => (j.t = j.ms));
          return null;
        }
        if (s.done) {
          s.done = false;
          s.clear();
          show(false);
          turn(1);
          return null;
        }
        if (!s.ready) return null;
        const r = await c.open({ race: no, bets: s.bets() }, s.total());
        if (!r) return null;
        const { order } = r.view;
        playing = true;
        skipped = false;
        c.lock(true);
        sfx('bet');
        const paint = (now, over) =>
          fill(
            tower,
            now.map((i, n) =>
              h('li' + (over && n < 3 ? '.podium' : ''), h('b', String(n + 1)), plate(i), h('span', CARS[i].name)),
            ),
          );
        paint(CARS.map((_, i) => i));
        show(true);
        V.reset();
        c.main('Skip to the finish');
        engine = loop('engine');
        engine.set(0.7, 0.35);
        await V.run(order, 13000, now => {
          paint(now);
          engine.set(1.15, 0.5);
        });
        engine.stop();
        if (c.dead) return null;
        playing = false;
        s.done = true;
        paint(order, true);
        sfx('cheer');
        live.textContent = `${order
          .slice(0, 3)
          .map(i => CARS[i].name)
          .join(', ')}. ${r.note}.`;
        c.trail(CARS[order[0]].name, r.pay > r.bet && 'w');
        c.finish(r);
        c.lock(false);
        s.lock(true);
        s.result(id => raceWins(id, order));
        c.main('Next race');
        return null;
      },
    };
  },
};

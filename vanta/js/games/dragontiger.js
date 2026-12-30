import { card } from '../core/engine.js';
import { dragonTiger } from '../core/more.js';
import { h, cardText, cardName } from '../ui.js';
import { sfx } from '../sound.js';
import { spots } from './spots.js';
const NAMES = ['Dragon', 'Tiger'];
export default {
  id: 'dragontiger',
  name: 'Dragon Tiger',
  edge: '3.85%',
  rtp: '96.2%',
  felt: true,
  chips: true,
  board: 'dragontiger',
  size: 'low',
  how: [
    'One card goes to the dragon and one to the tiger. The higher card wins.',
    'Aces are low and kings are high. Suits only matter for a suited tie.',
    'Dragon and tiger pay 1 to 1. On a tie they give half the bet back.',
    'A tie pays 11.5 to 1. A suited tie, the same rank and suit, pays 49 to 1.',
  ],
  replay: r => {
    const g = dragonTiger(() => card(r));
    return `Dragon ${cardText(g.dragon)}, tiger ${cardText(g.tiger)}`;
  },
  create(c) {
    const s = spots(c);
    const S = c.view({ shadow: 6 });
    const { scenes, V3 } = c.V;
    const T = scenes.table(S, sfx, {
      felt: '#7a1626',
      shoe: [3.5, 0.5, -2.2],
      ring: { cz: -5.4, r: 3.7 },
      tray: -3.25,
    });
    const live = h('p.sr', { 'aria-live': 'polite' });
    const X = [-0.9, 0.9];
    const Z = -0.05;
    const tag = NAMES.map((n, i) => {
      const e = h('span.tag2.pin', n);
      S.label(e, V3(X[i], 0, 1.02));
      return e;
    });
    const z = (k, n, p) => s.spot(k, 'button.zone.' + k, {}, h('b', n), h('span', p));
    c.scene.append(
      h(
        'div.lay',
        S.el,
        h(
          'div.zones.four',
          z('dragon', 'Dragon', '1 to 1'),
          z('tie', 'Tie', '11.5 to 1'),
          z('suited', 'Suited tie', '49 to 1'),
          z('tiger', 'Tiger', '1 to 1'),
        ),
        live,
      ),
    );
    S.frame(
      [
        [-1.72, 0, -0.95],
        [1.72, 0, -0.95],
        [-1.72, 0, 1.24],
        [1.72, 0, 1.24],
      ],
      [0, 1.8, 1],
    );
    s.paint();
    X.forEach((x, i) =>
      T.print(
        1.42,
        1.72,
        (g, w, hi) => {
          g.strokeStyle = i ? '#ffc56ab0' : '#ff8f9fb0';
          g.lineWidth = 9;
          g.beginPath();
          g.roundRect(10, 10, w - 20, hi - 20, 56);
          g.stroke();
          g.fillStyle = i ? '#ffc56a' : '#ff8f9f';
          g.globalAlpha = 0.5;
          g.font = `800 ${w * 0.17}px Archivo, sans-serif`;
          g.textAlign = 'center';
          g.textBaseline = 'middle';
          g.fillText(NAMES[i], w / 2, hi / 2);
        },
        x,
        Z,
      ),
    );
    T.dress(X.map(x => scenes.fan(0, 1, x, Z)));
    return {
      opts: s.opts,
      lock: s.lock,
      async primary() {
        if (!s.total()) return null;
        const r = await c.open(s.params(), s.total());
        if (!r) return null;
        c.lock(true);
        c.main('Dealing', { disabled: true });
        sfx('bet');
        const g = r.view;
        const cards = [g.dragon, g.tiger];
        s.mark(() => false);
        tag.forEach((e, i) => {
          e.className = 'tag2 pin';
          e.textContent = NAMES[i];
        });
        await T.sweep(220);
        // both go down first, then turn over one at a time
        const held = [];
        for (const i of [0, 1]) held.push(await T.deal(null, scenes.fan(0, 1, X[i], Z), { down: true, ms: 380 }));
        for (const i of [0, 1]) {
          await c.sleep(i ? 420 : 200);
          if (c.dead) return null;
          await T.flip(held[i], cards[i]);
          tag[i].textContent = `${NAMES[i]} ${cardText(cards[i])}`;
        }
        live.textContent = `Dragon ${cardName(g.dragon)}. Tiger ${cardName(g.tiger)}. ${r.note}.`;
        if (g.winner === 'tie') {
          tag.forEach(e => e.classList.add('e'));
        } else {
          const i = g.winner === 'dragon' ? 0 : 1;
          tag[i].classList.add('w');
          T.spark(X[i], Z);
        }
        c.trail(g.winner[0].toUpperCase(), { dragon: 'r', tiger: 'gd', tie: 'g' }[g.winner]);
        c.landed(g.winner);
        c.finish(r);
        c.lock(false);
        s.mark(k => k === g.winner || (k === 'suited' && g.suited));
        return null;
      },
    };
  },
};

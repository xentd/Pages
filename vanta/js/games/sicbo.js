import { sicboPays, totalPays } from '../core/more.js';
import { h } from '../ui.js';
import { sfx } from '../sound.js';
import { spots } from './spots.js';
const die = n => h('img', { src: `img/die-${n}.svg`, alt: '' });
const odds = back => `${+(back - 1).toFixed(2)}:1`;
export default {
  id: 'sicbo',
  name: 'Sic Bo',
  edge: '2.78% to 3.70%',
  rtp: '97.2%',
  chips: true,
  board: 'sicbo',
  size: 'cloth',
  how: [
    'Put chips on as many spots as you like, then roll the three dice.',
    'Small covers totals of 4 to 10 and Big covers 11 to 17. Both lose to a triple, and so do Odd and Even.',
    'A single number pays 1 to 1, 2 to 1 or 14 to 1 when it shows on one, two or all three dice.',
    'Doubles need at least two of that number and triples need all three. Any triple covers all six.',
  ],
  replay: r => `Rolled ${[0, 0, 0].map(() => 1 + Math.floor(r() * 6)).join(', ')}`,
  create(c) {
    const s = spots(c);
    const S = c.view({ shadow: 4 });
    const V = c.V.scenes.sicbo(S, sfx);
    const live = h('p.sr', { 'aria-live': 'polite' });
    const tag = h('span.tag2.pin', 'Place your bets');
    S.label(tag, c.V.V3(0, 0.3, 1.42));
    const cell = (k, label, cls, ...kids) => s.spot(k, 'button.sc' + cls, { 'aria-label': label }, kids);
    const wide = (k, name, sub, cls = '') =>
      cell(k, `${name} ${sub}`, '.wide' + cls, h('b', name), ' ', h('small', sub));
    const six = [1, 2, 3, 4, 5, 6];
    c.scene.append(
      h(
        'div.lay.sclay',
        S.el,
        h(
          'div.scboard',
          h(
            'div.sctop',
            wide('small', 'Small', '4 to 10', '.sm'),
            wide('odd', 'Odd', '1:1'),
            wide('any', 'Any triple', '34:1', '.gold'),
            wide('even', 'Even', '1:1'),
            wide('big', 'Big', '11 to 17', '.bg'),
          ),
          h(
            'div.scnum',
            six.map(n => cell(`s${n}`, `Number ${n} 1:1`, '', die(n), h('small', '1:1'))),
            six.map(n => cell(`d${n}`, `Double ${n} 12:1`, '', h('span.pair', die(n), die(n)), h('small', '12:1'))),
            six.map(n =>
              cell(`x${n}`, `Triple ${n} 209:1`, '', h('span.pair', die(n), die(n), die(n)), h('small', '209:1')),
            ),
          ),
          h(
            'div.sctot',
            Array.from({ length: 14 }, (_, i) => i + 4).map(n =>
              cell(
                `t${n}`,
                `Total ${n} ${odds(totalPays(n))}`,
                '',
                h('b', String(n)),
                ' ',
                h('small', odds(totalPays(n))),
              ),
            ),
          ),
        ),
        live,
      ),
    );
    s.paint();
    return {
      opts: s.opts,
      lock: s.lock,
      async primary() {
        if (!s.total()) return null;
        const r = await c.open(s.params(), s.total());
        if (!r) return null;
        c.lock(true);
        c.main('Rolling', { disabled: true });
        sfx('bet');
        s.mark(() => false);
        tag.textContent = 'Rolling';
        const { dice, total } = r.view;
        await V.roll(dice, 1900);
        if (c.dead) return null;
        const triple = dice[0] === dice[1] && dice[1] === dice[2];
        const kind = triple ? 'triple' : total <= 10 ? 'small' : 'big';
        tag.textContent = `${dice.join(' + ')} = ${total}${triple ? ', triple' : ''}`;
        live.textContent = `${r.note}.`;
        V.done(r.pay > r.bet);
        c.trail(String(total), { small: 'pl', big: 'r', triple: 'g' }[kind]);
        c.landed([total, kind]);
        c.finish(r);
        c.lock(false);
        s.mark(k => sicboPays(k, dice) > 0);
        return null;
      },
    };
  },
};

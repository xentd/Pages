import { POKER, pokerHand, deckCard, sample } from '../engine.js';
import { h, cardText, cardName } from '../ui.js';
import { sfx } from '../sound.js';
const SHORT = {
  'Four of a kind': '4 of a kind',
  'Three of a kind': '3 of a kind',
  'Straight flush': 'Str. flush',
  'Jacks or better': 'Jacks+',
};
export default {
  id: 'poker',
  name: 'Poker',
  edge: '0.46%',
  rtp: '99.5%',
  glow: '#5b2be0',
  fresh: true,
  felt: true,
  size: 'low',
  how: [
    'You are dealt five cards. Tap the ones you want to hold, then draw to replace the rest.',
    'A pair of jacks or better returns your bet, and stronger hands pay more.',
    'This is the 9/6 jacks or better pay table. The 0.46% edge assumes perfect play.',
  ],
  replay: r => {
    const d = sample(r, 52, 10).map(deckCard).map(cardText);
    return `Dealt ${d.slice(0, 5).join(' ')}, then ${d.slice(5).join(' ')}`;
  },
  create(c) {
    let R = null,
      deck = [],
      hand = [],
      held = new Set(),
      busy = false;
    const S = c.view({ shadow: 6 }),
      { scenes, V3 } = c.V,
      T = scenes.table(S, sfx, { felt: '#38299a', shoe: [4.2, 0.5, -2] }),
      rows = Object.fromEntries(
        Object.entries(POKER).map(([k, v]) => [
          k,
          h('div', h('span.long', k), h('span.short', SHORT[k] || k), h('b', v + '×')),
        ]),
      ),
      tip = h('p.tip', { 'aria-live': 'polite' }),
      X = i => (i - 2) * 1.09,
      cards = [];
    c.scene.append(h('div.lay', h('div.ptable', Object.values(rows)), S.el, tip));
    S.frame(
      [
        [-2.72, 0, -0.8],
        [2.72, 0, -0.8],
        [-2.72, 0, 1.12],
        [2.72, 0, 1.12],
      ],
      [0, 2.0, 1],
    );
    for (let i = 0; i < 5; i++)
      T.print(
        1.0,
        1.42,
        (g, w, h2) => {
          g.strokeStyle = '#ffffff80';
          g.lineWidth = 14;
          g.setLineDash([50, 34]);
          g.beginPath();
          g.roundRect(20, 20, w - 40, h2 - 40, 120);
          g.stroke();
        },
        X(i),
        0,
      );
    const pads = Array.from({ length: 5 }, (_, i) => {
        const b = h('button', {
          type: 'button',
          disabled: true,
          'aria-pressed': 'false',
          'aria-label': `Card ${i + 1}`,
          onclick: () => toggle(i),
        });
        S.cover(b, V3(X(i) - 0.5, 0, -0.71), V3(X(i) + 0.5, 0, 0.71));
        return b;
      }),
      badge = Array.from({ length: 5 }, (_, i) => {
        const e = h('span.holdtag', { hidden: true }, 'Hold');
        S.label(e, V3(X(i), 0, 0.96));
        return e;
      });
    const light = k => Object.entries(rows).forEach(([n, e]) => e.classList.toggle('on', n === k)),
      at = (i, up) => ({ x: X(i), y: up ? 0.22 : 0.015, z: up ? -0.07 : 0, s: 1, r: 0 }),
      label = () =>
        c.main(held.size === 5 ? 'Keep all five' : `Draw ${5 - held.size} card${held.size === 4 ? '' : 's'}`),
      marks = on =>
        badge.forEach((e, i) => {
          e.hidden = !on;
          e.classList.toggle('on', held.has(i));
        });
    tip.textContent = 'Jacks or better pays from a pair of jacks';
    function toggle(i) {
      if (!R || busy) return;
      held.has(i) ? held.delete(i) : held.add(i);
      pads[i].setAttribute('aria-pressed', held.has(i));
      T.move(cards[i], at(i, held.has(i)), 160);
      sfx('tap');
      marks(true);
      label();
    }
    async function draw() {
      busy = true;
      c.main('Drawing', { disabled: true });
      pads.forEach(b => {
        b.disabled = true;
      });
      marks(false);
      let k = 5;
      const go = [];
      for (let i = 0; i < 5; i++)
        if (!held.has(i)) {
          hand[i] = deck[k++];
          const old = cards[i];
          T.live.delete(old);
          sfx('sweep');
          S.tween(200, t => {
            old.position.z = -t * 5;
          }).then(() => S.scene.remove(old));
          go.push(
            T.deal(hand[i], at(i)).then(q => {
              cards[i] = q;
            }),
          );
          await c.sleep(150);
        } else T.move(cards[i], at(i), 160);
      await Promise.all(go);
      const r = R,
        best = pokerHand(hand),
        v = POKER[best] || 0;
      R = null;
      busy = false;
      light(best);
      tip.textContent = best || 'No pair of jacks or better';
      if (v > 1) T.spark(0, 0, v >= 9);
      c.trail(best ? v + '×' : 'Loss', v > 1 && 'w');
      c.finish(r, r.bet * v, `${best || 'No win'}: ${hand.map(cardText).join(' ')}`);
      c.lock(false);
      c.main('Bet');
    }
    c.main('Bet');
    return {
      opts: [],
      lock() {},
      keys: Object.fromEntries([1, 2, 3, 4, 5].map(i => [i, [`Hold card ${i}`, () => toggle(i - 1)]])),
      destroy: () => {
        if (R && !busy) {
          held = new Set([0, 1, 2, 3, 4]);
          draw();
        }
      },
      async primary() {
        if (R) {
          if (!busy) await draw();
          return null;
        }
        const r = c.open();
        if (!r) return null;
        R = r;
        busy = true;
        c.lock(true);
        c.main('Dealing', { disabled: true });
        light();
        held = new Set();
        tip.textContent = 'Dealing';
        deck = sample(r.rnd, 52, 10).map(deckCard);
        hand = deck.slice(0, 5);
        await T.sweep(200);
        const go = [];
        for (let i = 0; i < 5; i++) {
          go.push(
            T.deal(hand[i], at(i)).then(q => {
              cards[i] = q;
            }),
          );
          pads[i].setAttribute('aria-pressed', 'false');
          pads[i].setAttribute('aria-label', cardName(hand[i]));
          await c.sleep(120);
        }
        await Promise.all(go);
        busy = false;
        const now = pokerHand(hand);
        light(now);
        tip.textContent = now ? `You have ${now.toLowerCase()}. Tap cards to hold` : 'Tap the cards you want to hold';
        pads.forEach(b => {
          b.disabled = false;
        });
        marks(true);
        label();
        if (c.dead) {
          held = new Set([0, 1, 2, 3, 4]);
          await draw();
        }
        return null;
      },
    };
  },
};

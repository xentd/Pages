import { bjValue } from '../core/engine.js';
import { Round, advise } from '../core/blackjack.js';
import { h, icon, cardText, cardName, toggle } from '../ui.js';
import { sfx } from '../sound.js';
const FELT = { noir: '#2a2e39', emerald: '#0f7a4a', ruby: '#a81f3a', sapphire: '#1f46c2' },
  WORD = { blackjack: 'Blackjack', win: 'Win', push: 'Push', lose: 'Lose', bust: 'Bust' };
export default {
  id: 'blackjack',
  name: 'Blackjack',
  edge: 'about 0.4%',
  rtp: '99.6%',
  glow: '#c21030',
  felt: true,
  size: 'two',
  how: [
    'Get closer to 21 than the dealer without going over. Blackjack pays 3 to 2.',
    'The cards come from a six-deck shoe, freshly shuffled for every round.',
    'The dealer checks for blackjack with an ace or ten showing, and stands on every 17.',
    'Double on any first two cards, including after a split. Split pairs to make up to four hands. Split aces get one card each.',
    'When the dealer shows an ace you can insure for half your bet. It pays 2 to 1, but has a 7% house edge.',
    'The 0.4% edge assumes textbook play. Turn on Show best move to learn it.',
  ],
  replay: r => {
    const g = new Round(r, 100);
    return `You: ${g.hands[0].cards.map(cardText).join(' ')}. Dealer: ${cardText(g.dealer[0])}, then ${cardText(g.dealer[1])} face down`;
  },
  create(c) {
    const S = c.view({ shadow: 7 }),
      { scenes, V3 } = c.V,
      T = scenes.table(S, sfx, {
        felt: FELT[c.room?.id] || '#0f7347',
        shoe: [3.5, 0.5, -2.2],
        trim: '#e9ecf3',
        rail: { cz: -5.6, r: 8.75, text: 5.56 },
      }),
      dTag = h('span.tag2', 'Dealer'),
      say = h('p.sr', { 'aria-live': 'polite' }),
      PZ = 1.42,
      DZ = -1.66;
    let R = null, // the round
      g = null, // the table as the player may see it, with the rules to ask it questions
      busy = false,
      dealt = [],
      seats = [],
      hint = false,
      shown = [],
      hole = false;
    const look = r => Object.assign(Object.create(Round.prototype), r.view);
    c.scene.append(h('div.lay', S.el, say));
    S.frame(
      [
        [-2.35, 0, -3.0],
        [2.35, 0, -3.0],
        [-2.35, 0, 3.42],
        [2.35, 0, 3.42],
      ],
      [0, 1.9, 1],
    );
    S.label(dTag, V3(0, 0, -0.66));
    T.arc('BLACKJACK PAYS 3 TO 2', 5.56, 0.36);
    const ring = T.print(
      0.98,
      0.98,
      (q, w) => {
        q.strokeStyle = '#ffffff';
        q.lineWidth = 12;
        q.beginPath();
        q.arc(w / 2, w / 2, w * 0.46, 0, 7);
        q.stroke();
      },
      0,
      2.48,
    );
    const size = n => [1, 1, 0.84, 0.6, 0.45][n],
      X = (i, n) => (i - (n - 1) / 2) * [0, 0, 2.36, 1.62, 1.19][n],
      spot = (i, n, k, of) =>
        scenes.fan(
          k,
          of,
          X(i, n),
          PZ + (1 - size(n)) * 0.35,
          size(n),
          of > 4 ? 0.34 : of > 2 || n > 2 ? 0.46 : undefined,
        );
    const points = x => {
      const v = bjValue(x);
      return v.soft && v.total < 21 ? `${v.total - 10} or ${v.total}` : String(v.total);
    };
    /** Puts every hand, chip stack and total where it belongs for the number of hands in play. */
    function layout(ms = 240) {
      const n = seats.length;
      ring.visible = n < 2;
      seats.forEach((s, i) => {
        s.cards.forEach((k, j) => T.move(k, spot(i, n, j, s.cards.length), ms));
        s.x = X(i, n);
        s.z = PZ + (1 - size(n)) * 0.35;
        T.slide(s.chips, s.x, 2.48, ms);
        s.chips.scale.setScalar(n > 2 ? 0.8 : 1);
      });
      S.pin();
    }
    const seat = bet => {
      const s = { cards: [], vals: [], tag: h('span.tag2'), chips: T.chips(bet, 0, 2.48), x: 0, z: PZ, bet };
      s.pin = S.label(s.tag, () => V3(s.x, 0, s.z - 0.71 * size(seats.length || 1) - 0.25), { keep: true });
      return s;
    };
    function tags(end) {
      // totals only ever count the cards already on the table
      dTag.textContent = shown.length
        ? `Dealer ${hole && !end && bjValue(shown).total < 17 ? points(shown) : bjValue(shown).total}`
        : 'Dealer';
      if (hole && shown.length === 2 && bjValue(shown).total === 21) dTag.textContent = 'Dealer blackjack';
      seats.forEach((s, i) => {
        const q = g.hands[i],
          done = end && q?.res,
          t = s.vals.length ? points(s.vals) : '';
        s.tag.className =
          'tag2 pin' +
          (seats.length > 2 ? ' sm' : '') +
          (done
            ? ' ' + { win: 'w', blackjack: 'w', push: 'e', lose: 'l', bust: 'l' }[q.res]
            : g?.phase === 'play' && !busy && i === g.turn
              ? ' on'
              : '');
        s.tag.textContent = done
          ? g.natural(q)
            ? q.res === 'push'
              ? 'Blackjack push'
              : 'Blackjack'
            : `${bjValue(s.vals).total} ${WORD[q.res]}`
          : bjValue(s.vals).total > 21
            ? `${bjValue(s.vals).total} Bust`
            : t;
      });
      S.pin();
    }
    const give = async (i, k) => {
        const s = seats[i];
        s.vals.push(k);
        s.cards.forEach((q, j) => T.move(q, spot(i, seats.length, j, s.vals.length)));
        const q = await T.deal(k, spot(i, seats.length, s.vals.length - 1, s.vals.length));
        s.cards.push(q);
        tags();
      },
      house = async (k, down) => {
        const n = dealt.length + 1;
        dealt.forEach((q, j) => T.move(q, scenes.fan(j, n, 0, DZ)));
        const q = await T.deal(k, scenes.fan(n - 1, n, 0, DZ), { down });
        dealt.push(q);
        if (!down) shown.push(k);
        tags();
      };
    async function play(ev) {
      for (const e of ev) {
        if (c.dead) return;
        if (e.t === 'card') {
          await give(e.hand, e.card);
          await c.sleep(60);
        }
        if (e.t === 'turn') await c.sleep(160);
        if (e.t === 'double') {
          const s = seats[e.hand];
          const x = T.chips(s.bet, s.x + 0.72 * size(seats.length), 2.48);
          s.more = x;
          await c.sleep(140);
        }
        if (e.t === 'split') {
          const s = seats[e.hand],
            q = s.cards.pop(),
            v = s.vals.pop(),
            n = seat(s.bet);
          n.cards = [q];
          n.vals = [v];
          seats.splice(e.hand + 1, 0, n);
          sfx('chip');
          layout(320);
          tags();
          await c.sleep(360);
        }
        if (e.t === 'bust') {
          sfx('bust');
          tags();
          await c.sleep(260);
        }
        if (e.t === 'hole') {
          await c.sleep(180);
          await T.flip(dealt[1], g.dealer[1]);
          hole = true;
          shown.push(g.dealer[1]);
          tags();
          await c.sleep(300);
        }
        if (e.t === 'dealer') {
          await house(e.card);
          await c.sleep(300);
        }
      }
    }
    /** Pays the winners and clears the losers off the felt. */
    function settle() {
      const r = R;
      R = null;
      busy = false;
      if (c.dead) return;
      c.trail(r.pay > r.bet ? 'Win' : r.pay === r.bet ? 'Push' : 'Loss', r.pay > r.bet && 'w');
      c.finish(r);
      c.lock(false);
      c.main('Bet');
      tags(true);
      say.textContent = `Dealer ${g.dealer.map(cardName).join(', ')}. ${r.note}.`;
      seats.forEach((s, i) => {
        const { res, doubled } = g.hands[i];
        if (res === 'win' || res === 'blackjack') {
          const w = T.chips(s.bet * (doubled ? 2 : 1) * (res === 'blackjack' ? 1.5 : 1), 0, DZ);
          T.slide(w, s.x - 0.74 * size(seats.length), 2.48, 520);
          s.won = w;
          w.scale.setScalar(seats.length > 2 ? 0.8 : 1);
          T.spark(s.x, s.z, res === 'blackjack');
        } else if (res !== 'push') {
          [s.chips, s.more].filter(Boolean).forEach(x => T.slide(x, 0, -5, 460, true));
          s.chips = s.more = null;
        }
      });
    }
    async function act(what) {
      const r = R;
      if (!r || busy || !g.can(what)) return;
      const cost = g.cost(what) / 100;
      if (cost > c.funds()) return c.broke();
      busy = true;
      buttons();
      const ok = await c.act(r, { a: what });
      if (!ok) {
        busy = false;
        return buttons();
      }
      if (cost) sfx('chip');
      g = look(r);
      await play(r.view.events);
      if (R !== r || c.dead) return;
      if (r.over) return settle();
      busy = false;
      tags();
      buttons();
    }
    const NAME = { hit: 'Hit', stand: 'Stand', double: 'Double', split: 'Split' };
    function buttons() {
      const best = hint && !busy && g ? advise(g) : null;
      const b = (what, text, sub) =>
        h(
          'button.btn.play.' + what + (best === what ? '.best' : ''),
          { type: 'button', disabled: busy || !g.can(what), onclick: () => act(what) },
          icon(what in NAME ? what : 'shield'),
          h('b', text),
          sub && h('small', sub),
        );
      if (!busy && g.phase === 'insure')
        return c.moves([b('insure', 'Insurance', c.money(g.cost('insure') / 100)), b('decline', 'No thanks')]);
      c.moves(Object.entries(NAME).map(([k, t]) => b(k, t)));
    }
    /** Deals a round onto the table, or sets out one that was left part way through. */
    async function start(r) {
      R = r;
      busy = true;
      seats.forEach(s => {
        s.pin.drop();
        [s.chips, s.more, s.won].filter(Boolean).forEach(x => T.drop(x));
      });
      seats = [];
      dealt = [];
      shown = [];
      hole = false;
      g = look(r);
      const { hands, dealer } = g;
      buttons();
      await T.sweep(240);
      seats = hands.map(() => null);
      hands.forEach((q, i) => (seats[i] = seat(r.first)));
      layout(0);
      tags();
      await give(0, hands[0].cards[0]);
      await house(dealer[0]);
      if (hands[0].cards[1]) await give(0, hands[0].cards[1]);
      await house(null, true);
      for (const [i, q] of hands.entries()) for (const k of q.cards.slice(i ? 0 : 2)) await give(i, k);
      hands.forEach((q, i) => {
        if (q.doubled) seats[i].more = T.chips(r.first, seats[i].x + 0.72 * size(seats.length), 2.48);
      });
      if (c.dead || R !== r) return;
      say.textContent = `You have ${hands[0].cards.map(cardName).join(' and ')}. Dealer shows ${cardName(dealer[0])}.`;
      if (r.over) {
        await play([{ t: 'hole' }]);
        return settle();
      }
      busy = false;
      tags();
      buttons();
    }
    c.main('Bet');
    const tip = toggle('Show best move', hint, v => {
        hint = v;
        if (R && !busy) buttons();
      }),
      key = w => () => act(w);
    return {
      opts: [tip],
      lock() {},
      keys: {
        h: ['Hit', key('hit')],
        s: ['Stand', key('stand')],
        d: ['Double', key('double')],
        p: ['Split', key('split')],
      },
      resume: start,
      async primary() {
        if (R) return null;
        const r = await c.open({});
        if (!r) return null;
        c.lock(true);
        await start(r);
        return null;
      },
    };
  },
};

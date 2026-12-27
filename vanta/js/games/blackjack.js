import { bjValue } from '../engine.js';
import { Round, advise } from '../blackjack.js';
import { store } from '../store.js';
import { h, amt, cardText, cardName, toggle } from '../ui.js';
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
    const g = new Round(r, 1);
    return `You: ${g.hands[0].cards.map(cardText).join(' ')}. Dealer: ${cardText(g.dealer[0])}, then ${cardText(g.dealer[1])} face down`;
  },
  create(c) {
    const S = c.view({ shadow: 7 }),
      { scenes, V3 } = c.V,
      T = scenes.table(S, sfx, { felt: FELT[c.room?.id] || '#0f7347', shoe: [3.7, 0.5, -2.7] }),
      dTag = h('span.tag2', 'Dealer'),
      say = h('p.sr', { 'aria-live': 'polite' }),
      PZ = 1.42,
      DZ = -1.66;
    let R = null,
      g = null,
      busy = false,
      dealt = [],
      seats = [],
      hint = false,
      shown = [],
      hole = false;
    c.scene.append(h('div.lay', S.el, say));
    S.frame(
      [
        [-2.35, 0, -2.4],
        [2.35, 0, -2.4],
        [-2.35, 0, 2.98],
        [2.35, 0, 2.98],
      ],
      [0, 1.9, 1],
    );
    S.label(dTag, V3(0, 0, -0.66));
    T.print(
      4.5,
      0.62,
      (q, w, H) => {
        q.fillStyle = '#ffe0a0';
        q.textAlign = 'center';
        q.textBaseline = 'middle';
        q.font = `780 ${H * 0.56}px Archivo`;
        q.letterSpacing = '5px';
        q.fillText('Blackjack pays 3 to 2', w / 2, H * 0.47, w * 0.98);
      },
      0,
      0.02,
    );
    const ring = T.print(
      0.98,
      0.98,
      (q, w) => {
        q.strokeStyle = '#ffe0a0';
        q.lineWidth = 14;
        q.beginPath();
        q.arc(w / 2, w / 2, w * 0.46, 0, 7);
        q.stroke();
      },
      0,
      2.48,
    );
    const size = n => [1, 1, 0.84, 0.6, 0.45][n],
      X = (i, n) => (i - (n - 1) / 2) * [0, 0, 2.36, 1.62, 1.19][n],
      spot = (i, n, k, of) => scenes.fan(k, of, X(i, n), PZ + (1 - size(n)) * 0.35, size(n), of > 4 ? 0.34 : 0.46);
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
    async function settle() {
      const r = R,
        note = `${g.hands.map((q, i) => (g.natural(q) ? 'Blackjack' : bjValue(q.cards).total)).join(' and ')} against ${g.dealerNatural ? 'blackjack' : bjValue(g.dealer).total}${g.insured ? ', insured' : ''}`,
        pay = g.back;
      R = null;
      busy = false;
      c.trail(pay > r.bet ? 'Win' : pay === r.bet ? 'Push' : 'Loss', pay > r.bet && 'w');
      c.finish(r, pay, note);
      c.lock(false);
      c.main('Bet');
      if (c.dead) return;
      tags(true);
      say.textContent = `Dealer ${g.dealer.map(cardName).join(', ')}. ${note}.`;
      seats.forEach((s, i) => {
        const res = g.hands[i].res,
          all = [s.chips, s.more].filter(Boolean);
        if (res === 'win' || res === 'blackjack') {
          const w = T.chips(s.bet * (g.hands[i].doubled ? 2 : 1) * (res === 'blackjack' ? 1.5 : 1), 0, DZ);
          T.slide(w, s.x - 0.74 * size(seats.length), 2.48, 520);
          s.won = w;
          w.scale.setScalar(seats.length > 2 ? 0.8 : 1);
          T.spark(s.x, s.z, res === 'blackjack');
        } else if (res !== 'push') {
          s.chips = null;
          all.forEach(x => T.slide(x, 0, -5, 460, true));
          s.more = null;
        }
      });
    }
    async function act(what) {
      if (!R || busy || !g.can(what)) return;
      const cost = g.cost(what);
      if (cost && !R.raise(cost)) return c.broke();
      busy = true;
      if (cost) sfx('chip');
      buttons();
      await play(g.move(what));
      if (!R) return;
      busy = false;
      if (c.dead) {
        g.finish();
        return settle();
      }
      if (g.phase === 'over') return settle();
      tags();
      buttons();
    }
    function buttons() {
      const off = busy,
        best = hint && !busy && g ? advise(g) : null,
        b = (what, text) =>
          h(
            'button.btn' + (best === what ? '.best' : ''),
            {
              type: 'button',
              disabled: off || !g.can(what) || g.cost(what) > store.state.balance,
              onclick: () => act(what),
            },
            text,
          );
      if (!busy && g.phase === 'insure')
        return c.moves([b('insure', `Insure for ${amt(g.cost('insure'))}`), b('decline', 'No insurance')]);
      if (g.phase === 'over')
        return c.moves(
          ['Hit', 'Stand', 'Double', 'Split'].map(t => h('button.btn', { type: 'button', disabled: true }, t)),
        );
      c.moves([b('hit', 'Hit'), b('stand', 'Stand'), b('double', 'Double'), b('split', 'Split')]);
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
      destroy: () => {
        if (R && !busy) {
          g.finish();
          settle();
        }
      },
      async primary() {
        if (R) return null;
        const r = c.open();
        if (!r) return null;
        R = r;
        busy = true;
        c.lock(true);
        seats.forEach(s => {
          s.pin.drop();
          [s.chips, s.more, s.won].filter(Boolean).forEach(x => T.drop(x));
        });
        seats = [];
        dealt = [];
        shown = [];
        hole = false;
        g = new Round(r.rnd, r.bet);
        const over = g.phase === 'over',
          first = g.hands[0].cards.slice(0, 2);
        c.moves(['Hit', 'Stand', 'Double', 'Split'].map(t => h('button.btn', { type: 'button', disabled: true }, t)));
        await T.sweep(240);
        seats = [seat(r.bet)];
        ring.visible = true;
        tags();
        await give(0, first[0]);
        await house(g.dealer[0]);
        await give(0, first[1]);
        await house(g.dealer[1], true);
        say.textContent = `You have ${first.map(cardName).join(' and ')}. Dealer shows ${cardName(g.dealer[0])}.`;
        if (over) {
          const ev = [];
          ev.push({ t: 'hole' });
          await play(ev);
          await settle();
          return null;
        }
        busy = false;
        if (c.dead) {
          g.finish();
          await settle();
          return null;
        }
        tags();
        buttons();
        return null;
      },
    };
  },
};

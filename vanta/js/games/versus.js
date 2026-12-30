/* Three Card Poker and Casino Hold'em: an ante, a look at your cards, then match it or fold against the dealer. */
import { ANTE_BONUS, PLUS, holdemName, best, three, threeName } from '../core/poker.js';
import { deckCard, sample } from '../core/engine.js';
import { h, icon, cardText, cardName, field } from '../ui.js';
import { sfx } from '../sound.js';

const low = s => s.toLowerCase();
/** Everything the two tables share. `o` says how many cards go where and what the bets are called. */
const table = o => ({
  felt: true,
  size: 'two',
  create(c) {
    const S = c.view({ shadow: 7 });
    const { scenes, V3 } = c.V;
    const T = scenes.table(S, sfx, {
      felt: o.cloth,
      shoe: [3.5, 0.5, -2.2],
      trim: '#e9c98a',
      rail: { cz: -5.6, r: 8.75, text: o.text },
    });
    const say = h('p.sr', { 'aria-live': 'polite' });
    const tag = { dealer: h('span.tag2', 'Dealer'), you: h('span.tag2', 'You') };
    let R = null;
    let busy = false;
    let held = { dealer: [], you: [], board: [] };
    let chips = {};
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
    const pins = Object.fromEntries(
      Object.entries(tag).map(([k, e]) => [k, S.label(e, V3(0, 0, o.tags[k]), { keep: true })]),
    );
    T.arc(o.rule, o.text, 0.21, '#f3dcae');
    for (const [name, [x, z]] of Object.entries(o.spots))
      T.print(
        0.86,
        0.86,
        (q, w) => {
          q.strokeStyle = q.fillStyle = '#ffffff';
          q.lineWidth = w * 0.014;
          q.beginPath();
          q.arc(w / 2, w / 2, w * 0.46, 0, 7);
          q.stroke();
          q.font = `760 ${w * (name.length > 5 ? 0.17 : 0.22)}px Archivo`;
          q.textAlign = 'center';
          q.textBaseline = 'middle';
          q.fillText(name, w / 2, w / 2);
        },
        x,
        z,
        320,
      );
    const place = (who, i) => {
      const [n, x, z, s, step] = o.rows[who];
      return scenes.fan(i, n, x, z, s, step);
    };
    const all = Object.entries(o.rows).flatMap(([who, [n]]) => Array.from({ length: n }, (_, i) => [who, i]));
    const put = (name, amount) => (chips[name] = [...(chips[name] || []), T.chips(amount, ...o.spots[name])]);
    const wipe = () => {
      Object.values(chips)
        .flat()
        .forEach(x => T.drop(x));
      chips = {};
    };
    const label = (who, text, cls = '') => {
      tag[who].className = 'tag2 pin' + (cls && ' ' + cls);
      tag[who].textContent = text;
      S.pin();
    };
    const deal = async (who, i, card, q) => held[who].push(await T.deal(card, place(who, i), q));
    function buttons() {
      const v = R.view;
      const cost = (o.times * v.ante) / 100;
      const b = (what, pic, text, sub) =>
        h(
          'button.btn.play.' + what,
          { type: 'button', disabled: busy, onclick: () => act(what) },
          icon(pic),
          h('b', text),
          h('small', sub),
        );
      c.moves([b(o.go, 'hit', o.goText, c.money(cost)), b('fold', 'stand', 'Fold', 'Lose the ante')]);
    }
    /** What the player holds, and the side bet if it has already come in. */
    const mine = v => label('you', v.name, 'on');
    async function start(r) {
      R = r;
      busy = true;
      const v = r.view;
      wipe();
      label('you', 'You');
      label('dealer', 'Dealer');
      buttons();
      await T.sweep(240);
      held = { dealer: [], you: [], board: [] };
      put('Ante', v.ante / 100);
      if (v.plus) put('Pair Plus', v.plus / 100);
      const n = o.rows.you[0];
      for (let i = 0; i < n; i++) {
        if (c.dead || R !== r) return;
        await deal('you', i, v.hand[i], { ms: 300 });
        await deal('dealer', i, null, { ms: 300, down: true });
      }
      for (let i = 0; i < (v.board?.length || 0); i++) {
        if (c.dead || R !== r) return;
        await deal('board', i, v.board[i], { ms: 300 });
      }
      if (c.dead || R !== r) return;
      mine(v);
      say.textContent = `You have ${v.hand.map(cardName).join(', ')}${v.board ? `. On the table, ${v.board.map(cardName).join(', ')}` : ''}. ${v.name}.`;
      busy = false;
      buttons();
    }
    async function act(what) {
      const r = R;
      if (!r || busy) return;
      const cost = what === 'fold' ? 0 : (o.times * r.view.ante) / 100;
      if (cost > c.funds()) return c.broke();
      busy = true;
      buttons();
      if (!(await c.act(r, { a: what }))) {
        busy = false;
        return buttons();
      }
      const v = r.view;
      if (cost) put(o.goSpot, cost);
      for (let i = 3; i < (v.board?.length || 0); i++) {
        await deal('board', i, v.board[i], { ms: 380 });
        await c.sleep(160);
      }
      if (what !== 'fold' && !c.dead) {
        label('you', v.name);
        await c.sleep(180);
        for (const [i, k] of held.dealer.entries()) await T.flip(k, v.dealer[i], 320);
        await c.sleep(220);
      }
      if (c.dead || R !== r) return;
      close(r, what);
    }
    function close(r, what) {
      const v = r.view;
      const folded = what === 'fold';
      const won = r.pay > r.bet;
      R = null;
      busy = false;
      c.trail(won ? 'Win' : r.pay === r.bet ? 'Push' : folded ? 'Fold' : 'Loss', won && 'w');
      c.finish(r);
      c.lock(false);
      c.main('Bet');
      const beaten = !folded && !/lost$/.test(r.note);
      label('you', folded ? 'Folded' : v.name, folded ? 'l' : /tied$/.test(r.note) ? 'e' : beaten ? 'w' : 'l');
      if (!folded) label('dealer', v.plays ? v.dealerName : 'Doesn’t play');
      say.textContent = `Dealer has ${v.dealer.map(cardName).join(', ')}. ${r.note}.`;
      const lose = name => {
        (chips[name] || []).forEach(x => T.slide(x, 0, -5, 460, true));
        delete chips[name];
      };
      if (!v.plusBack) lose('Pair Plus');
      if (!beaten) {
        lose('Ante');
        lose(o.goSpot);
      }
      if (won) {
        const pile = T.chips(r.pay - r.bet, 0, o.rows.dealer[2]);
        chips.won = [pile];
        T.slide(pile, ...o.pile, 560);
        T.spark(0, o.rows.you[2], r.pay >= r.bet * 3);
      }
    }
    T.dress(all.map(([who, i]) => place(who, i)));
    c.main('Bet');
    const plus =
      o.plus && h('input.in', { type: 'number', inputmode: 'decimal', min: 0, step: 'any', placeholder: 'Off' });
    return {
      opts: plus ? [field('Pair Plus', plus)] : [],
      lock: on => plus && (plus.disabled = on),
      keys: {
        p: [o.goText, () => act(o.go)],
        f: ['Fold', () => act('fold')],
      },
      destroy: () => Object.values(pins).forEach(x => x?.drop?.()),
      resume: start,
      async primary() {
        if (R) return null;
        const side = plus ? Math.max(0, Math.round((+plus.value || 0) * 100)) : 0;
        const r = await c.open(side ? { plus: side } : {}, Math.round(c.bet() * 100 + side) / 100);
        if (!r) return null;
        c.lock(true);
        await start(r);
        return null;
      },
    };
  },
});
const pays = list =>
  Object.entries(list)
    .sort((a, b) => b[1] - a[1])
    .map(([k, v]) => `${low(k)} ${v} to 1`)
    .join(', ');

export const threecard = {
  id: 'three',
  name: 'Three Card Poker',
  edge: '3.37%',
  rtp: '96.6%',
  how: [
    'Bet the ante. You and the dealer get three cards each. Match the ante to play, or fold and lose it.',
    'The dealer needs a queen or better to play. If they don’t have it, the ante pays 1 to 1 and your play bet comes back.',
    'If the dealer plays, the better hand wins 1 to 1 on both bets. With three cards, a straight beats a flush.',
    `The ante earns a bonus on strong hands, win or lose: ${pays(ANTE_BONUS)}.`,
    `Pair Plus is a side bet on your own cards: ${pays(PLUS)}. Its house edge is 2.32%.`,
    'The best play is simple: match the ante with queen, six, four or better, and fold anything lower. The 3.37% edge assumes that.',
  ],
  replay: r => {
    const d = sample(r, 52, 6).map(deckCard);
    const show = x => `${x.map(cardText).join(' ')} (${low(threeName(three(x)))})`;
    return `You: ${show(d.slice(0, 3))}. Dealer: ${show(d.slice(3))}`;
  },
  ...table({
    cloth: '#8a1530',
    text: 5.4,
    rule: 'DEALER PLAYS WITH QUEEN HIGH OR BETTER',
    rows: { dealer: [3, 0, -1.72, 1, 1.07], you: [3, 0, 2.12, 1, 1.07] },
    tags: { dealer: -0.72, you: 1.14 },
    spots: { 'Pair Plus': [-1.2, 0.42], Ante: [0, 0.42], Play: [1.2, 0.42] },
    pile: [2.04, 0.42],
    go: 'play',
    goText: 'Play',
    goSpot: 'Play',
    times: 1,
    plus: true,
  }),
};
export const holdem = {
  id: 'holdem',
  name: 'Casino Hold’em',
  edge: '2.16%',
  rtp: '97.8%',
  how: [
    'Bet the ante. You and the dealer get two cards each, and three go face up in the middle for you both to use.',
    'Call with twice the ante to see the last two, or fold and lose the ante. The best five cards out of seven win.',
    'The dealer needs a pair of fours or better to play. If they don’t have it, your call comes back and the ante is paid.',
    'The ante pays 1 to 1, or more on strong hands: flush 2, full house 3, four of a kind 10, straight flush 20, royal flush 100. The call pays 1 to 1.',
    'Most hands are worth calling: about four in every five. Fold when you have nothing and little chance of improving. The 2.16% edge assumes the best choice every time.',
  ],
  replay: r => {
    const d = sample(r, 52, 9).map(deckCard);
    const [you, dealer, board] = [d.slice(0, 2), d.slice(2, 4), d.slice(4)];
    const show = x => `${x.map(cardText).join(' ')} (${low(holdemName(best([...x, ...board])))})`;
    return `You: ${show(you)}. Dealer: ${show(dealer)}. On the table: ${board.map(cardText).join(' ')}`;
  },
  ...table({
    cloth: '#1c2f8f',
    text: 8.2,
    rule: 'DEALER PLAYS WITH A PAIR OF FOURS OR BETTER',
    rows: { dealer: [2, 0, -1.98, 0.86, 1.05], you: [2, 0, 1.62, 0.9, 1.05], board: [5, 0, -0.18, 0.86, 1.05] },
    tags: { dealer: -1.1, you: 0.71 },
    spots: { Ante: [-1.62, 1.5], Call: [1.62, 1.5] },
    pile: [2.16, 0.78],
    go: 'call',
    goText: 'Call',
    goSpot: 'Call',
    times: 2,
  }),
};

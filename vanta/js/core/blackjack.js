/* Blackjack rules, with no page code, so tests/odds.mjs can play millions of hands. All amounts are whole cents.
   Six decks, dealer stands on all 17s and checks for blackjack, blackjack pays 3 to 2, insurance pays 2 to 1,
   double any first two cards (also after a split), split to four hands, split aces get one card each. */
import { bjValue as value } from './engine.js';
export const DECKS = 6,
  MAX_HANDS = 4;
const ten = c => Math.min(10, c.r),
  pay = Math.floor;

export class Round {
  constructor(rnd, bet) {
    this.rnd = rnd;
    this.unit = bet;
    this.used = new Map();
    this.left = DECKS * 52;
    this.dealer = [];
    this.insured = 0;
    this.turn = 0;
    this.phase = 'play';
    this.shown = false;
    const a = this.draw(),
      up = this.draw(),
      b = this.draw(),
      hole = this.draw();
    this.dealer = [up, hole];
    this.hands = [this.hand([a, b])];
    if (up.r === 1) this.phase = 'insure';
    else this.peek([]);
  }
  /** The next card of a shuffled shoe: no card can come out more often than it is in there. */
  draw() {
    const j = Math.floor(this.rnd() * this.left--),
      pick = this.used.get(j) ?? j;
    this.used.set(j, this.used.get(this.left) ?? this.left);
    return { r: (pick % 13) + 1, s: Math.floor(pick / 13) % 4 };
  }
  hand(cards, o = {}) {
    return { cards, bet: this.unit, split: false, aces: false, doubled: false, done: false, ...o };
  }
  get now() {
    return this.phase === 'play' ? this.hands[this.turn] : null;
  }
  natural(h) {
    return !h.split && h.cards.length === 2 && value(h.cards).total === 21;
  }
  get dealerNatural() {
    return value(this.dealer).total === 21 && this.dealer.length === 2;
  }
  can(what) {
    if (this.phase === 'insure') return what === 'decline' || (what === 'insure' && this.unit > 1);
    const h = this.now;
    if (!h) return false;
    const two = h.cards.length === 2;
    if (what === 'hit' || what === 'stand') return true;
    if (what === 'double') return two && !h.aces;
    return what === 'split' && two && !h.aces && this.hands.length < MAX_HANDS && ten(h.cards[0]) === ten(h.cards[1]);
  }
  /** What a move adds to the stake. */
  cost(what) {
    return what === 'insure' ? pay(this.unit / 2) : what === 'double' ? this.now.bet : what === 'split' ? this.unit : 0;
  }
  /** Makes a move and returns what happened, in order, for the table to act out. */
  move(what) {
    if (!this.can(what)) return [];
    const ev = [];
    if (this.phase === 'insure') {
      if (what === 'insure') {
        this.insured = this.cost('insure');
        ev.push({ t: 'insured' });
      }
      this.phase = 'play';
      return this.peek(ev);
    }
    const h = this.now,
      i = this.turn,
      add = (n, k) => {
        const c = this.draw();
        this.hands[n].cards.push(c);
        ev.push({ t: 'card', hand: n, card: c, ...k });
      };
    if (what === 'stand') h.done = true;
    if (what === 'hit') add(i);
    if (what === 'double') {
      h.bet *= 2;
      h.doubled = h.done = true;
      ev.push({ t: 'double', hand: i });
      add(i, { doubled: true });
    }
    if (what === 'split') {
      const aces = h.cards[0].r === 1,
        b = h.cards.pop();
      h.split = true;
      h.aces = aces;
      this.hands.splice(i + 1, 0, this.hand([b], { split: true, aces }));
      ev.push({ t: 'split', hand: i });
      add(i);
    }
    return this.next(ev);
  }
  next(ev) {
    while (this.turn < this.hands.length) {
      // skip finished hands, and give a waiting split hand its second card
      const h = this.now;
      if (h.cards.length === 1) {
        const c = this.draw();
        h.cards.push(c);
        ev.push({ t: 'turn', hand: this.turn }, { t: 'card', hand: this.turn, card: c });
      }
      const v = value(h.cards).total;
      if (v > 21) {
        h.done = true;
        ev.push({ t: 'bust', hand: this.turn });
      }
      if (v === 21 || h.aces) h.done = true;
      if (!h.done) return ev;
      this.turn++;
    }
    return this.house(ev);
  }
  peek(ev) {
    if (this.dealerNatural || this.natural(this.hands[0])) return this.house(ev);
    return this.next(ev);
  }
  house(ev) {
    this.phase = 'over';
    this.shown = true;
    ev.push({ t: 'hole' });
    const live = this.hands.some(h => value(h.cards).total <= 21 && !this.natural(h));
    if (live && !this.dealerNatural)
      while (value(this.dealer).total < 17) {
        const c = this.draw();
        this.dealer.push(c);
        ev.push({ t: 'dealer', card: c });
      }
    const D = value(this.dealer).total,
      dn = this.dealerNatural;
    for (const h of this.hands) {
      const v = value(h.cards).total,
        n = this.natural(h);
      h.res =
        v > 21
          ? 'bust'
          : n && !dn
            ? 'blackjack'
            : n && dn
              ? 'push'
              : dn
                ? 'lose'
                : D > 21 || v > D
                  ? 'win'
                  : v === D
                    ? 'push'
                    : 'lose';
      h.back = pay(h.bet * { bust: 0, lose: 0, push: 1, win: 2, blackjack: 2.5 }[h.res]);
    }
    this.insuranceBack = dn ? this.insured * 3 : 0;
    this.back = pay(this.hands.reduce((a, h) => a + h.back, 0) + this.insuranceBack);
    ev.push({ t: 'end' });
    return ev;
  }
  /** Plays out whatever is left by standing. Used when someone walks away from the table. */
  finish() {
    while (this.phase !== 'over') this.move(this.phase === 'insure' ? 'decline' : 'stand');
  }
}

/** The textbook move for these exact rules. */
export function advise(g) {
  if (g.phase === 'insure') return 'decline';
  const h = g.now;
  if (!h) return null;
  const up = g.dealer[0].r === 1 ? 11 : ten(g.dealer[0]),
    { total: t, soft } = value(h.cards),
    dbl = g.can('double');
  if (g.can('split')) {
    const p = h.cards[0].r === 1 ? 11 : ten(h.cards[0]);
    if (
      p === 11 ||
      p === 8 ||
      (p === 9 && up !== 7 && up < 10) ||
      (p === 7 && up <= 7) ||
      (p === 6 && up <= 6) ||
      (p === 4 && (up === 5 || up === 6)) ||
      (p <= 3 && up <= 7)
    )
      return 'split';
  }
  if (soft) {
    if (t >= 19) return 'stand';
    if (t === 18) return dbl && up >= 3 && up <= 6 ? 'double' : up <= 8 ? 'stand' : 'hit';
    return dbl && up <= 6 && up >= (t === 17 ? 3 : t >= 15 ? 4 : 5) ? 'double' : 'hit';
  }
  if (t >= 17 || (t >= 13 && up <= 6) || (t === 12 && up >= 4 && up <= 6)) return 'stand';
  if (dbl && ((t === 11 && up <= 10) || (t === 10 && up <= 9) || (t === 9 && up >= 3 && up <= 6))) return 'double';
  return 'hit';
}

import { bjValue, isBlackjack, card } from '../engine.js';
import { store } from '../store.js';
import { h, sfx, money, cardEl, cardText } from '../ui.js';
export default {
  id: 'blackjack', name: 'Blackjack', edge: 'about 0.7%', rtp: '99.3%', glow: '#c21030',
  how: ['Get closer to 21 than the dealer without going over. Blackjack pays 3 to 2.', 'The dealer stands on every 17 and checks for blackjack first.', 'Double on any first two cards. Split a pair once. Split aces get one card each.', 'The 0.7% edge assumes textbook play.'],
  replay: r => { const k = Array.from({ length: 4 }, () => cardText(card(r))); return `You: ${k[0]} ${k[2]}. Dealer: ${k[1]} ${k[3]}`; },
  create(c) {
    let R = null, hands = [], dealer = [], hole = true, turn = 0, busy = false, unit = 0; const zone = () => h('div.hand', h('div.cs', h('div.slot'), h('div.slot')), h('span.tg')), dz = zone(), pz = h('div.hands', zone()); dz.lastChild.textContent = 'Dealer'; pz.firstChild.lastChild.textContent = 'You'; c.scene.append(h('div.felt', dz, pz));
    const val = (x, solo = true) => { const v = bjValue(x); return solo && isBlackjack(x) ? 'Blackjack' : v.soft && v.total < 21 ? `${v.total - 10} or ${v.total}` : String(v.total); }, solo = () => hands.length < 2, say = (x, one = true) => one && isBlackjack(x) ? 'Blackjack' : bjValue(x).total;
    const sync = (z, list, down) => { const b = z.firstChild; if (b.querySelector('.slot')) b.replaceChildren(); list.forEach((k, i) => { const hid = down && i === 1, was = b.children[i]; if (!was) b.append(cardEl(k, { down: hid })); else if (!hid && was.classList.contains('down')) was.show(); }); while (b.children.length > list.length) b.lastChild.remove(); };
    const paint = () => {
      sync(dz, dealer, hole); dz.lastChild.textContent = 'Dealer ' + (hole ? bjValue(dealer.slice(0, 1)).total || '' : R ? val(dealer) : say(dealer)); while (pz.children.length < hands.length) pz.append(zone()); while (pz.children.length > hands.length) pz.lastChild.remove();
      hands.forEach((x, i) => { const z = pz.children[i]; sync(z, x.cards); z.className = 'hand' + (R && !busy && i === turn ? ' on' : '') + (x.res === 'win' ? ' won' : x.res && x.res !== 'push' ? ' lost' : ''); z.lastChild.textContent = (x.res ? say : val)(x.cards, solo()) + (!solo() || x.dbl ? ` for ${money(x.bet)}` : '') + (x.res ? `, ${x.res}` : ''); });
      if (!R) return c.main('Bet'); const x = hands[turn], off = busy || !x, two = x?.cards.length === 2 && !x.aces, can = store.state.balance >= unit, ten = k => Math.min(10, k.r), b = (t, f, dis) => h('button.btn', { type: 'button', disabled: off || dis, onclick: f }, t);
      c.moves([b('Hit', hit), b('Stand', stand), b('Double', dbl, !two || !can), b('Split', split, !two || !solo() || !can || ten(x.cards[0]) !== ten(x.cards[1]))]);
    };
    const deal = l => { l.push(card(R.rnd)); sfx('card'); };
    const step = async () => { if (c.dead) hands.forEach(x => { x.done = true; }); while (turn < hands.length && (hands[turn].done || bjValue(hands[turn].cards).total >= 21)) turn++; turn < hands.length ? paint() : await house(); };
    const hit = async () => { deal(hands[turn].cards); await step(); }, stand = async () => { hands[turn].done = true; await step(); }, dbl = async () => { const x = hands[turn]; if (!R.raise(x.bet)) return; x.bet *= 2; x.dbl = x.done = true; deal(x.cards); await step(); };
    const split = async () => { if (!R.raise(unit)) return; const aces = hands[0].cards[0].r === 1; hands = hands[0].cards.map(k => ({ cards: [k], bet: unit, aces, done: aces })); pz.firstChild.firstChild.replaceChildren(); hands.forEach(x => deal(x.cards)); await step(); };
    async function house() { busy = true; turn = 9; hole = false; paint(); sfx('card'); await c.sleep(420); if (hands.some(x => bjValue(x.cards).total <= 21) && !(solo() && isBlackjack(hands[0].cards))) while (bjValue(dealer).total < 17) { deal(dealer); paint(); await c.sleep(520); } settle(); }
    function settle() { const D = bjValue(dealer).total, dbj = isBlackjack(dealer); let pay = 0; for (const x of hands) { const t = bjValue(x.cards).total, bj = solo() && isBlackjack(x.cards), m = t > 21 ? 0 : bj && !dbj ? 2.5 : dbj && !bj ? 0 : D > 21 || t > D ? 2 : t === D ? 1 : 0; pay += x.bet * m; x.res = t > 21 ? 'bust' : m > 1 ? 'win' : m ? 'push' : 'lose'; } const r = R; R = null; busy = false; c.trail(pay > r.bet ? 'Win' : pay === r.bet ? 'Push' : 'Loss', pay > r.bet && 'w'); c.finish(r, pay, `${hands.map(x => say(x.cards, solo())).join(' and ')} against ${say(dealer)}`, { top: true }); c.lock(false); paint(); }
    c.main('Bet');
    return {
      opts: [], lock() {}, keys: { h: ['Hit', () => R && !busy && hit()], s: ['Stand', () => R && !busy && stand()], d: ['Double', () => R && !busy && hands[turn]?.cards.length === 2 && !hands[turn].aces && dbl()] }, destroy: () => { if (R && !busy) { hands.forEach(x => { x.done = true; }); house(); } },
      async primary() { if (R) return null; const r = c.open(); if (!r) return null; R = r; unit = r.bet; c.lock(true); hole = busy = true; turn = 0; hands = [{ cards: [], bet: unit }]; dealer = []; dz.firstChild.replaceChildren(); pz.replaceChildren(zone()); pz.firstChild.firstChild.replaceChildren(); for (const l of [hands[0].cards, dealer, hands[0].cards, dealer]) { deal(l); paint(); await c.sleep(240); } busy = false; isBlackjack(hands[0].cards) || isBlackjack(dealer) ? await house() : await step(); return null; },
    };
  },
};

import { POKER, pokerHand, deckCard, sample } from '../engine.js';
import { h, sfx, cardEl, cardText } from '../ui.js';
export default {
  id: 'poker', name: 'Poker', edge: '0.46%', rtp: '99.5%', glow: '#5b2be0', fresh: true,
  how: ['You are dealt five cards. Tap the ones you want to hold, then draw to replace the rest.', 'A pair of jacks or better returns your bet, and stronger hands pay more.', 'This is the 9/6 jacks or better pay table. The 0.46% edge assumes perfect play.'],
  replay: r => { const d = sample(r, 52, 10).map(deckCard).map(cardText); return `Dealt ${d.slice(0, 5).join(' ')}, then ${d.slice(5).join(' ')}`; },
  create(c) {
    let R = null, deck = [], hand = [], held = new Set(), busy = false; const row = h('div.five'), rows = Object.fromEntries(Object.entries(POKER).map(([k, v]) => [k, h('div', k, h('b', v + '×'))])), table = h('div.ptable', Object.values(rows)), tip = h('p.tip'); c.scene.append(h('div.felt', table, row, tip));
    const light = k => Object.entries(rows).forEach(([n, e]) => e.classList.toggle('on', n === k)), blank = () => row.replaceChildren(...Array.from({ length: 5 }, () => h('div.hold', h('div.slot')))); blank(); tip.textContent = 'Jacks or better';
    const seat = i => { const b = h('button.hold', { type: 'button', 'aria-pressed': 'false', disabled: true, onclick: () => { if (!R || busy) return; held.has(i) ? held.delete(i) : held.add(i); b.setAttribute('aria-pressed', held.has(i)); sfx('tap'); label(); } }, cardEl(hand[i]), h('span', 'Hold')); return b; };
    const label = () => c.main(held.size === 5 ? 'Keep all five' : `Draw ${5 - held.size} card${held.size === 4 ? '' : 's'}`);
    async function draw() { busy = true; c.main('Drawing', { disabled: true }); [...row.children].forEach(b => { b.disabled = true; }); let k = 5; for (let i = 0; i < 5; i++) if (!held.has(i)) { hand[i] = deck[k++]; row.replaceChild(seat(i), row.children[i]); sfx('card'); await c.sleep(170); } await c.sleep(180); const r = R, best = pokerHand(hand), v = POKER[best] || 0; R = null; busy = false; light(best); tip.textContent = best || 'No pair of jacks or better'; c.trail(best ? v + '×' : 'Loss', v > 1 && 'w'); c.finish(r, r.bet * v, `${best || 'No win'}: ${hand.map(cardText).join(' ')}`, { top: true }); c.lock(false); c.main('Bet'); }
    c.main('Bet'); const toggle = i => () => R && !busy && row.children[i].click();
    return { opts: [], lock() {}, keys: Object.fromEntries([1, 2, 3, 4, 5].map(i => [i, [`Hold card ${i}`, toggle(i - 1)]])), destroy: () => { if (R && !busy) { held = new Set([0, 1, 2, 3, 4]); draw(); } }, async primary() {
      if (R) { if (!busy) await draw(); return null; } const r = c.open(); if (!r) return null; R = r; busy = true; c.lock(true); c.main('Dealing', { disabled: true }); light(); held = new Set(); deck = sample(r.rnd, 52, 10).map(deckCard); hand = deck.slice(0, 5); row.replaceChildren(); for (let i = 0; i < 5; i++) { row.append(seat(i)); sfx('card'); await c.sleep(130); } busy = false; const now = pokerHand(hand); light(now); tip.textContent = now ? `You have ${now.toLowerCase()}. Tap cards to hold` : 'Tap the cards you want to hold'; [...row.children].forEach(b => { b.disabled = false; }); label(); if (c.dead) { held = new Set([0, 1, 2, 3, 4]); await draw(); } return null;
    } };
  },
};

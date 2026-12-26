import { hilo as H, card } from '../engine.js';
import { h, icon, fill, sfx, times, money, cardEl, cardText } from '../ui.js';
export default {
  id: 'hilo', name: 'HiLo', edge: '1.00%', rtp: '99%', glow: '#0bb3c9',
  how: ['Guess whether the next card is higher or lower. Aces are low and kings are high.', 'A matching card wins for either side. On an ace or king, Same is its own bet.', 'Each right guess multiplies your payout. Cash out after any of them.'],
  replay: r => 'Cards: ' + Array.from({ length: 8 }, () => cardText(card(r))).join(' '),
  create(c) {
    let R = null, cur = { r: 7, s: 1 }, m = 1, n = 0, busy = false; const mid = h('div.mid'), past = h('div.past'), now = h('b'), right = h('b'), win = h('b'); c.scene.append(h('div.fill', h('div.hl', mid, past), h('div.trio', h('div', h('small', 'Payout now'), now), h('div', h('small', 'Right so far'), right), h('div', h('small', 'You would get'), win))));
    let face = cardEl(cur, { anim: false });
    const paint = () => {
      const btn = H.options(cur.r).map(o => h('button.call.' + o.key, { type: 'button', disabled: !R || busy, onclick: () => guess(o) }, icon({ high: 'up', low: 'down', same: 'equal' }[o.key]), o.label, h('span', `${(o.n / 13 * 100).toFixed(0)}%, ${times(m * H.step(o.n))}`))); fill(mid, btn[0], face, btn[1]);
      now.textContent = times(m); right.textContent = n; win.textContent = R ? money(Math.floor(R.bet * m * 100) / 100) : '0'; R ? c.main(n ? 'Cash out ' + money(Math.floor(R.bet * m * 100) / 100) : 'Higher or lower?', { cash: !!n, disabled: !n || busy }) : c.main('Bet');
    };
    const end = pay => { const r = R; R = null; c.trail(pay ? times(pay / r.bet) : 'Miss', pay && 'w'); c.finish(r, pay, pay ? !n ? 'Left before guessing, bet returned' : `${n} right in a row` : `Wrong on guess ${n + 1}, the card was ${cardText(cur)}`); c.lock(false); paint(); };
    async function guess(o) { if (!R || busy) return; busy = true; const from = cur; past.append(cardEl(from, { anim: false })); while (past.children.length > 9) past.firstChild.remove(); cur = card(R.rnd); face = cardEl(cur); sfx('card'); const ok = H.wins(from.r, cur.r, o.key); if (ok) { m *= H.step(o.n); n++; } paint(); await c.sleep(300); busy = false; if (!R) return; if (ok) { sfx('gem', n); paint(); } else end(0); }
    paint();
    return { opts: [], lock() {}, destroy: () => { if (R) end(n ? R.bet * m : R.bet); }, async primary() { if (R) { if (n && !busy) end(R.bet * m); return null; } const r = c.open(); if (!r) return null; R = r; m = 1; n = 0; past.replaceChildren(); c.lock(true); cur = card(r.rnd); face = cardEl(cur); sfx('card'); paint(); return null; } };
  },
};

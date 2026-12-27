import { climb, FLIPS } from '../engine.js';
import { h, sfx, times, money, calm } from '../ui.js';
const SIDE = { heads: 'Vanta', tails: 'Crown' }, toss = r => r() < .5 ? 'heads' : 'tails';
export default {
  id: 'coinflip', name: 'Coinflip', edge: '1.00%', rtp: '99%', glow: '#ffb01f', fresh: true,
  how: ['Call the side the coin will land on: Vanta or Crown.', 'Each right call doubles the payout, starting at 1.98×. Keep flipping or cash out.', 'The house edge is taken once, not on every flip.'],
  replay: r => 'Flips: ' + Array.from({ length: 10 }, () => SIDE[toss(r)]).join(', '),
  create(c) {
    let R = null, n = 0, busy = false, turn = 0; const face = s => h('img.' + s, { src: `img/coin-${s}.webp`, alt: '' }), coin = h('div.coin3', face('heads'), face('tails')), dots = h('div.flips'), now = h('b'), next = h('b'), run = h('b'); c.scene.append(h('div.fill', h('div.toss', coin, dots), h('div.trio', h('div', h('small', 'Payout now'), now), h('div', h('small', 'Next flip pays'), next), h('div', h('small', 'Right in a row'), run))));
    const info = () => { now.textContent = times(climb(.5, n)); next.textContent = times(climb(.5, Math.min(FLIPS, n + 1))); run.textContent = n; }, mark = s => { dots.append(h('img', { src: `img/coin-${s}.webp`, alt: SIDE[s] })); while (dots.children.length > 10) dots.firstChild.remove(); };
    const call = s => h('button.btn.side', { type: 'button', disabled: busy, onclick: () => flip(s) }, h('img', { src: `img/coin-${s}.webp`, alt: '' }), SIDE[s]);
    const buttons = () => { if (!R) return c.main('Bet'); c.moves([call('heads'), call('tails'), h('button.btn.cash.full', { type: 'button', disabled: busy || !n, onclick: () => cash() }, n ? 'Cash out ' + money(Math.round(R.bet * climb(.5, n) * 100) / 100) : 'Call a side to flip')]); };
    function end(pay) { const r = R; R = null; busy = false; c.trail(pay ? times(pay / r.bet) : 'Miss', pay && 'w'); c.finish(r, pay, pay ? n ? `${n} right in a row` : 'Left before flipping, bet returned' : `Wrong on flip ${n + 1}`, { top: true }); c.lock(false); buttons(); }
    const cash = () => { if (R && !busy && n) end(R.bet * climb(.5, n)); };
    async function flip(s) { if (!R || busy) return; busy = true; buttons(); const got = toss(R.rnd), ms = calm() ? 1 : c.fast ? 450 : 1100, to = Math.ceil(turn / 360) * 360 + 1440 + (got === 'tails' ? 180 : 0); sfx('chip'); coin.animate([{ transform: `translateY(0) rotateX(${turn}deg)` }, { transform: `translateY(-26%) rotateX(${(turn + to) / 2}deg) scale(1.12)`, offset: .5 }, { transform: `translateY(0) rotateX(${to}deg)` }], { duration: ms, easing: 'cubic-bezier(.3,.6,.4,1)' }); turn = to; coin.style.transform = `rotateX(${to}deg)`; await c.sleepRaw(ms); mark(got); if (got === s) { n++; sfx('gem', n * 2); busy = false; info(); if (n === FLIPS) return end(R.bet * climb(.5, n)); buttons(); } else end(0); }
    info(); buttons();
    return { opts: [], lock() {}, keys: { v: ['Call Vanta', () => flip('heads')], c: ['Call Crown', () => flip('tails')], x: ['Cash out', cash] }, destroy: () => { if (R && !busy) end(n ? R.bet * climb(.5, n) : R.bet); }, async primary() { if (R) return null; const r = c.open(); if (!r) return null; R = r; n = 0; dots.replaceChildren(); c.lock(true); sfx('bet'); info(); buttons(); return null; } };
  },
};

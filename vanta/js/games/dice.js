import { dice as D } from '../engine.js';
import { h, seg, sfx, times, calm } from '../ui.js';
export default {
  id: 'dice', name: 'Dice', edge: '1.00%', rtp: '99%', glow: '#1b57ff', auto: true,
  how: ['Drag the handle to set your target, then roll over or under it.', 'Rolls run from 0.00 to 99.99 and every number is equally likely.', 'The lower your chance of winning, the bigger the multiplier.'],
  replay: r => `Rolled ${D.roll(r).toFixed(2)}`,
  create(c) {
    let t = 50, over = true;
    const bar = h('i'), range = h('input', { type: 'range', min: 0, max: 100, step: 1, value: t, 'aria-label': 'Target' }), num = h('b'), hit = h('div.hit', { hidden: true }, h('img', { src: 'img/die.webp', alt: '' }), num);
    const box = h('div.dice', h('div.lane', hit), h('div.shaft', h('div.rb', bar), range), h('div.ticks', [0, 25, 50, 75, 100].map(n => h('span', String(n)))));
    const target = h('b'), mult = h('b'), chance = h('b'), tl = h('small');
    c.scene.append(h('div.fill', box, h('div.trio', h('div', tl, target), h('div', h('small', 'Multiplier'), mult), h('div', h('small', 'Win chance'), chance))));
    const side = seg([[true, 'Roll over'], [false, 'Roll under']], over, v => { over = v; paint(); });
    const paint = () => { bar.style.setProperty('--t', t); box.classList.toggle('under', !over); tl.textContent = over ? 'Roll over' : 'Roll under'; target.textContent = t.toFixed(2); mult.textContent = D.mult(t, over).toFixed(4) + '×'; chance.textContent = D.chance(t, over).toFixed(2) + '%'; };
    range.addEventListener('input', () => { t = Math.min(98, Math.max(2, +range.value)); range.value = t; hit.hidden = true; paint(); }); paint(); c.main('Roll');
    return {
      opts: [side], lock: on => { range.disabled = on; side.lock(on); },
      async primary() {
        const r = c.open(); if (!r) return null; c.lock(true); sfx('bet');
        const roll = D.roll(r.rnd), win = D.wins(roll, t, over); hit.hidden = false; hit.className = 'hit'; void hit.offsetWidth; hit.style.left = roll + '%';
        for (let i = 0; i < 8 && !calm(); i++) { num.textContent = (Math.random() * 100).toFixed(2); sfx('tick'); await c.sleep(45); }
        num.textContent = roll.toFixed(2); hit.className = 'hit ' + (win ? 'w' : 'l'); c.trail(roll.toFixed(2), win && 'w');
        const out = c.finish(r, win ? r.bet * D.mult(t, over) : 0, `Rolled ${roll.toFixed(2)}, needed ${over ? 'over' : 'under'} ${t}`, { quiet: true }); c.lock(false); return out;
      },
    };
  },
};

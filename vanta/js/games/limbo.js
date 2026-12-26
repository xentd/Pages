import { curvePoint } from '../engine.js';
import { h, field, sfx, times, calm } from '../ui.js';
export default {
  id: 'limbo', name: 'Limbo', edge: '1.00%', rtp: '99%', glow: '#ffb516', auto: true,
  how: ['Set a target multiplier. If the result reaches it, you win your bet times the target.', 'A 2× target wins just under half the time. A 100× target wins just under 1 round in 100.'],
  replay: r => `Reached ${times(curvePoint(r))}`,
  create(c) {
    let t = 2; const fig = h('div.huge', '1.00×'), target = h('b'), chance = h('b'), pay = h('b');
    c.scene.append(h('div.fill', fig, h('div.trio', h('div', h('small', 'Target'), target), h('div', h('small', 'Win chance'), chance), h('div', h('small', 'Last result'), pay))));
    const inp = h('input.in', { type: 'number', inputmode: 'decimal', min: 1.01, step: .01, value: '2.00' }), quick = h('div.bet', [2, 5, 10, 100].map(v => h('button', { type: 'button', style: 'flex:1', onclick: () => set(v) }, v + '×')));
    const set = v => { t = Math.round(Math.min(1e6, Math.max(1.01, v || 2)) * 100) / 100; inp.value = t.toFixed(2); target.textContent = times(t); chance.textContent = (99 / t).toFixed(t > 1000 ? 5 : 2) + '%'; };
    inp.addEventListener('change', () => set(+inp.value)); set(2); pay.textContent = 'None yet'; c.main('Bet');
    return {
      opts: [field('Target multiplier', inp), quick], lock: on => { inp.disabled = on; [...quick.children].forEach(b => { b.disabled = on; }); },
      async primary() {
        const r = c.open(); if (!r) return null; c.lock(true); sfx('bet'); const p = curvePoint(r.rnd), win = p >= t, n = calm() || c.fast ? 5 : 20; fig.className = 'huge';
        for (let i = 1; i < n; i++) { fig.textContent = times(p ** (i / n) ** .7); if (i % 3 === 0) sfx('tick'); await c.sleep(22); }
        fig.textContent = pay.textContent = times(p); fig.className = 'huge ' + (win ? 'w' : 'l'); c.trail(times(p), win && 'w'); const out = c.finish(r, win ? r.bet * t : 0, `Reached ${times(p)}, target ${times(t)}`, { quiet: true }); c.lock(false); return out;
      },
    };
  },
};

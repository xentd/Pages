import { WHEEL, REDS, roulettePays } from '../engine.js';
import { h, sfx, calm } from '../ui.js';
import { spots } from './spots.js';
const hue = n => n === 0 ? 'g' : REDS.has(n) ? 'r' : 'k', A = 360 / 37;
export default {
  id: 'roulette', name: 'Roulette', edge: '2.70%', rtp: '97.3%', glow: '#0fa65a', chips: true, tall: true,
  how: ['Choose a chip, then tap the table to place it. Tap again to add more.', 'A single number pays 35 to 1, dozens and columns 2 to 1, and the rest 1 to 1.', 'There is one green zero. Every bet has the same 2.7% house edge.'],
  replay: r => `Landed on ${Math.floor(r() * 37)}`,
  create(c) {
    const s = spots(c), rotor = h('img', { src: 'img/wheel-rotor.webp', alt: '' }), ball = h('i'), res = h('strong', { hidden: true }), wheel = h('div.whl', h('img', { src: 'img/wheel-bowl.webp', alt: '' }), rotor, ball, res), grid = h('div.rg'); let rot = 0, ang = 0;
    const cell = (k, text, row, col, cls = '', label) => { const e = s.spot(k, 'button.cl' + cls, { 'aria-label': label || text }, text); e.style.gridRow = row; e.style.gridColumn = col; grid.append(e); }, place = rad => { rotor.style.transform = `rotate(${rot}deg)`; const a = ang * Math.PI / 180, R = wheel.clientWidth * rad; ball.style.transform = `translate(${Math.sin(a) * R}px,${-Math.cos(a) * R}px)`; };
    cell('0', '0', '1 / 4', '1', '.z'); for (let n = 1; n <= 36; n++) cell(String(n), String(n), 3 - (n - 1) % 3, Math.ceil(n / 3) + 1, '.' + hue(n)); for (let i = 1; i <= 3; i++) { cell('c' + i, '2:1', 4 - i, 14, '.col2', `Column ${i}, pays 2 to 1`); cell('d' + i, `${i * 12 - 11} to ${i * 12}`, 4, `${i * 4 - 2} / span 4`); }
    [['low', '1–18'], ['even', 'Even'], ['red', 'Red', '.r'], ['black', 'Black', '.k'], ['odd', 'Odd'], ['high', '19–36']].forEach(([k, t, q], i) => cell(k, t, 5, `${i * 2 + 2} / span 2`, q)); c.scene.append(h('div.roul', wheel, grid)); s.paint(); const REST = .245, ro = new ResizeObserver(() => place(REST)); ro.observe(wheel);
    return { opts: s.opts, lock: s.lock, destroy: () => ro.disconnect(), async primary() {
      if (!s.total()) return null; const r = c.open(s.total()); if (!r) return null; c.lock(true); c.main('Spinning', { disabled: true }); s.mark(() => false); res.hidden = true; sfx('bet'); const n = Math.floor(r.rnd() * 37), ms = calm() ? 60 : c.fast ? 1500 : 4600, r0 = rot % 360, r1 = r0 + 400, b0 = ang % 360; let b1 = r1 + WHEEL.indexOf(n) * A; while (b1 > b0 - 1900) b1 -= 360; const t0 = performance.now(); let q = 0;
      await new Promise(done => { const f = () => { const t = c.dead ? 1 : Math.min(1, (performance.now() - t0) / ms), e = 1 - (1 - t) ** 2.8; rot = r0 + (r1 - r0) * e; ang = b0 + (b1 - b0) * e; const d = Math.min(1, Math.max(0, (t - .6) / .3)); place(.415 - (.415 - REST) * d + (d > 0 && d < 1 ? Math.abs(Math.sin(d * 15)) * .028 * (1 - d) : 0)); if (t > .35 && t < .96 && Math.floor(ang / A / 2) !== q) { q = Math.floor(ang / A / 2); sfx('tick'); } if (t < 1) requestAnimationFrame(f); else done(); }; f(); });
      res.textContent = n; res.style.background = { g: '#0c9a55', r: '#e3112f', k: '#17171b' }[hue(n)]; res.hidden = false; let pay = 0; s.bets.forEach((v, k) => { pay += v * roulettePays(k, n); }); c.trail(String(n), hue(n)); c.finish(r, pay, `Landed on ${n} ${{ g: 'green', r: 'red', k: 'black' }[hue(n)]}`, { top: true }); c.lock(false); s.mark(k => roulettePays(k, n) > 0); return null;
    } };
  },
};

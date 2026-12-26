import { PLINKO } from '../engine.js';
import { h, field, seg, range, surface, sprite, sfx, calm } from '../ui.js';
const shade = (v, max) => { const t = Math.max(0, Math.min(1, Math.log(Math.max(v, .3) / .3) / Math.log(max / .3))); return [`hsl(${46 - 54 * t} 100% ${58 - 6 * t}%)`, `hsl(${40 - 52 * t} 100% ${38 - 6 * t}%)`, t]; };
export default {
  id: 'plinko', name: 'Plinko', edge: '1.00% to 1.64%', rtp: '99%', glow: '#ff2fa0', auto: true, multi: true,
  how: ['Drop a ball. At every peg it goes left or right with equal chance.', 'The slot it lands in multiplies your bet. The big ones are at the edges.', 'You can have up to 12 balls falling at once.'],
  replay: (r, n) => { const rows = Math.min(16, Math.max(8, n || 12)); let k = 0; for (let i = 0; i < rows; i++) k += r() < .5 ? 0 : 1; return `Slot ${k + 1} of ${rows + 1}, counting from the left`; }, param: ['Rows', 12],
  create(c) {
    let rows = 12, risk = 'medium'; const balls = [], slots = {}, lit = new Map(), img = sprite('ball'), prefix = (b, n) => b.sum[Math.max(0, Math.min(rows, n))];
    const s = surface(c.scene, (g, w, H, now) => {
      const tb = PLINKO[risk][rows], top = 66, bh = Math.max(28, Math.min(46, H * .075)), gap = Math.min((w - 28) / (rows + 1.6), (H - top - bh - 46) / rows * 1.13), dy = Math.min((H - top - bh - 46) / rows, gap), y0 = top + (H - top - bh - 46 - dy * rows) / 2, pr = Math.max(2.6, gap * .105), X = (r, i) => w / 2 + (i - (r + 2) / 2) * gap;
      for (let r = 0; r < rows; r++) for (let i = 0; i < r + 3; i++) {
        const x = X(r, i), y = y0 + r * dy, a = Math.max(0, 1 - (now - (lit.get(r * 40 + i) ?? -1e4)) / 420); if (a) { g.fillStyle = `rgba(255,255,255,${a * .35})`; g.beginPath(); g.arc(x, y, pr * (1 + 2.2 * (1 - a) + 1), 0, 7); g.fill(); }
        g.fillStyle = '#0006'; g.beginPath(); g.arc(x, y + pr * .8, pr, 0, 7); g.fill(); const q = g.createRadialGradient(x - pr * .4, y - pr * .5, 0, x, y, pr); q.addColorStop(0, '#fff'); q.addColorStop(1, a ? '#ffc04a' : '#c9a9c0'); g.fillStyle = q; g.beginPath(); g.arc(x, y, pr, 0, 7); g.fill();
      }
      const by = y0 + rows * dy - dy * .25, bw = gap - Math.max(2, gap * .09), max = tb[0]; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `800 ${Math.max(9, Math.min(17, gap * .36))}px Archivo`;
      tb.forEach((v, i) => { const x = w / 2 + (i - rows / 2) * gap - bw / 2, a = Math.max(0, 1 - (now - (slots[i] ?? -1e4)) / 380), y = by + a * 9, [c1, c2, t] = shade(v, max), rr = Math.min(8, bw * .24); g.fillStyle = c2; g.beginPath(); g.roundRect(x, y + 4, bw, bh, rr); g.fill(); const q = g.createLinearGradient(0, y, 0, y + bh); q.addColorStop(0, a ? '#fff' : c1); q.addColorStop(1, c1); g.fillStyle = q; g.shadowColor = c1; g.shadowBlur = a * 40; g.beginPath(); g.roundRect(x, y, bw, bh, rr); g.fill(); g.shadowBlur = 0; g.fillStyle = '#ffffff55'; g.fillRect(x + rr, y + 1, bw - rr * 2, 1.500); g.fillStyle = t > .55 ? '#fff' : '#2a1300'; g.fillText(v + (gap > 44 ? '×' : ''), x + bw / 2, y + bh / 2 + 1, bw - 2); });
      for (const b of balls) {
        const p = Math.min(rows + .9, (now - b.at) / b.step), row = Math.floor(p), f = p - row; if (row > b.row && row <= rows) { b.row = row; lit.set((row - 1) * 40 + prefix(b, row - 1) + 1, now); sfx('peg'); }
        const at = n => w / 2 + (prefix(b, n) - Math.min(rows, Math.max(0, n)) / 2) * gap, R = Math.max(5, gap * .27), x = row < 1 ? w / 2 : at(row - 1) + (at(row) - at(row - 1)) * Math.min(1, f * 1.04), rest = y0 + (row - 1) * dy - pr - R * .8, y = row < 1 ? y0 - 40 + (40 - pr - R * .8) * f * f : rest + dy * (f * f * 1.55 - f * .55);
        b.tr.push([x, y]); if (b.tr.length > 9) b.tr.shift(); b.tr.forEach(([tx, ty], i) => { g.globalAlpha = i / 26; g.fillStyle = '#ffc04a'; g.beginPath(); g.arc(tx, ty, R * (.4 + i / 16), 0, 7); g.fill(); }); g.globalAlpha = 1; if (img.width) g.drawImage(img, x - R * 1.08, y - R * 1.08, R * 2.16, R * 2.16);
      }
    });
    document.fonts?.load('800 14px Archivo').then(() => s.draw());
    const rs = seg([['low', 'Low'], ['medium', 'Medium'], ['high', 'High']], risk, v => { risk = v; s.draw(); }), [rng, out] = range(8, 16, rows, v => { rows = v; lit.clear(); s.draw(); }), hold = on => { rs.lock(on); rng.disabled = on; }; c.main('Drop ball');
    return {
      opts: [h('div.f', h('span', 'Risk'), rs), field('Rows', rng, out)], lock: hold, destroy: () => s.kill(),
      async primary() {
        const r = c.open(); if (!r) return null; sfx('bet'); hold(true); const sum = [0]; for (let i = 0; i < rows; i++) sum.push(sum[i] + (r.rnd() < .5 ? 0 : 1)); const k = sum[rows], v = PLINKO[risk][rows][k], b = { sum, tr: [], row: 0, at: performance.now(), step: calm() ? 25 : c.fast ? 80 : 165 }; balls.push(b); s.run(); await c.sleepRaw((rows + .9) * b.step);
        balls.splice(balls.indexOf(b), 1); slots[k] = performance.now(); c.trail(v + '×', v > 1 && 'w'); const fin = c.finish(r, r.bet * v, `Landed on ${v}× (${risk} risk, ${rows} rows)`, { quiet: true }); if (!balls.length) { if (!c.auto) hold(false); setTimeout(() => { if (!balls.length) s.stop(); }, 480); } return fin;
      },
    };
  },
};

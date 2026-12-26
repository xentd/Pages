import { curvePoint } from '../engine.js';
import { h, field, surface, sprite, sfx, times, money, calm } from '../ui.js';
const SPEED = .15, at = t => Math.exp(SPEED * t);
export default {
  id: 'crash', name: 'Crash', edge: '1.00%', rtp: '99%', glow: '#7a2bff', auto: true,
  how: ['The rocket climbs from 1.00× and your bet grows with it. Cash out before it blows up.', 'Set an auto cash out and it is taken at exactly that number.', 'About 1 round in 100 ends at 1.00×. That is the house edge.'],
  replay: r => `Crashed at ${times(curvePoint(r))}`,
  create(c) {
    let auto = 2, L = null, cash = null; const parts = [], stars = Array.from({ length: 90 }, () => [Math.random(), Math.random(), .5 + Math.random() * 1.5]), ship = sprite('rocket'); ship.addEventListener('load', () => s.draw());
    const s = surface(c.scene, (g, w, H, now) => {
      const t = L ? L.end ?? (now - L.t0) / 1000 * L.pace : 0, m = L ? Math.min(L.point, at(t)) : 1, pad = { l: 64, r: Math.max(66, w * .13), t: 104, b: 58 }, X = Math.max(7, t * 1.05), Y = Math.max(2, 1 + (m - 1) * 1.15);
      const px = q => pad.l + q / X * (w - pad.l - pad.r), py = q => H - pad.b - (q - 1) / (Y - 1) * (H - pad.b - pad.t);
      for (const [x, y, r] of stars) { g.globalAlpha = r * .4; g.fillStyle = '#fff'; g.beginPath(); g.arc(((x * w - t * 22 * r) % w + w) % w, (y * H + t * 9 * r) % H, r, 0, 7); g.fill(); } g.globalAlpha = 1;
      const raw = (Y - 1) / 4, mag = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 2.5, 5, 10].map(k => k * mag).find(k => k >= raw); g.font = '700 14px Archivo'; g.textBaseline = 'middle'; g.textAlign = 'right';
      for (let v = 1; v <= Y; v += step) { g.setLineDash(v === 1 ? [] : [3, 7]); g.strokeStyle = v === 1 ? '#ffffff59' : '#ffffff2b'; g.lineWidth = v === 1 ? 2 : 1; g.beginPath(); g.moveTo(pad.l, py(v)); g.lineTo(w - 18, py(v)); g.stroke(); g.fillStyle = '#d2cbe6'; g.fillText((step < .1 ? v.toFixed(2) : v.toFixed(step < 1 ? 1 : 0)) + '×', pad.l - 12, py(v)); } g.setLineDash([]);
      const x = px(t), y = py(m); let ang = .25;
      if (L && t > 0) {
        const N = 70, pt = i => [px(t * i / N), py(Math.min(L.point, at(t * i / N)))], path = () => { g.beginPath(); for (let i = 0; i <= N; i++) g.lineTo(...pt(i)); }, [ax, ay] = pt(N - 2); ang = Math.atan2(x - ax, ay - y); const col = L.bust ? ['#ff2b47', '#7d0a1c'] : L.out ? ['#1fe08a', '#0b7a4a'] : ['#c79bff', '#7a2bff'];
        const f = g.createLinearGradient(0, y, 0, H - pad.b); f.addColorStop(0, col[1] + 'b0'); f.addColorStop(1, col[1] + '00'); path(); g.lineTo(x, H - pad.b); g.lineTo(pad.l, H - pad.b); g.fillStyle = f; g.fill();
        g.lineCap = g.lineJoin = 'round'; const lg = g.createLinearGradient(pad.l, 0, x, 0); lg.addColorStop(0, col[1]); lg.addColorStop(1, '#fff'); g.shadowColor = col[0]; g.shadowBlur = 26; path(); g.lineWidth = 7; g.strokeStyle = lg; g.stroke(); g.shadowBlur = 0;
      }
      if (L && !L.bust && L.end == null && !calm()) for (let i = 0; i < 2; i++) { const b = ang + Math.PI + (Math.random() - .5) * .5, v = 60 + Math.random() * 110; parts.push({ x: x + Math.sin(b) * 52, y: y - Math.cos(b) * 52, vx: Math.sin(b) * v, vy: -Math.cos(b) * v, r: 4 + Math.random() * 7, t: now, l: 700, c: ['#ffcf5a', '#ff7a2b', '#b79cff', '#8d74d8'][Math.random() * 4 | 0], grow: 16 }); }
      for (let i = parts.length; i--;) { const p = parts[i], a = (now - p.t) / p.l; if (a >= 1) { parts.splice(i, 1); continue; } const q = (now - p.t) / 1000; g.globalAlpha = (1 - a) * (p.a || .55); g.fillStyle = p.c; g.beginPath(); g.arc(p.x + p.vx * q, p.y + p.vy * q + (p.gv || 0) * q * q, Math.max(.1, p.r + p.grow * a), 0, 7); g.fill(); } g.globalAlpha = 1;
      if (L?.bust) { const a = (now - L.bustAt) / 520; if (a < 1) { g.globalAlpha = 1 - a; g.lineWidth = 16 * (1 - a); g.strokeStyle = '#ffd9a0'; g.beginPath(); g.arc(x, y, 20 + 170 * a ** .5, 0, 7); g.stroke(); const fl = g.createRadialGradient(x, y, 0, x, y, 190); fl.addColorStop(0, '#fff'); fl.addColorStop(.3, '#ffb52bcc'); fl.addColorStop(1, '#ff2b4700'); g.fillStyle = fl; g.fillRect(x - 190, y - 190, 380, 380); g.globalAlpha = 1; } }
      else if (ship.width) { const z = Math.min(150, H * .29, w * .3), j = L && L.end == null && !calm() ? Math.sin(now / 38) * 1.2 : 0; g.save(); g.translate(x + j, y); g.rotate(ang); g.shadowColor = '#7a2bff'; g.shadowBlur = 40; g.drawImage(ship, -z * ship.width / ship.height / 2, -z * .42, z * ship.width / ship.height, z); g.restore(); }
      const z = Math.min(150, w * .19, H * .26); g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.font = `880 ${z}px Archivo`; g.letterSpacing = `${-z * .045}px`; g.shadowColor = '#000b'; g.shadowBlur = 34; g.fillStyle = L?.bust ? '#ff4a62' : L?.out ? '#1fe08a' : '#fff'; g.fillText(times(m), w / 2, 62 + z * .82); g.shadowBlur = 0; g.letterSpacing = '0px';
      if (L?.bust || L?.out) { g.font = `700 ${Math.max(15, z * .15)}px Archivo`; g.fillStyle = '#fff'; g.fillText(L.bust ? 'Crashed' : `Cashed out. It crashed at ${times(L.real)}`, w / 2, 62 + z * 1.08); }
    });
    document.fonts?.load('880 40px Archivo').then(() => s.draw());
    const inp = h('input.in', { type: 'number', inputmode: 'decimal', min: 1.01, step: .01, value: '2.00', placeholder: 'Off' }); inp.addEventListener('change', () => { auto = +inp.value ? Math.max(1.01, Math.round(+inp.value * 100) / 100) : null; inp.value = auto ? auto.toFixed(2) : ''; }); c.main('Bet');
    return {
      opts: [field('Auto cash out at', inp)], lock: on => { inp.disabled = on; }, destroy: () => { s.kill(); cash?.(); }, autoReady: () => !!auto || (c.say('Set an auto cash out first'), false),
      async primary() {
        if (cash) return cash(); const r = c.open(); if (!r) return null; c.lock(true); sfx('bet');
        const point = curvePoint(r.rnd), me = L = { t0: performance.now(), pace: c.fast ? 2.5 : 1, point, real: point }; parts.length = 0; s.run();
        const now = () => Math.floor(Math.min(1e6, at((performance.now() - me.t0) / 1000 * me.pace)) * 100) / 100;
        const got = await new Promise(done => { const stop = v => { clearInterval(iv); cash = null; done(v); }; cash = () => { const m = now(); stop(m < point ? m : 0); }; const iv = setInterval(() => { const m = now(); if (auto && auto <= point && m >= auto) stop(auto); else if (m >= point) stop(0); else c.main('Cash out ' + money(Math.floor(r.bet * m * 100) / 100), { cash: true }); }, 33); });
        if (got) { me.end = Math.log(got) / SPEED; me.out = true; } else {
          me.end = Math.log(point) / SPEED; me.bust = true; me.bustAt = performance.now(); sfx('boom'); c.shake();
          if (!calm()) { s.draw(); const w = s.w, H = s.h, X = Math.max(7, me.end * 1.05), Y = Math.max(2, 1 + (point - 1) * 1.15), pr = Math.max(66, w * .13), x = 64 + me.end / X * (w - 64 - pr), y = H - 58 - (point - 1) / (Y - 1) * (H - 162); for (let i = 0; i < 90; i++) { const a = Math.random() * 6.28, v = 60 + Math.random() * 420; parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, gv: 260, r: 2 + Math.random() * 9, t: performance.now(), l: 700 + Math.random() * 900, a: .95, grow: -5, c: ['#fff', '#ffcf5a', '#ff7a2b', '#ff2b47', '#4a4a57'][Math.random() * 5 | 0] }); } }
        }
        c.trail(times(point), got && 'w'); const out = c.finish(r, r.bet * got, got ? `Cashed out at ${times(got)}, crashed at ${times(point)}` : `Crashed at ${times(point)}`, { quiet: true, low: true, mute: !got }); setTimeout(() => { if (L === me) s.stop(); }, 1800); if (!got) c.main('Crashed', { disabled: true }); await c.sleepRaw(got ? 250 : 800); // a late cash-out tap must not start a new bet
         c.lock(false); c.main('Bet'); return out;
      },
    };
  },
};

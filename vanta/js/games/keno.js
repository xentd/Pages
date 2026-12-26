import { KENO, sample } from '../engine.js';
import { h, seg, fill, sfx, short } from '../ui.js';
export default {
  id: 'keno', name: 'Keno', edge: '1.00% to 2.50%', rtp: '99%', glow: '#ff7a12', auto: true,
  how: ['Pick up to ten numbers. Ten of the forty are drawn.', 'The row under the board shows what each number of hits pays.', 'Steady pays small wins more often. Bold saves it for the big hits.'],
  replay: r => 'Drew ' + sample(r, 40, 10).map(n => n + 1).join(', '),
  create(c) {
    const picks = new Set(); let mode = 'steady', busy = false; const cells = Array.from({ length: 40 }, (_, i) => h('button.tl', { type: 'button', 'aria-pressed': 'false', onclick: () => tap(i) }, String(i + 1))), pays = h('div.pays'); c.scene.append(h('div.fill', h('div.board.keno', cells), pays));
    const reset = () => cells.forEach((e, i) => { e.className = 'tl' + (picks.has(i) ? ' pick' : ''); e.setAttribute('aria-pressed', picks.has(i)); fill(e, String(i + 1)); });
    const paint = hit => { fill(pays, picks.size ? KENO[mode][picks.size].map((v, i) => h('div' + (i === hit ? '.on' : ''), (innerWidth < 641 ? short(v) : v + '×'), h('small', i + (i === 1 ? ' hit' : ' hits')))) : h('p', 'Pick 1 to 10 numbers to see the payouts')); if (picks.size) [...pays.children].forEach((d, i) => { if (innerWidth < 641) d.lastChild.textContent = i; }); c.main('Bet', { disabled: !picks.size }); };
    function tap(i) { if (busy || c.auto) return; if (picks.has(i)) picks.delete(i); else if (picks.size < 10) picks.add(i); else return c.say('Ten numbers is the most you can pick'); sfx('tap'); reset(); paint(); }
    const m = seg([['steady', 'Steady'], ['bold', 'Bold']], mode, v => { mode = v; reset(); paint(); }), pick = h('button.btn', { type: 'button', onclick: () => { picks.clear(); sample(Math.random, 40, 10).forEach(i => picks.add(i)); sfx('tap'); reset(); paint(); } }, 'Auto pick'), clear = h('button.btn', { type: 'button', onclick: () => { picks.clear(); reset(); paint(); } }, 'Clear'); paint();
    return {
      opts: [h('div.f', h('span', 'Payouts'), m), h('div.two', pick, clear)], lock: on => { m.lock(on); pick.disabled = clear.disabled = on; cells.forEach(b => { b.disabled = on; }); },
      async primary() {
        if (!picks.size) { c.say('Pick at least one number first'); return null; } const r = c.open(); if (!r) return null; busy = true; reset(); paint(); c.lock(true); sfx('bet'); let hits = 0;
        for (const n of sample(r.rnd, 40, 10)) { await c.sleep(135); if (picks.has(n)) { hits++; sfx('gem', hits); cells[n].className = 'tl fl got'; fill(cells[n], h('img', { src: 'img/gem.webp', alt: '' }), h('b', String(n + 1))); } else { sfx('tick'); cells[n].className = 'tl fl miss'; } }
        const v = KENO[mode][picks.size][hits]; paint(hits); c.trail(`${hits}/${picks.size}`, v > 1 && 'w'); const out = c.finish(r, r.bet * v, `${hits} of ${picks.size} hit (${mode})`); busy = false; c.lock(false); return out;
      },
    };
  },
};

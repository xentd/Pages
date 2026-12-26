import { minesMult, sample } from '../engine.js';
import { h, field, range, sfx, times, money } from '../ui.js';
const pic = k => h('img', { src: `img/${k}.webp`, alt: '' });
export default {
  id: 'mines', name: 'Mines', edge: '1.00% to 1.72%', rtp: '99%', glow: '#e3112f',
  how: ['Choose how many mines to hide, then place your bet.', 'Each gem you find raises the multiplier. Hit a mine and the bet is lost.', 'Cash out whenever you like after your first gem.'],
  replay: (r, n) => 'Mines on tiles ' + sample(r, 25, Math.min(24, Math.max(1, n || 3))).map(x => x + 1).sort((a, b) => a - b).join(', '), param: ['Mines', 3],
  create(c) {
    let n = 3, R = null, bombs, got = new Set(); const tiles = Array.from({ length: 25 }, (_, i) => h('button.tl', { type: 'button', disabled: true, 'aria-label': `Tile ${i + 1}`, onclick: () => open(i) })), board = h('div.board.mines', tiles);
    const next = h('b'), safe = h('b'), left = h('b'); c.scene.append(h('div.fill', board, h('div.trio', h('div', h('small', 'Next gem pays'), next), h('div', h('small', 'Safe chance'), safe), h('div', h('small', 'Gems left'), left))));
    const [rng, out] = range(1, 24, n, v => { n = v; info(); }), rand = h('button.btn', { type: 'button', disabled: true, onclick: () => { const free = tiles.map((_, i) => i).filter(i => !got.has(i)); open(free[Math.random() * free.length | 0]); } }, 'Pick a random tile');
    const info = () => { const f = R ? got.size : 0, l = 25 - n - f; left.textContent = l; next.textContent = l ? times(minesMult(n, f + 1)) : 'All found'; safe.textContent = (l / (25 - f) * 100).toFixed(1) + '%'; };
    const face = (i, k, cls = '') => { tiles[i].className = `tl ${k} ${cls}`; tiles[i].replaceChildren(pic(k)); tiles[i].setAttribute('aria-label', `Tile ${i + 1}, ${k}`); };
    const label = () => got.size ? c.main('Cash out ' + money(Math.round(R.bet * minesMult(n, got.size) * 100) / 100), { cash: true }) : c.main('Pick a tile', { disabled: true });
    function end(pay, hit) { const r = R; R = null; rand.disabled = true; tiles.forEach((t, i) => { t.disabled = true; if (!got.has(i) && i !== hit) face(i, bombs.has(i) ? 'mine' : 'gem', 'dim'); }); c.trail(pay ? times(pay / r.bet) : 'Mine', pay && 'w'); c.finish(r, pay, pay ? !got.size ? 'Left before picking, bet returned' : `${got.size} gem${got.size > 1 ? 's' : ''} with ${n} mine${n > 1 ? 's' : ''}` : `Hit a mine after ${got.size} gem${got.size === 1 ? '' : 's'}`, { mute: hit != null }); c.lock(false); c.main('Bet'); info(); }
    function open(i) { if (!R || got.has(i)) return; if (bombs.has(i)) { face(i, 'mine', 'fl hot'); sfx('boom'); c.shake(); return end(0, i); } got.add(i); tiles[i].disabled = true; face(i, 'gem', 'fl'); sfx('gem', got.size); info(); if (got.size === 25 - n) return end(R.bet * minesMult(n, got.size)); label(); }
    const cash = () => end(got.size ? R.bet * minesMult(n, got.size) : R.bet); info(); c.main('Bet');
    return {
      opts: [field('Mines', rng, out), rand], lock: on => { rng.disabled = on; }, destroy: () => { if (R) cash(); },
      async primary() { if (R) { if (got.size) cash(); return null; } const r = c.open(); if (!r) return null; R = r; c.lock(true); sfx('bet'); got = new Set(); bombs = new Set(sample(r.rnd, 25, n)); tiles.forEach((t, i) => { t.className = 'tl'; t.replaceChildren(); t.disabled = false; t.setAttribute('aria-label', `Tile ${i + 1}`); }); rand.disabled = false; info(); label(); return null; },
    };
  },
};

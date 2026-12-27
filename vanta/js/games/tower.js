import { TOWER, FLOORS, towerChance, climb, sample } from '../engine.js';
import { h, seg, sfx, times, money } from '../ui.js';
const pic = k => h('img', { src: `img/${k}.webp`, alt: '' }), NAMES = [['easy', 'Easy'], ['medium', 'Med'], ['hard', 'Hard'], ['expert', 'Expert'], ['master', 'Master']];
const plan = (r, d) => Array.from({ length: FLOORS }, () => new Set(sample(r, TOWER[d].tiles, TOWER[d].bombs)));
export default {
  id: 'tower', name: 'Tower', edge: '1.00% to 1.75%', rtp: '99%', glow: '#0f9d78', fresh: true,
  how: ['Pick one tile on each floor, starting at the bottom. A gem takes you up a floor.', 'Hit a mine and the bet is lost. Cash out after any floor.', 'Harder levels have fewer safe tiles and much bigger multipliers.'],
  replay: r => 'Medium tower, mines from the bottom up: ' + plan(r, 'medium').map(s => [...s][0] + 1).join(', '),
  create(c) {
    let d = 'medium', R = null, bombs = [], floor = 0, rows = []; const board = h('div.board.twr'); c.scene.append(board);
    const now = h('b'), next = h('b'), mult = n => climb(towerChance(d), n);
    const info = () => { now.textContent = times(R ? mult(floor) : 1); next.textContent = floor < FLOORS ? times(mult((R ? floor : 0) + 1)) : 'Top floor'; rows.forEach((r, i) => { r.el.classList.toggle('on', !!R && i === floor); r.el.classList.toggle('past', !!R && i < floor); r.tiles.forEach(t => { t.disabled = !R || i !== floor; }); }); };
    const build = () => { rows = Array.from({ length: FLOORS }, (_, i) => { const tiles = Array.from({ length: TOWER[d].tiles }, (_, k) => h('button.tl', { type: 'button', 'aria-label': `Floor ${i + 1}, tile ${k + 1}`, onclick: () => step(k) })), el = h('div.flr', h('b', times(mult(i + 1))), h('div', { style: `grid-template-columns:repeat(${tiles.length},1fr)` }, tiles)); return { el, tiles }; }); board.replaceChildren(...rows.map(r => r.el).reverse()); info(); };
    const face = (i, k, kind, cls = '') => { const t = rows[i].tiles[k]; t.className = `tl ${kind} ${cls}`; t.replaceChildren(pic(kind)); };
    const lv = seg(NAMES, d, v => { d = v; build(); }), rand = h('button.btn', { type: 'button', disabled: true, onclick: () => R && step(Math.random() * TOWER[d].tiles | 0) }, 'Pick a random tile');
    const label = () => floor ? c.main('Cash out ' + money(Math.round(R.bet * mult(floor) * 100) / 100), { cash: true }) : c.main('Pick a tile', { disabled: true });
    function end(pay, hit) { const r = R; R = null; rand.disabled = true; bombs.forEach((s, i) => rows[i].tiles.forEach((t, k) => { t.disabled = true; if (!t.firstChild) face(i, k, s.has(k) ? 'mine' : 'gem', 'dim'); })); c.trail(pay ? times(pay / r.bet) : 'Mine', pay && 'w'); c.finish(r, pay, pay ? floor ? `Climbed ${floor} floor${floor > 1 ? 's' : ''} (${d})` : 'Left before picking, bet returned' : `Hit a mine on floor ${floor + 1} (${d})`, { mute: hit }); c.lock(false); c.main('Bet'); info(); }
    function step(k) { if (!R) return; if (bombs[floor].has(k)) { face(floor, k, 'mine', 'fl hot'); sfx('boom'); c.shake(); return end(0, true); } face(floor, k, 'gem', 'fl'); floor++; sfx('gem', floor * 2); info(); if (floor === FLOORS) return end(R.bet * mult(floor)); label(); }
    const cash = () => end(floor ? R.bet * mult(floor) : R.bet); build(); c.main('Bet');
    return {
      opts: [h('div.f', h('span', 'Difficulty'), lv), rand, h('div.trio.duo2', h('div', h('small', 'Payout now'), now), h('div', h('small', 'Next floor'), next))], lock: on => lv.lock(on), destroy: () => { if (R) cash(); },
      async primary() { if (R) { if (floor) cash(); return null; } const r = c.open(); if (!r) return null; build(); R = r; floor = 0; bombs = plan(r.rnd, d); c.lock(true); rand.disabled = false; sfx('bet'); info(); label(); return null; },
    };
  },
};

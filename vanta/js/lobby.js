import { store } from './store.js';
import { $, h, fill, icon, money, usd, times, val, calm } from './ui.js';
import { GAMES, TABLES, CATS, byId } from './games/index.js';
import * as D from './dialogs.js';
import { rank, challenges, weekLeft } from './vip.js';
import { span } from './rewards.js';
import { social } from './social.js';

const room = n => `img/k-${n}.webp`, art = n => `img/s-${n}.webp`;
/** A game card: the game's own room behind, its 3D object in front, and the name in live text. */
export const tile = (g, o = {}) => h('a.tile' + (o.big ? '.big' : ''), { href: '#/' + g.id, 'aria-label': `Play ${g.name}`, style: `--glow:${g.glow}` },
  h('img.bk', { src: room(g.id), alt: '', loading: o.lazy ? 'lazy' : 'eager', decoding: 'async' }), h('i.blade'), h('img.ob', { src: art(g.id), alt: '', loading: o.lazy ? 'lazy' : 'eager', decoding: 'async' }),
  store.state.favs.includes(g.id) ? h('span.flag.gold', { title: 'Favourite' }, icon('starred')) : g.fresh && h('span.flag', 'New'), h('div.cap', h('b', g.name), h('small', o.big ? g.line : `${g.rtp} return`)), o.big && h('span.btn.white', icon('play'), 'Play'));
const table = t => h('a.room', { href: `#/${t.game}/${t.id}` }, h('figure', h('img.bk', { src: room(t.look), alt: '', loading: 'lazy' }), h('i.blade'), h('img.ob', { src: art(t.game), alt: '', loading: 'lazy' })), h('div', h('b', t.name), h('i', `${usd(t.min)} to ${usd(t.max)}`), h('small', t.note)));
if (matchMedia('(hover:hover) and (pointer:fine)').matches) addEventListener('pointermove', e => { const t = e.target.closest?.('.tile,.promo,.room'); if (!t || calm()) return; const r = t.getBoundingClientRect(); t.style.setProperty('--mx', ((e.clientX - r.left) / r.width - .5).toFixed(3)); t.style.setProperty('--my', ((e.clientY - r.top) / r.height - .5).toFixed(3)); }, { passive: true });

export function shelf(title, ic, kind, items, grid) {
  const track = h(`div.track.${kind}${grid ? '.wrapgrid' : ''}`, items), arrow = (dir, label) => h('button.ib', { type: 'button', 'aria-label': label, onclick: () => track.scrollBy({ left: dir * track.clientWidth * .8, behavior: 'smooth' }) }, icon(dir < 0 ? 'left' : 'right')), L = arrow(-1, 'Scroll left'), R = arrow(1, 'Scroll right'), arrows = !grid && h('div.arrows', L, R);
  if (!grid) { const sync = () => { L.disabled = track.scrollLeft < 4; R.disabled = track.scrollLeft + track.clientWidth > track.scrollWidth - 4; arrows.hidden = L.disabled && R.disabled; }; track.addEventListener('scroll', sync, { passive: true }); new ResizeObserver(sync).observe(track); }
  return h('section.shelf', h('div.shelf-h', h('i.mark'), h('h2', title), typeof grid === 'string' && h('span.tag', grid), arrows), track);
}

/** The player's own bets. There is no invented activity on this site. */
export function bets(gameId) {
  let view = 'latest', rows = 10; const body = h('div');
  const paint = () => {
    let l = store.state.rounds.filter(r => !gameId || r.g === gameId); if (view === 'wins') l = l.filter(r => r.p > r.b).sort((a, b) => (b.p - b.b) - (a.p - a.b)); if (view === 'mult') l = l.filter(r => r.p > r.b).sort((a, b) => b.p / b.b - a.p / a.b); l = l.slice(0, rows);
    fill(body, l.length ? h('table.tbl', h('thead', h('tr', h('th', 'Game'), h('th.opt', 'Time'), h('th.n', 'Bet'), h('th.n.opt', 'Multiplier'), h('th.n', 'Payout'))), h('tbody', l.map(r => h('tr', { onclick: () => D.betInfo(r) }, h('td', h('button', { type: 'button', 'aria-label': `${byId[r.g].name} bet details` }, h('span.gi', { style: `--glow:${byId[r.g].glow}` }, icon(r.g)), byId[r.g].name)), h('td.opt.mute', new Date(r.t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })), h('td.n', val(r.b, r.k)), h('td.n.opt', times(r.p / r.b)), h('td.n' + (r.p > r.b ? '.up' : '.mute'), val(r.p, r.k)))))) : h('div.none', h('b', view === 'latest' ? 'No bets yet' : 'No wins yet'), 'Only your own bets show up here.'));
  };
  const tabs = [['latest', 'My bets'], ['wins', 'Biggest wins'], ['mult', 'Top multipliers']], bar = h('div.pills', tabs.map(([k, t]) => h('button' + (k === view ? '.on' : ''), { type: 'button', onclick: e => { view = k; [...bar.children].forEach(b => b.classList.toggle('on', b === e.currentTarget)); paint(); } }, t))), sel = h('select.sel', { 'aria-label': 'Rows to show', onchange: e => { rows = +e.target.value; paint(); } }, [10, 20, 50].map(n => h('option', { value: n }, String(n)))); paint();
  const off = store.on(k => { if (k === 'round' || k === 'set') paint(); }); return [h('section.bets', { id: 'bets' }, h('div.bets-h', bar, sel), body), off];
}

/** The player's own latest wins, as a strip. */
function wins() {
  const box = h('section.wins', { 'aria-label': 'Your latest wins' }), paint = () => { const l = store.state.rounds.filter(r => r.p > r.b).slice(0, 14); box.hidden = l.length < 3; fill(box, h('b', 'Your latest wins'), h('div', l.map(r => h('button', { type: 'button', onclick: () => D.betInfo(r) }, h('span.gi', { style: `--glow:${byId[r.g].glow}` }, icon(r.g)), h('span', h('small', byId[r.g].name), '+' + usd(r.p - r.b)))))); };
  paint(); return [box, store.on(k => { if (k === 'round') paint(); })];
}

/** V, when given, is a promise for the 3D engine: the hero comes alive once it arrives. */
export function lobby(tab = 'lobby', V) {
  let dead = false, stage; const left = challenges().filter(t => t.state === 'open').length, promo = (cls, bk, ob, title, text, cta, to, tag) => h('article.promo.' + cls, h('img.bk', { src: room(bk), alt: '' }), h('i.blade'), h('img.ob', { src: art(ob), alt: '' }), h('div', tag && h('span.tag', tag), h('h3', title), h('p', text), typeof to === 'string' ? h('a.btn.white', { href: to }, cta) : h('button.btn.white', { type: 'button', onclick: to }, cta)));
  const view = h('div.view'), hero = h('section.hero', { 'aria-label': 'Welcome' }, h('div.bgi', { style: 'background-image:url(img/room-vanta.webp)' }), h('div.hero-t', h('h1', 'Fifteen games.', h('br'), 'All in 3D.'), h('p', `Play with ${usd(10000)} of free demo coins. No sign-up and no deposit.`), h('div.row', h('a.btn.red.tall', { href: '#/heist' }, 'Play Heist'), h('button.btn.glass.tall', { type: 'button', onclick: () => { location.hash = '#/' + GAMES[Math.random() * GAMES.length | 0].id; } }, icon('shuffle'), 'Surprise me'))), h('div.hero-v', h('img', { src: art('vmark'), alt: '' }), view));
  if (V && !matchMedia('(prefers-reduced-data:reduce)').matches) V.then(v => { if (dead || !hero.isConnected) return; stage = new v.Stage(hero, view, { tint: '#ff2b57', shadow: 6 }); if (stage.ok) { v.scenes.hero(stage, hero); hero.classList.add('live'); } }).catch(() => {});
  const side = h('div.duos', social.on ? promo('p1', 'coinflip', 'crownp', 'Weekly race', 'Real players, one leaderboard, a fresh start every Monday.', 'See the race', '#/race') : promo('p1', 'coinflip', 'target', 'Challenges', left ? `${left} goals this week, worth up to $6,000 each.` : 'All done. A new set arrives on Monday.', 'See goals', '#/rewards', 'New in ' + span(weekLeft())), promo('p2', 'heist', 'gift', 'Daily drop', store.dailyIn() ? `Next one in ${span(store.dailyIn())}.` : `${usd(rank().daily)} in demo coins is waiting.`, store.dailyIn() ? 'Open wallet' : 'Claim it', () => D.wallet()));
  const input = h('input', { type: 'search', placeholder: 'Search games', 'aria-label': 'Search games', autocomplete: 'off' }), shelves = h('div.shelves'), pills = h('nav.cats', { 'aria-label': 'Categories' });
  const paint = () => {
    const q = input.value.trim().toLowerCase(), has = x => x.name.toLowerCase().includes(q), g = GAMES.filter(x => has(x) && (tab === 'lobby' || tab === 'originals' || q || (tab === 'new' ? x.fresh : tab === 'favs' ? store.state.favs.includes(x.id) : x.cat === tab))), t = TABLES.filter(has), home = tab === 'lobby' && !q, recent = [...new Set(store.state.rounds.map(r => r.g))].slice(0, 10).map(id => byId[id]);
    fill(shelves, home && recent.length > 2 && shelf('Jump back in', 'clock', 'games', recent.map(x => tile(x))), tab !== 'tables' && g.length > 0 && h('section.shelf', h('div.shelf-h', h('i.mark'), h('h2', home ? 'Vanta Originals' : q ? 'Results' : CATS.find(c => c[0] === tab)?.[2] || 'Games'), h('span.tag', `${g.length} ${g.length === 1 ? 'game' : 'games'}`)), h('div.bento' + (home ? '.full' : ''), g.map((x, i) => tile(x, { big: home && !i, lazy: i > 6 })))),
      home && h('section.shelf.strip', promo('p3', 'poker', 'crownp', 'Eight ranks to climb', 'Bronze to Onyx. Every rank brings a bigger daily drop and more rakeback.', 'See ranks', '#/rewards'), promo('p4', 'tower', 'shield', 'Check any result', 'Every bet is provably fair. See the odds and verify it yourself.', 'How it works', () => D.fairness())),
      (home || tab === 'tables' || q) && t.length > 0 && shelf('Tables', 'table', 'rooms', t.map(table), !home), !g.length && !t.length && h('div.none', h('b', tab === 'favs' ? 'No favourites yet' : `Nothing matches “${input.value.trim()}”`), tab === 'favs' ? 'Tap the star under any game to keep it here.' : 'Try a game name, like Crash or Roulette.'));
    fill(pills, CATS.map(([k, i, n]) => h('button' + (k === tab ? '.on' : ''), { type: 'button', 'aria-pressed': String(k === tab), onclick: e => { tab = k; input.value = ''; paint(); } }, icon(i), n))); const on = pills.querySelector('.on'); if (on) pills.scrollLeft = on.offsetLeft - (pills.clientWidth - on.offsetWidth) / 2;
  };
  input.addEventListener('input', paint); const [b, off] = bets(), [w, off2] = wins(), top = tab === 'lobby';
  $('#main').append(...[top && h('div.top-row', hero, side), top && w, h('div.finder', h('div.search', icon('search'), input, h('kbd', 'Ctrl K'))), pills, shelves, b].filter(Boolean)); paint();
  return () => { dead = true; stage?.kill(); off(); off2(); };
}

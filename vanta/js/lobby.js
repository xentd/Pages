import { store } from './store.js';
import { $, h, fill, icon, coin, money, times, val } from './ui.js';
import { GAMES, TABLES, byId } from './games/index.js';
import * as D from './dialogs.js';
import { rank, challenges, weekLeft } from './vip.js';
import { span } from './rewards.js';

export const tile = g => h('a.tile', { href: '#/' + g.id, 'aria-label': `Play ${g.name}`, style: `--glow:${g.glow}` }, h('img', { src: `img/${g.id}.webp`, alt: '', width: 450, height: 600, decoding: 'async' }), h('span.rtp', g.rtp), store.state.favs.includes(g.id) ? h('span.fav', icon('starred')) : g.fresh && h('span.new', 'New'), h('span.hov', h('b', icon('play')), 'Play'));
const room = t => h('a.room', { href: `#/${t.game}/${t.id}`, style: 'text-decoration:none' }, h('figure', h('img', { src: `img/t-${t.id}.webp`, alt: '', loading: 'lazy', width: 800, height: 520 }), h('span', byId[t.game].name)), h('div', h('b', t.name), h('i', `${money(t.min)} to ${money(t.max)}`), h('small', t.note)));

export function shelf(title, ic, kind, items, grid) {
  const track = h(`div.track.${kind}${grid ? '.wrapgrid' : ''}`, items), arrow = (dir, label) => h('button.ib', { type: 'button', 'aria-label': label, onclick: () => track.scrollBy({ left: dir * track.clientWidth * .8, behavior: 'smooth' }) }, icon(dir < 0 ? 'left' : 'right')), L = arrow(-1, 'Scroll left'), R = arrow(1, 'Scroll right');
  const sync = () => { L.disabled = track.scrollLeft < 4; R.disabled = track.scrollLeft + track.clientWidth > track.scrollWidth - 4; }; if (!grid) { track.addEventListener('scroll', sync, { passive: true }); new ResizeObserver(sync).observe(track); }
  return h('section.shelf', h('div.shelf-h', ic === 'logo' ? h('img', { src: 'img/logo.svg', alt: '' }) : icon(ic), h('h2', title), !grid && h('div.arrows', L, R)), track);
}

/** The player's own bets. There is no invented activity on this site. */
export function bets(gameId) {
  let view = 'latest', rows = 10; const body = h('div');
  const paint = () => {
    let l = store.state.rounds.filter(r => !gameId || r.g === gameId); if (view === 'wins') l = l.filter(r => r.p > r.b).sort((a, b) => (b.p - b.b) - (a.p - a.b)); if (view === 'mult') l = l.filter(r => r.p > r.b).sort((a, b) => b.p / b.b - a.p / a.b); l = l.slice(0, rows);
    fill(body, l.length ? h('table.tbl', h('thead', h('tr', h('th', 'Game'), h('th.opt', 'Time'), h('th.n', 'Bet'), h('th.n.opt', 'Multiplier'), h('th.n', 'Payout'))), h('tbody', l.map(r => h('tr', { onclick: () => D.betInfo(r) }, h('td', h('button', { type: 'button', 'aria-label': `${byId[r.g].name} bet details` }, h('img', { src: `img/${r.g}.webp`, alt: '' }), byId[r.g].name)), h('td.opt.mute', new Date(r.t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })), h('td.n', val(r.b)), h('td.n.opt', times(r.p / r.b)), h('td.n' + (r.p > r.b ? '.up' : '.mute'), val(r.p)))))) : h('div.none', h('b', view === 'latest' ? 'No bets yet' : 'No wins yet'), 'Only your own bets show up here.'));
  };
  const tabs = [['latest', 'My bets'], ['wins', 'Biggest wins'], ['mult', 'Top multipliers']], bar = h('div.pills', tabs.map(([k, t]) => h('button' + (k === view ? '.on' : ''), { type: 'button', onclick: e => { view = k; [...bar.children].forEach(b => b.classList.toggle('on', b === e.currentTarget)); paint(); } }, t))), sel = h('select.sel', { 'aria-label': 'Rows to show', onchange: e => { rows = +e.target.value; paint(); } }, [10, 20, 50].map(n => h('option', { value: n }, String(n)))); paint();
  const off = store.on(k => { if (k === 'round') paint(); }); return [h('section.bets', { id: 'bets' }, h('div.bets-h', bar, sel), body), off];
}

/** The player's own latest wins, as a strip of tiles. */
function wins() {
  const box = h('section.wins', { 'aria-label': 'Your latest wins' }), paint = () => { const l = store.state.rounds.filter(r => r.p > r.b).slice(0, 14); box.hidden = l.length < 3; fill(box, h('b', h('i'), 'Your latest wins'), h('div', l.map(r => h('button', { type: 'button', onclick: () => D.betInfo(r) }, h('img', { src: `img/${r.g}.webp`, alt: byId[r.g].name }), h('span', '+' + money(r.p - r.b)))))); };
  paint(); return [box, store.on(k => { if (k === 'round') paint(); })];
}

export function lobby(tab = 'lobby') {
  const left = challenges().filter(t => t.state === 'open').length;
  const promo = (g, img, tag, title, text, cta, to) => h('article.promo', { style: `--g:${g}` }, h('small', tag), h('h3', title), h('p', text), typeof to === 'string' ? h('a.btn.white', { href: to }, cta) : h('button.btn.white', { type: 'button', onclick: to }, cta), h('img', { src: `img/${img}.webp`, alt: '' }));
  const input = h('input', { type: 'search', placeholder: 'Search games…', 'aria-label': 'Search games', autocomplete: 'off' }), shelves = h('div'), pills = h('div.pills');
  const paint = () => {
    const q = input.value.trim().toLowerCase(), has = x => x.name.toLowerCase().includes(q), g = GAMES.filter(has), t = TABLES.filter(has), favs = GAMES.filter(x => store.state.favs.includes(x.id)), home = tab === 'lobby' && !q, recent = [...new Set(store.state.rounds.map(r => r.g))].slice(0, 10).map(id => byId[id]);
    fill(shelves, home && favs.length > 0 && shelf('Favourites', 'starred', 'games', favs.map(tile)), tab !== 'tables' && g.length > 0 && shelf('Vanta Originals', 'logo', 'games', g.map(tile), !home), home && recent.length > 2 && shelf('Recently played', 'clock', 'games', recent.map(tile)), tab !== 'originals' && t.length > 0 && shelf('Vanta Tables', 'table', 'rooms', t.map(room), !home), q && !g.length && !t.length && h('div.none', { style: 'margin-top:24px' }, h('b', `Nothing matches “${input.value.trim()}”`), 'Try a game name, like Crash or Roulette.'));
    fill(pills, [['lobby', 'grid', 'Lobby'], ['originals', 'vanta', 'Vanta Originals'], ['tables', 'table', 'Vanta Tables']].map(([k, i, n]) => h('button' + (k === tab ? '.on' : ''), { type: 'button', 'aria-pressed': String(k === tab), onclick: () => { tab = k; paint(); } }, icon(i), n)));
  };
  input.addEventListener('input', paint); paint(); const [b, off] = bets(), [w, off2] = wins();
  const row = h('section.promos', { 'aria-label': 'Offers' },
    promo('linear-gradient(120deg,#2b0510,#a50d28)', 'p-heist', 'New game', 'Heist', 'Run the lasers, grab the gem and get out in time.', 'Play now', '#/heist'),
    promo('linear-gradient(120deg,#4a2300,#d07a08)', 'p-challenges', 'Resets in ' + span(weekLeft()), 'Challenges', left ? `${left} weekly goals are waiting, with up to 6,000 credits each.` : 'All done. A new set arrives on Monday.', 'See goals', '#/rewards'),
    promo('linear-gradient(120deg,#2a1052,#6a2bc4)', 'p-vip', 'Rewards', 'Eight ranks', 'From Bronze to Onyx, with bigger perks at each one.', 'View ranks', '#/rewards'),
    promo('linear-gradient(120deg,#5c0614,#c10f2c)', 'p-credits', store.dailyIn() ? 'Back in ' + span(store.dailyIn()) : 'Free', 'Daily credits', `Claim ${money(rank().daily)} free credits every day. No deposit.`, 'Open wallet', D.wallet),
    promo('linear-gradient(120deg,#04332a,#0c8a63)', 'p-fair', 'Fairness', 'Provably fair', 'See the odds and check any result yourself.', 'Verify bets', () => D.fairness()));
  const arrow = (dir, label) => h('button.ib.nudge' + (dir < 0 ? '.l' : ''), { type: 'button', 'aria-label': label, onclick: () => row.scrollBy({ left: dir * row.clientWidth * .7, behavior: 'smooth' }) }, icon(dir < 0 ? 'left' : 'right')), L = arrow(-1, 'Previous offers'), R = arrow(1, 'More offers'), sync = () => { L.hidden = row.scrollLeft < 8; R.hidden = row.scrollLeft + row.clientWidth > row.scrollWidth - 8; }; row.addEventListener('scroll', sync, { passive: true }); new ResizeObserver(sync).observe(row);
  $('#main').append(h('div.offers', row, L, R), w, h('div.search', icon('search'), input, h('kbd', 'Ctrl K'), h('button.btn', { type: 'button', onclick: () => { location.hash = '#/' + GAMES[Math.random() * GAMES.length | 0].id; } }, icon('shuffle'), h('span', 'Random'))), pills, shelves, b);
  return () => { off(); off2(); };
}

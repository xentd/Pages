import { store } from './store.js';
import { $, h, fill, icon, coin, money, times, val } from './ui.js';
import { GAMES, TABLES, byId } from './games/index.js';
import * as D from './dialogs.js';
import { tier } from './vip.js';

export const tile = g => h('a.tile', { href: '#/' + g.id, 'aria-label': `Play ${g.name}`, style: `--glow:${g.glow}` }, h('img', { src: `img/${g.id}.webp`, alt: '', width: 450, height: 600, decoding: 'async' }), store.state.favs.includes(g.id) && h('span.fav', icon('starred')), h('span.hov', h('b', icon('play')), 'RTP ' + g.rtp));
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

export function lobby(tab = 'lobby') {
  const promo = (g, img, tag, title, text, cta, fn) => h('article.promo', { style: `--g:${g}` }, h('small', tag), h('h3', title), h('p', text), h('button.btn.white', { type: 'button', onclick: fn }, cta), h('img', { src: `img/${img}.webp`, alt: '' }));
  const input = h('input', { type: 'search', placeholder: 'Search games…', 'aria-label': 'Search games', autocomplete: 'off' }), shelves = h('div'), pills = h('div.pills');
  const paint = () => {
    const q = input.value.trim().toLowerCase(), has = x => x.name.toLowerCase().includes(q), g = GAMES.filter(has), t = TABLES.filter(has), favs = GAMES.filter(x => store.state.favs.includes(x.id)), all = tab !== 'lobby' || q;
    fill(shelves, !q && tab === 'lobby' && favs.length > 0 && shelf('Favourites', 'starred', 'games', favs.map(tile)), tab !== 'tables' && g.length > 0 && shelf('Vanta Originals', 'logo', 'games', g.map(tile), all), tab !== 'originals' && t.length > 0 && shelf('Vanta Tables', 'table', 'rooms', t.map(room), all), q && !g.length && !t.length && h('div.none', { style: 'margin-top:24px' }, h('b', `Nothing matches “${input.value.trim()}”`), 'Try a game name, like Crash or Roulette.'));
    fill(pills, [['lobby', 'grid', 'Lobby'], ['originals', 'vanta', 'Vanta Originals'], ['tables', 'table', 'Vanta Tables']].map(([k, i, n]) => h('button' + (k === tab ? '.on' : ''), { type: 'button', 'aria-pressed': String(k === tab), onclick: () => { tab = k; paint(); } }, icon(i), n)));
  };
  input.addEventListener('input', paint); paint(); const [b, off] = bets();
  $('#main').append(h('section.promos', { 'aria-label': 'Offers' },
    promo('linear-gradient(120deg,#5c0614,#c10f2c)', 'p-credits', 'Free', 'Daily credits', `Claim ${money(tier().daily)} free credits every day. No card and no deposit.`, 'Claim now', D.wallet),
    promo('linear-gradient(120deg,#2a1052,#6a2bc4)', 'p-vip', 'Rewards', 'VIP club', 'Five levels, each with bigger free daily credits.', 'See levels', D.vip),
    promo('linear-gradient(120deg,#04332a,#0c8a63)', 'p-fair', 'Fairness', 'Provably fair', 'Every result can be checked. See the odds and verify any bet.', 'Verify bets', () => D.fairness())),
  h('div.search', icon('search'), input), pills, shelves, b);
  return { off, focus: () => { input.focus(); input.scrollIntoView({ block: 'center' }); } };
}

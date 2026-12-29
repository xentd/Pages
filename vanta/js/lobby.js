import { api } from './api.js';
import { live } from './live.js';
import { store } from './store.js';
import { $, h, fill, icon, money, usd, times, val, seg } from './ui.js';
import { GAMES, LIVE, TABLES, CATS, byId } from './games/index.js';
import * as D from './dialogs.js';
import { rank, challenges } from './vip.js';
import { span } from './rewards.js';
import { account, social } from './social.js';
import { RANKS } from './core/rewards.js';
import { hostRoom, liveRoom, moving } from './livecards.js';

const pic = (n, o = {}) => h('img.pic', { src: `img/${n}.webp`, alt: '', decoding: 'async', ...o });
/** A game card: the game's own picture, with its name in live text. */
export const tile = (g, o = {}) =>
  h(
    'a.tile',
    {
      href: '#/' + g.id,
      style: `--c:${g.cover};--rim:${g.glow};--long:${Math.max(...g.name.split(' ').map(w => w.length))}`,
    },
    pic('k-' + g.id, { loading: o.lazy ? 'lazy' : 'eager' }),
    store.state.favs.includes(g.id)
      ? h('span.flag.fav', { title: 'Favourite' }, icon('starred'))
      : g.fresh && h('span.flag', 'New'),
    h('div.cap', h('b', g.name), h('small', `${g.rtp} return`)),
    h('span.go-i', icon('play')),
  );
const table = t =>
  t.dealer
    ? hostRoom(t)
    : h(
        'a.room',
        { href: `#/${t.game}/${t.id}` },
        pic('t-' + t.look, { loading: 'lazy' }),
        h('div', h('b', t.name), h('span', `${usd(t.min)} to ${usd(t.max)}`), h('small', t.note)),
      );

/** The three banners at the top. [picture, colour, tint of the first line, two lines, words, button, where it goes] */
function banners() {
  const drop = store.ready && !store.dailyIn();
  const card = ([art, c, ink, [one, two], text, act, to], i) =>
    h(
      typeof to === 'string' ? 'a.ban' : 'button.ban',
      { style: `--c:${c};--ink2:${ink}`, ...(typeof to === 'string' ? { href: to } : { type: 'button', onclick: to }) },
      i ? pic(art) : moving('vid/elena/hero.mp4', pic(art, { fetchpriority: 'high' })),
      h('span.ban-t', h('strong', h('em', one), two), h('span', text), h('span.btn.white', act)),
    );
  return h(
    'section.bans',
    { 'aria-label': 'Featured' },
    [
      [
        'hero-live',
        '#4a0c18',
        '#ffb8a3',
        ['Live tables', 'Take a seat'],
        'Five virtual dealers talk you through it.',
        'Play live',
        '#/live',
      ],
      [
        'p-gift',
        '#0c2a8f',
        '#ffd54a',
        ['Daily drop', drop ? `${usd(rank().daily)} ready` : 'Free funds'],
        store.ready && !drop
          ? `Your next one is in ${span(store.dailyIn())}.`
          : 'Collect it once a day. It grows with your rank.',
        !store.ready ? 'Sign in' : drop ? 'Claim it' : 'Open wallet',
        () => (store.ready ? D.wallet() : account()),
      ],
      [
        'p-football',
        '#06402a',
        '#a8f0c8',
        ['Real football', 'Real scores'],
        'The Premier League and Bundesliga, settled on the final score.',
        'See the matches',
        '#/football',
      ],
    ].map(card),
  );
}

/** Where the player stands, and what every rank gives. */
function vipBand() {
  const r = rank();
  return h(
    'section.vipband',
    { 'aria-label': 'VIP ranks' },
    h(
      'div.standing',
      h('img.medal', { src: `img/rank-${r.id}.webp`, alt: '' }),
      h('div', h('small', store.ready ? 'Your rank' : 'Starting rank'), h('h2', r.name)),
      h('div.bar', h('i', { style: `width:${Math.max(2, r.part * 100)}%` })),
      h('p', r.next ? `${usd(Math.ceil(r.left))} more in bets to reach ${r.next.name}` : 'You’ve reached the top rank'),
      h('a.btn.white', { href: '#/rewards' }, 'VIP and rewards'),
    ),
    h(
      'ol.rungs',
      { tabindex: 0, 'aria-label': 'What each rank gives' },
      RANKS.map((x, i) =>
        h(
          'li' + (i === r.i ? '.on' : i < r.i ? '.done' : ''),
          h('img', { src: `img/rank-${x.id}.webp`, alt: '', loading: 'lazy' }),
          h('b', x.name),
          h('span', `${usd(x.daily / 100)} a day`),
          h('small', `${x.rake}% rakeback`),
        ),
      ),
    ),
  );
}

/** The next real matches. They're only asked for once somebody scrolls near them, and the row goes away if none come. */
function nextUp() {
  const when = t => new Date(t).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
  const clock = t => new Date(t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  const side = (name, p) => h('span', name, h('b', (p / 100).toFixed(2)));
  const box = shelf(
    'Premier League',
    'football',
    'games-on',
    Array.from({ length: 4 }, () => h('div.next.wait', { 'aria-hidden': 'true' })),
    null,
    'football',
  );
  const near = new IntersectionObserver(
    async ([e]) => {
      if (!e.isIntersecting) return;
      near.disconnect();
      const x = await store.football('pl').catch(() => null);
      const list = x?.open ? x.list.filter(m => m.odds && m.t > Date.now()).slice(0, 8) : [];
      if (!list.length) return box.remove();
      fill(
        box.querySelector('.track'),
        list.map(m =>
          h(
            'a.next',
            { href: '#/football' },
            h('small', `${when(m.t)}, ${clock(m.t)}`),
            side(m.home, m.odds.h),
            side(m.away, m.odds.a),
          ),
        ),
      );
    },
    { rootMargin: '500px' },
  );
  near.observe(box);
  return box;
}

export function shelf(title, ic, kind, items, grid, all) {
  const track = h(`div.track.${kind}${grid ? '.wrapgrid' : ''}`, items),
    arrow = (dir, label) =>
      h(
        'button.ib',
        {
          type: 'button',
          'aria-label': label,
          onclick: () => track.scrollBy({ left: dir * track.clientWidth * 0.8, behavior: 'smooth' }),
        },
        icon(dir < 0 ? 'left' : 'right'),
      ),
    L = arrow(-1, 'Scroll left'),
    R = arrow(1, 'Scroll right'),
    arrows = !grid && h('div.arrows', L, R);
  if (!grid) {
    const sync = () => {
      L.disabled = track.scrollLeft < 4;
      R.disabled = track.scrollLeft + track.clientWidth > track.scrollWidth - 4;
      arrows.hidden = L.disabled && R.disabled;
    };
    track.addEventListener('scroll', sync, { passive: true });
    new ResizeObserver(sync).observe(track);
  }
  return h(
    'section.shelf',
    h(
      'div.shelf-h',
      h('h2', icon(ic), title),
      typeof grid === 'string' && h('span.tag', grid),
      all && h('a.btn.all', { href: '#/' + all, 'aria-label': `View all: ${title}` }, 'View all'),
      arrows,
    ),
    track,
  );
}

/** Bets: the player's own, and on a server everybody's. Every row is a real bet that was really placed. */
export function bets(gameId) {
  let view = 'latest';
  let rows = 10;
  let feed = { latest: [], top: [] };
  const body = h('div');
  const cell = (id, name, race) => [
    h('img.thumb', { src: `img/n-${id}.webp`, alt: '' }),
    name,
    race && h('em.race', 'Race'),
  ];
  const table = (head, list) => h('table.tbl', h('thead', h('tr', head)), h('tbody', list));
  const mine = () => {
    let l = store.state.rounds.filter(r => !gameId || r.g === gameId);
    if (view === 'wins') l = l.filter(r => r.p > r.b).sort((a, b) => b.p - b.b - (a.p - a.b));
    l = l.slice(0, rows);
    if (!l.length)
      return h(
        'div.none',
        h('b', view === 'latest' ? 'No bets yet' : 'No wins yet'),
        store.ready ? 'Your bets show up here as you play.' : 'Sign in and your bets show up here.',
      );
    return table(
      [h('th', 'Game'), h('th.opt', 'Time'), h('th.n', 'Bet'), h('th.n.opt', 'Multiplier'), h('th.n', 'Payout')],
      l.map(r =>
        h(
          'tr',
          { onclick: () => D.betInfo(r) },
          h(
            'td',
            h(
              'button',
              { type: 'button', 'aria-label': `${byId[r.g].name} bet details` },
              cell(r.g, byId[r.g].name, r.race),
            ),
          ),
          h('td.opt.mute', new Date(r.t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })),
          h('td.n', val(r.b, r.k)),
          h('td.n.opt', times(r.p / r.b)),
          h('td.n' + (r.p > r.b ? '.up' : '.mute'), val(r.p, r.k)),
        ),
      ),
    );
  };
  const others = () => {
    const l = (view === 'live' ? feed.latest : feed.top).filter(r => !gameId || r.game === gameId).slice(0, rows);
    if (!l.length)
      return h(
        'div.none',
        h('b', view === 'live' ? 'No bets yet' : 'No wins in the last 24 hours'),
        'Only real bets by real players are shown here.',
      );
    return table(
      [h('th', 'Game'), h('th', 'Player'), h('th.n.opt', 'Bet'), h('th.n.opt', 'Multiplier'), h('th.n', 'Payout')],
      l.map(r =>
        h(
          'tr',
          { onclick: () => (location.hash = '#/' + r.game) },
          h('td', h('a', { href: '#/' + r.game }, cell(r.game, byId[r.game].name))),
          h('td.mute', r.name || 'Hidden'),
          h('td.n.opt', val(r.bet / 100, r.coin.toLowerCase())),
          h('td.n.opt', times(r.pay / r.bet)),
          h('td.n' + (r.pay > r.bet ? '.up' : '.mute'), val(r.pay / 100, r.coin.toLowerCase())),
        ),
      ),
    );
  };
  const paint = () => fill(body, view === 'live' || view === 'top' ? others() : mine());
  const tabs = [
    ['latest', 'My bets'],
    ['wins', 'My wins'],
    ...(store.online
      ? [
          ['live', 'Live bets'],
          ['top', 'Top wins'],
        ]
      : []),
  ];
  const bar = seg(
    tabs,
    view,
    v => {
      view = v;
      paint();
    },
    '.pills',
  );
  const sel = h(
    'select.sel',
    {
      'aria-label': 'Rows to show',
      onchange: e => {
        rows = +e.target.value;
        paint();
      },
    },
    [10, 20, 50].map(n => h('option', { value: n }, String(n))),
  );
  paint();
  const offs = [store.on(k => ['round', 'set', 'load', 'seed'].includes(k) && paint())];
  if (store.online) {
    api.get('feed').then(
      x => {
        feed = x;
        if (!store.state.rounds.length && x.latest.length && !gameId) {
          view = 'live';
          bar.pick(view);
        }
        paint();
      },
      () => {},
    );
    offs.push(
      live.on('bets', l => {
        feed.latest = [...l.reverse(), ...feed.latest].slice(0, 50);
        feed.top = [...feed.top, ...l.filter(b => b.pay > b.bet)]
          .sort((a, b) => b.pay - b.bet - (a.pay - a.bet))
          .slice(0, 20);
        if (view === 'live' || view === 'top') paint();
      }),
    );
  }
  return [h('section.bets', { id: 'bets' }, h('div.bets-h', bar, sel), body), () => offs.forEach(f => f())];
}

/** Rounds the player left part way through. */
function unfinished() {
  const l = store.unfinished();
  return (
    l.length > 0 &&
    h(
      'section.wins.left',
      { 'aria-label': 'Unfinished games' },
      h('b', 'Still open'),
      h(
        'div',
        l.map(r =>
          h(
            'a',
            { href: `#/${r.game}${r.table ? '/' + r.table : ''}` },
            h('img.thumb', { src: `img/n-${r.game}.webp`, alt: '' }),
            h('span', h('small', byId[r.game].name), `${r.race ? money(r.bet) : usd(r.bet)} in play`),
          ),
        ),
      ),
    )
  );
}
/** The player's own latest wins, as a strip. */
function wins() {
  const box = h('section.wins', { 'aria-label': 'Your latest wins' });
  const paint = () => {
    const l = store.state.rounds.filter(r => r.p > r.b && !r.race).slice(0, 14);
    box.hidden = l.length < 3;
    fill(
      box,
      h('b', 'Your latest wins'),
      h(
        'div',
        l.map(r =>
          h(
            'button',
            { type: 'button', onclick: () => D.betInfo(r) },
            h('img.thumb', { src: `img/n-${r.g}.webp`, alt: '' }),
            h('span', h('small', byId[r.g].name), '+' + usd(r.p - r.b)),
          ),
        ),
      ),
    );
  };
  paint();
  return [box, store.on(k => ['round', 'load'].includes(k) && paint())];
}

export function lobby(tab = 'lobby') {
  const left = challenges().filter(t => t.state === 'open').length,
    promo = (bk, title, text, cta, to) =>
      h(
        'article.promo',
        pic(bk),
        h(
          'div',
          h('h3', title),
          h('p', text),
          typeof to === 'string'
            ? h('a.btn.white', { href: to }, cta)
            : h('button.btn.white', { type: 'button', onclick: to }, cta),
        ),
      );
  const deals = () =>
    h(
      'section.deals',
      { 'aria-label': 'Offers' },
      social.on
        ? promo(
            'p-cup',
            'Weekly race',
            'Real players, one leaderboard, a fresh start every Monday.',
            'See the race',
            '#/race',
          )
        : promo(
            'p-shield',
            'Check any result',
            'Every bet is provably fair. See how, and test one.',
            'How it works',
            () => D.fairness(),
          ),
      promo(
        'p-target',
        'Challenges',
        left ? `${left} goals this week, up to $6,000 each` : 'All done. New ones arrive on Monday',
        'See goals',
        '#/rewards',
      ),
    );
  const input = h('input', {
      type: 'search',
      placeholder: 'Search games',
      'aria-label': 'Search games',
      autocomplete: 'off',
    }),
    shelves = h('div.shelves'),
    pills = h('nav.cats', { 'aria-label': 'Categories' });
  // Counted by a server from real bets. The demo has nobody to count, so it doesn't pretend
  let picks = [];
  const paint = () => {
    const q = input.value.trim().toLowerCase(),
      has = x => x.name.toLowerCase().includes(q),
      g = GAMES.filter(
        x =>
          has(x) &&
          (tab === 'lobby' ||
            (tab === 'originals' && !x.slot) ||
            q ||
            (tab === 'new' ? x.fresh : tab === 'favs' ? store.state.favs.includes(x.id) : x.cat === tab)),
      ),
      t = TABLES.filter(x => !x.dealer && has(x)),
      dealt = [...TABLES.filter(x => x.dealer && has(x)).map(hostRoom), ...LIVE.filter(has).map(liveRoom)],
      home = tab === 'lobby' && !q,
      yours = [...new Set([...store.state.favs, ...store.state.rounds.map(r => r.g)])].slice(0, 12).map(id => byId[id]);
    fill(
      shelves,
      home &&
        yours.length > 2 &&
        shelf(
          'Your games',
          'clock',
          'games',
          yours.map(x => tile(x)),
        ),
      home
        ? [
            shelf(
              'Vanta Originals',
              'vanta',
              'games',
              GAMES.filter(x => !x.slot).map((x, i) => tile(x, { lazy: i > 7 })),
              null,
              'originals',
            ),
            shelf(
              'Slots',
              'reels',
              'games.big6',
              GAMES.filter(x => x.slot).map(x => tile(x, { lazy: true })),
              null,
              'slots',
            ),
            shelf('Live tables', 'cam', 'rooms.lives', dealt, null, 'live'),
            nextUp(),
            picks.length > 0 &&
              shelf(
                'Popular this week',
                'flame',
                'games',
                picks.map(x => tile(x, { lazy: true })),
              ),
            deals(),
            vipBand(),
            shelf('Tables', 'table', 'rooms', t.map(table), null, 'tables'),
          ]
        : (tab === 'live' || q) && dealt.length > 0 && shelf('Live tables', 'cam', 'rooms.lives', dealt, true),
      tab === 'live' &&
        !q && [
          h(
            'div.points',
            [
              [
                'clock',
                'Rounds against the clock',
                'A new round every half a minute, or about every 20 seconds at the speed tables. The Blackjack Lounge waits for you.',
              ],
              ['shield', 'Sealed before you bet', 'Each result is locked in and its proof shown before betting opens.'],
              [
                'user',
                'Virtual dealers',
                'Elena, Marcus, Maya, Daniel and Nadia aren’t real people, and they only announce the result.',
              ],
            ].map(([i, a, b]) => h('div', icon(i), h('b', a), h('p', b))),
          ),
          shelf('Tables at your own pace', 'table', 'rooms', t.map(table)),
        ],
      !home &&
        tab !== 'tables' &&
        g.length > 0 &&
        h(
          'section.shelf',
          h(
            'div.shelf-h',
            h('h2', q ? 'Results' : CATS.find(c => c[0] === tab)?.[2] || 'Vanta Originals'),
            h('span.tag', `${g.length} ${g.length === 1 ? 'game' : 'games'}`),
          ),
          h(
            'div.bento',
            g.map(x => tile(x, { lazy: true })),
          ),
        ),
      !home && (tab === 'tables' || q) && t.length > 0 && shelf('Tables', 'table', 'rooms', t.map(table), true),
      !g.length &&
        !t.length &&
        !(dealt.length && (tab === 'live' || q)) &&
        h(
          'div.none',
          h('b', tab === 'favs' ? 'No favourites yet' : `Nothing matches “${input.value.trim()}”`),
          tab === 'favs' ? 'Tap the star under any game to keep it here.' : 'Try a game name, like Crash or Roulette.',
        ),
    );
    fill(
      pills,
      CATS.map(([k, i, n]) =>
        h(
          'button' + (k === tab ? '.on' : ''),
          {
            type: 'button',
            'aria-pressed': String(k === tab),
            onclick: () => {
              tab = k;
              input.value = '';
              paint();
            },
          },
          icon(i),
          n,
        ),
      ),
    );
    const on = pills.querySelector('.on');
    if (on) pills.scrollLeft = on.offsetLeft - (pills.clientWidth - on.offsetWidth) / 2;
  };
  if (store.online)
    store.popular().then(
      x => {
        if (x.list.length < 6 || !input.isConnected) return;
        picks = x.list.slice(0, 12).map(p => byId[p.game]);
        paint();
      },
      () => {},
    );
  input.addEventListener('input', paint);
  const [b, off] = bets(),
    [w, off2] = wins(),
    top = tab === 'lobby',
    banner = top && banners();
  $('#main').append(
    ...[
      top && h('h1.sr', 'Vanta Casino'),
      top && banner,
      top && unfinished(),
      top && w,
      h('div.finder', pills, h('div.search', icon('search'), input, h('kbd', 'Ctrl K'))),
      shelves,
      b,
    ].filter(Boolean),
  );
  paint();
  return () => {
    off();
    off2();
  };
}

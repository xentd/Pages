import { api } from './api.js';
import { live } from './live.js';
import { store } from './store.js';
import { $, h, fill, icon, money, usd, times, val, calm, seg } from './ui.js';
import { GAMES, LIVE, TABLES, CATS, byId } from './games/index.js';
import * as D from './dialogs.js';
import { rank, challenges } from './vip.js';
import { span } from './rewards.js';
import { account, social } from './social.js';
import { START } from './core/coins.js';

const pic = (n, o = {}) => h('img.pic', { src: `img/${n}.webp`, alt: '', decoding: 'async', ...o });
/** A game card: the game's own picture, with its name in live text. */
export const tile = (g, o = {}) =>
  h(
    'a.tile' + (o.big ? '.big' : ''),
    { href: '#/' + g.id, style: `--c:${g.glow}` },
    pic('k-' + g.id, { loading: o.lazy ? 'lazy' : 'eager' }),
    store.state.favs.includes(g.id)
      ? h('span.flag.fav', { title: 'Favourite' }, icon('starred'))
      : g.fresh && h('span.flag', 'New'),
    h('div.cap', h('b', g.name), h('small', o.big ? g.line : `${g.rtp} return`)),
    o.big ? h('span.btn.white', icon('play'), 'Play') : h('span.go-i', icon('play')),
  );
const table = t =>
  h(
    'a.room',
    { href: `#/${t.game}/${t.id}` },
    pic('t-' + t.look, { loading: 'lazy' }),
    h('div', h('b', t.name), h('span', `${usd(t.min)} to ${usd(t.max)}`), h('small', t.note)),
  );

/** A silent loop over a still picture. It loads when it's nearly in view, and not at all on a data saver or with reduced
    motion on. */
function moving(src, still) {
  if (calm() || navigator.connection?.saveData) return still;
  const v = h('video.pic.loop', { playsinline: true, loop: true, preload: 'none', 'aria-hidden': 'true' });
  v.muted = true;
  const eye = new IntersectionObserver(
    ([e]) => {
      if (!v.isConnected) return eye.disconnect();
      if (!e.isIntersecting) return v.pause();
      if (!v.src) v.src = src;
      v.play().then(
        () => v.classList.add('on'),
        () => {},
      );
    },
    { rootMargin: '80px' },
  );
  eye.observe(v);
  return [still, v];
}
/** A live table's card. */
export const liveRoom = t =>
  h(
    'a.room.liveroom',
    { href: `#/live/${t.id.slice(5)}` },
    moving(`vid/${t.dealer}/card.mp4`, pic('live-' + t.dealer, { loading: 'lazy' })),
    h('span.flag', 'Live rounds'),
    h('div', h('b', t.name), h('span', `${usd(t.min)} to ${usd(t.max)}`), h('small', 'Virtual dealer')),
  );

const WORDS = { 18: 'Eighteen', 20: 'Twenty', 21: 'Twenty-one', 22: 'Twenty-two' };
/** The front banner. It moves on by itself, and stops for good once someone picks a slide. */
function hero() {
  const surprise = () => {
      location.hash = '#/' + GAMES[(Math.random() * GAMES.length) | 0].id;
    },
    S = [
      [
        'hero-live',
        '#14161d',
        'h1',
        'Take a seat at a live table',
        'Roulette and baccarat against the clock, with a virtual dealer who calls every round.',
        [h('a.btn.white.tall', { href: '#/live/roulette' }, 'Join Elena’s table')],
      ],
      [
        'hero-wyrm',
        '#0b2219',
        'h2',
        'Wake the dragon',
        'Up to 117,649 ways, and free spins where the multiplier never comes down.',
        [h('a.btn.white.tall', { href: '#/wyrm' }, 'Play Wyrmhold')],
      ],
      [
        'hero-fox',
        '#24103a',
        'h2',
        'Ride out the storm',
        'Every square that wins twice starts to multiply, all the way up to 128×.',
        [h('a.btn.white.tall', { href: '#/fox' }, 'Play Fox Storm')],
      ],
      [
        'hero-rush',
        '#2c1409',
        'h2',
        'Hold the train',
        'Lock the strongboxes, collect the board and fill it for the Grand.',
        [h('a.btn.white.tall', { href: '#/rush' }, 'Play Iron Rush')],
      ],
      [
        'hero',
        '#a3122c',
        'h2',
        `${WORDS[GAMES.length] || GAMES.length} games. All ours.`,
        store.online
          ? 'Every result decided by the server, and every bet yours to check.'
          : `Start with ${usd(START)} in demo coins. No sign-up and no deposit.`,
        [
          store.ready
            ? h('a.btn.white.tall', { href: '#/blackjack' }, 'Play now')
            : h('button.btn.white.tall', { type: 'button', onclick: () => account('signup') }, 'Create account'),
          h('button.btn.glass.tall', { type: 'button', onclick: surprise }, 'Surprise me'),
        ],
      ],
      [
        'hero-heist',
        '#1d2230',
        'h2',
        'Get past the lasers',
        'Every gate in Heist pays more than the last. Get out before one catches you.',
        [h('a.btn.white.tall', { href: '#/heist' }, 'Play Heist')],
      ],
    ];
  let at = 0,
    timer = 0,
    held = false;
  const slides = S.map(([img, c, tag, title, text, acts], i) =>
      h(
        'div.slide',
        { style: `--c:${c}`, role: 'group', 'aria-label': `${i + 1} of ${S.length}` },
        i ? pic(img, { loading: 'lazy' }) : moving('vid/elena/hero.mp4', pic(img, { fetchpriority: 'high' })),
        h('div.hero-t', h(tag, title), h('p', text), h('div.row', acts)),
      ),
    ),
    dots = h(
      'div.dots',
      S.map((s, i) =>
        h('button', {
          type: 'button',
          'aria-label': `Show ${s[3]}`,
          onclick: () => {
            held = true;
            show(i);
          },
        }),
      ),
    );
  const show = i => {
      at = (i + S.length) % S.length;
      slides.forEach((s, k) => {
        s.classList.toggle('on', k === at);
        s.inert = k !== at;
      });
      [...dots.children].forEach((d, k) => {
        d.classList.toggle('on', k === at);
        d.setAttribute('aria-current', k === at);
      });
    },
    el = h('section.hero', { 'aria-label': 'Featured' }, slides, dots);
  show(0);
  timer = setInterval(() => {
    if (!held && !calm() && !document.hidden && !el.matches(':hover,:focus-within')) show(at + 1);
  }, 7000);
  let x0 = null;
  el.addEventListener(
    'touchstart',
    e => {
      x0 = e.touches[0].clientX;
    },
    { passive: true },
  );
  el.addEventListener(
    'touchend',
    e => {
      const d = e.changedTouches[0].clientX - (x0 ?? 0);
      if (x0 != null && Math.abs(d) > 45) {
        held = true;
        show(at + (d < 0 ? 1 : -1));
      }
      x0 = null;
    },
    { passive: true },
  );
  return [el, () => clearInterval(timer)];
}

export function shelf(title, ic, kind, items, grid) {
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
    h('div.shelf-h', h('h2', title), typeof grid === 'string' && h('span.tag', grid), arrows),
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
  const side = () =>
    h(
      'div.duos',
      social.on
        ? promo(
            'p-cup',
            'Weekly race',
            'Real players, one leaderboard, a fresh start every Monday.',
            'See the race',
            '#/race',
          )
        : promo(
            'p-target',
            'Challenges',
            left ? `${left} goals this week, up to $6,000 each` : 'All done. New ones arrive on Monday',
            'See goals',
            '#/rewards',
          ),
      promo(
        'p-gift',
        'Daily drop',
        !store.ready
          ? 'Free funds every day, and more as you rank up'
          : store.dailyIn()
            ? `Next one in ${span(store.dailyIn())}`
            : `${usd(rank().daily)} is ready to claim`,
        !store.ready ? 'Sign in' : store.dailyIn() ? 'Open wallet' : 'Claim',
        () => (store.ready ? D.wallet() : account()),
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
  const paint = () => {
    const q = input.value.trim().toLowerCase(),
      has = x => x.name.toLowerCase().includes(q),
      g = GAMES.filter(
        x =>
          has(x) &&
          !(x.slot && !q && tab === 'lobby') && // slots have their own shelf there
          (tab === 'lobby' ||
            tab === 'originals' ||
            q ||
            (tab === 'new' ? x.fresh : tab === 'favs' ? store.state.favs.includes(x.id) : x.cat === tab)),
      ),
      t = TABLES.filter(has),
      l = LIVE.filter(has),
      home = tab === 'lobby' && !q,
      recent = [...new Set(store.state.rounds.map(r => r.g))].slice(0, 10).map(id => byId[id]);
    fill(
      shelves,
      home &&
        recent.length > 2 &&
        shelf(
          'Jump back in',
          'clock',
          'games',
          recent.map(x => tile(x)),
        ),
      home
        ? [
            shelf(
              'Slots',
              'reels',
              'games.big6',
              GAMES.filter(x => x.slot).map(x => tile(x)),
            ),
            shelf('Live tables', 'cam', 'rooms.lives', l.map(liveRoom)),
          ]
        : (tab === 'live' || q) && l.length > 0 && shelf('Live tables', 'cam', 'rooms.lives', l.map(liveRoom), true),
      tab !== 'tables' &&
        g.length > 0 &&
        h(
          'section.shelf',
          h(
            'div.shelf-h',
            h('h2', home ? 'Vanta Originals' : q ? 'Results' : CATS.find(c => c[0] === tab)?.[2] || 'Games'),
            h('span.tag', `${g.length} ${g.length === 1 ? 'game' : 'games'}`),
          ),
          h(
            'div.bento' + (home ? '.full' : ''),
            g.map((x, i) => tile(x, { big: home && !i, lazy: i > 6 })),
          ),
        ),
      home &&
        h(
          'section.shelf',
          h(
            'div.strip',
            promo(
              'p-deck',
              'Rank up, get more',
              'Bronze to Onyx. Every rank raises your daily drop and your rakeback.',
              'See ranks',
              '#/rewards',
            ),
            promo(
              'p-shield',
              'Check any result',
              'Every bet is provably fair, and you can verify it yourself.',
              'How it works',
              () => D.fairness(),
            ),
          ),
        ),
      (home || tab === 'tables' || q) && t.length > 0 && shelf('Tables', 'table', 'rooms', t.map(table), !home),
      !g.length &&
        !t.length &&
        !(l.length && (tab === 'live' || q)) &&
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
  input.addEventListener('input', paint);
  const [b, off] = bets(),
    [w, off2] = wins(),
    top = tab === 'lobby',
    [banner, off3] = top ? hero() : [];
  $('#main').append(
    ...[
      top && h('div.top-row', banner, side()),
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
    off3?.();
  };
}

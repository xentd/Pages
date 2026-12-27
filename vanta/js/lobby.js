import { store } from './store.js';
import { $, h, fill, icon, money, usd, times, val, calm } from './ui.js';
import { GAMES, TABLES, CATS, byId } from './games/index.js';
import * as D from './dialogs.js';
import { rank, challenges } from './vip.js';
import { span } from './rewards.js';
import { social } from './social.js';
import { START } from './coins.js';

const pic = (n, o = {}) => h('img.pic', { src: `img/${n}.webp`, alt: '', decoding: 'async', ...o });
/** A game card: the game's own picture, with its name in live text. */
export const tile = (g, o = {}) =>
  h(
    'a.tile' + (o.big ? '.big' : ''),
    { href: '#/' + g.id, 'aria-label': `Play ${g.name}`, style: `--c:${g.glow}` },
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

/** The front banner. It moves on by itself, and stops for good once someone picks a slide. */
function hero() {
  const surprise = () => {
      location.hash = '#/' + GAMES[(Math.random() * GAMES.length) | 0].id;
    },
    S = [
      [
        'hero',
        '#a3122c',
        'h1',
        'Fifteen games. All ours.',
        `Start with ${usd(START)} in demo coins. No sign-up and no deposit.`,
        [
          h('a.btn.white.tall', { href: '#/blackjack' }, 'Play now'),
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
      [
        'p-deck',
        '#1d2230',
        'h2',
        'Eight ranks up to Onyx',
        'Each one brings a bigger daily drop and more back on every bet.',
        [h('a.btn.white.tall', { href: '#/rewards' }, 'See the ranks')],
      ],
    ];
  let at = 0,
    timer = 0,
    held = false;
  const slides = S.map(([img, c, tag, title, text, acts], i) =>
      h(
        'div.slide',
        { style: `--c:${c}`, role: 'group', 'aria-label': `${i + 1} of ${S.length}` },
        pic(img, i ? { loading: 'lazy' } : { fetchpriority: 'high' }),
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

/** The player's own bets. There is no invented activity on this site. */
export function bets(gameId) {
  let view = 'latest',
    rows = 10;
  const body = h('div');
  const paint = () => {
    let l = store.state.rounds.filter(r => !gameId || r.g === gameId);
    if (view === 'wins') l = l.filter(r => r.p > r.b).sort((a, b) => b.p - b.b - (a.p - a.b));
    if (view === 'mult') l = l.filter(r => r.p > r.b).sort((a, b) => b.p / b.b - a.p / a.b);
    l = l.slice(0, rows);
    fill(
      body,
      l.length
        ? h(
            'table.tbl',
            h(
              'thead',
              h(
                'tr',
                h('th', 'Game'),
                h('th.opt', 'Time'),
                h('th.n', 'Bet'),
                h('th.n.opt', 'Multiplier'),
                h('th.n', 'Payout'),
              ),
            ),
            h(
              'tbody',
              l.map(r =>
                h(
                  'tr',
                  { onclick: () => D.betInfo(r) },
                  h(
                    'td',
                    h(
                      'button',
                      { type: 'button', 'aria-label': `${byId[r.g].name} bet details` },
                      h('img.thumb', { src: `img/n-${r.g}.webp`, alt: '' }),
                      byId[r.g].name,
                    ),
                  ),
                  h('td.opt.mute', new Date(r.t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })),
                  h('td.n', val(r.b, r.k)),
                  h('td.n.opt', times(r.p / r.b)),
                  h('td.n' + (r.p > r.b ? '.up' : '.mute'), val(r.p, r.k)),
                ),
              ),
            ),
          )
        : h('div.none', h('b', view === 'latest' ? 'No bets yet' : 'No wins yet'), 'Only your own bets show up here.'),
    );
  };
  const tabs = [
      ['latest', 'My bets'],
      ['wins', 'Biggest wins'],
      ['mult', 'Top multipliers'],
    ],
    bar = h(
      'div.pills',
      tabs.map(([k, t]) =>
        h(
          'button' + (k === view ? '.on' : ''),
          {
            type: 'button',
            onclick: e => {
              view = k;
              [...bar.children].forEach(b => b.classList.toggle('on', b === e.currentTarget));
              paint();
            },
          },
          t,
        ),
      ),
    ),
    sel = h(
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
  const off = store.on(k => {
    if (k === 'round' || k === 'set') paint();
  });
  return [h('section.bets', { id: 'bets' }, h('div.bets-h', bar, sel), body), off];
}

/** The player's own latest wins, as a strip. */
function wins() {
  const box = h('section.wins', { 'aria-label': 'Your latest wins' }),
    paint = () => {
      const l = store.state.rounds.filter(r => r.p > r.b).slice(0, 14);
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
  return [
    box,
    store.on(k => {
      if (k === 'round') paint();
    }),
  ];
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
        store.dailyIn() ? `Next one in ${span(store.dailyIn())}` : `${usd(rank().daily)} in demo coins is ready`,
        store.dailyIn() ? 'Open wallet' : 'Claim',
        () => D.wallet(),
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
          (tab === 'lobby' ||
            tab === 'originals' ||
            q ||
            (tab === 'new' ? x.fresh : tab === 'favs' ? store.state.favs.includes(x.id) : x.cat === tab)),
      ),
      t = TABLES.filter(has),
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
            onclick: e => {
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

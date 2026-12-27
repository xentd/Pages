import { store, session } from './store.js';
import { $, h, fill, icon, coin, money, amt, usd, toast, calm } from './ui.js';
import { coinById, inCoin } from './coins.js';
import { social, account, chat, racePage } from './social.js';
import { labPage } from './lab.js';
import { GAMES, byId } from './games/index.js';
import { lobby } from './lobby.js';
import { gamePage } from './game.js';
import * as D from './dialogs.js';
import { rank, ready, onReward, taskText } from './vip.js';
import { rewardsPage, rankUp, span } from './rewards.js';

const app = $('#app'),
  rail = $('#rail'),
  shade = $('#shade'),
  narrow = matchMedia('(max-width:980px)');
let leave = null,
  engine = null,
  ticket = 0;
/** The 3D engine is only fetched when a game needs it, or once the lobby is idle. */
const load3d = () =>
  (engine ||= Promise.all([import('./3d/index.js'), document.fonts?.load('900 40px Archivo')])
    .then(([m]) => m)
    .catch(e => {
      engine = null;
      throw e;
    }));
(window.requestIdleCallback || (f => setTimeout(f, 1500)))(() => load3d().catch(() => {}));
const go = hash => {
  drawer(false);
  if (location.hash === hash) route();
  else location.hash = hash;
};
function drawer(on) {
  if (!narrow.matches && on) return;
  rail.classList.toggle('open', on);
  shade.hidden = !on;
  if (on) $('button', rail).focus();
}
shade.addEventListener('click', () => drawer(false));
addEventListener('keydown', e => {
  if (e.key === 'Escape') drawer(false);
  if (
    !$('dialog[open]') &&
    ((e.key === 'k' && (e.ctrlKey || e.metaKey)) || (e.key === '/' && !/INPUT|SELECT/.test(e.target.tagName)))
  ) {
    e.preventDefault();
    search();
  }
});
const menu = () => {
  if (narrow.matches) return drawer(!rail.classList.contains('open'));
  store.set('slim', !store.state.set.slim);
  app.classList.toggle('slim', store.state.set.slim);
};
app.classList.toggle('slim', store.state.set.slim);
const search = () => {
  drawer(false);
  D.search();
};
const act = fn => () => {
  drawer(false);
  fn();
};

// ---- sidebar ----
const item = (ic, text, fn, id, tag) =>
  h(
    'button',
    { type: 'button', 'data-id': id, title: text, onclick: fn },
    typeof ic === 'string' ? icon(ic) : ic,
    h('span', text),
    tag && h('em', tag),
  );
const duo = [
  h('button', { type: 'button', onclick: () => go('#/') }, 'Casino'),
  h('button', { type: 'button', onclick: () => go('#/tables') }, 'Tables'),
];
const card = h('a.rankcard', { href: '#/rewards', onclick: () => drawer(false) });
rail.append(
  h(
    'div.rail-top',
    h('button.ib', { type: 'button', 'aria-label': 'Menu', onclick: menu }, icon('menu')),
    h('div.duo', duo),
  ),
  card,
  h(
    'nav.nav',
    { 'aria-label': 'Main' },
    item('home', 'Lobby', () => go('#/'), 'home'),
    item('search', 'Search', search),
    item('gift', 'Rewards', () => go('#/rewards'), 'rewards', '1'),
    social.on && [item('trophy', 'Weekly race', () => go('#/race'), 'race'), item('chat', 'Chat', act(chat))],
  ),
  h(
    'nav.nav',
    { 'aria-label': 'Games' },
    h('h4', 'Games'),
    GAMES.map(g =>
      item(
        h('img.thumb', { src: `img/n-${g.id}.webp`, alt: '', loading: 'lazy' }),
        g.name,
        () => go('#/' + g.id),
        g.id,
      ),
    ),
    item('table', 'Tables', () => go('#/tables'), 'tables'),
  ),
  h(
    'nav.nav',
    { 'aria-label': 'More' },
    h('h4', 'More'),
    item(
      'shield',
      'Provably fair',
      act(() => D.fairness()),
    ),
    item(
      'chart',
      'Session stats',
      act(() => D.stats()),
    ),
    item('flask', 'Test lab', () => go('#/lab'), 'lab'),
    item(
      'gear',
      'Settings',
      act(() => D.settings()),
    ),
  ),
);

// ---- top bar ----
const amount = h('b'),
  under = h('small'),
  face = h('span.pi'),
  badge = h('img.medal', { alt: '' }),
  tierName = h('span'),
  userBtn = h('button.ib.user', { type: 'button', 'aria-label': 'Account', onclick: account }, icon('user'));
const pocket = h(
  'button.pocket',
  { type: 'button', 'aria-label': 'Open demo wallet', onclick: () => D.wallet() },
  face,
  h('span', amount, under),
  icon('chevron'),
);
$('#top').append(
  h(
    'div',
    h(
      'a.logo',
      { href: '#/', 'aria-label': 'Vanta lobby' },
      h('i.back', icon('left')),
      h('img.word', { src: 'img/wordmark.svg', alt: '' }),
      h('img.v', { src: 'img/v.svg', alt: '' }),
    ),
    h('div.purse', pocket, h('button.btn', { type: 'button', onclick: () => D.wallet() }, 'Wallet')),
    h(
      'div.ends',
      social.on && userBtn,
      h('a.me', { href: '#/rewards', 'aria-label': 'Your rank and rewards' }, tierName, badge),
    ),
  ),
);
let shown = 0,
  raf = 0,
  was = '';
/** The balance in the coin being played, always labelled as demo. In a race it shows race credits instead. */
function purse() {
  cancelAnimationFrame(raf);
  const r = social.racing && social.me,
    id = store.state.coin,
    key = r ? 'race' : id,
    to = r ? social.me.race.balance : store.state.balance,
    put = v => {
      amount.textContent = r ? money(v) : store.state.set.unit === 'coin' ? inCoin(v, id) : usd(v);
    };
  if (key !== was) {
    was = key;
    shown = to;
    fill(face, r ? icon('trophy') : coin(id));
  }
  under.textContent = r ? 'Race credits' : `Demo ${coinById[id].sym}`;
  const from = shown,
    t0 = performance.now(),
    f = () => {
      const t = calm() ? 1 : Math.min(1, (performance.now() - t0) / 380);
      shown = t < 1 ? Math.round(from + (to - from) * (1 - (1 - t) ** 3)) : to;
      put(shown);
      if (t < 1) raf = requestAnimationFrame(f);
    };
  f();
}
function me() {
  const r = rank(),
    n = ready(),
    em = $('[data-id=rewards] em');
  tierName.textContent = r.name;
  badge.src = `img/rank-${r.id}.webp`;
  em.textContent = n || span(store.dailyIn());
  em.classList.toggle('quiet', !n);
  $('[data-dock=rewards]')?.classList.toggle('dot', n > 0);
  userBtn.classList.toggle('signed', !!social.me);
  fill(
    card,
    h('img.medal', { src: badge.src, alt: '' }),
    h(
      'div',
      h('span', h('b', r.name), r.next ? Math.floor(r.part * 100) + '%' : 'Max'),
      h('div.bar', h('i', { style: `width:${Math.max(2, r.part * 100)}%` })),
      h('small', r.next ? `${usd(Math.ceil(r.left))} to ${r.next.name}` : 'Top rank'),
    ),
  );
}
social.listen(() => {
  purse();
  me();
});
onReward((what, x) =>
  what === 'rank' ? setTimeout(() => rankUp(x), 900) : toast(`Challenge done: ${taskText(x)}. Claim it in Rewards`),
);
setInterval(me, 6e4);

$('#dock').append(
  ...[
    ['menu', 'Menu', () => drawer(true)],
    ['search', 'Search', search],
    ['home', 'Lobby', () => go('#/'), 'casino'],
    ['gift', 'Rewards', () => go('#/rewards'), 'rewards'],
    social.on ? ['chat', 'Chat', chat] : ['chart', 'Stats', () => D.stats()],
  ].map(([i, t, f, id]) => h('button', { type: 'button', 'data-dock': id, onclick: f }, icon(i), t)),
);
store.on(() => {
  purse();
  me();
});
purse();
me();
$('#foot').append(
  h(
    'div',
    h(
      'div',
      h('b', h('i', '18+'), 'Play for fun'),
      h(
        'p',
        'Vanta uses demo coins only. They have no cash value, and nothing here can be deposited, bought or won. If gambling is causing you harm, ',
        h('a', { href: 'https://www.gamcare.org.uk/', rel: 'noopener' }, 'GamCare'),
        ' offers free, confidential support in the UK.',
      ),
    ),
    h('p', 'Fifteen original games, all provably fair.', h('br')),
    h('img', { src: 'img/wordmark.svg', alt: 'Vanta' }),
  ),
);
let hour = 1;
setInterval(() => {
  if (session.rounds && Date.now() - session.since > hour * 36e5) {
    toast(`You’ve been playing for ${hour} hour${hour > 1 ? 's' : ''}. Good time for a break?`);
    hour++;
  }
}, 3e4);

async function route() {
  const mine = ++ticket;
  leave?.();
  leave = null;
  $('dialog[open]')?.close();
  $('#main').replaceChildren();
  scrollTo(0, 0);
  drawer(false);
  const [path, sub] = location.hash.replace(/^#\/?/, '').split('/'),
    g = byId[path],
    tab = ['originals', 'tables', 'quick', 'cards', 'wheels', 'new', 'favs'].includes(path) ? path : 'lobby',
    pages = { rewards: rewardsPage, lab: () => labPage(load3d), ...(social.on && { race: racePage }) },
    page = Object.hasOwn(pages, path) ? path : null;
  const prizes = page === 'rewards';
  if (!g) leave = page ? pages[page]() : lobby(tab);
  document.title =
    (g ? g.name + ' | ' : page ? { rewards: 'Rewards', lab: 'Test lab', race: 'Weekly race' }[page] + ' | ' : '') +
    'Vanta Casino';
  document.body.classList.toggle('ingame', !!g);
  const on = g ? (sub ? 'tables' : g.id) : page ? page : tab === 'lobby' ? 'home' : tab;
  rail.querySelectorAll('[data-id]').forEach(b => {
    b.classList.toggle('on', b.dataset.id === on);
    b.dataset.id === on ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current');
  });
  duo.forEach((b, i) => b.classList.toggle('on', (on === 'tables') === !!i));
  $('[data-dock=casino]').classList.toggle('on', !g && !page);
  $('[data-dock=rewards]').classList.toggle('on', prizes);
  if (!g) return;
  const wait = h('div.loading', h('img', { src: 'img/v.svg', alt: '' }), h('p', g.name));
  $('#main').append(wait);
  try {
    const V = await load3d();
    if (mine !== ticket) return;
    wait.remove();
    leave = gamePage(g, sub, V);
  } catch (e) {
    if (mine === ticket)
      fill(
        wait,
        h('p', 'The game didn’t load. Check your connection.'),
        h('button.btn.red', { type: 'button', onclick: route }, 'Try again'),
      );
    console.error(e);
  }
}
addEventListener('hashchange', route);
route();

// ---- installable, and playable offline once it has loaded ----
if ('serviceWorker' in navigator && location.protocol === 'https:')
  addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));

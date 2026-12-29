/* The shell: menu, top bar, routes. */
import { store } from './store.js';
import { $, h, fill, icon, coin, money, usd, toast, calm } from './ui.js';
import { coinById, inCoin } from './core/coins.js';
import { live } from './live.js';
import { social, account, chat, racePage } from './social.js';
import { paymentMoved } from './wallet.js';
import { GAMES, byId, liveById, tableById, tablePic } from './games/index.js';
import { lobby } from './lobby.js';
import { gamePage } from './game.js';
import * as D from './dialogs.js';
import { rank, ready, onReward, taskText } from './vip.js';
import { bell, refresh as notices } from './notices.js';
import { HOME } from './config.js';
import { rewardsPage, rankUp, span } from './rewards.js';

const app = $('#app');
const rail = $('#rail');
const shade = $('#shade');
const narrow = matchMedia('(max-width:980px)');
let leave = null;
let engine = null;
let ticket = 0;

/** The 3D engine is only fetched when a game needs it, or once the lobby is idle. */
const load3d = () =>
  (engine ||= Promise.all([import('./3d/index.js'), document.fonts?.load('900 40px Archivo')])
    .then(([m]) => m)
    .catch(e => {
      engine = null;
      throw e;
    }));
/** Pages few people open are fetched when they're opened. */
const lazy =
  (file, name) =>
  (...a) => {
    let off = null;
    let gone = false;
    import(file).then(
      m => (gone ? null : (off = m[name](...a))),
      () => toast('That page didn’t load. Check your connection'),
    );
    return () => {
      gone = true;
      off?.();
    };
  };
const PAGES = {
  rewards: ['VIP and rewards', rewardsPage],
  account: ['Your account', lazy('./account.js', 'accountPage')],
  football: ['Football', lazy('./football.js', 'footballPage')],
  lab: ['Test lab', () => lazy('./lab.js', 'labPage')(load3d)],
  ...(store.online && { race: ['Weekly race', racePage], console: ['Console', lazy('./admin.js', 'adminPage')] }),
};
const TABS = ['originals', 'live', 'slots', 'tables', 'quick', 'cards', 'wheels', 'new', 'favs'];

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
const search = () => {
  drawer(false);
  D.search();
};
shade.addEventListener('click', () => drawer(false));
addEventListener('keydown', e => {
  if (e.key === 'Escape') drawer(false);
  const quick =
    (e.key === 'k' && (e.ctrlKey || e.metaKey)) || (e.key === '/' && !/INPUT|SELECT|TEXTAREA/.test(e.target.tagName));
  if (quick && !$('dialog[open]')) {
    e.preventDefault();
    search();
  }
});
const menu = () => {
  if (narrow.matches) return drawer(!rail.classList.contains('open'));
  store.set('slim', !store.state.set.slim);
  app.classList.toggle('slim', store.state.set.slim);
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
const link = (ic, text, to, tag) => item(ic, text, () => go('#/' + to), to || 'home', tag);
const duo = [
  h('button', { type: 'button', onclick: () => go('#/') }, 'Casino'),
  h('button', { type: 'button', onclick: () => go('#/live') }, 'Live'),
  h('button', { type: 'button', onclick: () => go('#/football') }, 'Sports'),
];
const card = h('a.rankcard', { href: '#/rewards', onclick: () => drawer(false) });
const desk = link('shield', 'Console', 'console');
const game = g =>
  item(
    g.slot ? h('img.thumb', { src: `img/n-${g.id}.webp`, alt: '', loading: 'lazy' }) : g.id,
    g.name,
    () => go('#/' + g.id),
    g.id,
  );
rail.append(
  h(
    'div.rail-top',
    h('button.ib', { type: 'button', 'aria-label': 'Menu', onclick: menu }, icon('menu')),
    h('div.duo', duo),
  ),
  card,
  store.online ? '' : h('p.demo-note', icon('flask'), 'Demo. Saved on this device only'),
  h(
    'nav.nav',
    { 'aria-label': 'Main' },
    link('home', 'Lobby', ''),
    link('cam', 'Live tables', 'live'),
    link('football', 'Football', 'football'),
    item('search', 'Search', search),
    link('crown', 'VIP and rewards', 'rewards', '1'),
    link('user', 'Your account', 'account'),
    store.online && [link('trophy', 'Weekly race', 'race'), item('chat', 'Chat', act(chat)), desk],
  ),
  h('nav.nav', { 'aria-label': 'Slots' }, h('h4', 'Slots'), GAMES.filter(g => g.slot).map(game)),
  h(
    'nav.nav',
    { 'aria-label': 'Vanta Originals' },
    h('h4', 'Vanta Originals'),
    GAMES.filter(g => !g.slot).map(game),
    link('table', 'All tables', 'tables'),
    link('starred', 'Favourites', 'favs'),
  ),
  h(
    'nav.nav',
    { 'aria-label': 'More' },
    h('h4', 'More'),
    item('pause', 'Safer play', () => (store.ready ? go('#/account/safer') : act(account)()), 'safer'),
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
    link('flask', 'Test lab', 'lab'),
    item(
      'gear',
      'Settings',
      act(() => D.settings()),
    ),
  ),
);

// ---- top bar ----
const amount = h('b');
const under = h('small');
const face = h('span.pi');
const badge = h('img.medal', { alt: '' });
const who = h('span');
const pocket = h(
  'button.pocket',
  { type: 'button', title: 'Open your wallet', onclick: () => D.wallet() },
  face,
  h('span', amount, under),
  icon('chevron'),
);
const money2 = h(
  'div.purse',
  pocket,
  h('button.btn.red', { type: 'button', onclick: () => D.wallet('deposit') }, 'Deposit'),
);
const enter = h(
  'div.purse.enter',
  h('button.btn', { type: 'button', onclick: () => account('login') }, 'Sign in'),
  h('button.btn.red', { type: 'button', onclick: () => account('signup') }, 'Join'),
);
const mine = h('a.me', { href: '#/account', title: 'Your account' }, who, badge);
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
    money2,
    enter,
    h('div.ends', bell, mine),
  ),
);

let shown = 0;
let raf = 0;
let was = '';
/** The balance in the coin being played, counting up or down to its new value. In a race it shows race credits. */
function purse() {
  cancelAnimationFrame(raf);
  const race = social.racing;
  const id = store.state.coin;
  const key = race ? 'race' : id;
  const to = race ? (store.race() ?? 10000) : store.state.balance;
  if (key !== was) {
    was = key;
    shown = to;
    fill(face, race ? icon('trophy') : coin(id));
  }
  under.textContent = race ? 'Race credits' : `${store.online ? 'Test' : 'Demo'} ${coinById[id].sym}`;
  const from = shown;
  const t0 = performance.now();
  const f = () => {
    const t = calm() ? 1 : Math.min(1, (performance.now() - t0) / 380);
    shown = t < 1 ? Math.round(from + (to - from) * (1 - (1 - t) ** 3)) : to;
    amount.textContent = race ? money(shown) : store.state.set.unit === 'coin' ? inCoin(shown, id) : usd(shown);
    if (t < 1) raf = requestAnimationFrame(f);
  };
  f();
}
function me() {
  const r = rank();
  const n = ready();
  const em = $('[data-id=rewards] em');
  const on = store.ready;
  money2.hidden = mine.hidden = !on;
  enter.hidden = on;
  who.textContent = store.me?.name || r.name;
  badge.src = `img/rank-${r.id}.webp`;
  em.textContent = n || span(store.dailyIn());
  em.hidden = !on;
  em.classList.toggle('quiet', !n);
  desk.hidden = !['admin', 'owner'].includes(store.me?.role);
  $('[data-dock=rewards]')?.classList.toggle('dot', n > 0);
  fill(
    card,
    h('img.medal', { src: badge.src, alt: '' }),
    on
      ? h(
          'div',
          h('span', h('b', r.name), r.next ? Math.floor(r.part * 100) + '%' : 'Max'),
          h('div.bar', h('i', { style: `width:${Math.max(2, r.part * 100)}%` })),
          h('small', r.next ? `${usd(Math.ceil(r.left))} to ${r.next.name}` : 'Top rank'),
        )
      : h('div', h('b', 'Eight VIP ranks'), h('small', 'See what you get')),
  );
}
onReward((what, x) =>
  what === 'rank' ? setTimeout(() => rankUp(x), 900) : toast(`Challenge done: ${taskText(x)}. Claim it in Rewards`),
);
setInterval(me, 6e4);

const dock = (id, ic, text, fn) => h('button', { type: 'button', 'data-dock': id, onclick: fn }, icon(ic), text);
$('#dock').append(
  dock('menu', 'menu', 'Menu', () => drawer(true)),
  store.online ? dock('chat', 'chat', 'Chat', chat) : dock('search', 'search', 'Search', search),
  dock('casino', 'home', 'Lobby', () => go('#/')),
  dock('rewards', 'crown', 'VIP', () => go('#/rewards')),
  dock('account', 'user', 'Account', () => (store.ready ? go('#/account') : account())),
);

const help = h('a', { href: 'https://www.gamcare.org.uk/', rel: 'noopener' }, 'GamCare');
const links = (title, list) =>
  h(
    'nav',
    { 'aria-label': title },
    h('b', title),
    list.map(([t, to]) =>
      typeof to === 'string' ? h('a', { href: to }, t) : h('button', { type: 'button', onclick: to }, t),
    ),
  );
$('#foot').append(
  h(
    'div.maps',
    h(
      'div',
      h('img', { src: 'img/wordmark.svg', alt: 'Vanta' }),
      h('p', `${GAMES.length} original games, each one yours to verify.`),
    ),
    links('Casino', [
      ['Slots', '#/slots'],
      ['Live tables', '#/live'],
      ['Football', '#/football'],
      ['Quick games', '#/quick'],
      ['Tables', '#/tables'],
    ]),
    links('Your account', [
      ['Wallet', () => (store.ready ? D.wallet() : account())],
      ['VIP and rewards', '#/rewards'],
      ['Transactions', '#/account/transactions'],
      ['Bet history', '#/account/bets'],
    ]),
    links('Play safely', [
      ['Limits and breaks', '#/account/safer'],
      ['Provably fair', () => D.fairness()],
      ['Test lab', '#/lab'],
    ]),
  ),
  h(
    'div.legal',
    h('i', '18+'),
    h(
      'p',
      h('b', 'Vanta has no gambling licence. '),
      'It runs on test money, which has no cash value and can’t be bought, paid in for real or cashed out. Real-money deposits, bets and withdrawals are switched off. If gambling is causing you harm, ',
      help,
      ' offers free, confidential support in the UK.',
    ),
  ),
);

// ---- routes ----
let from = null; // the picture that was tapped, so it can grow into the game
document.addEventListener(
  'click',
  e => {
    from = e.target.closest?.('a.tile, a.room')?.querySelector('.pic') || null;
  },
  true,
);
/** Changes the page. Where the browser can, the tapped picture grows into the game's loading screen. */
function swap(draw, g) {
  if (!document.startViewTransition || calm() || document.hidden) return draw();
  if (g && from?.isConnected) from.style.viewTransitionName = 'game';
  const t = document.startViewTransition(draw);
  for (const p of [t.ready, t.finished]) p.catch(() => {}); // skipped when the window changes size
}
function route() {
  const mineNow = ++ticket;
  const [path, sub] = location.hash.replace(/^#\/?/, '').split('/');
  const liveTable = path === 'live' && sub ? liveById['live-' + sub] : null;
  const g = liveTable ? byId[liveTable.game] : Object.hasOwn(PAGES, path) ? null : byId[path];
  const page = !g && Object.hasOwn(PAGES, path) ? path : null;
  const tab = TABS.includes(path) ? path : 'lobby';
  leave?.();
  leave = null;
  $('dialog[open]')?.close();
  drawer(false);
  swap(() => {
    if (mineNow !== ticket) return;
    $('#main').replaceChildren();
    scrollTo(0, 0);
    if (g) loadGame(g, sub, mineNow, liveTable);
    else leave = page ? PAGES[page][1](sub) : lobby(tab);
  }, g);
  from = null;
  document.title =
    (g ? `${liveTable?.name || tableById[sub]?.name || g.name} | ` : page ? `${PAGES[page][0]} | ` : '') +
    'Vanta Casino';
  document.body.classList.toggle('ingame', !!g);
  const on = liveTable
    ? 'live'
    : g
      ? sub
        ? 'tables'
        : g.id
      : page
        ? sub === 'safer'
          ? 'safer'
          : page
        : tab === 'lobby'
          ? 'home'
          : tab;
  rail.querySelectorAll('[data-id]').forEach(b => {
    b.classList.toggle('on', b.dataset.id === on);
    if (b.dataset.id === on) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  });
  duo.forEach((b, i) => b.classList.toggle('on', i === (on === 'live' ? 1 : on === 'football' ? 2 : 0)));
  $('[data-dock=casino]').classList.toggle('on', !g && !page);
  $('[data-dock=rewards]').classList.toggle('on', page === 'rewards');
  $('[data-dock=account]')?.classList.toggle('on', page === 'account');
}
async function loadGame(g, sub, mineNow, liveTable) {
  const name = liveTable?.name || tableById[sub]?.name || g.name;
  const look = liveTable
    ? 'live-' + liveTable.dealer
    : tableById[sub]?.game === g.id
      ? tablePic(tableById[sub])
      : 'k-' + g.id;
  const wait = h(
    'div.loading.art',
    { style: `--c:${g.cover}` },
    h('img.pic', { src: `img/${look}.webp`, alt: '' }),
    h('p', name),
    h('i.load'),
  );
  $('#main').append(wait);
  try {
    const [V, live2] = await Promise.all([load3d(), liveTable && import('./table.js')]);
    if (mineNow !== ticket) return;
    if (!liveTable && !V.ready())
      return fill(
        wait,
        h('img.pic', { src: `img/${look}.webp`, alt: '' }),
        h(
          'div.no3d',
          h('b', `${name} needs 3D graphics`),
          h(
            'p',
            'They’re switched off on this device. Turn on hardware acceleration in your browser’s settings, then reload.',
          ),
          h('p', 'Live tables work without it.'),
          h('div.row', h('a.btn.white', { href: '#/live' }, 'Live tables'), h('a.btn.glass', { href: '#/' }, 'Lobby')),
        ),
      );
    wait.remove();
    leave = liveTable ? live2.tablePage(liveTable.id, V) : gamePage(g, sub, V);
  } catch (e) {
    console.error(e);
    if (mineNow === ticket)
      fill(
        wait,
        h('p', 'The game didn’t load. Check your connection.'),
        h('button.btn.white', { type: 'button', onclick: route }, 'Try again'),
      );
  }
}

// ---- start ----
// Once there's a hosted Vanta, this copy is only its front door
if (!store.online && HOME && !new URLSearchParams(location.search).has('demo')) {
  location.replace(HOME + location.hash);
  await new Promise(() => {});
}
app.classList.toggle('slim', store.state.set.slim);
store.on(() => {
  purse();
  me();
});
live.on('payment', paymentMoved);
live.on('wallet', w => store.wallet(w));
addEventListener('vanta:wallet', e => store.wallet(e.detail)); // the same, from the demo on this device
addEventListener('vanta:payment', e => paymentMoved(e.detail)); // the same, from the cashier on this device
addEventListener('vanta:me', route);
try {
  await store.load();
} catch (e) {
  toast(e.message);
}
purse();
me();
notices();
live.start();
addEventListener('hashchange', route);
route();
(window.requestIdleCallback || (f => setTimeout(f, 1500)))(() => load3d().catch(() => {}));

// ---- installable, and playable offline once it has loaded ----
if ('serviceWorker' in navigator && location.protocol === 'https:')
  navigator.serviceWorker.register('sw.js').catch(() => {});

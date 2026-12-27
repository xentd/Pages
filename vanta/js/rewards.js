import { store } from './store.js';
import { $, h, fill, usd, times, toast, dialog } from './ui.js';
import { sfx } from './sound.js';
import { byId } from './games/index.js';
import * as V from './vip.js';

export const span = ms => {
  const m = Math.max(0, Math.ceil(ms / 6e4)),
    d = Math.floor(m / 1440),
    hr = Math.floor((m % 1440) / 60);
  return d ? `${d}d ${hr}h` : hr ? `${hr}h ${m % 60}m` : `${m}m`;
};
const paid = n => {
  if (!n) return;
  sfx('big');
  toast(`${usd(n)} in demo coins added`);
};
export const claimDaily = () => paid(store.claimDaily(V.rank().daily));
const card = (r, o = {}) => h('img.pic', { src: `img/m-${r.id}.webp`, alt: '', decoding: 'async', ...o });

export function taskCard(t) {
  const g = byId[t.g],
    act =
      t.state === 'ready'
        ? h('button.btn.cash', { type: 'button', onclick: () => paid(V.claimTask(t)) }, 'Claim')
        : t.state === 'claimed'
          ? h('span.done', 'Claimed')
          : h('a.btn', { href: '#/' + g.id }, 'Play');
  return h(
    'article.task.' + t.state,
    h('img.mini', { src: `img/k-${g.id}.webp`, alt: '', loading: 'lazy' }),
    h('div', h('b', g.name), h('p', `Win ${t.x}× or more`), h('span.val', usd(t.prize))),
    act,
  );
}
export function rankUp(r) {
  sfx('rankup');
  dialog('Rank up', 'crown', [
    h(
      'div.rankup',
      h('figure', card(r)),
      h('h3', `You reached ${r.name}`),
      h('p', `Your daily drop is now ${usd(r.daily)}, and you get ${r.rake}% of the house edge back.`),
    ),
    h(
      'button.btn.red',
      {
        type: 'button',
        style: 'height:54px',
        onclick: () => {
          paid(V.claimRank());
          $('dialog[open]')?.close();
        },
      },
      `Collect ${usd(V.rankPrize())}`,
    ),
  ]);
}
/** What the player has done so far. Rounds are kept for the last 300 bets, so those lines say so. */
function record() {
  const l = store.state.rounds,
    won = l.filter(r => r.p > r.b),
    best = won.reduce((a, r) => Math.max(a, r.p / r.b), 0),
    top = won.reduce((a, r) => Math.max(a, r.p - r.b), 0),
    n = {};
  l.forEach(r => {
    n[r.g] = (n[r.g] || 0) + 1;
  });
  const fav = Object.entries(n).sort((a, b) => b[1] - a[1])[0],
    box = (k, v) => h('div', h('small', k), h('b', v));
  return (
    l.length > 0 && [
      h('div.shelf-h.sp', h('h2', 'Your record'), h('span.tag', l.length < 300 ? '' : 'Last 300 bets')),
      h(
        'div.stats.big',
        { style: 'margin-top:0' },
        box('Wagered, all time', usd(store.state.wagered)),
        box('Winning bets', `${won.length} of ${l.length}`),
        box('Best multiplier', best ? times(best) : 'None yet'),
        box('Biggest win', top ? usd(top) : 'None yet'),
        box('Most played', byId[fav[0]].name),
      ),
    ]
  );
}
export function rewardsPage() {
  const page = h('div.rewards');
  $('#main').append(page);
  const paint = () => {
    const r = V.rank(),
      wait = store.dailyIn(),
      rake = Math.floor(store.state.rake * 100) / 100,
      prize = V.rankPrize(),
      list = V.challenges(),
      won = list.filter(t => t.state !== 'open').length,
      at = $('.ladder', page)?.scrollLeft;
    const claim = (title, amount, text, label, off, fn) =>
      h(
        'article.claim',
        h('header', title),
        h('b', amount),
        h('p', text),
        h('button.btn' + (off ? '' : '.red'), { type: 'button', disabled: off, onclick: fn }, label),
      );
    fill(
      page,
      h(
        'section.vip',
        { style: `--c:${V.TONE[r.id]}` },
        card(r),
        h(
          'div',
          h('small', 'Your rank'),
          h('h1', r.name),
          h('div.bar', h('i', { style: `width:${Math.max(1.5, r.part * 100)}%` })),
          h('p', r.next ? `${usd(r.left)} in bets to reach ${r.next.name}` : 'You’ve reached the top rank'),
        ),
      ),
      h(
        'div.claims',
        claim(
          'Daily drop',
          usd(r.daily),
          'Yours once a day. It grows with your rank.',
          wait ? `In ${span(wait)}` : 'Claim',
          wait > 0,
          claimDaily,
        ),
        claim(
          'Rakeback',
          usd(rake),
          `${r.rake}% of a 1% house edge comes back on every bet.`,
          rake < 1 ? 'From $1' : 'Claim',
          rake < 1,
          () => paid(V.claimRake()),
        ),
        claim(
          'Rank-up prize',
          usd(prize || r.next?.prize || 0),
          prize
            ? 'You’ve earned this one.'
            : r.next
              ? `Waiting for you at ${r.next.name}.`
              : 'You’ve collected them all.',
          prize ? 'Claim' : 'Not yet',
          !prize,
          () => paid(V.claimRank()),
        ),
      ),
      h(
        'div.shelf-h.sp',
        h('h2', 'Weekly challenges'),
        h('span.tag', 'New set in ' + span(V.weekLeft())),
        h('span.count', `${won} of ${list.length} done`),
      ),
      h('p.mute.sub', `Bets of $${V.MIN_BET} or more count.`),
      h('div.tasks', list.map(taskCard)),
      h('div.shelf-h.sp', h('h2', 'All ranks')),
      h(
        'ol.ladder',
        V.RANKS.map((x, i) =>
          h(
            'li',
            h('figure', card(x, { loading: 'lazy' }), i === r.i && h('figcaption', 'You’re here')),
            h('b', x.name),
            h('small', x.from ? `${usd(x.from)} in bets` : 'Where everyone starts'),
            h(
              'dl',
              h('dt', 'Daily drop'),
              h('dd', usd(x.daily)),
              h('dt', 'Rakeback'),
              h('dd', x.rake + '%'),
              h('dt', 'Prize'),
              h('dd', x.prize ? usd(x.prize) : 'None'),
            ),
          ),
        ),
      ),
      record(),
    );
    if (at) $('.ladder', page).scrollLeft = at;
  };
  paint();
  const off = store.on(k => {
      if (k !== 'set') paint();
    }),
    iv = setInterval(paint, 6e4);
  return () => {
    off();
    clearInterval(iv);
  };
}

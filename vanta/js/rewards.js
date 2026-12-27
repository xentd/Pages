/* The VIP page: rank, claims, weekly challenges and the ladder. */
import { store } from './store.js';
import { $, h, fill, icon, usd, toast, dialog } from './ui.js';
import { sfx } from './sound.js';
import { byId } from './games/index.js';
import * as V from './vip.js';
import { account } from './social.js';

export const span = ms => {
  const m = Math.max(0, Math.ceil(ms / 6e4));
  const d = Math.floor(m / 1440);
  const hr = Math.floor((m % 1440) / 60);
  return d ? `${d}d ${hr}h` : hr ? `${hr}h ${m % 60}m` : `${m}m`;
};
/** Claims a reward and says what arrived. */
export async function claim(what, key) {
  try {
    const n = await store.claim(what, key);
    sfx('big');
    toast(`${usd(n)} added to your wallet`);
    return true;
  } catch (e) {
    toast(e.message);
    return false;
  }
}
const card = (r, o = {}) => h('img.pic', { src: `img/m-${r.id}.webp`, alt: '', decoding: 'async', ...o });
const press = f => async e => {
  e.currentTarget.disabled = true;
  await f();
};

export function taskCard(t) {
  const g = byId[t.g];
  const act =
    t.state === 'ready'
      ? h('button.btn.cash', { type: 'button', onclick: press(() => claim('task', t.key)) }, 'Claim')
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
        onclick: press(async () => {
          await claim('rank');
          $('dialog[open]')?.close();
        }),
      },
      `Collect ${usd(store.state.prize)}`,
    ),
  ]);
}

export function rewardsPage() {
  const page = h('div.rewards');
  $('#main').append(page);
  const box = (title, amount, text, label, off, what) =>
    h(
      'article.claim',
      h('header', title),
      h('b', amount),
      h('p', text),
      h(
        'button.btn' + (off ? '' : '.red'),
        { type: 'button', disabled: off, onclick: press(() => claim(what)) },
        label,
      ),
    );
  const claims = r => {
    const wait = store.dailyIn();
    const rake = Math.floor(store.state.rake * 100) / 100;
    const { prize } = store.state;
    return h(
      'div.claims',
      box(
        'Daily drop',
        usd(r.daily),
        'Yours once a day. It grows with your rank.',
        wait ? `In ${span(wait)}` : 'Claim',
        wait > 0,
        'daily',
      ),
      box(
        'Rakeback',
        usd(rake),
        `${r.rake}% of a 1% house edge comes back on every bet.`,
        rake < 1 ? 'From $1' : 'Claim',
        rake < 1,
        'rake',
      ),
      box(
        'Rank-up prize',
        usd(prize || r.next?.prize || 0),
        prize
          ? 'You’ve earned this one.'
          : r.next
            ? `Waiting for you at ${r.next.name}.`
            : 'You’ve collected them all.',
        prize ? 'Claim' : 'Not yet',
        !prize,
        'rank',
      ),
    );
  };
  const rung = (x, r) =>
    h(
      'li' + (store.ready && x.i < r.i ? '.past' : store.ready && x.i === r.i ? '.here' : ''),
      h('figure', card(x, { loading: 'lazy' }), store.ready && x.i === r.i && h('figcaption', 'You’re here')),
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
    );
  const paint = () => {
    const r = V.rank();
    const list = V.challenges();
    const won = list.filter(t => t.state !== 'open').length;
    const at = $('.ladder', page)?.scrollLeft;
    fill(
      page,
      h(
        'section.vip',
        { style: `--c:${V.TONE[r.id]}` },
        card(r),
        store.ready
          ? h(
              'div',
              h('small', 'Your rank'),
              h('h1', r.name),
              h('div.bar', h('i', { style: `width:${Math.max(1.5, r.part * 100)}%` })),
              h('p', r.next ? `${usd(r.left)} in bets to reach ${r.next.name}` : 'You’ve reached the top rank'),
            )
          : h(
              'div',
              h('h1', 'Eight ranks'),
              h('p', 'Every bet counts towards the next one, and each rank gives more back.'),
              h('button.btn.white.tall', { type: 'button', onclick: () => account() }, 'Sign in to start'),
            ),
      ),
      store.ready && claims(r),
      h(
        'div.shelf-h.sp',
        h('h2', 'Weekly challenges'),
        h('span.tag', 'New set in ' + span(V.weekLeft())),
        store.ready && h('span.count', `${won} of ${list.length} done`),
      ),
      h('p.mute.sub', `Bets of $${V.MIN_BET} or more count.`),
      h('div.tasks', list.map(taskCard)),
      h('div.shelf-h.sp', h('h2', 'All ranks')),
      h(
        'ol.ladder',
        { tabindex: 0, 'aria-label': 'All ranks' },
        V.RANKS.map((x, i) => rung({ ...x, i }, r)),
      ),
      store.ready && h('a.btn.wide', { href: '#/account' }, icon('chart'), 'See your full record'),
    );
    if (at) $('.ladder', page).scrollLeft = at;
  };
  paint();
  const off = store.on(k => k !== 'set' && paint());
  const iv = setInterval(paint, 6e4);
  return () => {
    off();
    clearInterval(iv);
  };
}

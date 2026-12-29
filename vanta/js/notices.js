/* The bell: payments, ranks, challenges and anything to do with a player's security. */
import { api } from './api.js';
import { store } from './store.js';
import { live } from './live.js';
import { h, fill, icon, usd, dialog } from './ui.js';
import { taskText } from './vip.js';
import { tasksFor } from './core/rewards.js';

const cash = c => usd(c / 100);
/** [icon, title, words, where it leads] for each kind. */
const WORDS = {
  payment: n =>
    n.way === 'in'
      ? ['down', 'Deposit complete', `${cash(n.amount)} in ${n.coin} is in your balance`, 'wallet']
      : n.state === 'done'
        ? ['up', 'Withdrawal sent', `${cash(n.amount)} in ${n.coin} is on its way`, 'wallet']
        : [
            'up',
            n.state === 'refused' ? 'Withdrawal refused' : 'Withdrawal failed',
            `${cash(n.amount)} in ${n.coin} is back in your balance`,
            'wallet',
          ],
  rank: n => ['crown', `You reached ${n.rank}`, 'There’s a prize to collect', '#/rewards'],
  task: n => {
    const t = tasksFor(n.week).find(x => x.key === n.key);
    return ['flag', 'Challenge done', t ? `${taskText(t)}. Your prize is ready` : 'Your prize is ready', '#/rewards'];
  },
  slip: n => {
    const what = n.n > 1 ? `Your accumulator of ${n.n}` : 'Your football bet';
    return [
      'football',
      n.state === 'won' ? 'Football bet won' : n.state === 'void' ? 'Football bet returned' : 'Football bet lost',
      n.state === 'won'
        ? `${what} returned ${cash(n.pay)} in ${n.coin}`
        : n.state === 'void'
          ? `The match wasn’t played, so ${cash(n.pay)} is back in your balance`
          : `${what} for ${cash(n.stake)} didn’t come in`,
      '#/football/bets',
    ];
  },
  device: n => ['lock', 'New sign-in', `${n.device}. If that wasn’t you, change your password`, '#/account/security'],
  password: () => ['lock', 'Password changed', 'Your other devices were signed out', '#/account/security'],
  reset: () => [
    'lock',
    'Password reset with a code',
    'For the next day, withdrawals wait to be checked',
    '#/account/security',
  ],
};
const ago = t => {
  const m = Math.floor((Date.now() - t) / 6e4);
  if (m < 1) return 'Now';
  if (m < 60) return `${m} min ago`;
  if (m < 1440) return `${Math.floor(m / 60)} h ago`;
  return new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
};

let list = [];
const count = h('em', { hidden: true });
export const bell = h(
  'button.ib.bell',
  { type: 'button', 'aria-label': 'Notifications', title: 'Notifications', onclick: () => open() },
  icon('bell'),
  count,
);
const paint = () => {
  const n = list.filter(x => !x.seen).length;
  count.hidden = !n;
  count.textContent = n > 9 ? '9+' : n;
  bell.setAttribute('aria-label', n ? `Notifications, ${n} new` : 'Notifications');
  bell.hidden = !store.ready;
};
export async function refresh() {
  list = store.ready
    ? await api.get('notices').then(
        x => x.list,
        () => [],
      )
    : [];
  paint();
}
function open() {
  const box = h('ul.notices');
  const d = dialog('Notifications', 'bell', [box]);
  const go = to => () => {
    d.close();
    if (to === 'wallet') import('./dialogs.js').then(D => D.wallet('activity'));
    else location.hash = to;
  };
  fill(
    box,
    list.length
      ? list.map(n => {
          const [ic, title, text, to] = WORDS[n.kind]?.(n.detail) || ['bell', 'Vanta', '', '#/'];
          return h(
            'li' + (n.seen ? '' : '.new'),
            h(
              'button',
              { type: 'button', onclick: go(to) },
              h('i', icon(ic)),
              h('span', h('b', title), h('small', text)),
              h('time', ago(n.t)),
            ),
          );
        })
      : h('li.none', h('b', 'Nothing yet'), 'Payments, new ranks and security alerts show up here.'),
  );
  if (list.some(n => !n.seen)) {
    api.post('notices/seen').catch(() => {});
    list = list.map(n => ({ ...n, seen: true }));
    paint();
  }
}
const arrived = n => {
  if (list.some(x => x.id === n.id)) return;
  list = [n, ...list].slice(0, 40);
  paint();
};
live.on('notice', arrived);
addEventListener('vanta:notice', e => arrived(e.detail)); // the same, from the demo on this device
store.on(k => k === 'load' && refresh());

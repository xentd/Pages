/* The wallet: balances, deposits, withdrawals and swaps. Every screen says which kind of money it is. */
import { api, once } from './api.js';
import { store, cents } from './store.js';
import { COINS, START, coinById, inCoin } from './core/coins.js';
import { $, h, fill, icon, usd, coin, toast, dialog, field, seg, toggle } from './ui.js';
import { account } from './social.js';
import { sfx } from './sound.js';
import { rank } from './vip.js';
import { span } from './rewards.js';

export const KIND = store.online ? 'Test funds' : 'Demo balance';
const STATE = {
  waiting: 'Waiting for payment',
  confirming: 'Confirming',
  review: 'Being checked',
  sending: 'On its way',
  done: 'Complete',
  failed: 'Returned',
  expired: 'Expired',
  refused: 'Returned',
};
const pick = (value, onchange) =>
  h(
    'select.in',
    { 'aria-label': 'Coin', onchange: e => onchange(e.target.value) },
    COINS.map(c => h('option', { value: c.id, selected: c.id === value }, `${c.sym} (${usd(store.held(c.id))})`)),
  );
const amountIn = (o = {}) =>
  h('input.in', { type: 'number', inputmode: 'decimal', min: 10, step: 'any', placeholder: '0.00', ...o });
/** Asks for the password again, and the two-step code if it's on. */
export function proof(fields = []) {
  const pass = h('input.in', { type: 'password', autocomplete: 'current-password', required: true });
  const two =
    store.me?.two &&
    h('input.in', { inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: 12, required: true });
  return {
    rows: [...fields, field('Your password', pass), two && field('Two-step code', two)],
    read: () => ({ pass: pass.value, code: two ? two.value : undefined }),
  };
}
const line = p =>
  h(
    'li.pay',
    coin(p.coin.toLowerCase()),
    h(
      'div',
      h('b', p.way === 'in' ? 'Deposit' : 'Withdrawal'),
      h('small', STATE[p.state] + (p.reason && p.state !== 'review' ? `. ${p.reason}` : '')),
    ),
    h(
      'span' + (p.way === 'in' && p.state === 'done' ? '.up' : ''),
      (p.way === 'in' ? '+' : '−') + usd((p.settled ?? p.amount) / 100),
    ),
  );

export function wallet(start = 'coins') {
  if (!store.ready) return account();
  const box = h('div.stack');
  let at = start;
  const show = (v, ...a) => {
    at = v;
    tabs.pick(v);
    fill(box, views[v](...a));
  };
  const row = c =>
    h(
      'button.wrow' + (c.id === store.state.coin ? '.on' : ''),
      {
        type: 'button',
        'aria-pressed': String(c.id === store.state.coin),
        onclick: () => {
          store.use(c.id);
          sfx('chip');
          show('coins');
        },
      },
      coin(c.id),
      h('span', h('b', c.sym), h('small', c.name)),
      h('span.r', h('b', inCoin(store.held(c.id), c.id)), h('small', usd(store.held(c.id)))),
    );
  const claim = what => async e => {
    e.currentTarget.disabled = true;
    try {
      const n = await store.claim(what);
      sfx('win');
      toast(`${usd(n)} added to your ${coinById[store.state.coin].sym}`);
    } catch (x) {
      toast(x.message);
    }
    show('coins');
  };
  const views = {
    coins() {
      const wait = store.dailyIn();
      const total = store.total();
      const drop = h(
        'button.btn.tall',
        { type: 'button', disabled: wait > 0, onclick: claim('daily') },
        icon('gift'),
        wait ? `Next drop in ${span(wait)}` : `Claim ${usd(rank().daily)}`,
      );
      return [
        h('div.wtotal', h('span.demo', KIND), h('b', usd(total)), h('small', `${inCoin(total, 'btc')} BTC`)),
        store.online
          ? h(
              'div.three.wacts',
              h('button.btn.red.tall', { type: 'button', onclick: () => show('deposit') }, icon('into'), 'Deposit'),
              h('button.btn.tall', { type: 'button', onclick: () => show('withdraw') }, icon('out'), 'Withdraw'),
              h('button.btn.tall', { type: 'button', onclick: () => show('swap') }, icon('swap'), 'Swap'),
            )
          : h(
              'div.two',
              drop,
              h(
                'button.btn.tall',
                { type: 'button', disabled: cents(START - total) <= 0, onclick: claim('refill') },
                cents(START - total) > 0 ? 'Free top-up' : 'Wallet is full',
              ),
            ),
        h('div.wlist', { role: 'group', 'aria-label': 'Coin in play' }, COINS.map(row)),
        store.online && drop,
        toggle('Show amounts in coins', store.state.set.unit === 'coin', v => {
          store.set('unit', v ? 'coin' : 'usd');
          show('coins');
        }),
        h(
          'p.mute',
          store.online
            ? 'Test funds have no real value. Real deposits and withdrawals are switched off. Balances are held in US dollars and shown at rates from 27 December 2026.'
            : 'Demo coins are for playing here only. They have no real value and can’t be deposited or withdrawn. Rates are a fixed snapshot from 27 December 2026.',
        ),
      ];
    },
    deposit(pay) {
      if (pay) return waiting(pay);
      let c = store.state.coin;
      const amount = amountIn({ value: 1000 });
      const got = h('small');
      const paint = () => (got.textContent = `About ${inCoin(+amount.value || 0, c)} ${coinById[c].sym}`);
      amount.addEventListener('input', paint);
      paint();
      const go = h('button.btn.red.tall', { type: 'submit' }, 'Get a deposit address');
      return [
        h(
          'p.sandbox',
          icon('flask'),
          h(
            'span',
            h('b', 'Sandbox cashier'),
            'Works like the real thing, with addresses, confirmations and signed messages, and moves no money.',
          ),
        ),
        h(
          'form.form',
          {
            onsubmit: async e => {
              e.preventDefault();
              go.disabled = true;
              try {
                show(
                  'deposit',
                  (await api.post('deposit', { coin: c, amount: Math.round(+amount.value * 100), key: once() }))
                    .payment,
                );
              } catch (x) {
                toast(x.message);
                go.disabled = false;
              }
            },
          },
          field(
            'Coin',
            pick(c, v => {
              c = v;
              paint();
            }),
          ),
          field('Amount in dollars', amount, got),
          h(
            'div.quick',
            [100, 500, 1000, 5000].map(v =>
              h(
                'button',
                {
                  type: 'button',
                  onclick: () => {
                    amount.value = v;
                    paint();
                  },
                },
                usd(v),
              ),
            ),
          ),
          go,
        ),
      ];
    },
    withdraw() {
      let c = store.state.coin;
      const amount = amountIn();
      const to = h('input.in', {
        value: `SANDBOX-${coinById[c].sym}-my-wallet`,
        spellcheck: 'false',
        autocapitalize: 'off',
        required: true,
      });
      const check = proof();
      const err = h('p.err', { role: 'alert' });
      const go = h('button.btn.red.tall', { type: 'submit' }, 'Withdraw');
      const key = once();
      return [
        h(
          'p.sandbox',
          icon('flask'),
          h(
            'span',
            h('b', 'Sandbox cashier'),
            'Only addresses that start with SANDBOX- are accepted, so nothing can be sent to a real one.',
          ),
        ),
        h(
          'form.form',
          {
            onsubmit: async e => {
              e.preventDefault();
              go.disabled = true;
              err.textContent = '';
              try {
                const x = await api.post('withdraw', {
                  coin: c,
                  amount: Math.round(+amount.value * 100),
                  address: to.value.trim(),
                  key,
                  ...check.read(),
                });
                store.wallet(x.wallet);
                toast(x.payment.state === 'review' ? 'Asked for. Someone will check it first' : 'On its way');
                show('activity');
              } catch (x) {
                err.textContent = x.message;
                go.disabled = false;
              }
            },
          },
          field(
            'Coin',
            pick(c, v => (c = v)),
          ),
          field(
            'Amount in dollars',
            amount,
            h('button.link', { type: 'button', onclick: () => (amount.value = store.held(c)) }, 'All of it'),
          ),
          field('To address', to),
          check.rows,
          err,
          go,
        ),
      ];
    },
    swap() {
      let from = store.state.coin;
      let to = from === 'btc' ? 'eth' : 'btc';
      const amount = amountIn({ min: 0.01, oninput: () => paint() });
      const get = h('div.wget');
      const go = h(
        'button.btn.red.tall',
        {
          type: 'button',
          onclick: async () => {
            go.disabled = true;
            try {
              await store.swap(from, to, +amount.value);
              sfx('cash');
              toast(`Swapped ${usd(+amount.value)} of ${coinById[from].sym} into ${coinById[to].sym}`);
              show('coins');
            } catch (e) {
              toast(e.message);
              paint();
            }
          },
        },
        'Swap',
      );
      const paint = () => {
        const v = +amount.value || 0;
        fill(get, coin(to), h('b', inCoin(v, to)), coinById[to].sym);
        go.disabled = !(v > 0) || from === to || v > store.held(from);
      };
      paint();
      return [
        h(
          'div.two',
          field(
            'From',
            pick(from, v => {
              from = v;
              paint();
            }),
          ),
          field(
            'To',
            pick(to, v => {
              to = v;
              paint();
            }),
          ),
        ),
        field(
          'Amount in dollars',
          amount,
          h(
            'button.link',
            {
              type: 'button',
              onclick: () => {
                amount.value = store.held(from);
                paint();
              },
            },
            'All of it',
          ),
        ),
        h('div.f', h('span', 'You get'), get),
        go,
        h('p.mute', 'Swaps are free, at the rates shown.'),
      ];
    },
    activity() {
      const list = h('ul.payments', h('li.mute', 'Loading'));
      api.get('payments').then(
        x =>
          fill(
            list,
            x.list.length
              ? x.list.map(line)
              : h('li.none', h('b', 'No payments yet'), 'Deposits and withdrawals show up here.'),
          ),
        e => fill(list, h('li.none', e.message)),
      );
      return [list, h('a.btn', { href: '#/account/transactions', onclick: () => d.close() }, 'See every transaction')];
    },
  };
  /** One deposit, from address to credited. It moves along as the provider's messages arrive. */
  function waiting(p) {
    const steps = ['waiting', 'confirming', 'done'];
    const i = steps.indexOf(p.state);
    const real = inCoin(p.amount / 100, p.coin.toLowerCase());
    return [
      h('div.payto', h('span', 'Send exactly'), h('b', `${real} ${p.coin}`), h('small', usd(p.amount / 100))),
      h(
        'div.f',
        h('span', 'To this sandbox address'),
        h(
          'div.copy',
          h('code.code', p.address),
          h(
            'button.ib',
            {
              type: 'button',
              'aria-label': 'Copy address',
              onclick: () =>
                navigator.clipboard.writeText(p.address).then(
                  () => toast('Copied'),
                  () => toast('Copying is blocked in this browser'),
                ),
            },
            icon('copy'),
          ),
        ),
      ),
      h(
        'ol.steps',
        [
          ['waiting', 'Waiting for the coins'],
          ['confirming', 'Seen, and being confirmed'],
          ['done', p.state === 'done' ? `${usd(p.settled / 100)} added` : 'Added to your wallet'],
        ].map(([, t], n) =>
          h('li' + (n < i || p.state === 'done' ? '.ok' : n === i ? '.on' : ''), h('i', icon('check')), t),
        ),
      ),
      p.state === 'waiting' &&
        h(
          'button.btn.red.tall',
          {
            type: 'button',
            onclick: async e => {
              e.currentTarget.disabled = true;
              try {
                await api.post('sandbox/pay', { code: p.code });
              } catch (x) {
                toast(x.message);
              }
            },
          },
          'Pretend to send the coins',
        ),
      p.state === 'done' && h('button.btn.red.tall', { type: 'button', onclick: () => d.close() }, 'Start playing'),
    ];
  }
  const tabs = seg(
    store.online
      ? [
          ['coins', 'Balances'],
          ['deposit', 'Deposit'],
          ['withdraw', 'Withdraw'],
          ['swap', 'Swap'],
          ['activity', 'Activity'],
        ]
      : [
          ['coins', 'Balances'],
          ['swap', 'Swap'],
        ],
    start,
    v => show(v),
    '.scroll',
  );
  show(start);
  const d = dialog('Wallet', 'wallet', [tabs, box]);
  d.classList.add('walletbox');
  d.update = p => {
    if (at === 'deposit' && box.querySelector('.steps')) show('deposit', p);
    else if (at === 'activity' || at === 'coins') show(at);
  };
  return d;
}
/** A payment moved along: update the wallet if it's open, and say so when money has arrived or gone. */
export function paymentMoved(p) {
  store.wallet(p.wallet);
  $('dialog.walletbox')?.update(p);
  if (p.state === 'done') {
    sfx(p.way === 'in' ? 'cash' : 'push');
    toast(p.way === 'in' ? `${usd(p.settled / 100)} deposit added` : `${usd(p.amount / 100)} withdrawal sent`);
  } else if (['failed', 'refused'].includes(p.state)) toast(`Withdrawal returned to your wallet. ${p.reason}`);
}

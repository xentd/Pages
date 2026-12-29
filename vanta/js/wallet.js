/* The wallet: balances, deposits, withdrawals and swaps. Every screen says which kind of money it is. */
import { api, once } from './api.js';
import { store, cents } from './store.js';
import { COINS, PAY_MIN, START, coinById, inCoin, netOf } from './core/coins.js';
import { $, h, fill, icon, usd, coin, toast, dialog, field, seg, toggle } from './ui.js';
import { account } from './social.js';
import { sfx } from './sound.js';
import { qr } from './qr.js';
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
const netName = p => (p.net ? netOf(p.coin.toLowerCase(), p.net)[1] : '');
const line = p =>
  h(
    'li.pay',
    coin(p.coin.toLowerCase()),
    h(
      'div',
      h('b', p.way === 'in' ? 'Deposit' : 'Withdrawal'),
      h(
        'small',
        p.state === 'confirming' ? `Confirmation ${p.conf} of ${p.need}` : STATE[p.state],
        p.reason && p.state !== 'review' ? `. ${p.reason}` : netName(p) && `, ${netName(p)}`,
      ),
    ),
    h(
      'span' + (p.way === 'in' && p.state === 'done' ? '.up' : ''),
      p.any && p.state === 'waiting' ? 'Any amount' : (p.way === 'in' ? '+' : '−') + usd((p.settled ?? p.amount) / 100),
    ),
  );
const copy = text =>
  navigator.clipboard.writeText(text).then(
    () => toast('Copied'),
    () => toast('Copying is blocked in this browser'),
  );
/** Text that can be copied with one tap. */
const copyable = (label, text) =>
  h(
    'div.f',
    h('span', label),
    h(
      'button.copyrow',
      { type: 'button', 'aria-label': `Copy: ${label}`, onclick: () => copy(text) },
      h('code', text),
      icon('copy'),
    ),
  );
const testNote = () =>
  h(
    'p.sandbox',
    icon('flask'),
    h('span', h('b', 'Test money'), 'No real coins move here, in or out. Never send real ones.'),
  );
const facts = rows =>
  h(
    'dl.payfacts',
    rows.filter(Boolean).map(([k, v]) => h('div', h('dt', k), h('dd', v))),
  );

export function wallet(start = 'coins') {
  if (!store.ready) return account();
  const box = h('div.stack');
  let at = start;
  let paying = null; // the deposit on screen
  let c = store.state.coin;
  const nets = {};
  const net = () => netOf(c, nets[c]);
  const show = (v, ...a) => {
    at = v;
    if (v !== 'deposit') paying = null;
    tabs.pick(v);
    fill(box, views[v](...a));
  };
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
  /** The coin, then the network it travels on. */
  const chooser = redraw => [
    h(
      'div.f',
      h('span', 'Coin'),
      h(
        'div.coins',
        { role: 'group', 'aria-label': 'Coin' },
        COINS.map(x =>
          h(
            'button' + (x.id === c ? '.on' : ''),
            {
              type: 'button',
              'aria-pressed': String(x.id === c),
              onclick: () => {
                c = x.id;
                redraw();
              },
            },
            coin(x.id),
            x.sym,
          ),
        ),
      ),
    ),
    coinById[c].nets.length > 1 &&
      h(
        'div.f',
        h('span', 'Network'),
        h(
          'div.nets',
          { role: 'group', 'aria-label': 'Network' },
          coinById[c].nets.map(n =>
            h(
              'button' + (n === net() ? '.on' : ''),
              {
                type: 'button',
                'aria-pressed': String(n === net()),
                onclick: () => {
                  nets[c] = n[0];
                  redraw();
                },
              },
              n[1],
            ),
          ),
        ),
      ),
  ];
  const quick = (amount, values, after = () => {}) =>
    h(
      'div.quick',
      values.map(([label, v]) =>
        h(
          'button',
          {
            type: 'button',
            onclick: () => {
              amount.value = Math.floor(v() * 100) / 100;
              after();
            },
          },
          label,
        ),
      ),
    );
  const row = x =>
    h(
      'button.wrow' + (x.id === store.state.coin ? '.on' : ''),
      {
        type: 'button',
        'aria-pressed': String(x.id === store.state.coin),
        onclick: () => {
          store.use(x.id);
          c = x.id;
          sfx('chip');
          show('coins');
        },
      },
      coin(x.id),
      h('span', h('b', x.sym), h('small', x.name)),
      h('span.r', h('b', inCoin(store.held(x.id), x.id)), h('small', usd(store.held(x.id)))),
    );
  const views = {
    coins() {
      const wait = store.dailyIn();
      const total = store.total();
      const short = !store.online && cents(START - total) > 0;
      return [
        h(
          'div.wtotal',
          h('span.demo', KIND),
          h('b', usd(total)),
          h('small', `All your coins together, or ${inCoin(total, 'btc')} BTC`),
        ),
        h(
          'div.three.wacts',
          h('button.btn.red.tall', { type: 'button', onclick: () => show('deposit') }, icon('into'), 'Deposit'),
          h('button.btn.tall', { type: 'button', onclick: () => show('withdraw') }, icon('out'), 'Withdraw'),
          h('button.btn.tall', { type: 'button', onclick: () => show('vault') }, icon('lock'), 'Vault'),
        ),
        h('div.wlist', { role: 'group', 'aria-label': 'Coin in play' }, COINS.map(row)),
        h(
          'div' + (short ? '.two' : ''),
          h(
            'button.btn.tall',
            { type: 'button', disabled: wait > 0, onclick: claim('daily') },
            icon('gift'),
            wait ? `Next drop in ${span(wait)}` : `Claim ${usd(rank().daily)}`,
          ),
          short && h('button.btn.tall', { type: 'button', onclick: claim('refill') }, 'Free top-up'),
        ),
        toggle('Show amounts in coins', store.state.set.unit === 'coin', v => {
          store.set('unit', v ? 'coin' : 'usd');
          show('coins');
        }),
        h(
          'p.mute',
          'This is test money with no real value. Vanta has no gambling licence, so real deposits and withdrawals are switched off. Coin prices are from 27 December 2026.',
        ),
      ];
    },
    deposit(p) {
      if (p) paying = p;
      if (paying && paying.state !== 'waiting') return progress(paying);
      const spot = h('div.stack', h('div.payload', h('i.load')));
      const mine = [c, net()[0]].join();
      const pick = () => show('deposit', (paying = null));
      api.post('deposit', { coin: c, net: net()[0], key: once() }).then(
        x => {
          if (!box.contains(spot) || mine !== [c, net()[0]].join()) return;
          paying = x.payment;
          fill(spot, address(paying));
        },
        e => fill(spot, h('p.err', { role: 'alert' }, e.message)),
      );
      return [testNote(), chooser(pick), spot];
    },
    withdraw() {
      const amount = amountIn({ required: true, oninput: () => paint() });
      const to = h('input.in', {
        placeholder: `SANDBOX-${coinById[c].sym}-my-wallet`,
        spellcheck: 'false',
        autocapitalize: 'off',
        autocomplete: 'off',
        required: true,
      });
      const check = store.online ? proof() : { rows: [], read: () => ({}) };
      const err = h('p.err', { role: 'alert' });
      const go = h('button.btn.red.tall', { type: 'submit' }, 'Withdraw');
      const sum = h('div');
      const key = once();
      const paint = () =>
        fill(
          sum,
          facts([
            ['Network fee', 'Paid by Vanta'],
            ['You receive', `${inCoin(+amount.value || 0, c)} ${coinById[c].sym}`],
          ]),
        );
      paint();
      return [
        testNote(),
        chooser(() => show('withdraw')),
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
                  net: net()[0],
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
            'To address',
            to,
            h(
              'button.link',
              { type: 'button', onclick: () => (to.value = `SANDBOX-${coinById[c].sym}-my-wallet`) },
              'Use a test one',
            ),
          ),
          field('Amount in dollars', amount, h('small', `${usd(store.held(c))} available`)),
          quick(
            amount,
            [
              ['25%', () => store.held(c) / 4],
              ['50%', () => store.held(c) / 2],
              ['75%', () => store.held(c) * 0.75],
              ['Max', () => store.held(c)],
            ],
            paint,
          ),
          sum,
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
    vault(way = 'in') {
      const has = () => (way === 'in' ? store.held(c) : store.vaulted(c));
      const amount = amountIn({ min: 0.01, required: true });
      const check = store.online && way === 'out' ? proof() : { rows: [], read: () => ({}) };
      const err = h('p.err', { role: 'alert' });
      const go = h('button.btn.red.tall', { type: 'submit' }, way === 'in' ? 'Lock it away' : 'Take it out');
      return [
        h(
          'div.wtotal.safe',
          h('span', 'In your vault'),
          h('b', usd(store.vaulted())),
          h('small', 'Money in here can’t be bet until you take it out'),
        ),
        seg(
          [
            ['in', 'Put in'],
            ['out', 'Take out'],
          ],
          way,
          v => show('vault', v),
          '.big',
        ),
        chooser(() => show('vault', way)).slice(0, 1),
        h(
          'form.form',
          {
            onsubmit: async e => {
              e.preventDefault();
              go.disabled = true;
              err.textContent = '';
              const v = +amount.value;
              try {
                await store.vault(c, v, way, check.read());
                sfx(way === 'in' ? 'land' : 'cash');
                toast(way === 'in' ? `${usd(v)} locked in your vault` : `${usd(v)} back in your balance`);
                show('vault', way);
              } catch (x) {
                err.textContent = x.message;
                go.disabled = false;
              }
            },
          },
          field(
            'Amount in dollars',
            amount,
            h('small', `${usd(has())} ${way === 'in' ? 'available' : 'in the vault'}`),
          ),
          quick(amount, [
            ['25%', () => has() / 4],
            ['50%', () => has() / 2],
            ['75%', () => has() * 0.75],
            ['Max', has],
          ]),
          check.rows,
          err,
          go,
        ),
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
  /** An address to pay, with the test button that stands in for the player's own wallet. */
  function address(p) {
    const n = netOf(c, p.net);
    const amount = amountIn({ value: 1000 });
    const go = h(
      'button.btn.red.tall',
      {
        type: 'button',
        onclick: async () => {
          go.disabled = true;
          try {
            const cents = Math.round(+amount.value * 100);
            await api.post('sandbox/pay', { code: p.code, amount: cents });
            show('deposit', { ...p, state: 'confirming', conf: 0, settled: cents });
          } catch (x) {
            toast(x.message);
            go.disabled = false;
          }
        },
      },
      'Send test coins',
    );
    return [
      h(
        'div.payqr',
        qr(p.address, `QR code for your ${p.coin} test address`),
        h('div', copyable(`Your ${p.coin} address on ${n[1]}`, p.address), p.tag && copyable('Destination tag', p.tag)),
      ),
      facts([
        ['Smallest deposit', usd(PAY_MIN / 100)],
        ['Added after', `${n[2]} confirmation${n[2] > 1 ? 's' : ''}`],
        ['Fee', 'None'],
      ]),
      h(
        'div.testpay',
        field('Try it: amount in dollars', amount),
        quick(
          amount,
          [100, 500, 1000, 5000].map(v => [usd(v), () => v]),
        ),
        go,
      ),
    ];
  }
  /** One deposit, from seen to credited. It moves along as confirmations arrive. */
  function progress(p) {
    const done = p.state === 'done';
    const sum = (p.settled ?? p.amount) / 100;
    return [
      h(
        'div.payto' + (done ? '.paid' : ''),
        h(
          'div.ringp',
          { style: `--p:${done ? 1 : p.conf / p.need}` },
          done ? icon('check') : coin(p.coin.toLowerCase()),
        ),
        h('b', done ? `${usd(sum)} added` : usd(sum)),
        h('small', `${inCoin(sum, p.coin.toLowerCase())} ${p.coin} on ${netName(p)}`),
      ),
      h(
        'ol.steps',
        { 'aria-live': 'polite' },
        h('li.ok', h('i', icon('check')), 'Coins seen on the network'),
        h(
          'li' + (done ? '.ok' : '.on'),
          h('i', icon('check')),
          done ? `${p.need} of ${p.need} confirmations` : `Confirmations: ${p.conf} of ${p.need}`,
        ),
        h('li' + (done ? '.ok' : ''), h('i', icon('check')), done ? 'In your balance' : 'Added to your balance'),
      ),
      done &&
        h(
          'div.two',
          h('button.btn.red.tall', { type: 'button', onclick: () => d.close() }, 'Start playing'),
          h('button.btn.tall', { type: 'button', onclick: () => show('deposit', (paying = null)) }, 'Deposit again'),
        ),
    ];
  }
  const tabs = seg(
    [
      ['coins', 'Balance'],
      ['deposit', 'Deposit'],
      ['withdraw', 'Withdraw'],
      ['swap', 'Swap'],
      ['vault', 'Vault'],
      ['activity', 'History'],
    ],
    start,
    v => show(v),
    '.scroll',
  );
  show(start);
  const d = dialog('Wallet', 'wallet', [tabs, box]);
  d.classList.add('walletbox');
  d.update = p => {
    if (at === 'deposit' && paying?.code === p.code) show('deposit', p);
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

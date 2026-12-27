import { store, session, cents } from './store.js';
import * as E from './engine.js';
import { $, h, fill, icon, money, usd, amt, coin, times, val, dialog, field, seg, toggle, toast, chart } from './ui.js';
import { COINS, START, coinById, inCoin } from './coins.js';
import { sfx } from './sound.js';
import { GAMES, TABLES, byId } from './games/index.js';
import { rank } from './vip.js';
import { span } from './rewards.js';

/** The demo wallet. It says so on every screen: these balances aren't money and can't leave the site. */
export function wallet(start = 'coins') {
  const box = h('div.stack'),
    row = c =>
      h(
        'button.wrow' + (c.id === store.state.coin ? '.on' : ''),
        {
          type: 'button',
          'aria-pressed': String(c.id === store.state.coin),
          onclick: () => {
            if (!store.use(c.id)) return toast('Finish your open bet first');
            sfx('chip');
            show('coins');
          },
        },
        coin(c.id),
        h('span', h('b', c.sym), h('small', c.name)),
        h('span.r', h('b', inCoin(store.held(c.id), c.id)), h('small', usd(store.held(c.id)))),
      );
  const views = {
    coins() {
      const left = store.dailyIn(),
        daily = rank().daily,
        total = store.total(),
        short = Math.max(0, cents(START - total));
      return [
        h(
          'div.wtotal',
          h('span.demo', 'Demo balance'),
          h('b', usd(total)),
          h('small', `${inCoin(total, 'btc')} BTC at demo rates`),
        ),
        h('div.wlist', { role: 'group', 'aria-label': 'Coin in play' }, COINS.map(row)),
        h(
          'div.two',
          h(
            'button.btn.red.tall',
            {
              type: 'button',
              disabled: left > 0,
              onclick: () => {
                const n = store.claimDaily(daily);
                if (n) {
                  sfx('win');
                  toast(`${usd(n)} in demo coins added`);
                }
                show('coins');
              },
            },
            left ? `Next drop in ${span(left)}` : `Claim ${usd(daily)}`,
          ),
          h(
            'button.btn.tall',
            {
              type: 'button',
              disabled: !short,
              onclick: () => {
                toast(`${usd(store.refill())} in demo coins added`);
                show('coins');
              },
            },
            short ? 'Free top-up' : 'Wallet is full',
          ),
        ),
        toggle('Show amounts in coins', store.state.set.unit === 'coin', v => {
          store.set('unit', v ? 'coin' : 'usd');
          show('coins');
        }),
        h(
          'p.mute',
          'Demo coins are for playing here only. They have no real value and can’t be bought, deposited or withdrawn. Rates are a fixed snapshot from 27 December 2026.',
        ),
      ];
    },
    swap() {
      let from = store.state.coin,
        to = from === 'btc' ? 'eth' : 'btc';
      const pick = (v, f) =>
          h(
            'select.in',
            {
              onchange: e => {
                f(e.target.value);
                paint();
              },
            },
            COINS.map(c => h('option', { value: c.id, selected: c.id === v }, `${c.sym} (${usd(store.held(c.id))})`)),
          ),
        amount = h('input.in', {
          type: 'number',
          inputmode: 'decimal',
          min: 0.01,
          step: 'any',
          placeholder: '0.00',
          oninput: () => paint(),
        }),
        get = h('div.wget'),
        go = h(
          'button.btn.red.tall',
          {
            type: 'button',
            onclick: () => {
              if (store.swap(from, to, +amount.value)) {
                sfx('cash');
                toast(`Swapped ${usd(+amount.value)} of ${coinById[from].sym} into ${coinById[to].sym}`);
                show('coins');
              } else toast(store.state.open ? 'Finish your open bet first' : 'You don’t have that much to swap');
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
            }),
          ),
          field(
            'To',
            pick(to, v => {
              to = v;
            }),
          ),
        ),
        field(
          'Amount in demo dollars',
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
        h('p.mute', 'Swaps are free and use the demo rates.'),
      ];
    },
  };
  const tabs = seg(
      [
        ['coins', 'Balances'],
        ['swap', 'Swap'],
      ],
      start,
      v => show(v),
    ),
    show = v => {
      tabs.pick(v);
      fill(box, views[v]());
    };
  show(start);
  return dialog('Demo wallet', 'coinflip', [tabs, box]);
}
export function stats(float) {
  const make = () => {
    const net = cents(session.back - session.staked),
      b = (k, v, c = '') => h('div', h('small', k), h('b' + c, v));
    return [
      chart(session.line),
      h(
        'div.stats',
        b('Profit', (net > 0 ? '+' : net < 0 ? '−' : '') + usd(Math.abs(net)), net > 0 ? '.up' : ''),
        b('Wagered', usd(session.staked)),
        b('Rounds', money(session.rounds)),
        b('Time', `${Math.floor((Date.now() - session.since) / 6e4)} min`),
      ),
    ];
  };
  if (!float) return dialog('Session stats', 'chart', make());
  const old = $('.float');
  if (old) return old.shut();
  const body = h('div', { style: 'display:grid;gap:10px' }, make()),
    off = store.on(k => {
      if (k === 'round') fill(body, make());
    });
  const f = h(
    'section.float',
    { 'aria-label': 'Live stats' },
    h(
      'header',
      'Live stats',
      h('button.ib', { type: 'button', 'aria-label': 'Close', onclick: () => f.shut() }, icon('close')),
    ),
    body,
  );
  f.shut = () => {
    off();
    f.remove();
  };
  (document.fullscreenElement || document.body).append(f);
}
export function settings(onSlim) {
  const s = store.state.set;
  let sure = false;
  const d = dialog('Settings', 'gear', [
    h(
      'div',
      toggle('Sound', s.sound, v => {
        store.set('sound', v);
        sfx('tap');
      }),
      toggle('Fast play', s.fast, v => store.set('fast', v)),
      toggle('Show amounts in coins', s.unit === 'coin', v => store.set('unit', v ? 'coin' : 'usd')),
    ),
    h('a.btn', { href: '#/lab', onclick: () => d.close() }, icon('flask'), 'Open the test lab'),
    h(
      'button.btn',
      {
        type: 'button',
        onclick: e => {
          if (!sure) {
            sure = true;
            e.currentTarget.textContent = 'This clears your wallet and bets. Press again to confirm';
            return;
          }
          store.wipe();
          d.close();
          toast(`Started over with ${usd(START)}`);
        },
      },
      'Start over',
    ),
  ]);
}
export function hotkeys(extra = {}) {
  const k = [
    ['Space', 'Bet, roll, drop or cash out'],
    ['Q', 'Halve the bet'],
    ['W', 'Double the bet'],
    ...Object.entries(extra).map(([a, [t]]) => [a.toUpperCase(), t]),
  ];
  dialog(
    'Hotkeys',
    'keys',
    h(
      'div.keys',
      k.map(([a, b]) => [h('kbd', a), h('span', b)]),
    ),
  );
}

export function fairness(start = 'seeds', pre = {}) {
  const box = h('div', { style: 'display:grid;gap:16px' }),
    ro = v => h('input.in', { value: v, readonly: true });
  const views = {
    seeds() {
      const s = store.state,
        next = h('input.in', { maxlength: 40, placeholder: 'Leave empty for a random one' });
      return [
        h(
          'p',
          'Each result comes from a server seed, your client seed and the bet number, mixed with HMAC-SHA256. You see the server seed’s hash first. Rotate your seeds to reveal it and check every bet made with it.',
        ),
        h('div.f', h('span', 'Server seed (hashed)'), h('code.code', store.hash())),
        h('div.two', field('Client seed', ro(s.client)), field('Bets with this pair', ro(s.nonce))),
        field('New client seed', next),
        h(
          'button.btn.red',
          {
            type: 'button',
            onclick: () => {
              if (store.rotate(next.value)) {
                toast('Seeds rotated');
                show('seeds');
              } else toast('Finish your open bet first');
            },
          },
          'Rotate seeds',
        ),
        s.old[0] && h('div.f', h('span', 'Previous server seed'), h('code.code', s.old[0].server)),
        h(
          'p.mute',
          'This site has no server, so both seeds are made and kept on your device. A real-money casino must keep the secret seed on its own server.',
        ),
      ];
    },
    verify() {
      const sv = h('input.in', { value: pre.s || '' }),
        cl = h('input.in', { value: pre.c || '' }),
        n = h('input.in', { type: 'number', min: 1, value: pre.n || 1 }),
        g = h(
          'select.in',
          GAMES.map(x => h('option', { value: x.id }, x.name)),
        ),
        p = h('input.in', { type: 'number' }),
        pf = field('Rows', p),
        out = h('div', { 'aria-live': 'polite', style: 'display:grid;gap:12px' });
      g.value = pre.g || 'dice';
      const sync = () => {
        const q = byId[g.value].param;
        pf.style.visibility = q ? '' : 'hidden';
        if (q) {
          pf.firstChild.textContent = q[0];
          p.value = q[1];
        }
      };
      g.addEventListener('change', sync);
      sync();
      const run = () =>
        fill(
          out,
          sv.value.trim() && cl.value
            ? [
                h(
                  'div.stats',
                  h(
                    'div',
                    h('small', 'Result'),
                    h('b', byId[g.value].replay(E.stream(sv.value.trim(), cl.value, +n.value), +p.value)),
                  ),
                ),
                h('div.f', h('span', 'Hash of this server seed'), h('code.code', E.sha256hex(sv.value.trim()))),
              ]
            : h('p', 'Fill in both seeds first.'),
        );
      if (pre.s) run();
      return [
        field('Server seed', sv),
        h('div.two', field('Client seed', cl), field('Bet number', n)),
        h('div.two', field('Game', g), pf),
        h('button.btn.red', { type: 'button', onclick: run }, 'Verify'),
        out,
      ];
    },
    edge: () => [
      h(
        'p',
        'The house edge is the share of each bet a game keeps on average. These figures are checked by the test script that ships with the code.',
      ),
      h(
        'div.tiers',
        GAMES.map(g => h('div', h('img.thumb', { src: `img/n-${g.id}.webp`, alt: '' }), g.name, h('small', g.edge))),
      ),
    ],
  };
  const tabs = seg(
      [
        ['seeds', 'Seeds'],
        ['verify', 'Verify'],
        ['edge', 'House edge'],
      ],
      start,
      v => show(v),
    ),
    show = v => {
      tabs.pick(v);
      fill(box, views[v]());
    };
  show(start);
  dialog('Provably fair', 'shield', [tabs, box]);
}
/** Quick search: Ctrl K, / or the Search buttons. */
export function search() {
  const q = h('input', {
      type: 'search',
      placeholder: 'Search games',
      'aria-label': 'Search games',
      autocomplete: 'off',
    }),
    out = h('div.found'),
    go = id => {
      d.close();
      location.hash = '#/' + id;
    };
  const all = [
    ...GAMES.map(g => ({ name: g.name, sub: `${g.rtp} return`, bk: 'n-' + g.id, to: g.id })),
    ...TABLES.map(t => ({
      name: t.name,
      sub: `${usd(t.min)} to ${usd(t.max)}`,
      bk: 't-' + t.look,
      to: `${t.game}/${t.id}`,
    })),
    { name: 'Rewards and ranks', sub: 'Daily drop, rakeback, challenges', ic: 'gift', to: 'rewards' },
    { name: 'Test lab', sub: 'Check odds, sounds and speed', ic: 'flask', to: 'lab' },
  ];
  const paint = () => {
    const k = q.value.trim().toLowerCase(),
      l = all.filter(x => x.name.toLowerCase().includes(k));
    fill(
      out,
      l.length
        ? l.map(x =>
            h(
              'button',
              { type: 'button', onclick: () => go(x.to) },
              x.ic ? h('span.gi', icon(x.ic)) : h('img.mini', { src: `img/${x.bk}.webp`, alt: '', loading: 'lazy' }),
              h('span', h('b', x.name), h('small', x.sub)),
            ),
          )
        : h('p.mute', `Nothing matches “${q.value.trim()}”.`),
    );
  };
  const d = dialog(
    'Search',
    'search',
    [
      h('div.search.lone', icon('search'), q),
      out,
      h(
        'button.btn',
        { type: 'button', onclick: () => go(GAMES[(Math.random() * GAMES.length) | 0].id) },
        icon('shuffle'),
        'Random game',
      ),
    ],
    true,
  );
  q.addEventListener('input', paint);
  q.addEventListener('keydown', e => {
    if (e.key === 'Enter') $('button', out)?.click();
  });
  paint();
  q.focus();
}
export function betInfo(r) {
  const g = byId[r.g],
    s = store.seedFor(r.h),
    d = dialog(`${g.name} bet`, g.id, [
      h('p', r.note + '.'),
      h(
        'div.stats',
        h('div', h('small', 'Bet'), h('b', val(r.b, r.k))),
        h('div', h('small', 'Multiplier'), h('b', times(r.p / r.b))),
        h('div', h('small', 'Payout'), h('b' + (r.p > r.b ? '.up' : ''), val(r.p, r.k))),
      ),
      h('div.f', h('span', 'Server seed hash'), h('code.code', r.h)),
      h(
        'div.two',
        h('div.f', h('span', 'Client seed'), h('code.code', r.c)),
        h('div.f', h('span', 'Bet number'), h('code.code', r.n)),
      ),
      s
        ? h(
            'button.btn.red',
            {
              type: 'button',
              onclick: () => {
                d.close();
                fairness('verify', { s, c: r.c, n: r.n, g: r.g });
              },
            },
            'Verify this bet',
          )
        : h('p.mute', 'Rotate your seeds in Provably fair to reveal the server seed and verify this bet.'),
    ]);
}

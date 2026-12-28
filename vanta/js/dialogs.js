/* Pop-ups: stats, settings, hotkeys, fairness, search and bet details. */
import { api } from './api.js';
import { store, session, cents } from './store.js';
import * as E from './core/engine.js';
import { replay } from './core/games.js';
import { $, h, fill, icon, money, usd, times, val, dialog, field, seg, toggle, toast, chart } from './ui.js';
import { sfx } from './sound.js';
import { GAMES, LIVE, TABLES, byId } from './games/index.js';
export { wallet } from './wallet.js';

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
export function settings() {
  const s = store.state.set;
  let sure = false;
  const d = dialog('Settings', 'gear', [
    h(
      'div',
      toggle('Sound', s.sound, v => {
        store.set('sound', v);
        sfx('tap');
      }),
      store.policy.fast && toggle('Fast play', s.fast, v => store.set('fast', v)),
      toggle('Show amounts in coins', s.unit === 'coin', v => store.set('unit', v ? 'coin' : 'usd')),
    ),
    h('a.btn', { href: '#/account/safer', onclick: () => d.close() }, icon('pause'), 'Safer play'),
    h('a.btn', { href: '#/lab', onclick: () => d.close() }, icon('flask'), 'Open the test lab'),
    !store.online &&
      h(
        'button.btn',
        {
          type: 'button',
          onclick: async e => {
            const b = e.currentTarget;
            if (!sure) {
              sure = true;
              b.textContent = 'This clears your wallet and bets. Press again to confirm';
              return;
            }
            try {
              await api.post('wipe');
              await store.load();
              d.close();
              toast('Started over');
            } catch (x) {
              toast(x.message);
            }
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

/** Seeds, a checker that replays any bet, and every game's edge. */
export function fairness(start = 'seeds', bet = null) {
  if (!store.ready) start = start === 'seeds' ? 'edge' : start;
  const box = h('div.stack');
  const ro = v => h('input.in', { value: v, readonly: true });
  const hash = (label, v) => h('div.f', h('span', label), h('code.code', v));
  const views = {
    seeds() {
      const s = store.fair;
      const next = h('input.in', { maxlength: 40, placeholder: 'Leave empty for a random one' });
      const turn = async e => {
        e.currentTarget.disabled = true;
        try {
          await store.rotate(next.value);
          toast('Seeds rotated. The last one is revealed below');
        } catch (x) {
          toast(x.message);
        }
        show('seeds');
      };
      return [
        h(
          'p',
          'Every result comes from a server seed, your client seed and the bet number, mixed with HMAC-SHA256. You see the hash of the server seed before you bet, so it can’t be swapped. Rotate your seeds to reveal it and check every bet made with it.',
        ),
        hash('Server seed in play, hashed', s.hash),
        h('div.two', field('Client seed', ro(s.client)), field('Bets with this pair', ro(s.nonce))),
        hash('Next server seed, hashed', s.next),
        field('Your next client seed', next),
        h('button.btn.red', { type: 'button', onclick: turn }, 'Rotate seeds'),
        s.old[0] && h('div.f', h('span', 'Last server seed, revealed'), h('code.code', s.old[0].server)),
        h(
          'p.mute',
          store.online
            ? 'The server seed is made and kept, encrypted, on Vanta’s server until you rotate it. This method hasn’t been checked by an outside test house.'
            : 'This copy of Vanta has no server, so both seeds are made and kept on your device.',
        ),
      ];
    },
    verify() {
      const b = bet || {};
      const sv = h('input.in', { value: b.seed || '', spellcheck: 'false' });
      const cl = h('input.in', { value: b.c || '', spellcheck: 'false' });
      const n = h('input.in', { type: 'number', min: 1, value: b.n || 1 });
      const g = h(
        'select.in',
        GAMES.map(x => h('option', { value: x.id }, x.name)),
      );
      const p = h('input.in', { type: 'number' });
      const extra = field('Rows', p);
      const out = h('div.stack', { 'aria-live': 'polite' });
      g.value = b.g || 'dice';
      const sync = () => {
        const q = byId[g.value].param;
        extra.style.visibility = q && !bet ? '' : 'hidden';
        if (q) {
          extra.firstChild.textContent = q[0];
          p.value = q[1];
        }
      };
      g.addEventListener('change', sync);
      sync();
      const run = () => {
        const seed = sv.value.trim();
        if (!seed || !cl.value) return fill(out, h('p', 'Fill in both seeds first.'));
        const own = E.sha256hex(seed);
        if (b.params && g.value === b.g) {
          // a real bet: play the whole round again, moves and all, and compare
          const r = replay({
            game: b.g,
            params: b.params,
            stake: b.first,
            server: seed,
            client: cl.value,
            nonce: +n.value,
            moves: b.moves,
          });
          const ok = own === b.h && r.over && r.pay === Math.round(b.p * 100) && r.note === b.note;
          return fill(
            out,
            h(
              'p.verdict' + (ok ? '.ok' : '.bad'),
              icon(ok ? 'check' : 'close'),
              ok
                ? 'It matches. The seed is the one you were shown, and the round plays out the same.'
                : 'This doesn’t match the bet.',
            ),
            h(
              'div.stats',
              h('div', h('small', 'Result'), h('b', r.note)),
              h('div', h('small', 'Payout'), h('b', usd(r.pay / 100))),
            ),
            hash('Hash of this server seed', own),
          );
        }
        fill(
          out,
          // a live round nobody here bet on: check the seed against the hash that was on show
          b.h &&
            h(
              'p.verdict' + (own === b.h ? '.ok' : '.bad'),
              icon(own === b.h ? 'check' : 'close'),
              own === b.h
                ? 'It matches. This is the seed whose hash was on show before the betting closed.'
                : 'This isn’t the seed whose hash was on show.',
            ),
          h(
            'div.stats',
            h('div', h('small', 'Result'), h('b', byId[g.value].replay(E.stream(seed, cl.value, +n.value), +p.value))),
          ),
          hash('Hash of this server seed', own),
        );
      };
      if (b.seed) run();
      return [
        field('Server seed', sv),
        h('div.two', field('Client seed', cl), field('Bet number', n)),
        h('div.two', field('Game', g), extra),
        h('button.btn.red', { type: 'button', onclick: run }, 'Verify'),
        out,
      ];
    },
    edge: () => [
      h(
        'p',
        'The house edge is the share of each bet a game keeps on average. These figures come from Vanta’s own tests, which ship with the code. No outside test house has checked them.',
      ),
      h(
        'div.tiers',
        GAMES.map(g => h('div', h('img.thumb', { src: `img/n-${g.id}.webp`, alt: '' }), g.name, h('small', g.edge))),
      ),
    ],
  };
  const tabs = seg(
    [...(store.ready ? [['seeds', 'Seeds']] : []), ['verify', 'Verify'], ['edge', 'House edge']],
    start,
    v => show(v),
  );
  const show = v => {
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
    ...LIVE.map(t => ({
      name: t.name,
      sub: `With ${t.host}, virtual dealer`,
      bk: 'live-' + t.dealer,
      to: 'live/' + t.id.slice(5),
    })),
    ...TABLES.map(t => ({
      name: t.name,
      sub: `${usd(t.min)} to ${usd(t.max)}`,
      bk: 't-' + t.look,
      to: `${t.game}/${t.id}`,
    })),
    { name: 'Rewards and ranks', sub: 'Daily drop, rakeback, challenges', ic: 'gift', to: 'rewards' },
    { name: 'Your account', sub: 'Balance, bets, limits and security', ic: 'user', to: 'account' },
    { name: 'Safer play', sub: 'Limits, breaks and self-exclusion', ic: 'pause', to: 'account/safer' },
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
/** One bet in full, and the way to check it. */
export function betInfo(r) {
  const g = byId[r.g];
  const money2 = v => (r.race ? money(v) : val(v, r.k));
  const check = async e => {
    e.currentTarget.disabled = true;
    try {
      let seed = r.seed ? { server: r.seed } : store.fair.old.find(o => o.hash === r.h);
      if (!seed && store.fair.hash === r.h) {
        await store.rotate();
        seed = store.fair.old.find(o => o.hash === r.h);
      }
      if (!seed) throw new Error('That seed was revealed too long ago to look up here');
      d.close();
      fairness('verify', { ...r, seed: seed.server });
    } catch (x) {
      toast(x.message);
      e.target.disabled = false;
    }
  };
  const d = dialog(`${g.name} bet`, g.id, [
    h('p', r.note + '.'),
    h(
      'div.stats',
      h('div', h('small', 'Bet'), h('b', money2(r.b))),
      h('div', h('small', 'Multiplier'), h('b', times(r.p / r.b))),
      h('div', h('small', 'Payout'), h('b' + (r.p > r.b ? '.up' : ''), money2(r.p))),
    ),
    h('div.f', h('span', 'Server seed hash'), h('code.code', r.h)),
    h(
      'div.two',
      h('div.f', h('span', 'Client seed'), h('code.code', r.c)),
      h('div.f', h('span', 'Bet number'), h('code.code', r.n)),
    ),
    h(
      'button.btn.red',
      { type: 'button', onclick: check },
      r.sealed ? 'Reveal the seed and verify' : 'Verify this bet',
    ),
    r.sealed && h('p.mute', 'This rotates your seeds. Your next bets use a new pair.'),
  ]);
}

/* Football: real matches, prices, the bet slip, the player's bets and the latest scores. */
import { store } from './store.js';
import { $, h, fill, icon, usd, toast, seg, dialog } from './ui.js';
import { once } from './api.js';
import { sfx } from './sound.js';
import { account } from './social.js';
import { reminder } from './safer.js';
import { wallet } from './dialogs.js';
import { LEAGUES, MOST_BETS, MOST_LEGS, SOURCE, pickName, returns } from './core/football.js';

const MARKETS = [
  ['1x2', 'Result', ['h', 'd', 'a'], ['1', 'X', '2']],
  ['goals', 'Goals', ['o', 'u'], ['Over 2.5', 'Under 2.5']],
  ['both', 'Both score', ['y', 'n'], ['Yes', 'No']],
];
const odds = p => (p / 100).toFixed(2);
const cents = x => Math.round((x + Number.EPSILON) * 100);
const day = t => {
  const d = new Date(t);
  const from = x => new Date(x).setHours(0, 0, 0, 0);
  const away = Math.round((from(d) - from(Date.now())) / 864e5);
  if (away === 0) return 'Today';
  if (away === 1) return 'Tomorrow';
  if (away === -1) return 'Yesterday';
  return d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
};
const clock = t => new Date(t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
const NAMES = { W: 'won', D: 'drew', L: 'lost' };
const form = f =>
  f &&
  h(
    'span.form',
    { role: 'img', 'aria-label': `Last ${f.length}: ${[...f].map(x => NAMES[x]).join(', ')}` },
    [...f].map(x => h('i.' + x.toLowerCase())),
  );

/* The slip outlives the page, so looking at a game doesn't empty it. */
let picks = []; // { m, k, p, home, away, t }
let mode = 'single';
let each = 5;
let market = '1x2';
let league = 'pl';

export function footballPage(sub) {
  let gone = false;
  let tab = ['bets', 'scores', 'table'].includes(sub) ? sub : 'matches';
  let data = null;
  let sending = false;
  let last = {}; // the key of the slip sent last, used again if nobody knows whether it arrived
  const board = h('div.fb-board');
  const panel = h('div.fb-slip');
  const bar = h('button.fb-bar', { type: 'button', onclick: () => sheet() });
  const side = h('aside.fb-side', { 'aria-label': 'Bet slip' });
  const wide = matchMedia('(min-width:1100px)');
  const leagues = seg(
    Object.entries(LEAGUES),
    league,
    v => {
      league = v;
      load();
    },
    '.fb-leagues',
  );
  const tabs = seg(
    [
      ['matches', 'Matches'],
      ['bets', 'My bets'],
      ['scores', 'Scores'],
      ['table', 'Table'],
    ],
    tab,
    v => {
      tab = v;
      history.replaceState(null, '', '#/football' + (v === 'matches' ? '' : '/' + v));
      load();
    },
  );
  $('#main').append(
    h(
      'section.fb',
      h(
        'header.fb-top',
        h('img', { src: 'img/hero-football.webp', alt: '', fetchpriority: 'high' }),
        h('div', h('h1', 'Football'), h('p', 'Real matches, settled on the real final score.')),
      ),
      h('div.fb-nav', tabs, leagues),
      h('div.fb-cols', board, side),
    ),
    bar,
  );

  // ---- the board ----
  const has = (m, k) => picks.some(x => x.m === m && x.k === k);
  function price(m, k, label) {
    const p = m.odds?.[k];
    return h(
      'button.odd' + (has(m.id, k) ? '.on' : ''),
      {
        type: 'button',
        disabled: !p,
        'data-pick': m.id + k,
        'aria-pressed': String(has(m.id, k)),
        'aria-label': p ? `${label} ${odds(p)}, ${pickName(k, m)}, ${m.home} v ${m.away}` : `${label} –, no price yet`,
        onclick: () => toggle(m, k),
      },
      h('small', label),
      ' ',
      h('b', p ? odds(p) : '–'),
    );
  }
  const row = m =>
    h(
      'li.fb-m',
      h('time', { datetime: new Date(m.t).toISOString() }, clock(m.t)),
      h('div.fb-names', h('span', m.home, form(m.form?.[0])), h('span', m.away, form(m.form?.[1]))),
      MARKETS.map(([id, , ks, labels]) =>
        h(
          `div.fb-odds.m-${id}`,
          ks.map((k, i) => price(m, k, labels[i])),
        ),
      ),
    );
  const scored = m =>
    h(
      'li.fb-m.over',
      h('time', { datetime: new Date(m.t).toISOString() }, clock(m.t)),
      h('div.fb-names', h('span', m.home), h('span', m.away)),
      m.score
        ? h('div.fb-score', h('b', m.score[0]), h('b', m.score[1]))
        : h('div.fb-wait', 'Waiting for the final score'),
    );
  function byDay(list, draw) {
    const out = [];
    let last = '';
    for (const m of list) {
      const d = day(m.t);
      if (d !== last)
        out.push(
          h(
            'section',
            h(
              'div.fb-h',
              h('h2', d),
              draw === row && MARKETS.map(([id, name]) => h(`span.m-${id}`, { 'aria-hidden': 'true' }, name)),
            ),
            h('ul'),
          ),
        );
      last = d;
      out.at(-1).lastChild.append(draw(m));
    }
    return out;
  }
  const note = () =>
    h(
      'p.fb-note',
      'Fixtures and scores: ',
      h('a', { href: SOURCE.url, rel: 'noopener', target: '_blank' }, SOURCE.name),
      ', under the ',
      h('a', { href: 'https://opendatacommons.org/licenses/odbl/', rel: 'noopener', target: '_blank' }, 'ODbL'),
      data?.read ? `, checked at ${clock(data.read)}. ` : '. ',
      'The prices are Vanta’s own, worked out from real results this season and last. They don’t know about injuries or team news. Bets close at kick-off and are paid on the score after 90 minutes. If a match isn’t played within two weeks, the stake goes back.',
    );
  const empty = (title, text, ...more) => h('div.none', h('b', title), text, ...more);
  function paint() {
    if (gone) return;
    leagues.hidden = tab === 'bets';
    if (tab === 'bets') return;
    const now = Date.now();
    if (!data)
      return fill(
        board,
        h(
          'div.fb-load',
          { 'aria-label': 'Loading' },
          Array.from({ length: 6 }, () => h('i')),
        ),
      );
    if (!data.list.length)
      return fill(
        board,
        empty(
          'The fixtures didn’t load',
          `They come from ${SOURCE.name}, which can’t be reached right now.`,
          h('button.btn', { type: 'button', onclick: () => load() }, 'Try again'),
        ),
      );
    if (tab === 'table')
      return fill(
        board,
        h(
          'table.tbl.fb-table',
          h('caption', `${LEAGUES[league]} table`),
          h(
            'thead',
            h(
              'tr',
              h('th', 'Team'),
              [
                ['P', 'Played'],
                ['W', 'Won', 'opt'],
                ['D', 'Drawn', 'opt'],
                ['L', 'Lost', 'opt'],
                ['GD', 'Goal difference'],
                ['Pts', 'Points'],
              ].map(([x, full, opt]) => h('th.n' + (opt ? '.' + opt : ''), h('abbr', { title: full }, x))),
            ),
          ),
          h(
            'tbody',
            data.table.map((r, i) =>
              h(
                'tr',
                h('th', { scope: 'row' }, h('i', String(i + 1)), r.name),
                h('td.n', String(r.p)),
                h('td.n.opt', String(r.w)),
                h('td.n.opt', String(r.d)),
                h('td.n.opt', String(r.l)),
                h('td.n', (r.gf > r.ga ? '+' : r.gf < r.ga ? '−' : '') + Math.abs(r.gf - r.ga)),
                h('td.n', h('b', String(r.pts))),
              ),
            ),
          ),
        ),
        h('p.fb-note', 'Worked out from the final scores. Points taken off by a league aren’t included.'),
      );
    if (tab === 'scores') {
      const l = data.list.filter(m => m.t <= now).reverse();
      return fill(
        board,
        l.length
          ? byDay(l, scored)
          : empty(`No ${LEAGUES[league]} matches this past week`, 'Scores from the last seven days show up here.'),
        note(),
      );
    }
    const l = data.list.filter(m => m.t > now);
    fill(
      board,
      !data.open && h('p.fb-warn', 'Betting is paused until newer fixtures load.'),
      h(
        'div.fb-market',
        seg(
          MARKETS.map(([id, name]) => [id, name]),
          market,
          v => {
            market = v;
            board.dataset.market = v;
          },
        ),
      ),
      l.length ? byDay(l, row) : empty(`No ${LEAGUES[league]} matches in the next four weeks`, 'Try another league.'),
      note(),
    );
    board.dataset.market = market;
  }

  // ---- the player's bets ----
  const STATE = { open: 'Open', won: 'Won', lost: 'Lost', void: 'Returned' };
  const bet = b =>
    h(
      `li.fb-bet.${b.state}`,
      h(
        'div.fb-bet-h',
        h('b', b.legs.length > 1 ? `Accumulator of ${b.legs.length}` : 'Single'),
        h('span.fb-state', STATE[b.state]),
      ),
      h(
        'ul',
        b.legs.map(l =>
          h(
            'li' + (l.state ? '.' + l.state : ''),
            h(
              'div',
              h('b', pickName(l.k, l)),
              h('small', `${l.home} v ${l.away}`),
              h(
                'small',
                l.score
                  ? `Final score ${l.score[0]}–${l.score[1]}`
                  : l.state === 'void'
                    ? 'Not played'
                    : l.t > Date.now()
                      ? `${day(l.t)}, ${clock(l.t)}`
                      : 'Kicked off. Waiting for the final score',
              ),
            ),
            h('strong', odds(l.p)),
          ),
        ),
      ),
      h(
        'div.fb-bet-f',
        h('span', 'Stake ', h('b', usd(b.stake / 100))),
        b.state === 'open'
          ? h('span', 'Could return ', h('b', usd(b.most / 100)))
          : h('span', 'Returned ', h('b', usd(b.pay / 100))),
        h('small', b.coin.toUpperCase()),
      ),
    );
  async function mine() {
    if (!store.ready)
      return fill(
        board,
        empty(
          'Sign in to see your bets',
          'They stay on your account.',
          h('button.btn.red', { type: 'button', onclick: () => account('login') }, 'Sign in'),
        ),
      );
    fill(
      board,
      h(
        'div.fb-load',
        { 'aria-label': 'Loading' },
        Array.from({ length: 3 }, () => h('i.tall')),
      ),
    );
    const list = h('ul.fb-bets');
    const more = h('button.btn', { type: 'button', hidden: true, onclick: () => next(+more.dataset.at) }, 'Show more');
    const next = async before => {
      const x = await store.slips(before);
      list.append(...x.list.map(bet));
      more.hidden = !x.more;
      more.dataset.at = x.more || '';
      return x.list.length;
    };
    const n = await next();
    if (gone || tab !== 'bets') return;
    fill(
      board,
      n
        ? [list, more]
        : empty(
            'No football bets yet',
            'Tap a price to add it to your slip.',
            h(
              'button.btn',
              {
                type: 'button',
                onclick: () => {
                  tab = 'matches';
                  tabs.pick(tab);
                  load();
                },
              },
              'See the matches',
            ),
          ),
    );
  }

  // ---- the slip ----
  const clash = () => new Set(picks.map(x => x.m)).size < picks.length;
  const bets = () => {
    const legs = picks.map(({ m, k, p }) => ({ m, k, p }));
    return mode === 'acca' ? [{ legs, stake: each }] : legs.map(l => ({ legs: [l], stake: each }));
  };
  function toggle(m, k) {
    if (sending) return;
    if (has(m.id, k)) picks = picks.filter(x => x.m !== m.id || x.k !== k);
    else if (picks.length >= MOST_BETS) return toast(`A slip holds up to ${MOST_BETS} bets`);
    else picks.push({ m: m.id, k, p: m.odds[k], home: m.home, away: m.away, t: m.t });
    sfx('chip');
    marks();
    slip();
  }
  /** Shows which prices are on the slip without redrawing the board. */
  const marks = () =>
    board.querySelectorAll('[data-pick]').forEach(b => {
      const on = picks.some(x => x.m + x.k === b.dataset.pick);
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', on);
    });
  const input = h('input.in', {
    type: 'number',
    inputmode: 'decimal',
    min: 0.1,
    step: 0.01,
    value: each,
    oninput: () => {
      each = +input.value || 0;
      sums();
    },
  });
  const totals = h('div.fb-sum', { 'aria-live': 'polite' });
  const go = h('button.btn.red.tall', { type: 'button', onclick: () => place() }, 'Place bet');
  const label = h('span');
  function sums() {
    const bad = mode === 'acca' && clash();
    const n = mode === 'acca' ? 1 : picks.length;
    const total = cents(each) * n;
    const backs = bets().map(b =>
      returns(
        cents(b.stake),
        b.legs.map(l => l.p),
      ),
    );
    // two bets on one match often can't both win, so the total is only promised where it can happen
    const back = backs.reduce((a, b) => a + b, 0);
    fill(label, mode === 'acca' || n < 2 ? 'Stake' : 'Stake on each');
    fill(
      totals,
      bad
        ? h('p.sl-warn', 'An accumulator takes one bet from each match. Remove one, or place them as singles.')
        : [
            mode === 'acca' &&
              h('div', h('span', 'Combined price'), h('b', picks.reduce((a, x) => a * (x.p / 100), 1).toFixed(2))),
            n > 1 && h('div', h('span', 'Total stake'), h('b', usd(total / 100))),
            (n < 2 || !clash()) &&
              h('div', h('span', n > 1 ? 'If they all win' : 'Returns if it wins'), h('b', usd(back / 100))),
          ],
    );
    go.disabled = sending || bad || !(cents(each) >= 10);
    fill(go, sending ? 'Placing your bet' : store.ready ? `Place ${n > 1 ? n + ' bets' : 'bet'}` : 'Sign in to bet');
    fill(
      bar,
      h('b', picks.length),
      h('span', picks.length === 1 ? 'Bet on your slip' : 'Bets on your slip'),
      h('strong', 'Open slip'),
    );
  }
  const how = seg(
    [
      ['single', 'Singles'],
      ['acca', 'Accumulator'],
    ],
    mode,
    v => {
      mode = v;
      sums();
    },
  );
  function slip() {
    if (picks.length < 2 && mode === 'acca') how.pick((mode = 'single'));
    bar.hidden = !picks.length || wide.matches;
    document.body.classList.toggle('has-slip', !bar.hidden);
    how.hidden = picks.length < 2;
    if (mode === 'acca' && picks.length > MOST_LEGS) mode = 'single';
    if (!picks.length) {
      $('dialog.fb-sheet')?.shut();
      return fill(
        panel,
        h('div.fb-empty', icon('football'), h('b', 'Your slip is empty'), 'Tap a price to add a bet.'),
      );
    }
    fill(
      panel,
      how,
      h(
        'ul.sl-list',
        picks.map(x =>
          h(
            'li' + (x.moved ? '.moved' : x.shut ? '.lost' : ''),
            h(
              'div',
              h('b', pickName(x.k, x)),
              h('small', `${x.home} v ${x.away}`),
              x.moved && h('small.up', `Price changed from ${odds(x.moved)}`),
              x.shut && h('small', 'No longer open. Remove it'),
            ),
            h('strong', odds(x.p)),
            h(
              'button.ib',
              {
                type: 'button',
                'aria-label': `Remove ${pickName(x.k, x)}`,
                disabled: sending,
                onclick: () => {
                  picks = picks.filter(y => y !== x);
                  marks();
                  slip();
                },
              },
              icon('close'),
            ),
          ),
        ),
      ),
      h('label.f', h('span', label, h('b', `${usd(store.state.balance)} available`)), input),
      h(
        'div.fb-quick',
        [1, 5, 20, 100].map(v =>
          h(
            'button',
            {
              type: 'button',
              onclick: () => {
                input.value = each = v;
                sums();
              },
            },
            usd(v),
          ),
        ),
      ),
      totals,
      go,
      h('small.fb-test', `Paid with ${store.online ? 'test' : 'demo'} money. It has no cash value.`),
    );
    sums();
  }
  function sheet() {
    const d = dialog('Bet slip', 'football', [panel]);
    d.classList.add('fb-sheet');
    d.addEventListener('close', () => !gone && settle());
  }
  /** Puts the slip where it belongs for this width of screen. */
  function settle() {
    if (wide.matches) {
      $('dialog.fb-sheet')?.close();
      side.append(h('h2', 'Bet slip'), panel);
      while (side.children.length > 2) side.firstChild.remove();
    } else side.replaceChildren();
    slip();
  }
  async function place() {
    if (!store.ready) return account('login');
    const list = bets();
    const total = list.reduce((a, b) => a + b.stake, 0);
    if (total > store.state.balance) {
      toast('Not enough balance for that bet');
      return wallet('deposit');
    }
    const what = JSON.stringify([list, store.state.coin]);
    if (last.what !== what) last = { what, key: once() };
    sending = true;
    slip();
    try {
      await store.slip(list, last.key);
      sending = false;
      last = {};
      picks = [];
      sfx('chip');
      toast(list.length > 1 ? `${list.length} bets placed` : 'Bet placed');
      marks();
      slip();
      if (tab === 'bets') load();
    } catch (e) {
      sending = false;
      if (!e.offline) last = {};
      if (gone) return;
      if (e.remind) reminder(e.remind);
      else if (e.funds) wallet('deposit');
      for (const x of picks) {
        const now = e.moved?.find(y => y.m === x.m && y.k === x.k);
        x.moved = now && x.p;
        if (now) x.p = now.p;
        x.shut = e.closed === x.m;
      }
      if (!e.remind) toast(e.message);
      if (e.moved || e.closed) load(true);
      slip();
    }
  }

  // ---- loading ----
  let ticket = 0;
  async function load(quiet) {
    const mineNow = ++ticket;
    try {
      if (tab === 'bets') {
        paint();
        return await mine();
      }
      if (data?.league !== league && !quiet) data = null;
      paint();
      const x = await store.football(league);
      if (gone || mineNow !== ticket) return;
      data = x;
      paint();
    } catch (e) {
      if (!gone && mineNow === ticket)
        fill(
          board,
          empty('That didn’t load', e.message, h('button.btn', { type: 'button', onclick: () => load() }, 'Try again')),
        );
    }
  }
  const off = store.on(what => {
    if (['balance', 'coin', 'load'].includes(what) && !sending) slip();
    if (what === 'load' && tab === 'bets') load();
  });
  const again = setInterval(() => !document.hidden && load(true), 12e4);
  wide.addEventListener('change', settle);
  settle();
  load();
  return () => {
    gone = true;
    clearInterval(again);
    off();
    wide.removeEventListener('change', settle);
    document.body.classList.remove('has-slip');
  };
}

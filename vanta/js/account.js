/* The personal dashboard. */
import { api } from './api.js';
import { API } from './config.js';
import { store } from './store.js';
import { $, h, fill, icon, usd, money, times, coin, toast, dialog, field, seg, toggle } from './ui.js';
import { GAMES, byId } from './games/index.js';
import { inCoin } from './core/coins.js';
import { rank, TONE } from './vip.js';
import { betInfo } from './dialogs.js';
import { proof, wallet, KIND } from './wallet.js';
import { saferPage } from './safer.js';
import { account as signIn, signOut } from './social.js';

const cash = c => usd(c / 100);
const signed = c => (c > 0 ? '+' : c < 0 ? '−' : '') + cash(Math.abs(c));
const tone = c => (c > 0 ? '.up' : '');
const day = t => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
const clock = t => new Date(t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
const stat = (k, v, c = '') => h('div', h('small', k), h('b' + c, v));
const TABS = [
  ['', 'chart', 'Overview'],
  ['transactions', 'swap', 'Transactions'],
  ['bets', 'clock', 'Bets'],
  ['sessions', 'phone', 'Sessions'],
  ['safer', 'pause', 'Safer play'],
  ['security', 'lock', 'Security'],
].filter(t => store.online || t[0] !== 'security');

/** Each day's result for the last 30 days: up in green, down in red. */
function bars(days) {
  const list = Array.from({ length: 30 }, (_, i) => {
    const d = new Date(Date.now() - (29 - i) * 864e5).toISOString().slice(0, 10);
    const v = days[d];
    return { d, net: v ? v.paid - v.staked : 0, staked: v?.staked || 0 };
  });
  const most = Math.max(1, ...list.map(x => Math.abs(x.net)));
  const total = list.reduce((a, x) => a + x.net, 0);
  return h(
    'section.card.month',
    h('header', h('h2', 'Last 30 days'), h('b' + tone(total), signed(total))),
    h(
      'div.bars',
      { role: 'img', 'aria-label': `Daily results for 30 days, ${signed(total)} overall` },
      list.map(x =>
        h('i' + (x.net > 0 ? '.w' : x.net < 0 ? '.l' : ''), {
          style: `--v:${Math.max(x.staked ? 0.05 : 0, Math.abs(x.net) / most)}`,
          title: `${day(x.d)}: ${x.staked ? `${signed(x.net)} on ${cash(x.staked)} bet` : 'no bets'}`,
        }),
      ),
    ),
    h('footer', h('span', day(list[0].d)), h('span', 'Today')),
  );
}

async function overview(box) {
  const o = await api.get('overview');
  const all = o.games.reduce(
    (a, g) => ({ rounds: a.rounds + g.rounds, staked: a.staked + g.staked, paid: a.paid + g.paid, won: a.won + g.won }),
    { rounds: 0, staked: 0, paid: 0, won: 0 },
  );
  const best = [...o.games].sort((a, b) => b.best - a.best)[0];
  const top = [...o.games].sort((a, b) => b.top - a.top)[0];
  const r = rank();
  fill(
    box,
    h(
      'div.dash',
      h(
        'section.card.bal',
        h('small', `${KIND}, all coins together`),
        h('strong', usd(store.total())),
        h('span', `${inCoin(store.total(), 'btc')} BTC`),
        h(
          'div.row',
          h(
            'button.btn.red',
            { type: 'button', onclick: () => wallet('deposit') },
            icon(store.online ? 'into' : 'wallet'),
            store.online ? 'Deposit' : 'Open wallet',
          ),
          h('button.btn', { type: 'button', onclick: () => wallet('withdraw') }, 'Withdraw'),
        ),
      ),
      h(
        'a.card.tier',
        { href: '#/rewards', style: `--c:${TONE[r.id]}` },
        h('img', { src: `img/m-${r.id}.webp`, alt: '' }),
        h(
          'div',
          h('small', 'VIP rank'),
          h('strong', r.name),
          h('div.bar', h('i', { style: `width:${Math.max(2, r.part * 100)}%` })),
          h('span', r.next ? `${usd(Math.ceil(r.left))} in bets to ${r.next.name}` : 'The top rank'),
        ),
      ),
      bars(o.days),
    ),
    h(
      'div.stats.big',
      stat('Total bet', cash(all.staked)),
      stat('Total returned', cash(all.paid)),
      stat('Net result', signed(all.paid - all.staked), tone(all.paid - all.staked)),
      stat('Bets', money(all.rounds)),
      stat('Winning bets', all.rounds ? Math.round((all.won / all.rounds) * 100) + '%' : 'None yet'),
      stat('Best multiplier', best?.best ? times(best.best) : 'None yet'),
      stat('Biggest win', top?.top ? cash(top.top) : 'None yet'),
      o.paidIn !== null && [
        stat('Paid in', cash(o.paidIn)),
        stat('Taken out', cash(o.paidOut)),
        stat('From rewards', cash(o.rewards)),
      ],
    ),
    h(
      'section.shelf',
      h('div.shelf-h', h('h2', 'Your games'), h('span.tag', 'All time')),
      o.games.length
        ? h(
            'div.scrollx',
            { tabindex: 0 },
            h(
              'table.tbl.games',
              h(
                'thead',
                h(
                  'tr',
                  h('th', 'Game'),
                  h('th.n', 'Bets'),
                  h('th.n', 'Bet in total'),
                  h('th.n', 'Result'),
                  h('th.n', 'Came back'),
                  h('th.n', 'Expected'),
                  h('th.n', 'Best'),
                ),
              ),
              h(
                'tbody',
                o.games.map(g =>
                  h(
                    'tr',
                    { onclick: () => (location.hash = '#/' + g.game) },
                    h(
                      'td',
                      h(
                        'a',
                        { href: '#/' + g.game },
                        h('img.thumb', { src: `img/n-${g.game}.webp`, alt: '' }),
                        byId[g.game].name,
                      ),
                    ),
                    h('td.n', money(g.rounds)),
                    h('td.n', cash(g.staked)),
                    h('td.n' + (tone(g.paid - g.staked) || '.mute'), signed(g.paid - g.staked)),
                    h('td.n', ((g.paid / g.staked) * 100).toFixed(1) + '%'),
                    h('td.n.mute', byId[g.game].rtp),
                    h('td.n', times(g.best)),
                  ),
                ),
              ),
            ),
          )
        : h(
            'div.none',
            h('b', 'No bets yet'),
            'Play a game and it shows up here.',
            h('a.btn', { href: '#/' }, 'Go to the lobby'),
          ),
      o.games.length > 0 &&
        h(
          'p.mute.sub',
          'Over a few hundred bets, what comes back can sit well above or below what’s expected. It only settles over many thousands.',
        ),
    ),
  );
}

/** A list that loads more when asked. */
function pages(load, draw, empty) {
  const list = h('div');
  const more = h('button.btn.more', { type: 'button', onclick: () => next() }, 'Show more');
  let rows = [];
  let before = 0;
  const next = async fresh => {
    if (fresh) {
      rows = [];
      before = 0;
    }
    more.disabled = true;
    try {
      const x = await load(before);
      rows.push(...x.list);
      before = x.more;
      fill(list, rows.length ? draw(rows) : h('div.none', h('b', empty[0]), empty[1]));
      more.hidden = !x.more;
    } catch (e) {
      fill(list, h('div.none', h('b', 'That didn’t load'), e.message));
      more.hidden = true;
    }
    more.disabled = false;
  };
  next();
  return [h('div', list, more), () => next(true)];
}
const KINDS = {
  bet: ['Bet', 'dice'],
  raise: ['Added to a bet', 'up'],
  settle: ['Payout', 'check'],
  deposit: ['Deposit', 'into'],
  withdrawal: ['Withdrawal', 'out'],
  'withdrawal returned': ['Withdrawal returned', 'into'],
  swap: ['Swap', 'swap'],
  'vault in': ['Into the vault', 'lock'],
  'vault out': ['Out of the vault', 'lock'],
  'daily drop': ['Daily drop', 'gift'],
  rakeback: ['Rakeback', 'percent'],
  'rank prize': ['Rank prize', 'crown'],
  challenge: ['Challenge', 'target'],
  'demo top-up': ['Free top-up', 'gift'],
  'bet returned': ['Bet returned', 'into'],
};

function transactions(box) {
  let only = 'money';
  const [list, again] = pages(
    before => api.get(`transactions?only=${only}&before=${before || ''}`),
    rows =>
      h(
        'div.scrollx',
        { tabindex: 0 },
        h(
          'table.tbl',
          h('thead', h('tr', h('th', 'What'), h('th', 'When'), h('th.n', 'Amount'), h('th.n.opt', 'Balance after'))),
          h(
            'tbody',
            rows.map(t =>
              h(
                'tr.still',
                h(
                  'td',
                  h('span.what', h('i', icon(KINDS[t.kind]?.[1] || 'swap')), h('b', KINDS[t.kind]?.[0] || t.kind)),
                ),
                h('td.mute', `${day(t.t)}, ${clock(t.t)}`),
                h('td.n' + tone(t.amount), h('span.val', coin(t.coin.toLowerCase()), signed(t.amount))),
                h('td.n.opt.mute', cash(t.after)),
              ),
            ),
          ),
        ),
      ),
    ['Nothing here yet', 'Every movement in your wallet is listed here.'],
  );
  fill(
    box,
    h(
      'div.bar-h',
      seg(
        [
          ['money', 'Money'],
          ['bets', 'Bets'],
          ['', 'Everything'],
        ],
        only,
        v => {
          only = v;
          again();
        },
      ),
      store.online && h('a.btn', { href: API + 'statement.csv', download: '' }, icon('into'), 'Statement'),
    ),
    list,
  );
}
function bets(box) {
  let game = '';
  let only = '';
  const [list, again] = pages(
    before => store.bets({ game, only, before: before || '' }),
    rows =>
      h(
        'div.scrollx',
        { tabindex: 0 },
        h(
          'table.tbl',
          h(
            'thead',
            h(
              'tr',
              h('th', 'Game'),
              h('th.opt', 'When'),
              h('th.n', 'Bet'),
              h('th.n.opt', 'Multiplier'),
              h('th.n', 'Payout'),
            ),
          ),
          h(
            'tbody',
            rows.map(r =>
              h(
                'tr',
                { onclick: () => betInfo(r) },
                h(
                  'td',
                  h(
                    'button',
                    { type: 'button', 'aria-label': `${byId[r.g].name} bet details` },
                    h('img.thumb', { src: `img/n-${r.g}.webp`, alt: '' }),
                    byId[r.g].name,
                    r.race && h('em.race', 'Race'),
                  ),
                ),
                h('td.opt.mute', `${day(r.t)}, ${clock(r.t)}`),
                h('td.n', r.race ? money(r.b) : usd(r.b)),
                h('td.n.opt', times(r.p / r.b)),
                h('td.n' + (r.p > r.b ? '.up' : '.mute'), r.race ? money(r.p) : usd(r.p)),
              ),
            ),
          ),
        ),
      ),
    ['No bets here', 'Try another game, or play one.'],
  );
  fill(
    box,
    h(
      'div.bar-h',
      seg([['', 'All bets'], ['wins', 'Wins'], ...(store.online ? [['race', 'Race']] : [])], only, v => {
        only = v;
        again();
      }),
      h(
        'select.sel',
        {
          'aria-label': 'Game',
          onchange: e => {
            game = e.target.value;
            again();
          },
        },
        h('option', { value: '' }, 'Every game'),
        [...GAMES].sort((a, b) => a.name.localeCompare(b.name)).map(g => h('option', { value: g.id }, g.name)),
      ),
    ),
    list,
  );
}
function sessions(box) {
  const long = v => {
    const m = Math.max(1, Math.round((v.last - v.started) / 6e4));
    return m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m`;
  };
  const [list] = pages(
    before => api.get(`visits?before=${before || ''}`),
    rows =>
      h(
        'ul.visits',
        rows.map(v =>
          h(
            'li',
            h(
              'div',
              h(
                'b',
                new Date(v.started).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }),
              ),
              h('small', `${clock(v.started)}, for ${long(v)}`),
            ),
            h('span', h('small', 'Bets'), money(v.rounds)),
            h('span', h('small', 'Bet in total'), cash(v.staked)),
            h('span' + tone(v.paid - v.staked), h('small', 'Result'), signed(v.paid - v.staked)),
          ),
        ),
      ),
    ['No sessions yet', 'A session starts with your first bet and ends after half an hour away.'],
  );
  fill(box, list);
}

async function security(box) {
  const s = await api.get('security');
  const again = () => security(box).catch(e => toast(e.message));
  /** Runs a form that needs the password, and keeps any error beside it. */
  const ask = (title, ic, rows, label, f, text) => {
    const check = proof(rows);
    const err = h('p.err', { role: 'alert' });
    const go = h('button.btn.red.tall', { type: 'submit' }, label);
    const d = dialog(title, ic, [
      text && h('p', text),
      h(
        'form.form',
        {
          onsubmit: async e => {
            e.preventDefault();
            go.disabled = true;
            err.textContent = '';
            try {
              const done = await f(check.read());
              d.close();
              done?.();
            } catch (x) {
              err.textContent = x.message;
            }
            go.disabled = false;
          },
        },
        check.rows,
        err,
        go,
      ),
    ]);
  };
  const password = () => {
    const next = h('input.in', { type: 'password', autocomplete: 'new-password', maxlength: 128, required: true });
    ask('Change password', 'lock', [field('New password', next)], 'Change password', async p => {
      await api.post('password', { ...p, next: next.value });
      return () => {
        toast('Password changed. Other devices are signed out');
        again();
      };
    });
  };
  const turnOn = async () => {
    const { secret, link } = await api.post('two/start').catch(e => (toast(e.message), {}));
    if (!secret) return;
    const code = h('input.in', { inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: 6, required: true });
    ask(
      'Turn on two-step sign-in',
      'phone',
      [
        h(
          'ol.how2',
          h(
            'li',
            h('a', { href: link }, 'Open your authenticator app'),
            ', or add this key by hand:',
            h('code.code', secret.match(/.{4}/g).join(' ')),
          ),
          h('li', 'Type the six-digit code it shows.'),
        ),
        field('Six-digit code', code),
      ],
      'Turn it on',
      async p => {
        const { codes } = await api.post('two/finish', { pass: p.pass, code: code.value });
        store.me.two = true;
        return () => {
          dialog('Save your recovery codes', 'key', [
            h('p', 'If you lose your phone, each of these signs you in once. They won’t be shown again.'),
            h(
              'div.codes',
              codes.map(c => h('code', c)),
            ),
            h(
              'button.btn',
              {
                type: 'button',
                onclick: () =>
                  navigator.clipboard.writeText(codes.join('\n')).then(
                    () => toast('Copied'),
                    () => toast('Copying is blocked in this browser'),
                  ),
              },
              icon('copy'),
              'Copy them',
            ),
          ]);
          again();
        };
      },
    );
  };
  const turnOff = () =>
    ask('Turn off two-step sign-in', 'phone', [], 'Turn it off', async p => {
      await api.post('two/stop', p);
      store.me.two = false;
      return () => {
        toast('Two-step sign-in is off');
        again();
      };
    });
  const close = () =>
    ask(
      'Close your account',
      'user',
      [],
      'Close my account',
      async p => {
        await api.post('close', p);
        return () => location.reload();
      },
      `You have ${usd(store.total())} in your wallet, and you’ll lose it unless you take it out first. Your name, sign-in and chat messages are deleted. Records of bets and payments are kept without your name. This can’t be undone.`,
    );
  const out = id => async () => {
    await api.post('logout', { id }).catch(e => toast(e.message));
    again();
  };
  const EVENT = {
    'account opened': 'user',
    'signed in': 'check',
    'sign-in failed': 'flag',
    'two-step code failed': 'flag',
    'password changed': 'lock',
    'seeds rotated': 'shuffle',
  };
  fill(
    box,
    h(
      'div.cards',
      h(
        'div.stackup',
        h(
          'section.card',
          h('h2', 'Signing in'),
          h(
            'div.line',
            h('div', h('b', 'Password'), h('small', 'Asked for again before withdrawals')),
            h('button.btn', { type: 'button', onclick: password }, 'Change'),
          ),
          h(
            'div.line',
            h(
              'div',
              h('b', 'Two-step sign-in'),
              h(
                'small',
                s.two
                  ? `On, with ${s.codes} recovery ${s.codes === 1 ? 'code' : 'codes'} left`
                  : 'Adds a code from your phone',
              ),
            ),
            h(
              'button.btn' + (s.two ? '' : '.red'),
              { type: 'button', onclick: s.two ? turnOff : turnOn },
              s.two ? 'Turn off' : 'Turn on',
            ),
          ),
        ),
        h(
          'section.card',
          h('h2', 'Privacy'),
          toggle('Hide my name on live bets', store.me.hidden, async v => {
            store.me.hidden = v;
            await api.post('prefer', { hidden: v }).catch(e => toast(e.message));
          }),
        ),
        h(
          'section.card',
          h('h2', 'Your devices'),
          h(
            'ul.devices',
            s.devices.map(v =>
              h(
                'li',
                icon('phone'),
                h(
                  'div',
                  h('b', v.device),
                  h('small', v.here ? 'This one' : `Last used ${day(v.seen)}, ${clock(v.seen)}`),
                ),
                !v.here && h('button.link', { type: 'button', onclick: out(v.id) }, 'Sign out'),
              ),
            ),
          ),
          s.devices.length > 1 &&
            h('button.btn', { type: 'button', onclick: out('others') }, 'Sign out everywhere else'),
        ),
      ),
      h(
        'div.stackup',
        h(
          'section.card',
          h('h2', 'Recent activity'),
          h(
            'ul.events',
            s.events
              .slice(0, 12)
              .map(e =>
                h(
                  'li',
                  icon(EVENT[e.action] || 'shield'),
                  h('b', e.action[0].toUpperCase() + e.action.slice(1)),
                  h('time', `${day(e.t)}, ${clock(e.t)}`),
                ),
              ),
          ),
        ),
        h(
          'section.card',
          h('h2', 'Leaving'),
          h(
            'div.row',
            h('button.btn', { type: 'button', onclick: signOut }, 'Sign out'),
            h('button.link', { type: 'button', onclick: close }, 'Close my account'),
          ),
        ),
      ),
    ),
  );
}

const VIEWS = { '': overview, transactions, bets, sessions, safer: saferPage, security };
export function accountPage(sub = '') {
  if (!store.ready) {
    location.replace('#/');
    signIn();
    return () => {};
  }
  const at = TABS.some(t => t[0] === sub) ? sub : '';
  const box = h('div.view-a', h('div.loading', h('img', { src: 'img/v.svg', alt: '' })));
  const nav = h(
    'nav.tabs-a',
    { 'aria-label': 'Account' },
    TABS.map(([k, i, t]) =>
      h(
        'a' + (k === at ? '.on' : ''),
        { href: '#/account' + (k && '/' + k), ...(k === at && { 'aria-current': 'page' }) },
        icon(i),
        t,
      ),
    ),
  );
  $('#main').append(
    h(
      'div.page.account',
      h(
        'header.page-h',
        h('h1', store.me.name || 'Your account'),
        store.online &&
          h(
            'span.tag',
            `Member since ${new Date(store.me.made).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}`,
          ),
      ),
      nav,
      box,
    ),
  );
  const on = nav.querySelector('.on');
  nav.scrollLeft = on.offsetLeft - (nav.clientWidth - on.offsetWidth) / 2;
  let alive = true;
  const draw = () =>
    Promise.resolve(VIEWS[at](box)).catch(
      e =>
        alive &&
        fill(
          box,
          h(
            'div.none',
            h('b', 'That didn’t load'),
            e.message,
            h('button.btn', { type: 'button', onclick: draw }, 'Try again'),
          ),
        ),
    );
  draw();
  return () => {
    alive = false;
  };
}

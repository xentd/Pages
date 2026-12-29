/* The operator's console, for the people running this Vanta. */
import { api } from './api.js';
import { store } from './store.js';
import { $, h, fill, icon, usd, money, toast, dialog, seg } from './ui.js';
import { byId } from './games/index.js';

const cash = c => (c < 0 ? '−' : '') + usd(Math.abs(c) / 100);
const when = t =>
  t
    ? new Date(t).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
    : 'Never';
const stat = (k, v, c = '') => h('div', h('small', k), h('b' + c, v));
const run = (f, done, after) => async e => {
  const b = e?.currentTarget;
  if (b) b.disabled = true;
  try {
    const x = await f();
    if (done) toast(typeof done === 'function' ? done(x) : done);
    after?.(x);
  } catch (x) {
    toast(x.message);
  }
  if (b) b.disabled = false;
};

async function house(box) {
  const o = await api.get('admin/overview');
  const again = () => house(box);
  const { books, log, frozen } = o.status;
  const of = k => o.house.find(x => x.kind === k)?.balance || 0;
  const held = o.today.staked - o.today.paid;
  const invite = run(
    () => api.post('admin/invite'),
    null,
    x => {
      dialog('New invite', 'gift', [
        h('p', 'It works once, for 14 days. It isn’t shown again.'),
        h('code.code.big', x.code),
        h(
          'button.btn.red',
          {
            type: 'button',
            onclick: () =>
              navigator.clipboard.writeText(x.code).then(
                () => toast('Copied'),
                () => toast('Copying is blocked in this browser'),
              ),
          },
          icon('copy'),
          'Copy',
        ),
      ]);
      again();
    },
  );
  fill(
    box,
    frozen &&
      h(
        'section.card.alert',
        h('h2', 'Vanta is paused'),
        h('p', `${frozen}. Betting and payments are off until this is fixed.`),
      ),
    h(
      'div.stats.big.six',
      stat('Online now', money(o.online)),
      stat('Players', money(o.players)),
      stat('Bet in 24 hours', cash(o.today.staked)),
      stat('House result, 24 hours', cash(held), held > 0 ? '.up' : ''),
      stat('Owed to players', cash(o.owed)),
      stat('House, all time', cash(of('bank'))),
    ),
    o.reviews.length > 0 &&
      h(
        'section.shelf',
        h('div.shelf-h', h('h2', 'Withdrawals to check'), h('span.tag', String(o.reviews.length))),
        h(
          'ul.reviews',
          o.reviews.map(p =>
            h(
              'li',
              h(
                'div',
                h('b', `${p.name}, ${cash(p.amount)} in ${p.coin}`),
                h('small', `${p.reason}. Asked ${when(p.made)}`),
              ),
              h(
                'button.btn.cash',
                {
                  type: 'button',
                  onclick: run(() => api.post('admin/review', { code: p.code, ok: true }), 'Approved', again),
                },
                'Approve',
              ),
              h(
                'button.btn',
                {
                  type: 'button',
                  onclick: run(
                    () => api.post('admin/review', { code: p.code, ok: false }),
                    'Returned to the player',
                    again,
                  ),
                },
                'Return',
              ),
            ),
          ),
        ),
      ),
    o.stuck.length > 0 &&
      h(
        'section.shelf',
        h('div.shelf-h', h('h2', 'Payments running late'), h('span.tag', String(o.stuck.length))),
        h('p.mute', 'The provider hasn’t finished these after half an hour. Vanta keeps asking it about them.'),
        h(
          'ul.reviews',
          o.stuck.map(p =>
            h(
              'li',
              h(
                'div',
                h('b', `${p.name}, ${cash(p.amount)} in ${p.coin}`),
                h('small', `${p.way === 'in' ? 'Deposit' : 'Withdrawal'} ${p.code}, started ${when(p.made)}`),
              ),
            ),
          ),
        ),
      ),
    h(
      'div.cards',
      h(
        'div.stackup',
        h(
          'section.card',
          h('h2', 'Health'),
          h(
            'div.line',
            h(
              'div',
              h('b', books.ok ? 'The books add up' : 'The books don’t add up'),
              h('small', `${money(books.transfers)} transfers checked ${when(books.t)}`),
            ),
            h(
              'button.btn',
              {
                type: 'button',
                onclick: run(
                  () => api.post('admin/check'),
                  x => (x.frozen ? 'Something is wrong' : 'Everything adds up'),
                  again,
                ),
              },
              'Check now',
            ),
          ),
          h(
            'div.line',
            h(
              'div',
              h('b', log.ok ? 'The audit log is whole' : `The audit log breaks at row ${log.row}`),
              h('small', `${money(log.rows)} entries`),
            ),
          ),
          h(
            'div.line',
            h(
              'div',
              h('b', 'Backups'),
              h('small', o.backups[0] ? `${o.backups.length} kept. The last was ${when(o.backups[0].t)}` : 'None yet'),
            ),
            h(
              'button.btn',
              { type: 'button', onclick: run(() => api.post('admin/backup'), 'Backed up and checked', again) },
              'Back up now',
            ),
          ),
          h(
            'div.line',
            h(
              'div',
              h('b', o.offsite.error ? 'The off-site copy failed' : 'Off-site copy'),
              h(
                'small',
                !o.offsite.on
                  ? 'Not set up. If this server’s disk is lost, so is everything on it'
                  : o.offsite.error ||
                      (o.offsite.at ? `Encrypted and sent ${when(o.offsite.at)}` : 'Goes with the next backup'),
              ),
            ),
          ),
        ),
        h(
          'section.card',
          h('h2', 'Invites'),
          h(
            'p.mute',
            {
              invite: 'Only people with a code can join.',
              open: 'Anyone can join. Invites aren’t needed.',
              closed: 'New accounts are closed.',
            }[o.signup],
          ),
          o.invites.length > 0 &&
            h(
              'ul.events',
              o.invites
                .slice(0, 6)
                .map(i =>
                  h(
                    'li',
                    icon(i.used ? 'user' : 'clock'),
                    h('b', i.used || (i.until < Date.now() ? 'Expired' : 'Not used yet')),
                    h('time', when(i.made)),
                  ),
                ),
            ),
          h('button.btn', { type: 'button', onclick: invite }, 'Make an invite'),
        ),
      ),
      gateCard(o.gate, again),
    ),
    h(
      'section.shelf',
      h('div.shelf-h', h('h2', 'Return by game'), h('span.tag', 'All time')),
      o.games.length
        ? h(
            'div.scrollx',
            { tabindex: 0 },
            h(
              'table.tbl',
              h(
                'thead',
                h(
                  'tr',
                  h('th', 'Game'),
                  h('th.n', 'Bets'),
                  h('th.n', 'Bet in total'),
                  h('th.n', 'House result'),
                  h('th.n', 'Came back'),
                  h('th.n', 'Expected'),
                ),
              ),
              h(
                'tbody',
                o.games.map(g =>
                  h(
                    'tr.still',
                    h(
                      'td',
                      h(
                        'span.what',
                        h('img.thumb', { src: `img/n-${g.game}.webp`, alt: '' }),
                        h('b', byId[g.game].name),
                      ),
                    ),
                    h('td.n', money(g.rounds)),
                    h('td.n', cash(g.staked)),
                    h('td.n', cash(g.staked - g.paid)),
                    h('td.n', ((g.paid / g.staked) * 100).toFixed(1) + '%'),
                    h('td.n.mute', byId[g.game].rtp),
                  ),
                ),
              ),
            ),
          )
        : h('div.none', h('b', 'No bets yet')),
    ),
  );
}
function gateCard(gate, again) {
  const edit = i => {
    const text = h('input.in', {
      maxlength: 200,
      value: i.evidence || '',
      placeholder: 'Licence number, report or file name',
    });
    const d = dialog(i.title, 'shield', [
      h('p', `Comes from: ${i.who}.`),
      h(
        'form.form',
        {
          onsubmit: e => {
            e.preventDefault();
            run(
              () => api.post('admin/gate', { item: i.id, evidence: text.value }),
              'Saved',
              () => {
                d.close();
                again();
              },
            )();
          },
        },
        h('label.f', h('span', 'Where the proof is'), text),
        h('button.btn.red.tall', { type: 'submit' }, 'Save'),
      ),
    ]);
  };
  return h(
    'section.card.gate',
    h('header', h('h2', 'Live money'), h('span.pill-off', icon('lock'), 'Off')),
    h(
      'p.mute',
      'This is what has to be in place before real money can be considered. Filling it in doesn’t switch anything on. That needs a reviewed change to the code and the database.',
    ),
    [
      ['gb', 'Great Britain', 'Needed for any player or equipment in Great Britain, whatever other licences you hold.'],
      [
        'cw',
        'Curaçao',
        'Covers players elsewhere. It doesn’t cover Great Britain, so those players have to be blocked.',
      ],
    ].map(([place, name, note]) => [
      h(
        'h3',
        name,
        h(
          'span',
          `${gate.items.filter(i => i.place === place && i.evidence).length} of ${gate.items.filter(i => i.place === place).length} recorded`,
        ),
      ),
      h('p.mute', note),
      h(
        'ul',
        gate.items
          .filter(i => i.place === place)
          .map(i =>
            h(
              'li' + (i.evidence ? '.ok' : ''),
              h('i', icon('check')),
              h('div', h('b', i.title), h('small', i.evidence ? `${i.evidence}, added by ${i.by}` : i.who)),
              store.me.role === 'owner' &&
                h(
                  'button.link',
                  {
                    type: 'button',
                    'aria-label': `${i.evidence ? 'Edit' : 'Add'} proof for ${i.title}`,
                    onclick: () => edit(i),
                  },
                  i.evidence ? 'Edit' : 'Add',
                ),
            ),
          ),
      ),
    ]),
  );
}
/** Makes a one-time code for someone who can't sign in. */
function resetCode(p) {
  const two = h('input', { type: 'checkbox' });
  const d = dialog(`Let ${p.name} back in`, 'lock', [
    h('p', 'Be sure who you’re talking to first. Whoever has the code gets the account.'),
    h('label.tick', two, h('span', 'They’ve lost their two-step codes as well, so turn that off')),
    h(
      'button.btn.red.tall',
      {
        type: 'button',
        onclick: run(
          () => api.post('admin/reset', { id: p.id, two: two.checked }),
          null,
          x =>
            fill(
              d.querySelector('.reset') || d.lastElementChild,
              h('p', `Give this to ${x.name}. It works once, for a day, and isn’t shown again.`),
              h('code.code.big', x.code),
            ),
        ),
      },
      'Make a reset code',
    ),
    h('p.mute', 'It’s written in the audit log, and their withdrawals wait for a check for the next day.'),
  ]);
}
async function people(box) {
  const find = h('input', { type: 'search', placeholder: 'Find a player', 'aria-label': 'Find a player' });
  const out = h('div');
  let timer;
  const load = async () => {
    const { list } = await api.get('admin/people?search=' + encodeURIComponent(find.value));
    const change = (p, body, text) => run(() => api.post('admin/person', { id: p.id, ...body }), text, load);
    fill(
      out,
      list.length
        ? h(
            'div.scrollx',
            { tabindex: 0 },
            h(
              'table.tbl',
              h(
                'thead',
                h(
                  'tr',
                  h('th', 'Player'),
                  h('th', 'Last seen'),
                  h('th.n', 'Bet, 30 days'),
                  h('th.n', 'Result, 30 days'),
                  h('th', 'Role'),
                  h('th'),
                ),
              ),
              h(
                'tbody',
                list.map(p =>
                  h(
                    'tr.still',
                    h(
                      'td',
                      h('b', p.name),
                      p.excluded
                        ? h('em.race', 'Self-excluded')
                        : p.break_until > Date.now() && h('em.race', 'On a break'),
                    ),
                    h('td.mute', when(p.seen)),
                    h('td.n', cash(p.month.stake)),
                    h('td.n', cash(p.month.paid - p.month.stake)),
                    h(
                      'td',
                      store.me.role === 'owner' && p.role !== 'owner'
                        ? h(
                            'select.sel',
                            {
                              'aria-label': `Role for ${p.name}`,
                              onchange: e => change(p, { role: e.target.value }, 'Role changed')(),
                            },
                            ['player', 'moderator', 'admin'].map(r =>
                              h('option', { value: r, selected: r === p.role }, r[0].toUpperCase() + r.slice(1)),
                            ),
                          )
                        : p.role[0].toUpperCase() + p.role.slice(1),
                    ),
                    h(
                      'td.n',
                      p.role !== 'owner' &&
                        p.name !== store.me.name &&
                        p.status !== 'locked' &&
                        h('button.link', { type: 'button', onclick: () => resetCode(p) }, 'Reset password'),
                      p.role !== 'owner' &&
                        p.name !== store.me.name &&
                        h(
                          'button.link',
                          {
                            type: 'button',
                            onclick: change(
                              p,
                              { state: p.status === 'locked' ? 'active' : 'locked' },
                              p.status === 'locked' ? 'Unlocked' : 'Locked and signed out',
                            ),
                          },
                          p.status === 'locked' ? 'Unlock' : 'Lock',
                        ),
                    ),
                  ),
                ),
              ),
            ),
          )
        : h('div.none', h('b', 'Nobody by that name')),
    );
  };
  find.addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(() => load().catch(e => toast(e.message)), 250);
  });
  fill(box, h('div.search.lone', icon('search'), find), out);
  await load();
}
async function log(box) {
  let rows = [];
  const list = h('ul.log');
  const more = h('button.btn.more', { type: 'button', onclick: () => load() }, 'Show more');
  const load = async () => {
    const x = await api.get('admin/log?before=' + (rows.at(-1)?.id || ''));
    rows = [...rows, ...x.list];
    more.hidden = x.list.length < 60;
    fill(
      list,
      rows.map(r =>
        h(
          'li',
          h('time', when(r.t)),
          h('b', r.action[0].toUpperCase() + r.action.slice(1)),
          h(
            'span',
            [
              r.subject && `on ${r.subject}`,
              r.actor && r.actor !== '(house)' && r.actor !== r.subject && `by ${r.actor}`,
            ]
              .filter(Boolean)
              .join(', '),
          ),
          h(
            'code',
            Object.entries(r.detail)
              .filter(([, v]) => v !== null && v !== '')
              .map(([k, v]) => `${k}: ${typeof v === 'object' ? JSON.stringify(v) : v}`)
              .join(', '),
          ),
        ),
      ),
    );
  };
  fill(
    box,
    h(
      'p.mute.sub',
      'Every sign-in, payment and change. Nobody can edit or delete it, and each row is locked to the one before.',
    ),
    list,
    more,
  );
  await load();
}

export function adminPage() {
  if (!['admin', 'owner'].includes(store.me?.role)) {
    location.replace('#/');
    return () => {};
  }
  const box = h('div.view-a');
  const VIEWS = { house, people, log };
  let at = 'house';
  const show = v => VIEWS[(at = v)](box).catch(e => fill(box, h('div.none', h('b', 'That didn’t load'), e.message)));
  $('#main').append(
    h(
      'div.page.account',
      h('header.page-h', h('h1', 'Console'), h('span.tag', 'Only you and your admins see this')),
      seg(
        [
          ['house', 'House'],
          ['people', 'Players'],
          ['log', 'Audit log'],
        ],
        at,
        show,
        '.lead-seg',
      ),
      box,
    ),
  );
  show(at);
  const timer = setInterval(() => at === 'house' && !document.hidden && !$('dialog[open]') && show('house'), 30000);
  return () => clearInterval(timer);
}

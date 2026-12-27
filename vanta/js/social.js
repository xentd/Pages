/* Accounts, chat and the weekly race. Everything here talks to Vanta's server and shows only what real people did. */
import { SERVER } from './config.js';
import { stream } from './engine.js';
import { RACE } from './rounds.js';
import { h, $, fill, icon, money, times, toast, dialog, field, seg } from './ui.js';
import { byId } from './games/index.js';
import { span } from './rewards.js';
const KEY = 'vanta-token',
  ears = new Set(),
  tell = () => ears.forEach(f => f()),
  keepToken = t => {
    token = t;
    try {
      t ? localStorage.setItem(KEY, t) : localStorage.removeItem(KEY);
    } catch {
      /* private mode: signed in until the page closes */
    }
  };
let token = null;
try {
  token = localStorage.getItem(KEY);
} catch {
  /* private mode */
}
async function api(path, body) {
  let r;
  try {
    r = await fetch(SERVER + '/api/' + path, {
      method: body ? 'POST' : 'GET',
      headers: {
        ...(body && { 'content-type': 'application/json' }),
        ...(token && { authorization: 'Bearer ' + token }),
      },
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(12000),
    });
  } catch {
    throw new Error('Can’t reach the server. Check your connection');
  }
  const o = await r.json().catch(() => ({}));
  if (r.status === 401 && token && path !== 'login' && path !== 'delete') {
    keepToken(null);
    social.me = null;
    tell();
  }
  if (!r.ok) throw new Error(o.error || 'Something went wrong');
  return o;
}
const NTH = n => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
export const social = {
  on: !!SERVER,
  me: null,
  racing: false,
  listen: f => {
    ears.add(f);
    return () => ears.delete(f);
  },
  place: () => NTH(social.me?.race.place || 1),
  /** A race round. The bet is locked in on the server first, then its seed comes back so the round can be shown and checked. */
  async play(game, params, bet) {
    const s = await api('play', { game, params, bet, client: 'vanta' }),
      hash = social.me.race.next;
    social.me.race.balance = Math.round((social.me.race.balance - s.bet) * 100) / 100;
    tell();
    return {
      bet: s.bet,
      nonce: s.nonce,
      hash,
      rnd: stream(s.seed, s.client, s.nonce),
      raise: () => false,
      settle(pay, note) {
        if (social.me) social.me.race = s.race;
        tell();
        return { b: s.bet, p: s.pay, note, race: true };
      },
    };
  },
};
if (social.on && token)
  api('me')
    .then(m => {
      social.me = m;
      tell();
    })
    .catch(() => {});

export function account() {
  if (social.me) {
    const m = social.me,
      d = dialog(m.name, 'user', [
        h(
          'div.stats',
          h('div', h('small', 'Race credits'), h('b', money(m.race.balance))),
          h('div', h('small', 'Place'), h('b', social.place())),
          h('div', h('small', 'Best win'), h('b', times(m.race.best))),
        ),
        h('a.btn', { href: '#/race', onclick: () => d.close() }, icon('trophy'), 'Weekly race'),
        h(
          'button.btn',
          {
            type: 'button',
            onclick: async () => {
              await api('logout', {}).catch(() => {});
              keepToken(null);
              social.me = null;
              tell();
              d.close();
              toast('Signed out');
            },
          },
          'Sign out',
        ),
        h(
          'button.link',
          {
            type: 'button',
            onclick: () => {
              d.close();
              remove();
            },
          },
          'Delete my account',
        ),
      ]);
    return;
  }
  let mode = 'signup';
  const name = h('input.in', { autocomplete: 'username', maxlength: 16, autocapitalize: 'off', spellcheck: 'false' }),
    pass = h('input.in', { type: 'password', maxlength: 128 }),
    adult = h('input', { type: 'checkbox' }),
    over = h('label.tick', adult, h('span', 'I’m 18 or over')),
    err = h('p.err', { role: 'alert' }),
    go = h('button.btn.red.tall', { type: 'submit' }),
    hint = h(
      'p.mute',
      'Use a password you don’t use anywhere else. There’s no email on the account, so a lost password can’t be reset.',
    );
  const paint = () => {
    go.textContent = mode === 'signup' ? 'Create account' : 'Sign in';
    over.hidden = hint.hidden = mode !== 'signup';
    pass.autocomplete = mode === 'signup' ? 'new-password' : 'current-password';
    err.textContent = '';
  };
  paint();
  const d = dialog('Join Vanta', 'user', [
    seg(
      [
        ['signup', 'New account'],
        ['login', 'Sign in'],
      ],
      mode,
      v => {
        mode = v;
        paint();
      },
    ),
    h(
      'form.form',
      {
        onsubmit: async e => {
          e.preventDefault();
          go.disabled = true;
          err.textContent = '';
          try {
            const r = await api(mode, { name: name.value.trim(), pass: pass.value, adult: adult.checked });
            keepToken(r.token);
            social.me = r.me;
            tell();
            d.close();
            toast(`Welcome${mode === 'login' ? ' back' : ''}, ${r.me.name}`);
          } catch (x) {
            err.textContent = x.message;
          }
          go.disabled = false;
        },
      },
      field('Name', name),
      field('Password', pass),
      over,
      err,
      go,
      hint,
    ),
  ]);
}
function remove() {
  const pass = h('input.in', { type: 'password', autocomplete: 'current-password' }),
    err = h('p.err', { role: 'alert' }),
    d = dialog(
      'Delete account',
      'user',
      h(
        'form.form',
        {
          onsubmit: async e => {
            e.preventDefault();
            try {
              await api('delete', { pass: pass.value });
              keepToken(null);
              social.me = null;
              tell();
              d.close();
              toast('Your account and messages are gone');
            } catch (x) {
              err.textContent = x.message;
            }
          },
        },
        h('p', 'This removes your account, chat messages and race scores for good.'),
        field('Your password', pass),
        err,
        h('button.btn.red.tall', { type: 'submit' }, 'Delete everything'),
      ),
    );
}

// ---- chat ----
let panel = null;
export function chat() {
  if (panel) return panel.shut();
  let after = 0,
    timer = 0,
    open = true;
  const list = h('div.msgs', { role: 'log', 'aria-live': 'polite' }),
    count = h('small'),
    box = h('input.in', { maxlength: 200, placeholder: 'Say something', 'aria-label': 'Message' }),
    foot = h('div.say'),
    seen = new Map();
  const add = m => {
    if (seen.has(m.id)) return;
    const hue = [...m.name].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7) % 360,
      el = h(
        'div.msg',
        h('i', { style: `--h:${hue}`, 'aria-hidden': 'true' }, m.name[0].toUpperCase()),
        h(
          'div',
          h(
            'b' + (m.admin ? '.mod' : ''),
            m.name,
            m.admin && h('em', 'Mod'),
            h('time', new Date(m.t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })),
          ),
          h('p', m.text),
        ),
        social.me &&
          social.me.name !== m.name &&
          h(
            'button.ib',
            {
              type: 'button',
              'aria-label': `Report ${m.name}’s message`,
              onclick: async e => {
                const b = e.currentTarget;
                try {
                  social.me.admin ? await api('moderate', { id: m.id, mute: 24 }) : await api('report', { id: m.id });
                  b.disabled = true;
                  toast(social.me.admin ? `Message hidden and ${m.name} muted for a day` : 'Thanks, reported');
                } catch (x) {
                  toast(x.message);
                }
              },
            },
            icon('flag'),
          ),
      );
    seen.set(m.id, el);
    list.append(el);
    while (seen.size > 120) {
      const k = seen.keys().next().value;
      seen.get(k).remove();
      seen.delete(k);
    }
  };
  const pull = async () => {
    clearTimeout(timer);
    if (!open) return;
    try {
      const r = await api('chat?after=' + after),
        low = list.scrollHeight - list.scrollTop - list.clientHeight < 80;
      r.list.forEach(add);
      after = Math.max(after, ...r.list.map(m => m.id), 0);
      r.gone.forEach(id => {
        seen.get(id)?.remove();
        seen.delete(id);
      });
      count.textContent = `${r.online} online`;
      if (low) list.scrollTop = 1e9;
      if (!seen.size) fill(list, h('p.quiet', 'Nobody has said anything yet. Go first.'));
      else list.querySelector('.quiet')?.remove();
    } catch {
      count.textContent = 'Offline';
    }
    timer = setTimeout(pull, document.hidden ? 30000 : 4000);
  };
  const paint = () =>
    fill(
      foot,
      social.me
        ? h(
            'form',
            {
              onsubmit: async e => {
                e.preventDefault();
                const t = box.value;
                if (!t.trim()) return;
                box.value = '';
                try {
                  await api('chat', { text: t });
                  list.scrollTop = 1e9;
                  pull();
                } catch (x) {
                  box.value = t;
                  toast(x.message);
                }
              },
            },
            box,
            h('button.btn.red', { type: 'submit', 'aria-label': 'Send' }, icon('send')),
          )
        : h('button.btn.red.tall', { type: 'button', onclick: account }, 'Join to chat'),
    );
  paint();
  const off = social.listen(paint);
  panel = h(
    'section.chat',
    { 'aria-label': 'Chat' },
    h(
      'header',
      icon('chat'),
      h('b', 'Chat'),
      count,
      h('button.ib', { type: 'button', 'aria-label': 'Close chat', onclick: () => panel.shut() }, icon('close')),
    ),
    list,
    foot,
  );
  panel.shut = () => {
    open = false;
    clearTimeout(timer);
    off();
    panel.remove();
    panel = null;
    document.documentElement.classList.remove('chatting');
  };
  document.body.append(panel);
  document.documentElement.classList.add('chatting');
  pull();
}

// ---- race page ----
export function racePage() {
  const box = h('div.page');
  $('#main').append(box);
  let alive = true,
    timer = 0;
  const row = (r, i) =>
    h(
      'li' + (social.me?.name === r.name ? '.me2' : '') + (i < 3 ? '.p' + (i + 1) : ''),
      h('i', String(i + 1)),
      h('b', r.name),
      h('span', `${money(r.rounds)} bets`),
      h('span', r.best ? times(r.best) + ' best' : ''),
      h('strong', money(r.balance)),
    );
  const paint = b => {
    const m = b.me;
    fill(
      box,
      h(
        'section.banner.race',
        { style: '--c:#a35f0c' },
        h(
          'div',
          h('h1', 'Weekly race'),
          h(
            'p',
            `Everyone starts on 10,000 race credits. The biggest balance when the clock runs out wins the week. It’s for bragging rights, and there are no prizes.`,
          ),
          h(
            'div.row',
            social.me
              ? h('a.btn.white', { href: '#/dice' }, 'Play a race game')
              : h('button.btn.white', { type: 'button', onclick: account }, 'Join the race'),
            h('span.tag', icon('clock'), 'Ends in ' + span(b.ends - Date.now())),
          ),
        ),
        h('img.pic', { src: 'img/p-cup.webp', alt: '' }),
      ),
      m &&
        h(
          'div.stats.big',
          h('div', h('small', 'Your place'), h('b', m.rounds ? NTH(m.place) : 'Not placed')),
          h('div', h('small', 'Race credits'), h('b', money(m.balance))),
          h('div', h('small', 'Best win'), h('b', times(m.best))),
          h('div', h('small', 'Bets'), h('b', money(m.rounds))),
        ),
      m?.restart &&
        h(
          'button.btn.red',
          {
            type: 'button',
            onclick: async () => {
              try {
                social.me.race = (await api('restart', {})).race;
                tell();
                pull();
              } catch (x) {
                toast(x.message);
              }
            },
          },
          'Restart with 2,500 race credits',
        ),
      h(
        'section.shelf',
        h(
          'div.shelf-h',
          h('h2', 'Leaderboard'),
          h('span.tag', `${money(b.players)} ${b.players === 1 ? 'player' : 'players'}`),
        ),
        b.top.length
          ? h('ol.lead', b.top.map(row))
          : h('div.none', h('b', 'Nobody has played yet'), 'The first bet of the week takes first place.'),
      ),
      h(
        'section.shelf',
        h('div.shelf-h', h('h2', 'Race games')),
        h('p.sub', 'Turn on Race mode in any of these. The server deals every race round, so scores can’t be faked.'),
        h(
          'div.chipset',
          Object.keys(RACE).map(k => h('a.btn', { href: '#/' + k }, icon(k), byId[k].name)),
        ),
      ),
      b.last.length > 0 &&
        h(
          'section.shelf',
          h('div.shelf-h', h('h2', 'Last week')),
          h(
            'ol.lead',
            b.last.map((r, i) =>
              h('li.p' + (i + 1), h('i', String(i + 1)), h('b', r.name), h('strong', money(r.balance))),
            ),
          ),
        ),
    );
  };
  const pull = async () => {
    clearTimeout(timer);
    try {
      const b = await api('board');
      if (!alive) return;
      if (b.me && social.me) social.me.race = b.me;
      paint(b);
    } catch (e) {
      if (alive && !box.children.length)
        fill(
          box,
          h(
            'div.none',
            h('b', 'The race didn’t load'),
            e.message,
            h('button.btn', { type: 'button', onclick: pull }, 'Try again'),
          ),
        );
    }
    if (alive) timer = setTimeout(pull, 20000);
  };
  pull();
  const off = social.listen(() => {
    clearTimeout(timer);
    timer = setTimeout(pull, 50);
  });
  return () => {
    alive = false;
    clearTimeout(timer);
    off();
  };
}

/* Signing in, chat and the weekly race. These need a Vanta server, and only ever show what real people did. */
import { api } from './api.js';
import { store } from './store.js';
import { live } from './live.js';
import { h, $, fill, icon, money, times, toast, dialog, field, seg } from './ui.js';
import { RULES } from './core/games.js';
import { byId } from './games/index.js';
import { span } from './rewards.js';

const nth = n => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
/** `racing` is on while the game on screen is being played with race credits. */
export const social = { on: store.online, racing: false };
export async function signedIn(me) {
  await store.load(me);
  live.start();
  dispatchEvent(new Event('vanta:me'));
}
export async function signOut() {
  await api.post('logout').catch(() => {});
  await signedIn(null);
  location.hash = '#/';
  toast('Signed out');
}

/** Back into an account with a one-time code from an operator. */
function regain(who) {
  const name = h('input.in', {
    autocomplete: 'username',
    maxlength: 16,
    autocapitalize: 'off',
    spellcheck: 'false',
    required: true,
    value: who,
  });
  const reset = h('input.in', {
    autocomplete: 'off',
    autocapitalize: 'characters',
    spellcheck: 'false',
    maxlength: 40,
    required: true,
  });
  const next = h('input.in', { type: 'password', autocomplete: 'new-password', maxlength: 128, required: true });
  const err = h('p.err', { role: 'alert' });
  const go = h('button.btn.red.tall', { type: 'submit' }, 'Set new password');
  const d = dialog('Get back in', 'lock', [
    h(
      'p',
      'Ask whoever runs this Vanta for a reset code. They’ll check it’s really you. The code works once, for a day.',
    ),
    h(
      'form.form',
      {
        onsubmit: async e => {
          e.preventDefault();
          go.disabled = true;
          err.textContent = '';
          try {
            const r = await api.post('reset', { name: name.value.trim(), reset: reset.value.trim(), next: next.value });
            await signedIn(r.me);
            d.close();
            toast('Password changed. Your other devices are signed out');
          } catch (x) {
            err.textContent = x.message;
          }
          go.disabled = false;
        },
      },
      field('Name', name),
      field('Reset code', reset),
      field('New password', next),
      err,
      go,
      h('p.mute', 'For the next day, withdrawals wait for a person to check them.'),
    ),
  ]);
}

/** Sign in, or open an account. Once signed in, the same button goes to the dashboard. */
export function account(start) {
  if (store.ready) return (location.hash = '#/account');
  const { signup, setup } = store.info;
  let mode = start || (setup ? 'signup' : 'login');
  let two = false;
  const name = h('input.in', {
    autocomplete: 'username',
    maxlength: 16,
    autocapitalize: 'off',
    spellcheck: 'false',
    required: true,
  });
  const pass = h('input.in', { type: 'password', maxlength: 128, required: true });
  const code = h('input.in', { inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: 12 });
  const invite = h('input.in', {
    autocomplete: 'off',
    autocapitalize: 'characters',
    spellcheck: 'false',
    maxlength: 40,
  });
  const adult = h('input', { type: 'checkbox' });
  const over = h('label.tick', adult, h('span', 'I’m 18 or over'));
  const err = h('p.err', { role: 'alert' });
  const go = h('button.btn.red.tall', { type: 'submit' });
  const hint = h('p.mute');
  const codeRow = field('Two-step code, or a recovery code', code);
  const inviteRow = field(setup ? 'Owner code, printed when the server started' : 'Invite code', invite);
  const lost = h(
    'button.link',
    { type: 'button', onclick: () => (d.close(), regain(name.value)) },
    'Forgot your password?',
  );
  const paint = () => {
    const join = mode === 'signup';
    go.textContent = join ? 'Create account' : 'Sign in';
    over.hidden = !join;
    codeRow.hidden = !two || join;
    inviteRow.hidden = !join || (signup === 'open' && !setup);
    hint.textContent = join
      ? 'Use at least 10 characters, and a password you don’t use anywhere else. There’s no email on the account, so if you lose it, whoever runs this Vanta has to let you back in.'
      : '';
    lost.hidden = join;
    pass.autocomplete = join ? 'new-password' : 'current-password';
    err.textContent = '';
  };
  paint();
  const submit = async e => {
    e.preventDefault();
    go.disabled = true;
    err.textContent = '';
    try {
      const r = await api.post(mode, {
        name: name.value.trim(),
        pass: pass.value,
        adult: adult.checked,
        invite: invite.value.trim(),
        code: code.value.trim() || undefined,
      });
      await signedIn(r.me);
      d.close();
      toast(`Welcome${mode === 'login' ? ' back' : ''}, ${r.me.name}`);
    } catch (x) {
      if (x.two && !two) {
        two = true;
        paint();
        code.focus();
      }
      err.textContent = x.message;
    }
    go.disabled = false;
  };
  const d = dialog(mode === 'signup' ? 'Join Vanta' : 'Welcome to Vanta', 'user', [
    seg(
      [
        ['login', 'Sign in'],
        ['signup', 'New account'],
      ],
      mode,
      v => {
        mode = v;
        paint();
      },
    ),
    h(
      'form.form',
      { onsubmit: submit },
      field('Name', name),
      field('Password', pass),
      codeRow,
      inviteRow,
      over,
      err,
      go,
      lost,
      hint,
    ),
  ]);
  name.focus();
}

// ---- chat ----
let panel = null;
export function chat() {
  if (panel) return panel.shut();
  const list = h('div.msgs', { role: 'log', 'aria-live': 'polite' });
  const count = h('small');
  const box = h('input.in', { maxlength: 200, placeholder: 'Say something', 'aria-label': 'Message' });
  const foot = h('div.say');
  const seen = new Map();
  const staff = () => ['moderator', 'admin', 'owner'].includes(store.me?.role);
  const flag = m => async e => {
    const b = e.currentTarget;
    try {
      await (staff() ? api.post('moderate', { id: m.id, mute: 24 }) : api.post('report', { id: m.id }));
      b.disabled = true;
      toast(staff() ? `Message hidden and ${m.name} muted for a day` : 'Thanks, reported');
    } catch (x) {
      toast(x.message);
    }
  };
  const add = m => {
    if (seen.has(m.id)) return;
    list.querySelector('.quiet')?.remove();
    const low = list.scrollHeight - list.scrollTop - list.clientHeight < 80;
    const hue = [...m.name].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7) % 360;
    const el = h(
      'div.msg',
      h('i', { style: `--h:${hue}`, 'aria-hidden': 'true' }, m.name[0].toUpperCase()),
      h(
        'div',
        h(
          'b' + (m.staff ? '.mod' : ''),
          m.name,
          m.staff && h('em', 'Staff'),
          h('time', new Date(m.t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })),
        ),
        h('p', m.text),
      ),
      store.me &&
        store.me.name !== m.name &&
        h('button.ib', { type: 'button', 'aria-label': `Report ${m.name}’s message`, onclick: flag(m) }, icon('flag')),
    );
    seen.set(m.id, el);
    list.append(el);
    if (seen.size > 120) {
      const k = seen.keys().next().value;
      seen.get(k).remove();
      seen.delete(k);
    }
    if (low) list.scrollTop = 1e9;
  };
  const say = async e => {
    e.preventDefault();
    const text = box.value;
    if (!text.trim()) return;
    box.value = '';
    try {
      await api.post('chat', { text });
      list.scrollTop = 1e9;
    } catch (x) {
      box.value = text;
      toast(x.message);
    }
  };
  const paint = () =>
    fill(
      foot,
      store.ready
        ? h('form', { onsubmit: say }, box, h('button.btn.red', { type: 'submit', 'aria-label': 'Send' }, icon('send')))
        : h('button.btn.red.tall', { type: 'button', onclick: () => account() }, 'Sign in to chat'),
    );
  paint();
  const offs = [
    live.on('chat', add),
    live.on('unsay', ({ id }) => {
      seen.get(id)?.remove();
      seen.delete(id);
    }),
    live.on('online', n => (count.textContent = `${n} online`)),
    store.on(w => w === 'load' && paint()),
  ];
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
    offs.forEach(f => f());
    panel.remove();
    panel = null;
    document.documentElement.classList.remove('chatting');
  };
  document.body.append(panel);
  document.documentElement.classList.add('chatting');
  api.get('chat').then(
    x => {
      count.textContent = `${x.online} online`;
      x.list.forEach(add);
      if (!seen.size) fill(list, h('p.quiet', 'Nobody has said anything yet. Go first.'));
      list.scrollTop = 1e9;
    },
    x => fill(list, h('p.quiet', x.message)),
  );
}

// ---- race page ----
export function racePage() {
  const box = h('div.page');
  $('#main').append(box);
  let alive = true;
  let timer = 0;
  const row = (r, i) =>
    h(
      'li' + (store.me?.name === r.name ? '.me2' : '') + (i < 3 ? '.p' + (i + 1) : ''),
      h('i', String(i + 1)),
      h('b', r.name),
      h('span', `${money(r.rounds)} bets`),
      h('span', r.best ? times(r.best) + ' best' : ''),
      h('strong', money(r.balance / 100)),
    );
  const restart = async () => {
    try {
      store.wallet((await api.post('race/restart')).wallet);
      pull();
    } catch (x) {
      toast(x.message);
    }
  };
  const paint = b => {
    const m = b.me;
    const stat = (k, v) => h('div', h('small', k), h('b', v));
    fill(
      box,
      h(
        'section.banner.race',
        { style: '--c:#8a4f08' },
        h(
          'div',
          h('h1', 'Weekly race'),
          h(
            'p',
            'Everyone starts on 10,000 race credits. The biggest balance when the clock runs out wins the week. It’s for bragging rights, and there are no prizes.',
          ),
          h(
            'div.row',
            store.ready
              ? h('a.btn.white', { href: '#/dice' }, 'Play a race game')
              : h('button.btn.white', { type: 'button', onclick: () => account() }, 'Join the race'),
            h('span.tag', icon('clock'), 'Ends in ' + span(b.ends - Date.now())),
          ),
        ),
        h('img.pic', { src: 'img/p-cup.webp', alt: '' }),
      ),
      m &&
        h(
          'div.stats.big',
          stat('Your place', m.place ? nth(m.place) : 'Not placed'),
          stat('Race credits', money(m.balance / 100)),
          stat('Best win', times(m.best)),
          stat('Bets', money(m.rounds)),
        ),
      m?.restart && h('button.btn.red', { type: 'button', onclick: restart }, 'Restart with 2,500 race credits'),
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
        h('p.sub', 'Turn on Race mode in any game. Every round is dealt by the server, so scores can’t be faked.'),
        h(
          'div.chipset',
          Object.keys(RULES).map(k => h('a.btn', { href: '#/' + k }, icon(k), byId[k].name)),
        ),
      ),
      b.last.length > 0 &&
        h(
          'section.shelf',
          h('div.shelf-h', h('h2', 'Last week')),
          h(
            'ol.lead',
            b.last.map((r, i) =>
              h('li.p' + (i + 1), h('i', String(i + 1)), h('b', r.name), h('strong', money(r.balance / 100))),
            ),
          ),
        ),
    );
  };
  const pull = async () => {
    clearTimeout(timer);
    try {
      const b = await api.get('race');
      if (!alive) return;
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
  return () => {
    alive = false;
    clearTimeout(timer);
  };
}

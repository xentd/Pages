/* Safer play: reminders, limits, breaks and self-exclusion. The backend enforces all of it; these are the controls. */
import { api } from './api.js';
import { store } from './store.js';
import { BREAKS, EXCLUSIONS, LIMITS, PERIODS, REMINDERS } from './core/safer.js';
import { $, h, fill, icon, usd, toast, dialog, field, seg } from './ui.js';

const when = t => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
const hour = t => new Date(t).toLocaleString('en-GB', { weekday: 'long', hour: '2-digit', minute: '2-digit' });

/** Shown when a reminder is due. Betting stays paused until it's answered. */
export function reminder({ minutes, rounds, staked, paid }) {
  if ($('dialog.remind')) return;
  const net = (paid - staked) / 100;
  const box = (k, v) => h('div', h('small', k), h('b', v));
  const d = dialog('Time for a check-in', 'clock', [
    h('p', 'You asked to be told how it’s going.'),
    h(
      'div.stats',
      box('Playing for', `${minutes} min`),
      box('Bets', String(rounds)),
      box(net >= 0 ? 'You’re up' : 'You’re down', usd(Math.abs(net))),
    ),
    h(
      'button.btn.tall',
      {
        type: 'button',
        onclick: () => {
          d.close();
          location.hash = '#/account/safer';
        },
      },
      icon('pause'),
      'Take a break',
    ),
    h(
      'button.btn.red.tall',
      {
        type: 'button',
        onclick: async () => {
          await api.post('safer/seen').catch(e => toast(e.message));
          d.close();
        },
      },
      'Keep playing',
    ),
  ]);
  d.classList.add('remind');
}

/** The Safer play page. */
export async function saferPage(box) {
  let s = await api.get('safer');
  const act = async (path, body, done) => {
    try {
      const x = await api.post('safer/' + path, body);
      s = path === 'limit' ? x : await api.get('safer');
      toast(done);
      paint();
    } catch (e) {
      toast(e.message);
    }
  };
  /** Anything that can't be undone asks first, and says what will happen. */
  const sure = (title, text, label, f) => {
    const d = dialog(title, 'pause', [
      h('p', text),
      h(
        'button.btn.red.tall',
        {
          type: 'button',
          onclick: () => {
            d.close();
            f();
          },
        },
        label,
      ),
      h('button.btn.tall', { type: 'button', onclick: () => d.close() }, 'Not now'),
    ]);
  };
  const limitRow = l => {
    const part = l.amount ? Math.min(1, l.used / l.amount) : 1;
    return h(
      'li',
      h(
        'div',
        h('b', `${LIMITS[l.kind][0]}, ${PERIODS[l.period][0].toLowerCase()}`),
        l.amount === null ? h('span', 'Starts soon') : h('span', `${usd(l.used / 100)} of ${usd(l.amount / 100)}`),
      ),
      h('div.bar' + (part >= 1 ? '.full' : ''), h('i', { style: `width:${part * 100}%` })),
      l.pendingAt
        ? h('p.mute', `${l.pending === null ? 'Ends' : `Changes to ${usd(l.pending / 100)}`} on ${hour(l.pendingAt)}`)
        : h(
            'button.link',
            {
              type: 'button',
              onclick: () =>
                act('limit', { kind: l.kind, period: l.period, amount: null }, 'The limit ends in 24 hours'),
            },
            'Remove',
          ),
    );
  };
  function limits() {
    let kind = store.online ? 'deposit' : 'loss';
    let period = 'day';
    const amount = h('input.in', {
      type: 'number',
      inputmode: 'decimal',
      min: 0,
      step: 1,
      placeholder: '100',
      'aria-label': 'Limit in dollars',
    });
    const note = h('p.mute');
    const say = () => (note.textContent = `${LIMITS[kind][1]}.`);
    say();
    const kinds = Object.keys(LIMITS).filter(k => store.online || k !== 'deposit');
    return h(
      'section.card',
      h('h2', 'Limits'),
      h('p.mute', 'A new or lower limit starts at once. Raising or removing one takes 24 hours.'),
      s.limits.length > 0 && h('ul.limits', s.limits.map(limitRow)),
      h(
        'form.form',
        {
          onsubmit: e => {
            e.preventDefault();
            if (amount.value === '') return toast('Enter an amount');
            act('limit', { kind, period, amount: Math.round(+amount.value * 100) }, 'Limit saved');
          },
        },
        seg(
          kinds.map(k => [k, LIMITS[k][0].replace(' limit', '')]),
          kind,
          v => {
            kind = v;
            say();
          },
        ),
        note,
        seg(
          Object.entries(PERIODS).map(([k, v]) => [k, v[0]]),
          period,
          v => (period = v),
        ),
        h('div.join', field('Amount in dollars', amount), h('button.btn.red', { type: 'submit' }, 'Set limit')),
      ),
    );
  }
  const paint = () => {
    const out = s.excluded;
    const over = out && s.excludedUntil <= Date.now();
    fill(
      box,
      out &&
        h(
          'section.card.alert',
          h('h2', 'You’ve excluded yourself'),
          h(
            'p',
            over
              ? 'The time you chose has passed. It stays on until you decide to come back, and then for one more day.'
              : `Playing is switched off until ${when(s.excludedUntil)}. It can’t be ended early. You can still take money out.`,
          ),
          over &&
            (s.backAt > Date.now()
              ? h('p', `You can come back ${hour(s.backAt)}.`)
              : h(
                  'button.btn',
                  {
                    type: 'button',
                    onclick: () => act('return', {}, s.backAt ? 'Welcome back' : 'Come back tomorrow to finish'),
                  },
                  s.backAt ? 'Start playing again' : 'I want to come back',
                )),
        ),
      !out &&
        s.breakUntil > 0 &&
        h(
          'section.card.alert',
          h('h2', 'You’re on a break'),
          h(
            'p',
            `Playing is switched off until ${hour(s.breakUntil)}, ${when(s.breakUntil)}. It can’t be ended early.`,
          ),
        ),
      h(
        'div.cards',
        limits(),
        h(
          'div.stackup',
          h(
            'section.card',
            h('h2', 'Reminders'),
            h('p.mute', 'Pauses play to show how long you’ve been on and how much you’re up or down.'),
            seg(
              REMINDERS.map(m => [m, m ? `${m} min` : 'Off']),
              s.remind,
              v => act('remind', { minutes: v }, 'Reminder saved'),
            ),
          ),
          !out &&
            h(
              'section.card',
              h('h2', 'Take a break'),
              h('p.mute', 'Switches off betting, deposits and rewards. You can’t end it early.'),
              h(
                'div.chipset',
                BREAKS.map(([ms, t]) =>
                  h(
                    'button.btn',
                    {
                      type: 'button',
                      onclick: () =>
                        sure(
                          `A break of ${t}?`,
                          `You won’t be able to bet for ${t}, and nobody can switch it back on sooner.`,
                          `Start my break`,
                          () => act('break', { ms }, 'Your break has started'),
                        ),
                    },
                    t,
                  ),
                ),
              ),
            ),
          !out &&
            h(
              'section.card',
              h('h2', 'Self-exclusion'),
              h(
                'p.mute',
                'For when a break isn’t enough. It lasts six months at least, and it stays on after that until you ask to come back.',
              ),
              h(
                'div.chipset',
                EXCLUSIONS.map(([ms, t]) =>
                  h(
                    'button.btn',
                    {
                      type: 'button',
                      onclick: () =>
                        sure(
                          `Exclude yourself for ${t}?`,
                          `Betting, deposits, rewards and chat stop now, until at least ${when(Date.now() + ms)}. This can’t be undone.`,
                          'Exclude me',
                          () => act('exclude', { ms }, 'You’re excluded'),
                        ),
                    },
                    t,
                  ),
                ),
              ),
            ),
          h(
            'section.card',
            h('h2', 'Talk to someone'),
            h(
              'p.mute',
              'If gambling is causing you or someone close to you harm, free and confidential help is there day and night.',
            ),
            h(
              'a.btn',
              { href: 'https://www.gamcare.org.uk/', rel: 'noopener', target: '_blank' },
              'GamCare, or call 0808 8020 133',
            ),
          ),
        ),
      ),
      !store.online &&
        h(
          'p.mute',
          'On this copy of Vanta these controls are kept in your browser. On a Vanta server they belong to your account.',
        ),
    );
  };
  paint();
}

/* The virtual dealers. They are made up, and every table that shows one says so. Each has a studio picture and a set of
   spoken lines in sfx/voice/<id>/. To use filmed clips instead, add them under `film` by line name, or `idle` for the
   picture between lines: { idle: 'img/elena-idle.mp4', bets: 'img/elena-bets.mp4' }. */
import { h, fill, calm } from './ui.js';
import { voice } from './sound.js';

const NUM = [
  'zero',
  'one',
  'two',
  'three',
  'four',
  'five',
  'six',
  'seven',
  'eight',
  'nine',
  'ten',
  'eleven',
  'twelve',
  'thirteen',
  'fourteen',
  'fifteen',
  'sixteen',
  'seventeen',
  'eighteen',
  'nineteen',
  'twenty',
];
const word = n => (n <= 20 ? NUM[n] : n === 30 ? 'thirty' : `${n > 30 ? 'thirty' : 'twenty'}-${NUM[n % 10]}`);
const cap = s => s[0].toUpperCase() + s.slice(1);
const REDS = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
const ROULETTE = {
  hello: 'Welcome to Vanta Roulette. I’m Elena, your virtual dealer.',
  bets: 'Place your bets, please.',
  bets2: 'Next round. Bets are open.',
  last: 'Last few seconds.',
  done: 'No more bets, thank you.',
  spin: 'And the ball is away.',
  yours: 'That one’s yours. Well played.',
  ...Object.fromEntries(
    Array.from({ length: 37 }, (_, n) => [
      'n' + n,
      n ? `${cap(word(n))}. ${REDS.has(n) ? 'Red' : 'Black'}, ${n % 2 ? 'odd' : 'even'}.` : 'Zero. Green.',
    ]),
  ),
};
const BACCARAT = {
  hello: 'Good to see you. I’m Marcus, your virtual dealer for baccarat.',
  bets: 'Place your bets, please.',
  bets2: 'New hand. Bets are open.',
  last: 'Last few seconds.',
  done: 'No more bets, thank you.',
  pthird: 'Player draws a third card.',
  bthird: 'Banker draws.',
  natural: 'We have a natural.',
  yours: 'Nicely done.',
  ...Object.fromEntries(
    Array.from({ length: 10 }, (_, n) => n).flatMap(n => [
      ['player' + n, `Player wins, with ${word(n)}.`],
      ['banker' + n, `Banker wins, with ${word(n)}.`],
      ['tie' + n, `It’s a tie, on ${word(n)}.`],
    ]),
  ),
};
export const DEALERS = {
  elena: { name: 'Elena', lines: ROULETTE, film: {} },
  marcus: { name: 'Marcus', lines: BACCARAT, film: {} },
};

/** The dealer's half of the screen. say('done') speaks a line, shows it as a caption, and resolves when it ends. */
export function dealer(id) {
  const me = DEALERS[id];
  const still = h('img.studio-pic', { src: `img/live-${id}.webp`, alt: `${me.name}, a virtual dealer, at the table` });
  const film = h('video.studio-film', { playsinline: true, muted: true, hidden: true, preload: 'auto' });
  const caption = h('p.says', { 'aria-live': 'polite' });
  const mark = h('i.talk', { 'aria-hidden': 'true' }, h('i'), h('i'), h('i'));
  const el = h(
    'div.studio' + (calm() ? '' : '.alive'),
    still,
    film,
    h('div.host', mark, h('span', h('b', me.name), h('small', 'Virtual dealer'))),
    caption,
  );
  let turn = 0;
  let stop = null;
  return {
    el,
    async say(line) {
      const text = me.lines[line];
      if (!text) return;
      const mine = ++turn;
      stop?.();
      fill(caption, text);
      caption.classList.add('on');
      el.classList.add('talking');
      const clip = me.film[line];
      if (clip) {
        film.src = clip;
        film.hidden = false;
        film.play().catch(() => {});
      }
      const v = voice(id, line);
      stop = v.stop;
      await v.done;
      if (mine !== turn) return;
      el.classList.remove('talking');
      film.hidden = true;
      setTimeout(() => mine === turn && caption.classList.remove('on'), 900);
    },
    hush() {
      turn++;
      stop?.();
      el.classList.remove('talking');
      caption.classList.remove('on');
    },
  };
}

/* The virtual dealers. They are made up, and every table that shows one says so. Each has a studio picture, spoken lines
   in sfx/voice/<id>/ and a short film of every line in vid/<id>/, plus idle.mp4 for the time between lines. Every film
   starts and ends on the same pose, so any two can follow each other. Films of a real dealer can go in the same places. */
import { h, fill, calm } from './ui.js';
import { voice, rehearse } from './sound.js';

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
const BLACKJACK = {
  hello: 'Welcome to blackjack. I’m Nadia, your virtual dealer.',
  bets: 'Place your bet, please.',
  luck: 'Good luck.',
  move: 'Your move.',
  second: 'And your next hand.',
  ace: 'Dealer shows an ace. Insurance?',
  split: 'Splitting the pair.',
  double: 'Doubling down. One card.',
  bj: 'Blackjack! Well played.',
  dbj: 'Dealer has blackjack.',
  bjpush: 'Both have blackjack. It’s a push.',
  bust: 'That’s too many.',
  dbust: 'Dealer busts. You win.',
  win: 'You win. Nicely done.',
  lose: 'Dealer wins this one.',
  push: 'It’s a push. Your bet comes back.',
  side: 'And your side bet pays.',
  ...Object.fromEntries([17, 18, 19, 20, 21].map(n => ['d' + n, `Dealer has ${word(n)}.`])),
};
export const DEALERS = {
  elena: { name: 'Elena', lines: ROULETTE },
  marcus: { name: 'Marcus', lines: BACCARAT },
  maya: {
    name: 'Maya',
    lines: { ...ROULETTE, hello: 'Welcome to Speed Roulette. I’m Maya, your virtual dealer.' },
  },
  daniel: {
    name: 'Daniel',
    lines: { ...BACCARAT, hello: 'Welcome to Speed Baccarat. I’m Daniel, your virtual dealer.' },
  },
  nadia: { name: 'Nadia', lines: BLACKJACK },
};

/** The films, kept in memory once fetched so a line never waits for the network. */
const reel = new Map();
const film = (id, line) => {
  const k = `vid/${id}/${line}.mp4`;
  if (!reel.has(k))
    reel.set(
      k,
      fetch(k)
        .then(r => (r.ok ? r.blob() : Promise.reject(r)))
        .then(b => URL.createObjectURL(b))
        .catch(() => (reel.delete(k), null)),
    );
  return reel.get(k);
};
const soon = (p, ms) => Promise.race([p, new Promise(f => setTimeout(f, ms, null))]);
const roll = o => h('video', { playsinline: true, muted: true, preload: 'auto', 'aria-hidden': 'true', ...o });

/** The dealer's half of the screen. say('done') speaks a line, shows it as a caption, and resolves when it ends. */
export function dealer(id) {
  const me = DEALERS[id];
  const still = calm();
  const pic = h('img.studio-pic', { src: `img/live-${id}.webp`, alt: `${me.name}, a virtual dealer, at the table` });
  const idle = roll({ loop: true, class: 'studio-film' });
  const talk = roll({ class: 'studio-film' });
  idle.muted = talk.muted = true; // the attribute alone doesn't count when a video is made in script
  const caption = h('p.says', { 'aria-live': 'polite' });
  const mark = h('i.talk', { 'aria-hidden': 'true' }, h('i'), h('i'), h('i'));
  const el = h(
    'div.studio' + (still ? '' : '.alive'),
    h('div.frame', pic, !still && [idle, talk]),
    h('div.host', mark, h('span', h('b', me.name), h('small', 'Virtual dealer'))),
    caption,
  );
  let turn = 0;
  let stop = null;
  if (!still)
    film(id, 'idle').then(src => {
      if (!src) return;
      idle.src = src;
      idle.play().then(
        () => idle.classList.add('on'),
        () => {}, // the browser won't start a film by itself, so the picture stays
      );
    });
  talk.addEventListener('ended', () => talk.classList.remove('on'));
  return {
    el,
    /** Fetches lines ahead of time, voice and film. */
    learn(lines) {
      rehearse(id, lines);
      if (!still) lines.forEach(l => film(id, l));
    },
    async say(line) {
      const text = me.lines[line];
      if (!text) return;
      const mine = ++turn;
      stop?.();
      const src = still ? null : await soon(film(id, line), 500);
      if (mine !== turn) return;
      fill(caption, text);
      caption.classList.add('on');
      el.classList.add('talking');
      if (src) {
        talk.src = src;
        await soon(
          talk.play().then(
            () => talk.classList.add('on'),
            () => {},
          ),
          300,
        );
        if (mine !== turn) return;
      }
      const v = voice(id, line);
      stop = v.stop;
      await v.done;
      if (mine !== turn) return;
      el.classList.remove('talking');
      setTimeout(() => mine === turn && caption.classList.remove('on'), 900);
    },
    hush() {
      turn++;
      stop?.();
      talk.pause();
      idle.pause();
      el.classList.remove('talking');
      caption.classList.remove('on');
    },
  };
}

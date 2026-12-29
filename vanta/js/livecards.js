/* The live tables' cards. Each shows the dealer, the clock and the last results of a table as it really stands. */
import { store } from './store.js';
import { h, fill, usd, calm } from './ui.js';
import { REDS } from './core/engine.js';
import { liveById } from './core/catalog.js';

/** One past result, as a small chip. */
export const chipOf = (game, out) =>
  game === 'roulette'
    ? h('span.' + (out.n === 0 ? 'g' : REDS.has(out.n) ? 'r' : 'k'), String(out.n))
    : h('span.' + { player: 'k', banker: 'r', tie: 'g' }[out.winner], out.winner[0].toUpperCase());

/** A silent loop over a still picture. It loads when it's nearly in view, and not at all on a data saver or with reduced
    motion on. */
export function moving(src, still) {
  if (calm() || navigator.connection?.saveData) return still;
  const v = h('video.pic.loop', { playsinline: true, loop: true, preload: 'none', 'aria-hidden': 'true' });
  v.muted = true;
  const eye = new IntersectionObserver(
    ([e]) => {
      if (!v.isConnected) return eye.disconnect();
      if (!e.isIntersecting) return v.pause();
      if (!v.src) v.src = src;
      v.play().then(
        () => v.classList.add('on'),
        () => {},
      );
    },
    { rootMargin: '80px' },
  );
  eye.observe(v);
  return [still, v];
}

// ---- one clock for every card on the page ----
const LOOK = 4000;
const cards = new Set();
let beat = 0;
let asked = 0;
let known = {};
async function look() {
  asked = performance.now();
  try {
    const at = performance.now();
    const { list } = await store.tables();
    known = Object.fromEntries(list.map(t => [t.id, { ...t, ends: at + t.left }]));
  } catch {
    known = {}; // the cards still work as links
  }
  cards.forEach(c => c.paint(known[c.id]));
}
function tick() {
  for (const c of cards) if (!c.el.isConnected) cards.delete(c);
  if (!cards.size) {
    clearInterval(beat);
    beat = 0;
    return;
  }
  if (document.hidden) return;
  const now = performance.now();
  const over = Object.values(known).some(t => t.ends < now - 150);
  if (now - asked > (over ? 700 : LOOK)) look();
  cards.forEach(c => c.count(known[c.id]));
}
function follow(card) {
  cards.add(card);
  card.paint(known[card.id]);
  if (beat) return;
  asked = 0;
  beat = setInterval(tick, 250);
}

/** The card of a table with its own dealer, which starts when the player does. */
export const hostRoom = t =>
  h(
    'a.room.liveroom',
    { href: `#/${t.game}/${t.id}` },
    moving(
      `vid/${t.dealer}/card.mp4`,
      h('img.pic', { src: `img/live-${t.dealer}.webp`, alt: '', decoding: 'async', loading: 'lazy' }),
    ),
    h('span.kind', 'Blackjack'),
    h('span.virtual', 'Virtual dealer'),
    h(
      'div',
      h('b', t.name),
      h('span.now.open', h('i'), h('b', 'Always open')),
      h('span', `${usd(t.min)} to ${usd(t.max)}`),
      h('small', `${t.host}, side bets on every hand`),
    ),
  );
/** A live table's card. */
export function liveRoom(t) {
  const state = h('span.now', { hidden: true }, h('i'), h('b'));
  const past = h('div.past', { 'aria-hidden': 'true' });
  const people = h('small.here');
  const el = h(
    'a.room.liveroom',
    {
      href: `#/live/${t.id.slice(5)}`,
    },
    moving(
      `vid/${t.dealer}/card.mp4`,
      h('img.pic', { src: `img/live-${t.dealer}.webp`, alt: '', decoding: 'async', loading: 'lazy' }),
    ),
    h('span.kind', t.game === 'roulette' ? 'Roulette' : 'Baccarat'),
    h('span.virtual', 'Virtual dealer'),
    past,
    h(
      'div',
      h('b', t.name),
      state,
      h('span', `${usd(t.min)} to ${usd(t.max)}`),
      people,
      h('small', `${t.host}, ${t.game === 'roulette' ? 'single zero' : 'tie pays 8 to 1'}`),
    ),
  );
  let shown = '';
  follow({
    id: t.id,
    el,
    paint(x) {
      state.hidden = !x;
      if (!x) return;
      const key = x.past.map(r => r.no).join();
      if (key !== shown) {
        shown = key;
        fill(
          past,
          x.past.map(r => chipOf(liveById[t.id].game, r.out)),
        );
      }
      people.textContent = x.watching ? `${x.watching} playing` : '';
      this.count(x);
    },
    count(x) {
      if (!x) return;
      const open = x.phase === 'bet';
      const n = Math.max(0, Math.ceil((x.ends - performance.now()) / 1000));
      state.classList.toggle('open', open);
      state.lastChild.textContent = open ? `Bets open ${n}s` : t.game === 'roulette' ? 'Ball in play' : 'Cards out';
    },
  });
  return el;
}

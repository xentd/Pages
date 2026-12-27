// Ranks, rakeback and weekly challenges. All rewards are free credits.
import { store, cents } from './store.js';
import { byId } from './games/index.js';
export const RANKS = [
  { id: 'bronze', name: 'Bronze', from: 0, daily: 1000, rake: 10, prize: 0 },
  { id: 'silver', name: 'Silver', from: 25e3, daily: 2000, rake: 12, prize: 2500 },
  { id: 'gold', name: 'Gold', from: 1e5, daily: 4000, rake: 15, prize: 7500 },
  { id: 'platinum', name: 'Platinum', from: 3e5, daily: 6000, rake: 20, prize: 15000 },
  { id: 'emerald', name: 'Emerald', from: 1e6, daily: 9000, rake: 25, prize: 30000 },
  { id: 'ruby', name: 'Ruby', from: 3e6, daily: 12000, rake: 30, prize: 60000 },
  { id: 'diamond', name: 'Diamond', from: 8e6, daily: 16000, rake: 40, prize: 1e5 },
  { id: 'onyx', name: 'Onyx', from: 2e7, daily: 25000, rake: 50, prize: 25e4 },
];
/** The dark end of each rank picture, for text to sit on. */
export const TONE = {
  bronze: '#3f2110',
  silver: '#343b45',
  gold: '#53380a',
  platinum: '#434b57',
  emerald: '#06351f',
  ruby: '#520816',
  diamond: '#254d68',
  onyx: '#14151a',
};
export function rank() {
  const w = store.state.wagered,
    i = RANKS.findLastIndex(t => w >= t.from),
    next = RANKS[i + 1];
  return {
    ...RANKS[i],
    i,
    next,
    left: next ? cents(next.from - w) : 0,
    part: next ? (w - RANKS[i].from) / (next.from - RANKS[i].from) : 1,
  };
}
/** Rank-up prizes that have been reached but not collected. */
export const rankPrize = () => RANKS.slice(store.state.rank + 1, rank().i + 1).reduce((a, r) => a + r.prize, 0);
export function claimRank() {
  const n = rankPrize();
  if (n) {
    store.patch({ rank: rank().i });
    store.give(n);
  }
  return n;
}
export function claimRake() {
  const n = Math.floor(store.state.rake * 100) / 100;
  if (n < 1) return 0;
  store.patch({ rake: 0 });
  store.give(n);
  return n;
}

export const MIN_BET = 10;
const POOL = [
  ['crash', 10, 3000],
  ['limbo', 50, 6000],
  ['mines', 5, 2000],
  ['plinko', 20, 5000],
  ['tower', 8, 3000],
  ['heist', 5, 2000],
  ['coinflip', 15, 4000],
  ['wheel', 5, 2500],
  ['poker', 9, 6000],
  ['hilo', 8, 3000],
  ['keno', 10, 4000],
  ['blackjack', 2.5, 1500],
  ['roulette', 12, 5000],
  ['dice', 15, 3500],
  ['crash', 25, 6000],
  ['mines', 20, 5000],
];
const DAY = 864e5,
  week = () => Math.floor((Date.now() / DAY + 3) / 7);
export const weekLeft = () => ((week() + 1) * 7 - 3) * DAY - Date.now();
const fresh = () => {
  if (store.state.tasks.week !== week()) store.patch({ tasks: { week: week(), done: {} } });
};
/** Eight challenges, the same for everyone, changing every Monday. */
export function challenges() {
  fresh();
  const w = week(),
    n = POOL.length;
  return Array.from({ length: 8 }, (_, i) => {
    const [g, x, prize] = POOL[(w * 5 + i * 3) % n];
    return { key: g + x, g, x, prize, state: store.state.tasks.done[g + x] || 'open' };
  });
}
export function claimTask(t) {
  if (store.state.tasks.done[t.key] !== 'ready') return 0;
  store.patch({ tasks: { ...store.state.tasks, done: { ...store.state.tasks.done, [t.key]: 'claimed' } } });
  store.give(t.prize);
  return t.prize;
}
export const ready = () =>
  challenges().filter(t => t.state === 'ready').length + (rankPrize() ? 1 : 0) + (store.dailyIn() ? 0 : 1);

const heard = new Set(); /** Told about ('rank', rank) and ('task', challenge) as they happen. */
export const onReward = f => heard.add(f);
let was = rank().i;
store.on((what, r) => {
  if (what !== 'round' || !r) {
    if (what === 'round') was = rank().i;
    return;
  }
  const now = rank();
  store.patch({ rake: store.state.rake + (r.b * 0.01 * now.rake) / 100 });
  if (now.i > was) heard.forEach(f => f('rank', now));
  was = now.i;
  if (r.b >= MIN_BET)
    for (const t of challenges())
      if (t.state === 'open' && t.g === r.g && r.p / r.b >= t.x - 1e-9) {
        store.patch({ tasks: { ...store.state.tasks, done: { ...store.state.tasks.done, [t.key]: 'ready' } } });
        heard.forEach(f => f('task', t));
      }
});
export const taskText = t => `Win ${t.x}× or more on ${byId[t.g].name}`;

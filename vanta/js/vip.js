/* Ranks and challenges, ready for the pages. The rules are in core/rewards.js, and the backend does the paying. */
import { store } from './store.js';
import { byId } from './games/index.js';
import { RANKS as RAW, TASK_MIN_STAKE, tasksFor, weekEnds, weekOf } from './core/rewards.js';

const dollars = r => ({ ...r, from: r.from / 100, daily: r.daily / 100, prize: r.prize / 100 });
export const RANKS = RAW.map(dollars);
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
  const r = store.state.rank;
  return { ...dollars(r), next: r.next && dollars(r.next), left: r.left / 100 };
}
export const MIN_BET = TASK_MIN_STAKE / 100;
export const weekLeft = () => weekEnds() - Date.now();
export const challenges = () => {
  const { tasks, week } = store.state;
  return tasksFor(weekOf()).map(t => ({
    ...t,
    prize: t.prize / 100,
    state: (week === weekOf() && tasks[t.key]) || 'open',
  }));
};
/** How many rewards are waiting to be collected. */
export const ready = () =>
  store.ready
    ? challenges().filter(t => t.state === 'ready').length + (store.state.prize ? 1 : 0) + (store.dailyIn() ? 0 : 1)
    : 0;

const heard = new Set();
/** Told about ('rank', rank) and ('task', challenge) as they happen. */
export const onReward = f => heard.add(f);
let was = null;
let had = {};
store.on(what => {
  if (!store.ready) return;
  const now = rank();
  const done = challenges().filter(t => t.state === 'ready');
  if (what === 'round') {
    if (was !== null && now.i > was) heard.forEach(f => f('rank', now));
    done.filter(t => !had[t.key]).forEach(t => heard.forEach(f => f('task', t)));
  }
  if (what === 'round' || what === 'load' || what === 'rewards') {
    was = now.i;
    had = Object.fromEntries(done.map(t => [t.key, 1]));
  }
});
export const taskText = t => `Win ${t.x}× or more on ${byId[t.g].name}`;

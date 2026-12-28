/* Safer-play rules, shared by the server and the browser: limits, breaks and self-exclusion.
   Making a control stricter always happens at once. Loosening one waits a day, so it can't be done in the moment. */
export const HOUR = 36e5;
export const DAY = 24 * HOUR;
export const COOLING = DAY;
export const PERIODS = { day: ['A day', DAY], week: ['A week', 7 * DAY], month: ['30 days', 30 * DAY] };
/** Only a cap on the total paid in may be called a deposit limit. */
export const LIMITS = {
  deposit: ['Deposit limit', 'The most you can pay in, before any withdrawals'],
  loss: ['Loss limit', 'The most you can lose, after wins'],
  stake: ['Spending limit', 'The most you can bet in total'],
};
export const REMINDERS = [0, 15, 30, 60]; // minutes
export const BREAKS = [
  [DAY, '24 hours'],
  [7 * DAY, '1 week'],
  [30 * DAY, '30 days'],
];
export const EXCLUSIONS = [
  [182 * DAY, '6 months'],
  [365 * DAY, '1 year'],
  [5 * 365 * DAY, '5 years'],
];
export const SESSION_GAP = 30 * 60e3; // a new session starts after half an hour away

/** The limit in force now: a pending change takes over once its day is up. */
export const inForce = (l, now) => (l.pendingAt && l.pendingAt <= now ? l.pending : l.amount);
/** Works out what a requested change does. null means no limit. */
export function changeLimit(old, amount, now) {
  const cur = old ? inForce(old, now) : null;
  const stricter = amount !== null && (cur === null || amount <= cur);
  return stricter
    ? { amount, pending: null, pendingAt: null }
    : { amount: cur, pending: amount, pendingAt: now + COOLING };
}
const money = c => '$' + (c / 100).toLocaleString('en-GB', { minimumFractionDigits: c % 100 ? 2 : 0 });
/** used is { stake, paid, deposit } for the period. Returns a sentence when the bet or deposit would break a limit. */
export function breaks(kind, period, limit, used, extra) {
  if (limit === null) return null;
  const spent = kind === 'loss' ? used.stake - used.paid : used[kind];
  if (spent + extra <= limit) return null;
  const left = Math.max(0, limit - Math.max(0, spent));
  const name = LIMITS[kind][0].toLowerCase();
  return `That goes over your ${name} of ${money(limit)} ${{ day: 'a day', week: 'a week', month: 'for 30 days' }[period]}. You have ${money(left)} left`;
}

/* What each kind of money is allowed to do. "live" follows the UK rules for online casino games:
   five seconds between rounds, no autobet, no faster play, no buying a slot's feature, and one game at a time. Slots are capped at 2 a spin, the limit
   for players aged 18 to 24, until ages are checked. From 25 it is 5. */
export const POLICY = {
  demo: { autobet: true, fast: true, buy: true, cycle: 0, together: 12 },
  test: { autobet: true, fast: true, buy: true, cycle: 0, together: 12 },
  live: { autobet: false, fast: false, buy: false, cycle: 5000, together: 1, slotStake: 200 },
};

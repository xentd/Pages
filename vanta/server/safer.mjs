/* Safer play, enforced where the bets are placed: limits, reminders, breaks and self-exclusion. */
import { q, atomic } from './db.mjs';
import { audit } from './audit.mjs';
import { refuse } from './util.mjs';
import {
  BREAKS,
  COOLING,
  EXCLUSIONS,
  HOUR,
  LIMITS,
  PERIODS,
  REMINDERS,
  SESSION_GAP,
  breaks,
  changeLimit,
  inForce,
} from '../js/core/safer.js';

/** Adds to the hour's running totals. */
export function spend(user, { stake = 0, paid = 0, deposit = 0 }) {
  q(
    'INSERT INTO hours(user,hour,stake,paid,deposit) VALUES(?,?,?,?,?) ON CONFLICT DO UPDATE SET stake=stake+excluded.stake, paid=paid+excluded.paid, deposit=deposit+excluded.deposit',
  ).run(user, Math.floor(Date.now() / HOUR), stake, paid, deposit);
}
export const used = (user, period) =>
  q(
    'SELECT COALESCE(SUM(stake),0) stake, COALESCE(SUM(paid),0) paid, COALESCE(SUM(deposit),0) deposit FROM hours WHERE user=? AND hour>?',
  ).get(user, Math.floor((Date.now() - PERIODS[period][1]) / HOUR));

function checkLimits(user, kinds, amount) {
  for (const l of q('SELECT * FROM limits WHERE user=?').all(user)) {
    if (!kinds.includes(l.kind)) continue;
    const text = breaks(
      l.kind,
      l.period,
      inForce({ amount: l.amount, pending: l.pending, pendingAt: l.pending_at }, Date.now()),
      used(user, l.period),
      amount,
    );
    if (text) refuse(403, text, { limit: true });
  }
}
export function allowed(u) {
  const now = Date.now();
  if (u.excluded)
    refuse(
      403,
      u.excluded_until > now
        ? 'You’ve excluded yourself from playing'
        : 'Your self-exclusion is still on. You can end it in Safer play',
      { safer: true },
    );
  if (u.break_until > now) refuse(403, 'You’re taking a break from playing', { safer: true });
}
/** The visit in progress. A new one starts after half an hour away. */
export function visitFor(u) {
  const now = Date.now();
  const v = q('SELECT * FROM visits WHERE user=? ORDER BY id DESC LIMIT 1').get(u.id);
  if (v && now - v.last < SESSION_GAP) {
    q('UPDATE visits SET last=? WHERE id=?').run(now, v.id);
    return v;
  }
  const id = q('INSERT INTO visits(user,started,last,reminded) VALUES(?,?,?,?)').run(
    u.id,
    now,
    now,
    now,
  ).lastInsertRowid;
  return q('SELECT * FROM visits WHERE id=?').get(id);
}
/** Refuses a bet that the player's own controls don't allow. Moves in a round already started are only checked for limits. */
export function allowPlay(u, stake, inRound) {
  if (!inRound) {
    allowed(u);
    const v = visitFor(u);
    if (u.remind && Date.now() - v.reminded >= u.remind * 6e4)
      refuse(409, 'Time for your reminder', {
        remind: {
          minutes: Math.round((Date.now() - v.started) / 6e4),
          rounds: v.rounds,
          staked: v.staked,
          paid: v.paid,
        },
      });
  }
  if (stake) checkLimits(u.id, ['loss', 'stake'], stake);
}
export function allowDeposit(u, amount) {
  allowed(u);
  checkLimits(u.id, ['deposit'], amount);
}
export const seenReminder = u => q('UPDATE visits SET reminded=? WHERE id=?').run(Date.now(), visitFor(u).id);

export function controls(u) {
  const now = Date.now();
  const rows = q('SELECT * FROM limits WHERE user=?').all(u.id);
  return {
    limits: rows
      .map(l => {
        const o = { amount: l.amount, pending: l.pending, pendingAt: l.pending_at };
        const n = used(u.id, l.period);
        return {
          kind: l.kind,
          period: l.period,
          amount: inForce(o, now),
          ...(l.pending_at > now && { pending: l.pending, pendingAt: l.pending_at }),
          used: l.kind === 'loss' ? Math.max(0, n.stake - n.paid) : n[l.kind],
        };
      })
      .filter(l => l.amount !== null || l.pendingAt),
    remind: u.remind,
    breakUntil: u.break_until > now ? u.break_until : 0,
    excluded: !!u.excluded,
    excludedUntil: u.excluded_until,
    backAt: u.back_at,
  };
}
export function setLimit(u, { kind, period, amount }) {
  if (!Object.hasOwn(LIMITS, kind) || !Object.hasOwn(PERIODS, period)) refuse(400, 'Unknown limit');
  if (amount !== null && !(Number.isInteger(amount) && amount >= 0 && amount <= 1e11))
    refuse(400, 'Enter an amount in dollars');
  atomic(() => {
    const old = q('SELECT * FROM limits WHERE user=? AND kind=? AND period=?').get(u.id, kind, period);
    const next = changeLimit(
      old && { amount: old.amount, pending: old.pending, pendingAt: old.pending_at },
      amount,
      Date.now(),
    );
    if (!old && amount === null) return;
    q(
      'INSERT INTO limits VALUES(?,?,?,?,?,?) ON CONFLICT DO UPDATE SET amount=excluded.amount, pending=excluded.pending, pending_at=excluded.pending_at',
    ).run(u.id, kind, period, next.amount, next.pending, next.pendingAt);
    audit(u.id, u.id, 'limit changed', { kind, period, amount, from: next.pendingAt || Date.now() });
  });
}
export function setReminder(u, minutes) {
  if (!REMINDERS.includes(minutes)) refuse(400, 'Choose one of the reminder times');
  q('UPDATE users SET remind=? WHERE id=?').run(minutes, u.id);
  audit(u.id, u.id, 'reminder changed', { minutes });
}
export function takeBreak(u, ms) {
  if (!BREAKS.some(b => b[0] === ms)) refuse(400, 'Choose how long');
  const until = Math.max(u.break_until, Date.now() + ms); // a break can be made longer, never shorter
  q('UPDATE users SET break_until=? WHERE id=?').run(until, u.id);
  audit(u.id, u.id, 'break started', { until });
}
export function exclude(u, ms) {
  if (!EXCLUSIONS.some(e => e[0] === ms)) refuse(400, 'Choose how long');
  const until = Math.max(u.excluded_until, Date.now() + ms);
  q('UPDATE users SET excluded=1, excluded_until=?, back_at=NULL WHERE id=?').run(until, u.id);
  audit(u.id, u.id, 'self-excluded', { until });
}
/** After the exclusion ends it stays on until the player asks to come back, and then for one more day. */
export function comeBack(u) {
  const now = Date.now();
  if (!u.excluded || u.excluded_until > now) refuse(403, 'Your self-exclusion hasn’t ended yet');
  if (!u.back_at) {
    q('UPDATE users SET back_at=? WHERE id=?').run(now + COOLING, u.id);
    audit(u.id, u.id, 'asked to end self-exclusion', {});
  } else if (u.back_at <= now) {
    q('UPDATE users SET excluded=0, back_at=NULL WHERE id=?').run(u.id);
    audit(u.id, u.id, 'self-exclusion ended', {});
  } else refuse(403, 'You can come back once the last day is up');
}

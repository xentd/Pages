/* Rewards and swaps. Every one is a transfer out of the house's rewards account, so promotions show up in the books. */
import { q, atomic } from './db.mjs';
import { account, post, HOUSE } from './ledger.mjs';
import { audit } from './audit.mjs';
import { refuse } from './util.mjs';
import { allowed } from './safer.mjs';
import { walletOf } from './play.mjs';
import { coinById } from '../js/core/coins.js';
import { DAY, RAKE_UNIT, RANKS, rankFor, rankPrize, tasksFor, weekOf } from '../js/core/rewards.js';

const coinOf = id => coinById[String(id).toLowerCase()]?.sym || refuse(400, 'Choose a coin');
function pay(user, kind, ref, amount, coin) {
  post(kind, user, ref, [
    [account(user, 'test', coin), amount],
    [account(HOUSE, 'test', coin, 'rewards'), -amount],
  ]);
  return amount;
}
export function claim(u, { what, key, coin }) {
  allowed(u);
  const asset = coinOf(coin);
  const amount = atomic(() => {
    const r = q('SELECT * FROM rewards WHERE user=?').get(u.id);
    const now = Date.now();
    if (what === 'daily') {
      if (now < r.daily_at + DAY) refuse(400, 'You’ve already had today’s drop');
      q('UPDATE rewards SET daily_at=? WHERE user=?').run(now, u.id);
      return pay(u.id, 'daily drop', `${u.id}:${now}`, rankFor(r.wagered).daily, asset);
    }
    if (what === 'rake') {
      const cents = Math.floor(r.rake / RAKE_UNIT);
      if (cents < 100) refuse(400, 'Rakeback can be claimed from $1');
      q('UPDATE rewards SET rake=rake-? WHERE user=?').run(cents * RAKE_UNIT, u.id);
      return pay(u.id, 'rakeback', `${u.id}:${now}`, cents, asset);
    }
    if (what === 'rank') {
      const prize = rankPrize(r.wagered, r.claimed);
      const { i } = rankFor(r.wagered);
      if (!prize) refuse(400, 'There’s no prize waiting');
      q('UPDATE rewards SET claimed=? WHERE user=?').run(i, u.id);
      return pay(u.id, 'rank prize', `${u.id}:${RANKS[i].id}`, prize, asset);
    }
    if (what === 'task') {
      const week = weekOf(now);
      const task = tasksFor(week).find(t => t.key === key) || refuse(404, 'That challenge has ended');
      if (
        !q('UPDATE tasks SET claimed=1 WHERE user=? AND week=? AND key=? AND claimed=0').run(u.id, week, task.key)
          .changes
      )
        refuse(400, 'That challenge isn’t ready to claim');
      return pay(u.id, 'challenge', `${u.id}:${week}:${task.key}`, task.prize, asset);
    }
    return refuse(400, 'Unknown reward');
  });
  return { amount, wallet: walletOf(u.id) };
}
export function swap(u, { from, to, amount, key }) {
  const a = coinOf(from);
  const b = coinOf(to);
  if (a === b || !Number.isInteger(amount) || amount < 1) refuse(400, 'Enter an amount to swap');
  if (!/^[\w-]{8,40}$/.test(key || '')) refuse(400, 'Bad request');
  atomic(() => {
    const ref = `${u.id}:${key}`;
    if (q("SELECT 1 FROM transfers WHERE kind='swap' AND ref=?").get(ref)) return;
    const mine = account(u.id, 'test', a);
    if (mine.balance < amount) refuse(400, 'You don’t have that much to swap');
    post('swap', u.id, ref, [
      [mine, -amount],
      [account(HOUSE, 'test', a, 'exchange'), amount],
      [account(HOUSE, 'test', b, 'exchange'), -amount],
      [account(u.id, 'test', b), amount],
    ]);
  });
  return { wallet: walletOf(u.id) };
}
/** Puts a player who has run low back in the race, once a day. */
export function restartRace(u) {
  const week = weekOf();
  atomic(() => {
    const e = q('SELECT * FROM race WHERE week=? AND user=?').get(week, u.id);
    const cash = account(u.id, 'race', 'RACE', 'cash', week);
    const now = Date.now();
    if (!e || cash.balance >= 10000 || now - e.restart < DAY)
      refuse(400, 'You can restart once a day, when you have under 100 credits');
    q('UPDATE race SET restart=? WHERE week=? AND user=?').run(now, week, u.id);
    post('race restart', u.id, `race:${week}:${u.id}:${now}`, [
      [cash, 250000 - cash.balance],
      [account(HOUSE, 'race', 'RACE', 'rewards', week), cash.balance - 250000],
    ]);
    audit(u.id, u.id, 'race restarted', { week });
  });
  return { wallet: walletOf(u.id) };
}
